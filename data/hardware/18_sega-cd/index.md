---
title: "Sega CD"
kicker: "68000"
tags: ["Adaptive widescreen", "Built on Genesis", "BIOS"]
featured: false
desc: "segacdrecomp builds on the Genesis recompiler the way the Sega CD sits on a Genesis. Sonic CD is the first game, with adaptive widescreen."
year: "2026"
status: "Experimental"
maturity: "Experimental"
availability: "Public build"
provenance: "core"
arch: "Two Motorola 68000s + Z80 (Genesis base)"
repo: "https://github.com/mstan/segacdrecomp"
group: "Early platform work"
links:
  - { label: "segacdrecomp on GitHub", href: "https://github.com/mstan/segacdrecomp" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./cover.webp"
---

segacdrecomp is the shared engine for native Sega CD ports.

The Sega CD was an add-on that plugged into a Genesis. The recompiler works the same way: it is built on top of the [Genesis recompiler](/hardware/sega-genesis), which supplies the Genesis bus, graphics, audio and the 68000 and Z80 cores. segacdrecomp adds what the Sega CD adds.

You provide your own Sega CD BIOS and disc image. Neither is included.

## What runs today

- [Sonic CD](/games/sonic-cd). An early release with adaptive widescreen and in-game settings. It boots through the original BIOS.
- The Sega CD BIOS runs on its own too, including its CD player. It has no public release yet.

## How it is built

The engine runs the main and sub 68000 CPUs together and implements the CD drive and controller, CD audio and PCM sound, the stamp graphics used for scaling and rotation, DMA, disc images and backup RAM.

A game repository supplies its input checks, its native recipe and any title-specific hooks. The engine owns the launcher, input preparation, build and packaging. The [platform page](/docs/platforms/sega-cd) explains more.

## What Sega CD ports can add

- Adaptive widescreen that shows real stage scenery in wider windows, plus original aspect, 16:9, 21:9 and 32:9.
- Faster file loading.
- Window, filtering and volume controls in a shared in-game menu.
- Persistent backup RAM saves.
