import { describe, expect, it } from "vitest";
import { isNewsRelease, pickRelease, releaseDecision } from "../scripts/release-rank.mjs";
import { parseDiff } from "../scripts/github-web.mjs";
import { changeReport, pageChanges } from "../scripts/site-changes.mjs";
import {
  buildKnowledgeIndex,
  containsSensitiveContent,
  fallbackAnswer,
  retrieveRelevantPages,
} from "../bot/qa.mjs";

describe("release ranking, Atom/diff helpers & site-change reports", () => {
  it("picks highest stable release and prevents downgrades", () => {
    const releases = [
      { tag: "v1.0.0-rc1", url: "https://github.com/a/b/releases/tag/v1.0.0-rc1" },
      { tag: "v1.2.0", url: "https://github.com/a/b/releases/tag/v1.2.0" },
      { tag: "v1.1.5", url: "https://github.com/a/b/releases/tag/v1.1.5" },
    ];
    const picked = pickRelease(releases);
    expect(picked?.tag).toBe("v1.2.0");

    expect(
      releaseDecision({
        recorded: "v1.1.5",
        recordedUrl: "https://github.com/a/b/releases/tag/v1.1.5",
        pick: picked,
        feedTags: releases.map((r) => r.tag),
      }),
    ).toBe("write");

    expect(
      releaseDecision({
        recorded: "v2.0.0",
        recordedUrl: "https://github.com/a/b/releases/tag/v2.0.0",
        pick: picked,
        feedTags: releases.map((r) => r.tag),
      }),
    ).not.toBe("write");

    expect(isNewsRelease({ tag: "v1.1.5" }, { tag: "v1.2.0" })).toBe(true);
    expect(isNewsRelease({ tag: "v1.2.0" }, { tag: "v1.1.5" })).toBe(false);
  });

  it("summarizes reader-visible diff changes and ignores code-only commits", () => {
    const diff = [
      "diff --git a/src/lib/site.ts b/src/lib/site.ts",
      "--- a/src/lib/site.ts",
      "+++ b/src/lib/site.ts",
      "@@ -1 +1 @@",
      "-a",
      "+b",
      "diff --git a/data/games/99_demo/index.md b/data/games/99_demo/index.md",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/data/games/99_demo/index.md",
      "@@ -0,0 +1,4 @@",
      "+---",
      '+title: "Demo Game"',
      "+---",
      "+Hello.",
    ].join("\n");

    const files = parseDiff(diff);
    const pages = pageChanges(files);
    expect(pages.length).toBe(1);
    const report = changeReport(pages, { siteUrl: "https://retroportingtoolkit.com" });
    expect(report).toContain("New game page: demo");
    expect(report).toContain("https://retroportingtoolkit.com/games/demo");
  });
});

describe("slim Discord bot Q&A index & safety filters", () => {
  it("indexes published pages without drafts or repo secrets and answers via fallback", () => {
    const pages = buildKnowledgeIndex(process.cwd());
    expect(pages.length).toBeGreaterThan(150);
    expect(pages.some((p) => p.title.includes("AGENTS.md"))).toBe(false);

    const hits = retrieveRelevantPages(pages, "Tomba rewind save states") as { slug: string }[];
    expect(hits.some((h) => h.slug === "tomba")).toBe(true);

    const reply = fallbackAnswer(pages, "Tomba PSXRecomp");
    expect(reply).toContain("https://retroportingtoolkit.com/games/tomba");
  });

  it("catches credentials and local macOS paths in sensitive content filter", () => {
    expect(containsSensitiveContent("Check /Users/shokunin/dev/secret")).toBe(true);
    expect(containsSensitiveContent("Token ghp_abcdefghijklmnopqrstuvwxyz123456")).toBe(true);
    expect(containsSensitiveContent("Tomba! v1.0.1 is live at https://retroportingtoolkit.com/games/tomba")).toBe(false);
  });
});
