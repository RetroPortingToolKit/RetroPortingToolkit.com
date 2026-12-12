---
title: "Submit a recomp"
summary: "Share a game project through the website or Discord (/submit) and get it into the Games catalogue."
pageType: "guide"
tags: ["Community", "Contributing"]
updated: "2026-12-12"
---

Have a game recompilation or community port to share? [Submit a recomp](/?submit=recomp) to add its own page to the Games catalogue.

## From the website

Choose **Submit a recomp** on the home page, at the top of Games, or in the footer.

1. Paste the project's public **GitHub or GitLab repository URL**. Link to the repository itself, not an issue, release, or file. GitHub.com and GitLab.com are supported.
2. Optionally enter a **project name** and a short **description**. If you leave either blank, we use the repository's name or description.
3. Submit. Your game page publishes automatically, usually within a couple of minutes. The confirmation gives you its address.

Names can be up to 100 characters and descriptions up to 400. Describe what exists and what people can try; the repository remains the source for installation steps and progress. Do not include private information or upload game data.

## From Discord

Use the **`/submit`** slash command in the community server:

```text
/submit url:https://github.com/your-name/your-recomp description:My game port boots and supports keyboard and controller input.
```

You can optionally pass `title`, `description`, and attach a cover `image` directly in `/submit`. You can also mention the bot with `@Retro Porting Toolkit Agent submit https://github.com/your-name/your-recomp` if you prefer typing in chat.

Anyone can submit this way. Your Discord username appears beside the repository owner's name as the page's creator. To edit shared documentation, follow [Contribute to the docs](/docs/start/contribute-to-docs).

## Banners and screenshots

We automatically look for images in the repository README, skipping build badges, status shields, and SVGs. Images you attach directly in `/submit` (or via **Cover image link** on the website form) take priority over README images.

We copy up to four PNG, JPEG, WebP, or GIF images into the site (at most 4 MB each, 8 MB total). The first imported image becomes the card cover; the rest appear on the game page. Automatic imports support GitHub, GitLab, and Discord attachments.

## Credit and automatic updates

The page credits the repository owner reported by GitHub or GitLab (linked to their profile) alongside your Discord username when supplied. Once listed, the site's automated release watcher checks your repository's releases and keeps the page's latest version, download link, and supported OS tags up to date automatically.

## Editing your page

You can update your game page anytime in two ways:

- **In Discord with `/update-game`:** once your Discord account is linked to your GitHub account (via `/admin` or `/link`), run:
  ```text
  /update-game slug:your-game status:Playable news:Save states and widescreen now work.
  ```
  Notes appear under **What's new** on the page and are announced in `#website`.
- **In the web editor (`/admin`):** sign in with the GitHub account that owns the repository to edit the text, upload or replace screenshots, and publish directly. Changes go live within a couple of minutes.

Submitting the same repository again will not create a duplicate or overwrite an existing page. Removed repositories cannot be resubmitted to bypass moderation; reach out in Discord if a project needs another look.
