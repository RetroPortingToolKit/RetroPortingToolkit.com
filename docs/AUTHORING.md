# Writing a page for this site

What a page is, whichever way you are creating it: editing this repo, using the
editor at `/admin`, or posting through the API. The mechanics differ, the rules
below do not.

## The four kinds

Pick by what the thing IS, not by where someone wants it to appear.

| Kind | Directory | URL | For |
|---|---|---|---|
| `blog` | `data/blog/` | `/blog/<slug>` | news, build logs, write-ups, videos, press coverage |
| `games` | `data/games/` | `/games/<slug>` | one game that has been recompiled or ported |
| `hardware` | `data/hardware/` | `/hardware/<slug>` | a console's toolchain and the ecosystem around it |
| `docs` | `data/docs/` | `/docs/<section>/<slug>` | documentation: a concept, a guide, or reference |

`games` and `hardware` are catalogue entries, not articles. Writing *about* a
game is a `blog` post that links to the game's page. Documentation explains the
toolkit as a whole, so a page about one project's news is a `blog` post and a
page about one console's toolchain is a `hardware` entry.

Note the plural: the directory is `data/games/`, and the API's `kind` is
`games`. The site's own content layer calls that kind `game`, singular. Use the
directory name anywhere you are choosing a kind. `docs` is plural everywhere:
the directory, the API's `kind`, the content layer's kind, and the URL.

## A page is a folder

```
data/blog/30_tomba-boots-end-to-end/
  index.md          the page
  shot.png          media it embeds
```

The folder name is `<order>_<slug>`. The slug is the URL, so **renaming the
folder changes the address** and breaks links to the old one. The number orders
items within a kind; take the next free one.

### Docs pages nest one level

Documentation is the one kind with sections, and the folder path is the address:

```
data/docs/01_start/
  index.md                    the section's own page, at /docs/start
  01_quickstart/
    index.md                  a page in it, at /docs/start/quickstart
```

Both levels are numbered, and the numbers order the sidebar: the section folder
orders the sections, the page folder orders the pages inside one. Renaming a
section folder moves every page under it and changes every one of their
addresses. Nothing goes deeper than this, and nothing goes directly in
`data/docs/`: the build fails loudly rather than publishing a page at an address
the site cannot serve.

## Frontmatter

Every kind wants `title`, `desc` (the one line under the title on its card) and
`tags`. `kicker` is the small label above the title. `cover` is the card image,
a path like `./shot.png` or `/covers/name.jpg`.

- `blog` also takes `date` (`YYYY-MM-DD`), `authors`, `authorAvatar`, `venue`
  (the outlet, for press or video coverage) and `videoUrl`. `authors` is a
  list of team names exactly as `/team` spells them —
  `authors: ["Shokunin", "Matthew Stanley"]` — and a post may carry several;
  the byline, the feeds and the structured data list them all. A name that is
  not on the team is kept as written, for a guest. The older single
  `author: "Shokunin"` still works and means the same as a one-name list.
- `games` also takes `platform` (a hardware slug, e.g. `playstation`), `status`
  (e.g. `Playable alpha`), `availability` and `repo`.
- `hardware` also takes `status` and `repo`.
- `docs` also takes `summary` (the one sentence under the title, which is what a
  reader choosing between pages actually reads), `pageType` (`concept`, `guide`,
  `reference` or `project`), `sectionTitle` on a section's own page (its name in
  navigation, when that should differ from the page title) and `order` (a
  number, which overrides the folder's prefix so the sidebar can be reordered
  without renaming folders and changing addresses). It takes no `date` and no
  `year`: a docs page is maintained, not published on a day. It takes `updated`
  instead, a `YYYY-MM-DD` date meaning the day the page's content last changed.
  The code treats it as optional, but write it: every docs page carries one. It
  renders as the "Last updated" stamp at the foot of the page, and in the page's
  own `.md` twin and in `llms-full.txt`. `repos` is a YAML list of the
  repository URLs the page documents, one URL per line under the key, never a
  bare string. It is optional, and the pattern is that a page inside a section
  carries it while a section's own page does not. Only `scripts/gen-llms.mjs`
  reads it, printing it as "Source repositories" in those same two places; the
  rendered page never shows it.

  Frontmatter `updated` deliberately outranks the date of the last commit that
  touched the page, and `scripts/gen-docs-dates.mjs` sets out why at the top of
  the file. The short version is that git cannot be trusted to answer: a page
  written through the CMS is untracked between the write and the commit that
  publishes it, and the deploy is a shallow clone, where the one fetched commit
  looks like it added every file. Git is only the fallback for a page with no
  `updated`, and where git can speak it audits instead: a page committed after
  the date it claims is named in the build log. So set `updated` when you change
  what the page says.

`featured: true` promotes an item onto the home page. `draft: true` holds it
back: it leaves every listing, the feeds and the sitemap, but keeps its own URL
so it can be previewed. That URL is public but unlisted — `noindex`, reachable
by nobody who is not handed the link — so it is the address to share when a
post wants a second pair of eyes before it is announced; the editor offers it
as "Open unlisted link" on a draft's row. Read an existing page in the same
kind before inventing a field; the ones above are the ones the site reads.

## Media

Media lives in the page's own folder and is embedded with a relative path. The
alt text renders as a visible caption, so write a caption, not alt-text
boilerplate:

```markdown
![Tomba! running at 1440p](./shot.png)
```

A YouTube URL in the same syntax renders as a click-to-play embed, and video is
embedded, never re-hosted:

```markdown
![Watch the run](https://www.youtube.com/watch?v=VIDEO_ID)
```

An interactive figure, such as a chart or map with its own script, is a
self-contained HTML page committed at `public/embeds/<name>.html` and
referenced with the same syntax and a root path:

```markdown
![Every system and shared core. Tap a system to see its games.](/embeds/ecosystem-map.html)
```

It renders in a sandboxed frame (scripts and new-tab links only, no access to
the site's cookies, storage or page) at the article's width. The page reports
its height so the frame never scrolls: post
`{ type: "rptk:embed-height", height }` to `parent` whenever the content
resizes, and again when the page sends `{ type: "rptk:embed-ping" }`. It must
fit a 390px wide phone. Embeds are added in the repo, not through `/admin` or
the API, and `npm run check:content` fails on a reference to one that does not
exist. Feeds show the caption as a link to the embed.

`public/previews/<slug>.mp4` plus `<slug>.webp` drive an animated card in place
of a static cover. Encode clips as silent 720p H.264 with `faststart` and a
first-frame WebP poster:

```sh
ffmpeg -i clip.mov -vf "scale=1280:-2" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -an -movflags +faststart public/previews/<slug>.mp4
ffmpeg -i public/previews/<slug>.mp4 -vframes 1 -f image2pipe -vcodec png - | cwebp -quiet -q 82 -m 6 -sharp_yuv -o public/previews/<slug>.webp -- -
```

Do not put media in a clump. Each figure sits next to the sentence it supports.

## Code blocks

Every fenced block declares its language. A block that quotes a real file also
names that file in the info string, and the name renders as a label on the block
itself:

````
```toml title="bios/SCPH1001.toml"
name = "SCPH1001"
load_addr = 0x1FC00000
```
````

Use the same path the sentence above the block already cites, so the label and
the caption agree. Do not invent one: a block showing an example that exists
nowhere, or a sequence of commands a reader is meant to run, gets no filename.

`file="..."` and `filename="..."` are accepted spellings of the same thing, and
a bare path as the whole info string works when the block has no language
(```` ```Makefile.local ````). Prefer `title=`.

## House style

- Write for a smart 16 year old whose first language is not English. Short
  sentences, one idea each. Common words. Define a technical term in plain
  words the first time, then use it normally. If a paragraph reads clever,
  rewrite it until it reads plain. (Owner's standing decision, 2026-08-25,
  after the core developer's review.)
- The start pages are for people who love retro games and follow the scene, but
  may have barely used a command line. Invite them toward the technical side;
  do not assume they arrived as programmers.
- Do not repeat the label "You provide this" as a stock callout. If a page needs
  to say the user supplies their own game file, say it in the page's own words.
  Keep the legal and provenance details on the dedicated game-file page unless
  the current page truly needs them.
- Plain language, concrete, short sentences. No hype, no marketing voice. Not
  defensive: state a fact once and move on.
- **No em dashes or en dashes anywhere.** Commas, colons, periods.
- The recompiler reads a game's binary, its compiled machine code, and writes
  code in an ordinary programming language. The projects here emit C, but do
  not define the technique as producing C, and never say it produces "text".
- Call interpretation what it is: emulation. The runtime is not an emulator,
  it is an ordinary library standing in for the console, the way any program
  uses the system it runs on. The word emulator belongs only to the fallback
  interpreter: a safety net that catches what the translation has not reached
  yet, so a missed instruction becomes a slow moment instead of a crash. The
  fallback is temporary by design: as coverage fills in it goes inert, and a
  completed project does not have, or will not use, a fallback interpreter.
  It has 100% static coverage. Never claim categorically that no emulation is
  ever involved along the way. The game is the program, never "inside" the
  program.
- The months live in building each console's framework and in making one game
  feel finished; as an ecosystem matures, the time from a disc to a running
  build keeps shrinking. Do not write "months of work per game", and do not
  assert the five-minute figure as a general claim: it belongs only on the
  Street Fighter Alpha 3 pages, attributed to the team that cites it.
- **Native and static are different claims, and a page keeps them apart.**
  Native says the game's own logic runs as compiled code on the player's
  processor. Static says all the translating happened before the game ran. A
  game that pulls code in while it plays can still be native: that code is
  translated at run time and kept, which is not interpretation either. The aim
  is static, or as near it as a game allows (core developer, 2026-08-28).
- The "re" in recompilation is loose, and a page may say so once where it
  helps. A game written by hand in assembly was never compiled in the first
  place, so NES and SNES titles are being compiled once here rather
  than re-compiled. The pipeline is the same either way, so one word covers
  both.
- Being strict, the part that turns a binary back into code is a decoder.
  Recompiler is the name for the whole tool: the decoder, the compiler that
  builds its output, and the runtime that output links against.
- A heading that is a question carries a question mark. A noun phrase does
  not.
- The start section speaks for the ecosystem generally. Name a specific
  project there only when the page is about it or a kept quote requires
  attribution; deeper sections cite freely.
- Do not fold several ecosystems into one catch-all claim. Where projects
  differ, quote each project in the page that owns that detail, or point to
  the page that does. A warning that is true of one toolchain belongs with
  that toolchain, not on a general page.
- State the current rule and stop. Do not narrate the history of the
  repositories' own documentation, how this wiki arrived at a wording, or
  which older document disagrees with a newer one: that is an internal
  monologue and it does not belong on a page (core developer, 2026-08-27).
  A practical warning that names the file to trust is still fine.
- vbrecomp does not carry a page's argument: no featured examples, no quoted
  authorities, no sections built on it (owner and core developer,
  2026-08-27). vbrecomp is early and runs exactly one game.
- Co-simulation's reference is a known good emulator of the console, modified
  so its registers and memory can be read out and compared while it runs,
  over the same interfaces the recompiled side exposes. A project comparing
  against its own interpreter is a self-check, not the definition; never
  define co-simulation by self-comparison.
- "core project" or "core team", never "first-party". Never "real code".
- "Pokémon" keeps its accent.
- Do not invent facts about a project. If a claim cannot be sourced, leave it
  out and link the source instead.
- Never mention these non-public projects: Mario Kart DS, Pokémon Black,
  Legend of Legaia. Exception: an owner article that names one itself is
  ported as written.

## Before you call it done

```sh
npm run build
```

The build fails on a referenced asset that does not exist, which is the mistake
worth catching before anyone sees the page. `npm run typecheck` and `npm run
test` cover the rest.

## Community-submitted games

Pages created by `/api/submissions` carry `submissionId` and publish immediately
with `status: "confirmed"` in `data/submissions.json`. Preserve `submissionId`
when editing. Setting a record's status to `"removed"` (or deleting the page)
prevents repeat submissions of that repository URL. The public form cannot
replace an existing page or resubmit a removed repo.

Any game page may name its maker with `creator: { github: "login", discord: "name" }`
(`gitlab` instead of `github` for GitLab projects). The page shows "Made by"
with the login linked to its profile and the Discord name beside it. A page
without `creator` but with `authors` shows the first author's GitHub and Discord
handles from `data/team.json` the same way. Submission pages get `creator`
from the repository owner and, for Discord submissions, the submitter's
username; the form also takes an optional Discord username.

A community game page without `creator` or `authors` is credited to the owner
of its `repo`. `/creators` lists every creator and their pages; the "Made by"
line links there. A game page shows a Download button when it has
`download: "https://…"`, which the bot sets to the latest release when the
repository publishes one.

Game pages take `updates`, a list of dated notes newest first, rendered as
"What's new" above the links:

```yaml
updates:
  - date: "2026-09-16"
    text: "Saves now work."
```

The editor's "What's new" field adds and removes them; the bot's `update`
command and the shared `scripts/page-updates.mjs` write the same block. A new
note is announced in the website channel.

The owner of a repository named on any game page, or of a submitted repository, can sign in to `/admin` with that GitHub
account and edit those pages, including their covers, and nothing else. The
grant comes from `data/submissions.json` and each game page's `repo`.

## Community docs editing

Documentation is shared: a signed-in Discord member may edit other contributors'
pages and create pages inside existing sections. Sign in with Discord or GitHub at `/admin`;
Contributions contains account linking and admin moderation. All verified
Discord server members receive shared docs access automatically once
identified by Discord sign-in or account linking. New pages publish immediately.

Use a short edit summary. Docs saves maintain `updated` automatically. The
History control shows revisions and comparisons; org admins can restore an older
page and its local media as a new revision. Protected pages require an org admin.
See [wiki operations](CMS-WIKI.md) for the Discord contribution commands.
