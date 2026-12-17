#!/usr/bin/env node
// Slash command definitions & registration CLI (`npm run discord-agent:register`).
import { REST, Routes, SlashCommandBuilder } from "discord.js";
import { fileURLToPath } from "node:url";

const betaGame = (o) => o.setName("game").setDescription("Private beta").setRequired(true).addChoices(
  { name: "WipEout Forever", value: "wipeout-forever" },
  { name: "Ridge Racer Forever", value: "ridge-racer-forever" },
);

export const COMMANDS = [
  new SlashCommandBuilder()
    .setName("beta")
    .setDescription("Get a private link to join the waitlist or unlock your beta")
    .addStringOption(betaGame),
  new SlashCommandBuilder()
    .setName("bug")
    .setDescription("Send a private bug report with your Discord ID to the beta team")
    .addStringOption(betaGame)
    .addStringOption((o) => o.setName("summary").setDescription("What went wrong? Leave out codes and personal details.")
      .setRequired(true).setMaxLength(200)),

  new SlashCommandBuilder()
    .setName("submit")
    .setDescription("Submit a public GitHub or GitLab recompilation repository to the site")
    .addStringOption((o) => o.setName("url").setDescription("Public GitHub or GitLab repo URL").setRequired(true))
    .addStringOption((o) => o.setName("title").setDescription("Optional game title"))
    .addStringOption((o) => o.setName("description").setDescription("Optional short description"))
    .addAttachmentOption((o) => o.setName("image").setDescription("Optional cover image")),

  new SlashCommandBuilder()
    .setName("update-game")
    .setDescription("Update status, description, or What's New on a game page you own")
    .addStringOption((o) => o.setName("slug").setDescription("Game slug, e.g. tomba or /games/tomba").setRequired(true))
    .addStringOption((o) => o.setName("status").setDescription("Updated maturity/status label"))
    .addStringOption((o) => o.setName("description").setDescription("Updated one-line description"))
    .addStringOption((o) => o.setName("news").setDescription("Dated What's New note")),

  new SlashCommandBuilder()
    .setName("wiki-edit")
    .setDescription("Propose and publish an edit to a documentation page")
    .addStringOption((o) => o.setName("page").setDescription("Docs path, e.g. /docs/start/quickstart").setRequired(true))
    .addStringOption((o) => o.setName("instructions").setDescription("What to update (include facts)").setRequired(true)),

  new SlashCommandBuilder()
    .setName("wiki-new")
    .setDescription("Create a new documentation page in an existing section")
    .addStringOption((o) => o.setName("section").setDescription("Section slug, e.g. start, guides, platforms").setRequired(true))
    .addStringOption((o) => o.setName("title").setDescription("Page title").setRequired(true))
    .addStringOption((o) => o.setName("facts").setDescription("Source facts and content to include").setRequired(true)),

  new SlashCommandBuilder()
    .setName("link")
    .setDescription("Claim a one-time /admin link code to connect Discord and GitHub")
    .addStringOption((o) => o.setName("code").setDescription("Link code from /admin").setRequired(true)),

  new SlashCommandBuilder()
    .setName("task")
    .setDescription("[Maintainer] Run a coding/publishing task in an isolated git worktree")
    .addStringOption((o) => o.setName("request").setDescription("Task instructions").setRequired(true)),

  new SlashCommandBuilder().setName("status").setDescription("Show active task runner status"),
  new SlashCommandBuilder().setName("stop").setDescription("[Maintainer] Stop the currently running /task"),
].map((c) => c.toJSON());

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const token = process.env.DISCORD_BOT_TOKEN;
  const appId = process.env.DISCORD_APP_ID || process.env.CMS_DISCORD_CLIENT_ID;
  const guildId = process.env.DISCORD_GUILD_ID || "1514467450429640824";
  if (!token || !appId) {
    console.error("Set DISCORD_BOT_TOKEN and DISCORD_APP_ID (or CMS_DISCORD_CLIENT_ID).");
    process.exit(1);
  }
  const rest = new REST({ version: "10" }).setToken(token);
  await rest.put(Routes.applicationGuildCommands(appId, guildId), { body: COMMANDS });
  console.log(`Registered ${COMMANDS.length} slash commands in guild ${guildId}.`);
}
