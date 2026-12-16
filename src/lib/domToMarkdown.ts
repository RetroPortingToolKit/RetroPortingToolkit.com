// Pure, zero-dependency DOM -> Markdown serializer for true in-place live editing.
// Works on real browser DOM nodes and on lightweight NodeLike trees in unit tests.

export interface DomNodeLike {
  nodeType: number; // 1 = Element, 3 = Text
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<DomNodeLike>;
  getAttribute?: (name: string) => string | null;
  dataset?: Record<string, string | undefined>;
}

export interface DomToMarkdownOptions {
  origByBase?: Map<string, string>;
}

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

function tagOf(node: DomNodeLike): string {
  return node.nodeName.toLowerCase();
}

function attrOf(node: DomNodeLike, name: string): string {
  return node.getAttribute?.(name) ?? "";
}

function hasClass(node: DomNodeLike, cls: string): boolean {
  const c = attrOf(node, "class");
  return c ? c.split(/\s+/).includes(cls) : false;
}

function childrenOf(node: DomNodeLike): DomNodeLike[] {
  const out: DomNodeLike[] = [];
  for (let i = 0; i < node.childNodes.length; i++) out.push(node.childNodes[i]);
  return out;
}

function findFirst(node: DomNodeLike, pred: (n: DomNodeLike) => boolean): DomNodeLike | null {
  for (const ch of childrenOf(node)) {
    if (ch.nodeType === ELEMENT_NODE) {
      if (pred(ch)) return ch;
      const nested = findFirst(ch, pred);
      if (nested) return nested;
    }
  }
  return null;
}

/** Extract all markdown image/video URLs (`![alt](url)`) in document order. */
export function extractMarkdownMediaUrls(md: string): {
  ordered: string[];
  byBase: Map<string, string>;
} {
  const ordered: string[] = [];
  const byBase = new Map<string, string>();
  const re = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    const url = m[1];
    ordered.push(url);
    const base = url.split("/").pop()?.split(/[?#]/)[0] || "";
    if (base && !byBase.has(base)) byBase.set(base, url);
  }
  return { ordered, byBase };
}

/** Extract fenced code block info strings (e.g. `sh`, `ts file=foo.ts`) in order. */
export function extractMarkdownFences(md: string): string[] {
  const out: string[] = [];
  const re = /^```([^\r\n]*)\r?\n[\s\S]*?^```/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    out.push(m[1].trim());
  }
  return out;
}

/** Map a built `/media/<name>-<hash>.<ext>` URL back to its original markdown `./<name>.<ext>` path. */
export function unhashMediaUrl(src: string, origByBase?: Map<string, string>): string {
  if (!src) return src;
  const file = src.split("/").pop()?.split(/[?#]/)[0] || "";
  if (origByBase?.has(file)) return origByBase.get(file)!;
  const unhashed = file.replace(/-[0-9a-f]{8,16}(\.[a-z0-9]+)$/i, "$1");
  if (origByBase?.has(unhashed)) return origByBase.get(unhashed)!;
  if (src.startsWith("/media/") && unhashed !== file) return `./${unhashed}`;
  return src;
}

function cleanText(s: string): string {
  return s.replace(/\u00a0/g, " ");
}

function normalizeInlineWhitespace(s: string): string {
  return cleanText(s).replace(/[ \t]+\n/g, "\n");
}

function figureToMarkdown(fig: DomNodeLike, opts: DomToMarkdownOptions): string {
  const explicitSrc = fig.dataset?.mdSrc || attrOf(fig, "data-md-src");
  const capEl = findFirst(fig, (n) => hasClass(n, "md-figcaption") || tagOf(n) === "figcaption");
  const vidEl = findFirst(fig, (n) => tagOf(n) === "video");
  const imgEl = findFirst(fig, (n) => tagOf(n) === "img");
  const ytBtn = findFirst(fig, (n) => Boolean(attrOf(n, "data-yt-embed")));
  const iframeEl = findFirst(fig, (n) => tagOf(n) === "iframe");

  let src = explicitSrc;
  if (!src) {
    if (ytBtn) {
      const id = attrOf(ytBtn, "data-yt-embed");
      src = `https://www.youtube.com/watch?v=${id}`;
    } else if (iframeEl) {
      const emb = attrOf(iframeEl, "src");
      src = emb && !emb.endsWith(".html") && emb.startsWith("/embeds/") ? `${emb}.html` : emb;
    } else if (vidEl) {
      src = unhashMediaUrl(attrOf(vidEl, "src"), opts.origByBase);
    } else if (imgEl) {
      src = unhashMediaUrl(attrOf(imgEl, "src"), opts.origByBase);
    }
  }

  let alt = capEl ? cleanText(capEl.textContent || "").trim() : "";
  if (!alt) {
    alt =
      cleanText(
        (vidEl && attrOf(vidEl, "aria-label")) ||
          (imgEl && attrOf(imgEl, "alt")) ||
          (ytBtn && attrOf(ytBtn, "data-yt-title")) ||
          (iframeEl && attrOf(iframeEl, "title")) ||
          "",
      ).trim();
  }
  alt = alt.replace(/\s+/g, " ").replace(/\]/g, "\\]");
  return src ? `![${alt}](${src})` : alt;
}

function serializeInline(node: DomNodeLike, opts: DomToMarkdownOptions): string {
  if (node.nodeType === TEXT_NODE) {
    return cleanText(node.textContent || "");
  }
  if (node.nodeType !== ELEMENT_NODE) return "";

  const tag = tagOf(node);
  if (hasClass(node, "md-anchor")) return "";
  if (hasClass(node, "md-figure")) return figureToMarkdown(node, opts);

  if (tag === "br") return "\n";

  if (tag === "img") {
    const src = node.dataset?.mdSrc || attrOf(node, "data-md-src") || unhashMediaUrl(attrOf(node, "src"), opts.origByBase);
    const alt = cleanText(attrOf(node, "alt")).replace(/\s+/g, " ").replace(/\]/g, "\\]");
    return src ? `![${alt}](${src})` : "";
  }

  if (tag === "video") {
    const src = node.dataset?.mdSrc || attrOf(node, "data-md-src") || unhashMediaUrl(attrOf(node, "src"), opts.origByBase);
    const alt = cleanText(attrOf(node, "aria-label")).replace(/\s+/g, " ").replace(/\]/g, "\\]");
    return src ? `![${alt}](${src})` : "";
  }

  if (tag === "code") {
    const txt = cleanText(node.textContent || "");
    if (!txt) return "";
    const fence = txt.includes("`") ? "``" : "`";
    const pad = txt.startsWith("`") || txt.endsWith("`") ? " " : "";
    return `${fence}${pad}${txt}${pad}${fence}`;
  }

  const inner = childrenOf(node)
    .map((c) => serializeInline(c, opts))
    .join("");

  if (tag === "strong" || tag === "b") {
    const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) return inner;
    return `${m[1]}**${m[2]}**${m[3]}`;
  }

  if (tag === "em" || tag === "i") {
    const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) return inner;
    return `${m[1]}*${m[2]}*${m[3]}`;
  }

  if (tag === "del" || tag === "s") {
    const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) return inner;
    return `${m[1]}~~${m[2]}~~${m[3]}`;
  }

  if (tag === "a") {
    const href = attrOf(node, "href").trim();
    const label = inner.trim();
    if (!href) return inner;
    if (!label) return "";
    return `[${label}](${href})`;
  }

  return inner;
}

function serializeCodeBlock(node: DomNodeLike): string {
  const codeEl = tagOf(node) === "code" ? node : findFirst(node, (n) => tagOf(n) === "code") || node;
  let info = node.dataset?.mdFence || attrOf(node, "data-md-fence") || "";
  if (!info) {
    const cls = attrOf(codeEl, "class");
    const langM = cls.match(/language-([a-z0-9_+-]+)/i);
    if (langM) info = langM[1];
  }
  const text = (codeEl.textContent || "").replace(/\r\n/g, "\n").replace(/\n$/, "");
  const fence = text.includes("```") ? "````" : "```";
  return `${fence}${info}\n${text}\n${fence}`;
}

function serializeTable(table: DomNodeLike, opts: DomToMarkdownOptions): string {
  const rows: string[][] = [];
  const collectRows = (n: DomNodeLike) => {
    for (const ch of childrenOf(n)) {
      if (ch.nodeType !== ELEMENT_NODE) continue;
      const t = tagOf(ch);
      if (t === "tr") {
        const cells: string[] = [];
        for (const cell of childrenOf(ch)) {
          if (cell.nodeType === ELEMENT_NODE && (tagOf(cell) === "th" || tagOf(cell) === "td")) {
            const val = serializeInline(cell, opts).trim().replace(/\n+/g, " ").replace(/\|/g, "\\|");
            cells.push(val);
          }
        }
        if (cells.length) rows.push(cells);
      } else if (t === "thead" || t === "tbody" || t === "tfoot") {
        collectRows(ch);
      }
    }
  };
  collectRows(table);
  if (!rows.length) return "";
  const cols = Math.max(...rows.map((r) => r.length));
  const padRow = (r: string[]) => {
    const padded = [...r];
    while (padded.length < cols) padded.push("");
    return `| ${padded.join(" | ")} |`;
  };
  const sep = `| ${Array(cols).fill("---").join(" | ")} |`;
  return [padRow(rows[0]), sep, ...rows.slice(1).map(padRow)].join("\n");
}

function serializeList(list: DomNodeLike, opts: DomToMarkdownOptions, depth = 0): string {
  const ordered = tagOf(list) === "ol";
  const indent = "  ".repeat(depth);
  const lines: string[] = [];
  let idx = 1;

  for (const li of childrenOf(list)) {
    if (li.nodeType !== ELEMENT_NODE || tagOf(li) !== "li") continue;
    const bullet = ordered ? `${idx++}. ` : "- ";
    const parts: string[] = [];
    const nested: string[] = [];

    for (const ch of childrenOf(li)) {
      if (ch.nodeType === ELEMENT_NODE && (tagOf(ch) === "ul" || tagOf(ch) === "ol")) {
        nested.push(serializeList(ch, opts, depth + 1));
      } else if (ch.nodeType === ELEMENT_NODE && tagOf(ch) === "p") {
        parts.push(serializeInline(ch, opts).trim());
      } else {
        parts.push(serializeInline(ch, opts));
      }
    }

    const body = normalizeInlineWhitespace(parts.join("")).trim().replace(/\n/g, `\n${indent}  `);
    if (body || nested.length) {
      lines.push(`${indent}${bullet}${body}`);
      for (const n of nested) {
        if (n) lines.push(n);
      }
    }
  }
  return lines.join("\n");
}

function serializeBlocks(nodes: DomNodeLike[], opts: DomToMarkdownOptions): string[] {
  const blocks: string[] = [];
  let inlineBuf = "";

  const flushInline = () => {
    const trimmed = normalizeInlineWhitespace(inlineBuf).trim();
    if (trimmed) blocks.push(trimmed);
    inlineBuf = "";
  };

  for (const node of nodes) {
    if (node.nodeType === TEXT_NODE) {
      const txt = cleanText(node.textContent || "");
      if (txt.trim()) inlineBuf += txt;
      continue;
    }
    if (node.nodeType !== ELEMENT_NODE) continue;

    const tag = tagOf(node);
    if (hasClass(node, "md-anchor")) continue;

    // Headings h1..h6
    const hm = tag.match(/^h([1-6])$/);
    if (hm) {
      flushInline();
      const level = Number(hm[1]);
      const text = normalizeInlineWhitespace(
        childrenOf(node)
          .map((c) => serializeInline(c, opts))
          .join(""),
      )
        .replace(/\n+/g, " ")
        .trim();
      if (text) blocks.push(`${"#".repeat(level)} ${text}`);
      continue;
    }

    // Fenced code blocks
    if ((tag === "figure" && hasClass(node, "md-code")) || tag === "pre") {
      flushInline();
      blocks.push(serializeCodeBlock(node));
      continue;
    }

    // Standalone figures
    if (hasClass(node, "md-figure") || tag === "figure") {
      flushInline();
      const figMd = figureToMarkdown(node, opts);
      if (figMd) blocks.push(figMd);
      continue;
    }

    // Tables
    if (tag === "table" || (tag === "div" && hasClass(node, "md-table-wrap"))) {
      flushInline();
      const tbl = tag === "table" ? node : findFirst(node, (n) => tagOf(n) === "table");
      if (tbl) {
        const md = serializeTable(tbl, opts);
        if (md) blocks.push(md);
      }
      continue;
    }

    // Blockquotes & callouts
    if (tag === "blockquote" || (tag === "div" && hasClass(node, "md-callout"))) {
      flushInline();
      const innerBlocks = serializeBlocks(childrenOf(node), opts);
      if (innerBlocks.length) {
        const quoted = innerBlocks
          .join("\n\n")
          .split("\n")
          .map((line) => (line.trim() ? `> ${line}` : ">"))
          .join("\n");
        blocks.push(quoted);
      }
      continue;
    }

    // Lists
    if (tag === "ul" || tag === "ol") {
      flushInline();
      const md = serializeList(node, opts, 0);
      if (md) blocks.push(md);
      continue;
    }

    if (tag === "hr") {
      flushInline();
      blocks.push("---");
      continue;
    }

    // Paragraphs and browser-inserted contenteditable <div> blocks
    if (tag === "p" || tag === "div") {
      flushInline();
      const chs = childrenOf(node);
      // If a <div> contains nested block elements (e.g. pasted or wrapped), recurse cleanly.
      const hasNestedBlock =
        tag === "div" &&
        chs.some(
          (c) =>
            c.nodeType === ELEMENT_NODE &&
            ["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "blockquote", "pre", "figure", "table"].includes(
              tagOf(c),
            ),
        );
      if (hasNestedBlock) {
        blocks.push(...serializeBlocks(chs, opts));
        continue;
      }

      // Check if paragraph holds only a single figure (standard output of src/lib/markdown.ts)
      const nonEmpty = chs.filter(
        (c) => !(c.nodeType === TEXT_NODE && !(c.textContent || "").trim()) && !(c.nodeType === ELEMENT_NODE && tagOf(c) === "br"),
      );
      if (nonEmpty.length === 1 && nonEmpty[0].nodeType === ELEMENT_NODE && hasClass(nonEmpty[0], "md-figure")) {
        const figMd = figureToMarkdown(nonEmpty[0], opts);
        if (figMd) blocks.push(figMd);
        continue;
      }

      const text = normalizeInlineWhitespace(chs.map((c) => serializeInline(c, opts)).join(""))
        .replace(/^\n+|\n+$/g, "")
        .trim();
      if (text) blocks.push(text);
      continue;
    }

    // Anything else inline
    inlineBuf += serializeInline(node, opts);
  }

  flushInline();
  return blocks;
}

/** Serialize an edited `.modal-content` root element cleanly back to Markdown. */
export function domToMarkdown(root: DomNodeLike, opts: DomToMarkdownOptions = {}): string {
  const blocks = serializeBlocks(childrenOf(root), opts);
  return blocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
