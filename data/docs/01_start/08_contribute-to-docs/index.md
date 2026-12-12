---
title: "Contribute to the docs"
summary: "Sign in with Discord at /admin or use /wiki-edit and /wiki-new in Discord to improve shared documentation."
pageType: "guide"
tags: ["Community", "Contributing"]
updated: "2026-12-12"
---

You can fix instructions, clarify a missing step, or add a guide. Every contribution is saved directly in GitHub with full revision history.

## Sign in and get access

1. Open the [editor](/admin) and choose **Sign in with Discord**. Use an account in the community Discord server. GitHub sign-in is also available.
2. Verified server members can edit shared docs and create pages inside existing sections immediately. No access request or special role is needed.
3. Open **Wiki / Contributions** in `/admin` to check your linked account. If you signed in with GitHub, generate a one-time link code and run `/link code:<your-code>` in Discord (or use **Link Discord**) to verify server membership.

You do not need a GitHub account to contribute through Discord. Link GitHub only if you want to prove repository ownership for a game page or organization membership.

## Edit a page in `/admin`

Open any docs page and choose **Edit this page**, or pick it in the `/admin` editor. Make a focused change, check the live preview, add a short edit summary, and choose **Save**. Publication usually takes a couple of minutes.

Use short sentences and link to sources for technical claims. Keep screenshots next to the steps they explain, and never include private information, credentials, or copyrighted game data.

If someone else saves before you do, the editor rejects your older revision so you do not overwrite their work. Copy your edit, reload the page, and save again.

## Create a page in `/admin`

In the editor's **Docs** list, pick an existing section, enter a clear title, and choose **Add**. Write a short summary and the page content, check the preview, and save. Choose titles carefully, since folder slugs define the page URL.

## Contribute through Discord slash commands

Sign in at `/admin` with Discord once so the bot can verify your access, then use the slash commands in the server:

- **Edit an existing page:**
  ```text
  /wiki-edit page:/docs/start/quickstart instructions:Clarify the SDL3 install step on macOS.
  ```
- **Create a new page in an existing section:**
  ```text
  /wiki-new section:start title:Dumping your own cartridges facts:Include legal dumping hardware options and expected file extensions.
  ```

The bot checks the exact same permissions as `/admin`, drafts clean Markdown prose from your facts, and publishes straight through the site API.

## History and moderation

Choose **History** on any docs page to inspect past revisions and view diffs against the current version.

Admins can restore earlier revisions, protect pages from community edits, or disable an account's contributions. Disabling stops edits from both `/admin` and Discord while preserving earlier contributions and never bans you from Discord.
