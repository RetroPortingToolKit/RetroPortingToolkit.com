// Fast, allowlisted single-turn GitHub context prefetcher for the Discord bot.
// Detects when a question asks about PRs, issues, releases, or recent commits
// on repositories linked from published site pages, prefetches them in parallel
// (~200-400ms with a 90s cache and Atom-feed fallback), and injects concise
// structured facts so the model answers in one turn with zero tool loops.
import { branchCommits, releasesFromFeed } from "../scripts/github-web.mjs";

const CACHE_TTL_MS = 90_000;
const FETCH_TIMEOUT_MS = 2_500;
const cache = new Map(); // key -> { at, value }

const PR_RE = /\b(?:pr|prs|pull\s*requests?|merged|merge|review|open\s+pr|contributor|contributed)\b|#\d+/i;
const ISSUE_RE = /\b(?:issues?|bugs?|crashes?|crashing|broken|freeze|freezes|regression|fixed)\b|#\d+/i;
const RELEASE_RE = /\b(?:releases?|versions?|latest|v\d+\.\d+|downloads?|updates?|updated|builds?|binaries|changelog)\b/i;
const COMMIT_RE = /\b(?:commits?|activity|active|alive|dead|stale|progress|pushed|recent|branch|working\s+on|status|repo|github)\b/i;

export function parseGitHubRepo(url) {
  const m = String(url || "").match(/^https?:\/\/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+?)(?:\.git)?(?:\/|$)/i);
  return m ? m[1] : null;
}

export function detectGitHubNeeds(query) {
  const text = String(query || "");
  const prs = PR_RE.test(text);
  const issues = ISSUE_RE.test(text);
  const releases = RELEASE_RE.test(text);
  const commits = COMMIT_RE.test(text);
  return { prs, issues, releases, commits, any: prs || issues || releases || commits };
}

/** Build the set of allowlisted repos & owners from published catalog pages. */
export function buildRepoAllowlist(pages) {
  const repos = new Set();
  const owners = new Set();
  for (const p of pages) {
    const slug = parseGitHubRepo(p.repo);
    if (!slug) continue;
    repos.add(slug.toLowerCase());
    owners.add(slug.split("/")[0].toLowerCase());
  }
  return { repos, owners };
}

/** Pick up to 2 allowlisted GitHub repos relevant to this query & matched pages. */
export function selectTargetRepos(query, matchedPages, allPages, limit = 2) {
  const { repos, owners } = buildRepoAllowlist(allPages);
  const out = [];
  const seen = new Set();
  const add = (slug) => {
    if (!slug) return;
    const low = slug.toLowerCase();
    const owner = low.split("/")[0];
    if (!repos.has(low) && !owners.has(owner)) return;
    if (seen.has(low)) return;
    seen.add(low);
    out.push(slug);
  };

  // 1. Explicit github.com/owner/repo URLs in the query/context (if allowlisted).
  for (const m of String(query || "").matchAll(/github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/gi)) {
    add(m[1].replace(/\.git$/i, ""));
  }
  // 2. Top BM25-matched site pages that link to a GitHub repo.
  for (const p of matchedPages || []) {
    if (out.length >= limit) break;
    add(parseGitHubRepo(p.repo));
  }
  return out.slice(0, limit);
}

async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await fn();
  if (value !== undefined) cache.set(key, { at: Date.now(), value });
  return value;
}

function ghHeaders(token) {
  const h = {
    accept: "application/vnd.github+json",
    "user-agent": "retroportingtoolkit-discord-bot",
  };
  if (token) h.authorization = `Bearer ${token}`;
  return h;
}

async function ghJson(url, token, fetcher) {
  const r = await fetcher(url, {
    headers: ghHeaders(token),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!r.ok) return null;
  return r.json();
}

export async function prefetchGitHubContext({
  query,
  matchedPages,
  allPages,
  token = process.env.GITHUB_TOKEN || "",
  fetcher = fetch,
}) {
  const needs = detectGitHubNeeds(query);
  if (!needs.any) return "";

  const targets = selectTargetRepos(query, matchedPages, allPages, 2);
  if (!targets.length) return "";

  const blocks = await Promise.all(
    targets.map(async (repo) => {
      const lines = [`Repo: ${repo} (<https://github.com/${repo}>)`];
      const tasks = [];

      if (needs.releases || needs.commits) {
        tasks.push(
          cached(`rel:${repo}`, async () => {
            const api = await ghJson(`https://api.github.com/repos/${repo}/releases?per_page=3`, token, fetcher).catch(() => null);
            if (Array.isArray(api) && api.length) {
              return api.map((r) => ({
                tag: r.tag_name || r.name,
                date: String(r.published_at || r.created_at || "").slice(0, 10),
                url: r.html_url,
                pre: Boolean(r.prerelease),
              }));
            }
            const feed = await releasesFromFeed(repo, fetcher).catch(() => null);
            return Array.isArray(feed) ? feed.slice(0, 3) : [];
          }).then((rels) => {
            if (rels?.length) {
              lines.push(
                "Releases: " +
                  rels
                    .map((r) => `${r.tag}${r.pre ? " (pre)" : ""}${r.date ? ` [${r.date}]` : ""} <${r.url}>`)
                    .join("; "),
              );
            }
          }),
        );
      }

      if (needs.prs) {
        tasks.push(
          cached(`pr:${repo}`, async () => {
            const data = await ghJson(
              `https://api.github.com/repos/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=8`,
              token,
              fetcher,
            ).catch(() => null);
            return Array.isArray(data) ? data : null;
          }).then((prs) => {
            if (prs?.length) {
              lines.push("Recent PRs:");
              for (const pr of prs.slice(0, 6)) {
                const state = pr.merged_at ? `merged ${String(pr.merged_at).slice(0, 10)}` : pr.state;
                const by = pr.user?.login || "unknown";
                lines.push(`- #${pr.number} [${state}] "${String(pr.title || "").slice(0, 90)}" by ${by} <${pr.html_url}>`);
              }
            }
          }),
        );
      }

      if (needs.issues) {
        tasks.push(
          cached(`iss:${repo}`, async () => {
            const data = await ghJson(
              `https://api.github.com/repos/${repo}/issues?state=all&sort=updated&direction=desc&per_page=10`,
              token,
              fetcher,
            ).catch(() => null);
            return Array.isArray(data) ? data.filter((i) => !i.pull_request) : null;
          }).then((issues) => {
            if (issues?.length) {
              lines.push("Recent issues:");
              for (const iss of issues.slice(0, 5)) {
                const date = String(iss.updated_at || iss.created_at || "").slice(0, 10);
                const by = iss.user?.login || "unknown";
                lines.push(`- #${iss.number} [${iss.state} ${date}] "${String(iss.title || "").slice(0, 90)}" by ${by} <${iss.html_url}>`);
              }
            }
          }),
        );
      }

      if (needs.commits && !needs.prs) {
        tasks.push(
          cached(`com:${repo}`, async () => {
            const data = await ghJson(
              `https://api.github.com/repos/${repo}/commits?per_page=5`,
              token,
              fetcher,
            ).catch(() => null);
            if (Array.isArray(data) && data.length) {
              return data.map((c) => ({
                sha: String(c.sha || "").slice(0, 7),
                title: String(c.commit?.message || "").split("\n")[0].slice(0, 90),
                by: c.author?.login || c.commit?.author?.name || "",
                date: String(c.commit?.author?.date || "").slice(0, 10),
              }));
            }
            const feed = await branchCommits(repo, "main", fetcher).catch(() => null);
            return Array.isArray(feed)
              ? feed.slice(0, 5).map((c) => ({
                  sha: c.sha.slice(0, 7),
                  title: c.title.slice(0, 90),
                  by: "",
                  date: String(c.date || "").slice(0, 10),
                }))
              : [];
          }).then((commits) => {
            if (commits?.length) {
              lines.push("Recent commits:");
              for (const c of commits.slice(0, 4)) {
                lines.push(`- ${c.sha} [${c.date}] ${c.title}${c.by ? ` (${c.by})` : ""}`);
              }
            }
          }),
        );
      }

      await Promise.allSettled(tasks);
      return lines.length > 1 ? lines.join("\n") : "";
    }),
  );

  return blocks.filter(Boolean).join("\n\n");
}
