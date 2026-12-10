# retroportingtoolkit.com

Live published site, not a template. Preserve real `data/` content and brand/domain/byline unless asked to change them.

- **Publishing:** read `docs/AUTHORING.md`. Content lives in `data/<kind>/<nn>_<slug>/index.md`; `docs` nest 1–2 levels by section. `draft: true` removes listings/feeds/sitemap/search/llms.txt while keeping the direct URL. Folder names define URL identity.
- **Deployments:** pushing `main` deploys production via Cloudflare Workers Builds (`wrangler.jsonc`; check the `Workers Builds: retroportingtoolkit` check run on the commit). Before pushing code/config/content changes, run `npm run typecheck`, `npm run check:content`, `npm run build`, and `npm run test`. Publish only ready material; use `draft: true` instead of holding dirty work. If a `main` commit has no `Workers Builds: retroportingtoolkit` check after 5 minutes, do not push extra commits to retrigger it — inform the owner.
- **Brand & Styling:** brand strings live in `src/lib/site.ts`. Keep route-scoped CSS in `src/styles/` (`admin.css` must stay isolated inside `src/components/admin/AdminApp.tsx` so public pages never load it).
- **Content Validation:** `scripts/cms-validate.mjs` is the single validator shared by `/api/cms`, `/api/submissions`, and `npm run check:content` (`scripts/audit-content.mjs`). Any new content rule goes in `scripts/cms-validate.mjs` plus a test in `tests/content.test.ts` or `tests/worker-cms.test.ts`.
- **Architecture:** Astro 6 static build (`src/lib/content.ts` + `src/lib/markdown.ts` compile `data/` once at build time; zero React on public pages). Production Worker (`worker/index.ts` → `server/`) and local `astro dev` share one API implementation (`GitHubRepoStore` vs `LocalFsRepoStore`). Update `public/agent.md` when authoring requirements change.
- **Headers & Redirects:** `public/_headers` sets immutable 1-year caching for hashed `/_astro/*`, `/media/*`, and `/fonts/*`, and stale-while-revalidate for stable-URL media. Redirects/rewrites live in `public/_redirects`.
- **D1 Migrations:** SQL migrations live in `migrations/` (`0001..0005`). Apply with `npx wrangler d1 migrations apply retroportingtoolkit-access --remote` before deploying schema-dependent changes.
- **Discord & Org:** see `docs/DISCORD.md` for Worker Crons + `bot/` slash-command agent (isolated `git worktree` — never mutates your checkout) and `docs/ORG-ACCESS.md` for org repo access.
- **Git Identity:** org commits use `Shokunin <30949000+tetrisgm@users.noreply.github.com>`, never personal email.
