import { useEffect, useState } from "react";
import yaml from "js-yaml";

interface HomePayload {
  baseSha: string;
  about: { frontmatter: Record<string, unknown>; body: string };
  home: {
    proof: string[];
    constraintsIntro: string;
    stories: { title: string; body: string; image: string; alt?: string; href: string }[];
    platformNote: { title: string; body: string };
    featured: { slug: string; capability: string; cover: string; headline?: string; still?: boolean }[];
    action: { page: string; videoTitle: string; project: string; poster: string; blurb: string; headline?: string }[];
    featuredPost?: { slug: string; eyebrow: string; title: string; blurb: string; cover: string; headline?: string };
    sectionTitles: { proof: string; constraints: string; featured: string; action: string };
  };
  homeRaw: string;
}

export function HomeEditor({ onSaved }: { onSaved: (msg: string) => void }) {
  const [data, setData] = useState<HomePayload | null>(null);
  const [aboutFm, setAboutFm] = useState<Record<string, unknown>>({});
  const [aboutBody, setAboutBody] = useState("");
  const [homeJson, setHomeJson] = useState<HomePayload["home"] | null>(null);
  const [rawJsonMode, setRawJsonMode] = useState(false);
  const [rawJsonText, setRawJsonText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/cms/read?id=page:home")
      .then((r) => r.json())
      .then((d: HomePayload & { error?: string }) => {
        if (d.error) setError(d.error);
        else {
          setData(d);
          setAboutFm(d.about.frontmatter ?? {});
          setAboutBody(d.about.body ?? "");
          setHomeJson(d.home);
          setRawJsonText(JSON.stringify(d.home, null, 2));
        }
      })
      .catch(() => setError("Could not load home page."));
  }, []);

  async function save() {
    if (!data || !homeJson) return;
    setSaving(true);
    setError("");
    try {
      const aboutRaw = `---\n${yaml.dump(aboutFm, { lineWidth: 120, quotingType: '"' }).trimEnd()}\n---\n${aboutBody ? `\n${aboutBody}` : ""}`;
      const homeRaw = rawJsonMode ? rawJsonText : JSON.stringify(homeJson, null, 2);
      const r = await fetch("/api/cms/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "page:home", expectedBase: data.baseSha, aboutRaw, homeRaw }),
      });
      const res = (await r.json()) as { ok?: boolean; sha?: string; error?: string };
      if (!r.ok || !res.ok) setError(res.error || "Save failed.");
      else {
        setData((prev) => (prev ? { ...prev, baseSha: res.sha || prev.baseSha } : prev));
        onSaved("Saved home page (data/about.md + data/home.json).");
      }
    } finally {
      setSaving(false);
    }
  }

  if (!data || !homeJson) return <p>{error || "Loading home page…"}</p>;

  const inputStyle = { width: "100%", marginTop: 4, padding: 8, borderRadius: 8, border: "1px solid var(--hairline)", background: "var(--bg-soft)", color: "var(--ink)", fontSize: 13 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 880 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ margin: 0 }}>Home page (data/about.md + data/home.json)</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: "6px 12px", fontSize: 12 }}
            onClick={() => {
              if (!rawJsonMode) setRawJsonText(JSON.stringify(homeJson, null, 2));
              else {
                try {
                  setHomeJson(JSON.parse(rawJsonText));
                } catch {
                  setError("Invalid JSON");
                  return;
                }
              }
              setRawJsonMode(!rawJsonMode);
            }}
          >
            {rawJsonMode ? "Structured form" : "Raw home.json"}
          </button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? "Saving…" : "Save home"}
          </button>
        </div>
      </div>

      {error && <p style={{ color: "#d64c35" }}>{error}</p>}

      <fieldset style={{ border: "1px solid var(--hairline)", borderRadius: 12, padding: 16, display: "grid", gap: 10 }}>
        <legend style={{ fontWeight: 600, fontSize: 13 }}>Hero & Brand (data/about.md)</legend>
        <label style={{ fontSize: 12 }}>Header name<input style={inputStyle} value={String(aboutFm.headerName ?? "")} onChange={(e) => setAboutFm({ ...aboutFm, headerName: e.target.value })} /></label>
        <label style={{ fontSize: 12 }}>Hero title<input style={inputStyle} value={String(aboutFm.heroTitle ?? "")} onChange={(e) => setAboutFm({ ...aboutFm, heroTitle: e.target.value })} /></label>
        <label style={{ fontSize: 12 }}>Tagline<input style={inputStyle} value={String(aboutFm.tagline ?? "")} onChange={(e) => setAboutFm({ ...aboutFm, tagline: e.target.value })} /></label>
        <label style={{ fontSize: 12 }}>Contact email<input style={inputStyle} value={String(aboutFm.email ?? "")} onChange={(e) => setAboutFm({ ...aboutFm, email: e.target.value })} /></label>
      </fieldset>

      {rawJsonMode ? (
        <textarea
          value={rawJsonText}
          onChange={(e) => setRawJsonText(e.target.value)}
          rows={28}
          style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
        />
      ) : (
        <>
          <fieldset style={{ border: "1px solid var(--hairline)", borderRadius: 12, padding: 16, display: "grid", gap: 10 }}>
            <legend style={{ fontWeight: 600, fontSize: 13 }}>Section Headings & Intro</legend>
            <label style={{ fontSize: 12 }}>Proof heading<input style={inputStyle} value={homeJson.sectionTitles.proof} onChange={(e) => setHomeJson({ ...homeJson, sectionTitles: { ...homeJson.sectionTitles, proof: e.target.value } })} /></label>
            <label style={{ fontSize: 12 }}>Proof copy<textarea rows={3} style={inputStyle} value={homeJson.proof.join("\n\n")} onChange={(e) => setHomeJson({ ...homeJson, proof: e.target.value.split(/\n\s*\n/).filter(Boolean) })} /></label>
            <label style={{ fontSize: 12 }}>Constraints heading<input style={inputStyle} value={homeJson.sectionTitles.constraints} onChange={(e) => setHomeJson({ ...homeJson, sectionTitles: { ...homeJson.sectionTitles, constraints: e.target.value } })} /></label>
            <label style={{ fontSize: 12 }}>Constraints intro<textarea rows={2} style={inputStyle} value={homeJson.constraintsIntro} onChange={(e) => setHomeJson({ ...homeJson, constraintsIntro: e.target.value })} /></label>
            <label style={{ fontSize: 12 }}>Featured games heading<input style={inputStyle} value={homeJson.sectionTitles.featured} onChange={(e) => setHomeJson({ ...homeJson, sectionTitles: { ...homeJson.sectionTitles, featured: e.target.value } })} /></label>
            <label style={{ fontSize: 12 }}>Action strip heading<input style={inputStyle} value={homeJson.sectionTitles.action} onChange={(e) => setHomeJson({ ...homeJson, sectionTitles: { ...homeJson.sectionTitles, action: e.target.value } })} /></label>
          </fieldset>

          <fieldset style={{ border: "1px solid var(--hairline)", borderRadius: 12, padding: 16, display: "grid", gap: 12 }}>
            <legend style={{ fontWeight: 600, fontSize: 13 }}>Featured Games ({homeJson.featured.length})</legend>
            {homeJson.featured.map((f, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: 10, border: "1px solid var(--hairline-2)", borderRadius: 8 }}>
                <input style={inputStyle} value={f.slug} placeholder="game slug" onChange={(e) => {
                  const next = [...homeJson.featured];
                  next[idx] = { ...f, slug: e.target.value };
                  setHomeJson({ ...homeJson, featured: next });
                }} />
                <input style={inputStyle} value={f.headline ?? ""} placeholder="headline" onChange={(e) => {
                  const next = [...homeJson.featured];
                  next[idx] = { ...f, headline: e.target.value };
                  setHomeJson({ ...homeJson, featured: next });
                }} />
                <textarea rows={2} style={{ ...inputStyle, gridColumn: "1 / -1" }} value={f.capability} onChange={(e) => {
                  const next = [...homeJson.featured];
                  next[idx] = { ...f, capability: e.target.value };
                  setHomeJson({ ...homeJson, featured: next });
                }} />
              </div>
            ))}
          </fieldset>

          {homeJson.featuredPost && (
            <fieldset style={{ border: "1px solid var(--hairline)", borderRadius: 12, padding: 16, display: "grid", gap: 10 }}>
              <legend style={{ fontWeight: 600, fontSize: 13 }}>Featured Build-Log Post</legend>
              <label style={{ fontSize: 12 }}>Post slug<input style={inputStyle} value={homeJson.featuredPost.slug} onChange={(e) => setHomeJson({ ...homeJson, featuredPost: { ...homeJson.featuredPost!, slug: e.target.value } })} /></label>
              <label style={{ fontSize: 12 }}>Headline<input style={inputStyle} value={homeJson.featuredPost.headline ?? ""} onChange={(e) => setHomeJson({ ...homeJson, featuredPost: { ...homeJson.featuredPost!, headline: e.target.value } })} /></label>
              <label style={{ fontSize: 12 }}>Blurb<textarea rows={2} style={inputStyle} value={homeJson.featuredPost.blurb} onChange={(e) => setHomeJson({ ...homeJson, featuredPost: { ...homeJson.featuredPost!, blurb: e.target.value } })} /></label>
            </fieldset>
          )}
        </>
      )}
    </div>
  );
}
