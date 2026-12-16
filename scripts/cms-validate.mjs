// Shared content integrity rules enforced by BOTH /admin + /api/cms + /api/submissions
// AND the repo-wide `npm run check:content` audit.
import yaml from "js-yaml";

const MEDIA_EXT_RE = /\.(?:avif|gif|jpe?g|mov|mp4|png|svg|webm|webp)$/i;
const LOCAL_MD_MEDIA_RE = /!\[[^\]]*\]\(\s*<?(\.\/[^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const LOCAL_HTML_SRC_RE = /\b(?:src|poster)=["'](\.\/[^"']+)["']/gi;

export function splitFrontmatterRaw(raw) {
  const m = String(raw ?? "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { frontmatterText: "", frontmatter: {}, body: String(raw ?? ""), hasFrontmatter: false };
  const frontmatter = yaml.load(m[1]) ?? {};
  return {
    frontmatterText: m[1],
    frontmatter: typeof frontmatter === "object" && frontmatter !== null ? frontmatter : {},
    body: m[2] ?? "",
    hasFrontmatter: true,
  };
}

/** Extract all relative `./file` media references from frontmatter + markdown body. */
export function localAssetReferences(raw) {
  const { frontmatter, body } = splitFrontmatterRaw(raw);
  const refs = new Set();
  const add = (value) => {
    if (typeof value !== "string") return;
    const clean = value.trim().replace(/^<|>$/g, "").split(/[?#]/, 1)[0];
    if (!clean.startsWith("./") || !MEDIA_EXT_RE.test(clean)) return;
    const name = clean.slice(2);
    if (name && !name.includes("/") && !name.includes("..")) refs.add(name);
  };

  add(frontmatter.cover);
  if (Array.isArray(frontmatter.heroVideos)) {
    for (const entry of frontmatter.heroVideos) {
      if (typeof entry === "string") add(entry);
      else if (entry && typeof entry === "object") add(entry.src);
    }
  }
  for (const m of body.matchAll(LOCAL_MD_MEDIA_RE)) add(m[1]);
  for (const m of body.matchAll(LOCAL_HTML_SRC_RE)) add(m[1]);
  return [...refs];
}

const EMBED_MD_RE = /!\[[^\]]*\]\(\s*<?\/embeds\/([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const EMBED_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.html$/;

/**
 * Interactive embeds a page references as `![caption](/embeds/name.html)`.
 * Each must be a committed file at public/embeds/<name>.html; the markdown
 * renderer shows it in a sandboxed iframe. Returns `{ name, valid }` per reference.
 */
export function embedReferences(raw) {
  const { body } = splitFrontmatterRaw(raw);
  const out = new Map();
  for (const m of body.matchAll(EMBED_MD_RE)) {
    const name = m[1].split(/[?#]/, 1)[0];
    out.set(name, { name, valid: EMBED_NAME_RE.test(name) });
  }
  return [...out.values()];
}

/**
 * Validate a markdown page before committing it to main.
 * Returns a human-readable error string, or null when valid.
 *
 * @param {string} raw Full markdown content (frontmatter + body)
 * @param {Iterable<string>} folderFiles Filenames present in the page's folder after the commit
 * @param {{ requireTitle?: boolean }} [opts]
 */
export function contentProblem(raw, folderFiles, opts = {}) {
  let parsed;
  try {
    parsed = splitFrontmatterRaw(raw);
  } catch (err) {
    return `Invalid YAML frontmatter: ${err instanceof Error ? err.message : String(err)}`;
  }

  if (opts.requireTitle && parsed.hasFrontmatter) {
    if (typeof parsed.frontmatter.title !== "string" || !parsed.frontmatter.title.trim()) {
      return "Frontmatter requires a non-empty title.";
    }
  }

  const available = new Set([...folderFiles].map((f) => String(f).replace(/^\.\//, "")));
  const missing = localAssetReferences(raw).filter((name) => !available.has(name));
  if (missing.length > 0) {
    return `Missing local asset${missing.length === 1 ? "" : "s"} referenced by this page: ${missing.join(", ")}`;
  }
  return null;
}

/** Check if deleting an item slug would break any reference in data/home.json. */
export function homeJsonReferencesSlug(homeJsonRaw, kind, slug) {
  const urlPath = kind === "game" ? `/games/${slug}` : kind === "hardware" ? `/hardware/${slug}` : `/blog/${slug}`;
  if (homeJsonRaw.includes(`"${urlPath}"`)) return true;
  try {
    const home = JSON.parse(homeJsonRaw);
    if (kind === "game" && Array.isArray(home.featured)) {
      if (home.featured.some((f) => f && f.slug === slug)) return true;
    }
    if (kind === "blog" && home.featuredPost?.slug === slug) return true;
    if (Array.isArray(home.stories) && home.stories.some((s) => s?.href === urlPath)) return true;
    if (Array.isArray(home.action) && home.action.some((a) => a?.page === urlPath)) return true;
  } catch {
    /* ignore invalid json */
  }
  return false;
}
