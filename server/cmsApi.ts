import { checkSameOrigin, HttpError, json, readJsonBody, type Env } from "./env";
import {
  canAccessId,
  DESTRUCTIVE_USERS,
  enforceHourlyLimit,
  fetchDiscordMemberRoles,
  findWikiUserByDiscord,
  findWikiUserByLogin,
  finishDiscordOAuth,
  finishGitHubOAuth,
  gameOwnershipMap,
  isProtectedDoc,
  logoutResponse,
  mintLinkCode,
  PUBLISH_ROLES,
  PUBLISH_USERS,
  recordAudit,
  resolveActor,
  startDiscordOAuth,
  startGitHubOAuth,
  verifyBridgeSignature,
  type Actor,
} from "./cmsAuth";
import {
  createEditable,
  deleteEditable,
  itemParts,
  listEditable,
  patchGameFrontmatter,
  readEditable,
  renameEditable,
  saveEditable,
  type CmsKind,
  type StagedUpload,
} from "./cmsCore";
import { sha256Hex } from "./crypto";
import { submitDiscordBug } from "./betaPortal";
import { runAiPageEdit, type AiEditRequest } from "./cmsAi";
import type { RepoStore } from "./repoStore";
import { splitFrontmatterRaw } from "../scripts/cms-validate.mjs";

function requireActor(actor: Actor | null): Actor {
  if (!actor) throw new HttpError(401, "Sign in required.");
  return actor;
}

function requireAdmin(actor: Actor | null): Actor {
  const a = requireActor(actor);
  if (!a.wikiAdmin) throw new HttpError(403, "Organization admin access required.");
  return a;
}

async function assertNotSuspended(env: Env, actor: Actor): Promise<void> {
  if (!env.WIKI_ACCESS || actor.via === "dev") return;
  const user =
    actor.via === "discord" && actor.discordId
      ? await findWikiUserByDiscord(env.WIKI_ACCESS, actor.discordId)
      : await findWikiUserByLogin(env.WIKI_ACCESS, actor.login);
  if (user?.suspended) {
    throw new HttpError(403, "Account contributions have been disabled.");
  }
}

export async function handleCms(req: Request, env: Env, store: RepoStore): Promise<Response> {
  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/cms\/?/, "").replace(/\/$/, "");
  const method = req.method.toUpperCase();

  // --- OAuth redirects ---
  if (method === "GET" && sub === "auth/github/start") return startGitHubOAuth(env, req);
  if (method === "GET" && sub === "auth/github/callback") return finishGitHubOAuth(env, req);
  if (method === "GET" && sub === "auth/discord/start") return startDiscordOAuth(env, req);
  if (method === "GET" && sub === "auth/discord/callback") return finishDiscordOAuth(env, req);

  if (method === "POST" && sub === "logout") {
    checkSameOrigin(req);
    return logoutResponse(req);
  }

  // --- Public wiki revision history ---
  if (method === "GET" && sub === "wiki/history") {
    const id = url.searchParams.get("id") || "";
    const normalized = id.startsWith("/docs/") ? await docPathFromUrl(store, id) : id;
    if (!normalized || !normalized.startsWith("data/docs/")) {
      throw new HttpError(400, "History is available for docs pages.");
    }
    const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);
    const commits = await store.listHistory(normalized, page);
    return json({ id: normalized, commits });
  }

  if (method === "GET" && sub === "wiki/revision") {
    const id = url.searchParams.get("id") || "";
    const ref = url.searchParams.get("ref") || "";
    const normalized = id.startsWith("/docs/") ? await docPathFromUrl(store, id) : id;
    if (!normalized || !normalized.startsWith("data/docs/")) {
      throw new HttpError(400, "Revisions are available for docs pages.");
    }
    const detail = await store.readRevision(normalized, ref);
    return json(detail);
  }

  // --- Signed Discord Bot Bridge ---
  if (method === "POST" && sub === "wiki/bridge") {
    const raw = await req.text();
    if (!(await verifyBridgeSignature(env, req, raw))) {
      throw new HttpError(401, "Invalid bridge signature.");
    }
    const body = JSON.parse(raw) as {
      discordId?: string;
      discordName?: string;
      action?: string;
      payload?: Record<string, unknown>;
    };
    return handleWikiBridge(env, store, body);
  }

  // --- Auth introspection ---
  if (method === "GET" && sub === "auth") {
    let actor: Actor | null = null;
    try {
      actor = await resolveActor(env, store, req);
    } catch (e) {
      if (e instanceof HttpError && e.status === 403) {
        return json({
          authed: false,
          suspended: true,
          error: e.message,
          env: env.CMS_ENV || "prod",
          providers: {
            github: Boolean(env.CMS_GITHUB_CLIENT_ID),
            discord: Boolean(env.CMS_DISCORD_CLIENT_ID),
          },
        });
      }
      throw e;
    }
    return json({
      authed: Boolean(actor),
      env: env.CMS_ENV || "prod",
      providers: {
        github: Boolean(env.CMS_GITHUB_CLIENT_ID),
        discord: Boolean(env.CMS_DISCORD_CLIENT_ID),
      },
      user: actor
        ? {
            login: actor.login,
            name: actor.name,
            via: actor.via,
            fullEditor: actor.fullEditor,
            wikiAdmin: actor.wikiAdmin,
            docsAccess: actor.docsAccess,
            scoped: !actor.fullEditor,
            discordLinked: Boolean(actor.discordId),
            githubLinked: Boolean(actor.githubId && !actor.githubId.startsWith("discord:")),
          }
        : null,
    });
  }

  // --- Authenticated CMS routes ---
  const actor = requireActor(await resolveActor(env, store, req));
  if (method === "POST" && actor.via !== "agent") {
    checkSameOrigin(req);
  }

  if (method === "GET" && sub === "list") {
    const result = await listEditable(store, (item) => canAccessId(actor, item.id));
    return json(result);
  }

  if (method === "GET" && sub === "read") {
    const id = url.searchParams.get("id") || "";
    if (!canAccessId(actor, id)) throw new HttpError(403, "You do not have access to this page.");
    const doc = await readEditable(store, id);
    const protectedFlag = id.startsWith("data/docs/") ? await isProtectedDoc(env.WIKI_ACCESS, id) : false;
    return json({ ...doc, protected: protectedFlag });
  }

  if (method === "POST" && sub === "save") {
    const body = await readJsonBody<{
      id: string;
      expectedBase?: string;
      raw?: string;
      aboutRaw?: string;
      homeRaw?: string;
      uploads?: StagedUpload[];
      deletes?: string[];
      summary?: string;
    }>(req, 12 * 1024 * 1024);

    if (!canAccessId(actor, body.id)) throw new HttpError(403, "You cannot edit this page.");
    if (body.id.startsWith("data/docs/") && !actor.wikiAdmin && (await isProtectedDoc(env.WIKI_ACCESS, body.id))) {
      throw new HttpError(403, "This documentation page is protected and can only be edited by an org admin.");
    }
    await enforceHourlyLimit(env.WIKI_ACCESS, actor.login);
    const result = await saveEditable(store, {
      ...body,
      author: { name: actor.name, email: actor.email },
      isScoped: !actor.fullEditor,
      beforeRefUpdate: () => assertNotSuspended(env, actor),
    });
    return json(result);
  }

  if (method === "POST" && sub === "ai-edit") {
    const body = await readJsonBody<AiEditRequest>(req, 2 * 1024 * 1024);
    if (!body.id || !canAccessId(actor, body.id)) {
      throw new HttpError(403, "You cannot edit this page.");
    }
    if (body.id.startsWith("data/docs/") && !actor.wikiAdmin && (await isProtectedDoc(env.WIKI_ACCESS, body.id))) {
      throw new HttpError(403, "This documentation page is protected and can only be edited by an org admin.");
    }
    await assertNotSuspended(env, actor);
    await enforceHourlyLimit(env.WIKI_ACCESS, actor.login);
    return json(await runAiPageEdit(env, body, url.origin));
  }

  if (method === "POST" && (sub === "new" || sub === "post")) {
    const body = await readJsonBody<{
      kind: CmsKind;
      title: string;
      slug?: string;
      section?: string;
      description?: string;
      summary?: string;
      body?: string;
      draft?: boolean;
      media?: StagedUpload[];
    }>(req, 12 * 1024 * 1024);

    if (!actor.fullEditor && !(body.kind === "docs" && actor.docsAccess)) {
      throw new HttpError(403, "You can only create documentation pages in existing sections.");
    }
    await enforceHourlyLimit(env.WIKI_ACCESS, actor.login);
    const res = await createEditable(store, {
      ...body,
      draft: body.kind === "docs" ? body.draft ?? false : body.draft ?? true,
      author: { name: actor.name, email: actor.email },
      beforeRefUpdate: () => assertNotSuspended(env, actor),
    });
    return json(res, 201);
  }

  if (method === "POST" && sub === "delete") {
    if (!actor.fullEditor) throw new HttpError(403, "Full editor access required to delete pages.");
    const body = await readJsonBody<{ id: string }>(req);
    if (body.id.startsWith("data/docs/") && !actor.wikiAdmin && (await isProtectedDoc(env.WIKI_ACCESS, body.id))) {
      throw new HttpError(403, "Protected documentation pages require an org admin to delete.");
    }
    await enforceHourlyLimit(env.WIKI_ACCESS, actor.login);
    return json(
      await deleteEditable(store, {
        id: body.id,
        author: { name: actor.name, email: actor.email },
        beforeRefUpdate: () => assertNotSuspended(env, actor),
      }),
    );
  }

  if (method === "POST" && sub === "rename") {
    if (!actor.fullEditor) throw new HttpError(403, "Full editor access required to rename pages.");
    const body = await readJsonBody<{ id: string; newSlug: string }>(req);
    await enforceHourlyLimit(env.WIKI_ACCESS, actor.login);
    return json(
      await renameEditable(store, {
        id: body.id,
        newSlug: body.newSlug,
        author: { name: actor.name, email: actor.email },
      }),
    );
  }

  // --- Wiki Account & Admin Moderation (D1) ---
  if (method === "GET" && sub === "wiki/account") {
    if (actor.via === "agent") throw new HttpError(403, "Not available to agent tokens.");
    const db = env.WIKI_ACCESS;
    const pendingLinks =
      db && actor.githubId
        ? (
            await db
              .prepare(
                "SELECT hash, discord_id, discord_name, expires FROM wiki_links WHERE github_id = ? AND discord_id IS NOT NULL AND expires > ?",
              )
              .bind(actor.githubId, Date.now())
              .all()
          ).results
        : [];
    return json({ actor, pendingLinks });
  }

  if (method === "POST" && sub === "wiki/link") {
    if (!env.WIKI_ACCESS || !actor.githubId || actor.githubId.startsWith("discord:")) {
      throw new HttpError(400, "Sign in with GitHub first to generate a Discord link code.");
    }
    const code = await mintLinkCode(env.WIKI_ACCESS, actor.githubId);
    return json({ ok: true, code, expiresInSeconds: 600 });
  }

  if (method === "POST" && sub === "wiki/confirm-link") {
    if (!env.WIKI_ACCESS || !actor.githubId || actor.githubId.startsWith("discord:")) {
      throw new HttpError(400, "GitHub session required.");
    }
    const body = await readJsonBody<{ hash: string }>(req);
    const link = await env.WIKI_ACCESS.prepare(
      "SELECT * FROM wiki_links WHERE hash = ? AND github_id = ? AND discord_id IS NOT NULL AND expires > ?",
    )
      .bind(body.hash, actor.githubId, Date.now())
      .first<{ hash: string; discord_id: string; discord_name: string }>();
    if (!link) throw new HttpError(404, "Pending link not found or expired.");

    const existingDc = await findWikiUserByDiscord(env.WIKI_ACCESS, link.discord_id);
    if (existingDc?.suspended) throw new HttpError(403, "Cannot link a suspended Discord identity.");

    await env.WIKI_ACCESS.batch([
      env.WIKI_ACCESS.prepare("UPDATE wiki_users SET discord_id = ? WHERE github_id = ?").bind(
        link.discord_id,
        actor.githubId,
      ),
      env.WIKI_ACCESS.prepare(
        "UPDATE wiki_users SET canonical_id = ?, discord_id = NULL WHERE github_id = ?",
      ).bind(actor.githubId, `discord:${link.discord_id}`),
      env.WIKI_ACCESS.prepare("DELETE FROM wiki_links WHERE hash = ?").bind(link.hash),
    ]);
    await recordAudit(env.WIKI_ACCESS, actor.login, "link-confirm", link.discord_id, "User confirmed bot link");
    return json({ ok: true });
  }

  if (method === "GET" && sub === "wiki/admin") {
    requireAdmin(actor);
    if (!env.WIKI_ACCESS) return json({ users: [], protections: [], audit: [] });
    const [users, protections, audit] = await Promise.all([
      env.WIKI_ACCESS.prepare("SELECT * FROM wiki_users WHERE canonical_id IS NULL ORDER BY login ASC").all(),
      env.WIKI_ACCESS.prepare("SELECT path FROM wiki_protections ORDER BY path ASC").all(),
      env.WIKI_ACCESS.prepare("SELECT * FROM wiki_audit ORDER BY id DESC LIMIT 100").all(),
    ]);
    return json({
      users: users.results,
      protections: protections.results.map((r) => (r as { path: string }).path),
      audit: audit.results,
    });
  }

  if (method === "POST" && sub === "wiki/user") {
    const admin = requireAdmin(actor);
    if (!env.WIKI_ACCESS) throw new HttpError(503, "WIKI_ACCESS D1 not bound.");
    const body = await readJsonBody<{
      githubId: string;
      action: "grant-docs" | "revoke-docs" | "disable" | "enable" | "unlink";
      reason: string;
    }>(req);
    if (!body.reason?.trim()) throw new HttpError(400, "A moderation reason is required.");
    if (body.action === "disable" && body.githubId === admin.githubId) {
      throw new HttpError(400, "You cannot disable your own account.");
    }
    const target = await env.WIKI_ACCESS.prepare("SELECT * FROM wiki_users WHERE github_id = ?")
      .bind(body.githubId)
      .first<{ github_id: string; suspended: number }>();
    if (!target) throw new HttpError(404, "User not found.");

    if (body.action === "grant-docs") {
      await env.WIKI_ACCESS.prepare("UPDATE wiki_users SET docs = 1 WHERE github_id = ?").bind(body.githubId).run();
    } else if (body.action === "revoke-docs") {
      await env.WIKI_ACCESS.prepare("UPDATE wiki_users SET docs = 0 WHERE github_id = ?").bind(body.githubId).run();
    } else if (body.action === "disable") {
      await env.WIKI_ACCESS.prepare("UPDATE wiki_users SET suspended = 1 WHERE github_id = ?").bind(body.githubId).run();
    } else if (body.action === "enable") {
      await env.WIKI_ACCESS.prepare("UPDATE wiki_users SET suspended = 0 WHERE github_id = ?").bind(body.githubId).run();
    } else if (body.action === "unlink") {
      if (target.suspended) throw new HttpError(400, "Cannot unlink a suspended identity.");
      await env.WIKI_ACCESS.prepare("UPDATE wiki_users SET discord_id = NULL WHERE github_id = ?").bind(body.githubId).run();
    } else {
      throw new HttpError(400, "Unknown user action.");
    }
    await recordAudit(env.WIKI_ACCESS, admin.login, body.action, body.githubId, body.reason.trim());
    return json({ ok: true });
  }

  if (method === "POST" && sub === "wiki/protect") {
    const admin = requireAdmin(actor);
    if (!env.WIKI_ACCESS) throw new HttpError(503, "WIKI_ACCESS D1 not bound.");
    const body = await readJsonBody<{ path: string; protect: boolean; reason: string }>(req);
    if (!body.path?.startsWith("data/docs/") || !body.reason?.trim()) {
      throw new HttpError(400, "Valid docs path and reason required.");
    }
    if (body.protect) {
      await env.WIKI_ACCESS.prepare("INSERT OR IGNORE INTO wiki_protections (path) VALUES (?)").bind(body.path).run();
    } else {
      await env.WIKI_ACCESS.prepare("DELETE FROM wiki_protections WHERE path = ?").bind(body.path).run();
    }
    await recordAudit(
      env.WIKI_ACCESS,
      admin.login,
      body.protect ? "protect" : "unprotect",
      body.path,
      body.reason.trim(),
    );
    return json({ ok: true });
  }

  if (method === "POST" && sub === "wiki/restore") {
    const admin = requireAdmin(actor);
    const body = await readJsonBody<{ id: string; ref: string; expectedRef?: string; reason: string }>(req);
    if (!body.reason?.trim()) throw new HttpError(400, "Reason required to restore a revision.");
    const docPath = body.id.startsWith("/docs/") ? await docPathFromUrl(store, body.id) : body.id;
    if (!docPath || !docPath.startsWith("data/docs/")) throw new HttpError(400, "Invalid docs page.");
    const rev = await store.readRevision(docPath, body.ref);
    if (!rev.content) throw new HttpError(404, "Revision has no page content.");
    const res = await store.commitChanges({
      expectedHead: body.expectedRef,
      files: [{ path: docPath, content: rev.content }],
      message: `Restore ${docPath} to ${rev.ref.slice(0, 7)} (${body.reason.trim()})`,
      author: { name: admin.name, email: admin.email },
      beforeRefUpdate: () => assertNotSuspended(env, admin),
    });
    if (env.WIKI_ACCESS) {
      await recordAudit(env.WIKI_ACCESS, admin.login, "restore", `${docPath}@${rev.ref.slice(0, 7)}`, body.reason.trim());
    }
    return json({ ok: true, sha: res.sha });
  }

  throw new HttpError(404, "Unknown CMS route.");
}

async function docPathFromUrl(store: RepoStore, urlPath: string): Promise<string | null> {
  const slug = urlPath.replace(/^\/docs\//, "").replace(/\/$/, "");
  const { entries } = await store.listTree();
  for (const e of entries) {
    if (e.type !== "blob" || !e.path.startsWith("data/docs/") || !e.path.endsWith("/index.md")) continue;
    const parts = itemParts(e.path);
    if (parts?.slug === slug) return e.path;
  }
  return null;
}

async function gamePathFromSlug(store: RepoStore, rawSlug: string): Promise<string | null> {
  const slug = rawSlug.replace(/^\/games\//, "").replace(/\/$/, "");
  const { entries } = await store.listTree();
  for (const e of entries) {
    if (e.type !== "blob" || !e.path.startsWith("data/games/") || !e.path.endsWith("/index.md")) continue;
    const parts = itemParts(e.path);
    if (parts?.slug === slug) return e.path;
  }
  return null;
}

/** Server-to-server bridge for the slim Discord bot (check, link, read, save, new, game-update). */
async function handleWikiBridge(
  env: Env,
  store: RepoStore,
  body: { discordId?: string; discordName?: string; action?: string; payload?: Record<string, unknown> },
): Promise<Response> {
  const discordId = String(body.discordId || "").trim();
  const action = String(body.action || "").trim();
  const payload = body.payload ?? {};
  if (!discordId) throw new HttpError(400, "discordId is required.");

  const dbUser = env.WIKI_ACCESS ? await findWikiUserByDiscord(env.WIKI_ACCESS, discordId) : null;
  if (dbUser?.suspended) {
    throw new HttpError(403, "Contributions for this account are currently disabled.");
  }

  if (action === "beta-bug") return submitDiscordBug(env, discordId, payload);

  const member = env.DISCORD_BOT_TOKEN
    ? await fetchDiscordMemberRoles(env, discordId, false)
    : { inGuild: false, roles: [] };

  const canPublish =
    PUBLISH_USERS.includes(discordId) ||
    DESTRUCTIVE_USERS.includes(discordId) ||
    member.roles.some((r) => PUBLISH_ROLES.includes(r));
  const canDestructive = DESTRUCTIVE_USERS.includes(discordId);
  const canDocs = canPublish || member.inGuild || Boolean(dbUser?.docs);

  if (action === "check" || action === "status") {
    return json({
      ok: true,
      inGuild: member.inGuild,
      canPublish,
      canDestructive,
      canDocs,
      linkedGithub: dbUser && !dbUser.github_id.startsWith("discord:") ? dbUser.login : null,
    });
  }

  if (action === "link") {
    if (!env.WIKI_ACCESS) throw new HttpError(503, "WIKI_ACCESS D1 not bound.");
    const code = String(payload.code || "").trim();
    if (!code) throw new HttpError(400, "Link code is required.");
    const hash = await sha256Hex(code);
    const row = await env.WIKI_ACCESS.prepare(
      "SELECT * FROM wiki_links WHERE hash = ? AND expires > ?",
    )
      .bind(hash, Date.now())
      .first<{ hash: string; github_id: string }>();
    if (!row) throw new HttpError(404, "Link code is invalid or expired.");
    await env.WIKI_ACCESS.prepare(
      "UPDATE wiki_links SET discord_id = ?, discord_name = ? WHERE hash = ?",
    )
      .bind(discordId, body.discordName || discordId, hash)
      .run();
    return json({ ok: true, message: "Code claimed. Confirm the link in /admin to finish." });
  }

  if (action === "game-update") {
    const slug = String(payload.slug || "").trim();
    const gamePath = await gamePathFromSlug(store, slug);
    if (!gamePath) throw new HttpError(404, `Game page "${slug}" not found.`);

    const file = await store.readFile(gamePath);
    if (!file) throw new HttpError(404, "Game file missing.");

    // Authorize: trusted publisher, linked GitHub repo owner, or recorded Discord creator
    let allowed = canPublish;
    if (!allowed && dbUser && !dbUser.github_id.startsWith("discord:")) {
      const owned = (await gameOwnershipMap(store)).get(dbUser.login.toLowerCase());
      if (owned?.has(gamePath)) allowed = true;
    }
    if (!allowed && body.discordName) {
      const fm = splitFrontmatterRaw(file.content).frontmatter as { creator?: { discord?: string } };
      if (fm.creator?.discord?.toLowerCase() === body.discordName.toLowerCase()) allowed = true;
    }
    if (!allowed) {
      throw new HttpError(403, "Only the game's linked repository owner or a maintainer can update this page.");
    }

    await enforceHourlyLimit(env.WIKI_ACCESS, `discord:${discordId}`);
    const nextRaw = patchGameFrontmatter(file.content, {
      status: typeof payload.status === "string" ? payload.status : undefined,
      description: typeof payload.description === "string" ? payload.description : undefined,
      news: typeof payload.news === "string" ? payload.news : undefined,
    });
    const saved = await saveEditable(store, {
      id: gamePath,
      expectedBase: file.sha,
      raw: nextRaw,
      summary: `Update games/${slug.replace(/^\/games\//, "")} via Discord (${body.discordName || discordId})`,
      author: {
        name: dbUser?.login || body.discordName || `discord-${discordId}`,
        email: `${dbUser?.login || discordId}@users.noreply.retroportingtoolkit.com`,
      },
    });
    return json({ ok: true, path: gamePath, url: `/games/${itemParts(gamePath)?.slug}`, sha: saved.sha });
  }

  if (action === "wiki-read") {
    if (!canDocs) throw new HttpError(403, "Join the Discord server to edit docs.");
    const docPath = await docPathFromUrl(store, String(payload.page || ""));
    if (!docPath) throw new HttpError(404, "Documentation page not found.");
    const doc = await readEditable(store, docPath);
    return json({ ok: true, doc });
  }

  if (action === "wiki-save") {
    if (!canDocs) throw new HttpError(403, "Join the Discord server to edit docs.");
    const docPath = await docPathFromUrl(store, String(payload.page || ""));
    if (!docPath) throw new HttpError(404, "Documentation page not found.");
    if (await isProtectedDoc(env.WIKI_ACCESS, docPath)) {
      throw new HttpError(403, "This documentation page is protected.");
    }
    const existing = await store.readFile(docPath);
    if (!existing) throw new HttpError(404, "Page not found.");
    // Preserve frontmatter; model can only supply body prose!
    const { frontmatterText } = splitFrontmatterRaw(existing.content);
    const newBody = String(payload.body || "").trim();
    if (!newBody) throw new HttpError(400, "Updated body is empty.");
    const merged = `---\n${frontmatterText}\n---\n\n${newBody}\n`;

    await enforceHourlyLimit(env.WIKI_ACCESS, `discord:${discordId}`);
    const saved = await saveEditable(store, {
      id: docPath,
      expectedBase: existing.sha,
      raw: merged,
      summary: String(payload.summary || `Update ${docPath} via Discord (${body.discordName || discordId})`),
      author: {
        name: dbUser?.login || body.discordName || `discord-${discordId}`,
        email: `${dbUser?.login || discordId}@users.noreply.retroportingtoolkit.com`,
      },
    });
    return json({ ok: true, url: `/docs/${itemParts(docPath)?.slug}`, sha: saved.sha });
  }

  if (action === "wiki-new") {
    if (!canDocs) throw new HttpError(403, "Join the Discord server to create docs.");
    await enforceHourlyLimit(env.WIKI_ACCESS, `discord:${discordId}`);
    const res = await createEditable(store, {
      kind: "docs",
      section: String(payload.section || ""),
      title: String(payload.title || ""),
      summary: String(payload.summary || ""),
      body: String(payload.body || ""),
      draft: false,
      author: {
        name: dbUser?.login || body.discordName || `discord-${discordId}`,
        email: `${dbUser?.login || discordId}@users.noreply.retroportingtoolkit.com`,
      },
    });
    return json({ ok: true, url: `/docs/${String(payload.section || "")}/${res.slug}`, sha: res.sha }, 201);
  }

  throw new HttpError(400, `Unknown bridge action: ${action}`);
}
