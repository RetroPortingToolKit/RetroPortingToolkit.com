import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import { toString as hastToString } from "hast-util-to-string";
import GithubSlugger from "github-slugger";
import type { Element, ElementContent, Properties, Root } from "hast";
import type { TocHeading } from "./types";

export type CalloutKind = "note" | "warning" | "provide";

const CALLOUT_LABELS: Record<string, CalloutKind> = {
  note: "note",
  warning: "warning",
  "you provide this": "provide",
};

const LANG_LABEL: Record<string, string> = {
  sh: "Shell",
  bash: "Shell",
  zsh: "Shell",
  shell: "Shell",
  console: "Shell",
  js: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  ts: "TypeScript",
  tsx: "TSX",
  jsx: "JSX",
  json: "JSON",
  jsonc: "JSON",
  yaml: "YAML",
  yml: "YAML",
  toml: "TOML",
  md: "Markdown",
  markdown: "Markdown",
  c: "C",
  h: "C",
  cpp: "C++",
  cxx: "C++",
  cc: "C++",
  hpp: "C++",
  cmake: "CMake",
  rs: "Rust",
  rust: "Rust",
  py: "Python",
  python: "Python",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  xml: "XML",
  diff: "Diff",
  asm: "Assembly",
  mips: "MIPS",
  text: "Text",
  txt: "Text",
};

const VIDEO_EXT_RE = /\.(webm|mp4|mov|m4v)(\?|#|$)/i;
const YOUTUBE_RE =
  /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export function youtubeId(url: string | undefined): string | null {
  if (!url) return null;
  return url.match(YOUTUBE_RE)?.[1] ?? null;
}

export function youtubeEmbedUrl(url: string | undefined): string | null {
  const id = youtubeId(url);
  return id
    ? `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1`
    : null;
}

export function youtubeThumb(url: string | undefined): string | null {
  const id = youtubeId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

export function isVideoUrl(url: string | undefined): boolean {
  return !!url && VIDEO_EXT_RE.test(url);
}

/** An interactive figure: a self-contained page committed under public/embeds/,
    referenced as `![caption](/embeds/name.html)`. Returns the served address
    (the Worker drops `.html`), or null for anything else. */
const EMBED_RE = /^\/embeds\/([A-Za-z0-9][A-Za-z0-9._-]*)\.html$/;
export function interactiveEmbedPath(url: string | undefined): string | null {
  const name = url?.trim().match(EMBED_RE)?.[1];
  return name ? `/embeds/${name}` : null;
}

/** Strip trailing working notes ("## Sources" / "## Next") that stay in git
    for editors but should never leak to readers, feeds, search, or llms.txt. */
export function stripAppendix(md: string): string {
  return md
    .replace(
      /\n## Sources?\r?\n[\s\S]*?(?=\n## Next(?: pages?| questions?)?:?\r?\n|\s*$)/i,
      "",
    )
    .replace(/\n## Next(?: pages?| questions?)?:?\r?\n[\s\S]*$/i, "")
    .trim();
}

export function calloutKindFromLabel(label: string): CalloutKind | null {
  const normalized = label.trim().replace(/[.:!]+$/, "").toLowerCase();
  return CALLOUT_LABELS[normalized] ?? null;
}

export function parseFenceInfo(
  className: unknown,
  meta: unknown,
): { lang: string; label: string; file: string } {
  const classes = Array.isArray(className)
    ? className.map(String)
    : typeof className === "string"
      ? className.split(/\s+/)
      : [];
  const rawLang =
    classes
      .find((c) => c.startsWith("language-"))
      ?.slice("language-".length)
      .toLowerCase() ?? "";
  const metaStr = typeof meta === "string" ? meta.trim() : "";
  const fileMatch =
    metaStr.match(/(?:file|title)=["']([^"']+)["']/) ??
    metaStr.match(/(?:file|title)=(\S+)/);
  const file = fileMatch?.[1] ?? (metaStr && !metaStr.includes("=") ? metaStr : "");
  const label = LANG_LABEL[rawLang] ?? (rawLang ? rawLang.toUpperCase() : "");
  return { lang: rawLang, label, file };
}

function el(
  tagName: string,
  properties: Properties,
  children: ElementContent[] = [],
): Element {
  return { type: "element", tagName, properties, children };
}

function calloutKindOf(node: Element): CalloutKind | null {
  const firstP = node.children.find(
    (c): c is Element => c.type === "element" && c.tagName === "p",
  );
  if (!firstP) return null;
  const lead = firstP.children[0];
  if (!lead || lead.type !== "element" || lead.tagName !== "strong") return null;
  return calloutKindFromLabel(hastToString(lead));
}

function playSvg(): Element {
  return el(
    "svg",
    { viewBox: "0 0 24 24", width: "52", height: "52", fill: "none", ariaHidden: "true" },
    [
      el("circle", { cx: "12", cy: "12", r: "11", fill: "rgba(0,0,0,0.55)" }),
      el("path", { d: "M9.8 7.5v9l7-4.5z", fill: "#fff" }),
    ],
  );
}

export interface RenderedMarkdown {
  html: string;
  headings: TocHeading[];
}

export interface RenderMarkdownOptions {
  resolveUrl?: (url: string) => string;
  /** Absolutize root-relative links (used for RSS/Atom/JSON feeds). */
  baseUrl?: string;
}

/** Single build-time Markdown -> HTML + TOC renderer used by pages AND feeds. */
export function renderMarkdown(
  source: string,
  options: RenderMarkdownOptions = {},
): RenderedMarkdown {
  const headings: TocHeading[] = [];
  const { resolveUrl, baseUrl } = options;

  const transformUrl = (raw: string): string => {
    const resolved = resolveUrl ? resolveUrl(raw) : raw;
    if (baseUrl && resolved.startsWith("/")) return `${baseUrl}${resolved}`;
    return resolved;
  };

  function visitNode(node: ElementContent): ElementContent {
    if (node.type !== "element") return node;

    // 1. Headings h2/h3/h4 -> record TOC (h2/h3) & append permalink anchor
    if (node.tagName === "h2" || node.tagName === "h3" || node.tagName === "h4") {
      node.children = node.children.map(visitNode);
      const id = typeof node.properties?.id === "string" ? node.properties.id : "";
      const text = hastToString(node).trim();
      if (id && (node.tagName === "h2" || node.tagName === "h3")) {
        headings.push({
          depth: node.tagName === "h2" ? 2 : 3,
          id,
          text,
        });
      }
      node.properties = { ...node.properties, className: ["md-heading"] };
      if (id && !baseUrl) {
        node.children.push(
          el(
            "a",
            {
              className: ["md-anchor"],
              href: `#${id}`,
              ariaLabel: `Link to ${text || "this section"}`,
            },
            [el("span", { ariaHidden: "true" }, [{ type: "text", value: "#" }])],
          ),
        );
      }
      return node;
    }

    // 2. Fenced code block <pre><code> -> <figure class="md-code">
    if (node.tagName === "pre") {
      const code = node.children.find(
        (c): c is Element => c.type === "element" && c.tagName === "code",
      );
      if (!code) {
        node.properties = { ...node.properties, className: ["md-code-pre"] };
        return node;
      }
      const meta = (code.data as { meta?: string } | undefined)?.meta;
      const info = parseFenceInfo(code.properties?.className, meta);
      node.properties = { ...node.properties, className: ["md-code-pre"] };
      if (baseUrl) return node; // Clean <pre><code> inside RSS/Atom feeds

      const headChildren: ElementContent[] = [];
      if (info.file) {
        headChildren.push(
          el("span", { className: ["md-code-file"] }, [{ type: "text", value: info.file }]),
        );
      }
      if (info.label) {
        headChildren.push(
          el("span", { className: ["md-code-lang"] }, [{ type: "text", value: info.label }]),
        );
      }
      headChildren.push(
        el(
          "button",
          {
            type: "button",
            className: ["md-code-copy"],
            dataCodeCopy: "true",
            ariaLabel: "Copy code",
          },
          [el("span", { className: ["md-code-copy-label"] }, [{ type: "text", value: "Copy" }])],
        ),
      );
      return el("figure", { className: ["md-code"] }, [
        el("figcaption", { className: ["md-code-head"] }, headChildren),
        node,
      ]);
    }

    // 3. Table -> scrollable wrapper
    if (node.tagName === "table") {
      node.children = node.children.map(visitNode);
      if (baseUrl) return node;
      node.properties = { ...node.properties, className: ["md-table"] };
      return el("div", { className: ["md-table-wrap"], tabIndex: 0 }, [node]);
    }

    // 4. Callout blockquote
    if (node.tagName === "blockquote") {
      const kind = calloutKindOf(node);
      node.children = node.children.map(visitNode);
      if (kind && !baseUrl) {
        return el(
          "div",
          {
            className: ["md-callout", `md-callout--${kind}`],
            dataCallout: kind,
            role: "note",
          },
          node.children,
        );
      }
      return node;
    }

    // 5. Paragraph starting with <strong> gets .md-leadin
    if (node.tagName === "p") {
      node.children = node.children.map(visitNode);
      const first = node.children[0];
      if (first && first.type === "element" && first.tagName === "strong") {
        node.properties = { ...node.properties, className: ["md-leadin"] };
      }
      return node;
    }

    // 6. Links
    if (node.tagName === "a") {
      node.children = node.children.map(visitNode);
      const href = typeof node.properties?.href === "string" ? node.properties.href : "";
      const nextHref = transformUrl(href);
      const props: Properties = { ...node.properties, href: nextHref };
      if (/^https?:\/\//i.test(nextHref) && (!baseUrl || !nextHref.startsWith(baseUrl))) {
        props.target = "_blank";
        props.rel = ["noopener", "noreferrer"];
      }
      node.properties = props;
      return node;
    }

    // 7. Images -> figure, YouTube click-to-play poster, inline video, or interactive embed
    if (node.tagName === "img") {
      const rawSrc = typeof node.properties?.src === "string" ? node.properties.src : "";
      const alt = typeof node.properties?.alt === "string" ? node.properties.alt : "";
      const yt = youtubeId(rawSrc);
      if (yt) {
        if (baseUrl) {
          return el("a", { href: `https://www.youtube.com/watch?v=${yt}` }, [
            { type: "text", value: alt || "Watch on YouTube" },
          ]);
        }
        const figChildren: ElementContent[] = [
          el(
            "button",
            {
              type: "button",
              className: ["md-embed", "md-embed--poster"],
              dataYtEmbed: yt,
              dataYtTitle: alt || "Video",
              ariaLabel: `Play video: ${alt || "Video"}`,
            },
            [
              el("img", {
                src: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`,
                alt: "",
                loading: "lazy",
                decoding: "async",
              }),
              el("span", { className: ["media-card-play"], ariaHidden: "true" }, [playSvg()]),
            ],
          ),
        ];
        if (alt) {
          figChildren.push(
            el("span", { className: ["md-figcaption"] }, [{ type: "text", value: alt }]),
          );
        }
        return el("span", { className: ["md-figure"] }, figChildren);
      }

      const embed = interactiveEmbedPath(rawSrc);
      if (embed) {
        if (baseUrl) {
          return el("a", { href: `${baseUrl}${embed}` }, [
            { type: "text", value: alt || "Open the interactive figure" },
          ]);
        }
        // Sandboxed without allow-same-origin: the embed runs scripts in an
        // opaque origin, so it cannot touch the site's cookies, storage or DOM.
        // It reports its height with postMessage (see client.ts).
        const figChildren: ElementContent[] = [
          el("span", { className: ["md-interactive"] }, [
            el("iframe", {
              src: embed,
              title: alt || "Interactive figure",
              loading: "lazy",
              sandbox: ["allow-scripts", "allow-popups", "allow-popups-to-escape-sandbox"],
              referrerPolicy: "no-referrer",
              dataMdInteractive: "",
            }),
          ]),
        ];
        if (alt) {
          figChildren.push(
            el("span", { className: ["md-figcaption"] }, [{ type: "text", value: alt }]),
          );
        }
        return el("span", { className: ["md-figure", "md-figure--interactive"] }, figChildren);
      }

      const src = transformUrl(rawSrc);
      if (isVideoUrl(src)) {
        const figChildren: ElementContent[] = [
          el("video", {
            className: ["md-inline-video"],
            src,
            controls: true,
            autoPlay: true,
            loop: true,
            muted: true,
            playsInline: true,
            preload: "metadata",
            ariaLabel: alt || "Video",
          }),
        ];
        if (alt) {
          figChildren.push(
            el("span", { className: ["md-figcaption"] }, [{ type: "text", value: alt }]),
          );
        }
        return el("span", { className: ["md-figure"] }, figChildren);
      }

      const imgEl = el("img", {
        src,
        alt,
        loading: "lazy",
        decoding: "async",
      });
      if (baseUrl) return imgEl;
      const figChildren: ElementContent[] = [imgEl];
      if (alt) {
        figChildren.push(
          el("span", { className: ["md-figcaption"] }, [{ type: "text", value: alt }]),
        );
      }
      return el("span", { className: ["md-figure"] }, figChildren);
    }

    node.children = node.children.map(visitNode);
    return node;
  }

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(() => (tree: Root) => {
      tree.children = tree.children.map((child) =>
        child.type === "element" ? visitNode(child) : child,
      );
    })
    .use(rehypeStringify);

  const html = String(processor.processSync(source));
  return { html, headings };
}

/** Extract heading list with exact github-slugger IDs without HTML serialization. */
export function extractToc(source: string): TocHeading[] {
  const slugger = new GithubSlugger();
  const tree = unified().use(remarkParse).use(remarkGfm).use(remarkRehype).runSync(
    unified().use(remarkParse).use(remarkGfm).parse(source),
  ) as Root;
  const out: TocHeading[] = [];
  for (const node of tree.children) {
    if (node.type !== "element") continue;
    if (node.tagName === "h1" || node.tagName === "h2" || node.tagName === "h3" || node.tagName === "h4") {
      const text = hastToString(node).trim();
      const id = slugger.slug(text);
      if (node.tagName === "h2" || node.tagName === "h3") {
        out.push({ depth: node.tagName === "h2" ? 2 : 3, id, text });
      }
    }
  }
  return out;
}

/** Strip Markdown syntax into clean plain text for search indexing & reading time. */
export function markdownToPlainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function readingTimeMin(md: string): number {
  const words = markdownToPlainText(md).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
