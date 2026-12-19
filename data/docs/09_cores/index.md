---
title: "Shared cores"
summary: "The sixteen shared cores every recompiler builds on: what each one does, why it is shared instead of copied, and which consoles use it."
sectionTitle: "Shared cores"
pageType: "concept"
tags: ["Shared cores", "Architecture", "RetroPortingToolKit"]
order: 2.5
updated: "2026-12-18"
---

A shared core is one job, done once, that many recompilers use. Instead of each console's recompiler carrying its own copy of save files, controller handling or a 68000 decoder, they all pull in the same repository as a git submodule. A fix lands in one place, and every console that uses that core gets it.

Every core lives in the [RetroPortingToolKit organization](https://github.com/RetroPortingToolKit) on GitHub, next to the other shared pieces: [recomp-ui](https://github.com/RetroPortingToolKit/recomp-ui), [recomp-net](https://github.com/RetroPortingToolKit/recomp-net), [rbengine](https://github.com/RetroPortingToolKit/rbengine) and [recomp-qa-panel](https://github.com/RetroPortingToolKit/recomp-qa-panel).

## Why share instead of copy?

A new console's recompiler used to start as a copy of an older one. That was fast on day one and expensive after. A controller bug found in one game was usually in every recompiler that copied the same code, and it stayed there until someone happened to hit it on that console. Each copy also drifted, so the same feature behaved a little differently from one console to the next.

Shared cores fix that in three ways:

- **Fix once.** A bug fixed in a core is fixed for every recompiler that pins the new version.
- **Same behavior everywhere.** Saves, controls, mods and the rest work the same way on every console that uses them, and they are tested in one place.
- **Faster new consoles.** A new recompiler starts with saves, controls, sound output and diagnostics already working. Its time goes into the parts that are actually new for that machine.

Players should not notice any change. A core does not change how a game plays. It changes how fast fixes and features reach every game.

## What a core is, and what it is not

A core does one job behind a small interface. The recompiler for a console decides which cores it needs and supplies the parts that are specific to that machine. A Game Boy Advance recompiler has no use for a disc reader. A Saturn recompiler needs two different processor cores.

A core is not a recompiler on its own, and it does not hold any game. Game files, firmware and generated code never go into a core's repository.

Shared cores stay public and in one place. A project that needs a change sends it to the shared core instead of keeping a private copy.

## The cores

They fall into two groups. Feature cores do work every console needs. Processor and chip cores translate or model hardware that several consoles share.

### Feature cores

| Core | What it does |
|---|---|
| [Mods: recomp-mod-core](/docs/cores/recomp-mod-core) | Loads mods, checks they are meant for your game, and rolls them back cleanly if something fails. Translations and widescreen are built on it. |
| [Discs: recomp-image-core](/docs/cores/recomp-image-core) | Reads disc games from the files you already have: ISO, BIN/CUE or CHD. |
| [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core) | Writes save files, save states and rewind data so a crash cannot corrupt them. |
| [Sound output: recomp-audio-core](/docs/cores/recomp-audio-core) | Gets the game's audio to your speakers without crackling or drifting out of sync. |
| [Controls: recomp-input-core](/docs/cores/recomp-input-core) | Picks your controller, remaps buttons and remembers your settings. |
| [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core) | Lets a developer inspect a running game and replay exactly what was pressed, so a bug can be reproduced instead of guessed at. |
| [Picture: recomp-presentation-core](/docs/cores/recomp-presentation-core) | Puts each frame on your screen at the right size and the right speed. |

### Processor and chip cores

| Core | Consoles |
|---|---|
| [68000: m68k-recomp-core](/docs/cores/m68k-recomp-core) | Genesis, Sega CD, Saturn, CD-i and 32X |
| [Z80: z80-recomp-core](/docs/cores/z80-recomp-core) | Master System, Game Gear, Genesis, Sega CD and 32X |
| [Sega sound chip: sega-psg-core](/docs/cores/sega-psg-core) | Master System, Game Gear, Genesis, Sega CD and 32X |
| [MIPS: mips-recomp-core](/docs/cores/mips-recomp-core) | PlayStation, PSP and Sony ZN-2 |
| [ARM: arm-recomp-core](/docs/cores/arm-recomp-core) | Game Boy Advance, Nintendo DS, Wii, 3DS and 3DO |
| [SH-2: sh2-recomp-core](/docs/cores/sh2-recomp-core) | Saturn and 32X |
| [PowerPC: powerpc-recomp-core](/docs/cores/powerpc-recomp-core) | GameCube, Wii and Wii U |
| [GameCube/Wii hardware: gc-wii-core](/docs/cores/gc-wii-core) | GameCube and Wii |
| [GameCube/Wii audio chip: gc-dsp-core](/docs/cores/gc-dsp-core) | GameCube and Wii |

Wii U, 3DS, 3DO and 32X recompilers are in development and have no public release yet.

## Which console uses which core?

**Last updated: 2026-12-18.** GameCube checked December 18. Other systems checked December 11.

Each public recompiler pins the cores below as submodules. A recompiler built on another one, such as the Sega CD on the Genesis or the Sony ZN-2 on PlayStation, also gets everything its base pulls in.

| Recompiler | Console | Cores |
|---|---|---|
| [nesrecomp](https://github.com/mstan/nesrecomp) | NES | Mods, Saves, Sound output, Controls, Diagnostics, Picture |
| [snesrecomp](https://github.com/RetroPortingToolKit/snesrecomp) | SNES | Mods, Saves, Controls, Diagnostics |
| [vbrecomp](https://github.com/mstan/vbrecomp) | Virtual Boy | Mods, Saves, Controls, Diagnostics |
| [gbcllr](https://github.com/mstan/gbcllr) | Game Boy, Game Boy Color | Mods, Saves, Diagnostics |
| [gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance | ARM, Mods, Saves, Sound output, Controls, Diagnostics, Picture |
| [ndsrecomp](https://github.com/RetroPortingToolKit/ndsrecomp) | Nintendo DS | ARM, Mods, Saves, Sound output, Controls, Diagnostics |
| [gcnllr](https://github.com/mstan/gcnllr) | Nintendo GameCube | PowerPC, GameCube/Wii hardware, GameCube/Wii audio chip, Discs, Mods, Saves, Sound output, Controls, Diagnostics, Picture |
| [wiillr](https://github.com/mstan/wiillr) | Wii | PowerPC, GameCube/Wii hardware, GameCube/Wii audio chip, ARM, Saves, Controls, Diagnostics |
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | Master System, Game Gear | Z80, Sega sound chip, Mods, Saves, Sound output, Controls, Diagnostics, Picture |
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Genesis | 68000, Z80, Sega sound chip, Mods, Saves, Sound output, Controls, Diagnostics, Picture |
| [segacdrecomp](https://github.com/mstan/segacdrecomp) | Sega CD | Discs, plus everything from segagenesisrecomp |
| [saturnllr](https://github.com/mstan/saturnllr) | Saturn | SH-2, 68000, Discs, Mods, Saves, Controls, Diagnostics |
| [cdirecomp](https://github.com/mstan/cdirecomp) | CD-i | 68000, Mods, Saves, Controls, Diagnostics |
| [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) | PlayStation | MIPS, Discs, Mods, Saves, Sound output, Controls, Diagnostics, Picture |
| [zn2llr](https://github.com/mstan/zn2llr) | Sony ZN-2 | Everything from psxrecomp |
| [pspllr](https://github.com/mstan/pspllr) | PSP | MIPS, Mods, Saves, Diagnostics |
| [xboxllr](https://github.com/mstan/xboxllr) | Xbox | Discs, Mods, Saves, Diagnostics |

The [GameCube/Wii hardware core](/docs/cores/gc-wii-core) pulls in the [audio chip core](/docs/cores/gc-dsp-core) itself.

## Using a core in your own recompiler

Add the core as a git submodule, pin a commit, and link it through CMake. Each core's page links its README, which names its CMake targets and the interface it expects from your recompiler. When you need something a core does not do yet, change the core and send a pull request, so every other console can use it too.

The story of why the cores were split out is in [A new layer of abstraction: keeping code DRY](/blog/recompiler-shared-cores).
