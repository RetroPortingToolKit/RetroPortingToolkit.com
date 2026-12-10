#!/usr/bin/env node
// Rolling voice & implicit-correction memory for the Discord bot.
// Passively observes the owner's public Discord replies as (context -> reply)
// pairs and captures direct owner replies to the bot as implicit corrections.
// Stored ONLY in the local mode-600 state directory, never in the repository.
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_VOICE_USER_ID = "398336732287991808";
export const DEFAULT_GUILD_ID = "1514467450429640824";
export const DEFAULT_STATE_DIR = path.join(
  os.homedir(),
  "Library/Application Support/RetroPortingToolkitDiscordAgent/state",
);

const MAX_PAIRS = 120;
const MAX_CORRECTIONS = 30;
const MAX_SOLOS = 40;
const BACKFILL_INTERVAL_MS = 7 * 24 * 60 * 60_000;
const PAIR_WINDOW_MS = 3 * 60_000;

const SENSITIVE_VOICE_RE =
  /(?:ghp_|github_pat_|sk-ant-|AIza[0-9A-Za-z_-]{20}|[A-Za-z0-9_-]{24}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{27}|BEGIN [A-Z ]*PRIVATE KEY|\/Users\/[a-z0-9_-]+\/|\b(?:DISCORD_[A-Z_]+|ANTHROPIC_API_KEY|WIKI_BRIDGE_SECRET|GITHUB_TOKEN|config\.env|AGENTS\.md|HANDOFF\.md|Keychain|launchctl|launchd)\b|\b192\.168\.\d{1,3}\.\d{1,3}\b)/i;

const TECHNICAL_HINT_RE =
  /\b(?:recomp|decomp|rom|iso|elf|mips|ppc|arm|cpu|gpu|shader|vulkan|opengl|dx12|sdl|audio|dsp|spu|dma|vram|ram|fps|patch|save\s*state|rewind|linux|macos|windows|steam\s*deck|build|cmake|clang|gcc|rust|c\+\+|pr|pull\s*request|commit|branch|merge|release|issue|bug|crash|segfault|wiki|docs|ps1|ps2|psx|n64|snes|nes|gba|gbc|nds|gamecube|wii|dreamcast|saturn|genesis|megadrive|xbox|psp|worker|d1|cloudflare|github|gitlab)\b/i;

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+.#-]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/** Clean a chat line for voice storage: strip mentions, reject links/code/secrets. */
export function cleanVoiceLine(text, maxLen = 220) {
  const raw = String(text ?? "");
  if (!raw.trim()) return null;
  if (/https?:\/\/|```|`/.test(raw)) return null;
  if (SENSITIVE_VOICE_RE.test(raw)) return null;
  const cleaned = raw
    .replace(/<@!?\d+>|<#\d+>|<@&\d+>|<a?:[a-zA-Z0-9_]+:\d+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 4 || cleaned.length > maxLen) return null;
  if (/^[!/]/.test(cleaned)) return null;
  if (!/[a-z]{3,}/i.test(cleaned)) return null;
  return cleaned;
}

export function classifyLineMode(context, reply) {
  const combined = `${context || ""} ${reply || ""}`;
  if (TECHNICAL_HINT_RE.test(combined)) return "technical";
  if ((reply || "").length > 110) return "technical";
  return "casual";
}

/**
 * @returns {{
 *   version: number,
 *   lastBackfillAt: number,
 *   pairs: Array<{ id: string, context: string, reply: string, mode: string, at: number }>,
 *   corrections: Array<{ id: string, question: string, botSaid: string, ownerReply: string, at: number }>,
 *   solos: string[]
 * }}
 */
function emptyMemory() {
  return { version: 1, lastBackfillAt: 0, pairs: [], corrections: [], solos: [] };
}

function parseCsvSet(value = "") {
  return new Set(
    String(value)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export class VoiceMemory {
  constructor(options = {}) {
    this.stateDir = options.stateDir || process.env.DISCORD_AGENT_STATE_DIR || DEFAULT_STATE_DIR;
    this.memoryFile = path.join(this.stateDir, "voice-memory.json");
    this.legacyFile = path.join(this.stateDir, "voice-examples.json");
    this.ownerUserId = options.ownerUserId || process.env.DISCORD_VOICE_USER_ID || DEFAULT_VOICE_USER_ID;
    this.guildIds =
      options.guildIds ??
      parseCsvSet(process.env.DISCORD_ALLOWED_GUILD_IDS || process.env.DISCORD_GUILD_ID || DEFAULT_GUILD_ID);
    this.excludedChannels =
      options.excludedChannels ??
      new Set([
        ...parseCsvSet(process.env.DISCORD_VOICE_EXCLUDE_CHANNEL_IDS || ""),
        ...parseCsvSet(process.env.DISCORD_ADMIN_CHANNEL_ID || ""),
        ...parseCsvSet(process.env.DISCORD_BOT_CHANNEL_ID || ""),
      ]);
    this.data = emptyMemory();
    this.recentByChannel = new Map(); // channelId -> { authorId, isBot, content, repliedToContent, at }
    this.saveTimer = null;
    this.backfillPromise = null;
    this.loadSync();
  }

  loadSync() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.memoryFile, "utf8"));
      if (raw && typeof raw === "object") {
        this.data = {
          version: 1,
          lastBackfillAt: Number(raw.lastBackfillAt) || 0,
          pairs: Array.isArray(raw.pairs) ? raw.pairs.slice(0, MAX_PAIRS) : [],
          corrections: Array.isArray(raw.corrections) ? raw.corrections.slice(0, MAX_CORRECTIONS) : [],
          solos: Array.isArray(raw.solos) ? raw.solos.slice(0, MAX_SOLOS) : [],
        };
        return;
      }
    } catch {
      // Fall through to legacy migration or fresh state.
    }
    try {
      const legacy = JSON.parse(fs.readFileSync(this.legacyFile, "utf8"));
      if (Array.isArray(legacy)) {
        this.data = {
          ...emptyMemory(),
          solos: legacy.map((s) => cleanVoiceLine(s, 180)).filter(Boolean).slice(0, MAX_SOLOS),
        };
      }
    } catch {
      this.data = emptyMemory();
    }
  }

  async saveNow() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    try {
      await fsp.mkdir(this.stateDir, { recursive: true, mode: 0o700 });
      const tmp = `${this.memoryFile}.tmp`;
      await fsp.writeFile(tmp, JSON.stringify(this.data, null, 2), { mode: 0o600 });
      await fsp.rename(tmp, this.memoryFile);
    } catch (err) {
      console.warn("[voice] failed to persist voice-memory.json:", err?.message || err);
    }
  }

  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.saveNow();
    }, 3_000);
    this.saveTimer.unref?.();
  }

  isChannelAllowed(channelId, parentId = null, guildId = null) {
    if (guildId && this.guildIds.size && !this.guildIds.has(guildId)) return false;
    if (this.excludedChannels.has(channelId)) return false;
    if (parentId && this.excludedChannels.has(parentId)) return false;
    return true;
  }

  /** @param {{ id?: string, context: string, reply: string, at?: number }} input */
  addPair({ id = "", context, reply, at = Date.now() }) {
    const cleanReply = cleanVoiceLine(reply, 220);
    if (!cleanReply) return false;
    const cleanCtx = cleanVoiceLine(context, 180);
    if (!cleanCtx) return false;
    const key = cleanReply.toLowerCase();
    const existingIdx = this.data.pairs.findIndex(
      (p) => p.id === id || p.reply.toLowerCase() === key,
    );
    const entry = {
      id: id || `${at}-${Math.random().toString(36).slice(2, 7)}`,
      context: cleanCtx,
      reply: cleanReply,
      mode: classifyLineMode(cleanCtx, cleanReply),
      at: Number(at) || Date.now(),
    };
    if (existingIdx >= 0) this.data.pairs.splice(existingIdx, 1);
    this.data.pairs.unshift(entry);
    this.data.pairs.sort((a, b) => b.at - a.at);
    if (this.data.pairs.length > MAX_PAIRS) this.data.pairs.length = MAX_PAIRS;
    this.scheduleSave();
    return true;
  }

  addCorrection({ id, question, botSaid, ownerReply, at = Date.now() }) {
    const cleanOwner = cleanVoiceLine(ownerReply, 240);
    const cleanBot = cleanVoiceLine(botSaid, 200);
    if (!cleanOwner || !cleanBot) return false;
    const cleanQ = cleanVoiceLine(question || "", 160) || "";
    const entry = {
      id: id || `${at}-${Math.random().toString(36).slice(2, 7)}`,
      question: cleanQ,
      botSaid: cleanBot,
      ownerReply: cleanOwner,
      at: Number(at) || Date.now(),
    };
    const existingIdx = this.data.corrections.findIndex(
      (c) => c.id === entry.id || c.ownerReply.toLowerCase() === cleanOwner.toLowerCase(),
    );
    if (existingIdx >= 0) this.data.corrections.splice(existingIdx, 1);
    this.data.corrections.unshift(entry);
    this.data.corrections.sort((a, b) => b.at - a.at);
    if (this.data.corrections.length > MAX_CORRECTIONS) {
      this.data.corrections.length = MAX_CORRECTIONS;
    }
    this.scheduleSave();
    return true;
  }

  /**
   * Passively observe a Discord MessageCreate event.
   * @param {any} msg
   * @param {string} botUserId
   * @param {any} [preloadedRef]
   */
  async observeMessage(msg, botUserId, preloadedRef = undefined) {
    if (!msg?.guildId || !msg.channelId || !msg.author) return;
    const parentId = msg.channel?.parentId || null;
    if (!this.isChannelAllowed(msg.channelId, parentId, msg.guildId)) return;
    if (msg.channel?.nsfw) return;

    const now = msg.createdTimestamp || Date.now();
    const authorId = msg.author.id;
    const isOwner = authorId === this.ownerUserId;

    if (!isOwner) {
      // Track latest non-owner message in this channel for lightweight pair matching.
      if (msg.content?.trim()) {
        this.recentByChannel.set(msg.channelId, {
          id: msg.id,
          authorId,
          isBot: Boolean(msg.author.bot),
          content: msg.content,
          at: now,
        });
      }
      return;
    }

    // Ignore explicit mentions of the bot (those are chat/requests handled by Q&A),
    // EXCEPT direct replies to one of the bot's own messages (implicit corrections!).
    const refMsg =
      preloadedRef !== undefined
        ? preloadedRef
        : msg.reference?.messageId
          ? await msg.fetchReference().catch(() => null)
          : null;

    if (refMsg && botUserId && refMsg.author?.id === botUserId) {
      // Owner replied directly to the bot — capture as implicit correction/steering!
      const origMsg = refMsg.reference?.messageId
        ? await refMsg.fetchReference().catch(() => null)
        : null;
      this.addCorrection({
        id: msg.id,
        question: origMsg?.content || "",
        botSaid: refMsg.content || "",
        ownerReply: msg.content || "",
        at: now,
      });
      return;
    }

    // Skip owner messages that explicitly tag the bot (bot-directed prompts, not peer replies).
    if (botUserId && msg.mentions?.users?.has?.(botUserId)) return;

    // Pair with the message the owner replied to, or the immediately preceding human message.
    if (refMsg && refMsg.author?.id !== this.ownerUserId && !refMsg.author?.bot) {
      this.addPair({
        id: msg.id,
        context: refMsg.content || "",
        reply: msg.content || "",
        at: now,
      });
      return;
    }

    const prev = this.recentByChannel.get(msg.channelId);
    if (prev && !prev.isBot && now - prev.at <= PAIR_WINDOW_MS) {
      this.addPair({
        id: msg.id,
        context: prev.content,
        reply: msg.content || "",
        at: now,
      });
    }
  }

  /**
   * Gently backfill recent (context -> owner reply) pairs from public text channels.
   * Runs automatically on boot when stale (>7d) or sparsely populated (<25 pairs).
   */
  async maybeBackfill(client, { force = false } = {}) {
    if (this.backfillPromise) return this.backfillPromise;
    const stale = Date.now() - this.data.lastBackfillAt > BACKFILL_INTERVAL_MS;
    if (!force && !stale && this.data.pairs.length >= 25) return 0;

    this.backfillPromise = (async () => {
      let added = 0;
      try {
        const guilds = [...client.guilds.cache.values()].filter(
          (g) => !this.guildIds.size || this.guildIds.has(g.id),
        );
        for (const guild of guilds) {
          const channels = await guild.channels.fetch().catch(() => null);
          if (!channels) continue;
          const textChannels = [...channels.values()].filter(
            (ch) =>
              ch &&
              ch.type === 0 && // GuildText
              !ch.nsfw &&
              this.isChannelAllowed(ch.id, ch.parentId, guild.id) &&
              typeof ch.messages?.fetch === "function",
          );
          for (const ch of textChannels) {
            let before;
            for (let page = 0; page < 2; page++) {
              const batch = await ch.messages
                .fetch({ limit: 80, ...(before ? { before } : {}) })
                .catch(() => null);
              if (!batch || !batch.size) break;
              const ordered = [...batch.values()].sort(
                (a, b) => a.createdTimestamp - b.createdTimestamp,
              );
              const byId = new Map(ordered.map((m) => [m.id, m]));
              for (let i = 0; i < ordered.length; i++) {
                const m = ordered[i];
                if (m.author?.id !== this.ownerUserId) continue;
                let ctx = null;
                if (m.reference?.messageId && byId.has(m.reference.messageId)) {
                  const ref = byId.get(m.reference.messageId);
                  if (ref.author?.id !== this.ownerUserId && !ref.author?.bot) ctx = ref.content;
                } else if (i > 0) {
                  const prev = ordered[i - 1];
                  if (
                    prev.author?.id !== this.ownerUserId &&
                    !prev.author?.bot &&
                    m.createdTimestamp - prev.createdTimestamp <= PAIR_WINDOW_MS
                  ) {
                    ctx = prev.content;
                  }
                }
                if (ctx && this.addPair({ id: m.id, context: ctx, reply: m.content, at: m.createdTimestamp })) {
                  added++;
                }
              }
              before = ordered[0].id;
              if (batch.size < 80) break;
              await new Promise((r) => setTimeout(r, 300));
            }
          }
        }
        this.data.lastBackfillAt = Date.now();
        await this.saveNow();
      } finally {
        this.backfillPromise = null;
      }
      return added;
    })();
    return this.backfillPromise;
  }

  /** Dynamically pick the best matching (context -> reply) examples for this turn. */
  selectExamples({ query = "", mode = "casual", limit = 6 } = {}) {
    const qTokens = new Set(tokenize(query));
    const now = Date.now();
    const scored = this.data.pairs.map((p) => {
      const pTokens = tokenize(`${p.context} ${p.reply}`);
      let overlap = 0;
      for (const t of pTokens) if (qTokens.has(t)) overlap++;
      const ageDays = Math.max(0, (now - (p.at || 0)) / 86_400_000);
      const recency = 3 / (1 + ageDays / 14);
      const modeBonus = p.mode === mode ? 2.5 : 0;
      // Favor substantive short-to-medium replies over one-word filler unless matched.
      const lenBonus = p.reply.length >= 12 && p.reply.length <= 150 ? 1.2 : 0.2;
      return { pair: p, score: overlap * 3 + modeBonus + recency + lenBonus };
    });
    scored.sort((a, b) => b.score - a.score);

    const chosen = [];
    const seenStarts = new Set();
    for (const { pair } of scored) {
      if (chosen.length >= limit) break;
      const start = pair.reply.toLowerCase().slice(0, 12);
      if (seenStarts.has(start) && pair.reply.length < 24) continue;
      seenStarts.add(start);
      chosen.push(pair);
    }
    return {
      pairs: chosen,
      // Only fall back to legacy single-line solos when pairs haven't populated yet.
      solos: chosen.length < 3 ? this.data.solos.slice(0, 8) : [],
    };
  }

  /** Pick up to N relevant implicit owner corrections for this query. */
  selectCorrections(query = "", limit = 3) {
    if (!this.data.corrections.length) return [];
    const qTokens = new Set(tokenize(query));
    const now = Date.now();
    const scored = this.data.corrections.map((c) => {
      const tokens = tokenize(`${c.question} ${c.botSaid} ${c.ownerReply}`);
      let overlap = 0;
      for (const t of tokens) if (qTokens.has(t)) overlap++;
      const ageDays = Math.max(0, (now - (c.at || 0)) / 86_400_000);
      const recency = ageDays < 14 ? 1.5 : 0.5;
      return { c, score: overlap * 4 + recency, overlap };
    });
    scored.sort((a, b) => b.score - a.score);
    // Include corrections that either match the topic or are very recent style tweaks (<7 days).
    return scored
      .filter((s) => s.overlap >= 1 || now - (s.c.at || 0) < 7 * 86_400_000)
      .slice(0, limit)
      .map((s) => s.c);
  }

  stats() {
    return {
      pairs: this.data.pairs.length,
      corrections: this.data.corrections.length,
      solos: this.data.solos.length,
      lastBackfillAt: this.data.lastBackfillAt,
    };
  }
}

// Optional CLI: `DISCORD_BOT_TOKEN=... node bot/voice.mjs --backfill`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const vm = new VoiceMemory();
  if (process.argv.includes("--backfill")) {
    const token = process.env.DISCORD_BOT_TOKEN;
    if (!token) {
      console.error("DISCORD_BOT_TOKEN is required for --backfill.");
      process.exit(1);
    }
    const { Client, Events, GatewayIntentBits } = await import("discord.js");
    const client = new Client({
      intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    });
    client.once(Events.ClientReady, async () => {
      const added = await vm.maybeBackfill(client, { force: true });
      console.log(`[voice] backfill complete (+${added} pairs):`, vm.stats());
      await client.destroy();
      process.exit(0);
    });
    await client.login(token);
  } else {
    console.log("[voice] memory stats:", vm.stats(), "file:", vm.memoryFile);
  }
}
