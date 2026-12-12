---
title: "Um Jammer Lammy"
kicker: "PlayStation"
tags: ["Rhythm Timing Assist", "Adaptive widescreen", "Internal resolution", "Fast loading"]
featured: false
desc: "Um Jammer Lammy for Windows and Linux on PSXRecomp, with adjustable rhythm timing for modern displays, adaptive widescreen and fast loading."
year: "2026"
status: "Playable alpha"
availability: "Public build"
provenance: "core"
platform: "playstation"
repo: "https://github.com/mstan/UmJammerLammyRecomp"
group: "PlayStation"
links:
  - { label: "Project on GitHub", href: "https://github.com/mstan/UmJammerLammyRecomp" }
cover: "./cover.webp"
verified: "2026-12-12"
updated: "2026-12-12"
added: "2026-12-12"
release: "v0.1.2"
download: "https://github.com/mstan/UmJammerLammyRecomp/releases/tag/v0.1.2"
oses: ["windows", "linux"]
---

Um Jammer Lammy runs on [PSXRecomp](/hardware/playstation). It is an initial preview for the US version, SCUS-94448.

## Can I play it?

Yes. Download the Windows ZIP or Linux AppImage from [Releases](https://github.com/mstan/UmJammerLammyRecomp/releases/latest). Select your own US disc image as a `.cue` with its `.bin`. You do not need a retail PlayStation BIOS. The disc is not included.

## What does it add?

- **Rhythm Timing Assist**, the main mod. Make the strict timing more forgiving, early and late separately, and compensate for delay from your display, controller or speakers. The music clock and scoring rules stay the same. It is off by default.
- **Adaptive widescreen**, plus fixed 16:9, 21:9 and the original 4:3. Movies and 2D menus keep their proportions.
- **4x internal resolution** by default.
- **Fast Resource Loading**, on by default. One menu load went from about 4.2 seconds to 0.2 seconds in testing. Music and movies keep their original timing.

![The US title menu](./title-menu.webp)

Full stage clears, duets, PaRappa mode and every widescreen scene have not been checked systematically yet.

## Where do I report bugs?

Open an issue on [UmJammerLammyRecomp](https://github.com/mstan/UmJammerLammyRecomp/issues) with the stage, your controller, your audio output and your three timing settings. Never upload game files.
