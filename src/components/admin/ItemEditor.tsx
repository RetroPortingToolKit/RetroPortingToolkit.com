import { useEffect, useMemo, useState } from "react";
import yaml from "js-yaml";
import { marked } from "marked";
import type { AuthUser } from "./AdminApp";

interface StagedFile {
  name: string;
  contentBase64: string;
  previewUrl: string;
}

interface ReadMarkdown {
  id: string;
  type: "markdown";
  kind: "hardware" | "games" | "blog" | "docs";
  slug: string;
  folder: string;
  baseSha: string;
  raw: string;
  frontmatter: Record<string, unknown>;
  body: string;
  assets: string[];
  protected?: boolean;
}

interface ReadJson {
  id: string;
  type: "json";
  baseSha: string;
  content: string;
}

function splitRaw(raw: string): { fm: Record<string, unknown>; body: string } {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: raw };
  try {
    return { fm: ((yaml.load(m[1]) as Record<string, unknown>) ?? {}), body: m[2] ?? "" };
  } catch {
    return { fm: {}, body: m[2] ?? "" };
  }
}

function joinRaw(fm: Record<string, unknown>, body: string): string {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fm)) {
    if (v !== undefined && v !== "") clean[k] = v;
  }
  const dumped = yaml.dump(clean, { lineWidth: 120, noRefs: true, quotingType: '"' }).trimEnd();
  return `---\n${dumped}\n---\n\n${body}`;
}

async function fileToBase64(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) {
    bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function ItemEditor({
  id,
  user,
  platforms,
  onSaved,
  onDeleted,
  onRenamed,
}: {
  id: string;
  user: AuthUser;
  platforms: { slug: string; title: string }[];
  onSaved: (msg: string) => void;
  onDeleted: () => void;
  onRenamed: (nextId: string) => void;
}) {
  const [doc, setDoc] = useState<ReadMarkdown | ReadJson | null>(null);
  const [fm, setFm] = useState<Record<string, unknown>>({});
  const [body, setBody] = useState("");
  const [rawMode, setRawMode] = useState(false);
  const [rawText, setRawText] = useState("");
  const [jsonText, setJsonText] = useState("");
  const [summary, setSummary] = useState("");
  const [stagedUploads, setStagedUploads] = useState<StagedFile[]>([]);
  const [stagedDeletes, setStagedDeletes] = useState<string[]>([]);
  const [showPreview, setShowPreview] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    setStagedUploads([]);
    setStagedDeletes([]);
    fetch(`/api/cms/read?id=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then((d: ReadMarkdown | ReadJson & { error?: string }) => {
        if ("error" in d && d.error) {
          setError(d.error);
          return;
        }
        setDoc(d);
        if (d.type === "json") {
          setJsonText(d.content);
        } else {
          setFm(d.frontmatter ?? {});
          setBody(d.body ?? "");
          setRawText(d.raw ?? "");
        }
      })
      .catch(() => setError("Could not load page."));
  }, [id]);

  useEffect(() => {
    return () => {
      stagedUploads.forEach((u) => URL.revokeObjectURL(u.previewUrl));
    };
  }, [stagedUploads]);

  const previewHtml = useMemo(() => {
    if (!showPreview || doc?.type !== "markdown") return "";
    const srcBody = rawMode ? splitRaw(rawText).body : body;
    let rendered = marked.parse(srcBody, { async: false }) as string;
    for (const up of stagedUploads) {
      rendered = rendered.replaceAll(`"./${up.name}"`, `"${up.previewUrl}"`);
    }
    return rendered;
  }, [showPreview, doc, rawMode, rawText, body, stagedUploads]);

  async function handleStageFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    const next: StagedFile[] = [];
    for (const file of Array.from(files)) {
      if (file.size > 3 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 3 MB limit.`);
        continue;
      }
      const cleanName = file.name.trim().replace(/\s+/g, "-").replace(/[^a-zA-Z0-9._-]/g, "");
      next.push({
        name: cleanName,
        contentBase64: await fileToBase64(file),
        previewUrl: URL.createObjectURL(file),
      });
    }
    setStagedUploads((prev) => [...prev, ...next]);
  }

  async function handleSave() {
    if (!doc) return;
    setSaving(true);
    setError("");
    try {
      const payload =
        doc.type === "json"
          ? { id, expectedBase: doc.baseSha, raw: jsonText, summary }
          : {
              id,
              expectedBase: doc.baseSha,
              raw: rawMode ? rawText : joinRaw(fm, body),
              uploads: stagedUploads.map((u) => ({ name: u.name, contentBase64: u.contentBase64 })),
              deletes: stagedDeletes,
              summary,
            };

      const r = await fetch("/api/cms/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const res = (await r.json()) as { ok?: boolean; baseSha?: string; sha?: string; assets?: string[]; error?: string };
      if (!r.ok || !res.ok) {
        setError(res.error || `Save failed (${r.status}).`);
      } else {
        setStagedUploads([]);
        setStagedDeletes([]);
        setSummary("");
        setDoc((prev) =>
          prev
            ? {
                ...prev,
                baseSha: res.baseSha || res.sha || prev.baseSha,
                ...(prev.type === "markdown" && res.assets ? { assets: res.assets } : {}),
              }
            : prev,
        );
        onSaved(`Saved ${id} atomically.`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRename() {
    if (doc?.type !== "markdown") return;
    const next = window.prompt("New URL slug:", doc.slug);
    if (!next?.trim() || next.trim() === doc.slug) return;
    const r = await fetch("/api/cms/rename", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, newSlug: next.trim() }),
    });
    const res = (await r.json()) as { ok?: boolean; id?: string; error?: string };
    if (!r.ok || !res.id) setError(res.error || "Rename failed.");
    else onRenamed(res.id);
  }

  async function handleDelete() {
    if (!window.confirm(`Permanently delete ${id} and all its assets?`)) return;
    const r = await fetch("/api/cms/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const res = (await r.json()) as { ok?: boolean; error?: string };
    if (!r.ok) setError(res.error || "Delete failed.");
    else onDeleted();
  }

  if (!doc) return <p>{error || "Loading…"}</p>;

  if (doc.type === "json") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0 }}>{id}</h2>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleSave()}>
            {saving ? "Saving…" : "Save JSON"}
          </button>
        </div>
        {error && <p style={{ color: "#d64c35" }}>{error}</p>}
        <textarea
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          rows={28}
          style={{ width: "100%", fontFamily: "var(--font-mono)", fontSize: 13, padding: 12, borderRadius: 10, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)" }}
        />
      </div>
    );
  }

  const activeAssets = [
    ...doc.assets.filter((a) => !stagedDeletes.includes(a)),
    ...stagedUploads.map((u) => u.name),
  ];

  const setField = (k: string, v: unknown) => setFm((prev) => ({ ...prev, [k]: v }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Top Action Bar */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--hairline)", paddingBottom: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 19 }}>{String(fm.title || doc.slug)}</h2>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>
            {doc.id} {doc.protected ? "· Protected" : ""}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 12px", fontSize: 12 }}
            onClick={() => {
              if (!rawMode) setRawText(joinRaw(fm, body));
              else {
                const parsed = splitRaw(rawText);
                setFm(parsed.fm);
                setBody(parsed.body);
              }
              setRawMode(!rawMode);
            }}
          >
            {rawMode ? "Structured view" : "Raw Markdown"}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 12px", fontSize: 12 }}
            onClick={() => setShowPreview(!showPreview)}
          >
            {showPreview ? "Hide preview" : "Show preview"}
          </button>
          {user.fullEditor && doc.kind !== "docs" && (
            <button type="button" className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: 12 }} onClick={() => void handleRename()}>
              Rename
            </button>
          )}
          {user.fullEditor && (
            <button type="button" className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: 12, color: "#d64c35" }} onClick={() => void handleDelete()}>
              Delete
            </button>
          )}
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Commit summary (optional)"
            style={{ padding: "6px 10px", fontSize: 12, borderRadius: 8, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)" }}
          />
          <button type="button" className="btn btn-primary" style={{ padding: "7px 16px", fontSize: 13 }} disabled={saving} onClick={() => void handleSave()}>
            {saving ? "Saving…" : `Save${stagedUploads.length || stagedDeletes.length ? ` (+${stagedUploads.length}/-${stagedDeletes.length} files)` : ""}`}
          </button>
        </div>
      </div>

      {error && <div style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #d64c35", color: "#d64c35", fontSize: 13 }}>{error}</div>}

      {/* Structured Frontmatter Fields */}
      {!rawMode && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, padding: 14, borderRadius: 12, border: "1px solid var(--hairline)", background: "var(--bg-soft)" }}>
          <label style={{ fontSize: 12 }}>
            Title
            <input type="text" value={String(fm.title ?? "")} onChange={(e) => setField("title", e.target.value)} style={{ width: "100%", marginTop: 4, padding: 7, borderRadius: 6, border: "1px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)" }} />
          </label>
          <label style={{ fontSize: 12 }}>
            {doc.kind === "docs" ? "Summary" : "Description"}
            <input
              type="text"
              value={String(doc.kind === "docs" ? fm.summary ?? fm.desc ?? "" : fm.desc ?? "")}
              onChange={(e) => setField(doc.kind === "docs" ? "summary" : "desc", e.target.value)}
              style={{ width: "100%", marginTop: 4, padding: 7, borderRadius: 6, border: "1px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)" }}
            />
          </label>
          {doc.kind === "games" && (
            <>
              <label style={{ fontSize: 12 }}>
                Platform
                <select
                  value={String(fm.platform ?? "")}
                  disabled={user.scoped}
                  onChange={(e) => setField("platform", e.target.value)}
                  style={{ width: "100%", marginTop: 4, padding: 7, borderRadius: 6, border: "1px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)" }}
                >
                  <option value="">—</option>
                  {platforms.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>
                Status
                <input type="text" value={String(fm.status ?? "")} onChange={(e) => setField("status", e.target.value)} style={{ width: "100%", marginTop: 4, padding: 7, borderRadius: 6, border: "1px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)" }} />
              </label>
              <label style={{ fontSize: 12 }}>
                Repository URL
                <input type="url" value={String(fm.repo ?? "")} onChange={(e) => setField("repo", e.target.value)} style={{ width: "100%", marginTop: 4, padding: 7, borderRadius: 6, border: "1px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)" }} />
              </label>
              <label style={{ fontSize: 12 }}>
                Cover
                <input type="text" value={String(fm.cover ?? "")} onChange={(e) => setField("cover", e.target.value)} placeholder="./cover.webp" style={{ width: "100%", marginTop: 4, padding: 7, borderRadius: 6, border: "1px solid var(--hairline)", background: "var(--bg)", color: "var(--ink)" }} />
              </label>
            </>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, alignSelf: "end", paddingBottom: 6 }}>
            <input type="checkbox" checked={fm.draft === true} onChange={(e) => setField("draft", e.target.checked ? true : undefined)} />
            Draft (unlisted)
          </label>
        </div>
      )}

      {/* Atomic Staged Media Panel */}
      <div style={{ padding: 12, borderRadius: 12, border: "1px solid var(--hairline)", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <strong style={{ fontSize: 12 }}>Folder media (atomic with Save):</strong>
        <label style={{ fontSize: 12, color: "var(--accent)", cursor: "pointer" }}>
          + Stage image/video
          <input type="file" multiple accept="image/*,video/mp4,video/webm" hidden onChange={(e) => void handleStageFiles(e.target.files)} />
        </label>
        {activeAssets.map((name) => {
          const isStaged = stagedUploads.some((u) => u.name === name);
          return (
            <span key={name} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, padding: "4px 9px", borderRadius: 999, border: "1px solid var(--hairline)", background: isStaged ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "var(--bg-soft)" }}>
              <code>./{name}</code>
              <button
                type="button"
                title="Insert markdown image"
                onClick={() => setBody((b) => `${b}\n\n![${name}](./${name})\n`)}
                style={{ fontSize: 11, color: "var(--accent)" }}
              >
                Insert
              </button>
              <button
                type="button"
                title="Mark for removal on save"
                onClick={() => {
                  if (isStaged) setStagedUploads((u) => u.filter((x) => x.name !== name));
                  else setStagedDeletes((d) => [...d, name]);
                }}
                style={{ fontSize: 11, color: "#d64c35" }}
              >
                ×
              </button>
            </span>
          );
        })}
      </div>

      {/* Editor + Direct Live Preview */}
      <div style={{ display: "grid", gridTemplateColumns: showPreview ? "1fr 1fr" : "1fr", gap: 16, minHeight: 460 }}>
        <textarea
          value={rawMode ? rawText : body}
          onChange={(e) => (rawMode ? setRawText(e.target.value) : setBody(e.target.value))}
          spellCheck
          style={{ width: "100%", minHeight: 460, padding: 14, borderRadius: 12, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)", fontFamily: "var(--font-mono)", fontSize: 13.5, lineHeight: 1.6 }}
        />
        {showPreview && (
          <div
            className="modal-content"
            style={{ padding: 18, borderRadius: 12, border: "1px solid var(--hairline)", background: "var(--bg)", overflowY: "auto", maxHeight: 620 }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        )}
      </div>
    </div>
  );
}
