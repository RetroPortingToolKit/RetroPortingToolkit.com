---
title: "Wii"
summary: "wiillr is an early Wii engine with two public consumers: the Wii Menu and Mega Man 9. It does not play arbitrary Wii games."
pageType: "project"
tags: ["Wii", "PowerPC", "Broadway", "Early"]
repos:
  - "https://github.com/mstan/wiillr"
  - "https://github.com/mstan/wii-menu-recomp"
  - "https://github.com/mstan/MegaMan9Recomp"
updated: "2026-12-12"
---

Wii work is early. Two public projects run on it today: the Wii Menu, and Mega Man 9.

[wiillr](https://github.com/mstan/wiillr) is the shared engine. Its README calls it a "shared Wii runtime, host-native HLE services and static recompilation tools". Its consumers own the game identity, native hooks and presentation.

The Mega Man 9 README is careful about scope. It says arbitrary Wii games and broad renderer or upscale performance claims are outside its qualified scope. It also says build success is separate from gameplay acceptance.

## What does it translate?

The Wii's main CPU is called Broadway, and it is a PowerPC chip. wiillr translates PowerPC code.

The PowerPC work comes from [powerpc-recomp-core](/docs/cores/powerpc-recomp-core), which was adapted from [DolRecomp](https://github.com/ExpansionPak/DolRecomp). The Wii shares its machine code with the GameCube through [gc-wii-core](/docs/cores/gc-wii-core).

## What does the runtime handle?

The player runs compiled PowerPC code when its live identity matches. For anything else it uses a linked, counted interpreter, and a miss does not stop the game.

IOS, the Wii's system software, is handled by host service code. So are the DSP (the audio chip) and graphics. The README names these "HLE IOS, DSP and graphics" and says they are host service implementations. It adds that the compiled CPU code still follows the guest's instruction rules.

The engine also handles disc, WAD and NAND files, native saves, input, diagnostics and guarded memory and code operations. A WAD is an installable Wii channel file. NAND is the Wii's internal storage. Valid guarded writes to the loaded image and RAM, overlays and hooks are supported. Original files stay read-only.

All builds default to HLE.

## What files does it need?

Each project asks for its own files, and none of them is included.

- **Mega Man 9:** your original USA game WAD, and your Wii common key. The key can be a 16-byte file or 32 hexadecimal digits. DLC files are optional. The default route needs no NAND backup, BIOS or build tools.
- **Wii Menu:** a supported Wii Menu 4.3U NAND backup, or an extracted system folder.

Firmware, console keys, NAND and DSP firmware are never in the repositories or the packages.

## What makes the Wii hard?

The Wii is more than one CPU. It has a PowerPC main CPU, an ARM co-processor that runs IOS, an audio DSP and a graphics pipeline. The system software is large, and many games depend on it.

The engine's native runtime notes say it does not execute original IOS ARM code in the default build. A separate development tool, `wiillr-starlet-discover`, loads the original IOS4 ARM program using the shared [ARM core](/docs/cores/arm-recomp-core). The notes say this does not establish a working IOS service provider or accepted static ARM execution.

The notes also say original IOS title startup is not complete. Required hardware or service operations that are not built yet stop execution instead of guessing.

## What is proven today?

- [Wii Menu Recomp](https://github.com/mstan/wii-menu-recomp) runs the Wii Menu as a native desktop app, with its own launcher and a Windows preview (0.1.4). Its adaptive channel grid and expanded channel library are labelled experimental.
- [Mega Man 9 Recomp](https://github.com/mstan/MegaMan9Recomp) is a separate desktop launcher for Mega Man 9 (USA). It has adaptive Fit to screen, optional DLC import and game mods. Those include Mega Man and Proto Man switching, which needs the matching DLC.

## What are the main limits?

- Only these two public projects run. The engine is not a general Wii player.
- Another game needs its own consumer repository, hooks and validation.
- The ARM and original IOS route is development work, not part of the player path.
- Mega Man 9 starts the game directly, with the Wii HOME overlay off. The Wii Menu is a separate project.

## Which shared cores does it use?

**Last updated: 2026-12-12.** Read from the recompiler's `.gitmodules` on that date.

wiillr pins these [shared cores](/docs/cores) as submodules, so a fix in any of them reaches this console too:

- [PowerPC: powerpc-recomp-core](/docs/cores/powerpc-recomp-core)
- [GameCube/Wii hardware: gc-wii-core](/docs/cores/gc-wii-core)
- [ARM: arm-recomp-core](/docs/cores/arm-recomp-core)
- [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core)
- [Controls: recomp-input-core](/docs/cores/recomp-input-core)
- [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core)

The hardware core pulls in the [GameCube/Wii audio chip core](/docs/cores/gc-dsp-core) itself.
