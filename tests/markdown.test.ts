import { describe, expect, it } from "vitest";
import {
  calloutKindFromLabel,
  extractToc,
  parseFenceInfo,
  renderMarkdown,
  stripAppendix,
} from "@/lib/markdown";
import { loadSiteData } from "@/lib/content";

describe("unified build-time markdown renderer", () => {
  it("strips trailing ## Sources and ## Next working notes", () => {
    const md = "Intro\n\n## Features\n\nText\n\n## Sources\n\n- link\n\n## Next pages\n\n- todo";
    expect(stripAppendix(md)).toBe("Intro\n\n## Features\n\nText");
  });

  it("identifies the three callout labels and leaves ordinary quotes untouched", () => {
    expect(calloutKindFromLabel("Note.")).toBe("note");
    expect(calloutKindFromLabel("Warning.")).toBe("warning");
    expect(calloutKindFromLabel("You provide this.")).toBe("provide");
    expect(calloutKindFromLabel("Quoted author.")).toBeNull();

    const { html } = renderMarkdown(
      "> **Note.** Helpful info.\n\n> **Someone** said something.\n",
    );
    expect(html).toContain('class="md-callout md-callout--note"');
    expect(html).toContain("<blockquote>");
  });

  it("renders fenced code figures, scrollable tables, heading anchors, YouTube posters, and inline videos", () => {
    const md = [
      "## Build Steps",
      "",
      "**Lead-in.** Follow carefully.",
      "",
      "```bash file=run.sh",
      "echo '<hi>'",
      "```",
      "",
      "| A | B |",
      "|---|---|",
      "| 1 | 2 |",
      "",
      "![Trailer](https://youtu.be/sbqPnJhb3uk)",
      "",
      "![Clip](./demo.mp4)",
    ].join("\n");

    const { html, headings } = renderMarkdown(md, {
      resolveUrl: (u) => (u === "./demo.mp4" ? "/media/demo-1234.mp4" : u),
    });

    expect(headings).toEqual([{ depth: 2, id: "build-steps", text: "Build Steps" }]);
    expect(html).toContain('id="build-steps"');
    expect(html).toContain('class="md-anchor" href="#build-steps"');
    expect(html).toContain('class="md-leadin"');
    expect(html).toContain('class="md-code"');
    expect(html).toContain("run.sh");
    expect(html).toContain("Shell");
    expect(html).not.toContain("<hi>");
    expect(html).toMatch(/(?:&lt;|&#x3C;)hi(?:&gt;|>)/);
    expect(html).toContain('class="md-table-wrap"');
    expect(html).toContain('data-yt-embed="sbqPnJhb3uk"');
    expect(html).toContain('src="/media/demo-1234.mp4"');
    expect(html).toContain("autoplay");
    expect(html).toContain("loop");
  });

  it("renders /embeds/*.html as a sandboxed, self-sizing iframe and as a link in feeds", () => {
    const md = "![Ecosystem map](/embeds/eco-map.html)\n\n![Not an embed](/embeds/../x.html)";
    const { html } = renderMarkdown(md);
    expect(html).toContain('class="md-figure md-figure--interactive"');
    expect(html).toContain('src="/embeds/eco-map"');
    expect(html).toContain('sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"');
    expect(html).not.toContain("allow-same-origin");
    expect(html).toContain("data-md-interactive");
    expect(html).toContain('title="Ecosystem map"');
    expect(html).toContain('<span class="md-figcaption">Ecosystem map</span>');
    expect(html).not.toContain('src="/embeds/../x"');

    const feed = renderMarkdown(md, { baseUrl: "https://example.com" }).html;
    expect(feed).toContain('<a href="https://example.com/embeds/eco-map">Ecosystem map</a>');
    expect(feed).not.toContain("<iframe");
  });

  it("parses fence info cleanly", () => {
    expect(parseFenceInfo(["language-ts"], 'file="src/app.ts"')).toEqual({
      lang: "ts",
      label: "TypeScript",
      file: "src/app.ts",
    });
  });

  it("guarantees exact heading ID parity between renderMarkdown() and extractToc() across real docs", () => {
    const data = loadSiteData();
    for (const doc of data.docs) {
      expect(extractToc(doc.body), doc.slug).toEqual(doc.headings);
    }
  });
});
