// True in-place WYSIWYG live editor + TextText-style floating AI edit chat box.
// Click "Live edit" -> click directly on the headline, paragraphs, lists, headings,
// or media captions on the page and edit them in place.
// Click "Ask AI" -> explain changes in plain English and watch edits apply live on the page
// with one-click Undo and Cmd+S save.
// Lazy-loaded ONLY on pages with [data-inline-edit-bar]; js-yaml and marked load on demand.

import {
  domToMarkdown,
  extractMarkdownFences,
  extractMarkdownMediaUrls,
  unhashMediaUrl,
} from "./domToMarkdown";

interface CmsAuthInfo {
  authed: boolean;
  providers?: { github?: boolean; discord?: boolean };
  user?: {
    login: string;
    name: string;
    fullEditor?: boolean;
    wikiAdmin?: boolean;
  } | null;
}

interface CmsReadDoc {
  id: string;
  type: "markdown" | "json";
  raw?: string;
  frontmatter?: Record<string, unknown>;
  body?: string;
  baseSha: string;
  error?: string;
}

type AiProviderId = "cloudflare" | "openai" | "anthropic" | "gemini" | "openrouter";

interface AiPrefs {
  provider: AiProviderId;
  model: string;
  apiKey: string;
}

interface AiAppliedEdit {
  summary: string;
  oldText: string;
  newText: string;
}

interface AiEditApiResponse {
  ok?: boolean;
  error?: string;
  reply?: string;
  provider?: AiProviderId;
  model?: string;
  title?: string;
  desc?: string;
  draft?: boolean;
  body?: string;
  applied?: AiAppliedEdit[];
  skipped?: number;
}

interface EditSnapshot {
  title: string;
  desc: string;
  draft: boolean;
  html: string;
  heroCaps: string[];
}

const VIDEO_EXT_RE = /\.(?:mp4|webm|mov|m4v)(?:$|[?#])/i;
const AI_PREFS_KEY = "rptk_ai_prefs_v1";
const AI_DOCKED_KEY = "rptk_ai_docked";

const PROVIDER_LABELS: Record<AiProviderId, string> = {
  cloudflare: "Workers AI",
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  openrouter: "OpenRouter",
};

const PROVIDER_DEFAULT_MODELS: Record<AiProviderId, string> = {
  cloudflare: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  openai: "gpt-4.1-mini",
  anthropic: "claude-sonnet-4-5",
  gemini: "gemini-2.5-flash",
  openrouter: "anthropic/claude-sonnet-4.5",
};

function loadAiPrefs(): AiPrefs {
  try {
    const raw = localStorage.getItem(AI_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AiPrefs>;
      const provider: AiProviderId =
        p.provider && p.provider in PROVIDER_LABELS ? p.provider : "cloudflare";
      return {
        provider,
        model: typeof p.model === "string" ? p.model : "",
        apiKey: typeof p.apiKey === "string" ? p.apiKey : "",
      };
    }
  } catch {}
  return { provider: "cloudflare", model: "", apiKey: "" };
}

function saveAiPrefs(prefs: AiPrefs): void {
  try {
    localStorage.setItem(AI_PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

function splitRawDoc(raw: string): { fmText: string; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fmText: "", body: raw };
  return { fmText: m[1], body: m[2] };
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setStatus(el: HTMLElement, text: string, tone: "muted" | "ok" | "err" = "muted"): void {
  el.textContent = text;
  el.dataset.tone = tone;
}

function getMountHost(bar: HTMLElement): HTMLElement {
  const existing = document.querySelector<HTMLElement>("[data-inline-edit-mount]");
  if (existing) return existing;
  const host = document.createElement("div");
  host.className = "inline-edit-mount";
  host.dataset.inlineEditMount = "";
  const pageBar = bar.closest<HTMLElement>(".item-page-bar");
  if (pageBar && pageBar.parentNode) {
    pageBar.parentNode.insertBefore(host, pageBar.nextSibling);
  } else {
    bar.parentNode?.insertBefore(host, bar.nextSibling);
  }
  return host;
}

/**
 * Scrape built hashed `/media/<name>-<hash>.<ext>` URLs from the initial rendered DOM
 * so AI-edited Markdown can restore real `<video>` and `<img>` elements without 404s.
 */
function buildHashedMediaMap(root: HTMLElement): Map<string, string> {
  const map = new Map<string, string>();
  root.querySelectorAll<HTMLImageElement | HTMLVideoElement>("img[src], video[src]").forEach((el) => {
    const src = el.getAttribute("src") || "";
    const file = src.split("/").pop()?.split(/[?#]/)[0] || "";
    if (!file) return;
    map.set(file, src);
    const unhashed = file.replace(/-[0-9a-f]{8,16}(\.[a-z0-9]+)$/i, "$1");
    if (unhashed !== file) map.set(unhashed, src);
  });
  return map;
}

function resolveHashedUrl(rawSrc: string, hashedByBase: Map<string, string>): string {
  if (/^https?:\/\//i.test(rawSrc) || rawSrc.startsWith("/")) return rawSrc;
  const clean = rawSrc.replace(/^\.\//, "");
  return hashedByBase.get(clean) || rawSrc;
}

/**
 * Tag every rendered figure and fenced code block with its original Markdown URL/fence
 * and configure contentEditable boundaries so media stays live and unbreakable while
 * captions and prose remain directly editable in place.
 */
function prepareInPlaceDom(
  contentEl: HTMLElement,
  bodyMd: string,
  existingByBase?: Map<string, string>,
): { origByBase: Map<string, string> } {
  const { ordered: mdUrls, byBase } = extractMarkdownMediaUrls(bodyMd);
  if (existingByBase) {
    for (const [k, v] of existingByBase) {
      if (!byBase.has(k)) byBase.set(k, v);
    }
  }
  const mdFences = extractMarkdownFences(bodyMd);

  const figures = Array.from(contentEl.querySelectorAll<HTMLElement>(".md-figure"));
  figures.forEach((fig, i) => {
    fig.contentEditable = "false";
    const vid = fig.querySelector<HTMLVideoElement>("video");
    const img = fig.querySelector<HTMLImageElement>("img");
    const ytBtn = fig.querySelector<HTMLElement>("[data-yt-embed]");
    const iframe = fig.querySelector<HTMLIFrameElement>("iframe");

    let resolvedOrig = fig.dataset.mdSrc || "";
    if (!resolvedOrig) {
      const renderedSrc = vid?.getAttribute("src") || img?.getAttribute("src") || "";
      if (renderedSrc) {
        const candidate = unhashMediaUrl(renderedSrc, byBase);
        if (candidate !== renderedSrc || byBase.size > 0) resolvedOrig = candidate;
      } else if (ytBtn?.dataset.ytEmbed) {
        resolvedOrig =
          mdUrls.find((u) => u.includes(ytBtn.dataset.ytEmbed!)) ||
          `https://www.youtube.com/watch?v=${ytBtn.dataset.ytEmbed}`;
      } else if (iframe?.getAttribute("src")) {
        const s = iframe.getAttribute("src")!;
        resolvedOrig = mdUrls.find((u) => u.startsWith(s)) || `${s}.html`;
      }
      if (!resolvedOrig && mdUrls[i]) resolvedOrig = mdUrls[i];
      if (resolvedOrig) fig.dataset.mdSrc = resolvedOrig;
    }

    const cap = fig.querySelector<HTMLElement>(".md-figcaption");
    if (cap) {
      cap.contentEditable = "true";
      cap.setAttribute("spellcheck", "true");
    }
  });

  const codeFigs = Array.from(contentEl.querySelectorAll<HTMLElement>("figure.md-code"));
  codeFigs.forEach((fig, i) => {
    if (!fig.dataset.mdFence && mdFences[i]) fig.dataset.mdFence = mdFences[i];
    const head = fig.querySelector<HTMLElement>(".md-code-head");
    if (head) head.contentEditable = "false";
    const code = fig.querySelector<HTMLElement>("pre code");
    if (code) {
      code.contentEditable = "true";
      code.setAttribute("spellcheck", "false");
    }
  });

  return { origByBase: byBase };
}

/**
 * Re-render updated Markdown into `.modal-content` while reusing live `<video>` / figure
 * DOM nodes for unchanged media so videos keep playing smoothly without flashing or resetting.
 */
async function renderUpdatedBodyInPlace(
  contentEl: HTMLElement,
  nextBodyMd: string,
  hashedByBase: Map<string, string>,
  origByBase: Map<string, string>,
): Promise<void> {
  const markedMod = await import("marked");
  const marked = markedMod.marked;

  // Stash existing live `.md-figure` nodes by their original `./file` URL so videos stay playing!
  const existingFigs = new Map<string, HTMLElement>();
  contentEl.querySelectorAll<HTMLElement>(".md-figure[data-md-src]").forEach((fig) => {
    const key = fig.dataset.mdSrc;
    if (key && !existingFigs.has(key)) existingFigs.set(key, fig);
  });

  const temp = document.createElement("div");
  temp.innerHTML = marked.parse(nextBodyMd, { async: false }) as string;

  // Upgrade every <img> rendered by marked into `.md-figure` (reusing live video/image nodes where possible!)
  temp.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    const rawSrc = img.getAttribute("src") || "";
    const alt = img.getAttribute("alt") || "";
    const resolved = resolveHashedUrl(rawSrc, hashedByBase);

    const existing = existingFigs.get(rawSrc);
    if (existing) {
      existingFigs.delete(rawSrc);
      const cap = existing.querySelector<HTMLElement>(".md-figcaption");
      if (cap && alt) cap.textContent = alt;
      const vid = existing.querySelector<HTMLVideoElement>("video");
      if (vid && alt) vid.setAttribute("aria-label", alt);
      const im = existing.querySelector<HTMLImageElement>("img");
      if (im && alt) im.alt = alt;
      img.replaceWith(existing);
      return;
    }

    const fig = document.createElement("span");
    fig.className = "md-figure";
    fig.dataset.mdSrc = rawSrc;
    fig.contentEditable = "false";

    if (VIDEO_EXT_RE.test(rawSrc) || VIDEO_EXT_RE.test(resolved)) {
      const vid = document.createElement("video");
      vid.className = "md-inline-video";
      vid.src = resolved;
      vid.controls = true;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = "metadata";
      if (alt) vid.setAttribute("aria-label", alt);
      fig.appendChild(vid);
    } else {
      const nextImg = document.createElement("img");
      nextImg.src = resolved;
      nextImg.alt = alt;
      nextImg.loading = "lazy";
      nextImg.decoding = "async";
      fig.appendChild(nextImg);
    }

    if (alt) {
      const cap = document.createElement("span");
      cap.className = "md-figcaption";
      cap.textContent = alt;
      cap.contentEditable = "true";
      cap.setAttribute("spellcheck", "true");
      fig.appendChild(cap);
    }

    img.replaceWith(fig);
  });

  // Mark headings with md-heading class so typography matches the live page exactly.
  temp.querySelectorAll("h2, h3, h4").forEach((h) => h.classList.add("md-heading"));
  temp.querySelectorAll("a[href^='http']").forEach((a) => {
    a.setAttribute("target", "_blank");
    a.setAttribute("rel", "noopener noreferrer");
  });

  contentEl.replaceChildren(...Array.from(temp.childNodes));
  prepareInPlaceDom(contentEl, nextBodyMd, origByBase);
}

function wrapSelectionInline(tag: "strong" | "em" | "code"): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  if (tag === "strong") return document.execCommand("bold", false);
  if (tag === "em") return document.execCommand("italic", false);
  const range = sel.getRangeAt(0);
  if (range.collapsed) return false;
  const text = range.toString();
  const codeEl = document.createElement("code");
  codeEl.textContent = text;
  range.deleteContents();
  range.insertNode(codeEl);
  sel.collapseToEnd();
  return true;
}

function insertOrEditLink(contentEl: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const anchorNode = sel.anchorNode;
  const existingLink =
    anchorNode instanceof HTMLElement
      ? anchorNode.closest<HTMLAnchorElement>("a")
      : anchorNode?.parentElement?.closest<HTMLAnchorElement>("a");

  if (existingLink && contentEl.contains(existingLink)) {
    const next = window.prompt("Link URL (leave blank to unlink):", existingLink.getAttribute("href") || "");
    if (next === null) return false;
    if (!next.trim()) {
      existingLink.replaceWith(document.createTextNode(existingLink.textContent || ""));
    } else {
      existingLink.setAttribute("href", next.trim());
    }
    return true;
  }

  if (sel.isCollapsed) {
    window.alert("Highlight some text on the page first, then click Link.");
    return false;
  }
  const url = window.prompt("Link URL:", "https://");
  if (!url || !url.trim()) return false;
  return document.execCommand("createLink", false, url.trim());
}

export function createInlineEditor(bar: HTMLElement): {
  toggle: (opts?: { openAi?: boolean }) => Promise<void>;
  openAiChat: () => Promise<void>;
} {
  const cmsId = bar.dataset.cmsId || "";
  const cmsAt = bar.dataset.cmsAt || window.location.pathname;
  const isDraft = bar.dataset.isDraft === "1";
  const toggleBtn = bar.querySelector<HTMLButtonElement>("[data-inline-edit-toggle]");
  const topAiBtn = bar.querySelector<HTMLButtonElement>("[data-inline-ai-open]");
  if (!cmsId || !toggleBtn) {
    return { toggle: async () => {}, openAiChat: async () => {} };
  }

  const mount = getMountHost(bar);
  let cachedAuth: CmsAuthInfo | null = null;
  let activeHost: HTMLElement | null = null;
  let closeActive: (() => void) | null = null;
  let toggleChatFn: ((forceOpen?: boolean) => void) | null = null;
  let dirty = false;
  let opening = false;

  async function checkAuth(force = false): Promise<CmsAuthInfo> {
    if (cachedAuth && !force) return cachedAuth;
    try {
      const r = await fetch("/api/cms/auth", { credentials: "same-origin" });
      if (!r.ok) return { authed: false };
      cachedAuth = (await r.json()) as CmsAuthInfo;
      return cachedAuth;
    } catch {
      return { authed: false };
    }
  }

  function showSignInPrompt(auth: CmsAuthInfo, returnMode: "1" | "ai" = "1"): void {
    activeHost?.remove();
    const box = document.createElement("section");
    box.className = "inline-edit-panel inline-edit-panel--auth";
    const nextUrl = `${window.location.pathname}?edit=${returnMode}`;
    const ghHref = `/api/cms/auth/github/start?next=${encodeURIComponent(nextUrl)}`;
    const cmsHref = `/admin?at=${encodeURIComponent(cmsAt)}`;
    box.innerHTML = `
      <div class="inline-edit-bar">
        <strong>Sign in to live edit &amp; chat with AI on this page</strong>
        <button type="button" class="item-action-btn" data-ie-close>Close</button>
      </div>
      <p class="inline-edit-hint">
        Sign in with your GitHub maintainer account and you will land right back here ready to click text in place or ask AI for edits.
      </p>
      <div class="inline-edit-auth-actions">
        ${auth.providers?.github !== false ? `<a class="item-action-btn item-action-btn--primary" href="${escapeHtml(ghHref)}">Sign in with GitHub</a>` : ""}
        <a class="item-action-btn" href="${escapeHtml(cmsHref)}">Open in CMS</a>
      </div>
    `;
    const close = () => {
      box.remove();
      activeHost = null;
      closeActive = null;
      toggleBtn!.textContent = "Live edit";
      if (topAiBtn) topAiBtn.textContent = "Ask AI";
    };
    box.querySelector("[data-ie-close]")?.addEventListener("click", close);
    mount.replaceChildren(box);
    activeHost = box;
    closeActive = close;
    toggleBtn!.textContent = "Close";
    if (topAiBtn) topAiBtn.textContent = "Ask AI";
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function toggle(opts: { openAi?: boolean } = {}): Promise<void> {
    if (opening) return;
    if (activeHost && closeActive) {
      if (opts.openAi && toggleChatFn) {
        toggleChatFn(true);
        return;
      }
      closeActive();
      return;
    }

    opening = true;
    toggleBtn!.dataset.ieBusy = "1";
    toggleBtn!.textContent = "Opening…";
    if (topAiBtn) topAiBtn.textContent = "Ask AI";

    try {
      const auth = await checkAuth(true);
      if (!auth.authed || !auth.user) {
        showSignInPrompt(auth, opts.openAi ? "ai" : "1");
        return;
      }

      const article = document.querySelector<HTMLElement>(".modal-body--article, .project-split-inner");
      const contentEl = article?.querySelector<HTMLElement>(".modal-content") ?? null;
      const titleEl = article?.querySelector<HTMLElement>(".modal-title") ?? null;
      const heroCaps = Array.from(
        article?.querySelectorAll<HTMLElement>(".article-hero-video figcaption") ?? [],
      );
      if (!article || !contentEl) {
        window.location.href = `/admin?at=${encodeURIComponent(cmsAt)}`;
        return;
      }

      const ribbon = document.createElement("div");
      ribbon.className = "inline-edit-ribbon";
      ribbon.innerHTML = `
        <div class="inline-edit-ribbon-row">
          <span class="inline-edit-live-dot" aria-hidden="true"></span>
          <span class="inline-edit-status" data-ie-status data-tone="muted">Preparing live editing…</span>
          <button type="button" class="item-action-btn" data-ie-close>Cancel</button>
        </div>
      `;
      mount.replaceChildren(ribbon);
      activeHost = ribbon;
      toggleBtn!.textContent = "Done editing";

      let doc: CmsReadDoc;
      try {
        const r = await fetch(`/api/cms/read?id=${encodeURIComponent(cmsId)}`, {
          credentials: "same-origin",
        });
        doc = (await r.json()) as CmsReadDoc;
        if (!r.ok || doc.error || doc.type !== "markdown") {
          const st = ribbon.querySelector<HTMLElement>("[data-ie-status]");
          if (st) setStatus(st, doc.error || `Could not enable live edit (${r.status}).`, "err");
          closeActive = () => {
            ribbon.remove();
            activeHost = null;
            closeActive = null;
            toggleChatFn = null;
            toggleBtn!.textContent = "Live edit";
          };
          ribbon.querySelector("[data-ie-close]")?.addEventListener("click", closeActive);
          return;
        }
      } catch {
        const st = ribbon.querySelector<HTMLElement>("[data-ie-status]");
        if (st) setStatus(st, "Network error loading page source.", "err");
        closeActive = () => {
          ribbon.remove();
          activeHost = null;
          closeActive = null;
          toggleChatFn = null;
          toggleBtn!.textContent = "Live edit";
        };
        ribbon.querySelector("[data-ie-close]")?.addEventListener("click", closeActive);
        return;
      }

      const origTitle = titleEl?.textContent || "";
      const origHtml = contentEl.innerHTML;
      const origHeroCaps = heroCaps.map((c) => c.textContent || "");
      const hashedByBase = buildHashedMediaMap(contentEl);

      let savedTitle = origTitle;
      let savedHtml = origHtml;
      let savedHeroCaps = [...origHeroCaps];

      let baseSha = doc.baseSha;
      let fm: Record<string, unknown> = { ...(doc.frontmatter || {}) };
      const initialBody = doc.body ?? splitRawDoc(doc.raw || "").body;
      let rawOpen = false;
      let rawEdited = false;
      let saving = false;

      const { origByBase } = prepareInPlaceDom(contentEl, initialBody);

      // Enable true in-place editing directly on the page's real elements.
      document.documentElement.classList.add("is-live-editing");
      if (titleEl) {
        titleEl.contentEditable = "true";
        titleEl.setAttribute("spellcheck", "true");
      }
      heroCaps.forEach((cap) => {
        cap.contentEditable = "true";
        cap.setAttribute("spellcheck", "true");
      });
      contentEl.contentEditable = "true";
      contentEl.setAttribute("spellcheck", "true");

      ribbon.innerHTML = `
        <div class="inline-edit-ribbon-row">
          <div class="inline-edit-ribbon-left">
            <span class="inline-edit-live-dot" aria-hidden="true"></span>
            <span class="inline-edit-status" data-ie-status data-tone="muted">Live editing: click any text on the page or Ask AI.</span>
          </div>
          <div class="inline-edit-ribbon-tools" role="toolbar" aria-label="Text formatting">
            <button type="button" class="inline-edit-fmt" data-ie-fmt="strong" title="Bold (⌘B)"><strong>B</strong></button>
            <button type="button" class="inline-edit-fmt" data-ie-fmt="em" title="Italic (⌘I)"><em>I</em></button>
            <button type="button" class="inline-edit-fmt" data-ie-fmt="code" title="Inline code"><code>&lt;/&gt;</code></button>
            <button type="button" class="inline-edit-fmt" data-ie-fmt="link" title="Add or edit link">Link</button>
          </div>
          <div class="inline-edit-ribbon-right">
            <label class="inline-edit-draft-toggle">
              <input type="checkbox" data-ie-draft />
              <span>Draft</span>
            </label>
            <button type="button" class="item-action-btn item-action-btn--ai" data-ie-ai-toggle>Ask AI</button>
            <button type="button" class="item-action-btn" data-ie-raw-toggle title="Edit raw YAML frontmatter & Markdown">Raw</button>
            <button type="button" class="item-action-btn item-action-btn--primary" data-ie-save>Save</button>
            <button type="button" class="item-action-btn" data-ie-close>Done</button>
          </div>
        </div>
        <div class="inline-edit-raw-drawer" data-ie-raw-drawer hidden>
          <textarea data-ie-raw rows="18" spellcheck="false"></textarea>
          <div class="inline-edit-foot">
            <input type="text" class="inline-edit-summary" data-ie-summary placeholder="Optional commit note (e.g. tighten intro)" />
            <a class="item-action-btn" href="${escapeHtml(`/admin?at=${encodeURIComponent(cmsAt)}`)}">Full CMS</a>
          </div>
        </div>
      `;

      const statusEl = ribbon.querySelector<HTMLElement>("[data-ie-status]")!;
      const draftCheck = ribbon.querySelector<HTMLInputElement>("[data-ie-draft]")!;
      const aiToggleBtn = ribbon.querySelector<HTMLButtonElement>("[data-ie-ai-toggle]")!;
      const rawToggleBtn = ribbon.querySelector<HTMLButtonElement>("[data-ie-raw-toggle]")!;
      const rawDrawer = ribbon.querySelector<HTMLElement>("[data-ie-raw-drawer]")!;
      const rawArea = ribbon.querySelector<HTMLTextAreaElement>("[data-ie-raw]")!;
      const summaryInput = ribbon.querySelector<HTMLInputElement>("[data-ie-summary]")!;
      const saveBtn = ribbon.querySelector<HTMLButtonElement>("[data-ie-save]")!;

      draftCheck.checked = fm.draft === true;

      const markDirty = (msg = "Unsaved edits. Press Save (⌘S) to commit to main.") => {
        dirty = true;
        setStatus(statusEl, msg, "muted");
      };

      const takeSnapshot = (): EditSnapshot => ({
        title: titleEl?.textContent || "",
        desc: String(fm.desc || ""),
        draft: draftCheck.checked,
        html: contentEl.innerHTML,
        heroCaps: heroCaps.map((c) => c.textContent || ""),
      });

      const restoreSnapshot = (snap: EditSnapshot) => {
        if (titleEl) titleEl.textContent = snap.title;
        if (snap.desc) fm.desc = snap.desc;
        else delete fm.desc;
        draftCheck.checked = snap.draft;
        contentEl.innerHTML = snap.html;
        prepareInPlaceDom(contentEl, domToMarkdown(contentEl, { origByBase }), origByBase);
        heroCaps.forEach((cap, i) => {
          cap.textContent = snap.heroCaps[i] ?? "";
        });
        rawEdited = false;
        markDirty("Reverted AI edit. Press Save (⌘S) if you want to commit.");
      };

      const buildMarkdownDoc = async (): Promise<string> => {
        if (rawOpen && rawEdited) return rawArea.value;
        const yamlMod = await import("js-yaml");
        const yaml = yamlMod.default ?? yamlMod;
        const nextFm: Record<string, unknown> = { ...fm };
        const liveTitle = (titleEl?.textContent || "").replace(/\s+/g, " ").trim();
        if (liveTitle) nextFm.title = liveTitle;
        if (draftCheck.checked) nextFm.draft = true;
        else delete nextFm.draft;

        if (Array.isArray(nextFm.heroVideos) && heroCaps.length) {
          nextFm.heroVideos = (nextFm.heroVideos as Array<Record<string, unknown>>).map((v, i) => {
            if (!v || typeof v !== "object") return v;
            const cap = heroCaps[i]?.textContent?.replace(/\s+/g, " ").trim();
            return cap !== undefined ? { ...v, caption: cap } : v;
          });
        }

        const bodyMd = domToMarkdown(contentEl, { origByBase });
        const dumped = yaml.dump(nextFm, { lineWidth: 120, noRefs: true }).trimEnd();
        return `---\n${dumped}\n---\n\n${bodyMd}\n`;
      };

      // --- TextText-style floating / dockable AI chat widget ---
      let aiPrefs = loadAiPrefs();
      let chatOpen = false;
      let chatDocked = false;
      try {
        chatDocked = localStorage.getItem(AI_DOCKED_KEY) === "1";
      } catch {}
      let chatBusy = false;
      let activeSelection = "";
      const chatHistory: Array<{ role: "user" | "assistant"; content: string }> = [];

      const chatBox = document.createElement("aside");
      chatBox.className = `ai-page-chat${chatDocked ? " is-docked" : ""}`;
      chatBox.hidden = true;
      chatBox.setAttribute("aria-label", "Ask AI to edit this page");
      chatBox.innerHTML = `
        <div class="ai-chat-head">
          <div class="ai-chat-title">
            <strong>Ask AI</strong>
            <span class="ai-chat-badge" data-ai-badge>${escapeHtml(PROVIDER_LABELS[aiPrefs.provider])}</span>
          </div>
          <div class="ai-chat-head-btns">
            <button type="button" class="ai-icon-btn" data-ai-settings-btn title="Model &amp; provider settings">⚙</button>
            <button type="button" class="ai-icon-btn" data-ai-dock-btn title="Dock or float">${chatDocked ? "◱" : "◨"}</button>
            <button type="button" class="ai-icon-btn" data-ai-close-btn aria-label="Close AI chat">✕</button>
          </div>
        </div>

        <div class="ai-chat-settings" data-ai-settings hidden>
          <label class="ai-set-row">
            <span>Provider</span>
            <select data-ai-provider>
              <option value="cloudflare">Built-in (Cloudflare Workers AI)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI (GPT)</option>
              <option value="gemini">Google Gemini</option>
              <option value="openrouter">OpenRouter</option>
            </select>
          </label>
          <label class="ai-set-row">
            <span>Model (optional)</span>
            <input type="text" data-ai-model placeholder="${escapeHtml(PROVIDER_DEFAULT_MODELS[aiPrefs.provider])}" />
          </label>
          <label class="ai-set-row" data-ai-key-row hidden>
            <span>API key (stored only in your browser)</span>
            <input type="password" data-ai-key placeholder="Paste provider API key…" autocomplete="off" />
          </label>
        </div>

        <div class="ai-chat-log" data-ai-log>
          <div class="ai-chat-empty" data-ai-empty>
            <p>Tell me what to change on this page and I will edit it live right in front of you. Highlight any sentence first to target it.</p>
            <div class="ai-starters">
              <button type="button" class="ai-starter" data-ai-starter="Tighten the opening paragraphs so they hit harder">Tighten the intro</button>
              <button type="button" class="ai-starter" data-ai-starter="Make this feel less technical for casual retro gamers">Less technical</button>
              <button type="button" class="ai-starter" data-ai-starter="Check for typos, clunky phrasing, or pacing issues and fix them">Polish prose</button>
            </div>
          </div>
        </div>

        <div class="ai-sel-row" data-ai-sel-row hidden>
          <span class="ai-sel-pill">
            <span data-ai-sel-text></span>
            <button type="button" data-ai-sel-clear aria-label="Clear selection">×</button>
          </span>
        </div>

        <form class="ai-chat-composer" data-ai-form>
          <textarea data-ai-input rows="2" placeholder="Describe the edit you want… (Enter to send)"></textarea>
          <button type="submit" class="item-action-btn item-action-btn--primary" data-ai-send>Send</button>
        </form>
      `;
      document.body.appendChild(chatBox);

      const aiBadge = chatBox.querySelector<HTMLElement>("[data-ai-badge]")!;
      const aiSettingsBtn = chatBox.querySelector<HTMLButtonElement>("[data-ai-settings-btn]")!;
      const aiSettingsWrap = chatBox.querySelector<HTMLElement>("[data-ai-settings]")!;
      const aiDockBtn = chatBox.querySelector<HTMLButtonElement>("[data-ai-dock-btn]")!;
      const aiCloseBtn = chatBox.querySelector<HTMLButtonElement>("[data-ai-close-btn]")!;
      const aiProviderSel = chatBox.querySelector<HTMLSelectElement>("[data-ai-provider]")!;
      const aiModelInput = chatBox.querySelector<HTMLInputElement>("[data-ai-model]")!;
      const aiKeyRow = chatBox.querySelector<HTMLElement>("[data-ai-key-row]")!;
      const aiKeyInput = chatBox.querySelector<HTMLInputElement>("[data-ai-key]")!;
      const aiLog = chatBox.querySelector<HTMLElement>("[data-ai-log]")!;
      const aiEmpty = chatBox.querySelector<HTMLElement>("[data-ai-empty]")!;
      const aiSelRow = chatBox.querySelector<HTMLElement>("[data-ai-sel-row]")!;
      const aiSelText = chatBox.querySelector<HTMLElement>("[data-ai-sel-text]")!;
      const aiSelClear = chatBox.querySelector<HTMLButtonElement>("[data-ai-sel-clear]")!;
      const aiForm = chatBox.querySelector<HTMLFormElement>("[data-ai-form]")!;
      const aiInput = chatBox.querySelector<HTMLTextAreaElement>("[data-ai-input]")!;
      const aiSendBtn = chatBox.querySelector<HTMLButtonElement>("[data-ai-send]")!;

      const syncSettingsUi = () => {
        aiProviderSel.value = aiPrefs.provider;
        aiModelInput.value = aiPrefs.model;
        aiModelInput.placeholder = PROVIDER_DEFAULT_MODELS[aiPrefs.provider];
        aiKeyInput.value = aiPrefs.apiKey;
        aiKeyRow.hidden = aiPrefs.provider === "cloudflare";
        aiBadge.textContent = PROVIDER_LABELS[aiPrefs.provider];
      };
      syncSettingsUi();

      aiSettingsBtn.addEventListener("click", () => {
        aiSettingsWrap.hidden = !aiSettingsWrap.hidden;
      });
      const persistPrefs = () => {
        aiPrefs = {
          provider: (aiProviderSel.value as AiProviderId) || "cloudflare",
          model: aiModelInput.value.trim(),
          apiKey: aiKeyInput.value.trim(),
        };
        saveAiPrefs(aiPrefs);
        syncSettingsUi();
      };
      aiProviderSel.addEventListener("change", persistPrefs);
      aiModelInput.addEventListener("change", persistPrefs);
      aiKeyInput.addEventListener("change", persistPrefs);

      aiDockBtn.addEventListener("click", () => {
        chatDocked = !chatDocked;
        chatBox.classList.toggle("is-docked", chatDocked);
        aiDockBtn.textContent = chatDocked ? "◱" : "◨";
        try {
          localStorage.setItem(AI_DOCKED_KEY, chatDocked ? "1" : "0");
        } catch {}
      });

      const setChatOpen = (next: boolean) => {
        chatOpen = next;
        chatBox.hidden = !chatOpen;
        aiToggleBtn.classList.toggle("is-active", chatOpen);
        if (chatOpen) {
          requestAnimationFrame(() => aiInput.focus());
        }
      };
      toggleChatFn = (forceOpen?: boolean) => setChatOpen(forceOpen ?? !chatOpen);
      aiToggleBtn.addEventListener("click", () => setChatOpen(!chatOpen));
      aiCloseBtn.addEventListener("click", () => setChatOpen(false));

      // Capture highlighted page text whenever the user selects prose on the article.
      const onSelectionChange = () => {
        if (!chatOpen) return;
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;
        const anchor = sel.anchorNode;
        if (!anchor || (!contentEl.contains(anchor) && (!titleEl || !titleEl.contains(anchor)))) return;
        const txt = sel.toString().replace(/\s+/g, " ").trim();
        if (txt.length >= 4 && txt.length <= 2500) {
          activeSelection = txt;
          aiSelText.textContent = `Selection: "${txt.slice(0, 48)}${txt.length > 48 ? "…" : ""}"`;
          aiSelRow.hidden = false;
        }
      };
      document.addEventListener("selectionchange", onSelectionChange);
      aiSelClear.addEventListener("click", () => {
        activeSelection = "";
        aiSelRow.hidden = true;
      });

      const appendChatBubble = (role: "me" | "ai", text: string): HTMLElement => {
        aiEmpty.hidden = true;
        const el = document.createElement("div");
        el.className = `ai-msg ai-msg--${role}`;
        const body = document.createElement("div");
        body.className = "ai-msg-body";
        body.textContent = text;
        el.appendChild(body);
        aiLog.appendChild(el);
        aiLog.scrollTop = aiLog.scrollHeight;
        return el;
      };

      const sendAiPrompt = async (promptText: string) => {
        const prompt = promptText.trim();
        if (!prompt || chatBusy) return;
        chatBusy = true;
        aiSendBtn.disabled = true;
        aiInput.value = "";

        appendChatBubble("me", prompt);
        const aiBubble = appendChatBubble("ai", "Thinking…");
        const aiBody = aiBubble.querySelector<HTMLElement>(".ai-msg-body")!;
        aiBody.classList.add("is-muted");

        const snapBefore = takeSnapshot();
        const currentBody = domToMarkdown(contentEl, { origByBase });
        const currentTitle = (titleEl?.textContent || "").replace(/\s+/g, " ").trim();

        try {
          const r = await fetch("/api/cms/ai-edit", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              id: cmsId,
              prompt,
              title: currentTitle,
              desc: String(fm.desc || ""),
              draft: draftCheck.checked,
              body: currentBody,
              selection: activeSelection || undefined,
              history: chatHistory.slice(-8),
              byo: {
                provider: aiPrefs.provider,
                model: aiPrefs.model || undefined,
                apiKey: aiPrefs.provider !== "cloudflare" ? aiPrefs.apiKey || undefined : undefined,
              },
            }),
          });
          const res = (await r.json()) as AiEditApiResponse;
          if (!r.ok || !res.ok) {
            aiBody.classList.remove("is-muted");
            aiBody.classList.add("is-err");
            aiBody.textContent = res.error || `AI request failed (${r.status}).`;
            return;
          }

          const reply = res.reply || "Done.";
          aiBody.classList.remove("is-muted");
          aiBody.textContent = reply;

          chatHistory.push({ role: "user", content: prompt });
          chatHistory.push({ role: "assistant", content: reply });

          const applied = res.applied || [];
          let changedAnything = false;

          if (res.title && titleEl && res.title !== currentTitle) {
            titleEl.textContent = res.title;
            changedAnything = true;
          }
          if (typeof res.desc === "string" && res.desc !== String(fm.desc || "")) {
            if (res.desc) fm.desc = res.desc;
            else delete fm.desc;
            changedAnything = true;
          }
          if (typeof res.draft === "boolean" && res.draft !== draftCheck.checked) {
            draftCheck.checked = res.draft;
            changedAnything = true;
          }
          if (applied.length > 0 && typeof res.body === "string" && res.body !== currentBody) {
            await renderUpdatedBodyInPlace(contentEl, res.body, hashedByBase, origByBase);
            changedAnything = true;
          }

          if (changedAnything) {
            rawEdited = false;
            markDirty("AI updated the page live. Review or press Save (⌘S) to commit.");

            const chips = document.createElement("div");
            chips.className = "ai-tool-chips";
            const summaryText = applied.length
              ? applied.map((a) => a.summary).slice(0, 3).join(" · ")
              : "Updated page metadata";
            const chip = document.createElement("div");
            chip.className = "ai-tool-chip";
            chip.innerHTML = `
              <span class="ai-tool-label">${escapeHtml(summaryText)}</span>
              <span class="ai-tool-btns">
                <button type="button" class="ai-mini-btn" data-ai-undo>Undo</button>
                <button type="button" class="ai-mini-btn ai-mini-btn--save" data-ai-save-now>Save</button>
              </span>
            `;
            const undoBtn = chip.querySelector<HTMLButtonElement>("[data-ai-undo]")!;
            undoBtn.addEventListener("click", () => {
              restoreSnapshot(snapBefore);
              undoBtn.disabled = true;
              undoBtn.textContent = "Undone";
            });
            chip.querySelector<HTMLButtonElement>("[data-ai-save-now]")!.addEventListener("click", () => {
              void doSave();
            });
            chips.appendChild(chip);
            aiBubble.prepend(chips);
          }

          if (res.skipped && res.skipped > 0) {
            const note = document.createElement("div");
            note.className = "ai-msg-meta";
            note.textContent = `${res.skipped} suggested edit could not match exact text; highlight the paragraph and retry if needed.`;
            aiBubble.appendChild(note);
          }

          activeSelection = "";
          aiSelRow.hidden = true;
          aiLog.scrollTop = aiLog.scrollHeight;
        } catch {
          aiBody.classList.remove("is-muted");
          aiBody.classList.add("is-err");
          aiBody.textContent = "Network error talking to AI.";
        } finally {
          chatBusy = false;
          aiSendBtn.disabled = false;
          aiInput.focus();
        }
      };

      chatBox.querySelectorAll<HTMLButtonElement>("[data-ai-starter]").forEach((btn) => {
        btn.addEventListener("click", () => void sendAiPrompt(btn.dataset.aiStarter || ""));
      });
      aiForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        void sendAiPrompt(aiInput.value);
      });
      aiInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          void sendAiPrompt(aiInput.value);
        }
      });

      // Plain-text paste so pasting never injects ugly inline styles.
      const onPastePlain = (ev: ClipboardEvent) => {
        ev.preventDefault();
        const text = ev.clipboardData?.getData("text/plain") ?? "";
        if (text) document.execCommand("insertText", false, text);
      };

      const onSingleLineKey = (ev: KeyboardEvent) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          (ev.currentTarget as HTMLElement).blur();
        }
      };

      const onContentClick = (ev: MouseEvent) => {
        const target = ev.target as HTMLElement | null;
        const a = target?.closest<HTMLAnchorElement>("a");
        if (a && contentEl.contains(a) && !ev.metaKey && !ev.ctrlKey) {
          ev.preventDefault();
        }
      };

      const onInput = () => {
        rawEdited = false;
        markDirty();
      };

      const onKeyDown = (ev: KeyboardEvent) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "s") {
          ev.preventDefault();
          void doSave();
        }
      };

      titleEl?.addEventListener("input", onInput);
      titleEl?.addEventListener("keydown", onSingleLineKey);
      titleEl?.addEventListener("paste", onPastePlain);
      heroCaps.forEach((cap) => {
        cap.addEventListener("input", onInput);
        cap.addEventListener("keydown", onSingleLineKey);
        cap.addEventListener("paste", onPastePlain);
      });
      contentEl.addEventListener("input", onInput);
      contentEl.addEventListener("click", onContentClick);
      contentEl.addEventListener("paste", onPastePlain);
      window.addEventListener("keydown", onKeyDown);

      draftCheck.addEventListener("change", () => {
        rawEdited = false;
        markDirty(
          draftCheck.checked
            ? "Marked as unlisted draft. Press Save (⌘S) to apply."
            : "Ready to publish live on /blog. Press Save (⌘S) to apply.",
        );
      });

      rawArea.addEventListener("input", () => {
        rawEdited = true;
        markDirty();
      });

      rawToggleBtn.addEventListener("click", async () => {
        rawOpen = !rawOpen;
        rawDrawer.hidden = !rawOpen;
        rawToggleBtn.classList.toggle("is-active", rawOpen);
        if (rawOpen) {
          rawArea.value = await buildMarkdownDoc();
          rawEdited = false;
        }
      });

      ribbon.querySelectorAll<HTMLButtonElement>("[data-ie-fmt]").forEach((btn) => {
        btn.addEventListener("mousedown", (ev) => ev.preventDefault());
        btn.addEventListener("click", () => {
          const kind = btn.dataset.ieFmt;
          let changed = false;
          if (kind === "strong" || kind === "em" || kind === "code") {
            changed = wrapSelectionInline(kind);
          } else if (kind === "link") {
            changed = insertOrEditLink(contentEl);
          }
          if (changed) {
            rawEdited = false;
            markDirty();
          }
        });
      });

      async function doSave(): Promise<void> {
        if (saving) return;
        saving = true;
        saveBtn.disabled = true;
        setStatus(statusEl, "Saving to GitHub…", "muted");
        try {
          const nextRaw = await buildMarkdownDoc();
          const r = await fetch("/api/cms/save", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              id: cmsId,
              expectedBase: baseSha,
              raw: nextRaw,
              summary: summaryInput.value.trim() || undefined,
            }),
          });
          const res = (await r.json()) as {
            ok?: boolean;
            baseSha?: string;
            sha?: string;
            error?: string;
          };
          if (!r.ok || !res.ok) {
            setStatus(statusEl, res.error || `Save failed (${r.status}).`, "err");
            return;
          }
          baseSha = res.baseSha || res.sha || baseSha;
          const yamlMod = await import("js-yaml");
          const yaml = yamlMod.default ?? yamlMod;
          try {
            const parsed = yaml.load(splitRawDoc(nextRaw).fmText);
            if (parsed && typeof parsed === "object") fm = parsed as Record<string, unknown>;
          } catch {}
          dirty = false;
          rawEdited = false;
          summaryInput.value = "";
          savedTitle = titleEl?.textContent || savedTitle;
          savedHtml = contentEl ? contentEl.innerHTML : savedHtml;
          savedHeroCaps = heroCaps.map((c) => c.textContent || "");

          const shortSha = (res.sha || baseSha).slice(0, 7);
          const nowDraft = fm.draft === true;
          document.querySelectorAll<HTMLElement>(".article-draft-badge").forEach((b) => {
            b.hidden = !nowDraft;
          });
          setStatus(statusEl, `Saved (${shortSha}). Changes are live on this page and deploying.`, "ok");
        } catch {
          setStatus(statusEl, "Network error saving changes.", "err");
        } finally {
          saving = false;
          saveBtn.disabled = false;
        }
      }

      const teardownEditable = () => {
        document.documentElement.classList.remove("is-live-editing");
        document.removeEventListener("selectionchange", onSelectionChange);
        if (titleEl) {
          titleEl.removeAttribute("contenteditable");
          titleEl.removeEventListener("input", onInput);
          titleEl.removeEventListener("keydown", onSingleLineKey);
          titleEl.removeEventListener("paste", onPastePlain);
        }
        heroCaps.forEach((cap) => {
          cap.removeAttribute("contenteditable");
          cap.removeEventListener("input", onInput);
          cap.removeEventListener("keydown", onSingleLineKey);
          cap.removeEventListener("paste", onPastePlain);
        });
        contentEl.removeAttribute("contenteditable");
        contentEl.removeEventListener("input", onInput);
        contentEl.removeEventListener("click", onContentClick);
        contentEl.removeEventListener("paste", onPastePlain);
        contentEl.querySelectorAll<HTMLElement>("[contenteditable]").forEach((el) => {
          el.removeAttribute("contenteditable");
        });
        window.removeEventListener("keydown", onKeyDown);
        chatBox.remove();
      };

      const closeEditor = () => {
        if (dirty && !window.confirm("Discard unsaved edits?")) return;
        const restore = dirty;
        teardownEditable();
        if (restore) {
          if (titleEl) titleEl.textContent = savedTitle;
          contentEl.innerHTML = savedHtml;
          heroCaps.forEach((cap, i) => {
            cap.textContent = savedHeroCaps[i] ?? "";
          });
        }
        ribbon.remove();
        activeHost = null;
        closeActive = null;
        toggleChatFn = null;
        dirty = false;
        toggleBtn!.textContent = "Live edit";
        if (topAiBtn) topAiBtn.textContent = "Ask AI";
        if (window.location.search.includes("edit=")) {
          const clean = new URL(window.location.href);
          clean.searchParams.delete("edit");
          window.history.replaceState({}, "", clean.pathname + clean.search + clean.hash);
        }
      };

      closeActive = closeEditor;
      saveBtn.addEventListener("click", () => void doSave());
      ribbon.querySelector("[data-ie-close]")?.addEventListener("click", closeEditor);

      if (opts.openAi) setChatOpen(true);
    } finally {
      opening = false;
      delete toggleBtn!.dataset.ieBusy;
      if (!activeHost) {
        toggleBtn!.textContent = "Live edit";
        if (topAiBtn) topAiBtn.textContent = "Ask AI";
      }
    }
  }

  async function openAiChat(): Promise<void> {
    if (activeHost && toggleChatFn) {
      toggleChatFn();
      return;
    }
    await toggle({ openAi: true });
  }

  if (!isDraft) {
    void checkAuth().then((auth) => {
      if (auth.authed && auth.user && (auth.user.fullEditor || auth.user.wikiAdmin)) {
        bar.hidden = false;
      }
    });
  }

  const editParam = new URLSearchParams(window.location.search).get("edit");
  if (editParam === "1" || editParam === "ai") {
    bar.hidden = false;
    void toggle({ openAi: editParam === "ai" });
  }

  return { toggle, openAiChat };
}

export function initInlineEdit(bar: HTMLElement): void {
  const ed = createInlineEditor(bar);
  const toggleBtn = bar.querySelector<HTMLButtonElement>("[data-inline-edit-toggle]");
  const aiBtn = bar.querySelector<HTMLButtonElement>("[data-inline-ai-open]");
  toggleBtn?.addEventListener("click", () => void ed.toggle());
  aiBtn?.addEventListener("click", () => void ed.openAiChat());
}
