// Isolated maintainer `/task` runner.
// Creates a disposable git worktree under /tmp so automated coding tasks NEVER
// touch or collide with the owner's live working checkout.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);

export class TaskRunner {
  constructor(repoRoot) {
    this.repoRoot = repoRoot;
    this.active = null;
  }

  status() {
    if (!this.active) return "Idle — no `/task` running.";
    const sec = Math.round((Date.now() - this.active.startedAt) / 1000);
    return `Running task by ${this.active.requester} (${sec}s): ${this.active.summary}`;
  }

  stop() {
    if (!this.active) return false;
    try {
      process.kill(-this.active.pid, "SIGTERM");
    } catch {
      try {
        this.active.child.kill("SIGTERM");
      } catch {}
    }
    this.active.aborted = true;
    return true;
  }

  async run({ requester, request, canDestructive }) {
    if (this.active) {
      throw new Error(`Another task is already running (${this.status()}). Wait or run /stop.`);
    }

    const id = `rptk-task-${Date.now()}`;
    const wtDir = path.join(os.tmpdir(), id);
    await exec("git", ["fetch", "origin", "main"], { cwd: this.repoRoot });
    await exec("git", ["worktree", "add", "--detach", wtDir, "origin/main"], { cwd: this.repoRoot });

    // Symlink node_modules so checks run instantaneously without npm ci
    await fs.symlink(path.join(this.repoRoot, "node_modules"), path.join(wtDir, "node_modules")).catch(() => {});

    const prompt = [
      `Requested by ${requester} via Discord /task.`,
      canDestructive ? "" : "Do NOT delete existing published pages or perform destructive git operations.",
      "Make focused edits inside this repository worktree. Do NOT push; the runner validates and pushes if checks pass.",
      "Follow AGENTS.md and docs/AUTHORING.md.",
      "",
      `Task: ${request}`,
    ]
      .filter(Boolean)
      .join("\n");

    let child;
    try {
      const output = await new Promise((resolve, reject) => {
        child = spawn(
          process.env.CLAUDE_BIN || "claude",
          ["-p", "--model", process.env.DISCORD_TASK_MODEL || "opus", "--dangerously-skip-permissions"],
          {
            cwd: wtDir,
            detached: true,
            stdio: ["pipe", "pipe", "pipe"],
            env: {
              PATH: process.env.PATH,
              HOME: process.env.HOME,
              USER: process.env.USER,
              DEVELOPER_DIR: "/Library/Developer/CommandLineTools",
            },
          },
        );
        this.active = {
          child,
          pid: child.pid,
          requester,
          summary: request.slice(0, 100),
          startedAt: Date.now(),
          aborted: false,
        };
        let out = "";
        let err = "";
        const timer = setTimeout(() => {
          this.stop();
          reject(new Error("Task timed out after 15 minutes."));
        }, 15 * 60_000);

        child.stdout.on("data", (d) => (out += d.toString("utf8")));
        child.stderr.on("data", (d) => (err += d.toString("utf8")));
        child.on("error", (e) => {
          clearTimeout(timer);
          reject(e);
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          if (this.active?.aborted) reject(new Error("Task stopped by maintainer."));
          else if (code !== 0) reject(new Error(err.trim() || `Agent exited with code ${code}`));
          else resolve(out.trim());
        });
        child.stdin.end(prompt);
      });

      // Check if anything changed
      const status = (await exec("git", ["status", "--porcelain"], { cwd: wtDir })).stdout.trim();
      if (!status) {
        return `Finished with no file changes.\n\n${output.slice(0, 1200)}`;
      }

      // Run repo checks inside the isolated worktree before committing/pushing
      await exec("npm", ["run", "typecheck"], { cwd: wtDir });
      await exec("npm", ["run", "check:content"], { cwd: wtDir });
      await exec("npm", ["run", "build"], { cwd: wtDir });
      await exec("npm", ["run", "test"], { cwd: wtDir });

      // Stage, commit with org noreply identity, and fast-forward push to origin/main
      await exec("git", ["add", "-A"], { cwd: wtDir });
      const shortMsg = request.replace(/\s+/g, " ").trim().slice(0, 72);
      await exec(
        "git",
        [
          "-c",
          "user.name=Shokunin",
          "-c",
          "user.email=30949000+tetrisgm@users.noreply.github.com",
          "commit",
          "-m",
          `${shortMsg} (Discord /task by ${requester})`,
        ],
        { cwd: wtDir },
      );
      await exec("git", ["push", "origin", "HEAD:refs/heads/main"], { cwd: wtDir });
      const sha = (await exec("git", ["rev-parse", "--short", "HEAD"], { cwd: wtDir })).stdout.trim();
      return `Committed and pushed \`${sha}\` to \`main\` after passing typecheck, content check, build, and tests.\n\n${output.slice(0, 1000)}`;
    } finally {
      this.active = null;
      await exec("git", ["worktree", "remove", "--force", wtDir], { cwd: this.repoRoot }).catch(() => {});
      await fs.rm(wtDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
