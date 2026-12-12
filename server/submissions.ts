import { checkSameOrigin, clientIp, HttpError, json, readJsonBody, type Env } from "./env";
import { sha256Hex } from "./crypto";
import { buildFrontmatter, slugify, todayIso } from "./cmsCore";
import type { CommitFile } from "./github";
import type { RepoStore } from "./repoStore";
import { contentProblem, splitFrontmatterRaw } from "../scripts/cms-validate.mjs";

const ALLOWED_IMAGE_HOSTS = new Set([
  "raw.githubusercontent.com",
  "user-images.githubusercontent.com",
  "github.com",
  "gitlab.com",
  "cdn.discordapp.com",
  "media.discordapp.net",
]);
const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ["image/webp", ".webp"],
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/gif", ".gif"],
]);

const TOOLKIT_PLATFORMS: { re: RegExp; platform?: string; kicker: string; group: string }[] = [
  { re: /\bpsxrecomp\b|\bps1\b|\bplaystation\s*1?\b(?!\s*[23])/i, platform: "playstation", kicker: "PlayStation", group: "PlayStation" },
  { re: /\bsnesrecomp\b|\bsnes\b|\bsuper nintendo\b/i, platform: "super-nintendo", kicker: "Super Nintendo", group: "Super Nintendo" },
  { re: /\bnesrecomp\b|\bnes\b/i, platform: "nes", kicker: "NES", group: "NES" },
  { re: /\bgbarecomp\b|\bgba\b|\bgame boy advance\b/i, platform: "game-boy-advance", kicker: "Game Boy Advance", group: "Game Boy Advance" },
  { re: /\bndsrecomp\b|\bnintendo ds\b/i, platform: "nintendo-ds", kicker: "Nintendo DS", group: "Nintendo DS" },
  { re: /\bgenesisrecomp\b|\bsega genesis\b|\bmega drive\b/i, platform: "sega-genesis", kicker: "Sega Genesis", group: "Sega Genesis" },
  { re: /\bvirtualboy\b|\bvirtual boy\b/i, platform: "virtual-boy", kicker: "Virtual Boy", group: "Virtual Boy" },
  { re: /\bamiga\b/i, platform: "amiga", kicker: "Amiga", group: "Amiga" },
  { re: /\bcommodore\s*64\b|\bc64\b/i, platform: "commodore-64", kicker: "Commodore 64", group: "Commodore 64" },
  { re: /\bmaster system\b|\bgame gear\b/i, platform: "master-system-game-gear", kicker: "Master System & Game Gear", group: "Master System & Game Gear" },
  { re: /\bxbox\s*360\b/i, kicker: "Xbox 360", group: "Xbox 360" },
  { re: /\bxboxllr\b|\bxbox\b/i, platform: "xbox", kicker: "Xbox", group: "Xbox" },
  { re: /\bcd-?i\b/i, platform: "cd-i", kicker: "CD-i", group: "CD-i" },
  { re: /\bn64recomp\b|\bnintendo 64\b|\bn64\b/i, kicker: "Nintendo 64", group: "Nintendo 64" },
  { re: /\bgame boy\b|\bgbc\b/i, kicker: "Game Boy", group: "Game Boy" },
  { re: /\bplaystation\s*2\b|\bps2\b/i, kicker: "PlayStation 2", group: "PlayStation 2" },
  { re: /\bplaystation\s*3\b|\bps3\b/i, kicker: "PlayStation 3", group: "PlayStation 3" },
  { re: /\bgamecube\b/i, kicker: "GameCube", group: "GameCube" },
  { re: /\bdreamcast\b/i, kicker: "Dreamcast", group: "Dreamcast" },
  { re: /\bpsp\b/i, kicker: "PSP", group: "PSP" },
  { re: /\bnintendo switch\b|\bswitch\b/i, kicker: "Nintendo Switch", group: "Nintendo Switch" },
];

const ipLastSubmit = new Map<string, number>();

export interface ParsedRepoUrl {
  host: "github" | "gitlab";
  owner: string;
  repo: string;
  canonical: string;
}

export function parseRepoUrl(raw: string): ParsedRepoUrl | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (host !== "github.com" && host !== "gitlab.com") return null;
  const parts = u.pathname
    .replace(/\.git$/i, "")
    .split("/")
    .filter(Boolean);
  if (parts.length < 2) return null;
  const [owner, repo] = parts;
  if (!/^[a-z0-9._-]+$/i.test(owner) || !/^[a-z0-9._-]+$/i.test(repo)) return null;
  return {
    host: host === "github.com" ? "github" : "gitlab",
    owner,
    repo,
    canonical: `https://${host}/${owner}/${repo}`,
  };
}

export function isSafeMediaUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/i.test(host)) {
    return false;
  }
  return ALLOWED_IMAGE_HOSTS.has(host) || host.endsWith(".githubusercontent.com");
}

function summarizeReadme(readme: string): string[] {
  const cleaned = readme
    .replace(/```[\s\S]*?```/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 40 && !p.startsWith("#") && !/^[-*|]+$/.test(p));
  return cleaned.slice(0, 3);
}

function extractReadmeImages(readme: string, parsed: ParsedRepoUrl, defaultBranch: string): { url: string; alt: string }[] {
  const out: { url: string; alt: string }[] = [];
  for (const m of readme.matchAll(/!\[([^\]]*)\]\(([^)\s]+)/g)) {
    const alt = m[1].trim() || parsed.repo;
    let src = m[2].trim();
    if (/badges?|shields\.io|github\.com\/.*\/actions|\.svg(\?|$)/i.test(src)) continue;
    if (!/^https?:\/\//i.test(src)) {
      const rel = src.replace(/^\.\//, "").replace(/^\/+/, "");
      src =
        parsed.host === "github"
          ? `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${defaultBranch}/${rel}`
          : `https://gitlab.com/${parsed.owner}/${parsed.repo}/-/raw/${defaultBranch}/${rel}`;
    }
    if (isSafeMediaUrl(src) && !out.some((x) => x.url === src)) {
      out.push({ url: src, alt });
    }
    if (out.length >= 4) break;
  }
  return out;
}

async function fetchImageSafe(url: string, maxBytes = 4 * 1024 * 1024): Promise<{ bytes: Uint8Array; ext: string } | null> {
  if (!isSafeMediaUrl(url)) return null;
  let current = url;
  for (let hop = 0; hop < 3; hop++) {
    const r = await fetch(current, { redirect: "manual" });
    if (r.status >= 300 && r.status < 400) {
      const next = r.headers.get("location");
      if (!next) return null;
      const abs = new URL(next, current).toString();
      if (!isSafeMediaUrl(abs)) return null;
      current = abs;
      continue;
    }
    if (!r.ok) return null;
    const ct = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const ext = ALLOWED_IMAGE_TYPES.get(ct);
    if (!ext) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > maxBytes) return null;
    return { bytes: buf, ext };
  }
  return null;
}

async function fetchRepoMetadata(parsed: ParsedRepoUrl, env: Env) {
  if (parsed.host === "github") {
    const headers: Record<string, string> = {
      accept: "application/vnd.github+json",
      "user-agent": "retroportingtoolkit-worker/2.0",
    };
    if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
    const r = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
      { headers, redirect: "manual" },
    );
    if (r.status === 404) throw new HttpError(404, "Public GitHub repository not found.");
    if (!r.ok) throw new HttpError(502, `GitHub lookup failed (${r.status}).`);
    const meta = (await r.json()) as {
      name: string;
      description?: string;
      default_branch?: string;
      private?: boolean;
      created_at?: string;
      pushed_at?: string;
    };
    if (meta.private) throw new HttpError(400, "Repository must be public.");
    const branch = meta.default_branch || "main";
    const readmeRes = await fetch(
      `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${branch}/README.md`,
      { redirect: "manual" },
    );
    const readme = readmeRes.ok ? await readmeRes.text() : "";
    return {
      name: meta.name,
      description: meta.description || "",
      defaultBranch: branch,
      added: meta.created_at?.slice(0, 10) || todayIso(),
      updated: meta.pushed_at?.slice(0, 10) || todayIso(),
      readme,
    };
  }

  // GitLab (never send GITHUB_TOKEN!)
  const projectId = encodeURIComponent(`${parsed.owner}/${parsed.repo}`);
  const r = await fetch(`https://gitlab.com/api/v4/projects/${projectId}`, { redirect: "manual" });
  if (r.status === 404) throw new HttpError(404, "Public GitLab repository not found.");
  if (!r.ok) throw new HttpError(502, `GitLab lookup failed (${r.status}).`);
  const meta = (await r.json()) as {
    name: string;
    description?: string;
    default_branch?: string;
    visibility?: string;
    created_at?: string;
    last_activity_at?: string;
  };
  if (meta.visibility && meta.visibility !== "public") {
    throw new HttpError(400, "Repository must be public.");
  }
  const branch = meta.default_branch || "main";
  const readmeRes = await fetch(
    `https://gitlab.com/${parsed.owner}/${parsed.repo}/-/raw/${branch}/README.md`,
    { redirect: "manual" },
  );
  const readme = readmeRes.ok ? await readmeRes.text() : "";
  return {
    name: meta.name,
    description: meta.description || "",
    defaultBranch: branch,
    added: meta.created_at?.slice(0, 10) || todayIso(),
    updated: meta.last_activity_at?.slice(0, 10) || todayIso(),
    readme,
  };
}

interface SubmissionRecord {
  id: string;
  repo: string;
  title: string;
  description: string;
  owner: string;
  discord?: string;
  path: string;
  url: string;
  createdAt: string;
  status: "confirmed" | "removed";
  images: { path: string; alt: string }[];
  summary: string[];
}

export async function handleSubmissions(req: Request, env: Env, store: RepoStore): Promise<Response> {
  if (req.method.toUpperCase() !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
  }
  checkSameOrigin(req);

  const body = await readJsonBody<{
    repo?: string;
    title?: string;
    description?: string;
    discord?: string;
    images?: string[];
    company?: string;
  }>(req);

  // Silent honeypot
  if (body.company?.trim()) {
    return json({ ok: true, message: "Thank you for your submission." });
  }

  // Per-IP 30s throttle using Cloudflare's cf-connecting-ip
  const ip = clientIp(req);
  const now = Date.now();
  const prev = ipLastSubmit.get(ip) ?? 0;
  if (now - prev < 30_000) {
    throw new HttpError(429, "Please wait 30 seconds before submitting another project.");
  }

  const parsed = parseRepoUrl(body.repo || "");
  if (!parsed) {
    throw new HttpError(400, "Please provide a valid public https://github.com/owner/repo or https://gitlab.com/owner/repo URL.");
  }

  const meta = await fetchRepoMetadata(parsed, env);
  const id = (await sha256Hex(parsed.canonical.toLowerCase())).slice(0, 16);
  const shortId = id.slice(0, 8);

  // Deduplicate & enforce durable hourly register limits (20/hr global, 5/hr per owner)
  const { entries } = await store.listTree();
  const subFile = await store.readFile("data/submissions.json");
  const records: SubmissionRecord[] = subFile ? JSON.parse(subFile.content) : [];

  const existingRec = records.find((r) => r.repo.toLowerCase() === parsed.canonical.toLowerCase());
  if (existingRec) {
    if (existingRec.status === "removed") {
      throw new HttpError(409, "This repository was previously removed from the directory.");
    }
    throw new HttpError(409, `This repository is already listed at ${existingRec.url}.`, { url: existingRec.url });
  }

  const oneHourAgo = now - 3_600_000;
  const recentAll = records.filter((r) => Date.parse(r.createdAt) > oneHourAgo);
  if (recentAll.length >= 20) {
    throw new HttpError(429, "Too many submissions this hour. Please try again later.");
  }
  const recentOwner = recentAll.filter((r) => r.owner.toLowerCase() === parsed.owner.toLowerCase());
  if (recentOwner.length >= 5) {
    throw new HttpError(429, "Submission rate limit reached for this repository owner.");
  }

  // Check existing game pages for duplicate repo URL
  const gamePaths = entries
    .filter((e) => e.type === "blob" && /^data\/games\/[^/]+\/index\.md$/.test(e.path))
    .map((e) => e.path);
  const gameFiles = await store.readFilesBatch(gamePaths);
  for (const [p, raw] of gameFiles) {
    try {
      const fm = splitFrontmatterRaw(raw).frontmatter as { repo?: string };
      if (fm.repo?.replace(/\/$/, "").toLowerCase() === parsed.canonical.toLowerCase()) {
        const slug = p.split("/")[2]?.replace(/^\d+_/, "");
        throw new HttpError(409, `This repository is already listed at /games/${slug}.`, { url: `/games/${slug}` });
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
    }
  }

  // Import up to 4 safe images (≤8 MB total)
  const candidateImages: { url: string; alt: string }[] = [
    ...(Array.isArray(body.images)
      ? body.images.filter((u): u is string => typeof u === "string").map((url) => ({ url, alt: body.title || meta.name }))
      : []),
    ...extractReadmeImages(meta.readme, parsed, meta.defaultBranch),
  ];

  const imported: { name: string; alt: string; bytes: Uint8Array }[] = [];
  let totalBytes = 0;
  for (const cand of candidateImages) {
    if (imported.length >= 4) break;
    const img = await fetchImageSafe(cand.url);
    if (!img || totalBytes + img.bytes.byteLength > 8 * 1024 * 1024) continue;
    totalBytes += img.bytes.byteLength;
    imported.push({
      name: `submission-${imported.length + 1}${img.ext}`,
      alt: cand.alt,
      bytes: img.bytes,
    });
  }

  // Detect toolkit / platform
  const combinedText = `${meta.name} ${meta.description} ${body.description || ""} ${meta.readme.slice(0, 3000)}`;
  const detected = TOOLKIT_PLATFORMS.find((t) => t.re.test(combinedText));

  // Allocate next numeric folder prefix & clean readable slug (only append hash on collision)
  let maxOrder = 0;
  const existingSlugs = new Set<string>();
  for (const p of gamePaths) {
    const seg = p.split("/")[2] || "";
    const m = seg.match(/^(\d+)_(.+)$/);
    if (m) {
      maxOrder = Math.max(maxOrder, Number.parseInt(m[1], 10));
      existingSlugs.add(m[2].toLowerCase());
    }
  }
  const baseSlug = slugify(body.title || meta.name) || "project";
  const slug = existingSlugs.has(baseSlug.toLowerCase()) ? `${baseSlug}-${shortId}` : baseSlug;
  const folder = `data/games/${String(maxOrder + 1).padStart(2, "0")}_${slug}`;
  const pagePath = `${folder}/index.md`;
  const pageUrl = `/games/${slug}`;

  const title = (body.title?.trim() || meta.name).slice(0, 120);
  const description = (body.description?.trim() || meta.description || `Community static recompilation project: ${title}.`).slice(0, 400);
  const summary = summarizeReadme(meta.readme);

  const creator: Record<string, string> =
    parsed.host === "github" ? { github: parsed.owner } : { gitlab: parsed.owner };
  if (body.discord?.trim()) creator.discord = body.discord.trim().replace(/^@/, "");

  const inferredStatus = /\b(?:fully playable|100% playable|end to end|complete)\b/i.test(combinedText)
    ? "Playable"
    : /\bplayable\b/i.test(combinedText)
      ? "Playable alpha"
      : "Early alpha";

  const fm: Record<string, unknown> = {
    title,
    kicker: detected?.kicker || "Community",
    desc: description,
    status: inferredStatus,
    availability: "Source only",
    provenance: "community",
    ...(detected?.platform ? { platform: detected.platform } : {}),
    ...(detected ? { group: detected.group } : {}),
    repo: parsed.canonical,
    creator,
    ...(imported[0] ? { cover: `./${imported[0].name}` } : {}),
    added: meta.added,
    updated: meta.updated,
    submissionId: id,
  };

  const bodyLines = [
    ...(summary.length ? summary : [description]),
    ...imported.slice(1).map((img) => `![${img.alt}](./${img.name})`),
    `## Source`,
    `- [${parsed.owner}/${parsed.repo}](${parsed.canonical})`,
  ];
  const md = buildFrontmatter(fm, bodyLines.join("\n\n") + "\n");

  const problem = contentProblem(
    md,
    imported.map((i) => i.name),
    { requireTitle: true },
  );
  if (problem) throw new HttpError(400, problem);

  const record: SubmissionRecord = {
    id,
    repo: parsed.canonical,
    title,
    description,
    owner: parsed.owner,
    ...(creator.discord ? { discord: creator.discord } : {}),
    path: pagePath,
    url: pageUrl,
    createdAt: new Date(now).toISOString(),
    status: "confirmed",
    images: imported.map((i) => ({ path: `./${i.name}`, alt: i.alt })),
    summary,
  };

  const files: CommitFile[] = [
    { path: pagePath, content: md },
    ...imported.map((img) => ({
      path: `${folder}/${img.name}`,
      content: img.bytes,
      encoding: "base64" as const,
    })),
    { path: "data/submissions.json", content: `${JSON.stringify([...records, record], null, 2)}\n` },
  ];

  await store.commitChanges({
    files,
    message: `Add community submission ${id}`,
    author: { name: parsed.owner, email: `${parsed.owner}@users.noreply.retroportingtoolkit.com` },
  });

  ipLastSubmit.set(ip, now);

  return json(
    {
      ok: true,
      id,
      title,
      url: pageUrl,
      path: pagePath,
      message: `Published ${title} at ${pageUrl}. Owners can edit it at /admin by signing in with GitHub.`,
    },
    201,
  );
}
