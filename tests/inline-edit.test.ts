import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import yaml from "js-yaml";
import { renderMarkdown } from "../src/lib/markdown";
import {
  domToMarkdown,
  extractMarkdownMediaUrls,
  type DomNodeLike,
} from "../src/lib/domToMarkdown";
import { contentProblem, splitFrontmatterRaw } from "../scripts/cms-validate.mjs";

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

function decodeEntities(s: string): string {
  return s
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&#x27;", "'")
    .replaceAll("&#x26;", "&");
}

interface FakeEl extends DomNodeLike {
  attrs: Record<string, string>;
  children: DomNodeLike[];
}

/** Minimal HTML -> DomNodeLike parser for testing domToMarkdown against real rendered Astro HTML. */
function parseHtml(html: string): FakeEl {
  const makeEl = (tag: string, attrs: Record<string, string> = {}): FakeEl => {
    const children: DomNodeLike[] = [];
    const el: FakeEl = {
      nodeType: 1,
      nodeName: tag.toUpperCase(),
      attrs,
      children,
      childNodes: children,
      get textContent() {
        return children.map((c) => c.textContent || "").join("");
      },
      getAttribute: (name: string) => (name in attrs ? attrs[name] : null),
    };
    return el;
  };

  const root = makeEl("div");
  const stack: FakeEl[] = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(html)) !== null) {
    const parent = stack[stack.length - 1];
    if (m[5] !== undefined) {
      const txt = decodeEntities(m[5]);
      parent.children.push({ nodeType: 3, nodeName: "#text", textContent: txt, childNodes: [] });
      continue;
    }
    const closing = Boolean(m[1]);
    const tag = m[2].toLowerCase();
    const rawAttrs = m[3] || "";
    const selfClose = Boolean(m[4]) || VOID_TAGS.has(tag);

    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].nodeName.toLowerCase() === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const attrs: Record<string, string> = {};
    const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(rawAttrs)) !== null) {
      attrs[am[1].toLowerCase()] = decodeEntities(am[2] ?? am[3] ?? am[4] ?? "");
    }
    const el = makeEl(tag, attrs);
    parent.children.push(el);
    if (!selfClose) stack.push(el);
  }
  return root;
}

describe("true in-place WYSIWYG DOM -> Markdown serializer", () => {
  it("roundtrips the real Ridge Racer & WipEout Forever post cleanly without losing media or formatting", () => {
    const postPath = resolve(
      process.cwd(),
      "data/blog/45_ridge-racer-forever-and-wipeout-forever/index.md",
    );
    const raw = readFileSync(postPath, "utf8");
    const { frontmatter, body } = splitFrontmatterRaw(raw);
    const { byBase, ordered } = extractMarkdownMediaUrls(body);

    // Simulate Astro's build-time hashed `/media/<name>-<10hex>.<ext>` asset URLs
    const { html } = renderMarkdown(body, {
      resolveUrl: (u) => {
        if (u.startsWith("./")) {
          const file = u.slice(2);
          const hashed = file.replace(/(\.[a-z0-9]+)$/i, "-abcdef1234$1");
          return `/media/${hashed}`;
        }
        return u;
      },
    });

    const dom = parseHtml(html);
    const roundtrippedBody = domToMarkdown(dom, { origByBase: byBase });

    // Every single inline relative ./media asset must survive intact
    const afterMedia = extractMarkdownMediaUrls(roundtrippedBody);
    expect(afterMedia.ordered).toEqual(ordered);

    // No leaked `#` heading anchor suffixes
    expect(roundtrippedBody).not.toMatch(/^##+ .*#$/m);
    expect(roundtrippedBody).toContain("## Ridge Racer Forever");
    expect(roundtrippedBody).toContain("### World Tour, Championship Cups, and new modes");
    expect(roundtrippedBody).toContain("## WipEout Forever");
    expect(roundtrippedBody).toContain("## Credits and preservation scene");
    expect(roundtrippedBody).toContain("> **Coming soon:**");
    expect(roundtrippedBody).toContain("![Ridge Racer (PS1, 1994)");
    expect(roundtrippedBody).toContain("](./rrf-rr1.mp4)");
    expect(roundtrippedBody).toContain("](./wo-grid-campaign.mp4)");
    expect(roundtrippedBody).toContain("](./wo-hud-fonts.webp)");
    expect(roundtrippedBody).toContain("[FURIA-LWP](https://github.com/FURIA-dev/FURIA-LWP)");

    // Full rebuilt document passes CMS validator cleanly
    const fmYaml = yaml.dump(frontmatter, { lineWidth: 120, noRefs: true }).trimEnd();
    const rebuilt = `---\n${fmYaml}\n---\n\n${roundtrippedBody}\n`;
    expect(contentProblem("blog", rebuilt)).toBeNull();
  });

  it("serializes headings, lists, blockquotes, tables, and fenced code blocks cleanly", () => {
    const sample = [
      "## Overview",
      "",
      "A paragraph with **bold**, *italic*, `code`, and a [link](https://example.com).",
      "",
      "> **Note:** Stay crisp.",
      "",
      "- First item",
      "- Second **item**",
      "",
      "| Game | Year |",
      "| --- | --- |",
      "| Ridge Racer | 1994 |",
      "| WipEout | 1995 |",
      "",
      "```sh",
      "echo hello",
      "```",
    ].join("\n");

    const { html } = renderMarkdown(sample);
    const out = domToMarkdown(parseHtml(html));

    expect(out).toContain("## Overview");
    expect(out).toContain("A paragraph with **bold**, *italic*, `code`, and a [link](https://example.com).");
    expect(out).toContain("> **Note:** Stay crisp.");
    expect(out).toContain("- First item\n- Second **item**");
    expect(out).toContain("| Game | Year |\n| --- | --- |\n| Ridge Racer | 1994 |\n| WipEout | 1995 |");
    expect(out).toContain("```sh\necho hello\n```");
  });
});
