---
title: "Sonic CD"
kicker: "Sega CD"
tags: ["Adaptive widescreen", "Mods"]
featured: false
desc: "The original Sega CD Sonic CD as a native app on segacdrecomp, booting through the real BIOS, with adaptive widescreen and faster loading."
year: "2026"
status: "Playable alpha"
availability: "Public build"
provenance: "core"
platform: "sega-cd"
repo: "https://github.com/mstan/SonicCDRecomp"
group: "Sega CD"
links:
  - { label: "Project on GitHub", href: "https://github.com/mstan/SonicCDRecomp" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
cover: "./cover.webp"
verified: "2026-12-12"
updated: "2026-12-12"
added: "2026-12-12"
release: "v0.0.9"
download: "https://github.com/mstan/SonicCDRecomp/releases/tag/v0.0.9"
oses: ["windows"]
---

Sonic CD is the first game on the [Sega CD recompiler](/hardware/sega-cd). It is an early release.

## Can I play it?

Yes. Download the [Windows ZIP](https://github.com/mstan/SonicCDRecomp/releases/latest), extract it into a writable folder and run `SonicCD.exe`. No compiler or Python install is needed.

Select your own Sonic CD US disc image and Sega CD BIOS, then press **Play**. The launcher accepts the original CUE/BIN set; keep the tracks beside their CUE. Neither file is included.

## What does it add?

- Adaptive widescreen in normal stages, showing real stage scenery that follows the window's shape. Original aspect, 16:9, 21:9 and 32:9 are also available.
- Faster file loading.
- Window, filtering and volume settings in an in-game menu, on **F1** or **Esc**.
- Persistent Sega CD backup RAM saves.

The original stages, time travel, bosses, special stages, ending and credits are all there. Special stages and cinematic scenes keep their original framing.

![A special stage, with its original projection and HUD](./special-stage.webp)

## Where do I report bugs?

Open an issue on [SonicCDRecomp](https://github.com/mstan/SonicCDRecomp/issues) with the release, the stage and the steps to reproduce. Never upload game or BIOS files.
