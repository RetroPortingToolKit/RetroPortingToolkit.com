import type { Item } from "./types";

export type PlayabilityTierId = "playable" | "alpha" | "early" | "demo";
export type OsId = "windows" | "macos" | "linux" | "android" | "web";
export type FeatureId = "widescreen" | "mods" | "rewind" | "mouse" | "fps" | "translation";

export interface PlayabilityTier {
  id: PlayabilityTierId;
  label: string;
  color: string;
  rank: number;
}

export const OS_LABELS: Record<OsId, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  web: "Web",
};

export const FEATURE_LABELS: Record<FeatureId, string> = {
  widescreen: "Widescreen",
  mods: "Mods",
  rewind: "Rewind / Saves",
  mouse: "Mouse Aim",
  fps: "High FPS",
  translation: "Translations",
};

const TIERS: Record<PlayabilityTierId, PlayabilityTier> = {
  playable: { id: "playable", label: "Playable", color: "#15803d", rank: 4 },
  alpha: { id: "alpha", label: "Playable alpha", color: "#0369a1", rank: 3 },
  early: { id: "early", label: "Early alpha", color: "#b45309", rank: 2 },
  demo: { id: "demo", label: "Tech demo", color: "#475569", rank: 1 },
};

/** Normalize heterogeneous frontmatter statuses into a consistent 4-tier playability taxonomy. */
export function playabilityTier(item: Pick<Item, "status" | "download" | "release">): PlayabilityTier {
  const s = (item.status || "").trim().toLowerCase();
  if (/\b(?:tech\s*demo|prototype)\b/.test(s)) return TIERS.demo;
  if (/\b(?:very\s+early|early\s+alpha|partial|wip|in\s+development|source\s+only)\b/.test(s)) {
    return TIERS.early;
  }
  if (
    /\b(?:released|playable\s*beta|mostly\s+complete|100%\s*playable|mature\s+alpha)\b/.test(s) ||
    s === "playable" ||
    /^playable\s+v\d/i.test(s)
  ) {
    return TIERS.playable;
  }
  if (/\bplayable\b/.test(s)) return TIERS.alpha;
  return item.download || item.release ? TIERS.alpha : TIERS.early;
}

/** Extract supported OSes from explicit `oses` frontmatter or explicit mentions in copy. */
export function detectOses(
  item: Pick<Item, "oses" | "title" | "desc" | "status" | "tags" | "body">,
): OsId[] {
  const found = new Set<OsId>();
  const add = (os: OsId) => found.add(os);

  if (Array.isArray(item.oses) && item.oses.length) {
    for (const raw of item.oses) {
      const k = raw.toLowerCase().trim();
      if (k === "windows" || k === "win" || k === "win64") add("windows");
      else if (k === "macos" || k === "mac" || k === "osx") add("macos");
      else if (k === "linux" || k === "steam-deck" || k === "steamdeck") add("linux");
      else if (k === "android") add("android");
      else if (k === "web" || k === "browser" || k === "wasm") add("web");
    }
  }

  const hay = `${item.title} ${item.desc} ${item.status || ""} ${(item.tags || []).join(" ")} ${(item.body || "").slice(0, 1400)}`;
  if (/\b(?:windows|win64|win32|mingw|\.exe)\b/i.test(hay)) add("windows");
  if (/\b(?:macos|mac\s*os|apple\s*silicon|m-series\s+macs?|windows\s+and\s+mac|mac\/windows|for\s+mac\b|\.dmg)\b/i.test(hay)) {
    add("macos");
  }
  if (/\b(?:linux|steam\s*deck|appimage|flatpak|ubuntu)\b/i.test(hay)) add("linux");
  if (/\b(?:android|\.apk)\b/i.test(hay)) add("android");
  if (/\b(?:webassembly|wasm|in\s+the\s+browser|browser\s+build)\b/i.test(hay)) add("web");

  const order: OsId[] = ["windows", "macos", "linux", "android", "web"];
  return order.filter((o) => found.has(o));
}

/** Extract OSes from GitHub Release asset filenames (used by Cloudflare Worker Cron). */
export function detectOsesFromAssetNames(names: string[]): OsId[] {
  const found = new Set<OsId>();
  for (const raw of names) {
    const n = raw.toLowerCase();
    if (/(?:win|windows|msvc|mingw|\.exe$|\.msi$)/.test(n)) found.add("windows");
    if (/(?:mac|macos|darwin|osx|arm64-apple|universal-apple|\.dmg$)/.test(n)) found.add("macos");
    if (/(?:linux|appimage|ubuntu|debian|x86_64\.tar|\.deb$)/.test(n)) found.add("linux");
    if (/(?:android|\.apk$)/.test(n)) found.add("android");
    if (/(?:wasm|web\.zip)/.test(n)) found.add("web");
  }
  const order: OsId[] = ["windows", "macos", "linux", "android", "web"];
  return order.filter((o) => found.has(o));
}

/** Detect headline enhancements supported by a game port. */
export function detectFeatures(
  item: Pick<Item, "title" | "desc" | "status" | "tags" | "body">,
): FeatureId[] {
  const hay = `${item.title} ${item.desc} ${item.status || ""} ${(item.tags || []).join(" ")} ${(item.body || "").slice(0, 1800)}`;
  const out: FeatureId[] = [];
  if (/\b(?:widescreen|16:9|ultrawide|21:9|32:9)\b/i.test(hay)) out.push("widescreen");
  if (/\b(?:mod\s*loader|mods?\b|tweaks|custom\s+characters?|hd\s+textures?|retexture)\b/i.test(hay)) {
    out.push("mods");
  }
  if (/\b(?:rewind|save\s*states?|quick\s*saves?)\b/i.test(hay)) out.push("rewind");
  if (/\b(?:mouse\s+aim|mouse\s+look|wasd)\b/i.test(hay)) out.push("mouse");
  if (/\b(?:60\s*fps|120\s*fps|high(?:er)?\s+frame\s*rates?|unlocked\s+frame)\b/i.test(hay)) {
    out.push("fps");
  }
  if (/\b(?:translation|english\s+patch|runtime\s+text)\b/i.test(hay)) out.push("translation");
  return out;
}

export interface DumpRequirement {
  format: string;
  consoleName: string;
  biosNote?: string;
}

const DUMP_MAP: Record<string, DumpRequirement> = {
  playstation: {
    format: ".bin/.cue or .chd PlayStation disc dump",
    consoleName: "PlayStation",
    biosNote: "Some PS1 ports work with bundled OpenBIOS; others ask for your own legally dumped retail BIOS.",
  },
  nes: { format: ".nes cartridge ROM dump", consoleName: "NES" },
  "super-nintendo": { format: ".sfc or .smc cartridge ROM dump", consoleName: "Super Nintendo" },
  "game-boy-advance": { format: ".gba cartridge ROM dump", consoleName: "Game Boy Advance" },
  "game-boy": { format: ".gb or .gbc cartridge ROM dump", consoleName: "Game Boy" },
  "nintendo-ds": { format: ".nds cartridge ROM dump", consoleName: "Nintendo DS" },
  "sega-genesis": { format: ".md or .bin cartridge ROM dump", consoleName: "Sega Genesis" },
  "virtual-boy": { format: ".vb cartridge ROM dump", consoleName: "Virtual Boy" },
  "master-system-game-gear": { format: ".sms or .gg cartridge ROM dump", consoleName: "Master System / Game Gear" },
  "nintendo-64": { format: ".z64 or .n64 cartridge ROM dump", consoleName: "Nintendo 64" },
  xbox: { format: "extracted Xbox game disc files", consoleName: "Xbox" },
  "xbox-360": { format: "extracted Xbox 360 game files", consoleName: "Xbox 360" },
  amiga: { format: ".adf or WHDLoad Amiga disk image", consoleName: "Amiga" },
  "commodore-64": { format: ".prg or .d64 Commodore 64 disk dump", consoleName: "Commodore 64" },
  "cd-i": { format: ".bin/.cue CD-i disc dump", consoleName: "CD-i" },
  "playstation-2": { format: ".iso PlayStation 2 disc dump", consoleName: "PlayStation 2" },
  "playstation-3": { format: "decrypted PlayStation 3 game dump", consoleName: "PlayStation 3" },
  gamecube: { format: ".iso GameCube disc dump", consoleName: "GameCube" },
  dreamcast: { format: ".gdi or .cdi Dreamcast disc dump", consoleName: "Dreamcast" },
  psp: { format: ".iso PSP UMD dump", consoleName: "PSP" },
  wii: { format: "original Wii game WAD or disc files", consoleName: "Wii" },
  "sega-cd": {
    format: ".cue/.bin Sega CD disc image",
    consoleName: "Sega CD",
    biosNote: "Sega CD ports also need your own legally dumped Sega CD BIOS.",
  },
  saturn: {
    format: ".cue/.bin Saturn disc image",
    consoleName: "Saturn",
    biosNote: "Saturn ports also need your own legally dumped Saturn BIOS.",
  },
  "sony-zn-2": {
    format: "original ZN-2 arcade ROM archive",
    consoleName: "Sony ZN-2",
    biosNote: "ZN-2 ports also need the board BIOS and sound firmware from your own boards.",
  },
  "nintendo-switch": { format: "dumped Nintendo Switch game files", consoleName: "Nintendo Switch" },
};

export function dumpRequirementFor(platform?: string, group?: string, kicker?: string): DumpRequirement {
  const key = (platform || group || kicker || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return (
    DUMP_MAP[key] ?? {
      format: "legally dumped original game file",
      consoleName: group || kicker || "original console",
    }
  );
}
