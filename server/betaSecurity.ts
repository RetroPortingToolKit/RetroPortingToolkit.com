import { hmacSignHex, randomHex, timingSafeEqual } from "./crypto";
import { HttpError, json, type D1Database, type Env } from "./env";

const origins = new Set(["https://retroportingtoolkit.com", "https://www.retroportingtoolkit.com"]);
export const invalid = () => new HttpError(400, "Invalid request.");
export const unavailable = () => json({ ok: false, error: "beta_unavailable" }, 503);

export function guardRequest(req: Request) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  const url = new URL(req.url);
  const api = url.pathname.startsWith("/api/beta/");
  if (origin !== null && !origins.has(origin)) return new Response(null, { status: 403 });
  if (req.method === "OPTIONS") {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: {
      "access-control-allow-methods": "GET, HEAD, POST",
      "access-control-allow-headers": "Authorization, Content-Type",
    } });
  }
  if (!["GET", "HEAD", "POST"].includes(req.method)) return new Response(null, { status: 405 });
  // Native clients use bearer credentials. Cookie mutations require a same-origin browser.
  if (req.method === "POST" && ((!api && origin !== url.origin) ||
      (site !== null && site !== "same-origin" && !(api && site === "same-site" && origin)))) {
    return json({ error: "Forbidden" }, 403);
  }
}

export function secureResponse(req: Request, response: Response) {
  const h = response.headers;
  const origin = req.headers.get("origin");
  if (origin && origins.has(origin)) h.set("access-control-allow-origin", origin);
  h.append("vary", "Origin");
  if (!h.has("cache-control")) h.set("cache-control", "no-store");
  if (!h.has("content-security-policy")) h.set("content-security-policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  h.set("x-robots-tag", "noindex, nofollow");
  h.set("referrer-policy", "no-referrer");
  h.set("x-content-type-options", "nosniff");
  h.set("x-frame-options", "DENY");
  h.set("strict-transport-security", "max-age=63072000; includeSubDomains; preload");
  h.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=()");
  h.set("cross-origin-opener-policy", "same-origin");
  return req.method === "HEAD" ? new Response(null, { status: response.status, headers: h }) : response;
}

const minute = 60_000;
const lifetime = 120 * minute;
const ready = new WeakSet<D1Database>();
type Counter = { hits: number; expires: number };
const local = new WeakMap<Env, Map<string, Counter>>();

async function schema(db: D1Database) {
  if (ready.has(db)) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS beta_rate_limits (id TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL)"),
    db.prepare("CREATE INDEX IF NOT EXISTS beta_expiry ON beta_rate_limits(expires)"),
  ]);
  ready.add(db);
}

function memory(env: Env) {
  if (!local.has(env)) local.set(env, new Map());
  return local.get(env)!;
}

// Reserve before calling LaunchOps so concurrent requests cannot all pass a read/check.
// A challenge uses the same atomic operation with a capacity of one.
async function reserve(env: Env, id: string, max: number, duration: number, now: number) {
  const db = env.WIKI_ACCESS;
  const unlock = id.startsWith("unlock:");
  const expires = now + duration;
  if (!db) {
    const rows = memory(env);
    for (const [key, value] of rows) if (value.expires <= now) rows.delete(key);
    const prev = rows.get(id);
    if (prev && prev.hits >= max) return prev.expires;
    if (!prev && rows.size >= 8192) throw new HttpError(503, "Unavailable");
    rows.set(id, { hits: (prev?.hits ?? 0) + 1, expires: unlock ? expires : prev?.expires ?? expires });
    return 0;
  }
  await schema(db);
  await db.prepare("DELETE FROM beta_rate_limits WHERE id IN (SELECT id FROM beta_rate_limits WHERE expires <= ? LIMIT 32)")
    .bind(now).run();
  const row = await db.prepare(`INSERT INTO beta_rate_limits(id,hits,expires) VALUES (?,1,?)
    ON CONFLICT(id) DO UPDATE SET
      hits = CASE WHEN expires <= ? THEN 1 ELSE hits + 1 END,
      expires = CASE WHEN expires <= ? OR ? THEN excluded.expires ELSE expires END
    WHERE expires <= ? OR hits < ? RETURNING hits`)
    .bind(id, expires, now, now, Number(unlock), now, max).first();
  if (row) return 0;
  return (await db.prepare("SELECT expires FROM beta_rate_limits WHERE id=?").bind(id)
    .first<Counter>())?.expires ?? expires;
}

// LaunchOps tickets do not carry an app identifier. Remember only a keyed tag for
// the ticket lifetime, so another game's URL cannot consume it or bind its credential.
async function ticketKey(env: Env, game: string, ticket: string) {
  return "ticket:" + await hmacSignHex(env.CMS_SESSION_SECRET!, "beta-ticket:" + game + ":" + ticket.toUpperCase());
}

export async function registerTicket(env: Env, game: string, ticket: string) {
  if (await reserve(env, await ticketKey(env, game, ticket), 1, 10 * minute, Date.now())) {
    throw new HttpError(503, "Unavailable");
  }
}

export async function consumeTicket(env: Env, game: string, ticket: string) {
  const id = await ticketKey(env, game, ticket);
  if (env.WIKI_ACCESS) {
    await schema(env.WIKI_ACCESS);
    return !!await env.WIKI_ACCESS.prepare("DELETE FROM beta_rate_limits WHERE id=? AND expires>? RETURNING id")
      .bind(id, Date.now()).first();
  }
  const rows = memory(env);
  return (rows.get(id)?.expires ?? 0) > Date.now() && rows.delete(id);
}

export async function rateLimit(req: Request, env: Env, scope: string, max = 10) {
  if (!env.CMS_SESSION_SECRET) throw new HttpError(503, "Unavailable");
  const ip = req.headers.get("cf-connecting-ip") || "unknown";
  const id = scope + ":" + await hmacSignHex(env.CMS_SESSION_SECRET, "beta-rate:" + scope + ":" + ip);
  const now = Date.now();
  const until = await reserve(env, id, max, scope === "unlock" ? 15 * minute : minute, now);
  if (until) {
    throw new HttpError(429, "Too many attempts.", { retry: Math.max(1, Math.ceil((until - now) / 1000)) });
  }
  return id;
}

export async function resetUnlock(env: Env, id: string, failure = false) {
  if (env.WIKI_ACCESS) {
    const sql = failure ? "UPDATE beta_rate_limits SET hits = max(0, hits - 1) WHERE id=?" :
      "DELETE FROM beta_rate_limits WHERE id=?";
    await env.WIKI_ACCESS.prepare(sql).bind(id).run();
  } else {
    const rows = memory(env);
    const row = rows.get(id);
    if (failure && row) row.hits--;
    else rows.delete(id);
  }
}

export async function challenge(env: Env, path: string) {
  if (!env.CMS_SESSION_SECRET) return "";
  const data = Date.now() + "." + randomHex();
  return data + "." + await hmacSignHex(env.CMS_SESSION_SECRET, "beta-form:" + path + ":" + data);
}

export async function verifyForm(req: Request, env: Env, form: FormData, action: string, fields: string[]) {
  const allowed = new Set([...fields, "website", "challenge", "cf-turnstile-response"]);
  for (const key of form.keys()) if (!allowed.delete(key)) throw invalid();
  const token = form.get("challenge");
  const reject = new HttpError(403, "Reload the form.");
  if (!env.CMS_SESSION_SECRET) throw new HttpError(503, "Unavailable");
  if (form.get("website") !== "" || typeof token !== "string" ||
      !/^\d{13}\.[a-f0-9]{36}\.[a-f0-9]{64}$/.test(token)) throw reject;
  const [stamp, nonce, signature] = token.split(".");
  const url = new URL(req.url);
  const expected = await hmacSignHex(env.CMS_SESSION_SECRET, "beta-form:" + url.pathname + ":" + stamp + "." + nonce);
  const now = Date.now();
  const age = now - Number(stamp);
  if (age < 1000 || age > lifetime || !timingSafeEqual(signature, expected)) throw reject;
  if (await reserve(env, "form:" + nonce, 1, lifetime - age + 1, now)) throw reject;

  const response = form.get("cf-turnstile-response");
  if (response !== null && (typeof response !== "string" || response.length > 2048)) throw reject;
  if (!env.TURNSTILE_SECRET_KEY) return;
  if (!response) throw reject;
  try {
    const check = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response }),
    });
    if (!check.ok) throw reject;
    const result = await check.json();
    if (result.success !== true || result.hostname !== url.hostname || result.action !== action) throw reject;
  } catch { throw reject; }
}

export async function boundedBody(req: Request, limit: number) {
  if (req.headers.has("content-encoding")) throw new HttpError(415, "Unsupported format.");
  const large = new HttpError(413, "Request too large.");
  if (Number(req.headers.get("content-length")) > limit) throw large;
  const reader = req.body?.getReader();
  if (!reader) throw invalid();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > limit) {
      await reader.cancel();
      throw large;
    }
    chunks.push(value.slice());
  }
  return new Response(new Blob(chunks), { headers: { "content-type": req.headers.get("content-type") || "" } });
}
