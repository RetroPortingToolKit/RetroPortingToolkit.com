import type { SearchEntry } from "./types";

export interface SearchHit {
  entry: SearchEntry;
  href: string;
  heading?: string;
  snippet: string;
  score: number;
}

export function searchEntries(entries: SearchEntry[], rawQuery: string, limit = 18): SearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const entry of entries) {
    const titleL = entry.title.toLowerCase();
    const subL = entry.subtitle.toLowerCase();
    const tagsL = entry.tags.join(" ").toLowerCase();
    const textL = entry.text.toLowerCase();
    const headings = entry.headings ?? [];

    let score = 0;
    let matchedAll = true;
    let matchedHeading: { id: string; text: string } | undefined;

    for (const term of terms) {
      let termScore = 0;
      if (titleL === q) termScore += 120;
      else if (titleL.startsWith(term)) termScore += 55;
      else if (titleL.includes(term)) termScore += 35;

      if (tagsL.includes(term)) termScore += 24;
      if (subL.includes(term)) termScore += 18;

      const h = headings.find((x) => x.text.toLowerCase().includes(term));
      if (h) {
        termScore += 28;
        matchedHeading ??= h;
      }

      if (textL.includes(term)) termScore += 8;

      if (termScore === 0) {
        matchedAll = false;
        break;
      }
      score += termScore;
    }

    if (!matchedAll) continue;
    if (entry.kind === "docs") score += 2;

    let snippet = entry.subtitle;
    const idx = textL.indexOf(terms[0]);
    if (idx >= 0 && !subL.includes(terms[0])) {
      const start = Math.max(0, idx - 48);
      const end = Math.min(entry.text.length, idx + 110);
      snippet = `${start > 0 ? "…" : ""}${entry.text.slice(start, end).trim()}${end < entry.text.length ? "…" : ""}`;
    }

    hits.push({
      entry,
      href: matchedHeading ? `${entry.path}#${matchedHeading.id}` : entry.path,
      heading: matchedHeading?.text,
      snippet,
      score,
    });
  }

  return hits
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit);
}
