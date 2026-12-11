import { HttpError, json, readJsonBody, type D1Database, type Env } from "./env";
import { b64UrlToUtf8, hmacSignB64Url, timingSafeEqual, utf8ToB64Url } from "./crypto";
import { SITE } from "../src/lib/site";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONFIRM_TTL_MS = 14 * 86_400_000;
const UNSUB_TTL_MS = 10 * 365 * 86_400_000;
const RESEND_COOLDOWN_MS = 15 * 60_000;
const MAX_PENDING = 500;

export interface NewsletterTokenPayload {
  email: string;
  purpose: "confirm" | "unsubscribe";
  exp: number;
}

export async function signNewsletterToken(
  secret: string,
  email: string,
  purpose: "confirm" | "unsubscribe",
  now = Date.now(),
): Promise<string> {
  const payload: NewsletterTokenPayload = {
    email: email.trim().toLowerCase(),
    purpose,
    exp: now + (purpose === "confirm" ? CONFIRM_TTL_MS : UNSUB_TTL_MS),
  };
  const encoded = utf8ToB64Url(JSON.stringify(payload));
  const sig = await hmacSignB64Url(secret, encoded);
  return `${encoded}.${sig}`;
}

export async function verifyNewsletterToken(
  secret: string,
  token: string,
  expectedPurpose: "confirm" | "unsubscribe",
  now = Date.now(),
): Promise<NewsletterTokenPayload | null> {
  if (!secret || !token) return null;
  const dot = token.indexOf(".");
  if (dot < 1) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = await hmacSignB64Url(secret, encoded);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const raw = JSON.parse(b64UrlToUtf8(encoded)) as Partial<NewsletterTokenPayload> & {
      action?: "confirm" | "unsubscribe";
      issued?: number;
    };
    const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
    if (!email) return null;
    // Support current { purpose, exp } tokens
    if (raw.purpose === expectedPurpose && typeof raw.exp === "number") {
      return raw.exp >= now ? { email, purpose: expectedPurpose, exp: raw.exp } : null;
    }
    // Backwards-compatible support for legacy { action, issued } email links
    if (raw.action === expectedPurpose && typeof raw.issued === "number") {
      const ttl = expectedPurpose === "confirm" ? CONFIRM_TTL_MS : UNSUB_TTL_MS;
      const exp = raw.issued + ttl;
      return exp >= now ? { email, purpose: expectedPurpose, exp } : null;
    }
    return null;
  } catch {
    return null;
  }
}

let schemaReady = false;
async function ensureNewsletterSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        email TEXT PRIMARY KEY COLLATE NOCASE,
        status TEXT NOT NULL DEFAULT 'pending',
        subscribed_at TEXT NOT NULL,
        confirmed_at TEXT,
        last_confirm_sent_at TEXT
      )`,
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS newsletter_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
    ),
  ]);
  schemaReady = true;
}

export function resetNewsletterSchemaFlag(): void {
  schemaReady = false;
}

function unb64urlBytes(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function decryptLegacyGistList(
  stored: string,
  storeKey: string | undefined,
): Promise<Array<{ email?: string; added?: string; confirmed?: string; status?: string; subscribed_at?: string }>> {
  const raw = stored.trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw) as unknown;
  if (Array.isArray(parsed)) return parsed;
  if (!parsed || typeof parsed !== "object") throw new Error("Invalid legacy subscriber store.");
  const envlp = parsed as { v?: number; iv?: string; ct?: string };
  if (envlp.v !== 1 || typeof envlp.iv !== "string" || typeof envlp.ct !== "string") {
    throw new Error("Unsupported legacy subscriber envelope.");
  }
  const secret = (storeKey || "").trim();
  if (!secret) throw new Error("NEWSLETTER_STORE_KEY required to decrypt legacy Gist.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["decrypt"]);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: unb64urlBytes(envlp.iv) },
    key,
    unb64urlBytes(envlp.ct),
  );
  const list = JSON.parse(new TextDecoder().decode(plainBuf)) as unknown;
  if (!Array.isArray(list)) throw new Error("Decrypted legacy list is not an array.");
  return list;
}

/**
 * One-time idempotent migration of legacy GitHub Gist subscribers into D1.
 * Runs automatically on the first newsletter request or Cron tick when
 * NEWSLETTER_GIST_ID + GITHUB_TOKEN are still present in Worker secrets.
 */
export async function migrateLegacyGistIfNeeded(
  env: Env,
  fetcher: typeof fetch = fetch,
): Promise<number> {
  const db = env.WIKI_ACCESS;
  if (!db || !env.NEWSLETTER_GIST_ID || !env.GITHUB_TOKEN) return 0;
  await ensureNewsletterSchema(db);
  const done = await db
    .prepare("SELECT value FROM newsletter_state WHERE key = 'gist_migrated_at'")
    .first<{ value: string }>();
  if (done) return 0;

  const r = await fetcher(`https://api.github.com/gists/${env.NEWSLETTER_GIST_ID}`, {
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "user-agent": "retroportingtoolkit.com",
    },
  });
  if (!r.ok) throw new Error(`Legacy Gist read failed (${r.status})`);
  const gist = (await r.json()) as {
    files?: Record<string, { content?: string; truncated?: boolean }>;
  };
  const subFile = gist.files?.["subscribers.json"];
  if (subFile?.truncated) throw new Error("Legacy Gist subscribers.json was truncated.");

  const list = subFile?.content
    ? await decryptLegacyGistList(subFile.content, env.NEWSLETTER_STORE_KEY)
    : [];

  let imported = 0;
  const nowIso = new Date().toISOString();
  for (const row of list) {
    const email = typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email)) continue;
    const confirmedAt = typeof row.confirmed === "string" && row.confirmed ? row.confirmed : null;
    const status = confirmedAt || row.status === "confirmed" ? "confirmed" : "pending";
    const subscribedAt = row.added || row.subscribed_at || confirmedAt || nowIso;
    await db
      .prepare(
        `INSERT INTO newsletter_subscribers (email, status, subscribed_at, confirmed_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(email) DO NOTHING`,
      )
      .bind(email, status, subscribedAt, confirmedAt)
      .run();
    imported++;
  }

  const sentFile = gist.files?.["sent.json"];
  if (sentFile?.content && !sentFile.truncated) {
    try {
      const sent = JSON.parse(sentFile.content);
      if (Array.isArray(sent)) {
        await db
          .prepare(
            "INSERT INTO newsletter_state (key, value) VALUES ('sent_ids', ?) ON CONFLICT(key) DO NOTHING",
          )
          .bind(JSON.stringify(sent))
          .run();
      }
    } catch {}
  }

  await db
    .prepare(
      "INSERT INTO newsletter_state (key, value) VALUES ('gist_migrated_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .bind(JSON.stringify({ at: nowIso, imported }))
    .run();
  return imported;
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function htmlPage(title: string, body: string, status = 200): Response {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escHtml(title)} · ${escHtml(SITE.title)}</title>
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:520px;margin:72px auto;padding:0 20px;color:#1d1d1f;line-height:1.5}
    button{background:#0066cc;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-size:16px;cursor:pointer}
    a{color:#0066cc}
    @media(prefers-color-scheme:dark){body{background:#000;color:#fff}}
  </style>
</head>
<body>${body}</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

async function sendConfirmEmail(env: Env, to: string, confirmUrl: string): Promise<void> {
  if (!env.NEWSLETTER_SMTP_HOST || !env.NEWSLETTER_SMTP_USER || !env.NEWSLETTER_SMTP_PASS || !env.NEWSLETTER_FROM) {
    return; // Mail transport not configured (e.g. local dev / test without SMTP)
  }
  const { WorkerMailer } = await import("worker-mailer");
  const port = Number(env.NEWSLETTER_SMTP_PORT) || 587;
  const mailer = await WorkerMailer.connect({
    host: env.NEWSLETTER_SMTP_HOST,
    port,
    secure: port === 465,
    startTls: port !== 465,
    credentials: {
      username: env.NEWSLETTER_SMTP_USER,
      password: env.NEWSLETTER_SMTP_PASS,
    },
    authType: ["plain", "login"],
  });
  await mailer.send({
    from: env.NEWSLETTER_FROM,
    to,
    subject: `Confirm your subscription to ${SITE.title}`,
    text: `Confirm your email subscription to ${SITE.title}:\n\n${confirmUrl}\n\nIf you did not request this, ignore this email.`,
    html: `<p>Confirm your email subscription to <strong>${escHtml(SITE.title)}</strong>:</p><p><a href="${escHtml(confirmUrl)}">Confirm subscription</a></p><p>If you did not request this, you can safely ignore this message.</p>`,
  });
}

export async function handleNewsletter(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const sub = url.pathname.replace(/^\/api\/newsletter\/?/, "").replace(/\/$/, "");
  const method = req.method.toUpperCase();
  const db = env.WIKI_ACCESS;
  const secret = env.NEWSLETTER_SECRET || "";
  const siteUrl = (env.NEWSLETTER_SITE_URL || SITE.url).replace(/\/$/, "");

  if (!db) throw new HttpError(503, "Newsletter database is not configured.");
  if (!secret) throw new HttpError(503, "Newsletter signing secret is not configured.");
  await ensureNewsletterSchema(db);
  await migrateLegacyGistIfNeeded(env).catch(() => {});

  // --- POST /api/newsletter/subscribe ---
  if (method === "POST" && sub === "subscribe") {
    const body = await readJsonBody<{ email?: string; company?: string }>(req);
    if (body.company?.trim()) return json({ ok: true, pending: true });

    const email = (body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 254) {
      throw new HttpError(400, "Please enter a valid email address.");
    }

    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const existing = await db
      .prepare("SELECT email, status, last_confirm_sent_at FROM newsletter_subscribers WHERE email = ?")
      .bind(email)
      .first<{ email: string; status: string; last_confirm_sent_at: string | null }>();

    if (existing?.status === "confirmed") {
      // Do not leak subscription state to callers
      return json({ ok: true, pending: true });
    }

    if (existing?.last_confirm_sent_at && now - Date.parse(existing.last_confirm_sent_at) < RESEND_COOLDOWN_MS) {
      return json({ ok: true, pending: true });
    }

    if (!existing) {
      const pending = await db
        .prepare("SELECT COUNT(*) as n FROM newsletter_subscribers WHERE status = 'pending'")
        .first<{ n: number }>();
      if ((pending?.n ?? 0) >= MAX_PENDING) {
        throw new HttpError(429, "Too many pending subscriptions right now. Please try again later.");
      }
      await db
        .prepare(
          "INSERT INTO newsletter_subscribers (email, status, subscribed_at, last_confirm_sent_at) VALUES (?, 'pending', ?, ?)",
        )
        .bind(email, nowIso, nowIso)
        .run();
    } else {
      await db
        .prepare("UPDATE newsletter_subscribers SET last_confirm_sent_at = ? WHERE email = ?")
        .bind(nowIso, email)
        .run();
    }

    const token = await signNewsletterToken(secret, email, "confirm", now);
    const confirmUrl = `${siteUrl}/api/newsletter/confirm?token=${encodeURIComponent(token)}`;
    await sendConfirmEmail(env, email, confirmUrl);
    return json({ ok: true, pending: true });
  }

  // --- GET/POST /api/newsletter/confirm ---
  if (sub === "confirm") {
    const token = url.searchParams.get("token") || "";
    const parsed = await verifyNewsletterToken(secret, token, "confirm");
    if (!parsed) {
      return htmlPage("Invalid link", "<h1>Invalid or expired link</h1><p>This confirmation link has expired. Please subscribe again on the site.</p><p><a href=\"/\">Back to site</a></p>", 400);
    }
    if (method === "GET") {
      return htmlPage(
        "Confirm subscription",
        `<h1>Confirm your subscription</h1>
        <p>Click below to confirm <strong>${escHtml(parsed.email)}</strong> for ${escHtml(SITE.title)} email updates.</p>
        <form method="POST" action="/api/newsletter/confirm?token=${escHtml(encodeURIComponent(token))}">
          <button type="submit">Confirm subscription</button>
        </form>`,
      );
    }
    if (method === "POST") {
      const nowIso = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO newsletter_subscribers (email, status, subscribed_at, confirmed_at)
           VALUES (?, 'confirmed', ?, ?)
           ON CONFLICT(email) DO UPDATE SET status = 'confirmed', confirmed_at = excluded.confirmed_at`,
        )
        .bind(parsed.email, nowIso, nowIso)
        .run();
      return htmlPage(
        "Subscribed",
        `<h1>You're subscribed</h1><p><strong>${escHtml(parsed.email)}</strong> is now confirmed.</p><p><a href="/blog">Read the blog</a></p>`,
      );
    }
  }

  // --- GET/POST /api/newsletter/unsubscribe ---
  if (sub === "unsubscribe") {
    const token = url.searchParams.get("token") || "";
    const parsed = await verifyNewsletterToken(secret, token, "unsubscribe");
    if (!parsed) {
      return htmlPage("Invalid link", "<h1>Invalid unsubscribe link</h1><p><a href=\"/\">Back to site</a></p>", 400);
    }
    if (method === "GET") {
      return htmlPage(
        "Unsubscribe",
        `<h1>Unsubscribe</h1>
        <p>Remove <strong>${escHtml(parsed.email)}</strong> from ${escHtml(SITE.title)} email updates?</p>
        <form method="POST" action="/api/newsletter/unsubscribe?token=${escHtml(encodeURIComponent(token))}">
          <button type="submit">Unsubscribe</button>
        </form>`,
      );
    }
    if (method === "POST") {
      await db.prepare("DELETE FROM newsletter_subscribers WHERE email = ?").bind(parsed.email).run();
      return htmlPage(
        "Unsubscribed",
        `<h1>Unsubscribed</h1><p><strong>${escHtml(parsed.email)}</strong> has been removed.</p><p><a href="/">Back to site</a></p>`,
      );
    }
  }

  throw new HttpError(404, "Unknown newsletter route.");
}
