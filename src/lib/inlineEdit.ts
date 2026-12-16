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

export function initInlineEdit(bar: HTMLElement): void {
  const cmsId = bar.dataset.cmsId || "";
  const cmsAt = bar.dataset.cmsAt || window.location.pathname;
  const isDraft = bar.dataset.isDraft === "1";
  const toggleBtn = bar.querySelector<HTMLButtonElement>("[data-inline-edit-toggle]");
  if (!cmsId || !toggleBtn) return;

  let cachedAuth: CmsAuthInfo | null = null;
  let activeHost: HTMLElement | null = null;
  let closeActive: (() => void) | null = null;
  let dirty = false;

  async function checkAuth(): Promise<CmsAuthInfo> {
    if (cachedAuth) return cachedAuth;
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
    const article = document.querySelector<HTMLElement>(".modal-body--article, .project-split-inner");
    if (!article) return;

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
    box.querySelector("[data-ie-close]")?.addEventListener("click", () => {
      box.remove();
      activeHost = null;
      closeActive = null;
    });
    const contentEl = article.querySelector<HTMLElement>(".modal-content");
    if (contentEl && contentEl.parentNode) {
      contentEl.parentNode.insertBefore(box, contentEl);
    } else {
      article.prepend(box);
    }
    activeHost = box;
    closeActive = () => {
      box.remove();
      activeHost = null;
      closeActive = null;
    };
  }

  async function openEditor(): Promise<void> {
    if (activeHost && closeActive) {
      closeActive();
      return;
    }

    const auth = await checkAuth();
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

    const panel = document.createElement("section");
    panel.className = "inline-edit-panel";
    panel.innerHTML = `
      <div class="inline-edit-bar">
        <span class="inline-edit-status" data-ie-status data-tone="muted">Loading page source…</span>
        <button type="button" class="item-action-btn" data-ie-close>Close</button>
      </div>
    `;
    contentEl.parentNode!.insertBefore(panel, contentEl);
    activeHost = panel;
    toggleBtn!.textContent = "Close editor";

    let savedHtml = origHtml;
    let savedTitle = origTitle;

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

    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "s") {
        ev.preventDefault();
        void doSave();
      }
    };

    panel.querySelector("[data-ie-close]")?.addEventListener("click", closeEditor);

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
    let bodyText = doc.body ?? splitRawDoc(doc.raw || "").body;
    let rawText = doc.raw || "";
    let rawMode = false;
    let saving = false;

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

    const renderLivePreview = () => {
      const mdBody = rawMode ? splitRawDoc(rawArea.value).body : bodyArea.value;
      if (titleEl) {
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
      contentEl.innerHTML = html;
    };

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
          <span>Article body (Markdown — live preview updates right below)</span>
          <textarea data-ie-body rows="16" spellcheck="true"></textarea>
        </label>
      </div>

      <div class="inline-edit-fields" data-ie-raw-wrap hidden>
        <label class="inline-edit-field">
          <span>Full file (YAML frontmatter + Markdown)</span>
          <textarea data-ie-raw rows="22" spellcheck="false"></textarea>
        </label>
      </div>

      <div class="inline-edit-foot">
        <input type="text" class="inline-edit-summary" data-ie-summary placeholder="Optional commit note (e.g. tighten intro)" />
        <span class="inline-edit-status" data-ie-status data-tone="muted">Live preview active below. Press ⌘S to save to main.</span>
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
    const modeBtns = Array.from(panel.querySelectorAll<HTMLButtonElement>("[data-ie-mode]"));

    titleInput.value = String(fm.title || origTitle);
    descInput.value = String(fm.desc || "");
    bodyArea.value = bodyText;
    rawArea.value = rawText;
    draftCheck.checked = fm.draft === true;

    const markDirty = () => {
      dirty = true;
      setStatus(statusEl, "Unsaved changes — press Save (⌘S) to commit to main.", "muted");
      renderLivePreview();
    };

    titleInput.addEventListener("input", markDirty);
    descInput.addEventListener("input", () => {
      dirty = true;
      setStatus(statusEl, "Unsaved changes — press Save (⌘S) to commit to main.", "muted");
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
        draftCheck.checked ? "Marked as unlisted draft — press Save to apply." : "Will publish live on /blog — press Save to apply.",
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
        renderLivePreview();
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
          `Saved (${shortSha}). Cloudflare is deploying — your changes are already shown below.`,
          "ok",
        );
      } catch {
        setStatus(statusEl, "Network error saving changes.", "err");
      } finally {
        saving = false;
        saveBtn.disabled = false;
      }
    }

    saveBtn.addEventListener("click", () => void doSave());
    panel.querySelector("[data-ie-close]")?.addEventListener("click", closeEditor);
    window.addEventListener("keydown", onKeyDown);
  }

  toggleBtn.addEventListener("click", () => void openEditor());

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
    void openEditor();
  }
}
