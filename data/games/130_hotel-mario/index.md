---
title: "Hotel Mario"
kicker: "Philips CD-i"
tags: ["System ROM recomp", "Research"]
featured: false
desc: "Hotel Mario as a native CD-i app on cdirecomp, booted by the real recompiled CD-RTOS BIOS. A research preview."
year: "2026"
status: "Partial"
availability: "Public build"
provenance: "core"
platform: "cd-i"
repo: "https://github.com/mstan/HotelMarioRecomp"
group: "CD-i"
links:
  - { label: "Project on GitHub", href: "https://github.com/mstan/HotelMarioRecomp" }
cover: "./cover.webp"
verified: "2026-12-12"
updated: "2026-12-12"
added: "2026-12-12"
release: "v0.0.5"
download: "https://github.com/mstan/HotelMarioRecomp/releases/tag/v0.0.5"
oses: ["windows"]
---

Hotel Mario is the first game on [cdirecomp](/hardware/cd-i). The real recompiled CD-RTOS BIOS boots the game, and you enter it from the original player shell.

It is a research preview. Earlier checks cleared Hotel 1, stages 1 to 3. Complete campaigns, every boss and ending, and restoring saved games are not verified yet.

## Can I play it?

As a research preview, yes. Download the [Windows ZIP](https://github.com/mstan/HotelMarioRecomp/releases/latest), extract it and run `HotelMarioRecomp.exe`.

Select your own supported CD-i BIOS and the Hotel Mario (USA) CUE/BIN image in the launcher. Then use the shell's **Play CD-I** control to start the game. No firmware or disc data is included.

## What does it add?

- A CD-i launcher that checks and remembers your BIOS and disc.
- Keyboard, mouse and gamepad input, with bindings.
- Original 4:3 or Fit to screen, fullscreen and filtering. Fit to screen scales the original picture; it does not widen the game world.
- Native NVRAM, kept in your player profile. Keep `player.cfg` and `nvram.bin` when you update.

## Where do I report bugs?

Open an issue on [HotelMarioRecomp](https://github.com/mstan/HotelMarioRecomp/issues) with the release, the hotel and stage, and the steps to reproduce. Never upload BIOS or disc files.
