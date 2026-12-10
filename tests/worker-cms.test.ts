import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { handleApiRequest } from "../worker/index";
import { createLocalFsStore } from "../server/repoStore";
import {
  createEditable,
  deleteEditable,
  patchGameFrontmatter,
  saveEditable,
} from "../server/cmsCore";

async function makeTempRepo() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "rptk-cms-test-"));
  await fs.mkdir(path.join(dir, "data/games/01_tomba"), { recursive: true });
  await fs.mkdir(path.join(dir, "data/docs/01_start"), { recursive: true });
  await fs.writeFile(
    path.join(dir, "data/about.md"),
    '---\nheaderName: "Test"\nheroTitle: "Hero"\n---\n',
  );
  await fs.writeFile(
    path.join(dir, "data/home.json"),
    JSON.stringify({
      proof: [],
      featured: [{ slug: "tomba", capability: "Playable", cover: "/covers/tomba.jpg" }],
      featuredPost: { slug: "hello" },
      stories: [],
      action: [],
    }),
  );
  await fs.writeFile(
    path.join(dir, "data/games/01_tomba/index.md"),
    '---\ntitle: "Tomba!"\nstatus: "Alpha"\nplatform: "playstation"\nfeatured: true\n---\n\nHello world.\n',
  );
  await fs.writeFile(
    path.join(dir, "data/docs/01_start/index.md"),
    '---\ntitle: "Start"\nsummary: "Start here"\nupdated: "2026-01-01"\n---\n\nDocs body.\n',
  );
  return dir;
}

describe("Worker API & unified CMS core", () => {
  it("rejects unsupported HTTP methods with 405 and unknown routes with 404", async () => {
    const r405 = await handleApiRequest(new Request("https://site.test/api/cms/list", { method: "DELETE" }), {});
    expect(r405.status).toBe(405);
    const r404 = await handleApiRequest(new Request("https://site.test/api/nope"), {});
    expect(r404.status).toBe(404);
  });

  it("enforces optimistic concurrency (428/409), atomic media uploads, and broken-asset blocking", async () => {
    const dir = await makeTempRepo();
    try {
      const store = await createLocalFsStore(dir);
      const author = { name: "Tester", email: "test@example.com" };
      const id = "data/games/01_tomba/index.md";
      const orig = await store.readFile(id);
      expect(orig).not.toBeNull();

      // 428 missing expectedBase
      await expect(
        saveEditable(store, { id, raw: orig!.content, author }),
      ).rejects.toMatchObject({ status: 428 });

      // 409 stale expectedBase
      await expect(
        saveEditable(store, { id, expectedBase: "wrong-sha", raw: orig!.content, author }),
      ).rejects.toMatchObject({ status: 409 });

      // 400 referencing missing local asset
      await expect(
        saveEditable(store, {
          id,
          expectedBase: orig!.sha,
          raw: `${orig!.content}\n![Shot](./missing.webp)\n`,
          author,
        }),
      ).rejects.toMatchObject({ status: 400 });

      // Atomic upload + markdown reference in ONE commit succeeds!
      const tinyPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
      const saved = await saveEditable(store, {
        id,
        expectedBase: orig!.sha,
        raw: `${orig!.content}\n![Shot](./shot.png)\n`,
        uploads: [{ name: "shot.png", contentBase64: tinyPng }],
        author,
      });
      expect(saved.ok).toBe(true);
      expect(saved.assets).toContain("shot.png");

      // Deleting an asset still referenced in index.md is rejected!
      await expect(
        saveEditable(store, {
          id,
          expectedBase: saved.baseSha,
          raw: `${orig!.content}\n![Shot](./shot.png)\n`,
          deletes: ["shot.png"],
          author,
        }),
      ).rejects.toMatchObject({ status: 400 });

      // Scoped contributor cannot tamper with `featured` or `platform`
      await expect(
        saveEditable(store, {
          id,
          expectedBase: saved.baseSha,
          raw: orig!.content.replace("featured: true", "featured: false"),
          author,
          isScoped: true,
        }),
      ).rejects.toMatchObject({ status: 403 });

      // Deleting a game featured by bare slug in data/home.json is blocked!
      await expect(deleteEditable(store, { id, author })).rejects.toMatchObject({ status: 409 });

      // Creating a docs page validates section & publishes cleanly
      const created = await createEditable(store, {
        kind: "docs",
        section: "start",
        title: "New Guide",
        body: "Guide body.",
        author,
      });
      expect(created.id).toBe("data/docs/01_start/01_new-guide/index.md");
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("patches game frontmatter deterministically for Discord self-service updates", () => {
    const raw = '---\ntitle: "Tomba!"\nstatus: "Alpha"\ndesc: "Old"\n---\n\nBody.\n';
    const next = patchGameFrontmatter(raw, {
      status: "Beta",
      description: "New desc",
      news: "Added 60 FPS",
      date: "2026-12-10",
    });
    expect(next).toMatch(/status:\s*"?Beta"?/);
    expect(next).toMatch(/desc:\s*"?New desc"?/);
    expect(next).toContain("Added 60 FPS");
    expect(next).toMatch(/updated:\s*"?2026-12-10"?/);
    expect(next).toContain("Body.");
  });
});
