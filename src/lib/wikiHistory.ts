// Lazy-loaded ONLY when a user clicks "History" on a docs page (or visits ?history).
// Zero React dependency — keeps every public /docs/* page 100% React-free.

interface CommitEntry {
  sha: string;
  message: string;
  author: string;
  date: string;
}

interface RevisionDetail {
  ref: string;
  message: string;
  author: string;
  date: string;
  content: string;
  parent: string;
  current: string;
  latestRef?: string;
}

function lineDiff(before: string, after: string): { kind: "same" | "add" | "del"; text: string }[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const out: { kind: "same" | "add" | "del"; text: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: "same", text: a[i++] });
      j++;
    } else if (j < b.length && !a.slice(i, i + 8).includes(b[j])) {
      out.push({ kind: "add", text: b[j++] });
    } else if (i < a.length) {
      out.push({ kind: "del", text: a[i++] });
    }
  }
  return out;
}

export async function openWikiHistory(id: string): Promise<void> {
  const existing = document.getElementById("wiki-history-dialog") as HTMLDialogElement | null;
  existing?.remove();

  const dlg = document.createElement("dialog");
  dlg.id = "wiki-history-dialog";
  dlg.className = "wiki-overlay";
  dlg.style.position = "fixed";
  const panel = document.createElement("div");
  panel.className = "wiki-panel";
  dlg.appendChild(panel);
  document.body.appendChild(dlg);
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
  dlg.addEventListener("close", () => dlg.remove());

  const header = document.createElement("div");
  header.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:12px";
  const h3 = document.createElement("h3");
  h3.textContent = "Revision history";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "Close";
  closeBtn.addEventListener("click", () => dlg.close());
  header.append(h3, closeBtn);

  const body = document.createElement("div");
  body.textContent = "Loading…";
  panel.append(header, body);
  dlg.showModal();

  let isAdmin = false;
  let commits: CommitEntry[] = [];
  try {
    const [hRes, aRes] = await Promise.all([
      fetch(`/api/cms/wiki/history?id=${encodeURIComponent(id)}`),
      fetch("/api/cms/auth").catch(() => null),
    ]);
    const h = (await hRes.json()) as { commits?: CommitEntry[]; error?: string };
    if (h.error) {
      body.textContent = h.error;
      return;
    }
    commits = h.commits ?? [];
    if (aRes?.ok) {
      const a = (await aRes.json()) as { user?: { wikiAdmin?: boolean } };
      isAdmin = Boolean(a.user?.wikiAdmin);
    }
  } catch {
    body.textContent = "Could not load revision history.";
    return;
  }

  function renderList() {
    body.innerHTML = "";
    if (!commits.length) {
      body.textContent = "No revisions recorded.";
      return;
    }
    const ul = document.createElement("ul");
    for (const c of commits) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = c.sha.slice(0, 7);
      btn.addEventListener("click", () => void showRevision(c.sha));
      const strong = document.createElement("strong");
      strong.textContent = ` ${c.message.split("\n")[0]}`;
      const meta = document.createTextNode(` — ${c.author} (${c.date.slice(0, 10)})`);
      li.append(btn, strong, meta);
      ul.appendChild(li);
    }
    body.appendChild(ul);
  }

  async function showRevision(sha: string) {
    body.textContent = "Loading revision…";
    const r = await fetch(
      `/api/cms/wiki/revision?id=${encodeURIComponent(id)}&ref=${encodeURIComponent(sha)}`,
    );
    const rev = (await r.json()) as RevisionDetail & { error?: string };
    if (rev.error) {
      body.textContent = rev.error;
      return;
    }

    let mode: "diff" | "current" = "diff";
    const renderRev = () => {
      body.innerHTML = "";
      const controls = document.createElement("p");
      const back = document.createElement("button");
      back.type = "button";
      back.textContent = "← Back to commits";
      back.addEventListener("click", renderList);

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.textContent = mode === "diff" ? "Compare with current" : "Show commit diff";
      toggle.addEventListener("click", () => {
        mode = mode === "diff" ? "current" : "diff";
        renderRev();
      });
      controls.append(back, toggle);

      if (isAdmin) {
        const restoreBtn = document.createElement("button");
        restoreBtn.type = "button";
        restoreBtn.textContent = "Restore this revision";
        restoreBtn.addEventListener("click", async () => {
          const reason = window.prompt("Reason for restoring this revision:");
          if (!reason?.trim()) return;
          const rr = await fetch("/api/cms/wiki/restore", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id, ref: rev.ref, expectedRef: rev.latestRef, reason: reason.trim() }),
          });
          const res = (await rr.json().catch(() => ({}))) as { ok?: boolean; error?: string };
          window.alert(res.ok ? "Restored revision on main." : res.error || "Restore failed.");
        });
        controls.appendChild(restoreBtn);
      }

      const info = document.createElement("p");
      info.textContent = `${rev.author} · ${rev.date}`;
      const pre = document.createElement("pre");
      pre.className = "wiki-diff";
      for (const row of lineDiff(mode === "diff" ? rev.parent : rev.current, rev.content)) {
        const div = document.createElement("div");
        if (row.kind === "add") div.className = "wiki-added";
        else if (row.kind === "del") div.className = "wiki-removed";
        div.textContent = `${row.kind === "add" ? "+ " : row.kind === "del" ? "- " : "  "}${row.text}`;
        pre.appendChild(div);
      }
      body.append(controls, info, pre);
    };
    renderRev();
  }

  renderList();
}
