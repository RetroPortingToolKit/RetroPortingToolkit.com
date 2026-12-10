/// <reference types="astro/client" />

declare module "../scripts/cms-validate.mjs" {
  export function splitFrontmatterRaw(raw: string): {
    frontmatterText: string;
    frontmatter: Record<string, unknown>;
    body: string;
    hasFrontmatter: boolean;
  };
  export function localAssetReferences(raw: string): string[];
  export function contentProblem(
    raw: string,
    folderFiles: Iterable<string>,
    opts?: { requireTitle?: boolean },
  ): string | null;
  export function homeJsonReferencesSlug(homeJsonRaw: string, kind: string, slug: string): boolean;
}

declare module "../scripts/release-rank.mjs" {
  export interface ReleaseEntry {
    tag: string;
    url: string;
    date?: string;
    title?: string;
  }
  export function pickRelease(list: ReleaseEntry[]): ReleaseEntry | null;
  export function releaseDecision(opts: {
    recorded: string;
    recordedUrl: string;
    pick: ReleaseEntry | null;
    feedTags?: string[];
  }): "write" | "review" | "seen";
  export function isNewsRelease(
    before: { tag: string; at?: string },
    release: { tag: string; date?: string },
  ): boolean;
}

declare module "../scripts/github-web.mjs" {
  export function releasesFromFeed(
    repo: string,
    fetcher?: typeof fetch,
  ): Promise<({ tag: string; url: string; date?: string } | null)[] | null>;
  export function compareFiles(
    repo: string,
    from: string,
    to: string,
    fetcher?: typeof fetch,
  ): Promise<unknown[]>;
}

declare module "../scripts/site-changes.mjs" {
  export function pageChanges(files: unknown[]): unknown[];
  export function changeReport(pages: unknown[], opts?: { siteUrl?: string }): string;
}
