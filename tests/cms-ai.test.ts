import { describe, expect, it } from "vitest";
import { applySurgicalEdits, parseAiEditJson, runAiPageEdit } from "../server/cmsAi";
import { handleCms } from "../server/cmsApi";
import type { Env } from "../server/env";
import type { RepoStore } from "../server/repoStore";

function dummyStore(): RepoStore {
  return {
    listTree: async () => ({ headSha: "abc1234", entries: [] }),
    readFile: async () => null,
    commitFiles: async () => ({ sha: "def5678", baseSha: "def5678" }),
    listHistory: async () => [],
    readRevision: async () => ({ sha: "abc", message: "", date: "", author: "", content: "" }),
  } as unknown as RepoStore;
}

describe("in-page AI editor (cmsAi)", () => {
  it("parses plain JSON and fenced JSON edit plans cleanly", () => {
    const fenced = [
      "Here you go:",
      "```json",
      '{"reply":"Tightened the intro.","title":"New Title","edits":[{"oldText":"old sentence","newText":"new sentence","summary":"Tighten intro"}]}',
      "```",
    ].join("\n");
    const plan = parseAiEditJson(fenced);
    expect(plan.reply).toBe("Tightened the intro.");
    expect(plan.title).toBe("New Title");
    expect(plan.edits).toHaveLength(1);
    expect(plan.edits[0].oldText).toBe("old sentence");
  });

  it("applies surgical edits safely while preserving media links and reporting misses", () => {
    const body = [
      "Intro paragraph with some extra words.",
      "",
      "![Gameplay clip](./rrf-rr1.mp4)",
      "",
      "Second paragraph here.",
    ].join("\n");

    const { body: updated, applied, skipped } = applySurgicalEdits(body, [
      { oldText: "Intro paragraph with some extra words.", newText: "Crisp intro paragraph.", summary: "Tighten intro" },
      { oldText: "nonexistent text", newText: "ignored" },
    ]);

    expect(applied).toHaveLength(1);
    expect(skipped).toBe(1);
    expect(updated).toContain("Crisp intro paragraph.");
    expect(updated).toContain("![Gameplay clip](./rrf-rr1.mp4)");
    expect(updated).toContain("Second paragraph here.");
  });

  it("runs surgical edits through Cloudflare Workers AI binding", async () => {
    const env: Env = {
      AI: {
        run: async () => ({
          response: JSON.stringify({
            reply: "Updated the opening line.",
            edits: [
              {
                oldText: "Hello retro world.",
                newText: "Hello PlayStation racing fans.",
                summary: "Update greeting",
              },
            ],
          }),
        }),
      },
    };

    const res = await runAiPageEdit(
      env,
      {
        id: "data/blog/45_ridge-racer-forever-and-wipeout-forever/index.md",
        prompt: "Make the greeting specific to PS1 racing fans",
        title: "Announcing Ridge Racer Forever",
        body: "Hello retro world.\n\n![Clip](./rrf-rr1.mp4)",
      },
      "https://retroportingtoolkit.com",
    );

    expect(res.ok).toBe(true);
    expect(res.provider).toBe("cloudflare");
    expect(res.applied).toHaveLength(1);
    expect(res.body).toContain("Hello PlayStation racing fans.");
    expect(res.body).toContain("![Clip](./rrf-rr1.mp4)");
  });

  it("rejects unauthenticated requests to /api/cms/ai-edit with 401", async () => {
    const req = new Request("https://retroportingtoolkit.com/api/cms/ai-edit", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://retroportingtoolkit.com",
      },
      body: JSON.stringify({
        id: "data/blog/45_ridge-racer-forever-and-wipeout-forever/index.md",
        prompt: "Edit this",
        title: "Test",
        body: "Hello",
      }),
    });

    await expect(handleCms(req, { CMS_ENV: "prod" }, dummyStore())).rejects.toMatchObject({
      status: 401,
    });
  });
});
