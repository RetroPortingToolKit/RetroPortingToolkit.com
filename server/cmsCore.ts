import yaml from "js-yaml";
import { contentProblem, homeJsonReferencesSlug, splitFrontmatterRaw } from "../scripts/cms-validate.mjs";
import { base64ToBytes } from "./crypto";
import { HttpError } from "./env";
import type { CommitFile } from "./github";
import type { RepoStore } from "./repoStore";

export const CMS_KINDS = ["hardware", "games", "blog", "docs"] as const;
export type CmsKind = (typeof CMS_KINDS)[number];

export const KIND_LABEL: Record<CmsKind, string> = {
  hardware: "Platforms",
  games: "Games",
  blog: "Blog",
  docs: "Docs",
};

export const ITEM_ID_RE = /^data\/(hardware|games|blog|docs)\/([a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)?)\/index\.md$/;
const ASSET_EXT_RE = /\.(?:avif|gif|jpe?g|mp4|png|svg|webm|webp)$/i;
export const MAX_ASSET_BYTES = 3 * 1024 * 1024;
const RESTRICTED_SCOPED_FIELDS = new Set(["featured", "provenance", "submissionId", "creator", "platform"]);

export function isAllowedId(id: string): boolean {
  if (id === "page:home" || id === "data/team.json" || id === "data/about.md" || id === "data/home.json") {
    return true;
  }
  const m = ITEM_ID_RE.exec(id);
  if (!m) return false;
  const kind = m[1] as CmsKind;
  const segments = m[2].split("/");
  if (kind === "docs") return segments.length >= 1 && segments.length <= 2;
  return segments.length === 1;
}

export function itemParts(id: string): { kind: CmsKind; folder: string; slug: string; section?: string } | null {
  const m = ITEM_ID_RE.exec(id);
  if (!m) return null;
  const kind = m[1] as CmsKind;
  const rel = m[2];
  const segs = rel.split("/");
  if (kind !== "docs" && segs.length !== 1) return null;
  const slugs = segs.map((s) => s.replace(/^\d+_/, ""));
  return {
    kind,
    folder: `data/${kind}/${rel}`,
    slug: slugs.join("/"),
    section: kind === "docs" ? slugs[0] : undefined,
  };
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function safeAssetName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? "";
  const clean = base.trim().replace(/\s+/g, "-").replace(/[^a-zA-Z0-9._-]/g, "");
  if (!clean || clean.startsWith(".") || !ASSET_EXT_RE.test(clean)) {
    throw new HttpError(400, "Unsupported asset filename or extension (allowed: webp, png, jpg, gif, avif, svg, mp4, webm).");
  }
  return clean;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function setDocsUpdated(raw: string, date = todayIso()): string {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return raw;
  const fm = m[1];
  const body = m[2];
  const updatedFm = /^updated:/m.test(fm)
    ? fm.replace(/^updated:.*$/m, `updated: "${date}"`)
    : `${fm.trimEnd()}\nupdated: "${date}"`;
  return `---\n${updatedFm}\n---\n${body}`;
}

export function buildFrontmatter(obj: Record<string, unknown>, body: string): string {
  const dumped = yaml.dump(obj, { lineWidth: 120, noRefs: true, quotingType: '"' }).trimEnd();
  return `---\n${dumped}\n---\n\n${body.trimStart()}`;
}

export function stubMarkdown(
  kind: CmsKind,
  title: string,
  opts: { description?: string; summary?: string; body?: string; draft?: boolean } = {},
): string {
  const today = todayIso();
  const fm: Record<string, unknown> = { title };
  if (kind === "docs") {
    fm.summary = opts.summary || opts.description || "";
    fm.pageType = "guide";
    fm.updated = today;
    if (opts.draft) fm.draft = true;
  } else if (kind === "blog") {
    fm.kicker = "Update";
    fm.desc = opts.description || "";
    fm.date = today;
    fm.layout = "article";
    fm.draft = opts.draft ?? true;
  } else if (kind === "games") {
    fm.kicker = "";
    fm.desc = opts.description || "";
    fm.status = "In development";
    fm.availability = "Source only";
    fm.added = today;
    fm.updated = today;
    fm.draft = opts.draft ?? true;
  } else {
    fm.kicker = "";
    fm.desc = opts.description || "";
    fm.maturity = "Alpha";
    fm.updated = today;
    fm.draft = opts.draft ?? true;
  }
  return buildFrontmatter(fm, opts.body || "");
}

function nextOrderPrefix(existingFolders: string[]): string {
  let max = 0;
  for (const name of existingFolders) {
    const m = name.match(/^(\d+)_/);
    if (m) max = Math.max(max, Number.parseInt(m[1], 10));
  }
  return String(max + 1).padStart(2, "0");
}

export interface CmsListItem {
  id: string;
  kind: CmsKind | "page" | "data";
  group: string;
  slug: string;
  title: string;
  desc: string;
  draft: boolean;
  updated?: string;
  section?: string;
  repo?: string;
}

export async function listEditable(
  store: RepoStore,
  filter?: (item: CmsListItem) => boolean,
): Promise<{ headSha: string; items: CmsListItem[]; platforms: { slug: string; title: string }[] }> {
  const { headSha, entries } = await store.listTree();
  const mdPaths = entries
    .filter((e) => e.type === "blob" && ITEM_ID_RE.test(e.path))
    .map((e) => e.path)
    .sort();
  const contents = await store.readFilesBatch(mdPaths);

  const items: CmsListItem[] = [
    {
      id: "page:home",
      kind: "page",
      group: "Pages",
      slug: "home",
      title: "Home page",
      desc: "Hero copy, stories, featured projects, and section titles",
      draft: false,
    },
    {
      id: "data/team.json",
      kind: "data",
      group: "Pages",
      slug: "team",
      title: "Team roster",
      desc: "data/team.json",
      draft: false,
    },
  ];

  const platforms: { slug: string; title: string }[] = [];

  for (const p of mdPaths) {
    const parts = itemParts(p);
    if (!parts) continue;
    const raw = contents.get(p) ?? "";
    let fm: Record<string, unknown> = {};
    try {
      fm = splitFrontmatterRaw(raw).frontmatter as Record<string, unknown>;
    } catch {}
    const title = typeof fm.title === "string" && fm.title.trim() ? fm.title.trim() : parts.slug;
    const desc =
      typeof fm.summary === "string"
        ? fm.summary
        : typeof fm.desc === "string"
          ? fm.desc
          : "";
    if (parts.kind === "hardware" && fm.draft !== true) {
      platforms.push({ slug: parts.slug, title });
    }
    items.push({
      id: p,
      kind: parts.kind,
      group: KIND_LABEL[parts.kind],
      slug: parts.slug,
      title,
      desc,
      draft: fm.draft === true,
      updated: typeof fm.updated === "string" ? fm.updated : typeof fm.date === "string" ? fm.date : undefined,
      section: parts.section,
      repo: typeof fm.repo === "string" ? fm.repo : undefined,
    });
  }

  return {
    headSha,
    items: filter ? items.filter(filter) : items,
    platforms,
  };
}

export async function readEditable(store: RepoStore, id: string) {
  if (!isAllowedId(id)) throw new HttpError(400, "Invalid page ID.");
  if (id === "page:home") {
    const [about, home, tree] = await Promise.all([
      store.readFile("data/about.md"),
      store.readFile("data/home.json"),
      store.listTree(),
    ]);
    if (!about || !home) throw new HttpError(404, "Home files missing.");
    return {
      id,
      type: "home" as const,
      baseSha: tree.headSha,
      about: splitFrontmatterRaw(about.content),
      aboutRaw: about.content,
      home: JSON.parse(home.content),
      homeRaw: home.content,
    };
  }
  if (id === "data/team.json" || id === "data/home.json") {
    const file = await store.readFile(id);
    if (!file) throw new HttpError(404, "File not found.");
    return { id, type: "json" as const, baseSha: file.sha, content: file.content };
  }

  const parts = itemParts(id);
  if (!parts) throw new HttpError(400, "Invalid item ID.");
  const [file, tree] = await Promise.all([store.readFile(id), store.listTree()]);
  if (!file) throw new HttpError(404, "Page not found.");
  const folderPrefix = `${parts.folder}/`;
  const assets = tree.entries
    .filter((e) => e.type === "blob" && e.path.startsWith(folderPrefix))
    .map((e) => e.path.slice(folderPrefix.length))
    .filter((name) => name !== "index.md" && !name.includes("/"))
    .sort();
  const parsed = splitFrontmatterRaw(file.content);
  return {
    id,
    type: "markdown" as const,
    kind: parts.kind,
    slug: parts.slug,
    folder: parts.folder,
    baseSha: file.sha,
    raw: file.content,
    frontmatter: parsed.frontmatter,
    body: parsed.body,
    assets,
  };
}

export interface StagedUpload {
  name: string;
  contentBase64: string;
}

/** Save page content AND optional staged asset uploads/deletes atomically in ONE commit. */
export async function saveEditable(
  store: RepoStore,
  opts: {
    id: string;
    expectedBase?: string;
    raw?: string;
    aboutRaw?: string;
    homeRaw?: string;
    uploads?: StagedUpload[];
    deletes?: string[];
    summary?: string;
    author: { name: string; email: string };
    isScoped?: boolean;
    beforeRefUpdate?: () => Promise<void>;
  },
) {
  if (!isAllowedId(opts.id)) throw new HttpError(400, "Invalid page ID.");
  if (!opts.expectedBase) {
    throw new HttpError(428, "Missing expectedBase SHA. Reload the page before saving.");
  }

  if (opts.id === "page:home") {
    if (typeof opts.aboutRaw !== "string" || typeof opts.homeRaw !== "string") {
      throw new HttpError(400, "Expected aboutRaw and homeRaw.");
    }
    try {
      splitFrontmatterRaw(opts.aboutRaw);
      JSON.parse(opts.homeRaw);
    } catch (e) {
      throw new HttpError(400, `Invalid home data: ${e instanceof Error ? e.message : String(e)}`);
    }
    const res = await store.commitChanges({
      expectedHead: opts.expectedBase,
      files: [
        { path: "data/about.md", content: opts.aboutRaw },
        { path: "data/home.json", content: `${JSON.stringify(JSON.parse(opts.homeRaw), null, 2)}\n` },
      ],
      message: opts.summary?.trim() || "Update home page via CMS",
      author: opts.author,
      beforeRefUpdate: opts.beforeRefUpdate,
    });
    return { ok: true, id: opts.id, sha: res.sha };
  }

  if (opts.id === "data/team.json" || opts.id === "data/home.json") {
    if (typeof opts.raw !== "string") throw new HttpError(400, "Missing content.");
    try {
      JSON.parse(opts.raw);
    } catch (e) {
      throw new HttpError(400, `Invalid JSON: ${e instanceof Error ? e.message : String(e)}`);
    }
    const formatted = `${JSON.stringify(JSON.parse(opts.raw), null, 2)}\n`;
    const res = await store.commitChanges({
      expectedSha: { path: opts.id, sha: opts.expectedBase },
      files: [{ path: opts.id, content: formatted }],
      message: opts.summary?.trim() || `Update ${opts.id} via CMS`,
      author: opts.author,
      beforeRefUpdate: opts.beforeRefUpdate,
    });
    return { ok: true, id: opts.id, sha: res.sha };
  }

  const parts = itemParts(opts.id);
  if (!parts) throw new HttpError(400, "Invalid item ID.");
  if (typeof opts.raw !== "string") throw new HttpError(400, "Missing markdown content.");

  const [existing, tree] = await Promise.all([store.readFile(opts.id), store.listTree()]);
  if (!existing) throw new HttpError(404, "Page not found.");
  if (existing.sha !== opts.expectedBase) {
    throw new HttpError(409, "This page changed since you opened it. Reload to review the latest version.");
  }

  // Enforce scoped-editor field immutability
  if (opts.isScoped) {
    const oldFm = splitFrontmatterRaw(existing.content).frontmatter as Record<string, unknown>;
    const newFm = splitFrontmatterRaw(opts.raw).frontmatter as Record<string, unknown>;
    for (const key of RESTRICTED_SCOPED_FIELDS) {
      if (JSON.stringify(oldFm[key]) !== JSON.stringify(newFm[key])) {
        throw new HttpError(403, `Scoped contributors cannot modify "${key}".`);
      }
    }
  }

  const folderPrefix = `${parts.folder}/`;
  const folderFiles = new Set(
    tree.entries
      .filter((e) => e.type === "blob" && e.path.startsWith(folderPrefix))
      .map((e) => e.path.slice(folderPrefix.length))
      .filter((n) => n !== "index.md" && !n.includes("/")),
  );

  const commitFiles: CommitFile[] = [];
  const deletePaths: string[] = [];

  for (const up of opts.uploads ?? []) {
    const clean = safeAssetName(up.name);
    const bytes = base64ToBytes(up.contentBase64);
    if (bytes.byteLength > MAX_ASSET_BYTES) {
      throw new HttpError(413, `Asset "${clean}" exceeds 3 MB limit.`);
    }
    commitFiles.push({ path: `${parts.folder}/${clean}`, content: bytes, encoding: "base64" });
    folderFiles.add(clean);
  }

  for (const del of opts.deletes ?? []) {
    const clean = safeAssetName(del);
    if (folderFiles.has(clean)) {
      deletePaths.push(`${parts.folder}/${clean}`);
      folderFiles.delete(clean);
    }
  }

  const finalRaw = parts.kind === "docs" ? setDocsUpdated(opts.raw) : opts.raw;
  const problem = contentProblem(finalRaw, folderFiles, { requireTitle: true });
  if (problem) throw new HttpError(400, problem);

  commitFiles.unshift({ path: opts.id, content: finalRaw });
  const res = await store.commitChanges({
    files: commitFiles,
    deletes: deletePaths,
    message: opts.summary?.trim() || `Update ${parts.kind}/${parts.slug} via CMS`,
    author: opts.author,
    beforeRefUpdate: opts.beforeRefUpdate,
  });

  const refreshed = await store.readFile(opts.id);
  return {
    ok: true,
    id: opts.id,
    sha: res.sha,
    baseSha: refreshed?.sha ?? res.sha,
    assets: [...folderFiles].sort(),
  };
}

export async function createEditable(
  store: RepoStore,
  opts: {
    kind: CmsKind;
    title: string;
    slug?: string;
    section?: string;
    description?: string;
    summary?: string;
    body?: string;
    draft?: boolean;
    media?: StagedUpload[];
    author: { name: string; email: string };
    beforeRefUpdate?: () => Promise<void>;
  },
) {
  if (!CMS_KINDS.includes(opts.kind)) throw new HttpError(400, "Unknown content kind.");
  const title = opts.title.trim();
  if (!title) throw new HttpError(400, "Title is required.");
  const slug = slugify(opts.slug || title);
  if (!slug) throw new HttpError(400, "Could not derive a valid URL slug.");

  const { entries } = await store.listTree();
  let parentDir = `data/${opts.kind}`;

  if (opts.kind === "docs") {
    const secSlug = slugify(opts.section || "");
    if (!secSlug) throw new HttpError(400, "Docs pages require an existing section.");
    const secDirs = [
      ...new Set(
        entries
          .filter((e) => e.path.startsWith("data/docs/"))
          .map((e) => e.path.split("/")[2])
          .filter(Boolean),
      ),
    ];
    const match = secDirs.find((d) => d.replace(/^\d+_/, "") === secSlug);
    if (!match) throw new HttpError(400, `Docs section "${secSlug}" does not exist.`);
    parentDir = `data/docs/${match}`;
  }

  const siblingPrefix = `${parentDir}/`;
  const siblings = [
    ...new Set(
      entries
        .filter((e) => e.path.startsWith(siblingPrefix))
        .map((e) => e.path.slice(siblingPrefix.length).split("/")[0])
        .filter((name) => name && name !== "index.md"),
    ),
  ];

  if (siblings.some((s) => s.replace(/^\d+_/, "") === slug)) {
    throw new HttpError(409, `A page with slug "${slug}" already exists here.`);
  }

  const order = nextOrderPrefix(siblings);
  const folder = `${parentDir}/${order}_${slug}`;
  const id = `${folder}/index.md`;
  const raw = stubMarkdown(opts.kind, title, {
    description: opts.description,
    summary: opts.summary,
    body: opts.body,
    draft: opts.draft,
  });

  const commitFiles: CommitFile[] = [];
  const folderFiles: string[] = [];
  for (const m of opts.media ?? []) {
    const clean = safeAssetName(m.name);
    const bytes = base64ToBytes(m.contentBase64);
    if (bytes.byteLength > MAX_ASSET_BYTES) {
      throw new HttpError(413, `Asset "${clean}" exceeds 3 MB limit.`);
    }
    commitFiles.push({ path: `${folder}/${clean}`, content: bytes, encoding: "base64" });
    folderFiles.push(clean);
  }

  const problem = contentProblem(raw, folderFiles, { requireTitle: true });
  if (problem) throw new HttpError(400, problem);

  commitFiles.unshift({ path: id, content: raw });
  const res = await store.commitChanges({
    files: commitFiles,
    message: `Add ${opts.kind}/${slug} via CMS`,
    author: opts.author,
    beforeRefUpdate: opts.beforeRefUpdate,
  });

  return { ok: true, id, slug, sha: res.sha };
}

export async function deleteEditable(
  store: RepoStore,
  opts: {
    id: string;
    author: { name: string; email: string };
    beforeRefUpdate?: () => Promise<void>;
  },
) {
  const parts = itemParts(opts.id);
  if (!parts) throw new HttpError(400, "Only content items can be deleted.");
  const [tree, homeFile] = await Promise.all([store.listTree(), store.readFile("data/home.json")]);
  const kindForHome = parts.kind === "games" ? "game" : parts.kind;
  if (homeFile && parts.kind !== "docs" && homeJsonReferencesSlug(homeFile.content, kindForHome, parts.slug)) {
    throw new HttpError(
      409,
      "This page is featured on the home page (data/home.json). Remove it from the Home editor before deleting.",
    );
  }
  const prefix = `${parts.folder}/`;
  const deletes = tree.entries
    .filter((e) => e.type === "blob" && e.path.startsWith(prefix))
    .map((e) => e.path);

  for (const ext of ["mp4", "webp"]) {
    const preview = `public/previews/${parts.slug}.${ext}`;
    if (tree.entries.some((e) => e.path === preview)) deletes.push(preview);
  }
  if (!deletes.length) throw new HttpError(404, "Page not found.");

  const res = await store.commitChanges({
    deletes,
    message: `Delete ${parts.kind}/${parts.slug} via CMS`,
    author: opts.author,
    beforeRefUpdate: opts.beforeRefUpdate,
  });
  return { ok: true, deleted: deletes.length, sha: res.sha };
}

export async function renameEditable(
  store: RepoStore,
  opts: {
    id: string;
    newSlug: string;
    author: { name: string; email: string };
  },
) {
  const parts = itemParts(opts.id);
  if (!parts) throw new HttpError(400, "Invalid item ID.");
  if (parts.kind === "docs") {
    throw new HttpError(400, "Renaming docs pages is disabled to preserve revision history and URLs.");
  }
  const cleanSlug = slugify(opts.newSlug);
  if (!cleanSlug) throw new HttpError(400, "Invalid target slug.");

  const { entries } = await store.listTree();
  const folderName = parts.folder.split("/").pop() ?? "";
  const prefixMatch = folderName.match(/^(\d+)_/);
  const newFolder = `data/${parts.kind}/${prefixMatch ? `${prefixMatch[1]}_` : ""}${cleanSlug}`;
  if (newFolder === parts.folder) return { ok: true, id: opts.id };
  if (entries.some((e) => e.path.startsWith(`${newFolder}/`))) {
    throw new HttpError(409, `Slug "${cleanSlug}" already exists.`);
  }

  const moves = entries
    .filter((e) => e.type === "blob" && e.path.startsWith(`${parts.folder}/`))
    .map((e) => ({
      from: e.path,
      to: `${newFolder}/${e.path.slice(parts.folder.length + 1)}`,
      sha: e.sha,
    }));
  if (!moves.length) throw new HttpError(404, "Page not found.");

  const res = await store.commitChanges({
    moves,
    message: `Rename ${parts.kind}/${parts.slug} -> ${cleanSlug} via CMS`,
    author: opts.author,
  });
  return { ok: true, id: `${newFolder}/index.md`, sha: res.sha };
}

/** Deterministic self-service game frontmatter update (replaces local scripts/owner-updates.mjs). */
export function patchGameFrontmatter(
  raw: string,
  patch: { status?: string; description?: string; news?: string; date?: string },
): string {
  const { frontmatter, body } = splitFrontmatterRaw(raw);
  const fm = { ...(frontmatter as Record<string, unknown>) };
  const date = patch.date || todayIso();

  if (patch.status?.trim()) fm.status = patch.status.trim();
  if (patch.description?.trim()) fm.desc = patch.description.trim();
  if (patch.news?.trim()) {
    const existing = Array.isArray(fm.updates)
      ? (fm.updates as { date: string; text: string }[]).filter(
          (u) => u && typeof u.date === "string" && typeof u.text === "string",
        )
      : [];
    fm.updates = [{ date, text: patch.news.trim() }, ...existing].slice(0, 10);
  }
  fm.updated = date;
  return buildFrontmatter(fm, body);
}
