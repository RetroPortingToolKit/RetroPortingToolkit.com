// Zero-React inline live editor for blog, game, and hardware detail pages.
// Lazy-loaded ONLY on pages with [data-inline-edit-bar]; js-yaml and marked
// are dynamically imported ONLY when the user actually enters Live Edit mode.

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

const VIDEO_EXT_RE = /\.(?:mp4|webm|mov)(?:$|[?#])/i;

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

/**
 * Scrape built hashed `/media/<name>-<hash>.<ext>` URLs from the initial DOM
 * so relative `./clip.mp4` and `./shot.webp` links keep working during live preview.
 */
function buildMediaMap(root: HTMLElement | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!root) return map;
  root.querySelectorAll<HTMLImageElement | HTMLVideoElement>("img[src], video[src]").forEach((el) => {
    const src = el.getAttribute("src") || "";
    const file = src.split("/").pop()?.split(/[?#]/)[0] || "";
    if (!file) return;
    map.set(file, src);
    // Astro media helper appends `-<10hex>` before the extension: `wo-xl-a1b2c3d4e5.mp4` -> `wo-xl.mp4`
    const unhashed = file.replace(/-[0-9a-f]{8,16}(\.[a-z0-9]+)$/i, "$1");
    if (unhashed !== file) map.set(unhashed, src);
  });
  return map;
}

function resolveMediaUrl(rawSrc: string, mediaMap: Map<string, string>): string {
  if (/^https?:\/\//i.test(rawSrc) || rawSrc.startsWith("/")) return rawSrc;
  const clean = rawSrc.replace(/^\.\//, "");
  return mediaMap.get(clean) || rawSrc;
}

function upgradePreviewMedia(container: HTMLElement, mediaMap: Map<string, string>): void {
  container.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    const rawSrc = img.getAttribute("src") || "";
    const resolved = resolveMediaUrl(rawSrc, mediaMap);
    const alt = img.getAttribute("alt") || "";
    if (VIDEO_EXT_RE.test(rawSrc) || VIDEO_EXT_RE.test(resolved)) {
      const fig = document.createElement("figure");
      fig.className = "md-figure";
      const vid = document.createElement("video");
      vid.className = "md-inline-video";
      vid.src = resolved;
      vid.autoplay = true;
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.controls = true;
      vid.preload = "metadata";
      if (alt) vid.setAttribute("aria-label", alt);
      fig.appendChild(vid);
      if (alt) {
        const cap = document.createElement("figcaption");
        cap.className = "md-figcaption";
        cap.textContent = alt;
        fig.appendChild(cap);
      }
      const p = img.parentElement;
      if (p && p.tagName === "P" && p.childNodes.length === 1) p.replaceWith(fig);
      else img.replaceWith(fig);
    } else if (resolved !== rawSrc) {
      img.src = resolved;
    }
  });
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
        <strong>Sign in to live edit this page</strong>
        <button type="button" class="item-action-btn" data-ie-close>Close</button>
      </div>
      <p class="inline-edit-hint">
        Sign in with your GitHub maintainer account and you will land right back here with the live editor open.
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
      if (!article || !contentEl) {
        window.location.href = `/admin?at=${encodeURIComponent(cmsAt)}`;
        return;
      }

      const origTitle = titleEl?.textContent || "";
      const origHtml = contentEl.innerHTML;
      const mediaMap = buildMediaMap(contentEl);

      const panel = document.createElement("section");
      panel.className = "inline-edit-panel";
      panel.innerHTML = `
        <div class="inline-edit-bar">
          <span class="inline-edit-status" data-ie-status data-tone="muted">Loading page source…</span>
          <button type="button" class="item-action-btn" data-ie-close>Close</button>
        </div>
      `;
      mount.replaceChildren(panel);
      activeHost = panel;
      toggleBtn!.textContent = "Close editor";
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });

      let savedHtml = origHtml;
      let savedTitle = origTitle;

      const onKeyDown = (ev: KeyboardEvent) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "s") {
          ev.preventDefault();
          void doSaveRef?.();
        }
      };

      const closeEditor = () => {
        if (dirty && !window.confirm("Discard unsaved edits?")) return;
        if (dirty) {
          if (titleEl) titleEl.textContent = savedTitle;
          contentEl.innerHTML = savedHtml;
        }
        panel.remove();
        activeHost = null;
        closeActive = null;
        dirty = false;
        toggleBtn!.textContent = "Live edit";
        window.removeEventListener("keydown", onKeyDown);
        if (window.location.search.includes("edit=1")) {
          const clean = new URL(window.location.href);
          clean.searchParams.delete("edit");
          window.history.replaceState({}, "", clean.pathname + clean.search + clean.hash);
        }
      };
      closeActive = closeEditor;
      panel.querySelector("[data-ie-close]")?.addEventListener("click", closeEditor);

      let doSaveRef: (() => Promise<void>) | null = null;
      let doc: CmsReadDoc;
      try {
        const r = await fetch(`/api/cms/read?id=${encodeURIComponent(cmsId)}`, {
          credentials: "same-origin",
        });
        doc = (await r.json()) as CmsReadDoc;
        if (!r.ok || doc.error || doc.type !== "markdown") {
          const st = panel.querySelector<HTMLElement>("[data-ie-status]");
          if (st) setStatus(st, doc.error || `Could not open editor (${r.status}).`, "err");
          return;
        }
      } catch {
        const st = panel.querySelector<HTMLElement>("[data-ie-status]");
        if (st) setStatus(st, "Network error loading page source.", "err");
        return;
      }

      const [yamlMod, markedMod] = await Promise.all([import("js-yaml"), import("marked")]);
      const yaml = yamlMod.default ?? yamlMod;
      const marked = markedMod.marked;

      let baseSha = doc.baseSha;
      let fm: Record<string, unknown> = { ...(doc.frontmatter || {}) };
      const bodyText = doc.body ?? splitRawDoc(doc.raw || "").body;
      let rawText = doc.raw || "";
      let rawMode = false;
      let saving = false;

      panel.innerHTML = `
        <div class="inline-edit-bar">
          <div class="inline-edit-modes" role="tablist" aria-label="Editor mode">
            <button type="button" class="inline-edit-tab is-active" data-ie-mode="visual">Edit + live preview</button>
            <button type="button" class="inline-edit-tab" data-ie-mode="raw">Raw YAML</button>
          </div>
          <div class="inline-edit-controls">
            <label class="inline-edit-draft-toggle">
              <input type="checkbox" data-ie-draft />
              <span>Draft (unlisted)</span>
            </label>
            <a class="item-action-btn" href="${escapeHtml(`/admin?at=${encodeURIComponent(cmsAt)}`)}">Full CMS</a>
            <button type="button" class="item-action-btn item-action-btn--primary" data-ie-save>Save</button>
            <button type="button" class="item-action-btn" data-ie-close>Done</button>
          </div>
        </div>

        <div class="inline-edit-split">
          <div class="inline-edit-col">
            <div class="inline-edit-fields" data-ie-visual>
              <label class="inline-edit-field">
                <span>Title</span>
                <input type="text" data-ie-title />
              </label>
              <label class="inline-edit-field">
                <span>Card description</span>
                <input type="text" data-ie-desc />
              </label>
              <label class="inline-edit-field">
                <span>Article body (Markdown)</span>
                <textarea data-ie-body rows="18" spellcheck="true"></textarea>
              </label>
            </div>

            <div class="inline-edit-fields" data-ie-raw-wrap hidden>
              <label class="inline-edit-field">
                <span>Full file (YAML frontmatter + Markdown)</span>
                <textarea data-ie-raw rows="24" spellcheck="false"></textarea>
              </label>
            </div>
          </div>

          <div class="inline-edit-preview-col">
            <div class="inline-edit-preview-head">Live preview (page below updates too)</div>
            <div class="inline-edit-preview-body modal-content" data-ie-preview></div>
          </div>
        </div>

        <div class="inline-edit-foot">
          <input type="text" class="inline-edit-summary" data-ie-summary placeholder="Optional commit note (e.g. tighten intro)" />
          <span class="inline-edit-status" data-ie-status data-tone="muted">Live preview active. Press ⌘S to save to main.</span>
        </div>
      `;

      const titleInput = panel.querySelector<HTMLInputElement>("[data-ie-title]")!;
      const descInput = panel.querySelector<HTMLInputElement>("[data-ie-desc]")!;
      const bodyArea = panel.querySelector<HTMLTextAreaElement>("[data-ie-body]")!;
      const rawArea = panel.querySelector<HTMLTextAreaElement>("[data-ie-raw]")!;
      const draftCheck = panel.querySelector<HTMLInputElement>("[data-ie-draft]")!;
      const summaryInput = panel.querySelector<HTMLInputElement>("[data-ie-summary]")!;
      const statusEl = panel.querySelector<HTMLElement>("[data-ie-status]")!;
      const saveBtn = panel.querySelector<HTMLButtonElement>("[data-ie-save]")!;
      const visualWrap = panel.querySelector<HTMLElement>("[data-ie-visual]")!;
      const rawWrap = panel.querySelector<HTMLElement>("[data-ie-raw-wrap]")!;
      const previewEl = panel.querySelector<HTMLElement>("[data-ie-preview]")!;
      const modeBtns = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-ie-mode]"));

      titleInput.value = String(fm.title || origTitle);
      descInput.value = String(fm.desc || "");
      bodyArea.value = bodyText;
      rawArea.value = rawText;
      draftCheck.checked = fm.draft === true;

      const buildRaw = (): string => {
        if (rawMode) return rawText;
        const nextFm: Record<string, unknown> = { ...fm };
        nextFm.title = titleInput.value.trim() || String(fm.title || "");
        const descVal = descInput.value.trim();
        if (descVal) nextFm.desc = descVal;
        else delete nextFm.desc;
        if (draftCheck.checked) nextFm.draft = true;
        else delete nextFm.draft;
        const dumped = yaml.dump(nextFm, { lineWidth: 120, noRefs: true }).trimEnd();
        return `---\n${dumped}\n---\n\n${bodyArea.value.trimStart()}`;
      };

      const renderLivePreview = (updateArticle = true) => {
        const mdBody = rawMode ? splitRawDoc(rawArea.value).body : bodyArea.value;
        if (updateArticle && titleEl) {
          if (rawMode) {
            try {
              const parsed = yaml.load(splitRawDoc(rawArea.value).fmText) as Record<string, unknown> | null;
              if (parsed && typeof parsed.title === "string" && parsed.title.trim()) {
                titleEl.textContent = parsed.title.trim();
              }
            } catch {}
          } else {
            titleEl.textContent = titleInput.value || origTitle;
          }
        }
        const html = marked.parse(mdBody, { async: false }) as string;
        previewEl.innerHTML = html;
        upgradePreviewMedia(previewEl, mediaMap);
        if (updateArticle) {
          contentEl.innerHTML = html;
          upgradePreviewMedia(contentEl, mediaMap);
        }
      };

      renderLivePreview(false);

      const markDirty = () => {
        dirty = true;
        setStatus(statusEl, "Unsaved changes. Press Save (⌘S) to commit to main.", "muted");
        renderLivePreview(true);
      };

      titleInput.addEventListener("input", markDirty);
      descInput.addEventListener("input", () => {
        dirty = true;
        setStatus(statusEl, "Unsaved changes. Press Save (⌘S) to commit to main.", "muted");
      });
      bodyArea.addEventListener("input", markDirty);
      rawArea.addEventListener("input", () => {
        rawText = rawArea.value;
        markDirty();
      });
      draftCheck.addEventListener("change", () => {
        dirty = true;
        setStatus(
          statusEl,
          draftCheck.checked ? "Marked as unlisted draft. Press Save to apply." : "Will publish live on /blog. Press Save to apply.",
          "muted",
        );
      });

      for (const btn of modeBtns) {
        btn.addEventListener("click", () => {
          const nextRaw = btn.dataset.ieMode === "raw";
          if (nextRaw === rawMode) return;
          if (nextRaw) {
            rawText = buildRaw();
            rawArea.value = rawText;
          } else {
            const split = splitRawDoc(rawArea.value);
            try {
              const parsed = yaml.load(split.fmText);
              if (parsed && typeof parsed === "object") {
                fm = parsed as Record<string, unknown>;
                titleInput.value = String(fm.title || "");
                descInput.value = String(fm.desc || "");
                draftCheck.checked = fm.draft === true;
              }
            } catch {
              setStatus(statusEl, "Fix YAML syntax before switching back to structured view.", "err");
              return;
            }
            bodyArea.value = split.body;
          }
          rawMode = nextRaw;
          visualWrap.hidden = rawMode;
          rawWrap.hidden = !rawMode;
          for (const b of modeBtns) b.classList.toggle("is-active", b === btn);
          renderLivePreview(true);
        });
      }

      async function doSave(): Promise<void> {
        if (saving) return;
        saving = true;
        saveBtn.disabled = true;
        setStatus(statusEl, "Saving to GitHub…", "muted");
        try {
          const nextRaw = buildRaw();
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
          const res = (await r.json()) as { ok?: boolean; baseSha?: string; sha?: string; error?: string };
          if (!r.ok || !res.ok) {
            setStatus(statusEl, res.error || `Save failed (${r.status}).`, "err");
            return;
          }
          baseSha = res.baseSha || res.sha || baseSha;
          rawText = nextRaw;
          const split = splitRawDoc(nextRaw);
          try {
            const parsed = yaml.load(split.fmText);
            if (parsed && typeof parsed === "object") fm = parsed as Record<string, unknown>;
          } catch {}
          dirty = false;
          summaryInput.value = "";
          savedHtml = contentEl ? contentEl.innerHTML : savedHtml;
          savedTitle = titleEl?.textContent || origTitle;
          const shortSha = (res.sha || baseSha).slice(0, 7);
          const badges = document.querySelectorAll<HTMLElement>(".article-draft-badge");
          const nowDraft = fm.draft === true;
          badges.forEach((b) => {
            b.hidden = !nowDraft;
          });
          setStatus(
            statusEl,
            `Saved (${shortSha}). Cloudflare is deploying and your changes are already live below.`,
            "ok",
          );
        } catch {
          setStatus(statusEl, "Network error saving changes.", "err");
        } finally {
          saving = false;
          saveBtn.disabled = false;
        }
      }

      doSaveRef = doSave;
      saveBtn.addEventListener("click", () => void doSave());
      panel.querySelector("[data-ie-close]")?.addEventListener("click", closeEditor);
      window.addEventListener("keydown", onKeyDown);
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

  // Returning from OAuth with ?edit=1 opens the live editor right away.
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
