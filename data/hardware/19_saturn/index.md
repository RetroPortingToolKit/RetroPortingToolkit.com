---
title: "Saturn"
kicker: "SH-2"
tags: ["Adaptive widescreen", "Supersampling", "BIOS"]
featured: false
desc: "SaturnLLR runs Sonic R and the Saturn's own system menu as native apps, with Fit to screen widescreen up to 32:9."
year: "2026"
status: "Experimental"
maturity: "Experimental"
availability: "Public build"
provenance: "core"
arch: "Two Hitachi SH-2s + Motorola 68000"
repo: "https://github.com/mstan/saturnllr"
group: "Early platform work"
links:
  - { label: "saturnllr on GitHub", href: "https://github.com/mstan/saturnllr" }
  - { label: "Saturn BIOS Recomp", href: "https://github.com/mstan/SaturnBIOSRecomp" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./cover.webp"
---

SaturnLLR is the shared Sega Saturn engine.

A game repository owns its identity, artwork and hooks. The engine owns the machine, the launcher, settings, controllers, mods, input preparation, builds and release packaging.

You provide your own disc image and a supported North American Saturn BIOS. Neither is included.

## What runs today

- [Sonic R](/games/sonic-r). The first game, with Fit to screen widescreen and supersampling.
- [The Saturn BIOS](https://github.com/mstan/SaturnBIOSRecomp). The original boot screen and system menu, with no disc needed.

## How it is built

The Saturn has two SH-2 CPUs for the game and a 68000 for sound. The SH-2 code is translated by the shared [SH-2 core](/docs/cores/sh2-recomp-core). The 68000 is the same [68000 core](/docs/cores/m68k-recomp-core) the Genesis uses as its main CPU.

Player builds always include counted fallbacks. If the game reaches code the build did not cover, it runs and keeps going, and the exit report shows how much ran natively. The graphics and sound chips are still modeled closely. The [platform page](/docs/platforms/saturn) explains more.

## What Saturn ports can add

- Fit to screen widescreen by default, plus 16:9, 21:9, 32:9 and the original 4:3.
- Supersampling to smooth edges.
- Optional frame interpolation for smoother motion.
- Controller assignment and remapping, remembered between sessions.
