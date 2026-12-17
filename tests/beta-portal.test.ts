import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerTicket } from "../server/betaSecurity";
import worker from "../worker/index";
import { hmacSignHex, randomHex, sha256Hex } from "../server/crypto";
import type { Env } from "../server/env";

const origin = "https://retroportingtoolkit.com";
const game = "wipeout-forever";
const ridge = "ridge-racer-forever";
const base = "/beta/" + game;
const api = "/api/beta/" + game + "/client/";
const archive = "WipEoutForever-macOS-arm64.zip";
const file = base + "/files/" + archive;
const key = game + "/beta-1/" + archive;
const request = (path: string, env: Env, init?: RequestInit) => worker.fetch(new Request(origin + path, init), env);
const post = (body: BodyInit, cookie = "") => ({ method: "POST", headers: { cookie, origin }, body });
const postJson = (data: object, cookie = "") => ({
  method: "POST", headers: { cookie, origin, "content-type": "application/json" }, body: JSON.stringify(data),
});
const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0];

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

async function form(path: string, env: Env, body: FormData | URLSearchParams, cookie = "") {
  const html = await (await request(path.slice(0, path.lastIndexOf("/")), env, { headers: { cookie } })).text();
  const challenge = html.split('action="' + path + '"')[1]?.match(/name="challenge" value="([^"]+)"/)?.[1];
  if (!challenge) throw new Error("Missing challenge");
  body.set("challenge", challenge);
  body.set("website", "");
  vi.setSystemTime(Date.now() + 1000);
  return request(path, env, post(body, cookie));
}

function setup() {
  const codeHash = randomHex(32);
  const ops = {
    getConfig: vi.fn(async () => ({ slug: game, currentBuild: "beta-1", paused: false })),
    verifyCode: vi.fn(async () => ({ valid: true, codeHash })),
    verifyCodeHash: vi.fn(async () => ({ valid: true, tester: { id: "tester" } })),
    recordDownload: vi.fn(async () => null),
    addWaitlist: vi.fn(async () => ({ tester: { email: "private@example.org" } })),
    submitFeedback: vi.fn<NonNullable<Env["LAUNCHOPS_WIPEOUT"]>["submitFeedback"]>()
      .mockResolvedValue({ ok: true, id: "internal", attachmentStored: true }),
  };
  const bucket = {
    list: vi.fn(async ({ prefix }: { prefix: string }) => ({
      objects: prefix === game + "/beta-1/" ? [key, prefix + "SHA256SUMS", prefix + "private.txt", prefix + "nested/x.zip"]
        .map(key => ({ key, size: 6 })) : [],
    })),
    head: vi.fn(async () => ({ size: 6 })),
    get: vi.fn(async (_key: string, options?: { range: { offset: number; length: number } }) => {
      const range = options?.range;
      const bytes = range ? "abcdef".slice(range.offset, range.offset + range.length) : "abcdef";
      return { body: new Response(bytes).body!, size: 6 };
    }),
  };
  const fetch = vi.fn(async (_req: Request) => Response.json({ ok: true }));
  const env: Env = {
    CMS_SESSION_SECRET: randomHex(), LAUNCHOPS_WIPEOUT: ops, BETA_BUILDS: bucket,
    LAUNCHOPS_RIDGE_RACER: { ...ops, getConfig: async () => ({ slug: ridge }) },
    LAUNCHOPS_HTTP: { fetch },
  };
  const unlock = async (path = base) => cookieOf(await form(path + "/unlock", env, new URLSearchParams({ code: "test" })));
  return { env, ops, fetch, bucket, unlock, codeHash };
}

describe("private beta portal", () => {
  it("keeps file requests invisible to unauthenticated users and static assets", async () => {
    const { env, bucket, ops } = setup();
    env.ASSETS = { fetch: vi.fn() };
    for (const path of [file, base + "/files/SHA256SUMS", base + "/files/other%2Ffile.zip", "/beta/other/files/foo.zip"]) {
      expect((await request(path, env)).status).toBe(404);
    }
    expect(bucket.get).not.toHaveBeenCalled();
    expect(bucket.list).not.toHaveBeenCalled();
    expect(ops.getConfig).not.toHaveBeenCalled();
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("gates the page, redeems once, signs per game, and rechecks revocation", async () => {
    const { env, bucket, ops, codeHash } = setup();
    const gate = await request(base, env);
    expect(gate.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(gate.headers.get("cache-control")).toBe("no-store");
    const html = await gate.text();
    expect(html).toContain("Enter Invite Code");
    expect(html).toContain("Join Beta Waitlist");
    expect(html).not.toContain(archive);
    const result = await form(base + "/unlock", env, new URLSearchParams({ code: "invite-sample" }));
    expect(ops.verifyCode).toHaveBeenCalledWith("invite-sample", { recordRedeem: true });
    expect(result.status).toBe(303);
    expect(result.headers.get("location")).toBe(base);
    const cookie = cookieOf(result);
    for (const term of ["__Host-", "Path=/", "Secure", "HttpOnly", "SameSite=Strict"]) {
      expect(result.headers.get("set-cookie")).toContain(term);
    }
    expect(cookie).not.toContain("invite-sample");
    const page = await request(base, env, { headers: { cookie } });
    expect(ops.verifyCodeHash).toHaveBeenCalledWith(codeHash);
    const text = await page.text();
    expect(text).toContain(archive);
    expect(text).not.toContain("private.txt");
    expect(text).not.toContain("nested/x.zip");
    expect(page.headers.get("content-security-policy")).toContain("script-src 'nonce-" + text.match(/<script nonce="([^"]+)/)![1]);
    expect(page.headers.get("content-security-policy")).not.toContain("unsafe-inline");
    expect((await request(file.replace(game, ridge), env, { headers: { cookie: cookie.replace(game, ridge) } })).status).toBe(404);
    expect((await request(file, env, { headers: { cookie: cookie + "x" } })).status).toBe(404);
    ops.verifyCodeHash.mockResolvedValueOnce({ valid: false, tester: { id: "tester" } });
    expect((await request(file, env, { headers: { cookie } })).status).toBe(404);
    expect(bucket.get).not.toHaveBeenCalled();
  });

  it("counts only full archive GETs and serves valid single ranges", async () => {
    const { env, unlock, bucket, ops, codeHash } = setup();
    const cookie = await unlock();
    const full = await request(file, env, { headers: { cookie } });
    expect(await full.text()).toBe("abcdef");
    expect(full.headers.get("cache-control")).toBe("private, no-store");
    expect(bucket.get).toHaveBeenCalledWith(key, undefined);
    expect(ops.recordDownload).toHaveBeenCalledWith({ codeHash, testerId: "tester", artifact: archive, build: "beta-1" });
    for (const [range, bytes] of [["bytes=2-4", "cde"], ["bytes=-2", "ef"], ["bytes=1-", "bcdef"]]) {
      const part = await request(file, env, { headers: { cookie, range } });
      expect(part.status).toBe(206);
      expect(part.headers.get("content-range")).toMatch(/^bytes \d-\d\/6$/);
      expect(await part.text()).toBe(bytes);
    }
    expect((await request(file, env, { headers: { cookie, range: "bytes=10-" } })).status).toBe(416);
    expect((await request(file, env, { method: "HEAD", headers: { cookie } })).body).toBeNull();
    expect((await request(base + "/files/SHA256SUMS", env, { headers: { cookie } })).status).toBe(200);
    expect(ops.recordDownload).toHaveBeenCalledTimes(1);
  });

  it.each([["source", "x-rrf-clip"], ["utm_source", "Reddit"]])("attributes %s with an optional answer", async (key, tag) => {
    const { env, ops } = setup();
    const html = await (await request(base + "?" + key + "=" + tag, env)).text();
    const source = html.match(/name="source" value="([^"]+)"/)?.[1];
    expect(source).toBe(tag.toLowerCase());
    expect(html).toContain('name="qualifier" maxlength="400"');
    const fields = new URLSearchParams({ email: "player@example.org", platform: "linux", controller: "pad",
      discs: "R4", source: source!, qualifier: "  Check steering  " });
    const result = await form(base + "/waitlist", env, fields);
    expect(await result.text()).toBe("Thanks. We’ll email you if a spot opens.");
    expect(ops.addWaitlist).toHaveBeenCalledWith(expect.objectContaining({ source, qualifier: "Check steering" }));
  });

  it("shows staging and submits waitlist fields without leaking tester records", async () => {
    const { env, ops, unlock } = setup();
    const path = "/beta/" + ridge;
    expect(await (await request(path, env)).text()).toContain("Builds staging soon");
    expect(await (await request(path, env, { headers: { cookie: await unlock(path) } })).text()).toContain("Builds staging soon");
    const fields = new URLSearchParams({ email: "player@example.org", platform: "linux", controller: "keyboard", discs: "R4" });
    const result = await form(path + "/waitlist", env, fields);
    expect(result.ok).toBe(true);
    expect(await result.text()).not.toContain("private@example.org");
    expect(ops.addWaitlist).toHaveBeenCalledWith({
      email: "player@example.org", platform: "linux", stack: "keyboard", notes: "Owned discs: R4",
    });
    const cross = await request(path + "/waitlist", env, { ...post(fields), headers: { origin: "https://example.org" } });
    expect(cross.status).toBe(403);
    expect(ops.addWaitlist).toHaveBeenCalledTimes(1);
  });

  it("requires authentication and attaches only reconstructed diagnostic records", async () => {
    const { env, ops, unlock } = setup();
    const data = new FormData();
    data.set("summary", "Race froze");
    data.set("details", "Lap three");
    data.set("category", "bug");
    const records = [{ kind: "hang", durationMs: 240, path: "/Users/player", error_signature: "unknown" }];
    data.set("diagnostics", new Blob([JSON.stringify({ records, email: "private" })], { type: "application/json" }), "personal.json");
    const path = base + "/feedback";
    expect((await request(path, env, post(data))).status).toBe(401);
    const cookie = await unlock();
    const result = await form(path, env, data, cookie);
    expect(await result.json()).toEqual({ ok: true, attachmentStored: true });
    const [report, attachment] = ops.submitFeedback.mock.calls[0];
    expect(report).toMatchObject({ testerId: "tester", summary: "Race froze", body: "Lap three" });
    expect(attachment?.name).toBe("diagnostics.json");
    expect(JSON.parse(new TextDecoder().decode(attachment?.bytes))).toEqual([{ kind: "hang", durationMs: 240 }]);
    data.set("diagnostics", new Blob(["binary"]), "disc.bin");
    expect((await form(path, env, data, cookie)).status).toBe(400);
    expect(ops.submitFeedback).toHaveBeenCalledTimes(1);
  });

  it("degrades safely with absent bindings and never consumes a code without signing", async () => {
    const { env, ops, unlock } = setup();
    expect(await (await request(base, {})).text()).toContain("temporarily unavailable");
    expect((await request(file, {})).status).toBe(404);
    expect((await request(api + "updates", {})).status).toBe(503);
    const form = post(new URLSearchParams({ code: "test" }));
    expect((await request(base + "/unlock", { ...env, CMS_SESSION_SECRET: undefined }, form)).status).toBe(503);
    expect(ops.verifyCode).not.toHaveBeenCalled();
    delete env.BETA_BUILDS;
    const headers = { cookie: await unlock() };
    expect((await request(file, env, { headers })).status).toBe(404);
    expect(await (await request(base, env, { headers })).text()).toContain("Builds staging soon");
  });
});

describe("LaunchOps client binding", () => {
  it.each(["pair", "consent", "unpair", "updates", "events", "diagnostics", "feedback", "pmf", "referrals", "claim"])(
    "proxies %s with scoped credentials, bounded query and generic upstream errors", async route => {
      const { env, fetch } = setup();
      const token = randomHex(32);
      fetch.mockResolvedValueOnce(Response.json({ ok: false, error: "pair_limit" }, { status: 429 }));
      if (route === "pair") await registerTicket(env, game, "ABCDE23456");
      const payload = route === "claim" ? { token } : route === "pair" ? { ticket: "ABCDE23456", tokenHash: await sha256Hex(token) } :
        route === "pmf" ? { score: "very_disappointed", missing: "Replay", build: "beta-1" } :
        route === "referrals" ? { label: "Friend" } :
        route === "unpair" ? {} : route === "consent" ? { journey_enabled: false, consent_version: "1" } :
        { session: randomHex(), build: "beta-1", ...(route === "feedback" ? { summary: "Frozen" } :
          route === "events" ? { events: [{ seq: 1, at: new Date().toISOString(), kind: "open" }] } : { records: [{ kind: "hang" }] }) };
      const body = route === "updates" ? undefined : JSON.stringify(payload);
      const res = await request(api + route + "?v=1", env, {
        method: body ? "POST" : "GET", body, headers: {
          authorization: "Bearer " + token, cookie: "cms_session=irrelevant", "content-type": "application/json",
          "cf-connecting-ip": "192.0.2.1",
        },
      });
      const [forward] = fetch.mock.calls[0];
      expect(forward.url).toBe("https://launchops.internal/v1/client/" + route + (route === "claim" ? "" : "?v=1"));
      expect(forward.headers.has("cookie")).toBe(false);
      expect(forward.headers.get("authorization")).not.toBe("Bearer " + token);
      expect(forward.headers.has("cf-connecting-ip")).toBe(false);
      expect(forward.method).toBe(body ? "POST" : "GET");
      if (route === "pair") expect((await forward.json()).tokenHash).not.toBe(payload.tokenHash);
      else expect(await forward.text()).toBe(body ?? "");
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: "Too many attempts." });
    },
  );

  it("keeps fragment claims inert until a click, restricts the claim cookie to browser connection", async () => {
    const { env, fetch } = setup();
    for (const path of ["/claim", base + "/claim"]) {
      const html = await (await request(path, env)).text();
      expect(html).toContain("location.hash.slice(1)");
      expect(html.indexOf("history.replaceState")).toBeLessThan(html.indexOf(".onclick"));
      expect(html).toContain("Claim invite");
      expect(html).not.toContain("src=");
    }
    expect((await request(api + "admin", env, postJson({}))).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
    const cookie = "__Host-lo_portal=" + randomHex(32);
    const set = cookie + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800";
    fetch.mockResolvedValueOnce(Response.json({ ok: true }, { headers: { "set-cookie": set } }));
    const claim = await request("/claim", env, postJson({ token: randomHex(32) }));
    expect(cookieOf(claim)).toBe(cookie);
    const result = await request(base + "/pair-ticket", env, postJson({}, "cms_session=other; " + cookie));
    expect(result.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("binds the browser to the paired app and checks installation revocation before R2", async () => {
    const { env, fetch, bucket } = setup();
    const portal = "__Host-lo_portal=" + randomHex(32);
    expect((await request(file, env, { headers: { cookie: portal } })).status).toBe(404);
    fetch.mockResolvedValueOnce(Response.json({ ok: true, ticket: "ABCDE23456" }))
      .mockResolvedValueOnce(Response.json({ ok: true, config: { slug: game } }));
    const connected = await request("/claim?connect", env, postJson({}, portal));
    expect(await connected.json()).toEqual({ ok: true, path: base });
    const headers = { cookie: cookieOf(connected) };
    expect((await request(file.replace(game, ridge), env, { headers })).status).toBe(404);
    expect((await request(file, env, { headers })).status).toBe(200);
    const pair = await fetch.mock.calls[1][0].json();
    const updates = fetch.mock.calls[2][0];
    expect(updates.url).toMatch(/\/updates$/);
    expect(await sha256Hex(updates.headers.get("authorization")!.slice(7))).toBe(pair.tokenHash);
    fetch.mockResolvedValueOnce(Response.json({ ok: false }, { status: 401 }));
    expect((await request(file, env, { headers })).status).toBe(404);
    expect(bucket.get).toHaveBeenCalledTimes(1);
  });
});

it("accepts Discord reports only from the signed bot bridge and returns no tester details", async () => {
  const { env, ops } = setup();
  env.WIKI_BRIDGE_SECRET = randomHex();
  env.GITHUB_TOKEN = randomHex();
  const body = JSON.stringify({
    discordId: "123", action: "beta-bug", payload: { game: ridge, summary: "Stopped on startup", interactionId: "456" },
  });
  const path = "/api/cms/wiki/bridge";
  expect((await request(path, env, post(body))).status).toBe(401);
  expect(ops.submitFeedback).not.toHaveBeenCalled();
  const time = String(Date.now());
  const signature = await hmacSignHex(env.WIKI_BRIDGE_SECRET, time + "\n" + body);
  const res = await request(path, env, {
    method: "POST", body, headers: { "x-rpt-time": time, "x-rpt-signature": signature, "content-type": "application/json" },
  });
  expect(await res.json()).toEqual({ ok: true });
  expect(ops.submitFeedback).toHaveBeenCalledWith({
    category: "bug", client: "Discord", summary: "Stopped on startup", testerLabel: "discord:123", idempotencyKey: "discord:456",
  });
});
