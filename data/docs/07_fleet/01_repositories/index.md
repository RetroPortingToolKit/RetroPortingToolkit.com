---
title: "Every repository"
summary: "Repositories in the fleet, grouped by role, each linked and each attributed to the toolchain it belongs to, plus the dependency map showing which shared component is used by which project."
pageType: "reference"
tags: ["Fleet", "Repositories", "Index"]
repos:
  - "https://github.com/mstan/psxrecomp"
  - "https://github.com/mstan/nesrecomp"
  - "https://github.com/mstan/snesrecomp"
  - "https://github.com/mstan/gbarecomp"
  - "https://github.com/RetroPortingToolKit/recomp-ui"
  - "https://github.com/RetroPortingToolKit/m68k-recomp-core"
  - "https://github.com/RetroPortingToolKit/z80-recomp-core"
  - "https://github.com/mstan/xboxllr"
  - "https://github.com/mstan/gbcllr"
  - "https://github.com/mstan/wiillr"
  - "https://github.com/mstan/pspllr"
  - "https://github.com/mstan/segacdrecomp"
  - "https://github.com/mstan/saturnllr"
  - "https://github.com/mstan/zn2llr"
updated: "2026-12-12"
---

The fleet includes per-console projects, shared components and game ports. Each one is listed here with its role and the toolchain it belongs to. That attribution is usually the first fact you need, and no single repository states it. For what a console's toolchain does rather than where it lives, read the [platform pages](/docs/platforms).

The shared components, including the sixteen [shared cores](/docs/cores), live in the [RetroPortingToolKit organization](https://github.com/RetroPortingToolKit). Each core has its own page describing what it does and who uses it.

## Per-console projects

Most of these are a recompiler and a runtime for one machine. A game port is a thin repository on top of one of them. Status wording is each project's own, never upgraded.

| Repository | Console | What it is | Status in its own words |
|---|---|---|---|
| [mstan/psxrecomp](https://github.com/mstan/psxrecomp) | PlayStation | MIPS R3000A to C, translating both a BIOS image and the game executable, with disc-streamed overlays captured and compiled at run time | "The breadth-first push is essentially done; work now is depth and optimization." |
| [mstan/nesrecomp](https://github.com/mstan/nesrecomp) | NES | 6502 to C, plus a C runner library that simulates the PPU, APU, mapper and input | "This builds a static library. It does not create a playable game by itself." |
| [mstan/snesrecomp](https://github.com/mstan/snesrecomp) | SNES | 65816 to C against a C model of the rest of the console, with an interpreter kept live underneath as the correctness floor | "SNESRecomp is alpha software." |
| [mstan/gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance | ARM7TDMI, both ARM and Thumb, to sharded C++ against a shared GBA hardware runtime | "These projects are experimental previews and byproducts of developing the framework." |
| [mstan/segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis | 68000 to native C, with the console's second processor, the Z80 sound CPU, handled by the runner | Per-feature table: 68K frontend "Active", sound Z80 static recompilation "Experimental" |
| [mstan/smsggrecomp](https://github.com/mstan/smsggrecomp) | Master System, Game Gear | One Z80 engine for both machines, the Game Gear being a platform flag rather than a fork | "**Status: early (v0.0.2) pre-release, expect bugs.**" |
| [mstan/vbrecomp](https://github.com/mstan/vbrecomp) | Virtual Boy | NEC V810 to C, plus a runtime, a TCP debug server and a Beetle VB oracle harness. No V810 interpreter exists in the project at all | The framework carries no status banner. Its downstream port states "**Status: Playable.**" |
| [mstan/ndsrecomp](https://github.com/mstan/ndsrecomp) | Nintendo DS | Both DS processors lifted to C ahead of time and interleaved on one event scheduler | "Status: very early pre-alpha (v0.0.1)" |
| [mstan/cdirecomp](https://github.com/mstan/cdirecomp) | CD-i | SCC68070 to C, recompiling and running the console's entire CD-RTOS system ROM rather than stubbing it | "This is development software." Hotel Mario is its first standalone game, and complete campaigns are not verified |
| [mstan/xboxllr](https://github.com/mstan/xboxllr) | Original Xbox | x86 to C ahead of time, with no fallback interpreter, plus shared native console services set by low-level reference paths, a native title host and an Xbox-style launcher. Formerly xboxlle | "**XboxLLR is an early beta**" |
| [mstan/gbcllr](https://github.com/mstan/gbcllr) | Game Boy, Game Boy Color | A shared engine with DMG and CGB machines and specialized native code. A linked, counted interpreter runs anything it has not covered. Titles pin an exact engine revision. Replaced an earlier gb-recompiled fork for the ports | "Coverage depends on the selected cartridge and qualified system profile." |
| [mstan/wiillr](https://github.com/mstan/wiillr) | Wii | PowerPC code run as compiled code when its live identity matches, with a linked, counted interpreter for misses. IOS, DSP and graphics are host services | The engine carries no status banner. Its Mega Man 9 consumer says "Build success is separate from gameplay acceptance." |
| [mstan/pspllr](https://github.com/mstan/pspllr) | PSP | Allegrex (MIPS) to C++, with a host runtime adapted from PPSSPP and a built-in interpreter for code not found ahead of time | "**PSPLLR is immature.**" |
| [mstan/segacdrecomp](https://github.com/mstan/segacdrecomp) | Sega CD | A shared engine on top of segagenesisrecomp. Coordinates the main and sub 68000 and the Z80, with the CD drive, PCM, stamp graphics and backup RAM | The engine carries no status banner. Its Sonic CD consumer says "This is an early release." |
| [mstan/saturnllr](https://github.com/mstan/saturnllr) | Saturn | A shared engine with SH-2 and 68000 translation from the shared cores, and counted fallbacks for every CPU | The engine carries no status banner. "Sonic R is the first retail consumer." |
| [mstan/zn2llr](https://github.com/mstan/zn2llr) | Sony ZN-2 | The Sony ZN-2 arcade board on top of psxrecomp, with CAT702 security, a serial MCU model, ROM banking and EEPROM. Formerly sonyzn2 | "An early Sony ZN-2 recompilation framework" and "a **proof of concept**" |

## Shared components

Separately versioned repositories that other projects consume as git submodules. All of them live in the RetroPortingToolKit organization.

### Shared cores

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

The sixteen [shared cores](/docs/cores). The "Consumed by" column lists public recompilers only; a recompiler built on another one, such as segacdrecomp on segagenesisrecomp or zn2llr on psxrecomp, also gets its base's cores.

| Repository | What it is | Consumed by |
|---|---|---|
| [RetroPortingToolKit/recomp-mod-core](https://github.com/RetroPortingToolKit/recomp-mod-core) | Mods. Mod packages, content identity checks and guarded activation with rollback. [Docs](/docs/cores/recomp-mod-core) | nesrecomp, snesrecomp, vbrecomp, gbcllr, gbarecomp, ndsrecomp, segagenesisrecomp, smsggrecomp, cdirecomp, saturnllr, psxrecomp, pspllr, xboxllr |
| [RetroPortingToolKit/recomp-image-core](https://github.com/RetroPortingToolKit/recomp-image-core) | Discs. Read-only disc containers, tracks, sectors and ISO9660. [Docs](/docs/cores/recomp-image-core) | psxrecomp, segacdrecomp, saturnllr, xboxllr |
| [RetroPortingToolKit/recomp-persistence-core](https://github.com/RetroPortingToolKit/recomp-persistence-core) | Saves. Native saves, atomic file writes and snapshot storage for save states and rewind. [Docs](/docs/cores/recomp-persistence-core) | Every public recompiler listed on [Shared cores](/docs/cores) |
| [RetroPortingToolKit/recomp-audio-core](https://github.com/RetroPortingToolKit/recomp-audio-core) | Sound output. Buffering and resampling from the game to the host audio device. [Docs](/docs/cores/recomp-audio-core) | nesrecomp, gbarecomp, ndsrecomp, segagenesisrecomp, smsggrecomp, psxrecomp |
| [RetroPortingToolKit/recomp-input-core](https://github.com/RetroPortingToolKit/recomp-input-core) | Controls. Controller selection, remapping and input settings. [Docs](/docs/cores/recomp-input-core) | nesrecomp, snesrecomp, vbrecomp, gbarecomp, ndsrecomp, wiillr, segagenesisrecomp, smsggrecomp, cdirecomp, saturnllr, psxrecomp |
| [RetroPortingToolKit/recomp-diagnostics-core](https://github.com/RetroPortingToolKit/recomp-diagnostics-core) | Diagnostics. Loopback debug commands and bounded input recording and replay. [Docs](/docs/cores/recomp-diagnostics-core) | Every public recompiler listed on [Shared cores](/docs/cores) |
| [RetroPortingToolKit/recomp-presentation-core](https://github.com/RetroPortingToolKit/recomp-presentation-core) | Picture. Image presentation, capture and frame pacing. [Docs](/docs/cores/recomp-presentation-core) | nesrecomp, gbarecomp, segagenesisrecomp, smsggrecomp, psxrecomp |
| [RetroPortingToolKit/m68k-recomp-core](https://github.com/RetroPortingToolKit/m68k-recomp-core) | Motorola 68000 frontend with `genesis` and `scc68070` profiles. [Docs](/docs/cores/m68k-recomp-core) | segagenesisrecomp, cdirecomp, saturnllr |
| [RetroPortingToolKit/z80-recomp-core](https://github.com/RetroPortingToolKit/z80-recomp-core) | Zilog Z80 runtime contract and verified instruction semantics. [Docs](/docs/cores/z80-recomp-core) | segagenesisrecomp, smsggrecomp |
| [RetroPortingToolKit/sega-psg-core](https://github.com/RetroPortingToolKit/sega-psg-core) | The Sega sound chip used by the Master System, Game Gear and Genesis. [Docs](/docs/cores/sega-psg-core) | segagenesisrecomp, smsggrecomp |
| [RetroPortingToolKit/mips-recomp-core](https://github.com/RetroPortingToolKit/mips-recomp-core) | R3000 MIPS instruction decoder and target classification. [Docs](/docs/cores/mips-recomp-core) | psxrecomp, pspllr |
| [RetroPortingToolKit/arm-recomp-core](https://github.com/RetroPortingToolKit/arm-recomp-core) | ARM and Thumb decoding with per-console profiles. [Docs](/docs/cores/arm-recomp-core) | gbarecomp, ndsrecomp, wiillr |
| [RetroPortingToolKit/sh2-recomp-core](https://github.com/RetroPortingToolKit/sh2-recomp-core) | SH-2 recompiler and execution core. [Docs](/docs/cores/sh2-recomp-core) | saturnllr |
| [RetroPortingToolKit/powerpc-recomp-core](https://github.com/RetroPortingToolKit/powerpc-recomp-core) | PowerPC recompiler core for GameCube and Wii, adapted from DolRecomp. [Docs](/docs/cores/powerpc-recomp-core) | wiillr |
| [RetroPortingToolKit/gc-wii-core](https://github.com/RetroPortingToolKit/gc-wii-core) | GameCube and Wii hardware: graphics and the other devices those consoles need. [Docs](/docs/cores/gc-wii-core) | wiillr |
| [RetroPortingToolKit/gc-dsp-core](https://github.com/RetroPortingToolKit/gc-dsp-core) | The GameCube and Wii audio DSP. [Docs](/docs/cores/gc-dsp-core) | gc-wii-core |

### Other shared components

| Repository | What it is | Consumed by |
|---|---|---|
| [RetroPortingToolKit/recomp-ui](https://github.com/RetroPortingToolKit/recomp-ui) | "A shared, **console-agnostic launcher and in-game settings UI** for static-recompilation game ports." One Dear ImGui core, composed per console from a single profile row | Game ports across many consoles |
| [RetroPortingToolKit/recomp-net](https://github.com/RetroPortingToolKit/recomp-net) | Portable delay-sync and rollback netcode library for recompilation hosts | nesrecomp, snesrecomp, vbrecomp, gbcllr, gbarecomp, segagenesisrecomp, psxrecomp |
| [RetroPortingToolKit/rbengine](https://github.com/RetroPortingToolKit/rbengine) | "A platform agnostic rollback engine." Portable snapshot and rollback helpers used for save states and rewind. Formerly TechnicallyComputers/retcomm-rbengine | nesrecomp, snesrecomp, vbrecomp, gbarecomp, segagenesisrecomp, psxrecomp, gbrecompiled |
| [RetroPortingToolKit/recomp-qa-panel](https://github.com/RetroPortingToolKit/recomp-qa-panel) | Shared native QA review panel for recomp titles | Developer builds |
| [TechnicallyComputers/retcomm-catalog](https://github.com/TechnicallyComputers/retcomm-catalog) | JSON manifests of supported titles, downloaded by the RetComM Launcher independently of app updates. Twelve titles at the time of this survey, all PlayStation | The launcher, over HTTP |

## Game ports

Each game port is a thin layer over one toolchain: a CMake glue file, per-game recompiler input, a small hand-written runtime shim, a `tools/` directory and a README. None of them holds a game file, and none holds the generated C. See [Port a game](/docs/guides/port-a-game) for what that layer contains.

### PlayStation, on psxrecomp

Twenty-three repositories. Twenty-one pin psxrecomp as a submodule, at path `psxrecomp` or `psxrecomp-v4`.

| Repository | Note |
|---|---|
| [mstan/TombaRecomp](https://github.com/mstan/TombaRecomp) | |
| [mstan/Tomba2Recomp](https://github.com/mstan/Tomba2Recomp) | |
| [mstan/ApeEscapeRecomp](https://github.com/mstan/ApeEscapeRecomp) | |
| [mstan/MegaManX4Recomp](https://github.com/mstan/MegaManX4Recomp) | |
| [mstan/MegaManX5Recomp](https://github.com/mstan/MegaManX5Recomp) | |
| [mstan/MegaManX6Recomp](https://github.com/mstan/MegaManX6Recomp) | The fleet's most heavily modded port, and the reason the mod package system exists |
| [mstan/TsumuLightRecomp](https://github.com/mstan/TsumuLightRecomp) | |
| [mstan/UmJammerLammyRecomp](https://github.com/mstan/UmJammerLammyRecomp) | Carries a game-specific HLE adapter for fast resource loading |
| [mstan/DragonBallGTFinalBoutRecomp](https://github.com/mstan/DragonBallGTFinalBoutRecomp) | Online and LAN netplay through recomp-net |
| [mstan/JerseyDevilRecomp](https://github.com/mstan/JerseyDevilRecomp) | |
| [OpokXeno/xenogears-recomp](https://github.com/OpokXeno/xenogears-recomp) | Points both its psxrecomp and its recomp-ui submodules at that owner's own forks |
| [PeriBluGaming/ToyStory2Recomp](https://github.com/PeriBluGaming/ToyStory2Recomp) | Declares no submodules. Carries a partial snapshot of the framework and a vendored copy of recomp-ui as a plain tree |
| [Alexbeav/syphon-filter-2-recompiled](https://github.com/Alexbeav/syphon-filter-2-recompiled) | Declares no submodules, and ships a setup kit rather than a binary |
| [TechnicallyComputers/MastersOfTerasKasiRecomp](https://github.com/TechnicallyComputers/MastersOfTerasKasiRecomp) | Carries disc identity requirements in its `game.toml` |
| [TechnicallyComputers/BombermanPartyEditionRecomp](https://github.com/TechnicallyComputers/BombermanPartyEditionRecomp) | |
| [TechnicallyComputers/Bomberman-World-Recomp](https://github.com/TechnicallyComputers/Bomberman-World-Recomp) | |
| [TechnicallyComputers/Bomberman-Fantasy-Race-Recomp](https://github.com/TechnicallyComputers/Bomberman-Fantasy-Race-Recomp) | |
| [TechnicallyComputers/Klonoa-Door-to-Phantomile](https://github.com/TechnicallyComputers/Klonoa-Door-to-Phantomile) | |
| [TechnicallyComputers/Marvel-vs.-Capcom-Clash-of-Super-Heroes-Recomp](https://github.com/TechnicallyComputers/Marvel-vs.-Capcom-Clash-of-Super-Heroes-Recomp) | |
| [TechnicallyComputers/Metal-Slug-X-Recomp](https://github.com/TechnicallyComputers/Metal-Slug-X-Recomp) | |
| [TechnicallyComputers/Rampage---Through-Time-Recomp](https://github.com/TechnicallyComputers/Rampage---Through-Time-Recomp) | |
| [TechnicallyComputers/Street-Fighter-Alpha-3-Recomp](https://github.com/TechnicallyComputers/Street-Fighter-Alpha-3-Recomp) | |
| [TechnicallyComputers/TwistedMetal4Recomp](https://github.com/TechnicallyComputers/TwistedMetal4Recomp) | |

### NES, on nesrecomp

Twelve repositories, all pinning nesrecomp as a submodule at path `nesrecomp`.

| Repository | Note |
|---|---|
| [mstan/SuperMarioBrosNESRecomp](https://github.com/mstan/SuperMarioBrosNESRecomp) | Pins a disassembly project as a second submodule, and carries a `THIRD-PARTY-LICENSES/` directory |
| [mstan/LegendOfZeldaNESRecomp](https://github.com/mstan/LegendOfZeldaNESRecomp) | |
| [mstan/MetroidNESRecomp](https://github.com/mstan/MetroidNESRecomp) | |
| [mstan/Megaman3NESRecomp](https://github.com/mstan/Megaman3NESRecomp) | |
| [mstan/FaxanaduRecomp](https://github.com/mstan/FaxanaduRecomp) | One of only two repositories in the whole fleet carrying a `MODDING.md` |
| [mstan/GumshoeNESRecomp](https://github.com/mstan/GumshoeNESRecomp) | |
| [mstan/DrMarioNesRecomp](https://github.com/mstan/DrMarioNesRecomp) | |
| [mstan/DuckHuntNESRecomp](https://github.com/mstan/DuckHuntNESRecomp) | |
| [mstan/YoshiNESRecomp](https://github.com/mstan/YoshiNESRecomp) | |
| [mstan/YoshisCookieRecomp](https://github.com/mstan/YoshisCookieRecomp) | |
| [mstan/MegaMan2NESRecomp](https://github.com/mstan/MegaMan2NESRecomp) | Two-player co-op, and reads Mega Man 4 graphics and sounds from the player's own ROM |
| [mstan/MonsterPartyNESRecomp](https://github.com/mstan/MonsterPartyNESRecomp) | Ships Cubivore10's Prototype Restoration as an optional mod |

### SNES, on snesrecomp

Eight repositories. Seven pin snesrecomp as a submodule; one vendors it.

| Repository | Note |
|---|---|
| [mstan/SuperMarioWorldRecomp](https://github.com/mstan/SuperMarioWorldRecomp) | The most thoroughly documented port in the fleet, and the one that builds two variants from one repository |
| [mstan/MegaManXSNESRecomp](https://github.com/mstan/MegaManXSNESRecomp) | Commits a runtime coverage manifest and feeds it back into regeneration |
| [mstan/SuperMetroidRecomp](https://github.com/mstan/SuperMetroidRecomp) | |
| [mstan/StarFoxSNESRecomp](https://github.com/mstan/StarFoxSNESRecomp) | |
| [mstan/ZeldaAlttPSNESRecomp](https://github.com/mstan/ZeldaAlttPSNESRecomp) | |
| [mstan/DKC2Recomp](https://github.com/mstan/DKC2Recomp) | Points its snesrecomp and recomp-ui submodules at `Nicktendonick` forks. MIT at the root over a noncommercial framework |
| [Team-Resurgent/MegaManX-X](https://github.com/Team-Resurgent/MegaManX-X) | Vendors snesrecomp as a plain tree, and declares recomp-ui in `.gitmodules` while shipping no gitlink for it, so a clean clone cannot configure |

One more SNES repository is in the fleet and is not named or linked here. Its license file says the repository is proprietary, confidential and meant to stay private, so this site holds it back until its owner has been asked. [Licenses](/docs/fleet/licenses) does the same.

### Game Boy Advance, on gbarecomp

Fourteen repositories, all pinning gbarecomp as a submodule at path `gbarecomp`. Every one of them boots through the real recompiled BIOS, so the user supplies a BIOS dump as well as a cartridge dump.

| Repository | Note |
|---|---|
| [mstan/MinishCapRecomp](https://github.com/mstan/MinishCapRecomp) | Carries the fleet's canonical `baserom.md`, quoted on [The game file you supply](/docs/concepts/the-game-file-you-supply) |
| [mstan/MegaManZeroRecomp](https://github.com/mstan/MegaManZeroRecomp) | |
| [mstan/MarioKartSuperCircuitRecomp](https://github.com/mstan/MarioKartSuperCircuitRecomp) | Pins a decompilation project as a second submodule |
| [mstan/SuperMarioAdvance2Recomp](https://github.com/mstan/SuperMarioAdvance2Recomp) | |
| [mstan/SuperMarioAdvance4Recomp](https://github.com/mstan/SuperMarioAdvance4Recomp) | |
| [mstan/WarioWareTwistedRecomp](https://github.com/mstan/WarioWareTwistedRecomp) | Pins SDL as an Android build submodule |
| [mstan/EmeraldRecomp](https://github.com/mstan/EmeraldRecomp) | Pins a decompilation project as a second submodule |
| [mstan/FireRedLeafGreenRecomp](https://github.com/mstan/FireRedLeafGreenRecomp) | Pins a decompilation project as a second submodule |
| [mstan/RubySapphireRecomp](https://github.com/mstan/RubySapphireRecomp) | Pins a decompilation project as a second submodule |
| [mstan/DragonBallZBuusFuryRecomp](https://github.com/mstan/DragonBallZBuusFuryRecomp) | |
| [mstan/DragonBallZLegacyOfGokuRecomp](https://github.com/mstan/DragonBallZLegacyOfGokuRecomp) | |
| [mstan/DragonBallZLegacyofGokuIIRecomp](https://github.com/mstan/DragonBallZLegacyofGokuIIRecomp) | |
| [mstan/ShrekGBAVideoRecomp](https://github.com/mstan/ShrekGBAVideoRecomp) | The cartridge that needed a 64 MiB mapper the toolchain calls Matrix Memory |
| [Shy/BoktaiRecomp](https://github.com/Shy/BoktaiRecomp) | Points its gbarecomp submodule at that owner's own fork |

### Sega Genesis, on segagenesisrecomp

| Repository | Note |
|---|---|
| [mstan/SonicTheHedgehogRecomp](https://github.com/mstan/SonicTheHedgehogRecomp) | The reference Genesis port. Its README reports "530+ functions" generated and "Zero dispatch misses on GHZ" |
| [mstan/SonicTheHedgehog2Recomp](https://github.com/mstan/SonicTheHedgehog2Recomp) | Has no runner of its own and reaches through the Sonic 1 repository to get to the submodule. The fleet's most heavily widescreen-configured port, at 46 injection sites |
| [mstan/Sonic3AndKnucklesRecomp](https://github.com/mstan/Sonic3AndKnucklesRecomp) | Three games in one repository as three build modes, because the lock-on cartridge is the two smaller ones combined |
| [mstan/PuyoPuyoRecomp](https://github.com/mstan/PuyoPuyoRecomp) | Pins segagenesisrecomp at path `segagenesisrecomp`. Takes the Japanese cartridge and carries a built-in English runtime translation |

### Master System and Game Gear, on smsggrecomp

| Repository | Note |
|---|---|
| [mstan/SonicTheHedgehogSMSRecomp](https://github.com/mstan/SonicTheHedgehogSMSRecomp) | One of the two bring-up titles for the toolchain |
| [mstan/SonicBlastGGRecomp](https://github.com/mstan/SonicBlastGGRecomp) | The Game Gear half of the same bring-up |

### Virtual Boy and Nintendo DS

| Repository | Console | Toolchain | Note |
|---|---|---|---|
| [mstan/MarioTennisVirtualBoyRecomp](https://github.com/mstan/MarioTennisVirtualBoyRecomp) | Virtual Boy | vbrecomp | The only vbrecomp port. Its license is scoped to build glue, CMake wiring and documentation only |
| [mstan/MetroidPrimeHuntersRecomp](https://github.com/mstan/MetroidPrimeHuntersRecomp) | Nintendo DS | ndsrecomp | The only ndsrecomp port, and it consumes the framework through an `ndsrecomp.pin` file rather than a submodule |

### CD-i, on cdirecomp

One public repository, pinning cdirecomp as a submodule at path `cdirecomp`.

| Repository | Note |
|---|---|
| [mstan/HotelMarioRecomp](https://github.com/mstan/HotelMarioRecomp) | Boots through the recompiled CD-RTOS BIOS, so the player supplies a BIOS dump as well as the disc |

### Original Xbox, on XboxLLR

Two public repositories. Each pins xboxllr as a submodule, at path `xboxlle` in BlinxRecomp and `xboxllr` in JSRFRecomp. The Dashboard has no repository of its own; its profile lives in xboxllr under `titles/dashboard/`.

| Repository | Note |
|---|---|
| [mstan/BlinxRecomp](https://github.com/mstan/BlinxRecomp) | The first publicly supported title. Owns the exact-revision bindings, mods and the tested framework pin |
| [mstan/JSRFRecomp](https://github.com/mstan/JSRFRecomp) | Supports the USA standalone release and NTSC-U certificate revision 4 |

### Game Boy and Game Boy Color, on gbcllr

Four public repositories, all pinning gbcllr as a submodule at path `gbcllr`. The engine README also names a Pokémon Crystal port, and that repository is not public. These ports used a fork of gb-recompiled before they moved to the shared engine.

| Repository | Note |
|---|---|
| [mstan/PokemonRedAndBlueRecomp](https://github.com/mstan/PokemonRedAndBlueRecomp) | One app for both cartridges. Kept its history from the gb-recompiled releases, up to v0.1.1 |
| [mstan/PokemonYellowRecomp](https://github.com/mstan/PokemonYellowRecomp) | Optional Gen 2 mod that reads an original Pokémon Crystal cartridge |
| [mstan/TetrisGBRecomp](https://github.com/mstan/TetrisGBRecomp) | Holds identity and presentation data only |
| [mstan/SuperMarioLand2Recomp](https://github.com/mstan/SuperMarioLand2Recomp) | Widescreen and DX colour, with DX artwork by toruzz |

### Wii, on wiillr

Two public repositories, each pinning wiillr as a submodule at path `wiillr`.

| Repository | Note |
|---|---|
| [mstan/wii-menu-recomp](https://github.com/mstan/wii-menu-recomp) | The Wii Menu as a native desktop application |
| [mstan/MegaMan9Recomp](https://github.com/mstan/MegaMan9Recomp) | Mega Man 9 (USA), with optional DLC import |

### PSP, on pspllr

Two public repositories, each pinning pspllr as a submodule at path `engine`.

| Repository | Note |
|---|---|
| [mstan/MaverickHunterXRecomp](https://github.com/mstan/MaverickHunterXRecomp) | The only game the engine runs |
| [mstan/psp-xmb-recomp](https://github.com/mstan/psp-xmb-recomp) | The PSP system menu (XMB, firmware 6.61) |

### Sega CD, on segacdrecomp

One public repository, pinning segacdrecomp as a submodule at path `external/segacdrecomp`. It also pins smsggrecomp, for the Z80 generation frontend.

| Repository | Note |
|---|---|
| [mstan/SonicCDRecomp](https://github.com/mstan/SonicCDRecomp) | The first consumer. Needs a US disc image and a Sega CD BIOS |

### Saturn, on saturnllr

Two public repositories, each pinning saturnllr as a submodule at path `saturnllr`.

| Repository | Note |
|---|---|
| [mstan/SonicRRecomp](https://github.com/mstan/SonicRRecomp) | The first retail consumer |
| [mstan/SaturnBIOSRecomp](https://github.com/mstan/SaturnBIOSRecomp) | The Saturn boot screen and system menu. Needs a BIOS and no disc |

### Sony ZN-2, on zn2llr

One public repository, pinning the engine as a submodule at path `sonyzn2`, the repository's former name.

| Repository | Note |
|---|---|
| [mstan/TGMRecomp](https://github.com/mstan/TGMRecomp) | Tetris The Grand Master. The only supported title, and a proof of concept |

## What consumes what

Some repositories declare no submodules at all. The rest declare at least one, and this table collapses every declaration to one row per shared component. It tells you how far a change to a shared repository reaches.

| Component | Consumers | Who |
|---|---|---|
| [recomp-ui](https://github.com/RetroPortingToolKit/recomp-ui) | Many gitlinks, plus vendored trees and broken declarations | Game ports on PlayStation, SNES, GBA, NES, Genesis, Virtual Boy, Sega CD, Saturn and Sony ZN-2, plus the Game Boy and Wii engines |
| [psxrecomp](https://github.com/mstan/psxrecomp) | 18 ports, plus 1 recompiler | The PlayStation ports, at path `psxrecomp` or `psxrecomp-v4`. zn2llr builds on it |
| [gbarecomp](https://github.com/mstan/gbarecomp) | 14 | Every Game Boy Advance port |
| [nesrecomp](https://github.com/mstan/nesrecomp) | 10 | Every NES port |
| [snesrecomp](https://github.com/mstan/snesrecomp) | 7 gitlinks plus 1 vendored tree | Every SNES port |
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | 3 ports, plus 2 recompilers | Every Genesis port. segacdrecomp builds on it, and saturnllr takes its release tools |
| [m68k-recomp-core](https://github.com/RetroPortingToolKit/m68k-recomp-core) | 3 | segagenesisrecomp, cdirecomp and saturnllr |
| [z80-recomp-core](https://github.com/RetroPortingToolKit/z80-recomp-core) | 2 | segagenesisrecomp and smsggrecomp |
| The other fourteen [shared cores](/docs/cores) | 1 to 13 each | See the shared cores table above |
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | 2 | Both Sega 8-bit ports |
| [vbrecomp](https://github.com/mstan/vbrecomp) | 1 | The Virtual Boy port |
| [rbengine](https://github.com/RetroPortingToolKit/rbengine) | 7 | See the table above |
| [xboxllr](https://github.com/mstan/xboxllr) | 2 | BlinxRecomp and JSRFRecomp |
| [gbcllr](https://github.com/mstan/gbcllr) | 4 | Every public Game Boy port |
| [wiillr](https://github.com/mstan/wiillr) | 2 | The Wii Menu and Mega Man 9 |
| [pspllr](https://github.com/mstan/pspllr) | 2 | Maverick Hunter X and the XMB, at path `engine` |
| [segacdrecomp](https://github.com/mstan/segacdrecomp) | 1 | SonicCDRecomp |
| [saturnllr](https://github.com/mstan/saturnllr) | 2 | SonicRRecomp and SaturnBIOSRecomp |
| [zn2llr](https://github.com/mstan/zn2llr) | 1 | TGMRecomp, at its former path `sonyzn2` |

A shared component is not the same everywhere it is used. Three details.

**recomp-ui is shared in intent and fanned out in practice.** Its 55 gitlinks pin 18 different commits. The closest is one commit behind its default branch, the furthest 231 behind. Two consumers point their submodule URL at a fork instead of the original, three suppress status reporting with `ignore = all`, and three pin a named feature branch.

**The shared cores are pinned, not copied.** Each consumer pins a commit of the core as a submodule. A project that needs a change sends it to the core instead of keeping its own copy, so the next pin bump brings every console the same fix.

**A vendored copy inside a game port is not the framework.** `PeriBluGaming/ToyStory2Recomp` and `Team-Resurgent/MegaManX-X` each carry a partial snapshot of a framework instead of a submodule, including older attribution files that say different things. For any statement about a framework, read the framework repository.

## Two repositories that are no longer reachable

`TechnicallyComputers/Crash-Team-Racing-Recomp` and `TechnicallyComputers/Crash-Bash-Recomp` are named by game pages elsewhere on this site and no longer resolve. Another repository in the same organisation resolves normally, so this is not a network fault: both have gone private or been deleted. They are not linked here, because a link would send you to a 404. Neither could be read, so nothing here says what they held.

## Source

- The repository list, the toolchain attribution per game port and the canonical port layout come from each repository's `.gitmodules`, from the `*.pin` files used where a framework is not a submodule, and from each README.
- The dependency map comes from every `.gitmodules` file and every gitlink in the fleet, read together.
- Status quotations come from the README of the repository being quoted. Toolchain READMEs: [psxrecomp](https://github.com/mstan/psxrecomp/blob/master/README.md), [nesrecomp](https://github.com/mstan/nesrecomp/blob/master/README.md), [snesrecomp](https://github.com/mstan/snesrecomp/blob/main/README.md), [gbarecomp](https://github.com/mstan/gbarecomp/blob/main/README.md), [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp/blob/master/README.md), [smsggrecomp](https://github.com/mstan/smsggrecomp/blob/main/README.md), [vbrecomp](https://github.com/mstan/vbrecomp/blob/master/README.md), [ndsrecomp](https://github.com/mstan/ndsrecomp/blob/main/README.md), [cdirecomp](https://github.com/mstan/cdirecomp/blob/master/README.md), [xboxllr](https://github.com/mstan/xboxllr/blob/master/README.md).
- Shared component descriptions: each shared core's `README.md`, linked from its page under [Shared cores](/docs/cores), [`recomp-ui/README.md`](https://github.com/RetroPortingToolKit/recomp-ui/blob/master/README.md), [`rbengine/README.md`](https://github.com/RetroPortingToolKit/rbengine/blob/main/README.md), [`retcomm-catalog/README.md`](https://github.com/TechnicallyComputers/retcomm-catalog/blob/main/README.md).
