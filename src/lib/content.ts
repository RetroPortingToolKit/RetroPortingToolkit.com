import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import yaml from "js-yaml";
import { SITE } from "./site";
import { TOPICS } from "./topics";
import { renderMarkdown, stripAppendix } from "./markdown";
import type {
  About,
  CatalogKind,
  Creator,
  CreatorEntry,
  DocsNavEntry,
  DocsPageType,
  DocsSection,
  HomeData,
  Item,
  Kind,
  LinkRef,
  TeamData,
  TeamMember,
  Topic,
} from "./types";

const FOLDER_RE = /^(\d+)_(.+)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MEDIA_EXT_RE = /\.(?:avif|gif|jpe?g|mov|mp4|png|svg|webm|webp)$/i;
const IMAGE_EXT_RE = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

export const COLLECTION_TITLE: Record<Kind, string> = {
  hardware: "Platforms",
  game: "Games",
  blog: "Blog",
  docs: "Docs",
};

export function pathFor(kind: Kind, slug: string): string {
  if (kind === "game") return `/games/${slug}`;
  if (kind === "hardware") return `/hardware/${slug}`;
  if (kind === "blog") return `/blog/${slug}`;
  return `/docs/${slug}`;
}

export function titleForHome(): string {
  return `${SITE.title} · ${SITE.tagline}`;
}

export function titleForCollection(kind: Kind): string {
  return `${COLLECTION_TITLE[kind]} · ${SITE.title}`;
}

export function titleForItem(item: Pick<Item, "title" | "kind">): string {
  return `${item.title} · ${SITE.title}`;
}

export function titleForTeam(): string {
  return `Team · ${SITE.title}`;
}

export function titleForCreators(): string {
  return `Creators · ${SITE.title}`;
}

export function formatArticleDate(iso?: string): string {
  if (!iso) return "";
  if (/^\d{4}$/.test(iso)) return iso;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function splitFrontmatter(raw: string): { fm: Record<string, unknown>; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: raw };
  return { fm: ((yaml.load(m[1]) as Record<string, unknown>) ?? {}), body: m[2] ?? "" };
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function strList(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())
    : [];
}

function parseLinks(v: unknown): LinkRef[] {
  if (!Array.isArray(v)) return [];
  const out: LinkRef[] = [];
  for (const entry of v) {
    if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      if (typeof e.label === "string" && typeof e.href === "string") {
        out.push({ label: e.label, href: e.href });
      }
    }
  }
  return out;
}

function parseCreator(v: unknown): Creator | undefined {
  if (!v || typeof v !== "object") return undefined;
  const c = v as Record<string, unknown>;
  const out: Creator = {};
  if (typeof c.github === "string" && c.github.trim()) out.github = c.github.trim();
  if (typeof c.gitlab === "string" && c.gitlab.trim()) out.gitlab = c.gitlab.trim();
  if (typeof c.discord === "string" && c.discord.trim()) out.discord = c.discord.trim();
  return Object.keys(out).length ? out : undefined;
}

function parseUpdates(v: unknown): { date: string; text: string }[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: { date: string; text: string }[] = [];
  for (const entry of v) {
    if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      if (typeof e.date === "string" && typeof e.text === "string") {
        out.push({ date: e.date, text: e.text });
      }
    }
  }
  return out.length ? out : undefined;
}

function walkDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkDir(full));
    else out.push(full);
  }
  return out;
}

function segmentInfo(folder: string): { order: number; slug: string } {
  const m = folder.match(FOLDER_RE);
  return m ? { order: Number.parseInt(m[1], 10), slug: m[2] } : { order: 999, slug: folder };
}

function titleFromSlug(slug: string): string {
  return slug.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** Resolve team member by name/slug, GitHub login, or Discord handle. */
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/^@/, "");
const handleTokens = (v: string) =>
  v
    .toLowerCase()
    .split(/also known as|[\s,;/()]+/)
    .map((t) => t.trim().replace(/^@/, ""))
    .filter(Boolean);

export function teamMemberByName(team: TeamData, name: string): TeamMember | undefined {
  const want = norm(name);
  return team.members.find((m) => norm(m.name) === want || norm(m.slug) === want);
}

export function teamMemberByGithub(team: TeamData, login: string): TeamMember | undefined {
  const want = norm(login);
  return team.members.find((m) =>
    m.handles.some((h) => h.label === "GitHub" && handleTokens(h.value).includes(want)),
  );
}

export function repoOwner(repo?: string): { github?: string; gitlab?: string } | null {
  const m = repo?.match(/^https:\/\/(github|gitlab)\.com\/([^/\s]+)\/[^/\s]+/i);
  if (!m) return null;
  return m[1].toLowerCase() === "github" ? { github: m[2] } : { gitlab: m[2] };
}

export function creatorOf(item: Item, team: TeamData): Creator | null {
  if (item.creator) return item.creator;
  const named = item.authors?.length ? item.authors : item.author ? [item.author] : [];
  const member = named.map((n) => teamMemberByName(team, n)).find(Boolean);
  if (member) {
    const handle = (label: string) =>
      member.handles.find((h) => h.label === label)?.value.split(/[\s,]/)[0]?.replace(/^@/, "");
    const c: Creator = {};
    const gh = handle("GitHub");
    const dc = handle("Discord");
    if (gh) c.github = gh;
    if (dc) c.discord = dc;
    if (c.github || c.discord) return c;
  }
  if (item.provenance === "core") return null;
  const owner = repoOwner(item.repo);
  if (!owner) return null;
  const teammate = owner.github ? teamMemberByGithub(team, owner.github) : undefined;
  const discord = teammate?.handles
    .find((h) => h.label === "Discord")
    ?.value.split(/[\s,]/)[0]
    ?.replace(/^@/, "");
  return discord ? { ...owner, discord } : owner;
}

export function creatorLogin(c: Creator): string {
  return (c.github ?? c.gitlab ?? c.discord ?? "").toLowerCase();
}

export function creatorProfile(c: Creator): string {
  if (c.github) return `https://github.com/${c.github}`;
  if (c.gitlab) return `https://gitlab.com/${c.gitlab}`;
  return "";
}

function readGitDocsDates(root: string): Map<string, string> {
  const dates = new Map<string, string>();
  try {
    const shallow = execFileSync("git", ["rev-parse", "--is-shallow-repository"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (shallow === "true") return dates;
    const sep = "\u0001";
    const log = execFileSync(
      "git",
      ["log", `--format=${sep}%cs`, "--name-only", "--no-renames", "--", "data/docs/"],
      { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
    );
    let current = "";
    for (const line of log.split("\n")) {
      if (line.startsWith(sep)) {
        const d = line.slice(sep.length).trim();
        current = DATE_RE.test(d) ? d : "";
        continue;
      }
      const f = line.trim().replaceAll("\\", "/");
      if (!f || !current || !f.startsWith("data/docs/") || !f.endsWith("/index.md")) continue;
      const segs = f.slice("data/docs/".length).split("/").slice(0, -1);
      if (segs.length < 1 || segs.length > 2) continue;
      const slug = segs.map((s) => segmentInfo(s).slug).join("/");
      if (!dates.has(slug)) dates.set(slug, current);
    }
  } catch {
    // Git unavailable; frontmatter dates still apply.
  }
  return dates;
}

export interface PreviewClip {
  mp4: string;
  poster: string;
}

export interface SiteData {
  root: string;
  about: About;
  home: HomeData;
  team: TeamData;
  /** All items including drafts (for direct URL routes) */
  allItems: Item[];
  hardware: Item[];
  games: Item[];
  blogs: Item[];
  docs: Item[];
  docsSections: DocsSection[];
  docsOrder: DocsNavEntry[];
  docsQuickLinks: { label: string; path: string; summary: string }[];
  docsUpdated: Record<string, string>;
  creators: CreatorEntry[];
  previews: Record<string, PreviewClip>;
  /** Output path under dist/ (e.g. "media/a1b2c3d4-cover.webp") -> absolute source file */
  mediaCopies: Map<string, string>;
  /** Output path under dist/ (e.g. "og/items/game-tomba.webp") -> absolute source file */
  ogCopies: Map<string, string>;
}

const KIND_DIRS: { dir: string; kind: Kind; maxDepth: number }[] = [
  { dir: "hardware", kind: "hardware", maxDepth: 1 },
  { dir: "games", kind: "game", maxDepth: 1 },
  { dir: "blog", kind: "blog", maxDepth: 1 },
  { dir: "docs", kind: "docs", maxDepth: 2 },
];

const QUICK_LINK_DEFS: { label: string; slugs: string[] }[] = [
  { label: "Developer quickstart", slugs: ["start/quickstart", "guides/quickstart"] },
  {
    label: "What is static recompilation",
    slugs: ["start/what-is-static-recompilation", "concepts/what-is-static-recompilation"],
  },
  { label: "For agents", slugs: ["agents/start-here", "agents", "agents/for-agents"] },
];

let cached: SiteData | null = null;

export function clearSiteDataCache(): void {
  cached = null;
}

export function loadSiteData(root = process.cwd()): SiteData {
  const dataDir = path.join(root, "data");
  const publicDir = path.join(root, "public");
  const mediaCopies = new Map<string, string>();
  const ogCopies = new Map<string, string>();
  const hashedByAbs = new Map<string, string>();

  function registerMedia(absPath: string): string {
    const existing = hashedByAbs.get(absPath);
    if (existing) return existing;
    const buf = fs.readFileSync(absPath);
    const hash = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 10);
    const ext = path.extname(absPath).toLowerCase();
    const stem = path
      .basename(absPath, path.extname(absPath))
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .slice(0, 64);
    const rel = `media/${stem}-${hash}${ext}`;
    mediaCopies.set(rel, absPath);
    const url = `/${rel}`;
    hashedByAbs.set(absPath, url);
    return url;
  }

  function resolveMediaRef(rawUrl: string, itemDir: string): string {
    const clean = rawUrl.trim();
    if (!clean || /^(?:https?:|mailto:|tel:|#|data:)/i.test(clean)) return clean;
    const [urlPath, suffix = ""] = clean.split(/(?=[?#])/, 2);
    if (!MEDIA_EXT_RE.test(urlPath)) return clean;

    let abs: string | null = null;
    if (urlPath.startsWith("/data/")) {
      abs = path.join(root, urlPath.slice(1));
    } else if (urlPath.startsWith("./") || !urlPath.startsWith("/")) {
      abs = path.resolve(itemDir, urlPath.replace(/^\.\//, ""));
    }
    if (abs && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      return `${registerMedia(abs)}${suffix}`;
    }
    return clean;
  }

  // Scan public/previews/*.{mp4,webp}
  const previews: Record<string, PreviewClip> = {};
  const previewsDir = path.join(publicDir, "previews");
  if (fs.existsSync(previewsDir)) {
    for (const name of fs.readdirSync(previewsDir).sort()) {
      if (!name.endsWith(".mp4") || name === "hero-montage.mp4") continue;
      const slug = name.slice(0, -4);
      const posterFile = path.join(previewsDir, `${slug}.webp`);
      if (fs.existsSync(posterFile)) {
        previews[slug] = {
          mp4: `/previews/${slug}.mp4`,
          poster: `/previews/${slug}.webp`,
        };
      }
    }
  }

  // Read singletons
  const aboutPath = path.join(dataDir, "about.md");
  const aboutParsed = fs.existsSync(aboutPath)
    ? splitFrontmatter(fs.readFileSync(aboutPath, "utf8"))
    : { fm: {}, body: "" };
  const about: About = {
    eyebrow: str(aboutParsed.fm.eyebrow),
    role: str(aboutParsed.fm.role),
    headerName: str(aboutParsed.fm.headerName, SITE.title),
    heroTitle: str(aboutParsed.fm.heroTitle, SITE.title),
    tagline: str(aboutParsed.fm.tagline, SITE.tagline),
    bio: aboutParsed.body.trim(),
    locations: strList(aboutParsed.fm.locations),
    email: str(aboutParsed.fm.email, SITE.email),
  };

  const home: HomeData = JSON.parse(fs.readFileSync(path.join(dataDir, "home.json"), "utf8"));
  const team: TeamData = JSON.parse(fs.readFileSync(path.join(dataDir, "team.json"), "utf8"));
  const gitDates = readGitDocsDates(root);

  const allItems: Item[] = [];

  for (const { dir, kind, maxDepth } of KIND_DIRS) {
    const kindRoot = path.join(dataDir, dir);
    for (const file of walkDir(kindRoot)) {
      if (path.basename(file) !== "index.md") continue;
      const rel = path.relative(kindRoot, file).replaceAll("\\", "/");
      const segments = rel.split("/").slice(0, -1);
      if (segments.length < 1 || segments.length > maxDepth) continue;

      const parts = segments.map(segmentInfo);
      const leaf = parts[parts.length - 1];
      const slug = parts.map((p) => p.slug).join("/");
      const itemDir = path.dirname(file);
      const raw = fs.readFileSync(file, "utf8");
      const { fm, body: rawBody } = splitFrontmatter(raw);
      const body = stripAppendix(rawBody);
      const resolveUrl = (u: string) => resolveMediaRef(u, itemDir);
      const { html, headings } = renderMarkdown(body, { resolveUrl });

      const rawCover = str(fm.cover);
      const cover = rawCover ? resolveUrl(rawCover) : undefined;
      const heroVideos = Array.isArray(fm.heroVideos)
        ? fm.heroVideos
            .map((entry) => {
              if (typeof entry === "string") {
                const src = entry.trim();
                return src ? { src: resolveUrl(src) } : null;
              }
              if (entry && typeof entry === "object") {
                const obj = entry as Record<string, unknown>;
                const src = str(obj.src);
                if (!src) return null;
                const caption = str(obj.caption) || undefined;
                return { src: resolveUrl(src), ...(caption ? { caption } : {}) };
              }
              return null;
            })
            .filter((v): v is { src: string; caption?: string } => v !== null)
        : [];

      // Determine OG image (prefer preview poster, then authored image cover)
      let ogImage: string | undefined;
      if (previews[slug]) {
        ogImage = previews[slug].poster;
      } else if (rawCover) {
        if (rawCover.startsWith("/")) {
          ogImage = rawCover;
        } else {
          const absCover = path.resolve(itemDir, rawCover.replace(/^\.\//, ""));
          if (fs.existsSync(absCover) && IMAGE_EXT_RE.test(absCover)) {
            const ogRel = `og/items/${kind}-${slug.replaceAll("/", "-")}${path.extname(absCover).toLowerCase()}`;
            ogCopies.set(ogRel, absCover);
            ogImage = `/${ogRel}`;
          }
        }
      }

      const authors = strList(fm.authors);
      const author = str(fm.author) || undefined;
      const updated = str(fm.updated) || (kind === "docs" ? gitDates.get(slug) : undefined);

      allItems.push({
        kind,
        slug,
        folder: path.relative(root, itemDir).replaceAll("\\", "/"),
        sourcePath: path.relative(root, file).replaceAll("\\", "/"),
        title: str(fm.title, slug),
        kicker: str(fm.kicker),
        kickerColor: str(fm.kickerColor) || undefined,
        desc: str(fm.desc),
        cover,
        coverCaption: str(fm.coverCaption) || undefined,
        hideCover: fm.hideCover === true || undefined,
        heroVideos: heroVideos.length ? heroVideos : undefined,
        ogImage,
        links: parseLinks(fm.links),
        body,
        html,
        headings,
        order: typeof fm.order === "number" ? fm.order : leaf.order,
        tags: strList(fm.tags),
        featured: fm.featured === true,
        group: str(fm.group) || undefined,
        venue: str(fm.venue) || undefined,
        draft: fm.draft === true,
        author,
        authors: authors.length ? authors : undefined,
        authorAvatar: str(fm.authorAvatar) || undefined,
        authorBio: str(fm.authorBio) || undefined,
        year: fm.year !== undefined ? String(fm.year) : undefined,
        date: str(fm.date) || undefined,
        status: str(fm.status) || undefined,
        availability: str(fm.availability) || undefined,
        verified: str(fm.verified) || undefined,
        provenance: fm.provenance === "core" || fm.provenance === "community" ? fm.provenance : undefined,
        platform: str(fm.platform) || undefined,
        showOnPlatform: fm.showOnPlatform === false ? false : undefined,
        maturity: str(fm.maturity) || undefined,
        added: str(fm.added) || undefined,
        updated: updated || undefined,
        arch: str(fm.arch) || undefined,
        repo: str(fm.repo) || undefined,
        creator: parseCreator(fm.creator),
        download: str(fm.download) || undefined,
        release: str(fm.release) || undefined,
        oses: strList(fm.oses).length ? strList(fm.oses) : undefined,
        updates: parseUpdates(fm.updates),
        videoUrl: str(fm.videoUrl) || undefined,
        layout: fm.layout === "article" ? "article" : undefined,
        section: kind === "docs" ? parts[0].slug : undefined,
        sectionOrder: kind === "docs" ? parts[0].order : undefined,
        sectionTitle: str(fm.sectionTitle) || undefined,
        summary: str(fm.summary) || undefined,
        pageType:
          fm.pageType === "concept" ||
          fm.pageType === "guide" ||
          fm.pageType === "reference" ||
          fm.pageType === "project"
            ? (fm.pageType as DocsPageType)
            : undefined,
        repos: strList(fm.repos),
      });
    }
  }

  const byOrder = (a: Item, b: Item) => a.order - b.order || a.slug.localeCompare(b.slug);
  const hardware = allItems.filter((i) => i.kind === "hardware" && !i.draft).sort(byOrder);
  const games = allItems.filter((i) => i.kind === "game" && !i.draft).sort(byOrder);

  const blogKey = (i: Item) => i.date || (i.year ? `${i.year}-01-01` : "0000-00-00");
  const blogs = allItems
    .filter((i) => i.kind === "blog" && !i.draft)
    .sort((a, b) => blogKey(b).localeCompare(blogKey(a)) || b.order - a.order);

  const docs = allItems.filter((i) => i.kind === "docs" && !i.draft);

  // Build docs section tree & reading order
  const sectionMap = new Map<string, DocsSection>();
  for (const item of docs) {
    const secSlug = item.section ?? item.slug.split("/")[0];
    let sec = sectionMap.get(secSlug);
    if (!sec) {
      sec = {
        slug: secSlug,
        order: item.sectionOrder ?? 999,
        title: titleFromSlug(secSlug),
        summary: "",
        path: `/docs/${secSlug}`,
        pages: [],
      };
      sectionMap.set(secSlug, sec);
    }
    if (!item.slug.includes("/")) {
      sec.index = item;
      sec.title = item.sectionTitle || item.title;
      sec.summary = item.summary || item.desc || "";
      sec.order = item.sectionOrder ?? sec.order;
    } else {
      sec.pages.push(item);
    }
  }

  const docsSections = [...sectionMap.values()].sort(
    (a, b) => a.order - b.order || a.slug.localeCompare(b.slug),
  );
  for (const sec of docsSections) {
    sec.pages.sort(byOrder);
  }

  const docsOrder: DocsNavEntry[] = [];
  for (const sec of docsSections) {
    if (sec.index) {
      docsOrder.push({
        slug: sec.index.slug,
        path: pathFor("docs", sec.index.slug),
        title: sec.index.title,
        summary: sec.index.summary || sec.index.desc || "",
        sectionSlug: sec.slug,
        sectionTitle: sec.title,
        isSectionIndex: true,
      });
    }
    for (const p of sec.pages) {
      docsOrder.push({
        slug: p.slug,
        path: pathFor("docs", p.slug),
        title: p.title,
        summary: p.summary || p.desc || "",
        sectionSlug: sec.slug,
        sectionTitle: sec.title,
        isSectionIndex: false,
      });
    }
  }

  const docsQuickLinks = QUICK_LINK_DEFS.flatMap(({ label, slugs }) => {
    for (const s of slugs) {
      const hit = docs.find((d) => d.slug === s);
      if (hit) return [{ label, path: pathFor("docs", hit.slug), summary: hit.summary || hit.desc || "" }];
    }
    return [];
  });

  const docsUpdated: Record<string, string> = {};
  for (const d of docs) {
    if (d.updated) docsUpdated[d.slug] = d.updated;
  }

  // Build Creators index (non-blog published items)
  const creatorMap = new Map<string, CreatorEntry>();
  for (const item of [...hardware, ...games]) {
    const c = creatorOf(item, team);
    if (!c) continue;
    const login = creatorLogin(c);
    if (!login) continue;
    const entry = creatorMap.get(login) ?? { login, creator: { ...c }, items: [] };
    if (c.github && !entry.creator.github) entry.creator.github = c.github;
    if (c.gitlab && !entry.creator.gitlab) entry.creator.gitlab = c.gitlab;
    if (c.discord && !entry.creator.discord) entry.creator.discord = c.discord;
    entry.items.push(item);
    creatorMap.set(login, entry);
  }
  const creators = [...creatorMap.values()].sort(
    (a, b) => b.items.length - a.items.length || a.login.localeCompare(b.login),
  );

  return {
    root,
    about,
    home,
    team,
    allItems,
    hardware,
    games,
    blogs,
    docs,
    docsSections,
    docsOrder,
    docsQuickLinks,
    docsUpdated,
    creators,
    previews,
    mediaCopies,
    ogCopies,
  };
}

export function getSiteData(): SiteData {
  if (process.env.NODE_ENV === "development") {
    return loadSiteData();
  }
  return (cached ??= loadSiteData());
}

export function itemsForTopic(data: SiteData, topic: Topic): Item[] {
  const pool = [...data.games, ...data.hardware, ...data.blogs];
  const kw = topic.keywords.map((k) => k.toLowerCase());
  return pool.filter((item) => {
    if (topic.kinds && !topic.kinds.includes(item.kind)) return false;
    const hay = `${item.title} ${item.desc} ${item.tags.join(" ")} ${item.body}`.toLowerCase();
    return kw.some((k) => hay.includes(k));
  });
}

export function docsNeighbours(
  data: SiteData,
  slug: string,
): { prev?: DocsNavEntry; next?: DocsNavEntry } {
  const i = data.docsOrder.findIndex((e) => e.slug === slug);
  if (i < 0) return {};
  return { prev: data.docsOrder[i - 1], next: data.docsOrder[i + 1] };
}

export function catalogNeighbours(
  data: SiteData,
  kind: CatalogKind,
  slug: string,
): { prev?: Item; next?: Item } {
  const list = kind === "hardware" ? data.hardware : kind === "game" ? data.games : data.blogs;
  const i = list.findIndex((x) => x.slug === slug);
  if (i < 0) return {};
  return { prev: list[i - 1], next: list[i + 1] };
}

export { TOPICS };
