import { SITE } from "./site";
import { TOPICS, pathFor, type SiteData } from "./content";
import type { DocsSection, Item } from "./types";

const OPTIONAL_SECTIONS = new Set(["fleet"]);

function summaryOf(item: Item): string {
  return (item.summary || item.desc || "").replace(/\s+/g, " ").trim();
}

/** Rewrite root-relative links in docs markdown so standalone .md files and
    llms-full.txt carry absolute canonical URLs (docs links point to .md). */
export function absolutizeDocsMarkdown(body: string, publishedDocSlugs: Set<string>): string {
  return body.replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, (full, label: string, href: string) => {
    const [rawPath, hash = ""] = href.split(/(?=#)/, 2);
    if (rawPath === "/docs" || rawPath === "/docs/") {
      return `[${label}](${SITE.url}/docs.md${hash})`;
    }
    if (rawPath.startsWith("/docs/")) {
      const slug = rawPath.slice("/docs/".length).replace(/\/$/, "");
      if (publishedDocSlugs.has(slug)) {
        return `[${label}](${SITE.url}/docs/${slug}.md${hash})`;
      }
    }
    return `[${label}](${SITE.url}${href})`;
  });
}

export function renderDocsPageMd(item: Item, publishedDocSlugs: Set<string>): string {
  const lines: string[] = [`# ${item.title}`];
  const summary = summaryOf(item);
  if (summary) lines.push("", `> ${summary}`);
  const meta: string[] = [`Source: ${SITE.url}/docs/${item.slug}`];
  if (item.pageType) meta.push(`Type: ${item.pageType}`);
  if (item.updated) meta.push(`Last updated: ${item.updated}`);
  if (item.repos?.length) meta.push(`Repositories: ${item.repos.join(", ")}`);
  lines.push("", meta.join(" · "));
  if (item.body) {
    lines.push("", absolutizeDocsMarkdown(item.body, publishedDocSlugs));
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

function sectionBullets(sec: DocsSection): string[] {
  const pages = [...(sec.index ? [sec.index] : []), ...sec.pages];
  return pages.map((p) => {
    const s = summaryOf(p);
    return `- [${p.title}](${SITE.url}/docs/${p.slug}.md)${s ? `: ${s}` : ""}`;
  });
}

export function renderLlmsTxt(data: SiteData): string {
  const primary = data.docsSections.filter((s) => !OPTIONAL_SECTIONS.has(s.slug));
  const optional = data.docsSections.filter((s) => OPTIONAL_SECTIONS.has(s.slug));
  const out: string[] = [
    `# ${SITE.title}`,
    "",
    `> ${SITE.description}`,
    "",
    `Full documentation in one file: ${SITE.url}/llms-full.txt`,
    `Documentation index: ${SITE.url}/docs.md`,
  ];

  for (const sec of primary) {
    out.push("", `## ${sec.title}`, "", ...sectionBullets(sec));
  }
  if (optional.length) {
    out.push("", "## Optional", "");
    for (const sec of optional) {
      out.push(...sectionBullets(sec));
    }
  }
  return `${out.join("\n").trimEnd()}\n`;
}

export function renderLlmsFullTxt(data: SiteData): string {
  const slugs = new Set(data.docs.map((d) => d.slug));
  const parts: string[] = [
    `# ${SITE.title} — Documentation`,
    "",
    `> ${SITE.description}`,
    "",
    `Index: ${SITE.url}/llms.txt`,
  ];
  for (const sec of data.docsSections) {
    const pages = [...(sec.index ? [sec.index] : []), ...sec.pages];
    for (const p of pages) {
      parts.push("", "---", "", renderDocsPageMd(p, slugs).trimEnd());
    }
  }
  return `${parts.join("\n").trimEnd()}\n`;
}

export function renderDocsIndexMd(data: SiteData): string {
  const out: string[] = [
    `# ${SITE.title} — Documentation`,
    "",
    `> ${SITE.description}`,
    "",
    `Machine index: ${SITE.url}/llms.txt · Full bundle: ${SITE.url}/llms-full.txt`,
  ];
  for (const sec of data.docsSections) {
    out.push("", `## ${sec.title}`);
    if (sec.summary) out.push("", sec.summary);
    out.push("", ...sectionBullets(sec));
  }
  return `${out.join("\n").trimEnd()}\n`;
}

export function renderRobotsTxt(): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "",
    `Sitemap: ${SITE.url}/sitemap.xml`,
    `# LLMs: ${SITE.url}/llms.txt`,
    `# LLMs-Full: ${SITE.url}/llms-full.txt`,
    "",
  ].join("\n");
}

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderSitemapXml(data: SiteData): string {
  const urls: { loc: string; lastmod?: string }[] = [
    { loc: `${SITE.url}/` },
    { loc: `${SITE.url}/hardware` },
    { loc: `${SITE.url}/games` },
    { loc: `${SITE.url}/blog` },
    { loc: `${SITE.url}/docs` },
    { loc: `${SITE.url}/team` },
    { loc: `${SITE.url}/creators` },
  ];
  for (const t of TOPICS) {
    urls.push({ loc: `${SITE.url}/topic/${t.id}` });
  }
  for (const item of [...data.hardware, ...data.games, ...data.blogs, ...data.docs]) {
    const lastmod = item.updated || item.date;
    urls.push({
      loc: `${SITE.url}${pathFor(item.kind, item.slug)}`,
      lastmod: lastmod && /^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? lastmod : undefined,
    });
  }
  const body = urls
    .map(
      (u) =>
        `  <url><loc>${escXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}
