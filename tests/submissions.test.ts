import { afterEach, describe, expect, it, vi } from "vitest";
import { handleApiRequest } from "../worker/index";
import { isSafeMediaUrl, parseRepoUrl } from "../server/submissions";
import type { RepoStore } from "../server/repoStore";

function makeStore(initial: Record<string, string>): RepoStore {
  return {
    mode: "fs",
    async listTree() {
      return {
        headSha: "h1",
        entries: Object.keys(initial).map((p) => ({ path: p, type: "blob" as const, sha: "s" })),
      };
    },
    async readFile(p) {
      return initial[p] !== undefined ? { content: initial[p], sha: "s" } : null;
    },
    async readFilesBatch(paths) {
      const m = new Map<string, string>();
      for (const p of paths) if (initial[p] !== undefined) m.set(p, initial[p]);
      return m;
    },
    async commitChanges(opts) {
      for (const f of opts.files ?? []) {
        initial[f.path] = typeof f.content === "string" ? f.content : "<binary>";
      }
      return { sha: "c1" };
    },
    async listHistory() {
      return [];
    },
    async readRevision() {
      return { ref: "", message: "", author: "", date: "", content: "", parent: "", current: "", latestRef: "", files: [], deleted: false };
    },
  };
}

describe("public community submissions security & intake", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("canonicalizes valid GitHub/GitLab URLs and rejects SSRF / credentials / private IPs", () => {
    expect(parseRepoUrl("https://github.com/mstan/TombaRecomp.git")?.canonical).toBe(
      "https://github.com/mstan/TombaRecomp",
    );
    expect(parseRepoUrl("https://gitlab.com/team/port")?.host).toBe("gitlab");
    expect(parseRepoUrl("http://github.com/a/b")).toBeNull();
    expect(parseRepoUrl("https://user:pass@github.com/a/b")).toBeNull();
    expect(parseRepoUrl("https://evil.example/a/b")).toBeNull();

    expect(isSafeMediaUrl("https://raw.githubusercontent.com/a/b/main/shot.png")).toBe(true);
    expect(isSafeMediaUrl("https://127.0.0.1/shot.png")).toBe(false);
    expect(isSafeMediaUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeMediaUrl("http://raw.githubusercontent.com/a/b/main/shot.png")).toBe(false);
  });

  it("enforces origin/content-type guards, never leaks GITHUB_TOKEN to GitLab, and deduplicates", async () => {
    const files: Record<string, string> = { "data/submissions.json": "[]" };
    const store = makeStore(files);
    const seenHeaders: { url: string; auth: string | null }[] = [];

    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const h = new Headers(init?.headers);
      seenHeaders.push({ url, auth: h.get("authorization") });
      if (url.includes("gitlab.com/api/v4/projects/")) {
        return Response.json({
          name: "CoolPort",
          description: "A SNESRecomp native port",
          default_branch: "main",
          visibility: "public",
          created_at: "2026-10-01T00:00:00Z",
          last_activity_at: "2026-12-01T00:00:00Z",
        });
      }
      if (url.includes("README.md")) {
        return new Response("CoolPort is a complete static recompilation of a classic SNES title with widescreen and 60fps support.");
      }
      return new Response("", { status: 404 });
    });

    // Cross-origin -> 403
    const cross = await handleApiRequest(
      new Request("https://site.test/api/submissions", {
        method: "POST",
        headers: { origin: "https://evil.test", "content-type": "application/json" },
        body: "{}",
      }),
      {},
      store,
    );
    expect(cross.status).toBe(403);

    // Non-JSON -> 415
    const nonJson = await handleApiRequest(
      new Request("https://site.test/api/submissions", {
        method: "POST",
        headers: { origin: "https://site.test", "content-type": "text/plain" },
        body: "hi",
      }),
      {},
      store,
    );
    expect(nonJson.status).toBe(415);

    // Valid GitLab submission
    const ok = await handleApiRequest(
      new Request("https://site.test/api/submissions", {
        method: "POST",
        headers: {
          origin: "https://site.test",
          "content-type": "application/json",
          "cf-connecting-ip": "203.0.113.10",
        },
        body: JSON.stringify({ repo: "https://gitlab.com/alice/CoolPort" }),
      }),
      { GITHUB_TOKEN: "super-secret-gh-token" },
      store,
    );
    expect(ok.status).toBe(201);
    // Verify GitHub token was NEVER sent to gitlab.com!
    for (const req of seenHeaders) {
      if (req.url.includes("gitlab.com")) expect(req.auth).toBeNull();
    }
    const createdPage = Object.keys(files).find((k) => k.startsWith("data/games/"));
    expect(createdPage).toBeTruthy();
    expect(files[createdPage!]).toMatch(/platform:\s*"?super-nintendo"?/);

    // Immediate second submission from same CF IP -> 429
    const throttled = await handleApiRequest(
      new Request("https://site.test/api/submissions", {
        method: "POST",
        headers: {
          origin: "https://site.test",
          "content-type": "application/json",
          "cf-connecting-ip": "203.0.113.10",
        },
        body: JSON.stringify({ repo: "https://gitlab.com/alice/AnotherPort" }),
      }),
      {},
      store,
    );
    expect(throttled.status).toBe(429);

    // Duplicate repo from another IP -> 409
    const dup = await handleApiRequest(
      new Request("https://site.test/api/submissions", {
        method: "POST",
        headers: {
          origin: "https://site.test",
          "content-type": "application/json",
          "cf-connecting-ip": "203.0.113.11",
        },
        body: JSON.stringify({ repo: "https://gitlab.com/alice/CoolPort" }),
      }),
      {},
      store,
    );
    expect(dup.status).toBe(409);
  });
});
