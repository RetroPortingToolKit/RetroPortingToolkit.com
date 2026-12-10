import { GitHubClient, githubConfig, type CommitFile, type TreeEntry } from "./github";
import { HttpError, type Env } from "./env";
import { base64ToBytes, sha256Hex } from "./crypto";

export interface CommitHistoryItem {
  sha: string;
  url: string;
  message: string;
  author: string;
  date: string;
}

export interface RepoStore {
  readonly mode: "github" | "fs";
  listTree(): Promise<{ headSha: string; entries: TreeEntry[] }>;
  readFile(path: string, ref?: string): Promise<{ content: string; sha: string } | null>;
  readFilesBatch(paths: string[]): Promise<Map<string, string>>;
  commitChanges(opts: {
    files?: CommitFile[];
    deletes?: string[];
    moves?: { from: string; to: string; sha: string }[];
    message: string;
    author?: { name: string; email: string };
    expectedSha?: { path: string; sha: string };
    expectedHead?: string;
    beforeRefUpdate?: () => Promise<void>;
  }): Promise<{ sha: string }>;
  listHistory(path: string, page?: number): Promise<CommitHistoryItem[]>;
  readRevision(path: string, ref: string): Promise<{
    ref: string;
    message: string;
    author: string;
    date: string;
    content: string;
    parent: string;
    current: string;
    latestRef: string;
    files: string[];
    deleted: boolean;
  }>;
  readonly github?: GitHubClient;
}

export class GitHubRepoStore implements RepoStore {
  readonly mode = "github" as const;
  readonly github: GitHubClient;
  constructor(env: Env) {
    this.github = new GitHubClient(githubConfig(env));
  }

  listTree() {
    return this.github.listTree();
  }

  readFile(filePath: string, ref?: string) {
    return this.github.readFile(filePath, ref);
  }

  readFilesBatch(paths: string[]) {
    return this.github.readFilesBatch(paths);
  }

  async commitChanges(opts: {
    files?: CommitFile[];
    deletes?: string[];
    moves?: { from: string; to: string; sha: string }[];
    message: string;
    author?: { name: string; email: string };
    expectedSha?: { path: string; sha: string };
    expectedHead?: string;
    beforeRefUpdate?: () => Promise<void>;
  }) {
    if (opts.expectedSha) {
      const current = await this.github.readFile(opts.expectedSha.path);
      if (!current || current.sha !== opts.expectedSha.sha) {
        throw new HttpError(409, "This page changed since you opened it. Reload to review the latest version.");
      }
    }
    const res = await this.github.commitChanges({
      files: opts.files,
      deletes: opts.deletes,
      moves: opts.moves,
      message: opts.message,
      author: opts.author,
      expectedHead: opts.expectedHead,
      beforeRefUpdate: opts.beforeRefUpdate,
    });
    return { sha: res.sha };
  }

  listHistory(filePath: string, page = 1) {
    return this.github.listCommitsForPath(filePath, page, 20);
  }

  async readRevision(filePath: string, ref: string) {
    if (!/^[a-f0-9]{7,40}$/i.test(ref)) throw new HttpError(400, "Invalid commit ref.");
    const ok = await this.github.isReachableFromBranch(ref);
    if (!ok) throw new HttpError(404, "Revision is not on the default branch.");
    const [detail, head, atRef, current] = await Promise.all([
      this.github.getCommitDetail(ref),
      this.github.getBranchHead(),
      this.github.readFile(filePath, ref),
      this.github.readFile(filePath),
    ]);
    const parentSha = detail.parents?.[0]?.sha;
    const atParent = parentSha ? await this.github.readFile(filePath, parentSha) : null;
    return {
      ref: detail.sha,
      message: detail.commit.message,
      author: detail.commit.author?.name || "Unknown",
      date: detail.commit.author?.date || "",
      content: atRef?.content ?? "",
      parent: atParent?.content ?? "",
      current: current?.content ?? "",
      latestRef: head.commitSha,
      files: (detail.files ?? []).map((f) => f.filename),
      deleted: !atRef,
    };
  }
}

/** Local filesystem store used ONLY during `astro dev` (replaces 1,472-LOC cms-dev.mjs). */
export async function createLocalFsStore(root: string): Promise<RepoStore> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const exec = promisify(execFile);

  const safePath = (rel: string): string => {
    const clean = rel.replace(/^\/+/, "");
    const abs = path.resolve(root, clean);
    if (!abs.startsWith(path.resolve(root) + path.sep)) {
      throw new HttpError(400, "Path escapes repository root.");
    }
    return abs;
  };

  async function walk(relDir: string, out: TreeEntry[]) {
    const absDir = safePath(relDir);
    let entries;
    try {
      entries = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const rel = `${relDir}/${e.name}`;
      if (e.isDirectory()) {
        await walk(rel, out);
      } else if (e.isFile()) {
        const buf = await fs.readFile(safePath(rel));
        out.push({
          path: rel,
          type: "blob",
          sha: (await sha256Hex(buf.toString("base64"))).slice(0, 40),
          size: buf.length,
        });
      }
    }
  }

  const readFileImpl = async (relPath: string): Promise<{ content: string; sha: string } | null> => {
    try {
      const buf = await fs.readFile(safePath(relPath));
      return {
        content: buf.toString("utf8"),
        sha: (await sha256Hex(buf.toString("base64"))).slice(0, 40),
      };
    } catch {
      return null;
    }
  };

  return {
    mode: "fs",
    async listTree() {
      const entries: TreeEntry[] = [];
      await walk("data", entries);
      await walk("public/previews", entries);
      let headSha = "local-dev";
      try {
        headSha = (await exec("git", ["rev-parse", "HEAD"], { cwd: root })).stdout.trim();
      } catch {}
      return { headSha, entries };
    },
    readFile: readFileImpl,
    async readFilesBatch(paths: string[]) {
      const map = new Map<string, string>();
      await Promise.all(
        paths.map(async (p) => {
          const hit = await readFileImpl(p);
          if (hit) map.set(p, hit.content);
        }),
      );
      return map;
    },
    async commitChanges(opts) {
      if (opts.expectedSha) {
        const cur = await readFileImpl(opts.expectedSha.path);
        if (!cur || cur.sha !== opts.expectedSha.sha) {
          throw new HttpError(409, "File changed on disk since you opened it. Reload first.");
        }
      }
      for (const m of opts.moves ?? []) {
        const from = safePath(m.from);
        const to = safePath(m.to);
        await fs.mkdir(path.dirname(to), { recursive: true });
        await fs.rename(from, to);
      }
      for (const f of opts.files ?? []) {
        const abs = safePath(f.path);
        await fs.mkdir(path.dirname(abs), { recursive: true });
        if (f.content instanceof Uint8Array) {
          await fs.writeFile(abs, f.content);
        } else if (f.encoding === "base64") {
          await fs.writeFile(abs, base64ToBytes(f.content));
        } else {
          await fs.writeFile(abs, f.content, "utf8");
        }
      }
      for (const d of opts.deletes ?? []) {
        await fs.rm(safePath(d), { force: true });
      }
      return { sha: `local-${Date.now()}` };
    },
    async listHistory(relPath: string) {
      try {
        const { stdout } = await exec(
          "git",
          ["log", "-n", "20", "--format=%H\t%an\t%aI\t%s", "--", relPath],
          { cwd: root },
        );
        return stdout
          .trim()
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const [sha, author, date, message] = line.split("\t");
            return { sha, author, date, message, url: "" };
          });
      } catch {
        return [];
      }
    },
    async readRevision(relPath: string, ref: string) {
      const show = async (spec: string) => {
        try {
          return (await exec("git", ["show", spec], { cwd: root })).stdout;
        } catch {
          return "";
        }
      };
      const [content, parent, currentObj, meta] = await Promise.all([
        show(`${ref}:${relPath}`),
        show(`${ref}^:${relPath}`),
        readFileImpl(relPath),
        exec("git", ["show", "-s", "--format=%an\t%aI\t%B", ref], { cwd: root })
          .then((r) => r.stdout)
          .catch(() => "Unknown\t\t"),
      ]);
      const [author = "Unknown", date = "", ...msgParts] = meta.split("\t");
      return {
        ref,
        author,
        date,
        message: msgParts.join("\t").trim(),
        content,
        parent,
        current: currentObj?.content ?? "",
        latestRef: "HEAD",
        files: [relPath],
        deleted: !content,
      };
    },
  };
}
