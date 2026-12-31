# Discord Bot & Automated Site Watchers

Automation is split cleanly into two zero-cost pieces so scheduled jobs never touch a local git checkout:

## 1. Cloudflare Worker Cron Triggers (`server/cron.ts`, 24/7 Free Tier)

Configured in `wrangler.jsonc` (`"crons": ["*/15 * * * *"]`) and backed by the `bot_state` table in D1 (`migrations/0005_bot_state.sql`):

- **Release watcher (`pollReleases`)**: checks 6 game repos per 15-minute tick via GitHub `releases.atom` / GitLab API using `scripts/release-rank.mjs` and `scripts/github-web.mjs`. Commits `release`, `download`, and `updated` frontmatter via the GitHub API and announces new releases in `DISCORD_WEBSITE_CHANNEL_ID`.
- **Site change announcer (`pollSiteChanges`)**: compares `main` since the last recorded SHA using `scripts/site-changes.mjs` and posts concise reader-visible change summaries to `DISCORD_WEBSITE_CHANNEL_ID`.
- **Contributor role sync (`syncContributorRoles`, every 4th tick / hourly)**: grants the `RPTK contributor` role (`1550041387217719327`) to listed creators and linked D1 users via Discord REST.

Required Worker secrets/vars: `GITHUB_TOKEN`, `DISCORD_BOT_TOKEN`, `DISCORD_WEBSITE_CHANNEL_ID`, and optional `DISCORD_GUILD_ID`.

## 2. Slim Interactive Mac Bot (`bot/`)

Runs via `npm run discord-agent` (`bot/index.mjs`, installed as a macOS `launchd` agent with `bot/install.sh`).

### Adaptive Q&A & Auto-Refreshing Voice Learning
Instead of a giant hardcoded prompt or manual scrape scripts, conversational replies run through a fast, zero-API-cost single-turn pipeline:

- **Editable voice card (`bot/voice-guide.md`)**: ~35 lines, hot-reloaded on file change without restarting. Uses an adaptive peer register (terse, friendly, mechanism-first in casual chat; crisp with `<url>` links for technical/docs help).
- **Passive rolling voice memory (`bot/voice.mjs`)**: watches public guild channels (excluding private/admin/bot/NSFW channels) and silently records the owner's real `(context -> reply)` exchanges (rolling window of 120 pairs) plus **implicit corrections** whenever the owner replies directly to a bot message (rolling window of 30 corrections). Auto-backfills on startup if empty or older than 7 days, stored mode-600 in `~/Library/Application Support/RetroPortingToolkitDiscordAgent/state/voice-memory.json` (never committed to git). Existing `voice-examples.json` is migrated automatically.
- **Dynamic per-turn retrieval (`bot/qa.mjs` + `bot/github.mjs`)**:
  - BM25 + title/slug/tag search over published `data/` and `data/team.json` (drafts excluded), combining the message with recent channel context so follow-ups and bare `@Bot` pings work naturally.
  - Parallel allowlisted live GitHub prefetch (`PRs`, `issues`, `releases`, `commits`) with a 90s cache and unmetered Atom-feed fallback, so live repo questions finish in a single fast `claude -p --tools ""` turn.
  - Selects only the top 6 mode/topic-matched voice pairs + up to 3 relevant owner corrections per turn.
  - Output guardrails block sensitive leaks, suppress embed previews (`<url>`), clean em/en dashes, and fall back to concise page links if `claude` is unavailable.

### Commands & Triggers

| Command / Trigger | Backend | Checkout impact |
|---|---|---|
| `@Bot <message>`, bare `@Bot`, or reply | Adaptive Q&A (`bot/qa.mjs` + `bot/github.mjs` + `bot/voice.mjs`) | Read-only |
| `/submit url [title] [description] [image]` (or `@Bot submit <url>`) | `POST /api/submissions` | None (GitHub API) |
| `/update-game slug [status] [description] [news]` | Signed `/api/cms/wiki/bridge` (`game-update`) | None (GitHub API) |
| `/wiki-edit page instructions` / `/wiki-new section title facts` | Sandboxed prose draft + `/api/cms/wiki/bridge` | None (GitHub API) |
| `/link code` | Signed `/api/cms/wiki/bridge` (`link`) | None (D1) |
| `/status` | Shows voice memory stats | None |

Answers come from `claude` with no tools, in safe mode, outside any checkout, so it never sees the owner's instructions, skills or connected services. It is still told the account's email address, so an answer containing that in any form is held back.

There is no command that runs a coding agent or pushes code from Discord. The owner had `/task` removed on 2026-12-31; do not bring it back.

## Keychain & Setup

1. Store secrets in macOS Keychain:
   - `retroportingtoolkit-discord-bot` (`DISCORD_BOT_TOKEN`)
   - Optional: `retroportingtoolkit-wiki-bridge` (`WIKI_BRIDGE_SECRET`; falls back to bot token if unset)
2. Register slash commands once: `DISCORD_BOT_TOKEN=... DISCORD_APP_ID=... npm run discord-agent:register`
3. Optional manual voice backfill/stats: `DISCORD_BOT_TOKEN=... npm run discord-agent:voice`
4. Install/restart launchd service: `./bot/install.sh`
