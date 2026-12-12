---
title: "Wii"
kicker: "PowerPC"
tags: ["Adaptive widescreen", "Host-native HLE", "System menu", "Mods"]
featured: false
desc: "WiiLLR runs Mega Man 9 and the original Wii Menu as native apps, with an adaptive channel grid and a much bigger channel library."
year: "2026"
status: "Experimental"
maturity: "Experimental"
availability: "Public build"
provenance: "core"
arch: "IBM Broadway (PowerPC) + ATI Hollywood"
repo: "https://github.com/mstan/wiillr"
group: "Early platform work"
links:
  - { label: "wiillr on GitHub", href: "https://github.com/mstan/wiillr" }
  - { label: "Wii Menu Recomp", href: "https://github.com/mstan/wii-menu-recomp" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./cover.webp"
---

WiiLLR, the Wii Low Level Recompiler, is the shared Wii engine: a runtime, host-native console services and static recompilation tools.

It runs one game and the Wii Menu. It does not run arbitrary Wii games.

You provide your own files. Mega Man 9 needs your original game WAD and your Wii common key. The Wii Menu needs your own Wii Menu 4.3U NAND backup or extracted system folder. No firmware, keys, NAND, game content or saves are included.

## What runs today

- [Mega Man 9](/games/mega-man-9). A pre-release with its own launcher, optional DLC import and adaptive Fit to screen.
- [The Wii Menu](https://github.com/mstan/wii-menu-recomp), as its own native desktop app.

![The stock Wii Menu channel grid, running natively](./wii-menu.webp)

## How it is built

The game's PowerPC code is compiled ahead of time. If the game reaches code the build did not cover, a linked interpreter runs it, counts it and keeps going.

Console services such as IOS, the audio DSP and graphics are host-native implementations. The CPU code still follows the original instructions exactly. The [platform page](/docs/platforms/wii) explains how the pieces fit, and [What are HLE and LLE?](/docs/concepts/hle-and-lle) explains why.

## What Wii ports can add

- Adaptive Fit to screen, plus original 4:3, 16:9 and 21:9.
- A resizable Wii Menu channel grid: the original three rows, with two columns in portrait and up to six in a wide window.
- An expanded channel library, from 2x up to 128x the stock 48 channels.
- Game-specific mods, such as switching between Mega Man and Proto Man in Mega Man 9.
