---
title: "Game Boy and Game Boy Color"
summary: "gbcllr is one shared engine for Game Boy and Game Boy Color ports. Four public ports use it today, and its builds are still being qualified."
pageType: "project"
tags: ["Game Boy", "Game Boy Color", "Engine", "Early"]
repos:
  - "https://github.com/mstan/gbcllr"
  - "https://github.com/mstan/PokemonRedAndBlueRecomp"
  - "https://github.com/mstan/PokemonYellowRecomp"
  - "https://github.com/mstan/TetrisGBRecomp"
  - "https://github.com/mstan/SuperMarioLand2Recomp"
updated: "2026-12-12"
---

Game Boy and Game Boy Color work is early, and it runs on one shared engine.

[gbcllr](https://github.com/mstan/gbcllr) is that engine. Its README describes it as a "shared Game Boy and Game Boy Color recompilation engine". A game repository pins an exact engine revision and keeps only its own identity, hooks, art and mods.

The engine README says: "Coverage depends on the selected cartridge and qualified system profile." The Pokémon Red and Blue README says the current source has been built and checked on Windows only. It also says full game-content, connected-play and sustained performance qualification are still ongoing.

## What came before gbcllr?

The Game Boy ports first used a fork of [gb-recompiled](https://github.com/arcanite24/gb-recompiled) by arcanite24. That project is a static recompiler for Game Boy and Game Boy Color ROMs. It emits portable C projects with an SDL2 runtime, and the first Game Boy ports used it.

The ports then moved to gbcllr. Nothing was wrong with gb-recompiled. The move was for consistency with the rest of the ecosystem. The Game Boy ports now share the same launcher, settings, saves, rewind and mods as the other consoles.

Pokémon Red and Blue kept its repository and history. Its README says releases up to v0.1.1 are the earlier gb-recompiled builds, and that no gbcllr release has been published yet. gbcllr can import the old save, and some of the old controls and settings, so players keep their progress.

## What does it translate?

gbcllr translates Game Boy CPU code from the cartridge. It handles both the original Game Boy (DMG) and the Game Boy Color (CGB).

The engine generates specialized native code for each instruction it knows about. This is instruction specialization. It is not high-level game logic.

If an entry is missing or has changed, the engine runs a linked interpreter, counts it and reports it, and the game continues. On exit, the app reports how many guest instructions ran natively and how many were interpreted.

The default build is called HLE. It uses native services provided by the host, and needs no boot ROM. A separate LLE build is a deliberate reference build, and it keeps the verified boot ROM path.

## What does the runtime handle?

The engine provides:

- DMG and CGB machines.
- Native saves, plus current-build checkpoints and rewind.
- Controller bindings. Holding Tab gives a fixed 2x turbo while you play locally.
- The shared recomp-ui launcher.
- A Presentation mod with palettes, Sharp, Smooth and LCD screen effects, optional plain frame borders and a local FPS counter.
- Native enhancement packages.

Mods can write guest RAM and the loaded cartridge image. The original cartridge file stays read-only.

## What files does it need?

You supply the original cartridge. Each title lists the cartridges it supports by checksum. You pick the file in the launcher, and the launcher remembers it. Neither the cartridge nor its path goes into the player package.

No boot ROM is needed for the default HLE build.

Some ports take an optional second cartridge. The Pokémon Yellow Gen 2 mod reads an original English Pokémon Crystal cartridge to get its data. Super Mario Land 2 prepares its DX artwork and colour data from your original English V1.0 cartridge.

## What makes it hard?

Some games copy routines from ROM into RAM and run them there. The engine lets a title declare those ranges, and it guards the copied code with opcode checks.

Two Game Boys can also be linked by cable. The engine README describes how connected play shares one timeline between two consoles, and says general connected-play qualification is a separate step.

Each game also needs its own work. A title adds its hooks, artwork and mods on top of the engine.

## What is proven today?

Four public ports use the engine:

| Port | What its README says |
|---|---|
| [Pokémon Red and Blue](https://github.com/mstan/PokemonRedAndBlueRecomp) | One app for both cartridges, with adaptive widescreen and native hooks. Optional Extended content is not in player builds yet |
| [Pokémon Yellow](https://github.com/mstan/PokemonYellowRecomp) | An optional Gen 2 Pokémon mod adds the 100 Johto species with native data hooks |
| [Tetris](https://github.com/mstan/TetrisGBRecomp) | Palette, screen effect, frame border and FPS counter under Mods. The game has a fixed 160 by 144 playfield, so there is no widescreen control |
| [Super Mario Land 2: 6 Golden Coins](https://github.com/mstan/SuperMarioLand2Recomp) | Widescreen and DX colour in Mods. DX artwork and presentation are by toruzz |

The engine README also names a Pokémon Crystal port as a consumer. That repository is not public.

## What are the main limits?

- The engine is early, and each cartridge has to be qualified on its own.
- The current source has been checked on Windows only. The Yellow and Super Mario Land 2 READMEs say Linux packaging has not been newly qualified.
- Connected play and sustained performance qualification are still ongoing for Pokémon Red and Blue.
- Save states belong to one build.

## Which shared cores does it use?

**Last updated: 2026-12-12.** Read from the recompiler's `.gitmodules` on that date.

gbcllr pins these [shared cores](/docs/cores) as submodules, so a fix in any of them reaches this console too:

- [Mods: recomp-mod-core](/docs/cores/recomp-mod-core)
- [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core)
- [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core)

It also pins recomp-ui, the shared launcher, and recomp-net, the shared netcode library.
