export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown>;
}

export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkersAiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

interface BetaInvite {
  valid: boolean;
  codeHash?: string;
  tester?: { id: string; status?: string } | null;
}

export interface AppOps {
  getConfig(): Promise<{ slug: string; currentBuild?: string; paused?: boolean; flags?: Record<string, unknown> } | null>;
  addWaitlist(input: { email: string; platform: string; stack: string; notes: string; source?: string; qualifier?: string }): Promise<unknown>;
  verifyCode(code: string, opts: { recordRedeem: boolean }): Promise<BetaInvite>;
  verifyCodeHash(hash: string): Promise<BetaInvite>;
  recordDownload(input: { build: string; artifact: string; codeHash?: string; testerId?: string }): Promise<unknown>;
  submitFeedback(
    input: Record<string, string | undefined>,
    attachment?: { name: string; type: string; bytes: Uint8Array },
  ): Promise<{ ok: boolean; id?: string; attachmentStored?: boolean }>;
}

interface BetaBuildBucket {
  list(options: { prefix: string; delimiter: string }): Promise<{ objects: { key: string; size: number }[] }>;
  head(key: string): Promise<{ size: number } | null>;
  get(key: string, options?: { range: { offset: number; length: number } }): Promise<{
    body: ReadableStream<Uint8Array>;
    size: number;
  } | null>;
}

export interface Env {
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  LAUNCHOPS_WIPEOUT?: AppOps;
  LAUNCHOPS_RIDGE_RACER?: AppOps;
  LAUNCHOPS_HTTP?: AssetsFetcher;
  BETA_BUILDS?: BetaBuildBucket;
  ASSETS?: AssetsFetcher;
  AI?: WorkersAiBinding;
  WIKI_ACCESS?: D1Database;
  AI_PROVIDER?: string;
  AI_MODEL?: string;
  AI_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  CMS_REPO_OWNER?: string;
  CMS_REPO_NAME?: string;
  CMS_REPO_BRANCH?: string;
  CMS_ALLOWED_ORG?: string;
  CMS_ALLOWED_LOGINS?: string;
  CMS_AGENT_KEYS?: string;
  CMS_SESSION_SECRET?: string;
  CMS_GITHUB_CLIENT_ID?: string;
  CMS_GITHUB_CLIENT_SECRET?: string;
  CMS_DISCORD_CLIENT_ID?: string;
  CMS_DISCORD_CLIENT_SECRET?: string;
  GITHUB_TOKEN?: string;
  DISCORD_BOT_TOKEN?: string;
  WIKI_BRIDGE_SECRET?: string;
  DISCORD_WEBSITE_CHANNEL_ID?: string;
  DISCORD_GENERAL_CHANNEL_ID?: string;
  DISCORD_GUILD_ID?: string;
  NEWSLETTER_SECRET?: string;
  NEWSLETTER_GIST_ID?: string;
  NEWSLETTER_STORE_KEY?: string;
  NEWSLETTER_SMTP_HOST?: string;
  NEWSLETTER_SMTP_PORT?: string;
  NEWSLETTER_SMTP_USER?: string;
  NEWSLETTER_SMTP_PASS?: string;
  NEWSLETTER_FROM?: string;
  NEWSLETTER_SITE_URL?: string;
  /** Set to "dev" when running inside local astro dev middleware. */
  CMS_ENV?: "dev" | "prod";
}

export class HttpError extends Error {
  readonly status: number;
  readonly extra?: Record<string, unknown>;
  constructor(status: number, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export function json(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || "unknown";
}

export function checkSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const target = new URL(req.url).origin;
  if (origin !== target) {
    throw new HttpError(403, "Cross-origin request rejected.");
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.get("cookie") || "";
  const out: Record<string, string> = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge?: number; httpOnly?: boolean; secure?: boolean; sameSite?: "Lax" | "Strict"; path?: string } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? "/"}`];
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly !== false) parts.push("HttpOnly");
  if (opts.secure !== false) parts.push("Secure");
  parts.push(`SameSite=${opts.sameSite ?? "Lax"}`);
  return parts.join("; ");
}

export function isHttpsRequest(req: Request): boolean {
  const url = new URL(req.url);
  return url.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
}

export async function readJsonBody<T = Record<string, unknown>>(req: Request, maxBytes = 6 * 1024 * 1024): Promise<T> {
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  if (!ct.includes("application/json")) {
    throw new HttpError(415, "Expected application/json body.");
  }
  const text = await req.text();
  if (text.length > maxBytes) {
    throw new HttpError(413, "Request body too large.");
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") throw new Error("not object");
    return parsed as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
}
