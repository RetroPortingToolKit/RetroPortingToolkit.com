import { Script } from "node:vm";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../worker/index";
import { randomHex, sha256Hex } from "../server/crypto";
import type { AppOps, D1Database, D1PreparedStatement, Env } from "../server/env";

const origin = "https://retroportingtoolkit.com";
const game = "wipeout-forever";
const ridge = "ridge-racer-forever";
const base = "/beta/" + game;
const other = "/beta/" + ridge;
const api = "/api" + base + "/client/";
const ip = "192.0.2.11";
const wait = { email: "tester@example.org", controller: "Pad", platform: "macos", discs: "R4" };
const archive = "release.zip";
const cookieOf = (res: Response) => res.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
const step = (ms: number) => vi.setSystemTime(Date.now() + ms);
const jsonPost = (data: object, cookie = "") => ({
  method: "POST", body: JSON.stringify(data), headers: { origin, cookie, "content-type": "application/json" },
});

function d1(sql: DatabaseSync): D1Database {
  return {
    prepare(query) {
      const statement = (args: unknown[] = []): D1PreparedStatement => ({
        bind: (...values) => statement(values),
        first: async <T>() => (sql.prepare(query).get(...args as never[]) ?? null) as T | null,
        run: async () => sql.prepare(query).run(...args as never[]),
        all: async <T>() => ({ results: sql.prepare(query).all(...args as never[]) as T[] }),
      });
      return statement();
    },
    batch: async statements => Promise.all(statements.map(s => s.run())),
  };
}

let sql: DatabaseSync;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  sql = new DatabaseSync(":memory:");
});
afterEach(() => {
  sql.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(persistent = false) {
  const codeHash = randomHex(32);
  const ops = {
    getConfig: vi.fn(async () => ({ slug: game, currentBuild: "beta-1" })),
    verifyCode: vi.fn<AppOps["verifyCode"]>().mockResolvedValue({ valid: true, codeHash }),
    verifyCodeHash: vi.fn<AppOps["verifyCodeHash"]>().mockResolvedValue({ valid: true }),
    addWaitlist: vi.fn<AppOps["addWaitlist"]>().mockResolvedValue({ created: true }),
    submitFeedback: vi.fn(async () => ({ ok: true })),
    recordDownload: vi.fn(async () => null),
  };
  const bucket = {
    list: vi.fn(async ({ prefix }: { prefix: string }) => ({
      objects: [archive, "internal.txt", "<script>.zip", "a..b.zip"].map(name => ({ key: prefix + name, size: 2 })),
    })),
    head: vi.fn(async () => ({ size: 2 })),
    get: vi.fn(async () => ({ body: new Response("ok").body!, size: 2 })),
  };
  const upstream = vi.fn(async (_req: Request) => Response.json({ ok: true }));
  const env: Env = {
    CMS_SESSION_SECRET: randomHex(), LAUNCHOPS_HTTP: { fetch: upstream }, BETA_BUILDS: bucket,
    LAUNCHOPS_WIPEOUT: ops, LAUNCHOPS_RIDGE_RACER: { ...ops, getConfig: async () => ({ slug: ridge }) },
    WIKI_ACCESS: persistent ? d1(sql) : undefined,
  };
  const request = (path: string, init: RequestInit = {}, address = ip) => {
    const headers = new Headers(init.headers);
    headers.set("cf-connecting-ip", address);
    // A fresh binding wrapper simulates a request landing in another isolate.
    return worker.fetch(new Request(origin + path, { ...init, headers }), persistent ? { ...env, WIKI_ACCESS: d1(sql) } : env);
  };
  async function form(path: string, fields: Record<string, string>, cookie = "") {
    const page = await request(path.slice(0, path.lastIndexOf("/")), { headers: { cookie } });
    const token = (await page.text()).split('action="' + path + '"')[1]?.match(/name="challenge" value="([^"]+)"/)?.[1];
    if (!token) throw new Error("Missing form token");
    const data = new FormData();
    for (const [key, value] of Object.entries({ challenge: token, website: "", ...fields })) data.set(key, value);
    return data;
  }
  const submit = (path: string, body: BodyInit, cookie = "", address = ip) =>
    request(path, { method: "POST", headers: { origin, cookie, "sec-fetch-site": "same-origin" }, body }, address);
  async function send(path: string, fields: Record<string, string>, cookie = "", address = ip) {
    const body = await form(path, fields, cookie);
    step(1000);
    return submit(path, body, cookie, address);
  }
  const unlock = (path = base, address = ip) => send(path + "/unlock", { code: "sample" }, "", address);
  return { env, request, submit, send, form, unlock, ops, upstream, bucket };
}

function secured(response: Response) {
  const h = response.headers;
  expect(h.get("strict-transport-security")).toContain("max-age=63072000");
  expect(h.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(h.get("x-content-type-options")).toBe("nosniff");
  expect(h.get("x-frame-options")).toBe("DENY");
  expect(h.get("referrer-policy")).toBe("no-referrer");
  expect(h.get("permissions-policy")).toBe("camera=(), microphone=(), geolocation=(), payment=()");
  expect(h.get("cross-origin-opener-policy")).toBe("same-origin");
  expect(h.get("cache-control")).toContain("no-store");
  expect(h.get("vary")).toContain("Origin");
  expect(h.get("access-control-allow-origin")).not.toBe("*");
}

describe("beta boundary", () => {
  it("links the privacy data map and applies a fresh nonce to every HTML response", async () => {
    const { request } = setup();
    const nonces = new Set();
    for (const path of [base, other, base + "/claim", other + "/claim", "/claim", "/beta/privacy"]) {
      const res = await request(path);
      expect(res.status).toBe(200);
      secured(res);
      const html = await res.text();
      const nonce = html.match(/<style nonce="([^"]+)"/)![1];
      nonces.add(nonce);
      const csp = res.headers.get("content-security-policy");
      expect(csp).toContain("script-src 'nonce-" + nonce + "'");
      expect(csp).not.toMatch(/unsafe-|\*/);
      expect(html).toContain('href="/beta/privacy"');
      expect(html).not.toContain("challenges.cloudflare.com");
      for (const script of html.matchAll(/<script nonce="([^"]+)">([\s\S]+?)<\/script>/g)) {
        expect(script[1]).toBe(nonce);
        expect(() => new Script(script[2])).not.toThrow();
        expect(script[2]).toContain('referrer:"", referrerPolicy:"same-origin"');
      }
      if (path === "/beta/privacy") for (const term of ["LaunchOps Worker", "Cloudflare Workers AI", "D1",
        "forever-beta-builds", "launchops-attachments", "MXroute SMTP", "30 days", "90 days", "zero ROM",
        "zero disc", "zero raw IP", "hello@retroportingtoolkit.com", "deletion", "consent"]) expect(html).toContain(term);
    }
    expect(nonces.size).toBe(6);
  });

  it("sets security headers on errors, redirects, preflight, JSON and private downloads", async () => {
    const { request, unlock } = setup();
    const signed = await unlock();
    secured(signed);
    for (const response of [
      await request(base + "/files/" + archive, { headers: { cookie: cookieOf(signed) } }),
      await request(base + "/files/" + archive), await request("/claim", { method: "DELETE" }),
      await request(api + "updates"), await request(base + "/unlock", jsonPost({})),
      await request(api + "claim", { method: "OPTIONS", headers: { origin } }),
    ]) secured(response);
  });

  it("allows only the two exact CORS origins and requires same-origin portal writes", async () => {
    const { request, upstream, ops } = setup();
    for (const allowed of [origin, "https://www.retroportingtoolkit.com"]) {
      for (const method of ["GET", "OPTIONS"]) {
        const res = await request(api + "updates", { method, headers: { origin: allowed } });
        expect(res.headers.get("access-control-allow-origin")).toBe(allowed);
        if (method === "OPTIONS") expect(res.status).toBe(204);
      }
    }
    for (const bad of ["null", origin + ".example.org", "http://retroportingtoolkit.com"]) {
      const res = await request(api + "updates", { headers: { origin: bad } });
      expect(res.status).toBe(403);
      expect(res.headers.has("access-control-allow-origin")).toBe(false);
    }
    const denied: HeadersInit[] = [{}, { origin: "https://www.retroportingtoolkit.com" },
      { origin, "sec-fetch-site": "cross-site" }, { origin, "sec-fetch-site": "same-site" }];
    for (const path of ["/claim", "/claim?connect", ...["unlock", "claim", "waitlist", "feedback", "pair-ticket"].map(r => base + "/" + r)]) {
      for (const headers of denied) expect((await request(path, { method: "POST", headers })).status).toBe(403);
    }
    expect(ops.verifyCode).not.toHaveBeenCalled();
    expect(upstream).not.toHaveBeenCalled();
  });

  it("isolates two game sessions, rejects renamed cookies and never trusts the shared claim cookie for tickets", async () => {
    const { request, unlock, upstream } = setup();
    const a = cookieOf(await unlock());
    const b = cookieOf(await unlock(other));
    for (const [path, own, wrong] of [[base, a, b], [other, b, a]]) {
      const file = path + "/files/" + archive;
      expect((await request(file, { headers: { cookie: own } })).status).toBe(200);
      for (const cookie of ["", wrong, wrong.replace(/wipeout-forever|ridge-racer-forever/, path.slice(6)), "__Host-lo_portal=" + randomHex()]) {
        expect((await request(file, { headers: { cookie } })).status).toBe(404);
        for (const target of [path + "/pair-ticket", "/api" + path + "/client/pair-ticket", path + "/feedback"]) {
          expect((await request(target, jsonPost({}, cookie), path === base ? ip : "192.0.2.12")).status).toBe(401);
        }
      }
    }
    expect(upstream).not.toHaveBeenCalled();
  });

  it("rejects traversal, extra query parameters, unlisted names and non-archive objects before R2 reads", async () => {
    const { request, unlock, bucket } = setup();
    const cookie = cookieOf(await unlock());
    for (const name of ["../release.zip", "%2e%2e/release.zip", "..%2frelease.zip", "a%5Cb.zip", "a..b.zip",
      "unlisted.zip", "internal.txt", "%252e%252e%252Fprivate.zip", "nested/release.zip", "release.zip?key=bad"]) {
      expect([400, 404]).toContain((await request(base + "/files/" + name, { headers: { cookie } })).status);
    }
    expect(bucket.get).not.toHaveBeenCalled();
    expect((await request(api + "updates?v=1&v=2")).status).toBe(400);
    expect((await request("/claim?token=invalid")).status).toBe(400);
  });

  it("escapes attribute values, excludes HTML in builds and keys, and hides exceptions", async () => {
    const { request, unlock, env, ops, bucket } = setup();
    const cookie = cookieOf(await unlock());
    env.TURNSTILE_SITE_KEY = '"><script>bad()</script>';
    ops.getConfig.mockResolvedValueOnce({ slug: game, currentBuild: "<script>bad()</script>" });
    expect((await request(base, { headers: { cookie } })).status).toBe(503);
    const html = await (await request(base, { headers: { cookie } })).text();
    expect(html).not.toContain("<script>");
    expect(html).toContain("&quot;&gt;&lt;script&gt;");
    bucket.get.mockRejectedValueOnce(new Error("private R2 key"));
    const res = await request(base + "/files/" + archive, { headers: { cookie } });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "beta_unavailable" });
  });
});

describe("public forms and abuse limits", () => {
  it.each([false, true])("rejects early, expired, altered, missing, trapped and replayed challenges (D1 %s)", async persistent => {
    const { form, submit, ops } = setup(persistent);
    const path = base + "/waitlist";
    const body = await form(path, wait);
    const token = String(body.get("challenge"));
    step(999);
    expect((await submit(path, body)).status).toBe(403);
    step(1);
    for (const change of ["", token.slice(0, -1) + "x", token.replace(/^\d+/, String(Date.now() - 5000))]) {
      body.set("challenge", change);
      expect((await submit(path, body)).status).toBe(403);
    }
    body.set("challenge", token);
    body.set("website", "bot");
    expect((await submit(path, body)).status).toBe(403);
    body.set("website", "");
    expect((await submit(other + "/waitlist", body)).status).toBe(403);
    const pair = await Promise.all([submit(path, body), submit(path, body)]);
    expect(pair.map(r => r.status).sort()).toEqual([200, 403]);
    const old = await form(path, wait);
    step(7200001);
    expect((await submit(path, old)).status).toBe(403);
    expect(ops.addWaitlist).toHaveBeenCalledTimes(1);
  });

  it("checks the exact Siteverify action and hostname and fails closed on errors for every form", async () => {
    const { request, env, send, unlock, ops } = setup();
    const cookie = cookieOf(await unlock());
    ops.verifyCode.mockClear();
    env.TURNSTILE_SECRET_KEY = randomHex();
    const check = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", check);
    expect(await (await request(base)).text()).not.toContain("cf-turnstile");
    expect((await unlock()).status).toBe(403);
    env.TURNSTILE_SITE_KEY = randomHex();
    const page = await request(base);
    const html = await page.text();
    expect(html.match(/class="cf-turnstile"/g)).toHaveLength(2);
    expect(html).toMatch(/<script nonce="[^"]+" src="https:\/\/challenges.cloudflare.com\/turnstile\/v0\/api.js"/);
    expect(page.headers.get("content-security-policy")).toContain("frame-src https://challenges.cloudflare.com");
    const proof = { "cf-turnstile-response": randomHex() };
    for (const [path, body] of [["unlock", { code: "sample" }], ["feedback", { category: "bug", summary: "Freeze" }], ["waitlist", wait]] as const) {
      check.mockResolvedValueOnce(Response.json({ success: false }));
      expect((await send(base + "/" + path, { ...body, ...proof }, path === "feedback" ? cookie : "")).status).toBe(403);
    }
    expect(ops.verifyCode).not.toHaveBeenCalled();
    expect(ops.submitFeedback).not.toHaveBeenCalled();
    expect(ops.addWaitlist).not.toHaveBeenCalled();
    const good = { success: true, hostname: new URL(origin).hostname, action: "waitlist" };
    check.mockRejectedValueOnce(new Error("upstream")).mockResolvedValueOnce(Response.json({ ...good, hostname: "example.org" }))
      .mockResolvedValueOnce(Response.json({ ...good, action: "unlock" })).mockResolvedValueOnce(Response.json(good));
    for (const status of [403, 403, 403, 200]) expect((await send(base + "/waitlist", { ...wait, ...proof })).status).toBe(status);
    const [url, init] = check.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect([...(init?.body as URLSearchParams).keys()]).toEqual(["secret", "response"]);
  });

  it.each([false, true])("locks only the failing IP for 15 minutes after five consecutive failures (D1 %s)", async persistent => {
    const { ops, unlock } = setup(persistent);
    const failed = { valid: false };
    ops.verifyCode.mockResolvedValue(failed);
    for (let i = 0; i < 4; i++) expect((await unlock()).status).toBe(401);
    ops.verifyCode.mockResolvedValueOnce({ valid: true, codeHash: randomHex(32) });
    expect((await unlock()).status).toBe(303);
    for (let i = 0; i < 5; i++) expect((await unlock()).status).toBe(401);
    const locked = await unlock();
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).toBe("899");
    expect(ops.verifyCode).toHaveBeenCalledTimes(10);
    expect((await unlock(base, "192.0.2.12")).status).toBe(401);
    if (persistent) expect(JSON.stringify(sql.prepare("SELECT * FROM beta_rate_limits").all())).not.toContain(ip);
    step(900000);
    expect((await unlock()).status).toBe(401);
  });

  it("returns identical public messages for new, waitlisted, invited and rejected credentials", async () => {
    const { ops, upstream, send, unlock, request } = setup();
    const response = async (res: Response) => [res.status, await res.text()];
    const first = await response(await send(base + "/waitlist", wait));
    expect(first[0]).toBe(200);
    for (const status of ["waitlist", "invited"]) {
      ops.addWaitlist.mockResolvedValueOnce({ created: false, tester: { status } });
      expect(await response(await send(base + "/waitlist", wait))).toEqual(first);
    }
    const failures = [];
    const claims = [];
    for (const status of [401, 409, 410]) {
      ops.verifyCode.mockResolvedValueOnce(status === 410 ? { valid: true, codeHash: randomHex(32), tester: { id: "a", status: "revoked" } } : { valid: false });
      failures.push(await response(await unlock()));
      upstream.mockResolvedValueOnce(Response.json({ error: "internal reason " + status }, { status }));
      claims.push(await response(await request(base + "/claim", jsonPost({ token: randomHex(32) }))));
    }
    expect(failures).toEqual(Array(3).fill([401, "Invitation not accepted."]));
    expect(claims).toEqual(Array(3).fill([401, '{"error":"Invitation not accepted."}']));
  });

  it.each(["waitlist", "feedback", "claim", "pair-ticket", "pmf", "referrals", "client", "client/pmf", "client/referrals"])("persists and expires %s rate limits", async route => {
    const { request } = setup(true);
    const path = route === "client" ? api + "pair" : route.startsWith("client/") ? "/api" + base + "/" + route : base + "/" + route;
    const limit = route === "client" ? 20 : route.startsWith("client/") ? 60 : 10;
    for (let i = 0; i < limit; i++) expect((await request(path, jsonPost({}))).status).not.toBe(429);
    const blocked = await request(path, jsonPost({}));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect((await request(path, jsonPost({}), "192.0.2.12")).status).not.toBe(429);
    step(60000);
    expect((await request(path, jsonPost({}))).status).not.toBe(429);
  });

  it("bounds multipart and JSON bytes, rejects wrong types, fields, duplicate inputs and invalid enums", async () => {
    const { request, form, send, submit, unlock, ops } = setup();
    const cookie = cookieOf(await unlock());
    const path = base + "/feedback";
    const fields = { category: "bug", summary: "Freeze" };
    const cases: Record<string, string>[] = [{ category: "other" }, { summary: "a".repeat(201) }, { testerId: "another" }];
    for (const bad of cases) {
      expect((await send(path, { ...fields, ...bad }, cookie)).status).toBe(400);
    }
    const body = await form(path, fields, cookie);
    body.set("diagnostics", new Blob(["a".repeat(65537)], { type: "application/json" }), "events.json");
    step(1000);
    expect((await submit(path, body, cookie)).status).toBe(400);
    const duplicate = await form(base + "/waitlist", wait);
    duplicate.append("platform", "linux");
    step(1000);
    expect((await submit(base + "/waitlist", duplicate)).status).toBe(400);
    expect((await send(base + "/waitlist", { ...wait, platform: "other" })).status).toBe(400);
    expect((await submit(base + "/unlock", "plain")).status).toBe(415);
    expect((await submit(api + "pair", "plain")).status).toBe(415);
    expect((await request(api + "events", jsonPost({ events: "é".repeat(17000) }))).status).toBe(413);
    expect(ops.submitFeedback).not.toHaveBeenCalled();
    expect(ops.addWaitlist).not.toHaveBeenCalled();
  });
});

describe("claims and installations", () => {
  it("rejects malformed native telemetry, consent and free form data before forwarding", async () => {
    const { request, upstream } = setup();
    const session = { session: randomHex(), build: "beta-1" };
    const cases: [string, object][] = [
      ["consent", { journeyEnabled: "yes", consentVersion: "1" }],
      ["consent", { journeyEnabled: true, journey_enabled: false, consentVersion: "1" }],
      ["feedback", { ...session, summary: "Freeze", severity: ["minor"] }],
      ["feedback", { ...session, summary: "Freeze", category: "private" }],
      ["events", { ...session, events: [{ seq: -1, kind: "open", at: new Date().toISOString() }] }],
      ["diagnostics", { ...session, records: [{ kind: "hang", path: "personal" }] }],
      ["diagnostics", { ...session, records: Array(201).fill({ kind: "hang" }) }],
      ["unpair", { testerId: "other" }],
    ];
    for (const [route, data] of cases) {
      const init = jsonPost(data);
      const headers = { ...init.headers, authorization: "Bearer " + randomHex(32) };
      expect((await request(api + route, { ...init, headers })).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
  });

  it("fails closed if the persistent store is unavailable", async () => {
    const { request, env, upstream } = setup();
    env.WIKI_ACCESS = d1(sql);
    vi.spyOn(env.WIKI_ACCESS, "batch").mockRejectedValueOnce(new Error("internal service error"));
    const res = await request(base + "/claim", jsonPost({ token: randomHex(32) }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "beta_unavailable" });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("resumes a claimed link without a second reveal and opens only the matching live game session", async () => {
    const { request, upstream } = setup();
    const token = randomHex(32);
    const path = base + "/claim";
    const portal = "__Host-lo_portal=" + randomHex(32);
    upstream.mockResolvedValueOnce(Response.json({ ok: true, code: "once", referralsRemaining: 3 }, { headers: { "set-cookie": portal } }));
    const initial = await request(path, jsonPost({ token }));
    const pending = cookieOf(initial);
    expect(await initial.json()).toEqual({ ok: true, code: "once", referralsRemaining: 3 });
    expect(await (await request(path, jsonPost({ token }, pending))).json()).toEqual({ ok: true });
    expect(upstream).toHaveBeenCalledTimes(1);
    upstream.mockResolvedValueOnce(Response.json({ ok: true, ticket: "ABCDE23456" }))
      .mockResolvedValueOnce(Response.json({ ok: true, config: { slug: game } }));
    const active = cookieOf(await request("/claim?connect", jsonPost({}, pending))) + "; " + portal;
    const again = await (await request(path, { headers: { cookie: active } })).text();
    expect(again).toContain("crypto.subtle.digest");
    const script = new Script(again.match(/<script nonce="[^"]+">([\s\S]+?)<\/script>/)![1]);
    const replace = vi.fn();
    const history = { replaceState: vi.fn() };
    script.runInNewContext({ location: { hash: "#" + token, pathname: path, replace }, history,
      crypto, TextEncoder, document: { getElementById: () => ({}) } });
    expect(history.replaceState).toHaveBeenCalledWith(null, "", path);
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(base));
    expect(again.includes(token)).toBe(false);
    expect(await (await request(path, jsonPost({ token }, active))).json()).toEqual({ ok: true, path: base });
    expect(upstream.mock.calls.at(-1)?.[0].url).toMatch(/\/updates$/);
    expect((await request(other + "/pair-ticket", jsonPost({}, active))).status).toBe(401);
    upstream.mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(Response.json({ ok: true, ticket: "ABCDE23456" }));
    expect(await (await request(base + "/pair-ticket", jsonPost({}, active))).json()).toEqual({ ok: true, ticket: "ABCDE23456" });
    expect(upstream.mock.calls.at(-1)?.[0].headers.get("cookie") === portal).toBe(true);
    upstream.mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect((await request(path, jsonPost({ token: randomHex(32) }, active))).status).toBe(401);
    upstream.mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect((await request(base + "/files/" + archive, { headers: { cookie: active } })).status).toBe(404);
  });

  it("rejects ambiguous or misplaced attribution and oversized answers", async () => {
    const { request, send, ops } = setup();
    for (const suffix of ["?source=a&source=b", "?utm_source=a&bad=b", "?source=%22", "?source=" + "a".repeat(65),
      "/claim?source=a", "/waitlist?source=a"]) expect((await request(base + suffix)).status).toBe(400);
    for (const extra of [{ source: "a/b", qualifier: "" }, { source: "", qualifier: "x".repeat(401) }]) {
      expect((await send(base + "/waitlist", { ...wait, ...extra })).status).toBe(400);
    }
    expect(ops.addWaitlist).not.toHaveBeenCalled();
  });

  it.each(["pmf", "referrals"])("validates native %s before forwarding", async route => {
    const { request, upstream } = setup();
    const path = api + route;
    expect((await request(path)).status).toBe(405);
    expect((await request(path, jsonPost({}))).status).toBe(401);
    const score = "somewhat_disappointed";
    const bad = route === "pmf" ? [{}, { score: "bad" }, { score, missing: "a".repeat(501) },
      { score, missing: "a\nb" }, { score, missing: null }, { score, build: "x/y" }, { score, build: "x".repeat(61) },
      { score, extra: true }] : [{ label: 1 }, { label: "a".repeat(81) }, { label: "a\tb" }, { extra: true }];
    for (const body of bad) {
      const init = jsonPost(body);
      expect((await request(path, { ...init, headers: { ...init.headers, authorization: "Bearer " + randomHex(32) } })).status).toBe(400);
    }
    expect(upstream).not.toHaveBeenCalled();
  });

  it("uses one updates call for connected cards and protects browser actions", async () => {
    const { request, upstream, unlock } = setup(true);
    const code = cookieOf(await unlock());
    const score = "not_disappointed";
    const joinLink = "https://launch.companycompany.company/join#" + randomHex(32);
    upstream.mockResolvedValueOnce(Response.json({ ok: true, ticket: "ABCDE23457" }))
      .mockResolvedValueOnce(Response.json({ ok: true, config: { slug: game } }));
    const cookie = cookieOf(await request("/claim?connect", jsonPost({}, "__Host-lo_portal=" + randomHex(32))));
    upstream.mockClear();
    upstream.mockImplementation(async req => Response.json(req.url.endsWith("/updates")
      ? { ok: true, pmfEligible: true, referralsRemaining: 2 }
      : { ok: true, build: "beta-1", joinLink, remaining: 1, pass: "secret", internal: true }));
    const page = await request(base, { headers: { cookie } });
    secured(page);
    const html = await page.text();
    expect(upstream).toHaveBeenCalledTimes(1);
    const auth = upstream.mock.calls[0][0].headers.get("authorization");
    expect(auth).toMatch(/^Bearer [a-f0-9]{64}$/);
    expect(html).toContain("Invite a friend");
    expect(html).toContain("Very disappointed");
    expect(html).not.toMatch(/ on(click|submit)=/);
    const script = html.match(/<script nonce="([^"]+)">([\s\S]+?)<\/script>/)!;
    expect(page.headers.get("content-security-policy")).toContain("script-src 'nonce-" + script[1] + "'");
    expect(() => new Script(script[2])).not.toThrow();
    for (const route of ["pmf", "referrals"]) {
      const path = base + "/" + route;
      const data = route === "pmf" ? { score, missing: "Tracks" } : {};
      for (const invalid of ["", code]) expect((await request(path, jsonPost(data, invalid))).status).toBe(401);
      const init = jsonPost(data, cookie);
      expect((await request(path, { ...init, headers: { ...init.headers, origin: "https://example.org" } })).status).toBe(403);
      expect((await request(path, jsonPost({ ...data, build: "fake" }, cookie))).status).toBe(400);
      const response = await request(path, init);
      secured(response);
      expect(await response.json()).toEqual(route === "pmf" ? { ok: true, build: "beta-1" } : { ok: true, joinLink, remaining: 1 });
      const sent = upstream.mock.calls.at(-1)![0];
      expect(sent.url).toBe("https://launchops.internal/v1/client/" + route);
      expect(sent.headers.get("authorization")).toBe(auth);
      expect(await sent.json()).toEqual(data);
      upstream.mockResolvedValueOnce(new Response(null, { status: 401 }));
      expect((await request(path, init)).status).toBe(401);
    }
    upstream.mockResolvedValueOnce(Response.json({ ok: true, pmfEligible: false, referralsRemaining: 0 }));
    expect(await (await request(base, { headers: { cookie } })).text()).not.toMatch(/Invite a friend|Very disappointed/);
  });

  it("binds a native credential to its game and strips upstream internals and caller cookies", async () => {
    const { request, upstream } = setup(true);
    const token = randomHex(32);
    upstream.mockResolvedValueOnce(Response.json({ ok: true, ticket: "ABCDE23457" }))
      .mockResolvedValueOnce(Response.json({ ok: true, config: { slug: game } }));
    const browser = cookieOf(await request("/claim?connect", jsonPost({}, "__Host-lo_portal=" + randomHex(32))));
    upstream.mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(Response.json({ ok: true, ticket: "ABCDE23456" }));
    const ticket = await request(api + "pair-ticket", jsonPost({}, browser));
    expect(ticket.status).toBe(200);
    upstream.mockClear();
    const growth = { pmfEligible: true, referralsRemaining: 2 };
    const referral = { pass: randomHex(32), joinLink: "https://launch.companycompany.company/join#" + randomHex(32), remaining: 1 };
    let registered = "";
    upstream.mockImplementation(async req => {
      if (req.url.endsWith("/pair")) {
        registered = (await req.json()).tokenHash;
        return Response.json({ ok: true, config: { slug: game } });
      }
      const ok = registered === await sha256Hex(req.headers.get("authorization")!.slice(7));
      return Response.json({ ok, ...growth, ...referral, build: "beta-1", latestBuild: "beta-1", error: "stack trace", key: "private" },
        { status: ok ? 200 : 401, headers: { "access-control-allow-origin": "*" } });
    });
    const attempt = async (path: string) => request(path + "pair", jsonPost({ tokenHash: await sha256Hex(token), ticket: "ABCDE23456" }));
    expect((await attempt(api.replace(game, ridge))).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
    const pair = await attempt(api);
    expect((await attempt(api)).status).toBe(401);
    expect(pair.status).toBe(200);
    const headers = { authorization: "Bearer " + token, cookie: "irrelevant=1" };
    const good = await request(api + "updates", { headers });
    expect(await good.json()).toEqual({ ok: true, ...growth, latestBuild: "beta-1" });
    for (const [route, data, expected] of [
      ["pmf", { score: "very_disappointed" }, { build: "beta-1" }],
      ["referrals", {}, referral],
      ["events", { session: "s", build: "beta-1", events: [{ seq: 1, kind: "open", at: new Date().toISOString() }] },
        { ...growth, latestBuild: "beta-1" }],
    ] as const) {
      const init = jsonPost(data);
      const send = (path: string) => request(path + route, { ...init, headers: { ...init.headers, ...headers } });
      expect(await (await send(api)).json()).toEqual({ ok: true, ...expected });
      expect((await send(api.replace(game, ridge))).status).toBe(401);
    }
    const wrong = await request(api.replace(game, ridge) + "updates", { headers });
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: "Request rejected." });
    secured(wrong);
    for (const [req] of upstream.mock.calls) {
      expect(req.headers.has("cookie")).toBe(false);
      expect(req.headers.has("cf-connecting-ip")).toBe(false);
    }
  });
});
