# CMS, Wiki Access & API

`/admin` is a standalone React island (`src/components/admin/`) served at `/admin` with its CSS scoped out of public pages. Both production (Cloudflare Worker `worker/index.ts`) and local dev (`astro dev` loopback middleware) run the **same** `server/cmsApi.ts` + `server/cmsCore.ts` code, differing only in their `RepoStore` (`GitHubRepoStore` vs `LocalFsRepoStore`).

## Authentication & Access Model

Four identity paths, enforced server-side in `server/cmsAuth.ts` and backed by the private `WIKI_ACCESS` D1 database (`migrations/0001..0003`):

1. **GitHub OAuth (`/api/cms/auth/github/start`):**
   - **Org Admins** (`role === "admin"` on `CMS_ALLOWED_ORG`, cached 120s): full CMS + wiki moderation (grant/revoke docs, disable/enable users, protect docs, restore historical revisions, view audit log).
   - **Full Editors** (active org members or listed in `CMS_ALLOWED_LOGINS`): full read/write/create/rename/delete across `data/{hardware,games,blog,docs}`, `page:home` (`data/about.md` + `data/home.json`), and `data/team.json`.
   - **Scoped Game Owners**: any GitHub login owning a game page's `repo:` or `data/submissions.json` entry can edit only their own game pages (cannot alter `featured`, `provenance`, `submissionId`, `creator`, or `platform`).
2. **Discord OAuth2 (`/api/cms/auth/discord/start`, PKCE S256, `identify`-only):**
   - Verified members of the Discord guild automatically receive shared docs editing and creation inside existing sections.
   - Accounts can be linked across GitHub and Discord in `/admin` (via OAuth or `/link <code>`).
3. **Agent Bearer Tokens (`CMS_AGENT_KEYS`):**
   - Format: comma-separated `<login>:<label>:<sha256-hex>` secrets. Inherits full-editor rights for `<login>` (blocked if suspended in D1).
4. **Discord Bot Bridge (`/api/cms/wiki/bridge`):**
   - HMAC-SHA256 signed (`x-rpt-time` ±60s + `x-rpt-signature`) using `WIKI_BRIDGE_SECRET` (falls back to `DISCORD_BOT_TOKEN`). Supports `check`, `link`, `game-update`, `wiki-read`, `wiki-save`, and `wiki-new`.

A `suspended = 1` flag in `wiki_users` overrides all web CMS, OAuth, agent, and Discord bot permissions immediately.

## Atomic Saves & Validation

- All saves require `expectedBase` (`428` if missing, `409` if stale).
- Media uploads and asset deletions in `/admin` are staged client-side and committed **atomically in one commit** alongside `index.md`.
- Every save and page creation validates YAML syntax and local `./asset` references through `scripts/cms-validate.mjs` before committing to `main`.
- Deleting a game or blog post checks `data/home.json` (including bare `featured[].slug` and `featuredPost.slug` entries) and refuses with `409` if featured.

## Environment Variables & Secrets (`wrangler.jsonc` / Cloudflare Secrets)

- `CMS_REPO_OWNER`, `CMS_REPO_NAME`, `CMS_REPO_BRANCH` (default `main`)
- `CMS_ALLOWED_ORG`, `CMS_ALLOWED_LOGINS`, `CMS_AGENT_KEYS`
- `CMS_SESSION_SECRET`, `GITHUB_TOKEN`
- `CMS_GITHUB_CLIENT_ID`, `CMS_GITHUB_CLIENT_SECRET`
- `CMS_DISCORD_CLIENT_ID`, `CMS_DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `WIKI_BRIDGE_SECRET`

For the public HTTP API guide aimed at external agents, see [`public/agent.md`](../public/agent.md).
