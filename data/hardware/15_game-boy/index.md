---
title: "Game Boy and Game Boy Color"
kicker: "SM83"
tags: ["Adaptive widescreen", "DX color", "Mods", "Rewind"]
featured: false
desc: "GBCLLR, one shared engine for Game Boy and Game Boy Color ports. Pokémon Red, Blue and Yellow, Tetris and Super Mario Land 2 run on it today."
year: "2026"
status: "Alpha"
maturity: "Alpha"
availability: "Public build"
provenance: "core"
arch: "Sharp SM83 (LR35902)"
repo: "https://github.com/mstan/gbcllr"
group: "Early platform work"
links:
  - { label: "gbcllr on GitHub", href: "https://github.com/mstan/gbcllr" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./cover.webp"
---

GBCLLR is the shared engine for Game Boy and Game Boy Color ports.

Each game repository pins one exact engine revision and keeps only its own identity, hooks, art and mods. The engine owns the launcher, settings, input, saves, rewind, mods, builds and packaging, so every Game Boy title behaves the same way.

The Game Boy titles first ran on a fork of [gb-recompiled](https://github.com/arcanite24/gb-recompiled), which got them playable early. GBCLLR was built from the ground up so Game Boy matches the rest of the ecosystem. That was a choice about consistency, not a problem with gb-recompiled.

You provide your own cartridge dumps. No ROMs, boot ROMs or saves are included.

## What runs today

- [Pokémon Red and Blue](/games/pokemonredandbluerecomp-f21ce565). Both versions from one repository.
- [Pokémon Yellow](/games/pokemonyellowrecomp-77d3c638).
- [Tetris](/games/tetrisgbrecomp-e10e1ad7).
- [Super Mario Land 2: 6 Golden Coins](/games/supermarioland2recomp-57709e65), with an optional DX color body built from the same cartridge in memory.

Each game's own page and repository carry its exact state.

## How it is built

GBCLLR translates each cartridge's code ahead of time into native, specialized code for every known instruction site. If the game reaches code the build did not cover, a linked interpreter runs it, counts it and keeps going. Every exit reports how much ran natively.

The same engine runs original Game Boy and Game Boy Color cartridges. The game's manifest says which model each cartridge uses. The [platform page](/docs/platforms/game-boy) explains more.

## What Game Boy ports can add

- Palettes, Sharp, Smooth and LCD screen effects, optional frame borders and an FPS counter.
- Adaptive widescreen and DX color, where a game supports it.
- Native saves, save states and rewind.
- Link cable sessions between two players on a local network.
