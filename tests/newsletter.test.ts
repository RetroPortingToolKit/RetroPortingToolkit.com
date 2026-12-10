import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { handleApiRequest } from "../worker/index";
import {
  resetNewsletterSchemaFlag,
  signNewsletterToken,
  verifyNewsletterToken,
} from "../server/newsletter";
import type { D1Database, D1PreparedStatement, Env } from "../server/env";

function makeD1(): { sql: DatabaseSync; db: D1Database } {
  const sql = new DatabaseSync(":memory:");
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

describe("D1 Newsletter double opt-in & token security", () => {
  const SECRET = "newsletter-test-secret";
  let sql: DatabaseSync;
  let db: D1Database;
  let env: Env;

  beforeEach(() => {
    resetNewsletterSchemaFlag();
    ({ sql, db } = makeD1());
    env = { WIKI_ACCESS: db, NEWSLETTER_SECRET: SECRET };
  });

  afterEach(() => {
    sql.close();
  });

  it("signs, verifies, and rejects tampered or expired tokens", async () => {
    const now = Date.now();
    const token = await signNewsletterToken(SECRET, "Reader@Example.com", "confirm", now);
    const verified = await verifyNewsletterToken(SECRET, token, "confirm", now + 1000);
    expect(verified?.email).toBe("reader@example.com");

    // Wrong purpose rejected
    expect(await verifyNewsletterToken(SECRET, token, "unsubscribe", now + 1000)).toBeNull();
    // Tampered signature rejected
    expect(await verifyNewsletterToken(SECRET, `${token}x`, "confirm", now + 1000)).toBeNull();
    // Expired rejected
    expect(await verifyNewsletterToken(SECRET, token, "confirm", now + 20 * 86_400_000)).toBeNull();
  });

  it("handles subscribe -> safe GET confirm -> POST confirm -> POST unsubscribe in D1", async () => {
    // Invalid email -> 400
    const bad = await handleApiRequest(
      new Request("https://site.test/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "not-an-email" }),
      }),
      env,
    );
    expect(bad.status).toBe(400);

    // Honeypot -> 200 without writing row
    const bot = await handleApiRequest(
      new Request("https://site.test/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "bot@spam.test", company: "Spam Inc" }),
      }),
      env,
    );
    expect(bot.status).toBe(200);
    expect(sql.prepare("SELECT COUNT(*) as n FROM newsletter_subscribers").get()).toEqual({ n: 0 });

    // Real subscribe -> pending row in D1
    const sub = await handleApiRequest(
      new Request("https://site.test/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "fan@example.com" }),
      }),
      env,
    );
    expect(sub.status).toBe(200);
    expect(sql.prepare("SELECT status FROM newsletter_subscribers WHERE email = 'fan@example.com'").get()).toEqual({
      status: "pending",
    });

    // GET confirm renders form cleanly (no ?__sub= leak) and does NOT mutate status
    const confirmTok = await signNewsletterToken(SECRET, "fan@example.com", "confirm");
    const getConfirm = await handleApiRequest(
      new Request(`https://site.test/api/newsletter/confirm?token=${encodeURIComponent(confirmTok)}`),
      env,
    );
    const getHtml = await getConfirm.text();
    expect(getConfirm.status).toBe(200);
    expect(getHtml).toContain("/api/newsletter/confirm?token=");
    expect(getHtml).not.toContain("__sub=");
    expect(sql.prepare("SELECT status FROM newsletter_subscribers WHERE email = 'fan@example.com'").get()).toEqual({
      status: "pending",
    });

    // POST confirm activates subscription
    const postConfirm = await handleApiRequest(
      new Request(`https://site.test/api/newsletter/confirm?token=${encodeURIComponent(confirmTok)}`, {
        method: "POST",
      }),
      env,
    );
    expect(postConfirm.status).toBe(200);
    expect(sql.prepare("SELECT status FROM newsletter_subscribers WHERE email = 'fan@example.com'").get()).toEqual({
      status: "confirmed",
    });

    // POST unsubscribe removes row
    const unsubTok = await signNewsletterToken(SECRET, "fan@example.com", "unsubscribe");
    const postUnsub = await handleApiRequest(
      new Request(`https://site.test/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubTok)}`, {
        method: "POST",
      }),
      env,
    );
    expect(postUnsub.status).toBe(200);
    expect(sql.prepare("SELECT COUNT(*) as n FROM newsletter_subscribers").get()).toEqual({ n: 0 });
  });
});
