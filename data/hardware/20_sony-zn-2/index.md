---
title: "Sony ZN-2"
kicker: "MIPS"
tags: ["Arcade", "Built on PlayStation", "Proof of concept"]
featured: false
desc: "ZN2LLR is a proof of concept for Sony's ZN-2 arcade board, built on top of psxrecomp. Tetris The Grand Master is its first game."
year: "2026"
status: "Tech demo"
maturity: "Tech demo"
availability: "Public build"
provenance: "core"
arch: "MIPS R3000A (PlayStation-derived) + Z80 + QSound"
repo: "https://github.com/mstan/zn2llr"
group: "Early platform work"
links:
  - { label: "zn2llr on GitHub", href: "https://github.com/mstan/zn2llr" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./cover.webp"
---

ZN2LLR is an early recompilation framework for Sony's ZN-2 arcade board.

The ZN-2 is close to a PlayStation inside, with more memory and some arcade hardware added. So ZN2LLR is built on top of the [PlayStation recompiler](/hardware/playstation). The CPU translation and shared runtime come from psxrecomp. ZN2LLR adds only what the board adds.

It is a proof of concept with one game. Its maturity depends on psxrecomp and on how complete the board support becomes.

You provide your own game archive, board BIOS archive and QSound firmware. None of them are included.

## What runs today

- [Tetris The Grand Master](/games/tetris-the-grand-master). An early proof-of-concept player with limited compatibility and polish.

## How it is built

The board layer adds the CAT702 security chip, the board's serial controller, ROM banking, EEPROM saves and wiring for a memory map with 4 MiB of RAM and 2 MiB of video memory. On Capcom's version of the board, the original Z80 and QSound sound firmware runs in the integrated sound devices.

The board's controller chip has never been dumped. Its behavior is a predictable model of its serial protocol that follows a pinned MAME reference. It does not run original controller code. The [platform page](/docs/platforms/sony-zn-2) explains more.

## What ZN-2 ports can add

- Native arcade games on a desktop, through the shared launcher.
- EEPROM settings and scores saved between sessions.
- Save states, deterministic single-player replay and local rewind. These work in builds today but are still early.
