import { checkSameOrigin, HttpError, json, parseCookies, serializeCookie, type AppOps, type Env } from "./env";
import { signCookieValue, verifyCookieValue } from "./cmsAuth";
import { randomHex, sha256Hex } from "./crypto";
import { claimPage, portalPage } from "./betaViews";

const games = {
  "wipeout-forever": { title: "WipEout Forever", binding: "LAUNCHOPS_WIPEOUT" },
  "ridge-racer-forever": { title: "Ridge Racer Forever", binding: "LAUNCHOPS_RIDGE_RACER" },
} as const;
type Game = keyof typeof games;
function isGame(value: unknown): value is Game {
  return typeof value === "string" && Object.hasOwn(games, value);
}

const ttl = 7 * 86400;
const portalCookie = "__Host-lo_portal";
const cookieName = (game: Game) => "__Host-rpt-" + game;
const digest = /^[a-f0-9]{64}$/;
const fileName = /^(?:SHA256SUMS|[a-zA-Z0-9][\w.-]{0,159}\.(?:zip|tar\.gz))$/;
const unavailable = () => json({ ok: false, error: "beta_unavailable" }, 503);
const missing = () => new Response("Not found", { status: 404 });
type Session = { codeHash: string; testerId?: string } | { token: string; portal: string };

// Bound repeated public form submissions per isolate, even without a separate
// rate limiter binding. LaunchOps enforces its own pairing limits.
const attempts = new Map<string, { minute: number; count: number }>();
function limitForms(req: Request, route: string) {
  const ip = req.headers.get("cf-connecting-ip");
  if (!ip) return;
  const key = route + "/" + ip;
  const minute = Math.floor(Date.now() / 60000);
  const prev = attempts.get(key);
  const count = prev?.minute === minute ? prev.count + 1 : 1;
  if (attempts.size >= 4096 && !prev) attempts.delete(attempts.keys().next().value!);
  attempts.set(key, { minute, count });
  if (count > 10) throw new HttpError(429, "Please wait a minute before trying again.");
}

async function sessionCookie(env: Env, game: Game, session: Session) {
  // Domain separate beta signatures from the site's CMS session format.
  const value = await signCookieValue(`beta:${game}:${env.CMS_SESSION_SECRET}`, {
    ...session, exp: Date.now() + ttl * 1000,
  });
  return serializeCookie(cookieName(game), value, { maxAge: ttl, sameSite: "Strict" });
}

async function authenticate(req: Request, env: Env, game: Game, ops: AppOps): Promise<Session | null> {
  if (!env.CMS_SESSION_SECRET) return null;
  const session = await verifyCookieValue<Session>(
    `beta:${game}:${env.CMS_SESSION_SECRET}`, parseCookies(req)[cookieName(game)],
  );
  if (!session) return null;
  if ("codeHash" in session) {
    const result = await ops.verifyCodeHash(session.codeHash);
    if (!result.valid || result.tester?.status === "revoked") return null;
    return { codeHash: session.codeHash, testerId: result.tester?.id };
  }
  if (!env.LAUNCHOPS_HTTP) return null;
  const response = await env.LAUNCHOPS_HTTP.fetch(new Request("https://launchops.internal/v1/client/updates", {
    headers: { authorization: "Bearer " + session.token },
  }));
  return response.ok && (await response.json()).ok ? session : null;
}

// The HTTP binding also serves admin endpoints. Only expose the client protocol,
// forwarding neither the site's cookies nor any admin credentials.
const clientRoutes = new Set(["claim", "pair-ticket", "pair", "consent", "unpair", "updates", "events", "diagnostics", "feedback"]);
async function client(req: Request, env: Env, route: string, portal?: string) {
  if (!clientRoutes.has(route)) return missing();
  if (req.method !== (route === "updates" ? "GET" : "POST")) return json({ error: "method_not_allowed" }, 405);
  if (!env.LAUNCHOPS_HTTP) return unavailable();
  const headers = new Headers();
  for (const key of ["content-type", "content-encoding", "cf-connecting-ip", "authorization"]) {
    const value = req.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (route === "pair-ticket") {
    const cookie = portal ?? parseCookies(req)[portalCookie];
    if (cookie && /^[\w.-]+$/.test(cookie)) headers.set("cookie", portalCookie + "=" + cookie);
  }
  const url = "https://launchops.internal/v1/client/" + route + new URL(req.url).search;
  const init = { method: req.method, headers, body: req.body, duplex: "half", redirect: "manual" } as const;
  const response = await env.LAUNCHOPS_HTTP.fetch(new Request(url, init));
  const out = new Headers({ "content-type": "application/json; charset=utf-8" });
  const cookie = response.headers.get("set-cookie");
  if (route === "claim" && cookie?.startsWith(portalCookie + "=")) out.set("set-cookie", cookie);
  const retry = response.headers.get("retry-after");
  if (retry) out.set("retry-after", retry);
  return new Response(response.body, { status: response.status, headers: out });
}

// Personal links have no AppOps code hash. On explicit request, pair this
// browser as a client with reporting off. Only LaunchOps can select the game.
async function connectBrowser(req: Request, env: Env) {
  if (!env.CMS_SESSION_SECRET || !env.LAUNCHOPS_HTTP) return unavailable();
  const portal = parseCookies(req)[portalCookie];
  if (!portal) return json({ error: "invalid_session" }, 401);
  const post = (route: string, data: object) => client(new Request(new URL("/", req.url), {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": req.headers.get("cf-connecting-ip") || "" },
    body: JSON.stringify(data),
  }), env, route, portal);
  const ticket = await post("pair-ticket", { platform: "web" });
  if (!ticket.ok) return ticket;
  const token = randomHex(32);
  const paired = await post("pair", {
    ticket: (await ticket.json()).ticket, tokenHash: await sha256Hex(token), platform: "web",
  });
  if (!paired.ok) return paired;
  const game = (await paired.json()).config?.slug;
  if (!isGame(game)) return missing();
  return json({ ok: true, path: "/beta/" + game }, 200, {
    "set-cookie": await sessionCookie(env, game, { token, portal }),
  });
}

async function formBody(req: Request, limit = 8192) {
  if (Number(req.headers.get("content-length")) > limit) throw new HttpError(413, "Form too large.");
  const reader = req.body?.getReader();
  if (!reader) throw new HttpError(400, "Missing form.");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.byteLength) > limit) {
      await reader.cancel();
      throw new HttpError(413, "Form too large.");
    }
    chunks.push(value.slice());
  }
  try {
    return await new Response(new Blob(chunks), { headers: req.headers }).formData();
  } catch {
    throw new HttpError(400, "Invalid form.");
  }
}

function field(form: FormData, key: string, max: number, optional = false) {
  const value = form.get(key) ?? "";
  if (typeof value !== "string" || value.length > max || (!optional && !value.trim())) {
    throw new HttpError(400, "Check the " + key + " field.");
  }
  return value.trim();
}

// Reconstruct a limited diagnostics bundle. Never attach the uploaded file,
// its name, free-form logs, arbitrary identifiers, paths or other metadata.
async function diagnostics(file: FormDataEntryValue | null, flags?: Record<string, unknown>) {
  if (!file || (typeof file !== "string" && !file.size)) return;
  const invalid = new HttpError(400, "Choose a JSON diagnostics file with up to 200 event records.");
  if (typeof file === "string" || file.size > 65536) throw invalid;
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw invalid; }
  const records = Array.isArray(data) ? data : data?.records;
  if (!Array.isArray(records) || !records.length || records.length > 200) throw invalid;
  const signatures = String(flags?.errorSignatures || "").split(",").map(s => s.trim());
  const clean = records.map(r => {
    if (!["crash", "error", "hang", "interrupted", "background", "close", "open"].includes(r?.kind)) throw invalid;
    const event: Record<string, string | number> = { kind: r.kind };
    if (r.error_signature && signatures.includes(r.error_signature)) event.error_signature = r.error_signature;
    for (const key of ["elapsedMs", "durationMs", "count"]) {
      if (Number.isSafeInteger(r[key]) && r[key] >= 0) event[key] = r[key];
    }
    return event;
  });
  return clean;
}

// A connected browser has an installation ID in LaunchOps. Use the client
// feedback protocol to associate the report without exposing tester IDs.
async function browserFeedback(env: Env, token: string, report: Record<string, string>,
  records: Awaited<ReturnType<typeof diagnostics>>) {
  if (!env.LAUNCHOPS_HTTP) return unavailable();
  const http = env.LAUNCHOPS_HTTP;
  const session = randomHex();
  const submit = (route: string, fields: object) => http.fetch(new Request("https://launchops.internal/v1/client/" + route, {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ session, build: report.build, ...fields }),
  }));
  const response = await submit("feedback", report);
  if (!response.ok) return unavailable();
  const { feedbackId } = await response.json();
  if (!records) return json({ ok: true });
  const saved = await submit("diagnostics", { feedbackId, records, submitted: true }).catch(() => null);
  return json({ ok: true, attachmentStored: !!saved?.ok });
}

export async function submitDiscordBug(env: Env, discordId: string, payload: Record<string, unknown>) {
  const { game, summary, interactionId } = payload;
  if (!isGame(game) || typeof summary !== "string" || !summary.trim() || summary.length > 200 ||
      typeof interactionId !== "string" || !/^\d+$/.test(interactionId) || !/^\d+$/.test(discordId)) {
    throw new HttpError(400, "Invalid bug report.");
  }
  const ops = env[games[game].binding];
  if (!ops) return unavailable();
  const result = await ops.submitFeedback({
    category: "bug", client: "Discord", testerLabel: "discord:" + discordId, summary: summary.trim(),
    idempotencyKey: "discord:" + interactionId,
  });
  return result.ok ? json({ ok: true }) : unavailable();
}

function parseRange(value: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const offset = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return offset <= end ? { offset, length: end - offset + 1 } : null;
}

async function download(req: Request, bucket: NonNullable<Env["BETA_BUILDS"]>, ops: AppOps,
  session: Session, prefix: string, build: string, artifact: string) {
  const key = prefix + artifact;
  const headers = new Headers({
    "content-disposition": `attachment; filename="${artifact}"`,
    "content-type": artifact === "SHA256SUMS" ? "text/plain" : "application/octet-stream",
    "cache-control": "private, no-store", "accept-ranges": "bytes", vary: "Cookie",
  });
  const requested = req.headers.get("range");
  let range: ReturnType<typeof parseRange> = null;
  if (requested !== null || req.method === "HEAD") {
    const meta = await bucket.head(key);
    if (!meta) return missing();
    if (req.method === "HEAD") {
      headers.set("content-length", String(meta.size));
      return new Response(null, { headers });
    }
    range = parseRange(requested!, meta.size);
    if (!range) {
      headers.set("content-range", "bytes */" + meta.size);
      return new Response(null, { status: 416, headers });
    }
    headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${meta.size}`);
  }
  const object = await bucket.get(key, range ? { range } : undefined);
  if (!object) return missing();
  headers.set("content-length", String(range?.length ?? object.size));
  if (!range && artifact !== "SHA256SUMS") {
    const identity = "codeHash" in session ? session : {};
    try { await ops.recordDownload({ ...identity, build, artifact }); }
    catch { /* Tracking must not interrupt a download. */ }
  }
  return new Response(object.body, { status: range ? 206 : 200, headers });
}

async function routeBeta(req: Request, env: Env) {
  const { pathname, searchParams } = new URL(req.url);
  const post = req.method === "POST";
  if (post) checkSameOrigin(req);
  if (pathname === "/claim") {
    if (!post) return claimPage();
    return searchParams.has("connect") ? connectBrowser(req, env) : client(req, env, "claim");
  }
  const match = /^\/(api\/)?beta\/([^/]+)(?:\/(.*))?$/.exec(pathname);
  if (!match || !isGame(match[2])) return missing();
  const [, api, game, route = ""] = match;
  if (api) return route.startsWith("client/") ? client(req, env, route.slice(7)) : missing();
  const { title, binding } = games[game];
  const path = "/beta/" + game;
  if (route === "claim") return post ? client(req, env, "claim") : claimPage(game, title);
  const artifact = route.startsWith("files/") ? route.slice(6) : "";
  if (post ? !["unlock", "waitlist", "feedback", "pair-ticket"].includes(route) : route && !fileName.test(artifact)) {
    return missing();
  }
  const ops = env[binding];
  if (post && route !== "pair-ticket") limitForms(req, route);
  const gate = (notice = "", status = 200, staging = false) =>
    portalPage({ title, path, notice, status, staging });
  if (!ops) {
    if (artifact) return missing();
    return post ? unavailable() : gate("Beta services are temporarily unavailable. Please check back soon.");
  }
  if (route === "waitlist") {
    const form = await formBody(req);
    const email = field(form, "email", 254);
    const platform = field(form, "platform", 24);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["macos", "windows", "linux"].includes(platform)) {
      return gate("Check your email address and operating system.", 400);
    }
    await ops.addWaitlist({ email, platform, stack: field(form, "controller", 200),
      notes: "Owned discs: " + field(form, "discs", 500) });
    return gate("Thanks for joining the waitlist. Watch your inbox for an invitation.");
  }
  const session = route === "unlock" ? null : await authenticate(req, env, game, ops);
  if (artifact && (!session || !env.BETA_BUILDS)) return missing();
  if (route === "pair-ticket") {
    // A legacy invite hash cannot mint tickets. LaunchOps validates its own
    // signed claim cookie, even if the browser also has an invite-code session.
    const portal = session && "portal" in session ? session.portal : undefined;
    return client(req, env, "pair-ticket", portal);
  }
  if (route === "feedback" && !session) return json({ error: "invalid_session" }, 401);
  const config = await ops.getConfig();
  if (!config || config.slug !== game || config.paused) {
    return artifact ? missing() : gate("Downloads are paused. You can still join the waitlist.", 503);
  }
  const build = /^[\w-][\w.-]{0,59}$/.test(config.currentBuild || "") ? config.currentBuild! : "beta-1";
  const prefix = game + "/" + build + "/";
  if (route === "unlock") {
    if (!env.CMS_SESSION_SECRET) return gate("Unlock is temporarily unavailable.", 503);
    const code = field(await formBody(req), "code", 256);
    const result = await ops.verifyCode(code, { recordRedeem: true });
    if (!result.valid || !result.codeHash || !digest.test(result.codeHash) || result.tester?.status === "revoked") {
      return gate("That invite code was not accepted. Check the game and code in your invitation.", 401);
    }
    return new Response(null, { status: 303, headers: {
      location: path, "set-cookie": await sessionCookie(env, game, { codeHash: result.codeHash }),
    } });
  }
  if (artifact && session && env.BETA_BUILDS) {
    return download(req, env.BETA_BUILDS, ops, session, prefix, build, artifact);
  }
  if (route === "feedback" && session) {
    const form = await formBody(req, 81920);
    const summary = field(form, "summary", 200);
    const body = field(form, "details", 8000, true);
    const records = await diagnostics(form.get("diagnostics"), config.flags);
    const report = { summary, body, category: form.get("category") === "feature" ? "feature" : "bug", build };
    if ("token" in session) return browserFeedback(env, session.token, report, records);
    const attachment = records ? {
      name: "diagnostics.json", type: "application/json", bytes: new TextEncoder().encode(JSON.stringify(records)),
    } : undefined;
    const result = await ops.submitFeedback({ ...session, ...report, client: "Beta portal", portalBuild: build }, attachment);
    if (!result.ok) return unavailable();
    return json({ ok: true, attachmentStored: attachment ? !!result.attachmentStored : undefined });
  }
  const list = await env.BETA_BUILDS?.list({ prefix, delimiter: "/" });
  const files = (list?.objects || []).filter(o => o.key.startsWith(prefix))
    .map(o => ({ name: o.key.slice(prefix.length), size: o.size })).filter(o => fileName.test(o.name));
  const staging = !files.some(f => f.name !== "SHA256SUMS");
  if (!session) return gate("", 200, staging);
  return portalPage({ title, path, build, files, staging });
}

export async function handleBetaPortal(req: Request, env: Env) {
  let response;
  try {
    response = await routeBeta(req, env);
  } catch (error) {
    response = error instanceof HttpError ? json({ error: error.message }, error.status) : unavailable();
  }
  if (!response.headers.has("cache-control")) response.headers.set("cache-control", "no-store");
  response.headers.set("x-robots-tag", "noindex, nofollow");
  response.headers.set("referrer-policy", "no-referrer");
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("x-frame-options", "DENY");
  response.headers.set("strict-transport-security", "max-age=63072000; includeSubDomains; preload");
  return response;
}
