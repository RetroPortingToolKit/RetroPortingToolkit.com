import { HttpError, json, parseCookies, serializeCookie, type AppOps, type Env } from "./env";
import { signCookieValue, verifyCookieValue } from "./cmsAuth";
import { randomHex, sha256Hex } from "./crypto";
import { claimPage, portalPage, privacyPage } from "./betaViews";
import { checkGrowth, client, clientRoutes, digest, forward, portalCookie, readClientBody, rejectedClaim, unauthorized } from "./betaClient";
import { boundedBody, guardRequest, invalid, rateLimit, resetUnlock, secureResponse, unavailable, verifyForm } from "./betaSecurity";

const games = {
  "wipeout-forever": { title: "WipEout Forever", binding: "LAUNCHOPS_WIPEOUT" },
  "ridge-racer-forever": { title: "Ridge Racer Forever", binding: "LAUNCHOPS_RIDGE_RACER" },
} as const;
type Game = keyof typeof games;
function isGame(value: unknown): value is Game {
  return typeof value === "string" && Object.hasOwn(games, value);
}

const ttl = 7 * 86400;
const receiptName = "__Host-rpt-claim";
const cookieName = (game: Game) => "__Host-rpt-" + game;
const fileName = /^(?:SHA256SUMS|[a-zA-Z0-9][\w.-]{0,159}\.(?:zip|tar\.gz))$/;
const missing = () => new Response("Not found", { status: 404 });
type Session = { codeHash: string; testerId?: string } | { token: string; portal: string; claimHash?: string; pmfEligible?: boolean; referralsRemaining?: number };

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
  if (!response.ok) return null;
  const updates = await response.json();
  if (updates?.ok !== true) return null;
  return { ...session, pmfEligible: updates.pmfEligible === true,
    referralsRemaining: Number.isSafeInteger(updates.referralsRemaining) ? updates.referralsRemaining : 0 };
}

// A signed receipt ties a consumed fragment to this browser. Never reveal a store code twice.
type Receipt = { claimHash: string; portalHash: string; game?: Game };
async function receipt(req: Request, env: Env, portal: string) {
  const saved = await verifyCookieValue<Receipt>("beta-claim:" + env.CMS_SESSION_SECRET, parseCookies(req)[receiptName]);
  return saved && saved.portalHash === await sha256Hex(portal) ? saved : null;
}

async function claim(req: Request, env: Env, game?: Game) {
  const data = await readClientBody(req, "claim");
  if (Object.keys(data).length !== 1 || typeof data.token !== "string" || !digest.test(data.token)) return rejectedClaim();
  const claimHash = await sha256Hex(data.token);
  const portal = parseCookies(req)[portalCookie];
  const saved = portal && await receipt(req, env, portal);
  const target = game ?? (saved ? saved.game : undefined);
  if (target) {
    const ops = env[games[target].binding];
    const session = ops && await authenticate(req, env, target, ops);
    if (session && "token" in session && session.claimHash === claimHash) {
      return json({ ok: true, path: "/beta/" + target });
    }
  }
  if (saved && saved.claimHash === claimHash && saved.game === game) {
    // A receipt alone can resume the connection prompt, never authorize a download.
    return json({ ok: true });
  }
  const res = await forward(env, "claim", data);
  if (!res.ok) return res;
  const value = res.headers.get("set-cookie")!.split(";")[0].slice(portalCookie.length + 1);
  const signed = await signCookieValue("beta-claim:" + env.CMS_SESSION_SECRET, {
    claimHash, game, portalHash: await sha256Hex(value), exp: Date.now() + ttl * 1000,
  });
  res.headers.append("set-cookie", serializeCookie(receiptName, signed, { maxAge: ttl, sameSite: "Strict" }));
  return res;
}

// Personal links have no AppOps code hash. On explicit request, pair this
// browser as a client with reporting off. Only LaunchOps can select the game.
async function connectBrowser(req: Request, env: Env) {
  if (!env.CMS_SESSION_SECRET || !env.LAUNCHOPS_HTTP) return unavailable();
  const portal = parseCookies(req)[portalCookie];
  if (!portal) return json({ error: "invalid_session" }, 401);
  if (!/^[\w.-]{1,512}$/.test(portal)) return unauthorized();
  if (Object.keys(await readClientBody(req, "connect")).length) throw invalid();
  const saved = await receipt(req, env, portal);
  const ticket = await forward(env, "pair-ticket", { platform: "web" }, new Headers({ cookie: portalCookie + "=" + portal }));
  if (!ticket.ok) return ticket;
  const token = randomHex(32);
  const paired = await forward(env, "pair", {
    ticket: (await ticket.json()).ticket, tokenHash: await sha256Hex(token), platform: "web",
  });
  if (!paired.ok) return paired;
  const game = (await paired.json()).config?.slug;
  if (!isGame(game)) return missing();
  const response = json({ ok: true, path: "/beta/" + game }, 200, {
    "set-cookie": await sessionCookie(env, game, { token, portal, claimHash: saved?.claimHash }),
  });
  if (saved && saved.game !== game) {
    const signed = await signCookieValue("beta-claim:" + env.CMS_SESSION_SECRET, { ...saved, game });
    response.headers.append("set-cookie", serializeCookie(receiptName, signed, { maxAge: ttl, sameSite: "Strict" }));
  }
  return response;
}

async function formBody(req: Request, limit = 8192) {
  if (!/^(?:application\/x-www-form-urlencoded|multipart\/form-data)(?:;|$)/i.test(req.headers.get("content-type") || "")) {
    throw new HttpError(415, "Expected form.");
  }
  const body = await boundedBody(req, limit);
  try { return await body.formData(); } catch { throw invalid(); }
}

function field(form: FormData, key: string, max: number, optional = false) {
  const value = form.get(key) ?? "";
  if (typeof value !== "string" || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) || (!optional && !value.trim())) {
    throw new HttpError(400, "Check the " + key + " field.");
  }
  return value.trim();
}

// Reconstruct a limited diagnostics bundle. Never attach the uploaded file,
// its name, free-form logs, arbitrary identifiers, paths or other metadata.
async function diagnostics(file: FormDataEntryValue | null, flags?: Record<string, unknown>) {
  if (file === null || (typeof file !== "string" && !file.size && !file.name)) return;
  const invalid = new HttpError(400, "Choose a JSON diagnostics file with up to 200 event records.");
  if (typeof file === "string" || file.size > 65536 || file.type !== "application/json" || !/\.json$/i.test(file.name)) throw invalid;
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
  return Number.isSafeInteger(offset) && Number.isSafeInteger(end) && offset <= end ? { offset, length: end - offset + 1 } : null;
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

function sourceTag(value: unknown) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9._:-]{0,64}$/.test(value)) throw invalid();
  return value.toLowerCase();
}

async function routeBeta(req: Request, env: Env) {
  const { pathname, search } = new URL(req.url);
  const post = req.method === "POST";
  if (pathname === "/claim") {
    if (search && !(post && search === "?connect")) throw invalid();
    if (!post) return claimPage();
    await rateLimit(req, env, search ? "pair-ticket" : "claim");
    return search ? connectBrowser(req, env) : claim(req, env);
  }
  let source = "";
  if (search && !(pathname.startsWith("/api/beta/") && search === "?v=1")) {
    const params = [...new URLSearchParams(search)];
    if (req.method !== "GET" || !pathname.startsWith("/beta/") || !isGame(pathname.slice("/beta/".length)) ||
        params.length !== 1 || !["source", "utm_source"].includes(params[0][0])) throw invalid();
    source = sourceTag(params[0][1]);
  }
  if (pathname === "/beta/privacy" && !post) return privacyPage();
  const match = /^\/(api\/)?beta\/([^/]+)(?:\/(.*))?$/.exec(pathname);
  if (!match || !isGame(match[2])) return missing();
  const [, api, game, rest = ""] = match;
  const route = api ? rest.slice(7) : rest;
  const { title, binding } = games[game];
  const ops = env[binding];
  const path = "/beta/" + game;
  if (route === "pair-ticket" && !env.CMS_SESSION_SECRET) return unauthorized();
  if (api) {
    if (!rest.startsWith("client/") || !clientRoutes.has(route)) return missing();
    if (req.method !== (route === "updates" ? "GET" : "POST")) return json({ error: "method_not_allowed" }, 405);
    await rateLimit(req, env, "client", 120);
    if (route !== "claim" && route !== "pair-ticket") {
      await rateLimit(req, env, "client/" + route, route === "pair" ? 20 : 60);
      return client(req, env, route, game);
    }
  }
  if (route === "claim") {
    if (!post) {
      const current = ops && await authenticate(req, env, game, ops);
      return claimPage(game, title, current && "token" in current ? current.claimHash : undefined);
    }
    await rateLimit(req, env, "claim");
    return claim(req, env, game);
  }
  const artifact = route.startsWith("files/") ? route.slice(6) : "";
  if (post ? !["unlock", "waitlist", "feedback", "pair-ticket", "pmf", "referrals"].includes(route) :
    route && (!fileName.test(artifact) || artifact.includes(".."))) return missing();
  if (post && route !== "unlock") await rateLimit(req, env, route);
  if (route === "unlock") await rateLimit(req, env, "unlock-form", 30);
  const gate = (notice = "", status = 200, staging = false) =>
    portalPage({ title, path, notice, status, staging, source }, env);
  if (!ops) {
    if (artifact) return missing();
    if (route === "pair-ticket") return unauthorized();
    return post ? unavailable() : gate("Beta services are temporarily unavailable. Please check back soon.");
  }
  if (route === "waitlist") {
    const form = await formBody(req);
    await verifyForm(req, env, form, route, ["email", "platform", "controller", "discs", "source", "qualifier"]);
    const email = field(form, "email", 254);
    const platform = field(form, "platform", 24);
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || !["macos", "windows", "linux"].includes(platform)) throw invalid();
    await ops.addWaitlist({ email, platform, stack: field(form, "controller", 200),
      source: sourceTag(form.get("source") ?? "") || undefined,
      qualifier: field(form, "qualifier", 400, true) || undefined,
      notes: "Owned discs: " + field(form, "discs", 500) });
    return new Response("Thanks. We’ll email you if a spot opens.");
  }
  const session = route === "unlock" ? null : await authenticate(req, env, game, ops);
  if (artifact && (!session || !env.BETA_BUILDS)) return missing();
  if (route === "pair-ticket") {
    if (!session || !("portal" in session)) return unauthorized();
    return client(req, env, route, game, session.portal);
  }
  if (route === "pmf" || route === "referrals") {
    if (!session || !("token" in session)) return unauthorized();
    // guardRequest requires same-origin POSTs. Accept only JSON for these cookie actions.
    const data = await readClientBody(req, route);
    checkGrowth(route, data, true);
    const response = await forward(env, route, data, new Headers({ authorization: "Bearer " + session.token }));
    if (!response.ok || route === "pmf") return response;
    const { joinLink, remaining } = await response.json();
    if (typeof joinLink !== "string" || !/^https:\/\/launch\.companycompany\.company\/join#[\w.-]+$/.test(joinLink) ||
        !Number.isSafeInteger(remaining) || remaining < 0) return unavailable();
    return json({ ok: true, joinLink, remaining });
  }
  if (route === "feedback" && !session) return unauthorized();
  let form: FormData | undefined;
  if (route === "unlock" || route === "feedback") {
    form = await formBody(req, route === "feedback" ? 81920 : 8192);
    await verifyForm(req, env, form, route, route === "unlock" ? ["code"] : ["summary", "details", "category", "diagnostics"]);
  }
  const config = await ops.getConfig();
  if (!config || config.slug !== game || config.paused) {
    return artifact ? missing() : gate("Downloads are paused. You can still join the waitlist.", 503);
  }
  const build = config.currentBuild || "beta-1";
  if (!/^[\w-][\w.-]{0,59}$/.test(build) || build.includes("..")) return artifact ? missing() : unavailable();
  const prefix = game + "/" + build + "/";
  if (route === "unlock") {
    const code = field(form!, "code", 256);
    if (!/^[a-zA-Z0-9 -]+$/.test(code)) throw invalid();
    const id = await rateLimit(req, env, "unlock", 5);
    const result = await ops.verifyCode(code, { recordRedeem: true }).catch(async error => {
      await resetUnlock(env, id, true);
      throw error;
    });
    if (!result.valid || !result.codeHash || !digest.test(result.codeHash) || result.tester?.status === "revoked") {
      return new Response("Invitation not accepted.", { status: 401 });
    }
    await resetUnlock(env, id);
    return new Response(null, { status: 303, headers: {
      location: path, "set-cookie": await sessionCookie(env, game, { codeHash: result.codeHash }),
    } });
  }
  if (route === "feedback" && session && form) {
    const summary = field(form, "summary", 200);
    const body = field(form, "details", 8000, true);
    const records = await diagnostics(form.get("diagnostics"), config.flags);
    const category = field(form, "category", 12);
    if (!["bug", "feature"].includes(category)) throw invalid();
    const report = { summary, body, category, build };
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
    .map(o => ({ name: o.key.slice(prefix.length), size: o.size })).filter(o => fileName.test(o.name) && !o.name.includes(".."));
  if (artifact && session && env.BETA_BUILDS) {
    if (!files.some(f => f.name === artifact)) return missing();
    return download(req, env.BETA_BUILDS, ops, session, prefix, build, artifact);
  }
  const staging = !files.some(f => f.name !== "SHA256SUMS");
  if (!session) return gate("", 200, staging);
  return portalPage({ title, path, build, files, staging,
    growth: "token" in session ? { pmfEligible: session.pmfEligible, referralsRemaining: session.referralsRemaining } : undefined }, env);
}

export async function handleBetaPortal(req: Request, env: Env) {
  let response;
  try {
    response = guardRequest(req) ?? await routeBeta(req, env);
  } catch (error) {
    if (error instanceof HttpError && error.status === 429) {
      response = json({ error: "Too many attempts." }, 429, { "retry-after": String(error.extra?.retry ?? 60) });
    } else if (error instanceof HttpError && error.status < 500) {
      response = json({ error: error.status === 403 ? "Reload the form." : "Invalid request." }, error.status);
    } else response = unavailable();
  }
  return secureResponse(req, response);
}
