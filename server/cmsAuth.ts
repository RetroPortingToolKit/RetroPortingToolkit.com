import { HttpError, isHttpsRequest, parseCookies, serializeCookie, type D1Database, type Env } from "./env";
import {
  b64UrlToUtf8,
  hmacSignB64Url,
  hmacSignHex,
  randomB64Url,
  randomHex,
  sha256B64Url,
  sha256Hex,
  timingSafeEqual,
  utf8ToB64Url,
} from "./crypto";
import type { RepoStore } from "./repoStore";
import { splitFrontmatterRaw } from "../scripts/cms-validate.mjs";

export const DEFAULT_GUILD = "1514467450429640824";
export const PUBLISH_ROLES = ["1522645500724121620", "1528990973131231365"];
export const PUBLISH_USERS = ["121056800341491712"];
export const DESTRUCTIVE_USERS = [
  "398336732287991808",
  "174355715551526912",
  "71388029540900864",
  "326147493517590528",
];
export const CONTRIBUTOR_ROLE = "1550041387217719327";

export interface WikiUser {
  github_id: string;
  login: string;
  discord_id: string | null;
  docs: number;
  suspended: number;
  canonical_id?: string | null;
  display_name?: string | null;
}

export interface SessionPayload {
  sub: string;
  githubId?: string;
  discordId?: string;
  via: "github" | "discord";
  exp: number;
}

export interface Actor {
  login: string;
  name: string;
  email: string;
  via: "github" | "discord" | "agent" | "dev";
  githubId?: string;
  discordId?: string;
  fullEditor: boolean;
  wikiAdmin: boolean;
  docsAccess: boolean;
  /** Non-null when editor is restricted to their own game pages (+ docs if docsAccess). */
  scopedGames: Set<string> | null;
}

const SESSION_COOKIE = "cms_session";
const GH_OAUTH_COOKIE = "cms_oauth";
const DC_OAUTH_COOKIE = "cms_discord_oauth";

const scopeCache = new Map<string, { byOwner: Map<string, Set<string>>; exp: number }>();

export function clearAuthCaches(): void {
  scopeCache.clear();
}

export async function signCookieValue(secret: string, obj: unknown): Promise<string> {
  const payload = utf8ToB64Url(JSON.stringify(obj));
  const sig = await hmacSignB64Url(secret, payload);
  return `${payload}.${sig}`;
}

export async function verifyCookieValue<T>(secret: string, token: string | undefined): Promise<T | null> {
  if (!secret || !token) return null;
  const dot = token.indexOf(".");
  if (dot < 1) return null;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = await hmacSignB64Url(secret, payload);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(b64UrlToUtf8(payload)) as T & { exp?: number };
    if (typeof parsed.exp === "number" && parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function canonicalUser(db: D1Database, user: WikiUser | null): Promise<WikiUser | null> {
  if (!user?.canonical_id) return user;
  const target = await db
    .prepare("SELECT * FROM wiki_users WHERE github_id = ?")
    .bind(user.canonical_id)
    .first<WikiUser>();
  return target && !target.canonical_id ? target : null;
}

export async function findWikiUserByLogin(db: D1Database, login: string): Promise<WikiUser | null> {
  const row = await db
    .prepare("SELECT * FROM wiki_users WHERE login = ?")
    .bind(login)
    .first<WikiUser>();
  return canonicalUser(db, row);
}

export async function findWikiUserByDiscord(db: D1Database, discordId: string): Promise<WikiUser | null> {
  const row = await db
    .prepare("SELECT * FROM wiki_users WHERE discord_id = ? OR github_id = ?")
    .bind(discordId, `discord:${discordId}`)
    .first<WikiUser>();
  return canonicalUser(db, row);
}

export async function isProtectedDoc(db: D1Database | undefined, path: string): Promise<boolean> {
  if (!db) return false;
  return Boolean(await db.prepare("SELECT path FROM wiki_protections WHERE path = ?").bind(path).first());
}

export async function recordAudit(
  db: D1Database,
  actor: string,
  action: string,
  target: string,
  reason: string,
): Promise<void> {
  await db
    .prepare("INSERT INTO wiki_audit (actor, action, target, reason) VALUES (?, ?, ?, ?)")
    .bind(actor, action, target, reason)
    .run();
}

export async function enforceHourlyLimit(db: D1Database | undefined, identity: string, max = 60): Promise<void> {
  if (!db) return;
  const window = Math.floor(Date.now() / 3_600_000);
  const row = await db
    .prepare(
      `INSERT INTO wiki_limits(identity, window, count) VALUES (?, ?, 1)
       ON CONFLICT(identity) DO UPDATE SET
         count = CASE WHEN window = excluded.window THEN count + 1 ELSE 1 END,
         window = excluded.window
       RETURNING count`,
    )
    .bind(identity, window)
    .first<{ count: number }>();
  if (!row || row.count > max) {
    throw new HttpError(429, "Contribution rate limit reached. Try again next hour.");
  }
}

export async function fetchDiscordMemberRoles(
  env: Env,
  discordId: string,
  requireMember = false,
): Promise<{ inGuild: boolean; roles: string[] }> {
  const token = env.DISCORD_BOT_TOKEN;
  if (!token) throw new HttpError(503, "Discord bot token is not configured.");
  const guild = env.DISCORD_GUILD_ID || DEFAULT_GUILD;
  const r = await fetch(`https://discord.com/api/v10/guilds/${guild}/members/${encodeURIComponent(discordId)}`, {
    headers: { authorization: `Bot ${token}` },
  });
  if (r.status === 404) {
    if (requireMember) throw new HttpError(403, "You must belong to the Discord server.");
    return { inGuild: false, roles: [] };
  }
  if (!r.ok) throw new HttpError(502, "Discord membership could not be verified.");
  const data = (await r.json()) as { roles?: string[] };
  return { inGuild: true, roles: data.roles ?? [] };
}

export async function verifyBridgeSignature(env: Env, req: Request, rawBody: string): Promise<boolean> {
  const secret = env.WIKI_BRIDGE_SECRET || env.DISCORD_BOT_TOKEN || "";
  const ts = req.headers.get("x-rpt-time") || "";
  const sig = req.headers.get("x-rpt-signature") || "";
  if (!secret || !/^\d+$/.test(ts) || Math.abs(Date.now() - Number(ts)) > 60_000 || !/^[a-f0-9]{64}$/.test(sig)) {
    return false;
  }
  const expected = await hmacSignHex(secret, `${ts}\n${rawBody}`);
  return timingSafeEqual(expected, sig);
}

/** Map GitHub login (lowercase) -> Set of owned `data/games/<folder>/index.md` IDs (60s TTL). */
export async function gameOwnershipMap(store: RepoStore): Promise<Map<string, Set<string>>> {
  const key = store.mode === "github" ? `${store.github!.cfg.owner}/${store.github!.cfg.repo}` : "fs";
  const hit = scopeCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.byOwner;

  const byOwner = new Map<string, Set<string>>();
  const add = (owner: string, id: string) => {
    const k = owner.toLowerCase();
    const set = byOwner.get(k) ?? new Set<string>();
    set.add(id);
    byOwner.set(k, set);
  };

  const { entries } = await store.listTree();
  const gamePaths = entries
    .filter((e) => e.type === "blob" && /^data\/games\/[^/]+\/index\.md$/.test(e.path))
    .map((e) => e.path);
  const files = await store.readFilesBatch([...gamePaths, "data/submissions.json"]);

  for (const p of gamePaths) {
    const raw = files.get(p) ?? "";
    try {
      const fm = splitFrontmatterRaw(raw).frontmatter as Record<string, unknown>;
      const repo = typeof fm.repo === "string" ? fm.repo : "";
      const m = repo.match(/^https:\/\/github\.com\/([^/\s]+)\/[^/\s]+/i);
      if (m) add(m[1], p);
      const creator = fm.creator as { github?: string } | undefined;
      if (creator?.github) add(creator.github, p);
    } catch {}
  }

  const subRaw = files.get("data/submissions.json");
  if (subRaw) {
    try {
      const subs = JSON.parse(subRaw) as { owner?: string; path?: string; status?: string }[];
      for (const s of subs) {
        if (s.owner && s.path && s.status !== "removed") add(s.owner, s.path);
      }
    } catch {}
  }

  scopeCache.set(key, { byOwner, exp: Date.now() + 60_000 });
  return byOwner;
}

function allowlistLogins(env: Env): Set<string> {
  return new Set(
    (env.CMS_ALLOWED_LOGINS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Resolve the authenticated Actor for a request (supports dev mode, Bearer agent token, or OAuth session). */
export async function resolveActor(env: Env, store: RepoStore, req: Request): Promise<Actor | null> {
  if (env.CMS_ENV === "dev") {
    return {
      login: "local-dev",
      name: "Local Dev",
      email: "dev@localhost",
      via: "dev",
      fullEditor: true,
      wikiAdmin: true,
      docsAccess: true,
      scopedGames: null,
    };
  }

  // 1. Agent Bearer token (`CMS_AGENT_KEYS`: comma-separated `<login>:<label>:<sha256>`)
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!token || !env.CMS_AGENT_KEYS) return null;
    const digest = await sha256Hex(token);
    for (const entry of env.CMS_AGENT_KEYS.split(",").map((s) => s.trim()).filter(Boolean)) {
      const [login, , hash] = entry.split(":");
      if (login && hash && timingSafeEqual(digest, hash.toLowerCase())) {
        const dbUser = env.WIKI_ACCESS ? await findWikiUserByLogin(env.WIKI_ACCESS, login) : null;
        if (dbUser?.suspended) throw new HttpError(403, "Account contributions are currently disabled.");
        const isAllowed = await isFullEditor(env, store, login);
        if (!isAllowed) return null;
        return {
          login,
          name: login,
          email: `${login}@users.noreply.github.com`,
          via: "agent",
          fullEditor: true,
          wikiAdmin: false,
          docsAccess: true,
          scopedGames: null,
        };
      }
    }
    return null;
  }

  // 2. Session cookie
  const secret = env.CMS_SESSION_SECRET || "";
  const session = await verifyCookieValue<SessionPayload>(secret, parseCookies(req)[SESSION_COOKIE]);
  if (!session) return null;

  let login = session.sub;
  let githubId = session.githubId;
  let discordId = session.discordId;
  let dbUser: WikiUser | null = null;

  if (env.WIKI_ACCESS) {
    dbUser =
      session.via === "discord" && discordId
        ? await findWikiUserByDiscord(env.WIKI_ACCESS, discordId)
        : await findWikiUserByLogin(env.WIKI_ACCESS, login);
    if (dbUser?.suspended) throw new HttpError(403, "Account contributions are currently disabled.");
    if (dbUser) {
      login = dbUser.login;
      githubId = dbUser.github_id;
      discordId = dbUser.discord_id ?? discordId;
    }
  }

  const isRealGithub = Boolean(githubId && !githubId.startsWith("discord:"));
  const org = env.CMS_ALLOWED_ORG || env.CMS_REPO_OWNER || "";
  let orgRole: "admin" | "member" | null = null;
  if (isRealGithub && store.github && org) {
    orgRole = await store.github.orgRole(org, login).catch(() => null);
  }

  const fullEditor =
    isRealGithub && (orgRole !== null || allowlistLogins(env).has(login.toLowerCase()));
  const wikiAdmin = orgRole === "admin";

  let docsAccess = fullEditor || Boolean(dbUser?.docs);
  if (!docsAccess && discordId && env.DISCORD_BOT_TOKEN) {
    const member = await fetchDiscordMemberRoles(env, discordId, false).catch(() => ({
      inGuild: false,
      roles: [],
    }));
    docsAccess = member.inGuild;
  }

  let scopedGames: Set<string> | null = null;
  if (!fullEditor) {
    const owned = isRealGithub ? (await gameOwnershipMap(store)).get(login.toLowerCase()) : undefined;
    scopedGames = owned ?? new Set<string>();
    if (scopedGames.size === 0 && !docsAccess) return null;
  }

  return {
    login,
    name: dbUser?.display_name || login,
    email: isRealGithub
      ? `${githubId}+${login}@users.noreply.github.com`
      : `${login}@users.noreply.retroportingtoolkit.com`,
    via: session.via,
    githubId,
    discordId,
    fullEditor,
    wikiAdmin,
    docsAccess,
    scopedGames,
  };
}

async function isFullEditor(env: Env, store: RepoStore, login: string): Promise<boolean> {
  if (allowlistLogins(env).has(login.toLowerCase())) return true;
  const org = env.CMS_ALLOWED_ORG || env.CMS_REPO_OWNER || "";
  if (store.github && org) {
    return (await store.github.orgRole(org, login).catch(() => null)) !== null;
  }
  return false;
}

export function canAccessId(actor: Actor, id: string): boolean {
  if (actor.fullEditor) return true;
  if (id.startsWith("data/docs/")) return actor.docsAccess;
  if (actor.scopedGames?.has(id)) return true;
  return false;
}

/** Sanitize an optional same-origin return path for OAuth redirects. */
export function safeReturnPath(raw: string | null | undefined): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s || !s.startsWith("/") || s.startsWith("//") || /[\r\n\\]/.test(s)) {
    return "/admin";
  }
  return s;
}

/** OAuth start/callback handlers for GitHub & Discord (with PKCE S256). */
export async function startGitHubOAuth(env: Env, req: Request): Promise<Response> {
  if (!env.CMS_GITHUB_CLIENT_ID || !env.CMS_SESSION_SECRET) {
    throw new HttpError(503, "GitHub OAuth is not configured.");
  }
  const url = new URL(req.url);
  const state = randomB64Url(24);
  const link = url.searchParams.get("link") === "1";
  const next = safeReturnPath(url.searchParams.get("next"));
  const cookie = await signCookieValue(env.CMS_SESSION_SECRET, {
    state,
    link,
    next,
    exp: Date.now() + 600_000,
  });
  const redirectUri = `${url.origin}/api/cms/auth/github/callback`;
  const ghUrl = new URL("https://github.com/login/oauth/authorize");
  ghUrl.searchParams.set("client_id", env.CMS_GITHUB_CLIENT_ID);
  ghUrl.searchParams.set("redirect_uri", redirectUri);
  ghUrl.searchParams.set("scope", "read:user");
  ghUrl.searchParams.set("state", state);

  return new Response(null, {
    status: 302,
    headers: {
      location: ghUrl.toString(),
      "set-cookie": serializeCookie(GH_OAUTH_COOKIE, cookie, {
        maxAge: 600,
        secure: isHttpsRequest(req),
      }),
    },
  });
}

export async function finishGitHubOAuth(env: Env, req: Request): Promise<Response> {
  if (!env.CMS_GITHUB_CLIENT_ID || !env.CMS_GITHUB_CLIENT_SECRET || !env.CMS_SESSION_SECRET) {
    throw new HttpError(503, "GitHub OAuth is not configured.");
  }
  const url = new URL(req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const cookies = parseCookies(req);
  const saved = await verifyCookieValue<{ state: string; link?: boolean; next?: string }>(
    env.CMS_SESSION_SECRET,
    cookies[GH_OAUTH_COOKIE],
  );
  if (!code || !saved || !timingSafeEqual(saved.state, state)) {
    throw new HttpError(400, "Invalid or expired OAuth state.");
  }

  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      client_id: env.CMS_GITHUB_CLIENT_ID,
      client_secret: env.CMS_GITHUB_CLIENT_SECRET,
      code,
    }),
  });
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new HttpError(401, "GitHub OAuth exchange failed.");

  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      authorization: `Bearer ${tokenData.access_token}`,
      accept: "application/vnd.github+json",
      "user-agent": "retroportingtoolkit-worker/2.0",
    },
  });
  if (!userRes.ok) throw new HttpError(401, "Could not load GitHub profile.");
  const profile = (await userRes.json()) as { id: number; login: string; name?: string };
  const ghId = String(profile.id);

  if (env.WIKI_ACCESS) {
    await env.WIKI_ACCESS.prepare(
      `INSERT INTO wiki_users (github_id, login, display_name) VALUES (?, ?, ?)
       ON CONFLICT(github_id) DO UPDATE SET login = excluded.login, display_name = COALESCE(excluded.display_name, wiki_users.display_name)`,
    )
      .bind(ghId, profile.login, profile.name || profile.login)
      .run();

    // If linking an existing Discord session into this GitHub identity, merge safely
    if (saved.link) {
      const existingSession = await verifyCookieValue<SessionPayload>(
        env.CMS_SESSION_SECRET,
        cookies[SESSION_COOKIE],
      );
      if (existingSession?.via === "discord" && existingSession.discordId) {
        const dcRow = await findWikiUserByDiscord(env.WIKI_ACCESS, existingSession.discordId);
        const ghRow = await findWikiUserByLogin(env.WIKI_ACCESS, profile.login);
        if (dcRow?.suspended || ghRow?.suspended) {
          throw new HttpError(403, "Cannot link a suspended account.");
        }
        await env.WIKI_ACCESS.batch([
          env.WIKI_ACCESS.prepare("UPDATE wiki_users SET discord_id = ? WHERE github_id = ?").bind(
            existingSession.discordId,
            ghId,
          ),
          env.WIKI_ACCESS.prepare(
            "UPDATE wiki_users SET canonical_id = ?, discord_id = NULL WHERE github_id = ?",
          ).bind(ghId, `discord:${existingSession.discordId}`),
        ]);
      }
    }
  }

  const sessionToken = await signCookieValue(env.CMS_SESSION_SECRET, {
    sub: profile.login,
    githubId: ghId,
    via: "github",
    exp: Date.now() + 7 * 86_400_000,
  } satisfies SessionPayload);

  const secure = isHttpsRequest(req);
  const headers = new Headers({ location: safeReturnPath(saved.next) });
  headers.append("set-cookie", serializeCookie(SESSION_COOKIE, sessionToken, { maxAge: 7 * 86400, secure }));
  headers.append("set-cookie", serializeCookie(GH_OAUTH_COOKIE, "", { maxAge: 0, secure }));
  return new Response(null, { status: 302, headers });
}

export async function startDiscordOAuth(env: Env, req: Request): Promise<Response> {
  if (!env.CMS_DISCORD_CLIENT_ID || !env.CMS_SESSION_SECRET) {
    throw new HttpError(503, "Discord OAuth is not configured.");
  }
  const url = new URL(req.url);
  const state = randomB64Url(24);
  const verifier = randomB64Url(32);
  const challenge = await sha256B64Url(verifier);
  const link = url.searchParams.get("link") === "1";
  const next = safeReturnPath(url.searchParams.get("next"));

  const cookie = await signCookieValue(env.CMS_SESSION_SECRET, {
    state,
    verifier,
    link,
    next,
    exp: Date.now() + 600_000,
  });

  const dcUrl = new URL("https://discord.com/oauth2/authorize");
  dcUrl.searchParams.set("client_id", env.CMS_DISCORD_CLIENT_ID);
  dcUrl.searchParams.set("redirect_uri", `${url.origin}/api/cms/auth/discord/callback`);
  dcUrl.searchParams.set("response_type", "code");
  dcUrl.searchParams.set("scope", "identify");
  dcUrl.searchParams.set("state", state);
  dcUrl.searchParams.set("code_challenge", challenge);
  dcUrl.searchParams.set("code_challenge_method", "S256");

  return new Response(null, {
    status: 302,
    headers: {
      location: dcUrl.toString(),
      "set-cookie": serializeCookie(DC_OAUTH_COOKIE, cookie, {
        maxAge: 600,
        secure: isHttpsRequest(req),
      }),
    },
  });
}

export async function finishDiscordOAuth(env: Env, req: Request): Promise<Response> {
  if (!env.CMS_DISCORD_CLIENT_ID || !env.CMS_DISCORD_CLIENT_SECRET || !env.CMS_SESSION_SECRET) {
    throw new HttpError(503, "Discord OAuth is not configured.");
  }
  const url = new URL(req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const cookies = parseCookies(req);
  const saved = await verifyCookieValue<{ state: string; verifier: string; link?: boolean; next?: string }>(
    env.CMS_SESSION_SECRET,
    cookies[DC_OAUTH_COOKIE],
  );
  if (!code || !saved || !timingSafeEqual(saved.state, state)) {
    throw new HttpError(400, "Invalid or expired Discord OAuth state.");
  }

  const form = new URLSearchParams({
    client_id: env.CMS_DISCORD_CLIENT_ID,
    client_secret: env.CMS_DISCORD_CLIENT_SECRET,
    grant_type: "authorization_code",
    code,
    redirect_uri: `${url.origin}/api/cms/auth/discord/callback`,
    code_verifier: saved.verifier,
  });
  const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) throw new HttpError(401, "Discord OAuth exchange failed.");

  const userRes = await fetch("https://discord.com/api/v10/users/@me", {
    headers: { authorization: `Bearer ${tokenData.access_token}` },
  });
  // Immediately revoke the user token — we only needed identity once.
  void fetch("https://discord.com/api/v10/oauth2/token/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.CMS_DISCORD_CLIENT_ID,
      client_secret: env.CMS_DISCORD_CLIENT_SECRET,
      token: tokenData.access_token,
    }).toString(),
  }).catch(() => {});

  if (!userRes.ok) throw new HttpError(401, "Could not load Discord profile.");
  const profile = (await userRes.json()) as { id: string; username: string; global_name?: string };
  await fetchDiscordMemberRoles(env, profile.id, true);

  let sessionSub = `discord:${profile.username}`;
  let sessionVia: "github" | "discord" = "discord";
  let sessionGhId = `discord:${profile.id}`;

  if (env.WIKI_ACCESS) {
    const existingSession = saved.link
      ? await verifyCookieValue<SessionPayload>(env.CMS_SESSION_SECRET, cookies[SESSION_COOKIE])
      : null;

    if (saved.link && existingSession?.via === "github" && existingSession.githubId) {
      const ghRow = await findWikiUserByLogin(env.WIKI_ACCESS, existingSession.sub);
      const dcRow = await findWikiUserByDiscord(env.WIKI_ACCESS, profile.id);
      if (ghRow?.suspended || dcRow?.suspended) {
        throw new HttpError(403, "Cannot link a suspended account.");
      }
      await env.WIKI_ACCESS.batch([
        env.WIKI_ACCESS.prepare("UPDATE wiki_users SET discord_id = ? WHERE github_id = ?").bind(
          profile.id,
          existingSession.githubId,
        ),
        env.WIKI_ACCESS.prepare(
          "UPDATE wiki_users SET canonical_id = ?, discord_id = NULL WHERE github_id = ?",
        ).bind(existingSession.githubId, `discord:${profile.id}`),
      ]);
      sessionSub = existingSession.sub;
      sessionVia = "github";
      sessionGhId = existingSession.githubId;
    } else {
      const existing = await findWikiUserByDiscord(env.WIKI_ACCESS, profile.id);
      if (existing) {
        if (existing.suspended) throw new HttpError(403, "Account contributions are currently disabled.");
        sessionSub = existing.login;
        sessionGhId = existing.github_id;
        sessionVia = existing.github_id.startsWith("discord:") ? "discord" : "github";
      } else {
        await env.WIKI_ACCESS.prepare(
          `INSERT INTO wiki_users (github_id, login, discord_id, display_name) VALUES (?, ?, ?, ?)
           ON CONFLICT(github_id) DO UPDATE SET display_name = excluded.display_name`,
        )
          .bind(`discord:${profile.id}`, `discord:${profile.id}`, profile.id, profile.global_name || profile.username)
          .run();
        sessionSub = `discord:${profile.id}`;
      }
    }
  }

  const sessionToken = await signCookieValue(env.CMS_SESSION_SECRET, {
    sub: sessionSub,
    githubId: sessionGhId,
    discordId: profile.id,
    via: sessionVia,
    exp: Date.now() + 7 * 86_400_000,
  } satisfies SessionPayload);

  const secure = isHttpsRequest(req);
  const headers = new Headers({ location: safeReturnPath(saved.next) });
  headers.append("set-cookie", serializeCookie(SESSION_COOKIE, sessionToken, { maxAge: 7 * 86400, secure }));
  headers.append("set-cookie", serializeCookie(DC_OAUTH_COOKIE, "", { maxAge: 0, secure }));
  return new Response(null, { status: 302, headers });
}

export function logoutResponse(req: Request): Response {
  const secure = isHttpsRequest(req);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "set-cookie": serializeCookie(SESSION_COOKIE, "", { maxAge: 0, secure }),
    },
  });
}

export async function mintLinkCode(db: D1Database, githubId: string): Promise<string> {
  const code = randomHex(18);
  const hash = await sha256Hex(code);
  await db
    .prepare("INSERT INTO wiki_links (hash, github_id, expires) VALUES (?, ?, ?)")
    .bind(hash, githubId, Date.now() + 600_000)
    .run();
  return code;
}
