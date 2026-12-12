---
title: "Lineage and credit"
summary: "How the projects in this fleet descend from each other: the framework the others were modelled on, the shared cores several toolchains build on, and the commit each game port pins."
pageType: "concept"
tags: ["Lineage", "Credit", "Licensing"]
repos:
  - "https://github.com/mstan/psxrecomp"
  - "https://github.com/RetroPortingToolKit/m68k-recomp-core"
  - "https://github.com/RetroPortingToolKit/z80-recomp-core"
  - "https://github.com/RetroPortingToolKit/recomp-ui"
  - "https://github.com/mstan/xboxllr"
  - "https://github.com/mstan/gbcllr"
  - "https://github.com/mstan/pspllr"
  - "https://github.com/mstan/segacdrecomp"
  - "https://github.com/mstan/zn2llr"
  - "https://github.com/mstan/wiillr"
updated: "2026-12-12"
---

The toolchains here are not independent projects. One of them is the model the
others were built from. Two CPU frontends were pulled out of one framework and
are now shared repositories. Every game port records the exact framework commit it was built
against. Those are the lines of descent inside the fleet, and each one can be
checked in the repositories themselves.

## psxrecomp is the model the others name

[psxrecomp](https://github.com/mstan/psxrecomp) is the PlayStation toolchain.
The others name it as their model, by name, in their own documents.

- [snesrecomp](https://github.com/mstan/snesrecomp) calls its accuracy scorecard
  "modeled on the psxrecomp `ACCURACY_BURNDOWN.md` 7-axis methodology", ports its
  timing plan from psxrecomp's, and cites psxrecomp's co-simulation document as
  the "proven PSX reference impl".
- [nesrecomp](https://github.com/mstan/nesrecomp) models the same scorecard
  "1:1". It also refused part of the design and wrote down why. psxrecomp has
  several execution tiers for code that only arrives while the game is running.
  A NES cartridge is complete before the build starts, so those tiers would have
  nothing to do.
- [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) mirrors
  psxrecomp's co-simulation harness, counts guest cycles the psxrecomp way, and
  injects widescreen the PSX way.
- [gbarecomp](https://github.com/mstan/gbarecomp) takes the same scorecard, the
  same co-simulation design, and the idea of treating the console BIOS as an
  ordinary program.
- [ndsrecomp](https://github.com/mstan/ndsrecomp) models its dispatch tiers on
  psxrecomp and lists itself in the same family.
The copying is not only design. Every PlayStation game port builds its releases
from a workflow copied out of psxrecomp, and the copy says so in its first line.

## The shared cores

Work that every recompiler needed now lives in sixteen [shared cores](/docs/cores) in the RetroPortingToolKit organization. Most of them did not start as shared repositories. Each began inside one console's project, was copied into others, and was later pulled back out into one place.

[m68k-recomp-core](https://github.com/RetroPortingToolKit/m68k-recomp-core) is the clearest example. The Genesis toolchain wrote the Motorola 68000 frontend, the CD-i toolchain copied it, and the copy then went its own way.

From [`PROVENANCE.md`](https://github.com/RetroPortingToolKit/m68k-recomp-core/blob/main/PROVENANCE.md):

```text title="PROVENANCE.md"
The author-owned frontend originated in `segagenesisrecomp`. CD-i copied the
frontend from `segagenesisrecomp` commit `5aa0c4f` on 2026-05-28 and developed
SCC68070/OS-9 behavior independently afterward.
```

Both now consume the extracted repository, and the Saturn recompiler uses it for its sound processor. [z80-recomp-core](https://github.com/RetroPortingToolKit/z80-recomp-core) does the same for the Zilog Z80, which is the main CPU of the Master System and Game Gear and the sound CPU of the Genesis.

The other cores came out of the same consoles' projects:

- The feature cores (mods, discs, saves, sound output, controls, diagnostics and picture) were pulled out of whichever recompilers already did that job. Controls came from the Genesis recompiler, sound output from the NES and Genesis recompilers, and diagnostics from the SNES, Virtual Boy and Game Boy Advance recompilers. Each core's `PROVENANCE` file names its sources.
- [sega-psg-core](https://github.com/RetroPortingToolKit/sega-psg-core), the Sega sound chip, came out of the Genesis and Master System recompilers.
- [mips-recomp-core](https://github.com/RetroPortingToolKit/mips-recomp-core) came out of psxrecomp and is now shared with the PSP and Sony ZN-2 recompilers.
- [powerpc-recomp-core](https://github.com/RetroPortingToolKit/powerpc-recomp-core) adapts [DolRecomp](https://github.com/ExpansionPak/DolRecomp) sources and keeps their GPL attribution.
- [gc-dsp-core](https://github.com/RetroPortingToolKit/gc-dsp-core) carries imported Dolphin sources with their original notices.

Two cores carry other authors' work and keep its license for that reason. [recomp-image-core](https://github.com/RetroPortingToolKit/recomp-image-core) includes disc reading fixes from Alexandros Mandravillis (Alexbeav) and Pegasus. [sega-psg-core](https://github.com/RetroPortingToolKit/sega-psg-core) includes rollback state work from Alex Vanderveen (TechnicallyComputers). Both stay PolyForm Noncommercial 1.0.0, the license those contributions arrived under. See [Licenses](/docs/fleet/licenses).

[recomp-ui](https://github.com/RetroPortingToolKit/recomp-ui), the launcher and settings screen, began the same way, inside one console's project.

From [`README.md`](https://github.com/RetroPortingToolKit/recomp-ui/blob/master/README.md):

```text title="README.md"
It is the reusable extraction of the SNES-recomp "launcher_ng" launcher,
generalized behind a small C ABI.
```

Today many game ports pin it across several consoles.

## Small parts that travelled

Two components moved between projects and are credited at every stop.

The screen colour table in snesrecomp is adapted from psxrecomp, and
snesrecomp's attribution file records the exact revision it was taken from.
[DKC2Recomp](https://github.com/mstan/DKC2Recomp) then vendors that
psxrecomp-derived component under `third_party/psxrecomp_color_lut/`, carrying
all three of its license texts.

The ShadowVerifier and the colour science core came from outside the fleet, from
[JRickey/gba-recomp](https://github.com/JRickey/gba-recomp), with the author's
permission. gbarecomp and snesrecomp implemented it first. segagenesisrecomp
credits it as ported "through the gbarecomp/snesrecomp implementations with
permission". psxrecomp and [vbrecomp](https://github.com/mstan/vbrecomp) carry
their own versions in C.

## XboxLLR adapted HLE from outside the fleet

XboxLLR borrowed and adapted HLE work from other original Xbox projects, with permission, and made
each piece follow its own rule: same inputs and same outputs as the low-level
path it replaces. Its README credits
[sp00nz](https://github.com/sp00nznet/xboxrecomp) for xboxrecomp,
[Phobos](https://github.com/phobos665/DirectXbox-Recomp) for DirectXbox-Recomp,
[NoRain](https://github.com/NoRain211/doaxvb-re) for doaxvb-re, and the
[xemu](https://github.com/xemu-project/xemu) contributors, and
[apexJCL](https://github.com/apexJCL/blinx1-recomp), whose Blinx work inspired
its RAM-cache design. Its Windows builds use Phobos's
Direct3D 11 renderer, which keeps its own GPLv3 terms.

## Consoles built on top of another recompiler

Two recompilers are built on a console's relative instead of starting from nothing, and both say so in their own documents.

[segacdrecomp](https://github.com/mstan/segacdrecomp) sits on [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp), the way the Sega CD hardware attaches to a Genesis. Its README says the Genesis project "provides the shared Genesis bus, VDP, audio and host code", and that its submodule pins select the 68000 and Z80 cores. The Sega CD machine code lives in segacdrecomp. The README also says the Genesis project's former Sega CD machine copy is retired separately.

[zn2llr](https://github.com/mstan/zn2llr), formerly sonyzn2, is "built upon" [psxrecomp](https://github.com/mstan/psxrecomp). Its README says the underlying MIPS recompiler and shared runtime come from psxrecomp. The board audit says board-specific devices live in zn2llr, while PlayStation CPU, GTE, GPU and SPU mechanisms stay with psxrecomp.

[saturnllr](https://github.com/mstan/saturnllr) borrows from the Genesis work in a smaller way. Its README says the Genesis dependency supplies its existing 68000 generator and release utilities at build time, with no Genesis runtime linked into Saturn.

## Projects adapted from outside the fleet

- **gb-recompiled.** The Game Boy ports first used a fork of [gb-recompiled](https://github.com/arcanite24/gb-recompiled) by arcanite24, a static recompiler for Game Boy and Game Boy Color ROMs that emits portable C projects with an SDL2 runtime. The ports then moved to [gbcllr](https://github.com/mstan/gbcllr), a shared engine. The move was for consistency with the rest of the ecosystem: the same launcher, settings, saves, rewind and mods. It was not because anything was wrong with gb-recompiled. The Pokémon Red and Blue README says its releases up to v0.1.1 are the earlier gb-recompiled builds, and gbcllr can import an older save and some older settings.
- **PPSSPP.** [pspllr](https://github.com/mstan/pspllr)'s README says its host runtime is adapted from [PPSSPP](https://github.com/hrydgard/ppsspp). The runtime is derived from PPSSPP and is GPL-licensed, and adopted components keep their own per-file licenses.
- **Dolphin.** [wiillr](https://github.com/mstan/wiillr) licensing says Dolphin-derived code retains its GPL-2.0-or-later notices. The [gc-dsp-core](https://github.com/RetroPortingToolKit/gc-dsp-core) it uses carries imported Dolphin sources, as described above.
- **MAME.** The ZN-2 CAT702 and serial MCU providers adapt MAME sources at a pinned revision, and the MCU protocol model follows MAME's `znmcu.cpp`. The Z80 and QSound DSP code also adapts MAME sources. The saturnllr notices credit MAME's SCSP device for its envelope timing data and oscillator wave shapes. Each is listed in the project's third-party notices.
- **DolRecomp.** [powerpc-recomp-core](https://github.com/RetroPortingToolKit/powerpc-recomp-core), used by wiillr, adapts [DolRecomp](https://github.com/ExpansionPak/DolRecomp), as described above.

## Every game port pins a commit

A game port is a thin repository over one framework, joined by a git submodule
pinned to a single commit. That pin records which version of the framework the
port was built against.

The pins are not uniform. The recomp-ui gitlinks point at many different
commits. Two ports point the submodule URL at a fork instead of the
original, and three pin a named feature branch. Two other repositories have left
the submodule mechanism and carry a snapshot of a framework as an ordinary
directory, so a fact about a framework should be read in the framework
repository, never in one of those copies.

## Source

- psxrecomp as the named model: [`SNES_ACCURACY_BURNDOWN.md`](https://github.com/mstan/snesrecomp/blob/main/SNES_ACCURACY_BURNDOWN.md) and [`SNES_COSIM.md`](https://github.com/mstan/snesrecomp/blob/main/SNES_COSIM.md), [`NES_ACCURACY_BURNDOWN.md`](https://github.com/mstan/nesrecomp/blob/master/NES_ACCURACY_BURNDOWN.md) and [`docs/MULTITIER_PORT_PROPOSAL.md`](https://github.com/mstan/nesrecomp/blob/master/docs/MULTITIER_PORT_PROPOSAL.md), [`COSIM.md`](https://github.com/mstan/segagenesisrecomp/blob/master/COSIM.md), [`GBA_ACCURACY_BURNDOWN.md`](https://github.com/mstan/gbarecomp/blob/main/GBA_ACCURACY_BURNDOWN.md), [`ndsrecomp/README.md`](https://github.com/mstan/ndsrecomp/blob/main/README.md). The copied release workflow: [`TombaRecomp/.github/workflows/release.yml`](https://github.com/mstan/TombaRecomp/blob/master/.github/workflows/release.yml).
- The shared cores: [`m68k-recomp-core/PROVENANCE.md`](https://github.com/RetroPortingToolKit/m68k-recomp-core/blob/main/PROVENANCE.md), each core's `README.md` and `LICENSE-SCOPE.md`, linked from its page under [Shared cores](/docs/cores), and [`recomp-ui/README.md`](https://github.com/RetroPortingToolKit/recomp-ui/blob/master/README.md).
- The travelling parts: [`snesrecomp/THIRD_PARTY_ATTRIBUTION.md`](https://github.com/mstan/snesrecomp/blob/main/THIRD_PARTY_ATTRIBUTION.md), [`segagenesisrecomp/THIRD-PARTY-LICENSES.md`](https://github.com/mstan/segagenesisrecomp/blob/master/THIRD-PARTY-LICENSES.md).
- The pins come from every `.gitmodules` file and every gitlink in the fleet, read together.
- The newer consoles: [`gbcllr/README.md`](https://github.com/mstan/gbcllr/blob/main/README.md), [`PokemonRedAndBlueRecomp/README.md`](https://github.com/mstan/PokemonRedAndBlueRecomp/blob/master/README.md), [`pspllr/README.md`](https://github.com/mstan/pspllr/blob/main/README.md), [`segacdrecomp/README.md`](https://github.com/mstan/segacdrecomp/blob/main/README.md), [`saturnllr/THIRD_PARTY_NOTICES.md`](https://github.com/mstan/saturnllr/blob/main/THIRD_PARTY_NOTICES.md), [`zn2llr/docs/BOARD_AUDIT.md`](https://github.com/mstan/zn2llr/blob/master/docs/BOARD_AUDIT.md), [`zn2llr/THIRD_PARTY_NOTICES.md`](https://github.com/mstan/zn2llr/blob/master/THIRD_PARTY_NOTICES.md) and [`wiillr/LICENSING.md`](https://github.com/mstan/wiillr/blob/main/LICENSING.md).
- The Xbox credits: [`xboxllr/README.md`](https://github.com/mstan/xboxllr/blob/master/README.md) and the [XboxLLR announcement](/blog/introducing-xboxllr).
