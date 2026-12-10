import { searchEntries } from "./searchQuery";
import type { SearchEntry } from "./types";

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const saveData = () =>
  Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);

/* ----------------------------- 1. Theme toggle ----------------------------- */
function applyTheme(next: "light" | "dark" | "system") {
  if (next === "system") {
    localStorage.removeItem("theme");
    document.documentElement.removeAttribute("data-theme");
  } else {
    localStorage.setItem("theme", next);
    document.documentElement.setAttribute("data-theme", next);
  }
}

function currentEffectiveTheme(): "light" | "dark" {
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "light" || attr === "dark") return attr;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyTheme(currentEffectiveTheme() === "dark" ? "light" : "dark");
  });
});

/* ------------------------ 2. Floating scrolled nav ------------------------- */
const navWrap = document.querySelector<HTMLElement>("[data-nav-wrap]");
if (navWrap) {
  let raf = 0;
  const sync = () => {
    raf = 0;
    navWrap.classList.toggle("scrolled", window.scrollY > 30);
  };
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(sync);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  sync();
}

/* --------------------- 3. Hero video pause & parallax ---------------------- */
const heroVideo = document.querySelector<HTMLVideoElement>("[data-hero-video]");
const heroPause = document.querySelector<HTMLButtonElement>("[data-hero-pause]");
if (heroVideo) {
  if (prefersReducedMotion() || saveData()) {
    heroVideo.pause();
    if (heroPause) {
      heroPause.textContent = "Play";
      heroPause.setAttribute("aria-pressed", "true");
    }
  }
  heroPause?.addEventListener("click", () => {
    if (heroVideo.paused) {
      heroVideo.play().catch(() => {});
      heroPause.textContent = "Pause";
      heroPause.setAttribute("aria-pressed", "false");
    } else {
      heroVideo.pause();
      heroPause.textContent = "Play";
      heroPause.setAttribute("aria-pressed", "true");
    }
  });
}

/* --------- 4. Native lazy card preview videos (zero mp4box/WebCodecs) ------ */
if (!prefersReducedMotion() && !saveData()) {
  const videoCards = Array.from(document.querySelectorAll<HTMLElement>("a.tvcard[data-card-video]"));
  if (videoCards.length) {
    const startCard = (card: HTMLElement) => {
      const v = card.querySelector<HTMLVideoElement>("video.tvcard-video");
      if (!v) return;
      if (!v.src && v.dataset.src) {
        v.src = v.dataset.src;
        v.load();
      }
      v.muted = true;
      v.play()
        .then(() => v.classList.add("is-playing"))
        .catch(() => {});
    };
    const stopCard = (card: HTMLElement) => {
      const v = card.querySelector<HTMLVideoElement>("video.tvcard-video");
      if (!v) return;
      v.pause();
      v.classList.remove("is-playing");
    };

    const isTouch = !window.matchMedia("(hover: hover)").matches;
    if (isTouch && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting) startCard(e.target as HTMLElement);
            else stopCard(e.target as HTMLElement);
          }
        },
        { rootMargin: "10% 0px", threshold: 0.25 },
      );
      videoCards.forEach((c) => io.observe(c));
    } else {
      for (const card of videoCards) {
        card.addEventListener("pointerenter", () => startCard(card));
        card.addEventListener("pointerleave", () => stopCard(card));
        card.addEventListener("focusin", () => startCard(card));
        card.addEventListener("focusout", () => stopCard(card));
      }
    }
  }
}

/* --------------------- 5. Games filter & sort controls --------------------- */
const gamesGrid = document.querySelector<HTMLElement>("[data-games-grid]");
const platformSelect = document.querySelector<HTMLSelectElement>("[data-games-filter]");
const sortSelect = document.querySelector<HTMLSelectElement>("[data-games-sort]");
const gamesCount = document.querySelector<HTMLElement>("[data-games-count]");
if (gamesGrid && platformSelect && sortSelect) {
  const cards = Array.from(gamesGrid.querySelectorAll<HTMLElement>("a.tvcard"));
  const updateGames = () => {
    const filter = platformSelect.value;
    const sort = sortSelect.value as "updated" | "added" | "name";
    const sorted = [...cards].sort((a, b) => {
      if (sort === "name") return (a.dataset.title || "").localeCompare(b.dataset.title || "");
      return (b.dataset[sort] || "").localeCompare(a.dataset[sort] || "");
    });
    let visible = 0;
    for (const card of sorted) {
      const show = filter === "All" || card.dataset.group === filter;
      card.hidden = !show;
      if (show) visible++;
      gamesGrid.appendChild(card);
    }
    if (gamesCount) gamesCount.textContent = String(visible);
  };
  platformSelect.addEventListener("change", updateGames);
  sortSelect.addEventListener("change", updateGames);
  updateGames();
}

/* ------------------ 6. Code copy & click-to-play YouTube ------------------- */
document.addEventListener("click", (e) => {
  const target = e.target as HTMLElement | null;
  if (!target) return;

  const copyBtn = target.closest<HTMLButtonElement>("[data-code-copy]");
  if (copyBtn) {
    const code = copyBtn.closest(".md-code")?.querySelector("pre code")?.textContent ?? "";
    navigator.clipboard
      ?.writeText(code)
      .then(() => {
        copyBtn.dataset.state = "copied";
        const label = copyBtn.querySelector(".md-code-copy-label");
        if (label) label.textContent = "Copied";
        setTimeout(() => {
          delete copyBtn.dataset.state;
          if (label) label.textContent = "Copy";
        }, 1600);
      })
      .catch(() => {
        copyBtn.dataset.state = "failed";
      });
    return;
  }

  const ytBtn = target.closest<HTMLButtonElement>("[data-yt-embed]");
  if (ytBtn) {
    const id = ytBtn.dataset.ytEmbed;
    const title = ytBtn.dataset.ytTitle || "Video";
    if (!id) return;
    const wrap = document.createElement("span");
    wrap.className = "md-embed";
    const iframe = document.createElement("iframe");
    iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0&modestbranding=1`;
    iframe.title = title;
    iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    iframe.allowFullscreen = true;
    wrap.appendChild(iframe);
    ytBtn.replaceWith(wrap);
    return;
  }

  const ytLink = target.closest<HTMLAnchorElement>("[data-yt-lightbox]");
  if (ytLink && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    const id = ytLink.dataset.ytLightbox;
    const dlg = document.getElementById("video-lightbox-dialog") as HTMLDialogElement | null;
    const mount = document.getElementById("video-lightbox-mount");
    if (id && dlg && mount) {
      e.preventDefault();
      mount.innerHTML = "";
      const iframe = document.createElement("iframe");
      iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0&modestbranding=1`;
      iframe.title = ytLink.textContent || "Video";
      iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
      iframe.allowFullscreen = true;
      mount.appendChild(iframe);
      dlg.showModal();
    }
    return;
  }

  const closeBtn = target.closest<HTMLElement>("[data-close-dialog]");
  if (closeBtn) {
    closeBtn.closest("dialog")?.close();
    return;
  }

  if (target.closest("[data-open-submit]")) {
    const dlg = document.getElementById("submit-recomp-dialog") as HTMLDialogElement | null;
    dlg?.showModal();
    return;
  }

  if (target.closest("[data-open-palette]")) {
    openPalette();
    return;
  }

  if (target.closest("[data-open-docs-nav]")) {
    const dlg = document.getElementById("docs-mobile-dialog") as HTMLDialogElement | null;
    dlg?.showModal();
    return;
  }

  const histBtn = target.closest<HTMLButtonElement>("[data-wiki-history]");
  if (histBtn?.dataset.wikiHistory) {
    const id = histBtn.dataset.wikiHistory;
    void import("./wikiHistory").then((m) => m.openWikiHistory(id));
  }
});

// Auto-open history if ?history is in the URL on a docs page
if (new URLSearchParams(window.location.search).has("history")) {
  const histBtn = document.querySelector<HTMLButtonElement>("[data-wiki-history]");
  if (histBtn?.dataset.wikiHistory) {
    const id = histBtn.dataset.wikiHistory;
    void import("./wikiHistory").then((m) => m.openWikiHistory(id));
  }
}

// Backdrop click & cleanup for all native <dialog>s
document.querySelectorAll<HTMLDialogElement>("dialog").forEach((dlg) => {
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
  if (dlg.id === "video-lightbox-dialog") {
    dlg.addEventListener("close", () => {
      const mount = document.getElementById("video-lightbox-mount");
      if (mount) mount.innerHTML = "";
    });
  }
});

/* ---------------- 7. Lazy Command & Search Palette (Cmd+K) ----------------- */
const paletteDialog = document.getElementById("search-palette-dialog") as HTMLDialogElement | null;
const paletteInput = document.getElementById("palette-input") as HTMLInputElement | null;
const paletteResults = document.getElementById("palette-results");

let searchCache: SearchEntry[] | null = null;
let activeIdx = 0;

interface PaletteRow {
  label: string;
  meta: string;
  snippet?: string;
  href?: string;
  action?: () => void;
}

function baseCommands(): PaletteRow[] {
  const rows: PaletteRow[] = [
    { label: "Home", meta: "Go to", href: "/" },
    { label: "Platforms", meta: "Go to", href: "/hardware" },
    { label: "Games", meta: "Go to", href: "/games" },
    { label: "Blog", meta: "Go to", href: "/blog" },
    { label: "Docs", meta: "Go to", href: "/docs" },
    { label: "Team", meta: "Go to", href: "/team" },
    { label: "Creators", meta: "Go to", href: "/creators" },
    {
      label: "Submit a recomp",
      meta: "Action",
      action: () => {
        paletteDialog?.close();
        (document.getElementById("submit-recomp-dialog") as HTMLDialogElement | null)?.showModal();
      },
    },
    {
      label: "Toggle light / dark theme",
      meta: "Theme",
      action: () => applyTheme(currentEffectiveTheme() === "dark" ? "light" : "dark"),
    },
    {
      label: "Copy page link",
      meta: "Action",
      action: () => void navigator.clipboard?.writeText(window.location.href),
    },
  ];
  if (window.location.pathname.startsWith("/docs/") && !window.location.pathname.endsWith(".md")) {
    rows.push({
      label: "View raw Markdown (.md)",
      meta: "Docs",
      href: `${window.location.pathname.replace(/\/$/, "")}.md`,
    });
  }
  rows.push({ label: "Open CMS editor", meta: "Admin", href: "/admin" });
  return rows;
}

let currentRows: PaletteRow[] = [];

function renderPalette(query: string) {
  if (!paletteResults) return;
  const q = query.trim();
  if (!q) {
    currentRows = baseCommands();
  } else {
    const cmdHits = baseCommands().filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
    const docHits: PaletteRow[] = (searchCache ? searchEntries(searchCache, q, 16) : []).map((h) => ({
      label: h.heading ? `${h.entry.title} › ${h.heading}` : h.entry.title,
      meta: h.entry.section ? `${h.entry.section} · ${h.entry.kind}` : h.entry.kind,
      snippet: h.snippet,
      href: h.href,
    }));
    currentRows = [...docHits, ...cmdHits];
  }
  activeIdx = 0;
  paletteResults.innerHTML = "";

  if (!currentRows.length) {
    const empty = document.createElement("div");
    empty.className = "palette-empty";
    empty.textContent = searchCache ? `No results for "${q}"` : "Loading search index…";
    paletteResults.appendChild(empty);
    return;
  }

  currentRows.forEach((row, idx) => {
    const el = document.createElement(row.href ? "a" : "button");
    el.className = `palette-item${idx === 0 ? " is-active" : ""}`;
    el.setAttribute("role", "option");
    el.dataset.idx = String(idx);
    if (row.href) (el as HTMLAnchorElement).href = row.href;
    else (el as HTMLButtonElement).type = "button";

    const top = document.createElement("span");
    top.className = "palette-item-top";
    const title = document.createElement("span");
    title.className = "palette-item-title";
    title.textContent = row.label;
    const meta = document.createElement("span");
    meta.className = "palette-item-meta";
    meta.textContent = row.meta;
    top.append(title, meta);
    el.appendChild(top);

    if (row.snippet) {
      const snip = document.createElement("span");
      snip.className = "palette-item-snippet";
      snip.textContent = row.snippet;
      el.appendChild(snip);
    }

    el.addEventListener("mouseenter", () => setActiveRow(idx));
    if (row.action) {
      el.addEventListener("click", () => {
        row.action?.();
        paletteDialog?.close();
      });
    }
    paletteResults.appendChild(el);
  });
}

function setActiveRow(next: number) {
  if (!paletteResults || !currentRows.length) return;
  activeIdx = (next + currentRows.length) % currentRows.length;
  paletteResults.querySelectorAll<HTMLElement>(".palette-item").forEach((el, i) => {
    el.classList.toggle("is-active", i === activeIdx);
    if (i === activeIdx) el.scrollIntoView({ block: "nearest" });
  });
}

async function openPalette() {
  if (!paletteDialog || !paletteInput) return;
  if (!paletteDialog.open) paletteDialog.showModal();
  paletteInput.value = "";
  renderPalette("");
  paletteInput.focus();
  if (!searchCache) {
    try {
      const r = await fetch("/search-index.json");
      if (r.ok) {
        searchCache = (await r.json()) as SearchEntry[];
        renderPalette(paletteInput.value);
      }
    } catch {
      /* ignore network hiccup */
    }
  }
}

paletteInput?.addEventListener("input", () => renderPalette(paletteInput.value));
paletteInput?.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    e.preventDefault();
    paletteDialog?.close();
    return;
  }
  if (e.key === "ArrowDown") {
    e.preventDefault();
    setActiveRow(activeIdx + 1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    setActiveRow(activeIdx - 1);
  } else if (e.key === "Enter") {
    e.preventDefault();
    const row = currentRows[activeIdx];
    if (!row) return;
    if (row.action) {
      row.action();
      paletteDialog?.close();
    } else if (row.href) {
      window.location.href = row.href;
    }
  }
});

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (paletteDialog?.open) paletteDialog.close();
    else void openPalette();
    return;
  }
  const tag = (document.activeElement?.tagName || "").toLowerCase();
  if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && tag !== "input" && tag !== "textarea" && tag !== "select") {
    e.preventDefault();
    void openPalette();
  }
});

/* ------------------- 8. Submit a Recomp dialog form ------------------------ */
const submitDialog = document.getElementById("submit-recomp-dialog") as HTMLDialogElement | null;
const submitForm = document.getElementById("submit-recomp-form") as HTMLFormElement | null;
if (submitDialog && submitForm) {
  if (new URLSearchParams(window.location.search).get("submit") === "recomp") {
    submitDialog.showModal();
  }
  const errEl = document.getElementById("sr-error");
  const btnEl = document.getElementById("sr-submit") as HTMLButtonElement | null;
  const resEl = document.getElementById("sr-result");
  const resMsg = document.getElementById("sr-result-msg");
  const resLink = document.getElementById("sr-result-link") as HTMLAnchorElement | null;

  document.getElementById("sr-another")?.addEventListener("click", () => {
    submitForm.reset();
    submitForm.hidden = false;
    if (resEl) resEl.hidden = true;
    if (errEl) errEl.hidden = true;
  });

  submitForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (errEl) errEl.hidden = true;
    const fd = new FormData(submitForm);
    const payload = {
      repo: String(fd.get("repo") || "").trim(),
      title: String(fd.get("title") || "").trim() || undefined,
      description: String(fd.get("description") || "").trim() || undefined,
      discord: String(fd.get("discord") || "").trim() || undefined,
      company: String(fd.get("company") || ""),
    };
    if (!payload.repo) {
      if (errEl) {
        errEl.textContent = "Please enter a public GitHub or GitLab repository URL.";
        errEl.hidden = false;
      }
      return;
    }
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "Submitting…";
    }
    try {
      const r = await fetch("/api/submissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await r.json().catch(() => ({}))) as { error?: string; url?: string; title?: string; message?: string };
      if (!r.ok) {
        if (errEl) {
          errEl.textContent = data.error || `Submission failed (${r.status}).`;
          errEl.hidden = false;
        }
      } else {
        submitForm.hidden = true;
        if (resEl) resEl.hidden = false;
        if (resMsg) resMsg.textContent = data.message || `Added ${data.title || "your project"}. It will go live after the build completes (~2 minutes).`;
        if (resLink && data.url) resLink.href = data.url;
      }
    } catch {
      if (errEl) {
        errEl.textContent = "Network error while submitting. Please try again.";
        errEl.hidden = false;
      }
    } finally {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "Submit project";
      }
    }
  });
}

/* ------------------ 9. Newsletter subscribe & corner box ------------------- */
document.querySelectorAll<HTMLFormElement>("[data-subscribe-form]").forEach((form) => {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = form.querySelector<HTMLElement>("[data-subscribe-status]");
    const err = form.querySelector<HTMLElement>("[data-subscribe-error]");
    const btn = form.querySelector<HTMLButtonElement>("button[type='submit']");
    if (status) status.hidden = true;
    if (err) err.hidden = true;
    const fd = new FormData(form);
    const email = String(fd.get("email") || "").trim();
    const company = String(fd.get("company") || "");
    if (!email || !email.includes("@")) {
      if (err) {
        err.textContent = "Enter a valid email address.";
        err.hidden = false;
      }
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const r = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, company }),
      });
      const data = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) {
        if (err) {
          err.textContent = data.error || "Could not subscribe right now.";
          err.hidden = false;
        }
      } else {
        form.reset();
        if (status) {
          status.textContent = "Check your inbox to confirm your subscription.";
          status.hidden = false;
        }
        try {
          localStorage.setItem("rptk_sub_dismissed", "1");
        } catch {}
      }
    } catch {
      if (err) {
        err.textContent = "Network error. Please try again.";
        err.hidden = false;
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  });
});

const corner = document.querySelector<HTMLElement>("[data-subscribe-corner]");
if (corner) {
  let dismissed = false;
  try {
    dismissed = localStorage.getItem("rptk_sub_dismissed") === "1";
  } catch {}
  corner.querySelector("[data-subscribe-dismiss]")?.addEventListener("click", () => {
    corner.hidden = true;
    dismissed = true;
    try {
      localStorage.setItem("rptk_sub_dismissed", "1");
    } catch {}
  });
  if (!dismissed) {
    const check = () => {
      if (dismissed) return;
      const show = window.scrollY > 700;
      corner.hidden = !show;
      corner.classList.toggle("is-visible", show);
    };
    window.addEventListener("scroll", check, { passive: true });
    check();
  }
}
