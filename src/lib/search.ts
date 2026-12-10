import { markdownToPlainText } from "./markdown";
import { pathFor, type SiteData } from "./content";
import type { SearchEntry } from "./types";

export { searchEntries, type SearchHit } from "./searchQuery";

const MAX_TEXT_CHARS = 1800;

export function buildSearchIndex(data: SiteData): SearchEntry[] {
  const entries: SearchEntry[] = [];
  const sectionTitleBySlug = new Map(data.docsSections.map((s) => [s.slug, s.title]));

  for (const item of [...data.hardware, ...data.games, ...data.blogs, ...data.docs]) {
    if (item.draft) continue;
    const subtitle = item.summary || item.desc || item.kicker || "";
    const text = markdownToPlainText(item.body).slice(0, MAX_TEXT_CHARS);
    entries.push({
      kind: item.kind,
      path: pathFor(item.kind, item.slug),
      title: item.title,
      subtitle,
      section: item.section ? sectionTitleBySlug.get(item.section) ?? item.section : item.kicker || undefined,
      tags: item.tags,
      headings:
        item.kind === "docs" && item.headings.length
          ? item.headings.map((h) => ({ id: h.id, text: h.text }))
          : undefined,
      text,
    });
  }
  return entries;
}
