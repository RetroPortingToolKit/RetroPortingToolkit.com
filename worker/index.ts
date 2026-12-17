// Cloudflare Worker for retroportingtoolkit.com.
// Static assets come directly from ./dist (wrangler.jsonc).
// This worker handles /api/* with native Cloudflare `env` (no Vercel shims)
// and runs free-tier 15-minute scheduled() release/site-change/role watchers.
import { HttpError, json, type Env } from "../server/env";
import { GitHubRepoStore, type RepoStore } from "../server/repoStore";
import { handleCms } from "../server/cmsApi";
import { handleSubmissions } from "../server/submissions";
import { handleNewsletter } from "../server/newsletter";
import { runScheduledTasks } from "../server/cron";
import { handleBetaPortal } from "../server/betaPortal";

function isPortal(path: string) {
  return path.startsWith("/beta/") || path === "/claim";
}

export async function handleApiRequest(
  request: Request,
  env: Env,
  storeOverride?: RepoStore,
): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, POST" } });
  }

  try {
    if (isPortal(pathname) || pathname.startsWith("/api/beta/")) {
      return await handleBetaPortal(request, env);
    }
    if (pathname === "/api/cms" || pathname.startsWith("/api/cms/")) {
      const store = storeOverride ?? new GitHubRepoStore(env);
      return await handleCms(request, env, store);
    }
    if (pathname === "/api/submissions") {
      const store = storeOverride ?? new GitHubRepoStore(env);
      return await handleSubmissions(request, env, store);
    }
    if (pathname === "/api/newsletter" || pathname.startsWith("/api/newsletter/")) {
      return await handleNewsletter(request, env);
    }
    return json({ error: "Not found" }, 404);
  } catch (err) {
    if (err instanceof HttpError) {
      return json({ error: err.message, ...(err.extra ?? {}) }, err.status);
    }
    return json(
      { error: "The request could not be completed. Reload to check its result before retrying." },
      503,
    );
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/") && !isPortal(pathname)) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response("Not found", { status: 404 });
    }
    return handleApiRequest(request, env);
  },

  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await runScheduledTasks(env);
  },
};
