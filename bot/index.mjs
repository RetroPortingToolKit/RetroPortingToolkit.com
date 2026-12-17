#!/usr/bin/env node
// Slim interactive Discord bot for retroportingtoolkit.com.
// - Scheduled watchers (releases, site changes, contributor roles) run 24/7 on
//   Cloudflare Worker Cron Triggers (server/cron.ts).
// - Deterministic mutations (/submit, /update-game, /wiki-edit, /wiki-new, /link)
//   commit via the hosted Worker API — zero shared-checkout mutation!
// - Conversational Q&A uses adaptive peer voice, auto-refreshed rolling voice
//   examples + implicit owner corrections (bot/voice.mjs), BM25 catalog search,
//   channel context, and fast single-turn live GitHub prefetch (bot/github.mjs).
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import {
  answerQuestion,
  buildKnowledgeIndex,
  chunkDiscordMessage,
  draftWikiProse,
  findTeamMember,
  loadTeamRoster,
} from "./qa.mjs";
import { TaskRunner } from "./task.mjs";
import { VoiceMemory } from "./voice.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_URL = (process.env.SITE_URL || "https://retroportingtoolkit.com").replace(/\/$/, "");
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || "";
const BRIDGE_SECRET = process.env.WIKI_BRIDGE_SECRET || BOT_TOKEN;
const ASK_COOLDOWN_MS = Number(process.env.DISCORD_ASK_COOLDOWN_MS || 10_000);
const MAX_CONCURRENT_ASKS = 2;
const MAX_QUEUED_ASKS = 6;

if (!BOT_TOKEN) {
  console.error("DISCORD_BOT_TOKEN is required.");
  process.exit(1);
}

let knowledge = buildKnowledgeIndex(REPO_ROOT);
let teamRoster = loadTeamRoster(REPO_ROOT);
setInterval(() => {
  try {
    knowledge = buildKnowledgeIndex(REPO_ROOT);
    teamRoster = loadTeamRoster(REPO_ROOT);
  } catch {}
}, 10 * 60_000).unref();

const voiceMemory = new VoiceMemory();
const runner = new TaskRunner(REPO_ROOT);
const askCooldown = new Map();
let activeAsks = 0;
const askQueue = [];

async function callBridge(discordId, discordName, action, payload = {}) {
  const body = JSON.stringify({ discordId, discordName, action, payload });
  const ts = String(Date.now());
  const sig = crypto.createHmac("sha256", BRIDGE_SECRET).update(`${ts}\n${body}`).digest("hex");
  const r = await fetch(`${SITE_URL}/api/cms/wiki/bridge`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-rpt-time": ts,
      "x-rpt-signature": sig,
    },
    body,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Bridge error (${r.status})`);
  return data;
}

async function submitRepo({ url, title, description, discord, imageUrl }) {
  const r = await fetch(`${SITE_URL}/api/submissions`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: SITE_URL },
    body: JSON.stringify({
      repo: url,
      title,
      description,
      discord,
      images: imageUrl ? [imageUrl] : undefined,
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Submission failed (${r.status})`);
  return data;
}

/** Normalize user mention, bot-role mention, and leading greeting ("hey @Bot ..."). */
function extractAddressedQuestion(msg, botId) {
  let text = String(msg.content || "");
  const botRoleId = msg.guild?.members?.me?.roles?.botRole?.id || null;
  const mentionedUser = msg.mentions?.users?.has(botId) ?? false;
  const mentionedRole = botRoleId ? text.includes(`<@&${botRoleId}>`) : false;
  if (botRoleId && mentionedRole) text = text.replaceAll(`<@&${botRoleId}>`, `<@${botId}>`);
  text = text.replace(
    new RegExp(`^\\s*(?:hey|hi|hello|yo|ok|okay|please|pls)[\\s,!]+(<@!?${botId}>)`, "i"),
    "$1",
  );
  const cleaned = text.replace(new RegExp(`<@!?${botId}>`, "g"), "").trim();
  return { mentioned: mentionedUser || mentionedRole, text: cleaned };
}

/** Match `@Bot submit <github/gitlab url> [optional description]` muscle memory. */
function parseChatSubmit(text) {
  const m = String(text || "").match(
    /^submit\s+<?(https?:\/\/(?:github|gitlab)\.com\/[^\s>]+)>?(?:\s+([\s\S]+))?$/i,
  );
  if (!m) return null;
  return { url: m[1].trim(), description: m[2]?.trim() || undefined };
}

async function fetchRecentChannelMessages(msg, botId, limit = 10) {
  const out = [];
  const seen = new Set();
  // Include parent replied message first if replying to something older than the last 10.
  const ref = msg.reference?.messageId
    ? await msg.fetchReference().catch(() => null)
    : null;
  const before = await msg.channel.messages.fetch({ limit, before: msg.id }).catch(() => null);
  const list = before
    ? [...before.values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp)
    : [];
  if (ref && !list.some((m) => m.id === ref.id)) list.unshift(ref);

  for (const m of list) {
    if (!m?.content?.trim() || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push({
      id: m.id,
      username: m.author?.username || "user",
      display: m.member?.displayName || m.author?.globalName || m.author?.username || "user",
      isBot: m.author?.id === botId,
      text: m.content,
    });
  }
  return out;
}

function startTypingPulse(channel) {
  void channel.sendTyping?.().catch(() => {});
  const timer = setInterval(() => {
    void channel.sendTyping?.().catch(() => {});
  }, 7_000);
  timer.unref?.();
  return () => clearInterval(timer);
}

async function replyChunked(msg, text) {
  const chunks = chunkDiscordMessage(text, 1900);
  for (let i = 0; i < chunks.length; i++) {
    const payload = {
      content: chunks[i],
      flags: MessageFlags.SuppressEmbeds,
      allowedMentions: { repliedUser: i === 0, parse: [] },
    };
    if (i === 0) await msg.reply(payload).catch(() => {});
    else await msg.channel.send(payload).catch(() => {});
  }
}

function enqueueAsk(fn) {
  if (activeAsks < MAX_CONCURRENT_ASKS) {
    activeAsks++;
    void Promise.resolve()
      .then(fn)
      .finally(() => {
        activeAsks--;
        const next = askQueue.shift();
        if (next) enqueueAsk(next);
      });
    return true;
  }
  if (askQueue.length >= MAX_QUEUED_ASKS) return false;
  askQueue.push(fn);
  return true;
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (c) => {
  console.log(
    `[bot] ready as ${c.user.tag} (${knowledge.length} indexed pages, ${voiceMemory.stats().pairs} voice pairs, ${voiceMemory.stats().corrections} corrections)`,
  );
  // Silently populate/refresh rolling voice examples from public guild replies if stale.
  void voiceMemory
    .maybeBackfill(c)
    .then((added) => {
      if (added > 0) console.log(`[voice] auto-backfill added ${added} pairs`, voiceMemory.stats());
    })
    .catch((err) => console.warn("[voice] backfill skipped:", err?.message || err));

  // Keep rolling window fresh once a week without manual scripts.
  setInterval(() => {
    void voiceMemory.maybeBackfill(c).catch(() => {});
  }, 24 * 60 * 60_000).unref();
});

// --- Slash Commands ---
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const userId = interaction.user.id;
  const username = interaction.user.username;

  if (interaction.commandName === "beta" || interaction.commandName === "bug") {
    const game = interaction.options.getString("game", true);
    const portal = `<${SITE_URL}/beta/${game}>`;
    if (interaction.commandName === "beta") {
      await interaction.reply({
        content: `Join the waitlist or enter your invite code at ${portal}. Keep personal links private.`,
        flags: MessageFlags.Ephemeral,
      }).catch(() => {});
      return;
    }
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const summary = interaction.options.getString("summary", true);
      await callBridge(userId, "", "beta-bug", { game, summary, interactionId: interaction.id });
      await interaction.editReply(`Report received. Thanks for testing! Beta portal: ${portal}`);
    } catch {
      if (interaction.deferred) {
        await interaction.editReply(`Couldn’t confirm your report. You can also report bugs at ${portal}.`).catch(() => {});
      }
    }
    return;
  }

  try {
    if (interaction.commandName === "status") {
      const vs = voiceMemory.stats();
      await interaction.reply({
        content: `${runner.status()}\nVoice memory: ${vs.pairs} pairs, ${vs.corrections} corrections`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.commandName === "stop") {
      const access = await callBridge(userId, username, "check");
      if (!access.canPublish) {
        await interaction.reply({ content: "Maintainer permission required.", flags: MessageFlags.Ephemeral });
        return;
      }
      const stopped = runner.stop();
      await interaction.reply({ content: stopped ? "Stopping active task." : "No task is currently running." });
      return;
    }

    if (interaction.commandName === "link") {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const code = interaction.options.getString("code", true);
      const res = await callBridge(userId, username, "link", { code });
      await interaction.editReply(res.message || "Link claimed — confirm in /admin.");
      return;
    }

    if (interaction.commandName === "submit") {
      await interaction.deferReply();
      const img = interaction.options.getAttachment("image");
      const data = await submitRepo({
        url: interaction.options.getString("url", true),
        title: interaction.options.getString("title") || undefined,
        description: interaction.options.getString("description") || undefined,
        discord: username,
        imageUrl: img?.url,
      });
      await interaction.editReply(`Added **${data.title}** <${SITE_URL}${data.url}>\n${data.message || ""}`.trim());
      return;
    }

    if (interaction.commandName === "update-game") {
      await interaction.deferReply();
      const res = await callBridge(userId, username, "game-update", {
        slug: interaction.options.getString("slug", true),
        status: interaction.options.getString("status") || undefined,
        description: interaction.options.getString("description") || undefined,
        news: interaction.options.getString("news") || undefined,
      });
      await interaction.editReply(`Updated <${SITE_URL}${res.url}> (\`${String(res.sha).slice(0, 7)}\`).`);
      return;
    }

    if (interaction.commandName === "wiki-edit") {
      await interaction.deferReply();
      const page = interaction.options.getString("page", true);
      const instructions = interaction.options.getString("instructions", true);
      const readRes = await callBridge(userId, username, "wiki-read", { page });
      const nextBody = await draftWikiProse({
        mode: "edit",
        currentBody: readRes.doc.body,
        instructions,
      });
      const saved = await callBridge(userId, username, "wiki-save", {
        page,
        body: nextBody,
        summary: `Discord wiki edit by ${username}`,
      });
      await interaction.editReply(`Updated <${SITE_URL}${saved.url}> (\`${String(saved.sha).slice(0, 7)}\`).`);
      return;
    }

    if (interaction.commandName === "wiki-new") {
      await interaction.deferReply();
      const section = interaction.options.getString("section", true);
      const title = interaction.options.getString("title", true);
      const facts = interaction.options.getString("facts", true);
      const body = await draftWikiProse({ mode: "new", title, facts });
      const created = await callBridge(userId, username, "wiki-new", {
        section,
        title,
        body,
      });
      await interaction.editReply(`Created <${SITE_URL}${created.url}> (\`${String(created.sha).slice(0, 7)}\`).`);
      return;
    }

    if (interaction.commandName === "task") {
      await interaction.deferReply();
      const access = await callBridge(userId, username, "check");
      if (!access.canPublish) {
        await interaction.editReply("Maintainer permission required for `/task`.");
        return;
      }
      const reqText = interaction.options.getString("request", true);
      const result = await runner.run({
        requester: username,
        request: reqText,
        canDestructive: Boolean(access.canDestructive),
      });
      await interaction.editReply(result.slice(0, 1950));
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(`Error: ${msg}`).catch(() => {});
    } else {
      await interaction.reply({ content: `Error: ${msg}`, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
});

// --- Passive Voice Learning + Conversational Q&A ---
client.on(Events.MessageCreate, async (msg) => {
  if (!client.user || msg.author.bot) return;
  const botId = client.user.id;

  const refMsg = msg.reference?.messageId
    ? await msg.fetchReference().catch(() => null)
    : null;

  // 1. Passively observe public guild chat to auto-refresh voice pairs & implicit corrections.
  await voiceMemory.observeMessage(msg, botId, refMsg).catch(() => {});

  // 2. Check if the bot was directly addressed (mention, bot-role mention, or reply to bot).
  const { mentioned, text: question } = extractAddressedQuestion(msg, botId);
  const repliedToBot = refMsg?.author?.id === botId;
  if (!mentioned && !repliedToBot) return;

  // 3. Support legacy `@Bot submit <repo>` habit alongside `/submit`.
  const chatSubmit = parseChatSubmit(question);
  if (chatSubmit) {
    const stopTyping = startTypingPulse(msg.channel);
    try {
      const firstImg = [...msg.attachments.values()].find((a) =>
        String(a.contentType || "").startsWith("image/"),
      );
      const data = await submitRepo({
        url: chatSubmit.url,
        description: chatSubmit.description,
        discord: msg.author.username,
        imageUrl: firstImg?.url,
      });
      await replyChunked(msg, `added **${data.title}** <${SITE_URL}${data.url}>`);
    } catch (err) {
      await replyChunked(msg, `couldn't submit that: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      stopTyping();
    }
    return;
  }

  // 4. Cooldown (bypassed for the owner so conversational steering isn't throttled).
  const isOwner = msg.author.id === voiceMemory.ownerUserId;
  if (!isOwner) {
    const now = Date.now();
    if (now - (askCooldown.get(msg.author.id) ?? 0) < ASK_COOLDOWN_MS) return;
    askCooldown.set(msg.author.id, now);
  }

  const queued = enqueueAsk(async () => {
    const stopTyping = startTypingPulse(msg.channel);
    try {
      const recentMessages = await fetchRecentChannelMessages(msg, botId, 10);
      const teamMember = findTeamMember(teamRoster, msg.author.username);
      const reply = await answerQuestion(knowledge, question, {
        recentMessages,
        asker: {
          username: msg.author.username,
          display: msg.member?.displayName || msg.author.globalName || msg.author.username,
          teamRole: teamMember?.role || "",
          isOwner,
        },
        voiceMemory,
      });
      await replyChunked(msg, reply);
    } finally {
      stopTyping();
    }
  });

  if (!queued) {
    await replyChunked(msg, "bit backed up right now, ask again in a sec");
  }
});

// Flush rolling voice memory cleanly on launchd stop/restart.
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    await voiceMemory.saveNow().catch(() => {});
    process.exit(0);
  });
}

await client.login(BOT_TOKEN);
