import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { loadSiteData } from "@/lib/content";
import {
  detectFeatures,
  detectOses,
  detectOsesFromAssetNames,
  dumpRequirementFor,
  playabilityTier,
} from "@/lib/catalogMeta";
import { renderAtom, renderJsonFeed, renderRss } from "@/lib/feeds";
import {
  absolutizeDocsMarkdown,
  renderDocsIndexMd,
  renderDocsPageMd,
  renderLlmsFullTxt,
  renderLlmsTxt,
  renderRobotsTxt,
  renderSitemapXml,
} from "@/lib/agentSurfaces";
import { contentProblem, embedReferences, homeJsonReferencesSlug } from "../scripts/cms-validate.mjs";

const data = loadSiteData();

describe("site content corpus", () => {
  it("loads all four collections and excludes drafts from published lists", () => {
    expect(data.hardware.length).toBeGreaterThan(5);
    expect(data.games.length).toBeGreaterThan(50);
    expect(data.blogs.length).toBeGreaterThan(20);
    expect(data.docs.length).toBeGreaterThan(30);

    for (const item of [...data.hardware, ...data.games, ...data.blogs, ...data.docs]) {
      expect(item.draft).not.toBe(true);
    }
  });

  it("maps every game platform to an existing hardware page and assigns every game a console group and real playability status", () => {
    const platforms = new Set(data.hardware.map((h) => h.slug));
    for (const g of data.games) {
      if (g.platform) expect(platforms.has(g.platform), `game ${g.slug} -> ${g.platform}`).toBe(true);
      expect(Boolean(g.platform || g.group), `game ${g.slug} has platform or group`).toBe(true);
      expect((g.status || "").toLowerCase()).not.toBe("community submission");
    }
  });

  it("derives playability tiers, OS badges, features, and dump formats cleanly", () => {
    expect(playabilityTier({ status: "Released" }).id).toBe("playable");
    expect(playabilityTier({ status: "Playable alpha", download: "https://example.com" }).id).toBe("alpha");
    expect(playabilityTier({ status: "Early alpha" }).id).toBe("early");
    expect(playabilityTier({ status: "Tech demo" }).id).toBe("demo");

    expect(
      detectOsesFromAssetNames([
        "Tomba-v1.0.1-windows-x64.zip",
        "Tomba-v1.0.1-macos-arm64.dmg",
        "Tomba-v1.0.1-linux-x86_64.AppImage",
      ]),
    ).toEqual(["windows", "macos", "linux"]);

    expect(
      detectOses({
        title: "Demo",
        desc: "Runs on Windows and macOS",
        tags: [],
        body: "",
        oses: ["linux"],
      }),
    ).toEqual(["windows", "macos", "linux"]);

    expect(
      detectFeatures({
        title: "Tomba!",
        desc: "Adaptive widescreen, save states, rewind, and mod loader",
        tags: [],
        body: "",
      }),
    ).toEqual(["widescreen", "mods", "rewind"]);

    expect(dumpRequirementFor("playstation").format).toContain(".bin/.cue");
  });

  it("sorts blog posts newest-first", () => {
    const dates = data.blogs.map((b) => b.date || `${b.year || "0000"}-01-01`);
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i - 1] >= dates[i], `blog order at ${i}: ${dates[i - 1]} vs ${dates[i]}`).toBe(true);
    }
  });

  it("passes scripts/cms-validate.mjs on every markdown page in data/", () => {
    for (const item of data.allItems) {
      const folder = path.join(data.root, item.folder);
      const siblings = fs
        .readdirSync(folder, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name !== "index.md")
        .map((e) => e.name);
      const raw = fs.readFileSync(path.join(data.root, item.sourcePath), "utf8");
      expect(contentProblem(raw, siblings, { requireTitle: true }), item.sourcePath).toBeNull();
    }
  });

  it("finds interactive embed references, and every referenced embed is committed", () => {
    const raw = [
      "---",
      'title: "T"',
      "---",
      "![Map](/embeds/eco-map.html)",
      "",
      "![Bad](/embeds/../secret.html)",
      "",
      "![Photo](./shot.webp)",
    ].join("\n");
    expect(embedReferences(raw)).toEqual([
      { name: "eco-map.html", valid: true },
      { name: "../secret.html", valid: false },
    ]);

    for (const item of data.allItems) {
      const raw = fs.readFileSync(path.join(data.root, item.sourcePath), "utf8");
      for (const embed of embedReferences(raw)) {
        expect(embed.valid, `${item.sourcePath}: ${embed.name}`).toBe(true);
        expect(
          fs.existsSync(path.join(data.root, "public", "embeds", embed.name)),
          `${item.sourcePath}: public/embeds/${embed.name}`,
        ).toBe(true);
      }
    }
  });

  it("detects home.json references including bare featured slugs", () => {
    const homeRaw = fs.readFileSync(path.join(data.root, "data/home.json"), "utf8");
    expect(homeJsonReferencesSlug(homeRaw, "game", "minish-cap")).toBe(true);
    expect(homeJsonReferencesSlug(homeRaw, "blog", "building-enhancing-recomps")).toBe(true);
    expect(homeJsonReferencesSlug(homeRaw, "game", "nonexistent-slug")).toBe(false);
  });

  it("validates local heroVideos assets in frontmatter", () => {
    const raw = [
      "---",
      'title: "Dual Video Post"',
      'cover: "./cover.webp"',
      "heroVideos:",
      '  - src: "./a.mp4"',
      '    caption: "Clip A"',
      '  - "./b.mp4"',
      "---",
      "Body text.",
    ].join("\n");
    expect(contentProblem(raw, ["cover.webp", "a.mp4", "b.mp4"], { requireTitle: true })).toBeNull();
    expect(contentProblem(raw, ["cover.webp", "a.mp4"], { requireTitle: true })).toContain("b.mp4");
  });
});

describe("feeds and machine-readable agent surfaces", () => {
  it("emits valid RSS, Atom, and JSON feeds without double-escaping or drafts", () => {
    const rss = renderRss(data);
    const atom = renderAtom(data);
    const feedJson = JSON.parse(renderJsonFeed(data)) as { items: { url: string }[] };

    expect(rss).toContain("<rss version=\"2.0\"");
    expect(rss).not.toContain("&amp;amp;");
    expect(atom).toContain("<feed xmlns=\"http://www.w3.org/2005/Atom\">");
    expect(feedJson.items.length).toBeGreaterThan(20);

    const draftSlugs = data.allItems.filter((i) => i.draft).map((i) => i.slug);
    for (const slug of draftSlugs) {
      expect(rss).not.toContain(`/blog/${slug}`);
      expect(atom).not.toContain(`/blog/${slug}`);
    }
  });

  it("emits llms.txt, llms-full.txt, docs.md, robots.txt, and sitemap.xml without drafts", () => {
    const llms = renderLlmsTxt(data);
    const full = renderLlmsFullTxt(data);
    const indexMd = renderDocsIndexMd(data);
    const robots = renderRobotsTxt();
    const sitemap = renderSitemapXml(data);

    expect(llms).toContain("# Retro Porting Toolkit");
    expect(llms).toContain(".md)");
    expect(full).toContain("---");
    expect(indexMd).toContain("llms.txt");
    expect(robots).toContain("Sitemap: https://retroportingtoolkit.com/sitemap.xml");
    expect(robots).toContain("llms.txt");
    expect(sitemap).toContain("<urlset");
    expect(sitemap).not.toContain("/admin");

    for (const draft of data.allItems.filter((i) => i.draft)) {
      expect(llms).not.toContain(`/docs/${draft.slug}.md`);
      expect(full).not.toContain(`Source: https://retroportingtoolkit.com/docs/${draft.slug}`);
      expect(sitemap).not.toContain(`/${draft.slug}<`);
    }

    const slugs = new Set(data.docs.map((d) => d.slug));
    const sample = renderDocsPageMd(data.docs[0], slugs);
    expect(sample).toContain(`# ${data.docs[0].title}`);
    expect(absolutizeDocsMarkdown("See [Start](/docs/start)", slugs)).toBe(
      "See [Start](https://retroportingtoolkit.com/docs/start.md)",
    );
  });
});
