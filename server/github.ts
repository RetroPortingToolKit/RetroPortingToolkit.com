import { HttpError, type Env } from "./env";
import { bytesToBase64 } from "./crypto";

export interface GitHubConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

export interface TreeEntry {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}

export interface CommitFile {
  path: string;
  content: string | Uint8Array;
  encoding?: "utf-8" | "base64";
}

export interface CommitResult {
  sha: string;
  treeSha: string;
}

export function githubConfig(env: Env): GitHubConfig {
  const owner = env.CMS_REPO_OWNER || "RetroPortingToolKit";
  const repo = env.CMS_REPO_NAME || "RetroPortingToolkit.com";
  const branch = env.CMS_REPO_BRANCH || "main";
  const token = env.GITHUB_TOKEN || "";
  if (!token) throw new HttpError(503, "GITHUB_TOKEN is not configured.");
  return { owner, repo, branch, token };
}

const membershipCache = new Map<string, { role: string | null; exp: number }>();

export function clearGitHubCaches(): void {
  membershipCache.clear();
}

export class GitHubClient {
  readonly cfg: GitHubConfig;
  constructor(cfg: GitHubConfig) {
    this.cfg = cfg;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      authorization: `Bearer ${this.cfg.token}`,
      accept: "application/vnd.github+json",
      "user-agent": "retroportingtoolkit-worker/2.0",
      "x-github-api-version": "2022-11-28",
      ...extra,
    };
  }

  async rest<T = unknown>(endpoint: string, init: RequestInit = {}): Promise<T> {
    const url = endpoint.startsWith("https://")
      ? endpoint
      : `https://api.github.com${endpoint}`;
    const r = await fetch(url, {
      ...init,
      headers: this.headers(init.headers as Record<string, string> | undefined),
    });
    if (r.status === 404) throw new HttpError(404, "Not found on GitHub.");
    if (r.status === 409 || r.status === 422) {
      const msg = await r.text().catch(() => "");
      throw new HttpError(409, `Concurrent edit conflict on GitHub${msg ? `: ${msg.slice(0, 180)}` : "."}`);
    }
    if (!r.ok) {
      const msg = await r.text().catch(() => "");
      throw new HttpError(502, `GitHub API error (${r.status})${msg ? `: ${msg.slice(0, 180)}` : ""}`);
    }
    if (r.status === 204) return undefined as T;
    return (await r.json()) as T;
  }

  private repoPath(suffix: string): string {
    return `/repos/${encodeURIComponent(this.cfg.owner)}/${encodeURIComponent(this.cfg.repo)}${suffix}`;
  }

  async getBranchHead(): Promise<{ commitSha: string; treeSha: string }> {
    const ref = await this.rest<{ object: { sha: string } }>(
      this.repoPath(`/git/ref/heads/${encodeURIComponent(this.cfg.branch)}`),
    );
    const commit = await this.rest<{ sha: string; tree: { sha: string } }>(
      this.repoPath(`/git/commits/${ref.object.sha}`),
    );
    return { commitSha: commit.sha, treeSha: commit.tree.sha };
  }

  async listTree(ref?: string): Promise<{ headSha: string; entries: TreeEntry[] }> {
    const head = ref ? { commitSha: ref, treeSha: ref } : await this.getBranchHead();
    const res = await this.rest<{ tree: TreeEntry[]; truncated?: boolean }>(
      this.repoPath(`/git/trees/${encodeURIComponent(head.treeSha)}?recursive=1`),
    );
    if (res.truncated) {
      throw new HttpError(502, "Repository tree was truncated by GitHub API.");
    }
    return { headSha: head.commitSha, entries: res.tree ?? [] };
  }

  async readFile(filePath: string, ref?: string): Promise<{ content: string; sha: string } | null> {
    const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
    const q = ref ? `?ref=${encodeURIComponent(ref)}` : `?ref=${encodeURIComponent(this.cfg.branch)}`;
    try {
      const data = await this.rest<{ content?: string; encoding?: string; sha: string }>(
        this.repoPath(`/contents/${encodedPath}${q}`),
      );
      if (!data.content) return { content: "", sha: data.sha };
      const raw = atob(data.content.replace(/\s+/g, ""));
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return { content: new TextDecoder().decode(bytes), sha: data.sha };
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  async readFilesBatch(paths: string[], ref = this.cfg.branch): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    if (!paths.length) return out;
    const chunkSize = 80;
    for (let i = 0; i < paths.length; i += chunkSize) {
      const slice = paths.slice(i, i + chunkSize);
      const fields = slice
        .map((p, idx) => `f${idx}: object(expression: ${JSON.stringify(`${ref}:${p}`)}) { ... on Blob { text } }`)
        .join("\n");
      const query = `query($owner:String!,$name:String!){ repository(owner:$owner,name:$name){ ${fields} } }`;
      const res = await this.rest<{ data?: { repository?: Record<string, { text?: string } | null> } }>(
        "https://api.github.com/graphql",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query, variables: { owner: this.cfg.owner, name: this.cfg.repo } }),
        },
      );
      const repoObj = res.data?.repository ?? {};
      slice.forEach((p, idx) => {
        const text = repoObj[`f${idx}`]?.text;
        if (typeof text === "string") out.set(p, text);
      });
    }
    return out;
  }

  /** Atomic multi-file create/update/delete commit on `branch` (never force-pushes). */
  async commitChanges(opts: {
    files?: CommitFile[];
    deletes?: string[];
    moves?: { from: string; to: string; sha: string }[];
    message: string;
    author?: { name: string; email: string };
    expectedHead?: string;
    beforeRefUpdate?: () => Promise<void>;
  }): Promise<CommitResult> {
    const head = await this.getBranchHead();
    if (opts.expectedHead && opts.expectedHead !== head.commitSha) {
      throw new HttpError(409, "The page was modified by someone else. Reload to inspect the latest version.");
    }

    const treeItems: { path: string; mode: string; type: "blob"; sha: string | null }[] = [];

    for (const f of opts.files ?? []) {
      const encoding = f.content instanceof Uint8Array || f.encoding === "base64" ? "base64" : "utf-8";
      const content =
        f.content instanceof Uint8Array
          ? bytesToBase64(f.content)
          : f.content;
      const blob = await this.rest<{ sha: string }>(this.repoPath("/git/blobs"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, encoding }),
      });
      treeItems.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
    }

    for (const m of opts.moves ?? []) {
      treeItems.push({ path: m.to, mode: "100644", type: "blob", sha: m.sha });
      treeItems.push({ path: m.from, mode: "100644", type: "blob", sha: null });
    }

    for (const del of opts.deletes ?? []) {
      treeItems.push({ path: del, mode: "100644", type: "blob", sha: null });
    }

    if (!treeItems.length) {
      return { sha: head.commitSha, treeSha: head.treeSha };
    }

    const newTree = await this.rest<{ sha: string }>(this.repoPath("/git/trees"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ base_tree: head.treeSha, tree: treeItems }),
    });

    const commitPayload: Record<string, unknown> = {
      message: opts.message,
      tree: newTree.sha,
      parents: [head.commitSha],
    };
    if (opts.author) commitPayload.author = opts.author;

    const commit = await this.rest<{ sha: string }>(this.repoPath("/git/commits"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(commitPayload),
    });

    if (opts.beforeRefUpdate) await opts.beforeRefUpdate();

    await this.rest(this.repoPath(`/git/refs/heads/${encodeURIComponent(this.cfg.branch)}`), {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sha: commit.sha, force: false }),
    });

    return { sha: commit.sha, treeSha: newTree.sha };
  }

  /** Cached GitHub org membership role ("admin" | "member" | null), 120s TTL. */
  async orgRole(org: string, login: string): Promise<"admin" | "member" | null> {
    if (!org || !login) return null;
    const key = `${org.toLowerCase()}:${login.toLowerCase()}`;
    const hit = membershipCache.get(key);
    if (hit && hit.exp > Date.now()) return hit.role as "admin" | "member" | null;
    try {
      const data = await this.rest<{ state?: string; role?: string }>(
        `/orgs/${encodeURIComponent(org)}/memberships/${encodeURIComponent(login)}`,
      );
      const role = data.state === "active" && (data.role === "admin" || data.role === "member") ? data.role : null;
      membershipCache.set(key, { role, exp: Date.now() + 120_000 });
      return role;
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) {
        membershipCache.set(key, { role: null, exp: Date.now() + 120_000 });
        return null;
      }
      throw e;
    }
  }

  async listCommitsForPath(filePath: string, page = 1, perPage = 20) {
    const q = new URLSearchParams({
      path: filePath,
      sha: this.cfg.branch,
      page: String(page),
      per_page: String(perPage),
    });
    const rows = await this.rest<
      { sha: string; html_url: string; commit: { message: string; author?: { name?: string; date?: string } } }[]
    >(this.repoPath(`/commits?${q}`));
    return rows.map((r) => ({
      sha: r.sha,
      url: r.html_url,
      message: r.commit.message,
      author: r.commit.author?.name || "Unknown",
      date: r.commit.author?.date || "",
    }));
  }

  async getCommitDetail(sha: string) {
    return this.rest<{
      sha: string;
      parents?: { sha: string }[];
      files?: { filename: string; status: string }[];
      commit: { message: string; author?: { name?: string; date?: string } };
    }>(this.repoPath(`/commits/${encodeURIComponent(sha)}`));
  }

  async isReachableFromBranch(ref: string): Promise<boolean> {
    try {
      const cmp = await this.rest<{ status?: string }>(
        this.repoPath(`/compare/${encodeURIComponent(ref)}...${encodeURIComponent(this.cfg.branch)}`),
      );
      return cmp.status === "identical" || cmp.status === "ahead";
    } catch {
      return false;
    }
  }
}
