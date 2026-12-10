# Discord Bot & Automated Site Watchers

Automation is split cleanly into two zero-cost pieces so scheduled jobs never touch a local git checkout:

## 1. Cloudflare Worker Cron Triggers (`server/cron.ts`, 24/7 Free Tier)

Configured in `wrangler.jsonc` (`"crons": ["*/15 * * * *"]`) and backed by the `bot_state` table in D1 (`migrations/0005_bot_state.sql`):

- **Release watcher (`pollReleases`)**: checks 6 game repos per 15-minute tick via GitHub `releases.atom` / GitLab API using `scripts/release-rank.mjs` and `scripts/github-web.mjs`. Commits `release`, `download`, and `updated` frontmatter via the GitHub API and announces new releases in `DISCORD_WEBSITE_CHANNEL_ID`.
- **Site change announcer (`pollSiteChanges`)**: compares `main` since the last recorded SHA using `scripts/site-changes.mjs` and posts concise reader-visible change summaries to `DISCORD_WEBSITE_CHANNEL_ID`.
- **Contributor role sync (`syncContributorRoles`, every 4th tick / hourly)**: grants the `RPTK contributor` role (`1550041387217719327`) to listed creators and linked D1 users via Discord REST.

Required Worker secrets/vars: `GITHUB_TOKEN`, `DISCORD_BOT_TOKEN`, `DISCORD_WEBSITE_CHANNEL_ID`, and optional `DISCORD_GUILD_ID`.

## 2. Slim Interactive Mac Bot (`bot/`)

Runs via `npm run discord-agent` (`bot/index.mjs`, installed as a macOS `launchd` agent with `bot/install.sh`). Uses Discord Slash Commands (register once with `npm run discord-agent:register`):

| Command / Trigger | Backend | Checkout impact |
|---|---|---|
| `@Bot <question>` or reply | In-memory index of published `data/` + sandboxed `claude -p --tools ""` (falls back to keyword search) | Read-only |
| `/submit url [title] [description] [image]` | `POST /api/submissions` | None (GitHub API) |
| `/update-game slug [status] [description] [news]` | Signed `/api/cms/wiki/bridge` (`game-update`) | None (GitHub API) |
| `/wiki-edit page instructions` / `/wiki-new section title facts` | Sandboxed prose draft + `/api/cms/wiki/bridge` | None (GitHub API) |
| `/link code` | Signed `/api/cms/wiki/bridge` (`link`) | None (D1) |
| `/task request` (maintainers only) | Isolated disposable `git worktree` under `/tmp`, runs `typecheck` / `check:content` / `build` / `test`, commits & pushes | Never touches live working checkout |
| `/status` / `/stop` | Inspects or aborts active `/task` | None |

## Keychain & Setup

1. Store secrets in macOS Keychain:
   - `retroportingtoolkit-discord-bot` (`DISCORD_BOT_TOKEN`)
   - Optional: `retroportingtoolkit-wiki-bridge` (`WIKI_BRIDGE_SECRET`; falls back to bot token if unset)
2. Register slash commands once: `DISCORD_BOT_TOKEN=... DISCORD_APP_ID=... npm run discord-agent:register`
3. Install/restart launchd service: `./bot/install.sh`
