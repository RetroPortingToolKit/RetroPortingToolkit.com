---
title: "Sony ZN-2"
summary: "zn2llr is a proof of concept for Sony's ZN-2 arcade board, built on top of the PlayStation recompiler. It supports one title, Tetris The Grand Master."
pageType: "project"
tags: ["Sony ZN-2", "Arcade", "MIPS", "Research"]
repos:
  - "https://github.com/mstan/zn2llr"
  - "https://github.com/mstan/TGMRecomp"
updated: "2026-12-12"
---

Sony ZN-2 is a proof of concept. It supports one title, and it is very early.

[zn2llr](https://github.com/mstan/zn2llr) describes itself as "an early Sony ZN-2 recompilation framework built upon psxrecomp". The README says it was "built as a proof of concept" and that it is very early. Its maturity depends on psxrecomp and on how complete the ZN-2 board work is.

The repository was renamed from sonyzn2 to zn2llr. Some older links and submodule paths still use the old name.

## How is it built?

The ZN-2 is an arcade board from Sony. It is built from PlayStation parts, with larger memory. The board audit lists 4 MiB of main RAM and 2 MiB of video RAM. The PlayStation has 2 MiB and 1 MiB.

So zn2llr sits on top of [psxrecomp](/docs/platforms/playstation), in the same way the Sega CD recompiler sits on the Genesis one. The README says to keep shared board support here, game data and hooks in the title repository, and reusable PlayStation work upstream in psxrecomp.

## What does it translate?

The CPU is the PlayStation's MIPS CPU. psxrecomp translates it. zn2llr adds board profiles, board support and developer tools.

The board audit says the original BIOS and game code run as compiled code.

## What does the runtime handle?

The ZN-2 layer adds the devices that make the board different from a PlayStation. The docs describe these:

- **CAT702 security.** It uses two separately supplied 8-byte keys. No key bytes are in the source.
- **A serial MCU.** The motherboard microcontroller's firmware has never been dumped. zn2llr runs a deterministic model of its serial protocol. It does not run the original MCU code. The model follows a pinned MAME reference.
- **ROM banking.**
- **EEPROM.** Saved as a native file in the game's save folder.
- **A Z80 and a QSound DSP,** on Capcom's board variant. The original Z80 and QSound DSP firmware still run.

The Z80 and DSP code adapts MAME sources, which the project credits in its third-party notices.

## What files does it need?

For Tetris The Grand Master you select three original inputs in the launcher:

- `tgmj.zip`, the game archive.
- `coh3002c.zip`, the BIOS archive.
- `dl-1425.bin`, the QSound firmware, or a ZIP that contains it.

The player ships compiled game code. These files are still required to run it.

## What makes the ZN-2 hard?

Parts of the board are not documented. The MCU firmware is undumped, so its model can only follow what MAME has observed. The board audit lists an open accuracy gap around the SPU status read. It says that passing the software poll proves progress, not hardware fidelity.

## What is proven today?

[TGMRecomp](https://github.com/mstan/TGMRecomp) is a basic native PC player for Tetris The Grand Master. The README calls it "an early proof-of-concept player with limited compatibility and polish". It runs on Windows.

The project's validation page lists passing checks for the board devices, the native EEPROM file round trip and scripted live play through the software renderer. It also lists unfinished work. Audible fidelity, guest settings and scores, and original-hardware timing are not qualified.

## What are the main limits?

- One supported title.
- The MCU is a protocol model, not the original firmware.
- Timing and video are not qualified against original hardware.
- Compatibility and polish are limited.

## Which shared cores does it use?

**Last updated: 2026-12-12.** Read from the recompiler's `.gitmodules` on that date.

zn2llr pins one submodule, psxrecomp. It gets everything psxrecomp pulls in:

- [MIPS: mips-recomp-core](/docs/cores/mips-recomp-core)
- [Discs: recomp-image-core](/docs/cores/recomp-image-core)
- [Mods: recomp-mod-core](/docs/cores/recomp-mod-core)
- [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core)
- [Sound output: recomp-audio-core](/docs/cores/recomp-audio-core)
- [Controls: recomp-input-core](/docs/cores/recomp-input-core)
- [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core)
- [Picture: recomp-presentation-core](/docs/cores/recomp-presentation-core)
