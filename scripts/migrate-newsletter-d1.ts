/**
 * One-shot helper to migrate existing newsletter subscribers from the legacy
 * AES-256-GCM encrypted GitHub Gist into Cloudflare D1 (`newsletter_subscribers`).
 *
 * Usage:
 *   NEWSLETTER_GIST_ID=... GITHUB_TOKEN=... NEWSLETTER_STORE_KEY=... npm run newsletter:migrate
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const GIST_ID = process.env.NEWSLETTER_GIST_ID || "";
const TOKEN = process.env.GITHUB_TOKEN || "";
const STORE_KEY = process.env.NEWSLETTER_STORE_KEY || "";
const DB_NAME = process.env.NEWSLETTER_D1_NAME || "retroportingtoolkit-access";
const dryRun = process.argv.includes("--dry-run");

if (!GIST_ID || !TOKEN) {
  console.error("Set NEWSLETTER_GIST_ID and GITHUB_TOKEN (and NEWSLETTER_STORE_KEY if encrypted).");
  process.exit(1);
}

function decryptLegacy(raw: string): unknown {
  const parsed = JSON.parse(raw) as { v?: number; iv?: string; ct?: string };
  if (parsed && typeof parsed === "object" && parsed.v === 1 && parsed.iv && parsed.ct) {
    if (!STORE_KEY) throw new Error("NEWSLETTER_STORE_KEY is required to decrypt subscribers.json.");
    const key = Buffer.from(STORE_KEY, "base64url");
    const iv = Buffer.from(parsed.iv, "base64url");
    const buf = Buffer.from(parsed.ct, "base64url");
    const tag = buf.subarray(buf.length - 16);
    const data = buf.subarray(0, buf.length - 16);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8"));
  }
  return parsed;
}

const r = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
  headers: {
    authorization: `Bearer ${TOKEN}`,
    accept: "application/vnd.github+json",
    "user-agent": "retroportingtoolkit-migrate/2.0",
  },
});
if (!r.ok) throw new Error(`Gist fetch failed (${r.status})`);
const gist = (await r.json()) as { files?: Record<string, { content?: string }> };
const subsRaw = gist.files?.["subscribers.json"]?.content || "[]";
const stateRaw = gist.files?.["state.json"]?.content || "{}";
const subs = decryptLegacy(subsRaw) as {
  email: string;
  status?: string;
  subscribedAt?: string;
  confirmedAt?: string;
}[];
const state = JSON.parse(stateRaw) as { lastSent?: string };

console.log(`Found ${subs.length} subscriber(s) in Gist${state.lastSent ? ` (lastSent=${state.lastSent})` : ""}.`);
if (dryRun) process.exit(0);

const esc = (s: string) => `'${s.replace(/'/g, "''")}'`;
const stmts = [
  ...subs
    .filter((s) => typeof s.email === "string" && s.email.includes("@"))
    .map(
      (s) =>
        `INSERT INTO newsletter_subscribers (email, status, subscribed_at, confirmed_at) VALUES (${esc(s.email.toLowerCase())}, ${esc(s.status === "confirmed" ? "confirmed" : "pending")}, ${esc(s.subscribedAt || new Date().toISOString())}, ${s.confirmedAt ? esc(s.confirmedAt) : "NULL"}) ON CONFLICT(email) DO UPDATE SET status = excluded.status, confirmed_at = COALESCE(excluded.confirmed_at, newsletter_subscribers.confirmed_at);`,
    ),
  ...(state.lastSent
    ? [
        `INSERT INTO newsletter_state (key, value) VALUES ('last_sent', ${esc(state.lastSent)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
      ]
    : []),
];

for (const sql of stmts) {
  execFileSync("npx", ["wrangler", "d1", "execute", DB_NAME, "--remote", "--command", sql], {
    stdio: "inherit",
  });
}
console.log("Migration complete.");
