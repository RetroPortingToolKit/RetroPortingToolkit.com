import { chipColorFor, CHIP_PALETTE } from "./chipColor";
import { detectFeatures, detectOses, OS_LABELS, playabilityTier } from "./catalogMeta";
import { pathFor, type SiteData } from "./content";
import type { CardMedia, CatalogKind, Item } from "./types";

export function svgCover(title: string, kicker: string, color: string): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const words = title.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length > 15 && line) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
    if (lines.length === 3) break;
  }
  if (line && lines.length < 3) lines.push(line);
  const size = lines.length >= 3 ? 64 : lines.length === 2 ? 78 : 92;
  const blockH = lines.length * size * 1.06;
  const startY = 360 / 2 - blockH / 2 + size * 0.82;
  const text = lines
    .map(
      (l, i) =>
        `<text x="44" y="${Math.round(startY + i * size * 1.06)}" font-family="ui-rounded,system-ui,-apple-system,sans-serif" font-size="${size}" font-weight="800" fill="#fff" letter-spacing="-2">${esc(l)}</text>`,
    )
    .join("");
  const scan = Array.from(
    { length: 12 },
    (_, r) => `<rect x="0" y="${r * 30}" width="640" height="15" fill="#000" opacity="0.06"/>`,
  ).join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${esc(color)}"/><stop offset="1" stop-color="#0d0f17"/></linearGradient>` +
    `<radialGradient id="h" cx="0.25" cy="0.2" r="0.9">` +
    `<stop offset="0" stop-color="#fff" stop-opacity="0.26"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="640" height="360" fill="url(#g)"/>${scan}<rect width="640" height="360" fill="url(#h)"/>` +
    `<text x="44" y="62" font-family="ui-rounded,system-ui,-apple-system,sans-serif" font-size="22" font-weight="700" fill="#fff" opacity="0.72" letter-spacing="3">${esc(kicker.toUpperCase())}</text>` +
    `${text}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const colorFor = (item: Item, idx: number): string =>
  item.kickerColor ?? chipColorFor(item.kicker) ?? CHIP_PALETTE[idx % CHIP_PALETTE.length];

const MATURITY_COLOR: Record<string, string> = {
  Beta: "#15803d",
  Alpha: "#b45309",
};

export function cardForItem(data: SiteData, item: Item, idx = 0): CardMedia {
  const kind = item.kind as CatalogKind;
  const color = colorFor(item, idx);
  const clip = kind === "game" ? data.previews[item.slug] : undefined;
  const fallback =
    kind === "blog" ? "/covers/news-default.webp" : svgCover(item.title, item.kicker, color);
  const image = clip?.poster ?? item.cover ?? fallback;
  const group =
    kind === "game" && item.platform
      ? (data.hardware.find((h) => h.slug === item.platform)?.title ?? item.group)
      : item.group;

  let chips: { label: string; color: string }[] | undefined;
  let weight: number | undefined;
  const tier = kind === "game" ? playabilityTier(item) : undefined;
  const oses = kind === "game" ? detectOses(item) : undefined;
  const features = kind === "game" ? detectFeatures(item) : undefined;

  if (kind === "game") {
    chips = [];
    if (group || item.kicker) {
      const label = group || item.kicker;
      chips.push({ label, color: chipColorFor(label) ?? color });
    }
    if (tier) {
      chips.push({ label: tier.label, color: tier.color });
    }
    if (item.release) {
      chips.push({ label: item.release, color: "#334155" });
    }
  } else if (kind === "hardware") {
    const count = data.games.filter((g) => g.platform === item.slug).length;
    weight = count;
    chips = [];
    if (count > 0) chips.push({ label: `${count} ${count === 1 ? "game" : "games"}`, color: "#475569" });
    if (item.maturity) chips.push({ label: item.maturity, color: MATURITY_COLOR[item.maturity] ?? color });
  }

  return {
    href: pathFor(kind, item.slug),
    slug: item.slug,
    title: item.title,
    kicker: item.kicker,
    desc: item.desc,
    kind,
    color,
    image,
    video: clip?.mp4,
    group: group ?? (kind === "game" ? item.kicker : undefined),
    chips,
    weight,
    added: item.added,
    updated: item.updated,
    tier: tier?.id,
    tierRank: tier?.rank,
    oses: oses?.map((o) => OS_LABELS[o] ? o : o),
    features,
    provenance: item.provenance ?? "core",
    hasDownload: Boolean(item.download || item.release),
    release: item.release,
  };
}

export function hardwareCards(data: SiteData): CardMedia[] {
  return data.hardware
    .map((item, i) => cardForItem(data, item, i))
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
}

export function gameCards(data: SiteData): CardMedia[] {
  return data.games.map((item, i) => cardForItem(data, item, i));
}

export function blogCards(data: SiteData): CardMedia[] {
  return data.blogs.map((item, i) => cardForItem(data, item, i));
}

export function homeCard(
  data: SiteData,
  slug: string,
  blurb: string,
  fallbackCover: string,
  opts: { forceStill?: boolean; kind?: CatalogKind; title?: string; look?: CatalogKind } = {},
): CardMedia | null {
  const kind = opts.kind ?? "game";
  const item = data.allItems.find((i) => i.kind === kind && i.slug === slug);
  if (!item) return null;
  const clip = opts.forceStill ? undefined : data.previews[slug];
  const color = item.kickerColor ?? chipColorFor(item.kicker) ?? CHIP_PALETTE[slug.length % CHIP_PALETTE.length];
  return {
    href: pathFor(kind, slug),
    slug,
    title: opts.title ?? item.title,
    kicker: item.kicker,
    desc: blurb,
    kind,
    look: opts.look,
    color,
    image: clip?.poster ?? item.cover ?? fallbackCover,
    video: clip?.mp4,
  };
}
