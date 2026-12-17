import { hmacSignHex, sha256Hex } from "./crypto";
import { HttpError, json, serializeCookie, type Env } from "./env";
import { boundedBody, consumeTicket, invalid, registerTicket, unavailable } from "./betaSecurity";

export const portalCookie = "__Host-lo_portal";
export const digest = /^[a-f0-9]{64}$/;
export const rejectedClaim = () => json({ error: "Invitation not accepted." }, 401);
export const unauthorized = () => json({ error: "invalid_session" }, 401);
export const clientRoutes = new Set(["claim", "pair-ticket", "pair", "consent", "unpair", "updates", "events", "diagnostics", "feedback", "pmf", "referrals"]);
type Data = Record<string, unknown>;

export async function readClientBody(req: Request, route: string): Promise<Data> {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get("content-type") || "")) {
    throw new HttpError(415, "Expected JSON.");
  }
  const limit = route === "events" ? 32768 : ["feedback", "diagnostics"].includes(route) ? 65536 : 2048;
  const body = await boundedBody(req, limit);
  const data = await body.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw invalid();
  return data;
}

function fields(data: Data, allowed: string[]) {
  if (Object.keys(data).some(key => !allowed.includes(key))) throw invalid();
}
const identifier = (value: unknown) => typeof value === "string" && /^[\w.-]{1,60}$/.test(value);

const oneOf = (value: unknown, options: string[]) => typeof value === "string" && options.includes(value);
const natural = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

export function checkGrowth(route: "pmf" | "referrals", data: Data, browser = false) {
  const text = (value: unknown, max: number) => value === undefined ||
    (typeof value === "string" && value.length <= max && !/\p{Cc}/u.test(value));
  if (route === "referrals") {
    fields(data, ["label"]);
    if (!text(data.label, 80)) throw invalid();
    return;
  }
  fields(data, browser ? ["score", "missing"] : ["score", "missing", "build"]);
  if (!oneOf(data.score, ["very_disappointed", "somewhat_disappointed", "not_disappointed"]) ||
      !text(data.missing, 500) || (data.build !== undefined && !identifier(data.build))) throw invalid();
}

function checkConsent(data: Data) {
  fields(data, ["journeyEnabled", "diagnosticsEnabled", "consentVersion", "journey_enabled", "diagnostics_enabled", "consent_version"]);
  const values = ["journeyEnabled", "diagnosticsEnabled", "consentVersion"].map(key => {
    const alias = key.replace(/[A-Z]/, c => "_" + c.toLowerCase());
    if (key in data && alias in data) throw invalid();
    return key in data ? data[key] : data[alias];
  });
  if (!identifier(values[2]) || values.slice(0, 2).every(v => v === undefined) ||
      values.slice(0, 2).some(v => v !== undefined && typeof v !== "boolean" && v !== 0 && v !== 1)) throw invalid();
}

function checkRecords(data: Data, events: boolean) {
  fields(data, events ? ["session", "build", "events"] : ["session", "build", "records", "submitted", "feedbackId"]);
  if (!events && ((data.submitted !== undefined && typeof data.submitted !== "boolean") ||
      (data.submitted ? !identifier(data.feedbackId) : data.feedbackId !== undefined))) throw invalid();
  const records = events ? data.events : data.records;
  if (!Array.isArray(records) || !records.length || records.length > (events ? 50 : 200)) throw invalid();
  for (const r of records) {
    if (!r || typeof r !== "object" || Array.isArray(r)) throw invalid();
    fields(r, events ? ["seq", "kind", "at", "milestone", "error_signature", "errorSignature", "elapsedMs"] :
      ["kind", "error_signature", "elapsedMs", "durationMs", "count"]);
    if (!oneOf(r.kind, ["open", "background", "close", "interrupted", "crash", "error", events ? "milestone" : "hang"]) ||
        ["elapsedMs", "durationMs", "count"].some(k => k in r && !natural(r[k])) ||
        ("error_signature" in r && !identifier(r.error_signature))) throw invalid();
    if (!events) continue;
    const signature = r.error_signature ?? r.errorSignature;
    if (!natural(r.seq) || typeof r.at !== "string" || !/^\d{4}-\d\d-\d\dT/.test(r.at) || !Number.isFinite(Date.parse(r.at)) ||
        (r.kind === "milestone" ? !identifier(r.milestone) : "milestone" in r) ||
        ("errorSignature" in r && "error_signature" in r) ||
        (signature === undefined ? r.kind === "error" : !identifier(signature) || !["error", "crash"].includes(r.kind))) throw invalid();
  }
}

// LaunchOps authenticates an installation without knowing the URL's game.
// Derive a separate credential per game. Only its hash goes into the pairing record.
function credential(env: Env, game: string, hash: string) {
  return hmacSignHex(env.CMS_SESSION_SECRET!, "beta-client:" + game + ":" + hash);
}

export async function client(req: Request, env: Env, route: string, game: string, portal?: string) {
  if (!env.LAUNCHOPS_HTTP || !env.CMS_SESSION_SECRET) return unavailable();
  const headers = new Headers();
  const data = route === "updates" ? {} : await readClientBody(req, route);
  if (data.platform !== undefined && (typeof data.platform !== "string" || !/^[\w.-]{1,24}$/.test(data.platform))) throw invalid();
  if (route === "pair-ticket") {
    if (!portal || !/^[\w.-]{1,512}$/.test(portal)) return unauthorized();
    fields(data, ["platform"]);
    headers.set("cookie", portalCookie + "=" + portal);
  } else if (route === "pair") {
    fields(data, ["ticket", "tokenHash", "token_hash", "platform"]);
    const hash = data.tokenHash ?? data.token_hash;
    if (typeof hash !== "string" || !digest.test(hash) || ("tokenHash" in data && "token_hash" in data) ||
        typeof data.ticket !== "string" || !/^[A-Z2-7]{10}$/i.test(data.ticket)) throw invalid();
    if (!await consumeTicket(env, game, data.ticket)) return unauthorized();
    data.tokenHash = await sha256Hex(await credential(env, game, hash));
    delete data.token_hash;
  } else {
    const token = /^Bearer ([a-f0-9]{64})$/i.exec(req.headers.get("authorization") || "")?.[1];
    if (!token || !digest.test(token)) return unauthorized();
    headers.set("authorization", "Bearer " + await credential(env, game, await sha256Hex(token)));
    if (route === "feedback") {
      fields(data, ["session", "build", "category", "severity", "summary", "body"]);
      if (typeof data.summary !== "string" || !data.summary.trim() || data.summary.length > 200 ||
          (data.body !== undefined && (typeof data.body !== "string" || data.body.length > 8000)) ||
          (data.category !== undefined && !oneOf(data.category, ["bug", "feature", "question", "praise", "other"])) ||
          (data.severity !== undefined && !oneOf(data.severity, ["blocking", "annoying", "minor"]))) throw invalid();
    }
    if (route === "pmf" || route === "referrals") checkGrowth(route, data);
    if (route === "unpair") fields(data, []);
    if (route === "consent") checkConsent(data);
    if (route === "events" || route === "diagnostics") checkRecords(data, route === "events");
    // LaunchOps also checks consent and registered signatures against the live installation.
    if (["feedback", "events", "diagnostics"].includes(route) && (!identifier(data.session) || !identifier(data.build))) throw invalid();
  }
  return forward(env, route, data, headers, game, new URL(req.url).search);
}

// Explicitly select public protocol fields. Never relay upstream headers, errors or redirect targets.
const output: Record<string, string[]> = {
  claim: ["accessKind", "installUrl", "code", "alreadyRevealed", "referralsRemaining"],
  "pair-ticket": ["ticket", "expiresAt", "appLink"],
  pair: ["installationId", "config", "journeyEnabled", "diagnosticsEnabled"],
  updates: ["latestBuild", "updateUrl", "fixNotice", "pmfEligible", "referralsRemaining"],
  events: ["inserted", "latestBuild", "updateUrl", "fixNotice", "pmfEligible", "referralsRemaining"],
  pmf: ["build"], referrals: ["pass", "joinLink", "remaining"],
  consent: ["journey_enabled", "diagnostics_enabled", "consent_version", "consent_at"],
  unpair: ["disconnected"], feedback: ["feedbackId"], diagnostics: ["stored"],
};

export async function forward(env: Env, route: string, data: Data, headers = new Headers(), game?: string, search = "") {
  if (!env.LAUNCHOPS_HTTP) return unavailable();
  const url = "https://launchops.internal/v1/client/" + route + search;
  if (route !== "updates") headers.set("content-type", "application/json");
  const response = await env.LAUNCHOPS_HTTP.fetch(new Request(url, {
    method: route === "updates" ? "GET" : "POST", headers, redirect: "manual",
    body: route === "updates" ? undefined : JSON.stringify(data),
  }));
  if (response.status === 429) {
    const retry = response.headers.get("retry-after") || "";
    return json({ error: "Too many attempts." }, 429, { "retry-after": /^\d{1,5}$/.test(retry) ? retry : "60" });
  }
  if (!response.ok) {
    if (response.status < 400 || response.status >= 500) return unavailable();
    return route === "claim" ? rejectedClaim() : json({ error: "Request rejected." }, response.status);
  }
  const result = await response.json();
  if (result?.ok !== true) return route === "claim" ? rejectedClaim() : unavailable();
  if (route === "pair" && game && result.config?.slug !== game) return unauthorized();
  if (route === "pair-ticket") {
    if (typeof result.ticket !== "string" || !/^[A-Z2-7]{10}$/.test(result.ticket)) return unavailable();
    if (game) await registerTicket(env, game, result.ticket);
  }
  const out: Data = { ok: true };
  for (const key of output[route]) out[key] = result[key];
  const res = json(out);
  if (route === "claim") {
    const cookie = /^__Host-lo_portal=([\w.-]{1,512})(?:;|$)/.exec(response.headers.get("set-cookie") || "");
    if (!cookie) return unavailable();
    res.headers.set("set-cookie", serializeCookie(portalCookie, cookie[1], { maxAge: 7 * 86400, sameSite: "Strict" }));
  }
  return res;
}
