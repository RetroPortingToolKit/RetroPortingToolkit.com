/**
 * Manual bulk newsletter sender (reads confirmed subscribers from Cloudflare D1
 * via `wrangler d1 execute`, sends via Nodemailer SMTP, and records last_sent).
 *
 * Usage:
 *   npm run newsletter:send -- --dry-run
 *   npm run newsletter:send
 *   npm run newsletter:send -- --since=2026-10-01
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import yaml from "js-yaml";
import nodemailer from "nodemailer";
import { signNewsletterToken } from "../server/newsletter.ts";
import { SITE } from "../src/lib/site.ts";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const sinceArg = args.find((a) => a.startsWith("--since="))?.slice("--since=".length);
const DB_NAME = process.env.NEWSLETTER_D1_NAME || "retroportingtoolkit-access";
const SECRET = process.env.NEWSLETTER_SECRET || "";
const SITE_URL = (process.env.NEWSLETTER_SITE_URL || SITE.url).replace(/\/$/, "");

function fail(msg: string): never {
  console.error(`newsletter: ${msg}`);
  process.exit(1);
}

function d1Query<T>(sql: string): T[] {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", DB_NAME, "--remote", "--json", "--command", sql],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(out) as { results?: T[] }[];
  return parsed[0]?.results ?? [];
}

function readPublishedPosts(): { slug: string; title: string; date: string; desc: string }[] {
  const dir = path.join(process.cwd(), "data", "blog");
  const out: { slug: string; title: string; date: string; desc: string }[] = [];
  for (const folder of fs.readdirSync(dir)) {
    const file = path.join(dir, folder, "index.md");
    if (!fs.existsSync(file)) continue;
    const m = fs.readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) continue;
    const fm = (yaml.load(m[1]) as Record<string, unknown>) ?? {};
    if (fm.draft === true) continue;
    const title = typeof fm.title === "string" ? fm.title : "";
    const date = typeof fm.date === "string" ? fm.date : "";
    if (!title || !date) continue;
    out.push({
      slug: folder.replace(/^\d+_/, ""),
      title,
      date,
      desc: typeof fm.desc === "string" ? fm.desc : "",
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

async function main() {
  if (!SECRET) fail("NEWSLETTER_SECRET is required.");
  const stateRows = d1Query<{ value: string }>("SELECT value FROM newsletter_state WHERE key = 'last_sent'");
  const since = sinceArg || stateRows[0]?.value || "2026-01-01";
  const posts = readPublishedPosts().filter((p) => p.date > since);
  const subs = d1Query<{ email: string }>("SELECT email FROM newsletter_subscribers WHERE status = 'confirmed'");

  console.log(`newsletter: ${posts.length} post(s) since ${since}, ${subs.length} confirmed subscriber(s)`);
  for (const p of posts) console.log(`  - ${p.date} ${p.title} (${SITE_URL}/blog/${p.slug})`);

  if (!posts.length || !subs.length || dryRun) {
    console.log(dryRun ? "newsletter: dry run complete." : "newsletter: nothing to send.");
    return;
  }

  const host = process.env.NEWSLETTER_SMTP_HOST;
  const user = process.env.NEWSLETTER_SMTP_USER;
  const pass = process.env.NEWSLETTER_SMTP_PASS;
  const from = process.env.NEWSLETTER_FROM;
  if (!host || !user || !pass || !from) fail("NEWSLETTER_SMTP_* and NEWSLETTER_FROM env vars are required.");

  const port = Number(process.env.NEWSLETTER_SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  const subject =
    posts.length === 1 ? `${SITE.title}: ${posts[0].title}` : `${SITE.title}: ${posts.length} new posts`;

  let sent = 0;
  for (const { email } of subs) {
    const token = await signNewsletterToken(SECRET, email, "unsubscribe");
    const unsub = `${SITE_URL}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
    const text = [
      `New on ${SITE.title}:`,
      "",
      ...posts.map((p) => `• ${p.title}\n  ${p.desc}\n  ${SITE_URL}/blog/${p.slug}`),
      "",
      `Unsubscribe: ${unsub}`,
    ].join("\n");
    await transport.sendMail({
      from,
      to: email,
      subject,
      text,
      headers: {
        "List-Unsubscribe": `<${unsub}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    sent++;
  }

  const latest = posts[posts.length - 1].date;
  d1Query(
    `INSERT INTO newsletter_state (key, value) VALUES ('last_sent', '${latest.replace(/'/g, "")}') ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  );
  console.log(`newsletter: sent ${sent} email(s); recorded last_sent=${latest}.`);
}

await main();
