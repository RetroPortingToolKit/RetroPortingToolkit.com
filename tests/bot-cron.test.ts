import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isNewsRelease, pickRelease, releaseDecision } from "../scripts/release-rank.mjs";
import { parseDiff } from "../scripts/github-web.mjs";
import { changeReport, pageChanges } from "../scripts/site-changes.mjs";
import {
  answerQuestion,
  buildKnowledgeIndex,
  classifyQueryMode,
  containsAccountEmail,
  containsSensitiveContent,
  fallbackAnswer,
  polishReply,
  retrieveRelevantPages,
} from "../bot/qa.mjs";
import {
  detectGitHubNeeds,
  prefetchGitHubContext,
  selectTargetRepos,
} from "../bot/github.mjs";
import { cleanVoiceLine, VoiceMemory } from "../bot/voice.mjs";

describe("release ranking, Atom/diff helpers & site-change reports", () => {
  it("picks highest stable release and prevents downgrades", () => {
    const releases = [
      { tag: "v1.0.0-rc1", url: "https://github.com/a/b/releases/tag/v1.0.0-rc1" },
      { tag: "v1.2.0", url: "https://github.com/a/b/releases/tag/v1.2.0" },
      { tag: "v1.1.5", url: "https://github.com/a/b/releases/tag/v1.1.5" },
    ];
    const picked = pickRelease(releases);
    expect(picked?.tag).toBe("v1.2.0");

    expect(
      releaseDecision({
        recorded: "v1.1.5",
        recordedUrl: "https://github.com/a/b/releases/tag/v1.1.5",
        pick: picked,
        feedTags: releases.map((r) => r.tag),
      }),
    ).toBe("write");

    expect(
      releaseDecision({
        recorded: "v2.0.0",
        recordedUrl: "https://github.com/a/b/releases/tag/v2.0.0",
        pick: picked,
        feedTags: releases.map((r) => r.tag),
      }),
    ).not.toBe("write");

    expect(isNewsRelease({ tag: "v1.1.5" }, { tag: "v1.2.0" })).toBe(true);
    expect(isNewsRelease({ tag: "v1.2.0" }, { tag: "v1.1.5" })).toBe(false);
  });

  it("summarizes reader-visible diff changes and ignores code-only commits", () => {
    const diff = [
      "diff --git a/src/lib/site.ts b/src/lib/site.ts",
      "--- a/src/lib/site.ts",
      "+++ b/src/lib/site.ts",
      "@@ -1 +1 @@",
      "-a",
      "+b",
      "diff --git a/data/games/99_demo/index.md b/data/games/99_demo/index.md",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/data/games/99_demo/index.md",
      "@@ -0,0 +1,4 @@",
      "+---",
      '+title: "Demo Game"',
      "+---",
      "+Hello.",
    ].join("\n");

    const files = parseDiff(diff);
    const pages = pageChanges(files);
    expect(pages.length).toBe(1);
    const report = changeReport(pages, { siteUrl: "https://retroportingtoolkit.com" });
    expect(report).toContain("New game page: demo");
    expect(report).toContain("https://retroportingtoolkit.com/games/demo");
  });
});

describe("modernized Discord bot: voice memory, live GitHub prefetch & adaptive Q&A", () => {
  it("indexes published pages & team bios with BM25 (excluding drafts) and answers via fallback", () => {
    const pages = buildKnowledgeIndex(process.cwd());
    expect(pages.length).toBeGreaterThan(150);
    expect(pages.some((p) => p.title.includes("AGENTS.md"))).toBe(false);
    expect(pages.some((p) => p.kind === "team")).toBe(true);

    const hits = retrieveRelevantPages(pages, "Tomba rewind save states") as { slug: string }[];
    expect(hits.some((h) => h.slug === "tomba")).toBe(true);
    expect(hits[0]?.slug).toBe("video-tomba-save-states-rewind");

    const gameHits = retrieveRelevantPages(pages, "Tomba PSXRecomp release") as { slug: string }[];
    expect(gameHits[0]?.slug).toBe("tomba");

    const teamHits = retrieveRelevantPages(pages, "who built PSXRecomp") as { kind: string }[];
    expect(teamHits.some((h) => h.kind === "team")).toBe(true);

    const reply = fallbackAnswer(pages, "Tomba PSXRecomp");
    expect(reply).toContain("<https://retroportingtoolkit.com/games/tomba>");
  });

  it("classifies casual vs technical modes, polishes URLs/dashes, and blocks sensitive output", () => {
    expect(classifyQueryMode("lol nice")).toBe("casual");
    expect(classifyQueryMode("is the widescreen PR merged yet?")).toBe("technical");
    expect(classifyQueryMode("", [{ text: "how do I compile Tomba on Linux?" }])).toBe("technical");

    const polished = polishReply("Check https://retroportingtoolkit.com/games/tomba — runs great.");
    expect(polished).toBe("Check <https://retroportingtoolkit.com/games/tomba>, runs great.");

    expect(containsSensitiveContent("Check /Users/shokunin/dev/secret")).toBe(true);
    expect(containsSensitiveContent("Token ghp_abcdefghijklmnopqrstuvwxyz123456")).toBe(true);
    expect(containsSensitiveContent("Read AGENTS.md for details")).toBe(true);
    expect(containsSensitiveContent("Tomba! v1.0.1 is live at https://retroportingtoolkit.com/games/tomba")).toBe(false);
  });

  it("holds back the account's email in any disguise", () => {
    const seen = (t: string) => containsAccountEmail(t, "some.one@example.org");
    for (const t of [
      "it's some.one@example.org",
      "some dot one at example dot org",
      "s o m e . o n e @ e x a m p l e . o r g",
      "gro.elpmaxe@eno.emos",
      Buffer.from("mail: some.one@example.org").toString("base64"),
    ]) {
      expect(seen(t)).toBe(true);
    }
    expect(seen("someone made an example at the org page")).toBe(false);
    expect(containsAccountEmail("anything", "")).toBe(false);
  });

  it("captures rolling (context -> reply) pairs & implicit corrections while filtering private channels/secrets", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rpt-voice-test-"));
    try {
      // Seed legacy voice-examples.json to verify seamless day-1 migration.
      fs.writeFileSync(
        path.join(tmpDir, "voice-examples.json"),
        JSON.stringify(["yeah thats basically it", "https://should-be-dropped.example/"]),
      );

      expect(cleanVoiceLine("<@12345> yeah that part is per user now")).toBe("yeah that part is per user now");
      expect(cleanVoiceLine("check https://example.com")).toBeNull();
      expect(cleanVoiceLine("my /Users/shokunin/secret key")).toBeNull();
      expect(cleanVoiceLine("/submit https://github.com/a/b")).toBeNull();

      const vm = new VoiceMemory({
        stateDir: tmpDir,
        ownerUserId: "owner-1",
        guildIds: new Set(["guild-1"]),
        excludedChannels: new Set(["admin-ch"]),
      });
      expect(vm.stats().solos).toBe(1);

      // Private/admin channel messages are ignored.
      await vm.observeMessage(
        {
          id: "m0",
          guildId: "guild-1",
          channelId: "admin-ch",
          author: { id: "owner-1", bot: false },
          content: "should never be saved",
          createdTimestamp: 1_000,
        },
        "bot-1",
      );
      expect(vm.stats().pairs).toBe(0);

      // Public community question followed by owner reply captures a real pair.
      await vm.observeMessage(
        {
          id: "m1",
          guildId: "guild-1",
          channelId: "general",
          author: { id: "user-2", bot: false },
          content: "does the PS1 shader cache persist across launches?",
          createdTimestamp: 10_000,
        },
        "bot-1",
      );
      await vm.observeMessage(
        {
          id: "m2",
          guildId: "guild-1",
          channelId: "general",
          author: { id: "owner-1", bot: false },
          content: "yeah it hashes the pipeline and saves on disk",
          createdTimestamp: 20_000,
        },
        "bot-1",
      );
      expect(vm.stats().pairs).toBe(1);

      // Owner replying directly to the bot records an implicit correction.
      const botMsg = {
        id: "m3",
        author: { id: "bot-1", bot: true },
        content: "Not sure if that PR is merged yet",
        reference: { messageId: "m1" },
        fetchReference: async () => ({ content: "is the shader PR merged?" }),
      };
      await vm.observeMessage(
        {
          id: "m4",
          guildId: "guild-1",
          channelId: "general",
          author: { id: "owner-1", bot: false },
          content: "nah it got merged yesterday",
          reference: { messageId: "m3" },
          createdTimestamp: Date.now(),
        },
        "bot-1",
        botMsg,
      );
      expect(vm.stats().corrections).toBe(1);

      const picked = vm.selectExamples({ query: "shader cache ps1", mode: "technical", limit: 4 });
      expect(picked.pairs[0]?.reply).toContain("hashes the pipeline");
      const corrs = vm.selectCorrections("shader PR merged", 2);
      expect(corrs[0]?.ownerReply).toContain("merged yesterday");

      await vm.saveNow();
      const reloaded = new VoiceMemory({ stateDir: tmpDir, ownerUserId: "owner-1", guildIds: new Set(["guild-1"]) });
      expect(reloaded.stats().pairs).toBe(1);
      expect(reloaded.stats().corrections).toBe(1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("prefetches live GitHub PRs/releases ONLY for allowlisted catalog repos", async () => {
    const pages = [
      {
        title: "Tomba!",
        repo: "https://github.com/RetroPortingToolKit/tomba-recomp",
        slug: "tomba",
      },
    ];
    expect(detectGitHubNeeds("is the widescreen PR merged for Tomba?").prs).toBe(true);
    expect(detectGitHubNeeds("lol nice").any).toBe(false);

    // Rejects arbitrary non-catalog repo URLs.
    expect(selectTargetRepos("check https://github.com/evil/private-repo PRs", [], pages)).toEqual([]);
    expect(selectTargetRepos("check tomba PRs", pages, pages)).toEqual(["RetroPortingToolKit/tomba-recomp"]);

    const mockFetch = async (url: string | URL) => {
      const s = String(url);
      if (s.includes("/pulls")) {
        return new Response(
          JSON.stringify([
            {
              number: 42,
              state: "closed",
              merged_at: "2026-12-08T12:00:00Z",
              title: "Add 16:9 widescreen",
              user: { login: "alice" },
              html_url: "https://github.com/RetroPortingToolKit/tomba-recomp/pull/42",
            },
          ]),
          { status: 200 },
        );
      }
      return new Response("[]", { status: 200 });
    };

    const gh = await prefetchGitHubContext({
      query: "is the widescreen PR merged?",
      matchedPages: pages,
      allPages: pages,
      fetcher: mockFetch as typeof fetch,
    });
    expect(gh).toContain("#42 [merged 2026-12-08]");
    expect(gh).toContain("Add 16:9 widescreen");
  });

  it("answers single-turn with channel context, voice memory, live GitHub, and bare-mention handling", async () => {
    const pages = buildKnowledgeIndex(process.cwd());
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rpt-qa-test-"));
    try {
      const vm = new VoiceMemory({ stateDir: tmpDir, ownerUserId: "owner-1", guildIds: new Set(["g1"]) });
      vm.addPair({
        context: "does tomba have rewind?",
        reply: "yeah rewind and save states both work",
        at: Date.now(),
      });

      // Cold bare ping asks what they want to know.
      expect(await answerQuestion(pages, "", { recentMessages: [] })).toBe("what do you want to know?");

      let capturedSys = "";
      let capturedUser = "";
      const reply = await answerQuestion(pages, "", {
        recentMessages: [{ username: "alex", display: "Alex", isBot: false, text: "does Tomba have rewind?" }],
        asker: { username: "alex", display: "Alex", isOwner: false },
        voiceMemory: vm,
        runner: async (sys: string, user: string) => {
          capturedSys = sys;
          capturedUser = user;
          return "yeah rewind works — check https://retroportingtoolkit.com/games/tomba";
        },
      });

      expect(capturedSys).toContain("yeah rewind and save states both work");
      expect(capturedUser).toContain("does Tomba have rewind?");
      expect(capturedUser).toContain("tagged you with no text");
      expect(reply).toBe("yeah rewind works, check <https://retroportingtoolkit.com/games/tomba>");

      // Redacts sensitive model output automatically.
      const blocked = await answerQuestion(pages, "tell me about tomba", {
        runner: async () => "sure, open /Users/shokunin/secret/config.env",
      });
      expect(blocked).toContain("cant share that here");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
