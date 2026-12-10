import { describe, expect, it } from "vitest";
import { loadSiteData } from "@/lib/content";
import { buildSearchIndex, searchEntries } from "@/lib/search";
import type { SearchEntry } from "@/lib/types";

describe("site search", () => {
  const fixtures: SearchEntry[] = [
    {
      kind: "game",
      path: "/games/tomba",
      title: "Tomba!",
      subtitle: "PSXRecomp flagship port with rewind",
      section: "PlayStation",
      tags: ["Widescreen", "Rewind"],
      text: "Tomba! runs natively using PSXRecomp with save states and rewind.",
    },
    {
      kind: "docs",
      path: "/docs/start/quickstart",
      title: "Quickstart",
      subtitle: "Build your first port",
      section: "Start here",
      tags: ["setup"],
      headings: [
        { id: "install-tools", text: "Install tools" },
        { id: "rewind-support", text: "Rewind support" },
      ],
      text: "Step by step guide to building a native recompilation.",
    },
  ];

  it("ranks exact titles first and deep-links matching docs headings", () => {
    const exact = searchEntries(fixtures, "tomba!");
    expect(exact[0]?.href).toBe("/games/tomba");

    const heading = searchEntries(fixtures, "install tools");
    expect(heading[0]?.href).toBe("/docs/start/quickstart#install-tools");
    expect(heading[0]?.heading).toBe("Install tools");
  });

  it("requires all query terms to match", () => {
    expect(searchEntries(fixtures, "tomba nonexistent")).toEqual([]);
    expect(searchEntries(fixtures, "tomba rewind").length).toBe(1);
  });

  it("builds a draft-free index with unique paths over the real corpus", () => {
    const data = loadSiteData();
    const index = buildSearchIndex(data);
    expect(index.length).toBeGreaterThan(150);
    const paths = index.map((e) => e.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const draft of data.allItems.filter((i) => i.draft)) {
      expect(paths).not.toContain(`/${draft.kind === "game" ? "games" : draft.kind}/${draft.slug}`);
    }
  });
});
