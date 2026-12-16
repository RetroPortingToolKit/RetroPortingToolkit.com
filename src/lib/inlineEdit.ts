// True in-place WYSIWYG live editor for blog, game, and hardware detail pages.
// Click "Live edit" -> click directly on the headline, paragraphs, lists, headings,
// or media captions on the page and edit them in place. Zero separate preview box.
// Lazy-loaded ONLY on pages with [data-inline-edit-bar]; js-yaml is imported only when saving
// or opening the optional Raw YAML drawer.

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
 * Tag every rendered figure and fenced code block with its original Markdown URL/fence
 * and configure contentEditable boundaries so media stays live and unbreakable while
 * captions and prose remain directly editable in place.
 */
function prepareInPlaceDom(
  contentEl: HTMLElement,
  bodyMd: string,
): { origByBase: Map<string, string> } {
  const { ordered: mdUrls, byBase } = extractMarkdownMediaUrls(bodyMd);
  const mdFences = extractMarkdownFences(bodyMd);

  const figures = Array.from(contentEl.querySelectorAll<HTMLElement>(".md-figure"));
  figures.forEach((fig, i) => {
    fig.contentEditable = "false";
    const vid = fig.querySelector<HTMLVideoElement>("video");
    const img = fig.querySelector<HTMLImageElement>("img");
    const ytBtn = fig.querySelector<HTMLElement>("[data-yt-embed]");
    const iframe = fig.querySelector<HTMLIFrameElement>("iframe");

    let resolvedOrig = "";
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

    const cap = fig.querySelector<HTMLElement>(".md-figcaption");
    if (cap) {
      cap.contentEditable = "true";
      cap.setAttribute("spellcheck", "true");
    }
  });

  const codeFigs = Array.from(contentEl.querySelectorAll<HTMLElement>("figure.md-code"));
  codeFigs.forEach((fig, i) => {
    if (mdFences[i]) fig.dataset.mdFence = mdFences[i];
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

export function createInlineEditor(bar: HTMLElement): { toggle: () => Promise<void> } {
  const cmsId = bar.dataset.cmsId || "";
  const cmsAt = bar.dataset.cmsAt || window.location.pathname;
  const isDraft = bar.dataset.isDraft === "1";
  const toggleBtn = bar.querySelector<HTMLButtonElement>("[data-inline-edit-toggle]");
  if (!cmsId || !toggleBtn) return { toggle: async () => {} };

  const mount = getMountHost(bar);
  let cachedAuth: CmsAuthInfo | null = null;
  let activeHost: HTMLElement | null = null;
  let closeActive: (() => void) | null = null;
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

  function showSignInPrompt(auth: CmsAuthInfo): void {
    activeHost?.remove();
    const box = document.createElement("section");
    box.className = "inline-edit-panel inline-edit-panel--auth";
    const nextUrl = `${window.location.pathname}?edit=1`;
    const ghHref = `/api/cms/auth/github/start?next=${encodeURIComponent(nextUrl)}`;
    const cmsHref = `/admin?at=${encodeURIComponent(cmsAt)}`;
    box.innerHTML = `
      <div class="inline-edit-bar">
        <strong>Sign in to live edit directly on this page</strong>
        <button type="button" class="item-action-btn" data-ie-close>Close</button>
      </div>
      <p class="inline-edit-hint">
        Sign in with your GitHub maintainer account and you will land right back here ready to click and edit any text in place.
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
    };
    box.querySelector("[data-ie-close]")?.addEventListener("click", close);
    mount.replaceChildren(box);
    activeHost = box;
    closeActive = close;
    toggleBtn!.textContent = "Close";
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function toggle(): Promise<void> {
    if (opening) return;
    if (activeHost && closeActive) {
      closeActive();
      return;
    }

    opening = true;
    toggleBtn!.dataset.ieBusy = "1";
    toggleBtn!.textContent = "Opening…";

    try {
      const auth = await checkAuth(true);
      if (!auth.authed || !auth.user) {
        showSignInPrompt(auth);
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

      // Mount slim sticky ribbon right away with loading status.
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
          toggleBtn!.textContent = "Live edit";
        };
        ribbon.querySelector("[data-ie-close]")?.addEventListener("click", closeActive);
        return;
      }

      const origTitle = titleEl?.textContent || "";
      const origHtml = contentEl.innerHTML;
      const origHeroCaps = heroCaps.map((c) => c.textContent || "");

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
            <span class="inline-edit-status" data-ie-status data-tone="muted">Live editing: click any text on the page to edit.</span>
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
      const rawToggleBtn = ribbon.querySelector<HTMLButtonElement>("[data-ie-raw-toggle]")!;
      const rawDrawer = ribbon.querySelector<HTMLElement>("[data-ie-raw-drawer]")!;
      const rawArea = ribbon.querySelector<HTMLTextAreaElement>("[data-ie-raw]")!;
      const summaryInput = ribbon.querySelector<HTMLInputElement>("[data-ie-summary]")!;
      const saveBtn = ribbon.querySelector<HTMLButtonElement>("[data-ie-save]")!;

      draftCheck.checked = fm.draft === true;

      const markDirty = (msg = "Unsaved edits. Press Save (⌘S) to publish to main.") => {
        dirty = true;
        setStatus(statusEl, msg, "muted");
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

      // Plain-text paste so pasting never injects ugly inline styles.
      const onPastePlain = (ev: ClipboardEvent) => {
        ev.preventDefault();
        const text = ev.clipboardData?.getData("text/plain") ?? "";
        if (text) document.execCommand("insertText", false, text);
      };

      // Prevent newlines in single-line title / hero captions.
      const onSingleLineKey = (ev: KeyboardEvent) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          (ev.currentTarget as HTMLElement).blur();
        }
      };

      // Clicking a link inside editable prose places the caret to edit its text instead of navigating.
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
        // Keep current page text selection alive when clicking toolbar buttons.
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
        dirty = false;
        toggleBtn!.textContent = "Live edit";
        if (window.location.search.includes("edit=1")) {
          const clean = new URL(window.location.href);
          clean.searchParams.delete("edit");
          window.history.replaceState({}, "", clean.pathname + clean.search + clean.hash);
        }
      };

      closeActive = closeEditor;
      saveBtn.addEventListener("click", () => void doSave());
      ribbon.querySelector("[data-ie-close]")?.addEventListener("click", closeEditor);
    } finally {
      opening = false;
      delete toggleBtn!.dataset.ieBusy;
      if (!activeHost) toggleBtn!.textContent = "Live edit";
    }
  }

  // On published pages, reveal the edit bar quietly for signed-in maintainers only.
  if (!isDraft) {
    void checkAuth().then((auth) => {
      if (auth.authed && auth.user && (auth.user.fullEditor || auth.user.wikiAdmin)) {
        bar.hidden = false;
      }
    });
  }

  // Returning from OAuth with ?edit=1 enables in-place live editing right away.
  if (new URLSearchParams(window.location.search).get("edit") === "1") {
    bar.hidden = false;
    void toggle();
  }

  return { toggle };
}

export function initInlineEdit(bar: HTMLElement): void {
  const ed = createInlineEditor(bar);
  const toggleBtn = bar.querySelector<HTMLButtonElement>("[data-inline-edit-toggle]");
  toggleBtn?.addEventListener("click", () => void ed.toggle());
}
