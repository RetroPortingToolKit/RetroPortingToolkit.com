---
title: "GameCube"
summary: "How gcnllr builds native GameCube games and connects them to Game Boy Advance programs built with gbarecomp."
pageType: "project"
tags: ["GameCube", "GCN", "PowerPC", "GBA link"]
repos: ["https://github.com/mstan/gcnllr", "https://github.com/mstan/gamecube-menu-recomp", "https://github.com/mstan/FourSwordsAdventuresRecomp", "https://github.com/mstan/gbarecomp"]
updated: "2026-12-18"
---

The [GameCube catalog](/hardware/gamecube) has twelve early game projects and the standalone Menu. Each game has its own build. Start with its repository to find the supported disc revision and any firmware it needs.

## From disc to native code

The [gcnllr compiler](https://github.com/mstan/gcnllr/releases/tag/v0.1.0-preview.1) reads a DOL, the executable format used by GameCube games, and generates C from its PowerPC instructions. On Windows, run **dolrecomp.exe --help** to see the options.

A title project identifies the disc, describes the game and supplies game-specific hooks. The [shared engine](https://github.com/mstan/gcnllr) builds the native app and provides its launcher. The player selects the original disc image so the game can read its data. The standalone [GameCube Menu](https://github.com/mstan/gamecube-menu-recomp) takes the console’s startup firmware instead.

The [PowerPC core](/docs/cores/powerpc-recomp-core) handles CPU code. When execution reaches code the build missed, a fallback interpreter runs it and records the gap. The [GameCube and Wii core](/docs/cores/gc-wii-core) provides the machine and its devices, including the [audio processor](/docs/cores/gc-dsp-core).

## Linking a handheld

[Four Swords Adventures](https://github.com/mstan/FourSwordsAdventuresRecomp) carries its handheld program on the GameCube disc. The build uses [gbarecomp](https://github.com/mstan/gbarecomp) to translate that ARM program ahead of time. The link adapter connects up to four copies to the GameCube game. Each has its own input and display.

[Pokémon Colosseum](/games/pokemon-colosseum) works differently. Each linked player supplies a supported Game Boy Advance game and a save with their party. Story Mode works without a handheld.

The [announcement](/blog/announcing-gcnllr) includes an interactive map of the cores shared by the two systems.
