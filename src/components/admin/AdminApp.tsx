import { useEffect, useMemo, useState } from "react";
import "@/styles/base.css";
import "@/styles/admin.css";
import { ItemEditor } from "./ItemEditor";
import { HomeEditor } from "./HomeEditor";
import { WikiAdmin } from "./WikiAdmin";

export interface AuthUser {
  login: string;
  name: string;
  via: string;
  fullEditor: boolean;
  wikiAdmin: boolean;
  docsAccess: boolean;
  scoped: boolean;
  discordLinked: boolean;
  githubLinked: boolean;
}

export interface ListItem {
  id: string;
  kind: "hardware" | "games" | "blog" | "docs" | "page" | "data";
  group: string;
  slug: string;
  title: string;
  desc: string;
  draft: boolean;
  updated?: string;
  section?: string;
}

interface AuthResponse {
  authed: boolean;
  suspended?: boolean;
  error?: string;
  env: "dev" | "prod";
  providers: { github: boolean; discord: boolean };
  user: AuthUser | null;
}

const FOLDERS = ["All", "Pages", "Platforms", "Games", "Blog", "Docs"] as const;

export function AdminApp() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [platforms, setPlatforms] = useState<{ slug: string; title: string }[]>([]);
  const [folder, setFolder] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"editor" | "account">("editor");
  const [newOpen, setNewOpen] = useState(false);
  const [newKind, setNewKind] = useState<"games" | "hardware" | "blog" | "docs">("docs");
  const [newTitle, setNewTitle] = useState("");
  const [newSection, setNewSection] = useState("start");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    const r = await fetch("/api/cms/auth");
    const a = (await r.json()) as AuthResponse;
    setAuth(a);
    if (!a.authed) return;

    const lr = await fetch("/api/cms/list");
    if (!lr.ok) return;
    const ld = (await lr.json()) as { items: ListItem[]; platforms: { slug: string; title: string }[] };
    setItems(ld.items);
    setPlatforms(ld.platforms);

    // Handle deep links: /admin?at=/docs/start/quickstart or /admin/docs
    const url = new URL(window.location.href);
    const at = url.searchParams.get("at");
    if (at) {
      const clean = at.replace(/^\/+/, "").replace(/\/$/, "");
      const hit = ld.items.find((it) => {
        const expected =
          it.kind === "games"
            ? `games/${it.slug}`
            : it.kind === "hardware"
              ? `hardware/${it.slug}`
              : it.kind === "blog"
                ? `blog/${it.slug}`
                : it.kind === "docs"
                  ? `docs/${it.slug}`
                  : "";
        return expected === clean;
      });
      if (hit) {
        setSelectedId(hit.id);
        setFolder(hit.group);
      }
    } else if (url.pathname.startsWith("/admin/docs")) {
      setFolder("Docs");
      setNewKind("docs");
      setNewOpen(true);
    } else if (!selectedId && ld.items.length) {
      setSelectedId(ld.items[0].id);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const docSections = useMemo(() => {
    const s = new Set<string>();
    for (const it of items) {
      if (it.kind === "docs" && it.section) s.add(it.section);
    }
    return [...s].sort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (folder !== "All" && it.group !== folder) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.slug.toLowerCase().includes(q) ||
        it.desc.toLowerCase().includes(q)
      );
    });
  }, [items, folder, query]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setBusy(true);
    setNotice("");
    try {
      const r = await fetch("/api/cms/new", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: newKind,
          title: newTitle.trim(),
          section: newKind === "docs" ? newSection : undefined,
        }),
      });
      const data = (await r.json()) as { ok?: boolean; id?: string; error?: string };
      if (!r.ok || !data.id) {
        setNotice(data.error || "Could not create page.");
      } else {
        setNewOpen(false);
        setNewTitle("");
        await loadAll();
        setSelectedId(data.id);
        setView("editor");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/cms/logout", { method: "POST" });
    window.location.reload();
  }

  if (!auth) {
    return (
      <div className="applecms" style={{ padding: 48 }}>
        <p>Loading CMS…</p>
      </div>
    );
  }

  if (!auth.authed || !auth.user) {
    const nextParam =
      typeof window !== "undefined"
        ? `?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`
        : "";
    return (
      <div className="applecms" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
        <div style={{ maxWidth: 420, width: 100 + "%", padding: 32, border: "1px solid var(--hairline)", borderRadius: 16, background: "var(--bg)" }}>
          <h1 style={{ margin: "0 0 10px", fontSize: 26 }}>Retro Porting Toolkit CMS</h1>
          <p style={{ color: "var(--muted)", marginBottom: 24 }}>
            {auth.suspended
              ? auth.error
              : "Sign in with GitHub (maintainers & game creators) or Discord (docs contributors)."}
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {auth.providers.github && (
              <a className="btn btn-primary" style={{ textAlign: "center" }} href={`/api/cms/auth/github/start${nextParam}`}>
                Sign in with GitHub
              </a>
            )}
            {auth.providers.discord && (
              <a className="btn btn-secondary" style={{ textAlign: "center" }} href={`/api/cms/auth/discord/start${nextParam}`}>
                Sign in with Discord
              </a>
            )}
            <a href="/" style={{ textAlign: "center", marginTop: 12, fontSize: 14, color: "var(--muted)" }}>
              ← Back to site
            </a>
          </div>
        </div>
      </div>
    );
  }

  const user = auth.user;

  return (
    <div className="applecms" style={{ display: "grid", gridTemplateColumns: "210px 280px 1fr", height: "100vh", overflow: "hidden" }}>
      {/* Column 1: Folders & Account */}
      <aside style={{ borderRight: "1px solid var(--hairline)", padding: 14, display: "flex", flexDirection: "column", gap: 8, background: "var(--bg-soft)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <a href="/" style={{ fontWeight: 700, fontSize: 14 }}>RPTK CMS</a>
          <span style={{ fontSize: 11, padding: "2px 7px", borderRadius: 999, background: "var(--hairline-2)" }}>
            {auth.env}
          </span>
        </div>

        {(user.fullEditor || user.docsAccess) && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: "8px 12px", fontSize: 13 }}
            onClick={() => {
              setNewKind(user.fullEditor ? "games" : "docs");
              setNewOpen(true);
            }}
          >
            + New page
          </button>
        )}

        <nav style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 6 }}>
          {FOLDERS.map((f) => {
            const count = f === "All" ? items.length : items.filter((i) => i.group === f).length;
            if (f !== "All" && count === 0) return null;
            return (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFolder(f);
                  setView("editor");
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "7px 10px",
                  borderRadius: 8,
                  fontSize: 14,
                  fontWeight: view === "editor" && folder === f ? 600 : 400,
                  background: view === "editor" && folder === f ? "color-mix(in srgb, var(--accent) 14%, transparent)" : "transparent",
                }}
              >
                <span>{f}</span>
                <span style={{ color: "var(--muted)", fontSize: 12 }}>{count}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: "auto", borderTop: "1px solid var(--hairline)", paddingTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          <button
            type="button"
            onClick={() => setView("account")}
            style={{
              textAlign: "left",
              padding: "7px 10px",
              borderRadius: 8,
              fontSize: 13,
              background: view === "account" ? "color-mix(in srgb, var(--accent) 14%, transparent)" : "transparent",
            }}
          >
            <strong>{user.name}</strong>
            <div style={{ fontSize: 11, color: "var(--muted)" }}>
              {user.wikiAdmin ? "Org Admin" : user.fullEditor ? "Editor" : user.docsAccess ? "Contributor" : "Scoped"}
            </div>
          </button>
          {auth.env !== "dev" && (
            <button type="button" onClick={() => void handleLogout()} style={{ textAlign: "left", padding: "6px 10px", fontSize: 12, color: "var(--muted)" }}>
              Sign out
            </button>
          )}
        </div>
      </aside>

      {/* Column 2: Item List */}
      <section style={{ borderRight: "1px solid var(--hairline)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: 10, borderBottom: "1px solid var(--hairline)" }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter pages…"
            style={{ width: "100%", padding: "7px 10px", borderRadius: 8, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)", fontSize: 13 }}
          />
        </div>
        <div style={{ overflowY: "auto", flex: 1 }}>
          {filtered.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => {
                setSelectedId(it.id);
                setView("editor");
              }}
              style={{
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                borderBottom: "1px solid var(--hairline-2)",
                background: view === "editor" && selectedId === it.id ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "transparent",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 13, fontWeight: 600 }}>
                <span>{it.title}</span>
                {it.draft && <span style={{ fontSize: 10, color: "var(--accent)", textTransform: "uppercase" }}>Draft</span>}
              </div>
              <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {it.group} · {it.slug}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Column 3: Main Workspace */}
      <main style={{ overflowY: "auto", padding: 20 }}>
        {notice && (
          <div style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 8, border: "1px solid var(--accent)", fontSize: 13 }}>
            {notice}
          </div>
        )}

        {view === "account" ? (
          <WikiAdmin user={user} />
        ) : selectedId === "page:home" ? (
          <HomeEditor onSaved={(msg) => setNotice(msg)} />
        ) : selectedId ? (
          <ItemEditor
            key={selectedId}
            id={selectedId}
            user={user}
            platforms={platforms}
            onSaved={(msg) => {
              setNotice(msg);
              void loadAll();
            }}
            onDeleted={() => {
              setSelectedId(null);
              void loadAll();
            }}
            onRenamed={(nextId) => {
              setSelectedId(nextId);
              void loadAll();
            }}
          />
        ) : (
          <p style={{ color: "var(--muted)" }}>Select a page to edit.</p>
        )}
      </main>

      {/* New Page Modal */}
      {newOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "grid", placeItems: "center", zIndex: 90 }}>
          <form onSubmit={(e) => void handleCreate(e)} style={{ width: 400, maxWidth: "92vw", background: "var(--bg)", border: "1px solid var(--hairline)", borderRadius: 14, padding: 24, display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Create a new page</h2>
            <label style={{ fontSize: 13 }}>
              Kind
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as typeof newKind)}
                disabled={!user.fullEditor}
                style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 8, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)" }}
              >
                {user.fullEditor && <option value="games">Game</option>}
                {user.fullEditor && <option value="hardware">Platform</option>}
                {user.fullEditor && <option value="blog">Blog post</option>}
                <option value="docs">Documentation</option>
              </select>
            </label>
            {newKind === "docs" && (
              <label style={{ fontSize: 13 }}>
                Section
                <select
                  value={newSection}
                  onChange={(e) => setNewSection(e.target.value)}
                  style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 8, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)" }}
                >
                  {(docSections.length ? docSections : ["start"]).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <label style={{ fontSize: 13 }}>
              Title
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Page title"
                style={{ width: "100%", marginTop: 4, padding: 8, borderRadius: 8, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)" }}
              />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setNewOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
