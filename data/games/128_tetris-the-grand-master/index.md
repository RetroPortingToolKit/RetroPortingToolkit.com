---
title: "Tetris The Grand Master"
kicker: "Sony ZN-2 arcade"
tags: ["Arcade", "Proof of concept"]
featured: false
desc: "The arcade Tetris The Grand Master as a basic native PC stand-up, the first game on ZN2LLR."
year: "2026"
status: "Tech demo"
availability: "Public build"
provenance: "core"
platform: "sony-zn-2"
repo: "https://github.com/mstan/TGMRecomp"
group: "Sony ZN-2"
links:
  - { label: "Project on GitHub", href: "https://github.com/mstan/TGMRecomp" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
cover: "./cover.webp"
verified: "2026-12-12"
updated: "2026-12-12"
added: "2026-12-12"
release: "v0.1.1-alpha.1"
download: "https://github.com/mstan/TGMRecomp/releases/tag/v0.1.1-alpha.1"
oses: ["windows"]
---

Tetris The Grand Master is the first game on [ZN2LLR](/hardware/sony-zn-2), the Sony ZN-2 arcade recompiler.

It is an early proof of concept with limited compatibility and polish.

## Can I play it?

As a proof of concept, yes. Download the Windows player ZIP from [Releases](https://github.com/mstan/TGMRecomp/releases), extract it and run `TGMRecomp.exe`.

In the launcher, select your original `tgmj.zip` game archive, the `coh3002c.zip` board BIOS archive and the `dl-1425.bin` QSound firmware, or a ZIP containing it. Then press **Play**. None of these files are included.

![Tetris The Grand Master running natively](./tgm-gameplay.webp)

## Where do I report bugs?

Open an issue on [TGMRecomp](https://github.com/mstan/TGMRecomp/issues) with the release and the steps to reproduce. Never upload game, BIOS or firmware files.
