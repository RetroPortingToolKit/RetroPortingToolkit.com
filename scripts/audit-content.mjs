#!/usr/bin/env node
// Fast content & asset integrity gate (`npm run check:content`, ~1s).
// Validates every data/**/index.md with scripts/cms-validate.mjs, checks
// public /covers & /previews references, and checks data/home.json & team.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contentProblem, embedReferences, splitFrontmatterRaw } from "./cms-validate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");
const PUBLIC_DIR = path.join(ROOT, "public");

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

const errors = [];
const pages = walk(DATA_DIR).filter((f) => path.basename(f) === "index.md");
const hardwareSlugs = new Set();

for (const file of pages) {
  const rel = path.relative(ROOT, file).replaceAll(path.sep, "/");
  const folder = path.dirname(file);
  const siblings = fs
    .readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== "index.md")
    .map((e) => e.name);
  const raw = fs.readFileSync(file, "utf8");
  const problem = contentProblem(raw, siblings, { requireTitle: true });
  if (problem) errors.push(`${rel}: ${problem}`);
  for (const embed of embedReferences(raw)) {
    if (!embed.valid) errors.push(`${rel}: invalid embed name /embeds/${embed.name} (want /embeds/<name>.html)`);
    else if (!fs.existsSync(path.join(PUBLIC_DIR, "embeds", embed.name)))
      errors.push(`${rel}: missing embed public/embeds/${embed.name}`);
  }

  try {
    const { frontmatter } = splitFrontmatterRaw(raw);
    if (rel.startsWith("data/hardware/")) {
      const slug = path.basename(folder).replace(/^\d+_/, "");
      hardwareSlugs.add(slug);
    }
    if (typeof frontmatter.cover === "string" && frontmatter.cover.startsWith("/")) {
      const target = frontmatter.cover.startsWith("/data/")
        ? path.join(ROOT, frontmatter.cover.slice(1))
        : path.join(PUBLIC_DIR, frontmatter.cover.slice(1));
      if (!fs.existsSync(target)) errors.push(`${rel}: missing cover ${frontmatter.cover}`);
    }
  } catch (e) {
    errors.push(`${rel}: ${e.message}`);
  }
}

// Verify every game's platform resolves to an actual hardware slug
for (const file of pages.filter((f) => f.includes(`${path.sep}games${path.sep}`))) {
  const raw = fs.readFileSync(file, "utf8");
  const { frontmatter } = splitFrontmatterRaw(raw);
  if (typeof frontmatter.platform === "string" && frontmatter.platform && !hardwareSlugs.has(frontmatter.platform)) {
    errors.push(`${path.relative(ROOT, file)}: unknown platform "${frontmatter.platform}"`);
  }
}

// Verify data/home.json media paths exist
const home = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "home.json"), "utf8"));
for (const ref of [
  ...(home.stories ?? []).map((s) => s.image),
  ...(home.featured ?? []).map((f) => f.cover),
  ...(home.action ?? []).map((a) => a.poster),
  home.featuredPost?.cover,
]) {
  if (typeof ref === "string" && ref.startsWith("/")) {
    const full = path.join(PUBLIC_DIR, ref.slice(1));
    if (!fs.existsSync(full)) errors.push(`data/home.json: missing public asset ${ref}`);
  }
}

if (errors.length) {
  console.error(`[check:content] FAILED with ${errors.length} error(s):\n  - ${errors.join("\n  - ")}`);
  process.exit(1);
}
console.log(`[check:content] OK (${pages.length} markdown pages validated)`);
