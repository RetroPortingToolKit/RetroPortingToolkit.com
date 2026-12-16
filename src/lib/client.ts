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

/* --------------------- 5. Games faceted filter & sort ---------------------- */
const gamesGrid = document.querySelector<HTMLElement>("[data-games-grid]");
const platformSelect = document.querySelector<HTMLSelectElement>("[data-games-filter]");
const sortSelect = document.querySelector<HTMLSelectElement>("[data-games-sort]");
const gamesCount = document.querySelector<HTMLElement>("[data-games-count]");
const gamesSearch = document.querySelector<HTMLInputElement>("[data-games-search]");
const gamesEmpty = document.querySelector<HTMLElement>("[data-games-empty]");
const gamesReset = document.querySelector<HTMLButtonElement>("[data-games-reset]");
if (gamesGrid && platformSelect && sortSelect) {
  const cards = Array.from(gamesGrid.querySelectorAll<HTMLElement>("a.tvcard"));
  const toggleBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-games-toggle]"));
  const featureBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-games-feature]"));
  const provBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-games-provenance]"));
  const osBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-games-os]"));

  const state = {
    q: "",
    platform: "All",
    sort: "updated" as "updated" | "playable" | "added" | "name",
    playable: false,
    download: false,
    feature: "",
    provenance: "",
    os: "all",
  };

  // Hydrate initial filter state from shareable URL query params.
  const params = new URLSearchParams(window.location.search);
  if (params.get("q")) state.q = params.get("q") || "";
  if (params.get("platform")) {
    const want = params.get("platform") || "All";
    if (Array.from(platformSelect.options).some((o) => o.value === want)) state.platform = want;
  }
  if (params.get("sort") && ["updated", "playable", "added", "name"].includes(params.get("sort")!)) {
    state.sort = params.get("sort") as typeof state.sort;
  }
  if (params.get("playable") === "1") state.playable = true;
  if (params.get("download") === "1") state.download = true;
  if (params.get("feature")) state.feature = params.get("feature") || "";
  if (params.get("provenance")) state.provenance = params.get("provenance") || "";
  if (params.get("os")) state.os = params.get("os") || "all";

  const syncUi = () => {
    if (gamesSearch) gamesSearch.value = state.q;
    platformSelect.value = state.platform;
    sortSelect.value = state.sort;
    for (const b of toggleBtns) {
      const k = b.dataset.gamesToggle as "playable" | "download";
      const on = Boolean(state[k]);
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of featureBtns) {
      const on = state.feature === b.dataset.gamesFeature;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of provBtns) {
      const on = state.provenance === b.dataset.gamesProvenance;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of osBtns) {
      const on = state.os === b.dataset.gamesOs;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
  };

  const syncUrl = () => {
    const next = new URLSearchParams();
    if (state.q.trim()) next.set("q", state.q.trim());
    if (state.platform !== "All") next.set("platform", state.platform);
    if (state.sort !== "updated") next.set("sort", state.sort);
    if (state.playable) next.set("playable", "1");
    if (state.download) next.set("download", "1");
    if (state.feature) next.set("feature", state.feature);
    if (state.provenance) next.set("provenance", state.provenance);
    if (state.os !== "all") next.set("os", state.os);
    const qs = next.toString();
    const target = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (target !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(null, "", target);
    }
  };

  const updateGames = (pushUrl = true) => {
    const qTerms = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const sorted = [...cards].sort((a, b) => {
      if (state.sort === "name") return (a.dataset.title || "").localeCompare(b.dataset.title || "");
      if (state.sort === "playable") {
        const diff = Number(b.dataset.tierRank || 0) - Number(a.dataset.tierRank || 0);
        if (diff !== 0) return diff;
        return (b.dataset.updated || "").localeCompare(a.dataset.updated || "");
      }
      return (b.dataset[state.sort] || "").localeCompare(a.dataset[state.sort] || "");
    });

    let visible = 0;
    for (const card of sorted) {
      let show = true;
      if (state.platform !== "All" && card.dataset.group !== state.platform) show = false;
      if (show && state.playable && card.dataset.tier !== "playable" && card.dataset.tier !== "alpha") show = false;
      if (show && state.download && card.dataset.download !== "1") show = false;
      if (show && state.provenance && card.dataset.provenance !== state.provenance) show = false;
      if (show && state.feature) {
        const feats = (card.dataset.features || "").split(",");
        if (!feats.includes(state.feature)) show = false;
      }
      if (show && state.os !== "all") {
        const oses = (card.dataset.oses || "").split(",");
        if (!oses.includes(state.os)) show = false;
      }
      if (show && qTerms.length) {
        const hay = card.dataset.search || "";
        if (!qTerms.every((t) => hay.includes(t))) show = false;
      }
      card.hidden = !show;
      if (show) visible++;
      gamesGrid.appendChild(card);
    }
    if (gamesCount) gamesCount.textContent = String(visible);
    if (gamesEmpty) gamesEmpty.hidden = visible > 0;
    syncUi();
    if (pushUrl) syncUrl();
  };

  gamesSearch?.addEventListener("input", () => {
    state.q = gamesSearch.value;
    updateGames();
  });
  platformSelect.addEventListener("change", () => {
    state.platform = platformSelect.value;
    updateGames();
  });
  sortSelect.addEventListener("change", () => {
    state.sort = sortSelect.value as typeof state.sort;
    updateGames();
  });
  toggleBtns.forEach((b) =>
    b.addEventListener("click", () => {
      const k = b.dataset.gamesToggle as "playable" | "download";
      state[k] = !state[k];
      updateGames();
    }),
  );
  featureBtns.forEach((b) =>
    b.addEventListener("click", () => {
      const f = b.dataset.gamesFeature || "";
      state.feature = state.feature === f ? "" : f;
      updateGames();
    }),
  );
  provBtns.forEach((b) =>
    b.addEventListener("click", () => {
      const p = b.dataset.gamesProvenance || "";
      state.provenance = state.provenance === p ? "" : p;
      updateGames();
    }),
  );
  osBtns.forEach((b) =>
    b.addEventListener("click", () => {
      state.os = b.dataset.gamesOs || "all";
      updateGames();
    }),
  );
  gamesReset?.addEventListener("click", () => {
    state.q = "";
    state.platform = "All";
    state.sort = "updated";
    state.playable = false;
    state.download = false;
    state.feature = "";
    state.provenance = "";
    state.os = "all";
    updateGames();
  });

  updateGames(false);
}

/* --------- 5b. Interactive Before/After Widescreen Showcase Slider --------- */
document.querySelectorAll<HTMLElement>("[data-compare-root]").forEach((root) => {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>("[data-compare-tab]"));
  const panels = Array.from(root.querySelectorAll<HTMLElement>("[data-compare-panel]"));

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const id = tab.dataset.compareTab;
      tabs.forEach((t) => {
        const active = t.dataset.compareTab === id;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      });
      panels.forEach((p) => {
        p.hidden = p.dataset.comparePanel !== id;
      });
    });
  });

  panels.forEach((panel) => {
    const range = panel.querySelector<HTMLInputElement>("[data-compare-range]");
    if (!range) return;
    const apply = () => {
      panel.style.setProperty("--expand", range.value);
    };
    range.addEventListener("input", apply);
    apply();
  });
});

/* ---------------- 5c. OS detection hint on game detail pages --------------- */
const playCard = document.querySelector<HTMLElement>("[data-play-card]");
if (playCard) {
  const ua = navigator.userAgent.toLowerCase();
  const os = ua.includes("android")
    ? "android"
    : ua.includes("mac os") || ua.includes("macintosh")
      ? "macos"
      : ua.includes("win")
        ? "windows"
        : ua.includes("linux")
          ? "linux"
          : "";
  const labelMap: Record<string, string> = {
    windows: "Windows",
    macos: "macOS",
    linux: "Linux",
    android: "Android",
  };
  if (os && labelMap[os]) {
    const listed = (playCard.dataset.oses || "").split(",").filter(Boolean);
    const badge = playCard.querySelector<HTMLElement>(`[data-os-badge="${os}"]`);
    badge?.classList.add("is-current-os");
    const hint = playCard.querySelector<HTMLElement>("[data-os-hint]");
    if (hint && listed.length > 0) {
      hint.textContent = listed.includes(os)
        ? `Detected ${labelMap[os]} — a ${labelMap[os]} build is listed for this port.`
        : `Detected ${labelMap[os]} — listed builds mention ${listed.map((k) => labelMap[k] || k).join(", ")}; check GitHub Releases or build from source.`;
      hint.hidden = false;
    }
  }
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

/* ------------- 6b. Interactive article embeds: size to content ------------- */
/* An embed (public/embeds/*.html, sandboxed iframe) posts
   { type: "rptk:embed-height", height } whenever its content resizes, and again
   when the page sends { type: "rptk:embed-ping" }. Only a
   message whose source is one of this page's embed frames is honoured. */
if (document.querySelector("iframe[data-md-interactive]")) {
  window.addEventListener("message", (e) => {
    const data = e.data as { type?: unknown; height?: unknown } | null;
    if (!data || data.type !== "rptk:embed-height" || typeof data.height !== "number") return;
    if (!Number.isFinite(data.height)) return;
    for (const frame of document.querySelectorAll<HTMLIFrameElement>("iframe[data-md-interactive]")) {
      if (frame.contentWindow !== e.source) continue;
      frame.style.height = `${Math.min(Math.max(Math.ceil(data.height), 120), 4000)}px`;
      break;
    }
  });
  // An embed that loaded before this script ran has already reported; ask again.
  for (const frame of document.querySelectorAll<HTMLIFrameElement>("iframe[data-md-interactive]")) {
    frame.contentWindow?.postMessage({ type: "rptk:embed-ping" }, "*");
  }
}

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

const inlineEditBar = document.querySelector<HTMLElement>("[data-inline-edit-bar]");
if (inlineEditBar) {
  const toggleBtn = inlineEditBar.querySelector<HTMLButtonElement>("[data-inline-edit-toggle]");
  const aiBtn = inlineEditBar.querySelector<HTMLButtonElement>("[data-inline-ai-open]");
  let editorPromise: Promise<{ toggle: (opts?: { openAi?: boolean }) => Promise<void>; openAiChat: () => Promise<void> }> | null = null;
  const loadEditor = () => {
    if (!editorPromise) {
      editorPromise = import("./inlineEdit").then((m) => m.createInlineEditor(inlineEditBar));
    }
    return editorPromise;
  };

  const showLoadError = () => {
    if (toggleBtn) toggleBtn.textContent = "Live edit";
    if (aiBtn) aiBtn.textContent = "Ask AI";
    const mount = document.querySelector<HTMLElement>("[data-inline-edit-mount]");
    if (mount) {
      mount.innerHTML = `<section class="inline-edit-panel inline-edit-panel--auth"><div class="inline-edit-bar"><strong>Could not load the live editor</strong></div><p class="inline-edit-hint">Try reloading the page or use Open in CMS instead.</p></section>`;
    }
  };

  toggleBtn?.addEventListener("click", () => {
    if (toggleBtn.dataset.ieBusy === "1") return;
    if (!editorPromise) toggleBtn.textContent = "Loading…";
    void loadEditor()
      .then((ed) => ed.toggle())
      .catch(showLoadError);
  });

  aiBtn?.addEventListener("click", () => {
    if (toggleBtn?.dataset.ieBusy === "1") return;
    if (!editorPromise) aiBtn.textContent = "Loading…";
    void loadEditor()
      .then((ed) => ed.openAiChat())
      .catch(showLoadError);
  });

  // Reveal the bar on published pages for signed-in maintainers, and auto-open on ?edit=1 or ?edit=ai.
  const editParam = new URLSearchParams(window.location.search).get("edit");
  if (inlineEditBar.dataset.isDraft !== "1" || editParam === "1" || editParam === "ai") {
    void loadEditor();
  }
}

// Keep long video-rich articles buttery smooth: play autoplaying inline videos
// when near the viewport and pause them when scrolled away.
const autoVideos = Array.from(document.querySelectorAll<HTMLVideoElement>("video.md-inline-video[autoplay]"));
if (autoVideos.length && "IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const v = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          if (v.dataset.userPaused !== "1") void v.play().catch(() => {});
        } else if (!v.paused) {
          v.pause();
        }
      }
    },
    { rootMargin: "240px 0px" },
  );
  for (const v of autoVideos) {
    v.addEventListener("pause", () => {
      const rect = v.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < window.innerHeight) v.dataset.userPaused = "1";
    });
    v.addEventListener("play", () => {
      delete v.dataset.userPaused;
    });
    io.observe(v);
  }
}
