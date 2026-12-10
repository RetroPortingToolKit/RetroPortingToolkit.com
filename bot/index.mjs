#!/usr/bin/env node
// Slim interactive Discord bot for retroportingtoolkit.com.
// Scheduled watchers (releases, site changes, contributor roles) run 24/7 on
// Cloudflare Worker Cron Triggers (server/cron.ts). Deterministic mutations
// (/submit, /update-game, /wiki-edit, /wiki-new, /link) commit via the hosted
// Worker API — zero shared-checkout mutation!
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { answerQuestion, buildKnowledgeIndex, draftWikiProse } from "./qa.mjs";
import { TaskRunner } from "./task.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE_URL = (process.env.SITE_URL || "https://retroportingtoolkit.com").replace(/\/$/, "");
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || "";
const BRIDGE_SECRET = process.env.WIKI_BRIDGE_SECRET || BOT_TOKEN;

if (!BOT_TOKEN) {
  console.error("DISCORD_BOT_TOKEN is required.");
  process.exit(1);
}

let knowledge = buildKnowledgeIndex(REPO_ROOT);
setInterval(() => {
  try {
    knowledge = buildKnowledgeIndex(REPO_ROOT);
  } catch {}
}, 15 * 60_000).unref();

const runner = new TaskRunner(REPO_ROOT);
const askCooldown = new Map();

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

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, (c) => {
  console.log(`[bot] ready as ${c.user.tag} (${knowledge.length} indexed pages)`);
});

// --- Slash Commands ---
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const userId = interaction.user.id;
  const username = interaction.user.username;

  try {
    if (interaction.commandName === "status") {
      await interaction.reply({ content: runner.status(), flags: MessageFlags.Ephemeral });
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
      const url = interaction.options.getString("url", true);
      const title = interaction.options.getString("title") || undefined;
      const description = interaction.options.getString("description") || undefined;
      const img = interaction.options.getAttachment("image");
      const r = await fetch(`${SITE_URL}/api/submissions`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: SITE_URL },
        body: JSON.stringify({
          repo: url,
          title,
          description,
          discord: username,
          images: img?.url ? [img.url] : undefined,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `Submission failed (${r.status})`);
      await interaction.editReply(`Added **${data.title}** — ${SITE_URL}${data.url}\n${data.message || ""}`);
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
      await interaction.editReply(`Updated ${SITE_URL}${res.url} (\`${String(res.sha).slice(0, 7)}\`).`);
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
      await interaction.editReply(`Updated ${SITE_URL}${saved.url} (\`${String(saved.sha).slice(0, 7)}\`).`);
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
      await interaction.editReply(`Created ${SITE_URL}${created.url} (\`${String(created.sha).slice(0, 7)}\`).`);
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

// --- Read-only Q&A on @Bot mentions or replies ---
client.on(Events.MessageCreate, async (msg) => {
  if (msg.author.bot || !client.user) return;
  const mentioned = msg.mentions.users.has(client.user.id);
  const replied =
    msg.reference?.messageId &&
    (await msg.fetchReference().catch(() => null))?.author?.id === client.user.id;
  if (!mentioned && !replied) return;

  const question = msg.content.replace(new RegExp(`<@!?${client.user.id}>`, "g"), "").trim();
  if (!question) return;

  const now = Date.now();
  if (now - (askCooldown.get(msg.author.id) ?? 0) < 12_000) return;
  askCooldown.set(msg.author.id, now);

  await msg.channel.sendTyping().catch(() => {});
  const reply = await answerQuestion(knowledge, question);
  await msg.reply({ content: reply, flags: MessageFlags.SuppressEmbeds }).catch(() => {});
});

await client.login(BOT_TOKEN);
