# retroportingtoolkit.com

The live site at **https://retroportingtoolkit.com** — an **Astro 6 static site** deployed on **Cloudflare Workers** (`wrangler.jsonc`) with Markdown content under `data/`, a unified CMS + Wiki + D1 Newsletter backend under `server/`, 24/7 Worker Cron watchers, and a slim Slash-Command Discord bot under `bot/`.

> **Pushing `main` deploys production** via Cloudflare Workers Builds. Use `draft: true` for unfinished pages.

## Quick Commands

```sh
npm install
npm run dev            # Astro dev + loopback /api/* CMS middleware
npm run typecheck      # tsc --noEmit
npm run check:content  # Validate all data/ markdown & local assets (<1s)
npm run build          # Static SSG build to dist/ (~5s)
npm run test           # Consolidated Vitest suite (<2s)
```

## Content Layout (`data/`)

```
data/
  about.md                       Hero and footer identity
  home.json                      Home page copy, stories, featured cards, and section titles
  team.json                      Team roster (/team)
  submissions.json               Community submission register
  hardware/<nn>_<slug>/index.md  Console toolchains and runtimes (/hardware/*)
  games/<nn>_<slug>/index.md     Recompiled games and community ports (/games/*)
  blog/<nn>_<slug>/index.md      Build logs, releases, press, and videos (/blog/*)
  docs/<nn>_<sec>/.../index.md   Documentation handbook (/docs/* + .md twins + /llms.txt)
```

Folder names define ordering and URL identity. Co-located `./file` media lives beside `index.md` and is hashed into `/media/` at build time. Read [`docs/AUTHORING.md`](docs/AUTHORING.md) for frontmatter and style rules.

## Architecture

- **Frontend (`src/`)**: Astro static pages with zero React on public routes (~12 KB raw JS site-wide for theme toggle, lazy `/search-index.json` command palette, Submit dialog, subscribe forms, games filter/sort, and hover card videos). `/admin` mounts an isolated React SPA (`src/components/admin/`) with its own scoped `admin.css`.
- **Unified Backend (`worker/` + `server/`)**: Cloudflare Worker handling `/api/cms/*`, `/api/submissions`, `/api/newsletter/*` (Cloudflare D1), and 15-minute `scheduled()` cron watchers (`server/cron.ts`). Local `astro dev` mounts the exact same handlers against the local filesystem.
- **Interactive Discord Bot (`bot/`)**: Slash-command bot (`/submit`, `/update-game`, `/wiki-edit`, `/wiki-new`, `/link`, `/task`, `/status`, `/stop`) plus read-only `@Bot` Q&A. Maintainer `/task` runs inside a disposable `git worktree` and never touches your working checkout.

## Documentation

- [`docs/AUTHORING.md`](docs/AUTHORING.md) — Content kinds, frontmatter, media, and house style
- [`docs/CMS.md`](docs/CMS.md) — `/admin` auth, D1 wiki access, atomic saves, and env vars
- [`docs/DISCORD.md`](docs/DISCORD.md) — Worker Cron watchers and interactive Discord bot
- [`docs/NEWSLETTER.md`](docs/NEWSLETTER.md) — D1 double opt-in newsletter and manual sending
- [`docs/ORG-ACCESS.md`](docs/ORG-ACCESS.md) — Org commit identity and repository access notes
