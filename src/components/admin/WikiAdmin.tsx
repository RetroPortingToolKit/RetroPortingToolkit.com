import { useEffect, useState } from "react";
import type { AuthUser } from "./AdminApp";

interface AdminUserRow {
  github_id: string;
  login: string;
  discord_id: string | null;
  docs: number;
  suspended: number;
  display_name?: string | null;
}

interface AuditRow {
  id: number;
  actor: string;
  action: string;
  target: string;
  reason: string;
  at: string;
}

export function WikiAdmin({ user }: { user: AuthUser }) {
  const [linkCode, setLinkCode] = useState("");
  const [pendingLinks, setPendingLinks] = useState<{ hash: string; discord_id: string; discord_name: string }[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [protections, setProtections] = useState<string[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [protectPath, setProtectPath] = useState("");
  const [msg, setMsg] = useState("");

  async function refresh() {
    const acc = (await fetch("/api/cms/wiki/account").then((r) => r.json()).catch(() => ({}))) as {
      pendingLinks?: typeof pendingLinks;
    };
    setPendingLinks(acc.pendingLinks ?? []);
    if (user.wikiAdmin) {
      const adm = (await fetch("/api/cms/wiki/admin").then((r) => r.json()).catch(() => ({}))) as {
        users?: AdminUserRow[];
        protections?: string[];
        audit?: AuditRow[];
      };
      setUsers(adm.users ?? []);
      setProtections(adm.protections ?? []);
      setAudit(adm.audit ?? []);
    }
  }

  useEffect(() => {
    void refresh();
  }, [user.wikiAdmin]);

  async function generateCode() {
    const r = await fetch("/api/cms/wiki/link", { method: "POST" });
    const d = (await r.json()) as { code?: string; error?: string };
    if (d.code) setLinkCode(d.code);
    else setMsg(d.error || "Could not generate link code.");
  }

  async function confirmLink(hash: string) {
    const r = await fetch("/api/cms/wiki/confirm-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hash }),
    });
    const d = (await r.json()) as { ok?: boolean; error?: string };
    setMsg(d.ok ? "Discord account linked." : d.error || "Failed.");
    await refresh();
  }

  async function modUser(githubId: string, action: "grant-docs" | "revoke-docs" | "disable" | "enable" | "unlink") {
    const reason = window.prompt(`Reason for ${action}:`);
    if (!reason?.trim()) return;
    const r = await fetch("/api/cms/wiki/user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ githubId, action, reason: reason.trim() }),
    });
    const d = (await r.json()) as { ok?: boolean; error?: string };
    setMsg(d.ok ? `Applied ${action}.` : d.error || "Failed.");
    await refresh();
  }

  async function toggleProtect(path: string, protect: boolean) {
    const reason = window.prompt(`Reason to ${protect ? "protect" : "unprotect"} ${path}:`);
    if (!reason?.trim()) return;
    const r = await fetch("/api/cms/wiki/protect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path, protect, reason: reason.trim() }),
    });
    const d = (await r.json()) as { ok?: boolean; error?: string };
    setMsg(d.ok ? "Updated page protection." : d.error || "Failed.");
    setProtectPath("");
    await refresh();
  }

  return (
    <div className="wiki-panel" style={{ maxWidth: 920 }}>
      <h2>Account &amp; Contributions</h2>
      {msg && <p><strong>{msg}</strong></p>}

      <p>
        Signed in as <strong>{user.name}</strong> ({user.login}) ·{" "}
        {user.githubLinked ? "GitHub linked" : <a href="/api/cms/auth/github/start?link=1">Link GitHub</a>} ·{" "}
        {user.discordLinked ? "Discord linked" : <a href="/api/cms/auth/discord/start?link=1">Link Discord</a>}
      </p>

      {user.githubLinked && !user.discordLinked && (
        <div style={{ margin: "12px 0" }}>
          <button type="button" onClick={() => void generateCode()}>Generate Discord /link code</button>
          {linkCode && (
            <p>Run <code>/link code:{linkCode}</code> in Discord within 10 minutes, then confirm below.</p>
          )}
        </div>
      )}

      {pendingLinks.length > 0 && (
        <div style={{ margin: "12px 0" }}>
          <h3>Pending Discord links</h3>
          {pendingLinks.map((p) => (
            <div key={p.hash}>
              Discord user <strong>{p.discord_name}</strong> ({p.discord_id}){" "}
              <button type="button" onClick={() => void confirmLink(p.hash)}>Confirm link</button>
            </div>
          ))}
        </div>
      )}

      {user.wikiAdmin && (
        <>
          <h3 style={{ marginTop: 28 }}>Users ({users.length})</h3>
          <table>
            <thead>
              <tr><th>Login</th><th>Discord</th><th>Docs</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.github_id}>
                  <td>{u.login}</td>
                  <td>{u.discord_id || "—"}</td>
                  <td>{u.docs ? "Yes" : "Auto/No"}</td>
                  <td>{u.suspended ? "Disabled" : "Active"}</td>
                  <td>
                    <button type="button" onClick={() => void modUser(u.github_id, u.docs ? "revoke-docs" : "grant-docs")}>
                      {u.docs ? "Revoke docs" : "Grant docs"}
                    </button>
                    <button type="button" onClick={() => void modUser(u.github_id, u.suspended ? "enable" : "disable")}>
                      {u.suspended ? "Enable" : "Disable"}
                    </button>
                    {u.discord_id && !u.suspended && (
                      <button type="button" onClick={() => void modUser(u.github_id, "unlink")}>Unlink</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ marginTop: 28 }}>Protected docs pages</h3>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <input
              type="text"
              value={protectPath}
              onChange={(e) => setProtectPath(e.target.value)}
              placeholder="data/docs/01_start/index.md"
              style={{ flex: 1, padding: 6 }}
            />
            <button type="button" onClick={() => protectPath && void toggleProtect(protectPath.trim(), true)}>Protect</button>
          </div>
          <ul>
            {protections.map((p) => (
              <li key={p}>
                <code>{p}</code>{" "}
                <button type="button" onClick={() => void toggleProtect(p, false)}>Unprotect</button>
              </li>
            ))}
          </ul>

          <h3 style={{ marginTop: 28 }}>Recent audit log</h3>
          <table>
            <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
            <tbody>
              {audit.slice(0, 30).map((a) => (
                <tr key={a.id}>
                  <td>{a.at}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.target}</td><td>{a.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
