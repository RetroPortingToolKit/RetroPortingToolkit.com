import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { handleApiRequest } from "../worker/index";
import { clearAuthCaches, safeReturnPath, signCookieValue } from "../server/cmsAuth";
import { hmacSignHex } from "../server/crypto";
import type { D1Database, D1PreparedStatement, Env } from "../server/env";
import type { RepoStore } from "../server/repoStore";

function createSqliteD1(): { sql: DatabaseSync; db: D1Database } {
  const sql = new DatabaseSync(":memory:");
  for (const mig of ["0001_wiki_access.sql", "0002_link_confirmation.sql", "0003_discord_login.sql"]) {
    sql.exec(fs.readFileSync(path.join(process.cwd(), "migrations", mig), "utf8"));
  }
  const db: D1Database = {
    prepare(query: string) {
      const make = (values: unknown[] = []): D1PreparedStatement => ({
        bind: (...next) => make(next),
        first: async <T>() => ((sql.prepare(query).get(...(values as never[])) ?? null) as T | null),
        all: async <T>() => ({ results: sql.prepare(query).all(...(values as never[])) as T[] }),
        run: async () => sql.prepare(query).run(...(values as never[])),
      });
      return make();
    },
    async batch(statements) {
      sql.exec("BEGIN");
      try {
        const res = [];
        for (const s of statements) res.push(await s.run());
        sql.exec("COMMIT");
        return res;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return { sql, db };
}

function makeMemoryStore(files: Record<string, string>): RepoStore {
  return {
    mode: "fs",
    async listTree() {
      return {
        headSha: "head-1",
        entries: Object.keys(files).map((p) => ({ path: p, type: "blob" as const, sha: `sha-${p}` })),
      };
    },
    async readFile(p) {
      return files[p] !== undefined ? { content: files[p], sha: `sha-${p}` } : null;
    },
    async readFilesBatch(paths) {
      const m = new Map<string, string>();
      for (const p of paths) if (files[p] !== undefined) m.set(p, files[p]);
      return m;
    },
    async commitChanges(opts) {
      if (opts.beforeRefUpdate) await opts.beforeRefUpdate();
      for (const f of opts.files ?? []) {
        files[f.path] = typeof f.content === "string" ? f.content : Buffer.from(f.content).toString("utf8");
      }
      for (const d of opts.deletes ?? []) delete files[d];
      return { sha: "commit-new" };
    },
    async listHistory() {
      return [];
    },
    async readRevision() {
      return { ref: "a", message: "", author: "", date: "", content: "", parent: "", current: "", latestRef: "a", files: [], deleted: false };
    },
  };
}

describe("Wiki access, OAuth PKCE, D1 suspensions, rate limits & Discord bridge", () => {
  const SECRET = "test-session-secret";
  const BRIDGE_SECRET = "bridge-dedicated-secret";
  let sql: DatabaseSync;
  let db: D1Database;
  let env: Env;
  let files: Record<string, string>;

  beforeEach(() => {
    clearAuthCaches();
    ({ sql, db } = createSqliteD1());
    files = {
      "data/docs/01_start/01_intro/index.md": '---\ntitle: "Intro"\nupdated: "2026-01-01"\n---\n\nOriginal docs.\n',
      "data/games/01_tomba/index.md": '---\ntitle: "Tomba!"\nrepo: "https://github.com/mstan/TombaRecomp"\nstatus: "Alpha"\n---\n\nGame body.\n',
    };
    env = {
      WIKI_ACCESS: db,
      CMS_SESSION_SECRET: SECRET,
      CMS_ALLOWED_LOGINS: "editor",
      CMS_DISCORD_CLIENT_ID: "dc-client",
      CMS_DISCORD_CLIENT_SECRET: "dc-secret",
      DISCORD_BOT_TOKEN: "bot-token",
      WIKI_BRIDGE_SECRET: BRIDGE_SECRET,
    };
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/guilds/") && url.includes("/members/")) {
        return Response.json({ roles: url.endsWith("999") ? ["1522645500724121620"] : [] });
      }
      return Response.json({}, { status: 404 });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    sql.close();
  });

  it("starts Discord OAuth with identify-only scope and PKCE S256", async () => {
    const res = await handleApiRequest(
      new Request("https://site.test/api/cms/auth/discord/start"),
      env,
      makeMemoryStore(files),
    );
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.searchParams.get("scope")).toBe("identify");
    expect(loc.searchParams.get("code_challenge_method")).toBe("S256");
    expect(loc.searchParams.get("code_challenge")).toBeTruthy();
  });

  it("blocks suspended users with 403 and returns real 429 (not 503) on hourly rate limit", async () => {
    sql.exec("INSERT INTO wiki_users (github_id, login, docs, suspended) VALUES ('2', 'editor', 1, 0)");
    const cookie = await signCookieValue(SECRET, {
      sub: "editor",
      githubId: "2",
      via: "github",
      exp: Date.now() + 60_000,
    });

    // Exhaust hourly limit (window count = 60 already)
    const win = Math.floor(Date.now() / 3_600_000);
    sql.exec(`INSERT INTO wiki_limits (identity, window, count) VALUES ('editor', ${win}, 60)`);

    const saveReq = () =>
      new Request("https://site.test/api/cms/save", {
        method: "POST",
        headers: {
          cookie: `cms_session=${cookie}`,
          origin: "https://site.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          id: "data/docs/01_start/01_intro/index.md",
          expectedBase: "sha-data/docs/01_start/01_intro/index.md",
          raw: '---\ntitle: "Intro"\n---\n\nUpdated.\n',
        }),
      });

    const limited = await handleApiRequest(saveReq(), env, makeMemoryStore(files));
    expect(limited.status).toBe(429);

    // Clear limit, suspend user -> 403
    sql.exec("DELETE FROM wiki_limits");
    sql.exec("UPDATE wiki_users SET suspended = 1 WHERE login = 'editor'");
    const suspended = await handleApiRequest(saveReq(), env, makeMemoryStore(files));
    expect(suspended.status).toBe(403);
  });

  it("verifies signed bridge HMAC, protects frontmatter on wiki-save, and authorizes game-update", async () => {
    const store = makeMemoryStore(files);
    const callBridge = async (payload: Record<string, unknown>, secret = BRIDGE_SECRET) => {
      const body = JSON.stringify(payload);
      const ts = String(Date.now());
      const sig = await hmacSignHex(secret, `${ts}\n${body}`);
      return handleApiRequest(
        new Request("https://site.test/api/cms/wiki/bridge", {
          method: "POST",
          headers: { "x-rpt-time": ts, "x-rpt-signature": sig },
          body,
        }),
        env,
        store,
      );
    };

    // Wrong HMAC secret -> 401
    const bad = await callBridge({ discordId: "999", action: "check" }, "wrong");
    expect(bad.status).toBe(401);

    // Trusted role -> canPublish true
    const okCheck = await callBridge({ discordId: "999", action: "check" });
    expect(okCheck.status).toBe(200);
    expect(await okCheck.json()).toMatchObject({ canPublish: true, canDocs: true });

    // wiki-save updates body while preserving original frontmatter title
    const wikiSave = await callBridge({
      discordId: "999",
      discordName: "shokunin",
      action: "wiki-save",
      payload: { page: "/docs/start/intro", body: "New verified body." },
    });
    expect(wikiSave.status).toBe(200);
    expect(files["data/docs/01_start/01_intro/index.md"]).toContain('title: "Intro"');
    expect(files["data/docs/01_start/01_intro/index.md"]).toContain("New verified body.");

    // game-update rejected for unlinked stranger (discordId 555)
    const denied = await callBridge({
      discordId: "555",
      discordName: "stranger",
      action: "game-update",
      payload: { slug: "tomba", status: "Hacked" },
    });
    expect(denied.status).toBe(403);

    // Link mstan's GitHub to discordId 555 -> game-update succeeds!
    sql.exec("INSERT INTO wiki_users (github_id, login, discord_id) VALUES ('10', 'mstan', '555')");
    const allowed = await callBridge({
      discordId: "555",
      discordName: "gamemaster",
      action: "game-update",
      payload: { slug: "tomba", status: "Beta", news: "New widescreen fix" },
    });
    expect(allowed.status).toBe(200);
    expect(files["data/games/01_tomba/index.md"]).toMatch(/status:\s*"?Beta"?/);
    expect(files["data/games/01_tomba/index.md"]).toContain("New widescreen fix");
  });

  it("sanitizes OAuth return paths so deep links stay strictly same-origin", () => {
    expect(safeReturnPath("/blog/ridge-racer-forever-and-wipeout-forever?edit=1")).toBe(
      "/blog/ridge-racer-forever-and-wipeout-forever?edit=1",
    );
    expect(safeReturnPath("/admin?at=%2Fblog%2Ftest")).toBe("/admin?at=%2Fblog%2Ftest");
    expect(safeReturnPath("https://evil.example/steal")).toBe("/admin");
    expect(safeReturnPath("//evil.example/steal")).toBe("/admin");
    expect(safeReturnPath("/blog/ok\r\nSet-Cookie: bad=1")).toBe("/admin");
    expect(safeReturnPath(null)).toBe("/admin");
  });
});
