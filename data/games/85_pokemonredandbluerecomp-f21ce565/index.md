---
title: "Pokémon Red and Blue"
desc: "Pokémon Red and Blue on the shared GBCLLR Game Boy engine, with adaptive Fit to screen in the overworld."
kicker: "Game Boy"
tags: ["Adaptive widescreen", "Mods"]
provenance: "core"
platform: "game-boy"
repo: "https://github.com/mstan/PokemonRedAndBlueRecomp"
status: "Tech demo"
links: [{"label":"Project on GitHub","href":"https://github.com/mstan/PokemonRedAndBlueRecomp"}]
added: "2026-09-28"
updated: "2026-12-12"
submissionId: "f21ce565d82554d4"
draft: false
creator: {"github":"mstan"}
release: "v0.2.0"
download: "https://github.com/mstan/PokemonRedAndBlueRecomp/releases/tag/v0.2.0"
group: "Game Boy"
---

Pokémon Red and Blue run on [GBCLLR](/hardware/game-boy), the shared Game Boy and Game Boy Color engine. Both versions come from one repository.

## Project

The game first ran on a fork of gb-recompiled, with releases up to v0.1.1. It now builds against the pinned GBCLLR engine.

- Adaptive Fit to screen in the overworld, on by default for a fresh profile. Battles and menus keep their original presentation.
- A cover-art launcher, input and audio settings, and in-game Mods on `Esc`.
- Enhancements use native hooks and never modify your cartridge dump.
- On first Play, the app looks for a save from the earlier release so you can keep your progress.

The current source has been built and checked on Windows. Full game content, connected play and long-session performance are still being checked.
