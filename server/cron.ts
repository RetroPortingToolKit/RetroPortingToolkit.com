import { GitHubClient, githubConfig } from "./github";
import { buildFrontmatter, todayIso } from "./cmsCore";
import { CONTRIBUTOR_ROLE, DEFAULT_GUILD } from "./cmsAuth";
import type { D1Database, Env } from "./env";
import { splitFrontmatterRaw } from "../scripts/cms-validate.mjs";
import { isNewsRelease, pickRelease, releaseDecision } from "../scripts/release-rank.mjs";
import { compareFiles, releasesFromFeed } from "../scripts/github-web.mjs";
import { changeReport, pageChanges } from "../scripts/site-changes.mjs";
import { SITE } from "../src/lib/site";
import { detectOsesFromAssetNames } from "../src/lib/catalogMeta";
import { migrateLegacyGistIfNeeded } from "./newsletter";

const BATCH_SIZE = 6; // Small per-tick slice keeps CPU well inside Cloudflare Workers Free Tier

let botStateReady = false;
async function ensureBotState(db: D1Database): Promise<void> {
  if (botStateReady) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS bot_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
    )
    .run();
  botStateReady = true;
}

async function getState<T>(db: D1Database, key: string, fallback: T): Promise<T> {
  const row = await db.prepare("SELECT value FROM bot_state WHERE key = ?").bind(key).first<{ value: string }>();
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

async function setState(db: D1Database, key: string, value: unknown): Promise<void> {
  await db
    .prepare(
      `INSERT INTO bot_state (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(key, JSON.stringify(value))
    .run();
}

async function postDiscordMessage(env: Env, channelId: string | undefined, content: string): Promise<void> {
  if (!env.DISCORD_BOT_TOKEN || !channelId || !content.trim()) return;
  await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: "POST",
    headers: {
      authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ content: content.slice(0, 1990), flags: 4 }),
  });
}

function parseRepoHost(repoUrl: string): { host: "github" | "gitlab"; slug: string } | null {
  const m = repoUrl.match(/^https:\/\/(github|gitlab)\.com\/([^/\s]+\/[^/\s]+)/i);
  if (!m) return null;
  return {
    host: m[1].toLowerCase() as "github" | "gitlab",
    slug: m[2].replace(/\.git$/i, "").replace(/\/$/, ""),
  };
}

/** Tick 1: Poll a slice of games for new GitHub/GitLab releases & commit via GitHub API. */
export async function pollReleases(
  env: Env,
  gh: GitHubClient,
  db: D1Database,
): Promise<{ checked: number; updated: number }> {
  const { entries } = await gh.listTree();
  const gamePaths = entries
    .filter((e) => e.type === "blob" && /^data\/games\/[^/]+\/index\.md$/.test(e.path))
    .map((e) => e.path)
    .sort();
  if (!gamePaths.length) return { checked: 0, updated: 0 };

  const state = await getState<{ cursor: number }>(db, "repo_updates", { cursor: 0 });
  const start = state.cursor % gamePaths.length;
  const slice: string[] = [];
  for (let i = 0; i < Math.min(BATCH_SIZE, gamePaths.length); i++) {
    slice.push(gamePaths[(start + i) % gamePaths.length]);
  }
  const files = await gh.readFilesBatch(slice);

  const commits: { path: string; content: string; title: string; tag: string; url: string; announce: boolean }[] = [];

  for (const p of slice) {
    const raw = files.get(p);
    if (!raw) continue;
    const { frontmatter, body } = splitFrontmatterRaw(raw);
    const fm = frontmatter as Record<string, unknown>;
    if (fm.draft === true || typeof fm.repo !== "string") continue;
    const ref = parseRepoHost(fm.repo);
    if (!ref) continue;

    let releases: { tag: string; url: string; date?: string }[] = [];
    try {
      if (ref.host === "github") {
        const raw = await releasesFromFeed(ref.slug);
        releases = (raw ?? []).flatMap((x) =>
          x?.tag && x?.url ? [{ tag: x.tag, url: String(x.url), date: x.date }] : [],
        );
      } else {
        const r = await fetch(
          `https://gitlab.com/api/v4/projects/${encodeURIComponent(ref.slug)}/releases?per_page=8`,
        );
        if (r.ok) {
          const parsed = (await r.json()) as { tag_name: string; _links?: { self?: string }; released_at?: string }[];
          releases = parsed.map((x) => ({
            tag: x.tag_name,
            url: x._links?.self || `https://gitlab.com/${ref.slug}/-/releases/${encodeURIComponent(x.tag_name)}`,
            date: x.released_at,
          }));
        }
      }
    } catch {
      continue;
    }

    if (!releases.length) continue;
    const pick = pickRelease(releases);
    const recorded = typeof fm.release === "string" ? fm.release : "";
    const recordedUrl = typeof fm.download === "string" ? fm.download : "";
    const decision = (releaseDecision as (opts: {
      recorded: string;
      recordedUrl: string;
      pick: { tag: string; url: string; date?: string } | null;
      feedTags?: string[];
    }) => "write" | "review" | "seen")({
      recorded,
      recordedUrl,
      pick,
      feedTags: releases.map((r) => r.tag),
    });
    if (decision !== "write" || !pick) continue;

    let detectedOses: string[] = [];
    if (ref.host === "github") {
      try {
        const headers: Record<string, string> = {
          accept: "application/vnd.github+json",
          "user-agent": "retroportingtoolkit-worker/2.0",
        };
        if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
        const relRes = await fetch(
          `https://api.github.com/repos/${ref.slug}/releases/tags/${encodeURIComponent(pick.tag)}`,
          { headers },
        );
        if (relRes.ok) {
          const relJson = (await relRes.json()) as { assets?: { name?: string }[] };
          const names = (relJson.assets || []).map((a) => a.name || "").filter(Boolean);
          detectedOses = detectOsesFromAssetNames(names);
        }
      } catch {}
    }

    const nextFm = {
      ...fm,
      release: pick.tag,
      download: pick.url,
      ...(detectedOses.length ? { oses: detectedOses } : {}),
      updated: (pick.date || todayIso()).slice(0, 10),
    };
    const nextRaw = buildFrontmatter(nextFm, body);
    const slug = p.split("/")[2]?.replace(/^\d+_/, "") ?? "";
    commits.push({
      path: p,
      content: nextRaw,
      title: typeof fm.title === "string" ? fm.title : slug,
      tag: pick.tag,
      url: `${SITE.url}/games/${slug}`,
      announce: Boolean(recorded) && isNewsRelease({ tag: recorded, at: typeof fm.updated === "string" ? fm.updated : "" }, pick),
    });
  }

  if (commits.length) {
    const message =
      commits.length === 1
        ? `Record ${commits[0].tag} for ${commits[0].title}`
        : `Record ${commits.length} releases`;
    await gh.commitChanges({
      files: commits.map((c) => ({ path: c.path, content: c.content })),
      message,
      author: { name: "Shokunin", email: "30949000+tetrisgm@users.noreply.github.com" },
    });

    const news = commits.filter((c) => c.announce);
    if (news.length) {
      const lines = news.map((c) => `• **${c.title}** ${c.tag} — ${c.url}`);
      await postDiscordMessage(env, env.DISCORD_WEBSITE_CHANNEL_ID, `New releases:\n${lines.join("\n")}`);
    }
  }

  state.cursor = (start + slice.length) % gamePaths.length;
  await setState(db, "repo_updates", state);
  return { checked: slice.length, updated: commits.length };
}

/** Tick 2: Announce reader-visible commits on main to #website. */
export async function pollSiteChanges(
  env: Env,
  gh: GitHubClient,
  db: D1Database,
): Promise<{ announced: number }> {
  const state = await getState<{ lastSha?: string }>(db, "site_changes", {});
  const head = await gh.getBranchHead();
  if (!state.lastSha) {
    await setState(db, "site_changes", { lastSha: head.commitSha });
    return { announced: 0 };
  }
  if (state.lastSha === head.commitSha) return { announced: 0 };

  const repoSlug = `${gh.cfg.owner}/${gh.cfg.repo}`;
  const files = await compareFiles(repoSlug, state.lastSha, head.commitSha).catch(() => null);
  await setState(db, "site_changes", { lastSha: head.commitSha });
  if (!files) return { announced: 0 };

  const pages = pageChanges(files);
  const report = changeReport(pages, { siteUrl: SITE.url });
  if (report) {
    await postDiscordMessage(env, env.DISCORD_WEBSITE_CHANNEL_ID, report);
    return { announced: pages.length };
  }
  return { announced: 0 };
}

/** Tick 3 (hourly): Grant RPTK contributor role to repo owners in Discord. */
export async function syncContributorRoles(
  env: Env,
  gh: GitHubClient,
  db: D1Database,
): Promise<{ granted: number }> {
  if (!env.DISCORD_BOT_TOKEN) return { granted: 0 };
  const guild = env.DISCORD_GUILD_ID || DEFAULT_GUILD;
  const { entries } = await gh.listTree();
  const paths = entries
    .filter((e) => e.type === "blob" && /^data\/(games|hardware)\/[^/]+\/index\.md$/.test(e.path))
    .map((e) => e.path);
  const files = await gh.readFilesBatch(paths);

  const discordNames = new Set<string>();
  for (const raw of files.values()) {
    try {
      const fm = splitFrontmatterRaw(raw).frontmatter as { creator?: { discord?: string } };
      if (fm.creator?.discord) discordNames.add(fm.creator.discord.toLowerCase().replace(/^@/, ""));
    } catch {}
  }

  const linked = await db
    .prepare("SELECT discord_id FROM wiki_users WHERE discord_id IS NOT NULL AND suspended = 0")
    .all<{ discord_id: string }>();
  const targetIds = new Set(linked.results.map((r) => r.discord_id));

  const membersRes = await fetch(`https://discord.com/api/v10/guilds/${guild}/members?limit=1000`, {
    headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
  });
  if (!membersRes.ok) return { granted: 0 };
  const members = (await membersRes.json()) as {
    user: { id: string; username: string };
    roles: string[];
  }[];

  let granted = 0;
  for (const m of members) {
    if (m.roles.includes(CONTRIBUTOR_ROLE)) continue;
    if (!targetIds.has(m.user.id) && !discordNames.has(m.user.username.toLowerCase())) continue;
    const put = await fetch(
      `https://discord.com/api/v10/guilds/${guild}/members/${m.user.id}/roles/${CONTRIBUTOR_ROLE}`,
      { method: "PUT", headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}` } },
    );
    if (put.ok) granted++;
  }
  return { granted };
}

/** Main Cloudflare Worker `scheduled()` entrypoint (runs every 15 minutes on Free Tier). */
export async function runScheduledTasks(
  env: Env,
): Promise<{ releases: number; changes: number; roles: number }> {
  if (!env.WIKI_ACCESS || !env.GITHUB_TOKEN) return { releases: 0, changes: 0, roles: 0 };
  await ensureBotState(env.WIKI_ACCESS);
  await migrateLegacyGistIfNeeded(env).catch(() => {});
  const gh = new GitHubClient(githubConfig(env));

  const tick = (await getState<{ n: number }>(env.WIKI_ACCESS, "cron_tick", { n: 0 })).n + 1;
  await setState(env.WIKI_ACCESS, "cron_tick", { n: tick });

  const rel = await pollReleases(env, gh, env.WIKI_ACCESS).catch(() => ({ checked: 0, updated: 0 }));
  const chg = await pollSiteChanges(env, gh, env.WIKI_ACCESS).catch(() => ({ announced: 0 }));
  const roles =
    tick % 4 === 0
      ? await syncContributorRoles(env, gh, env.WIKI_ACCESS).catch(() => ({ granted: 0 }))
      : { granted: 0 };

  return { releases: rel.updated, changes: chg.announced, roles: roles.granted };
}
