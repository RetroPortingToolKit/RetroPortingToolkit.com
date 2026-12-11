---
title: "GameCube/Wii audio chip: gc-dsp-core"
summary: "The shared interpreter and static translation support for the GameCube and Wii audio DSP."
pageType: "reference"
tags: ["Cores", "GameCube", "Wii", "Audio"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/gc-dsp-core"
---

gc-dsp-core runs the GameCube and Wii audio DSP, the small processor that mixes game sound. It has a low-level interpreter and support for static translation (AOT). It also has an HLE provider that stands in for known DSP programs.

## Why it is shared

It was extracted from the GameCube recompiler without source changes. Moving it into one repository lets the machine core, and so every GameCube and Wii project, share it.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

Public use goes through [gc-wii-core](https://github.com/RetroPortingToolKit/gc-wii-core), which pins this core as a submodule. That means [wiillr](https://github.com/mstan/wiillr) gets it too. So does the GameCube recompiler, which is in development and has no public release yet.

## Limits

- The first host binding covers GameCube MEM1 and ARAM. Wii memory binding is consumer work.
- Firmware and generated microcode catalogs are private consumer inputs. They are never part of this package.
- An unknown HLE microcode is rejected and stops with a named message.
- The HLE profile needs separate audio qualification.
- State files are build-specific, with no migration.

## License

GPL-3.0-or-later for the integration code. The Dolphin sources inside keep their GPL-2.0-or-later notices. CC0 and MIT file notices also remain. See `LICENSE-SCOPE.md`.

## For developers

Add the directory with CMake and link `gcn_dsp_lle`. The engine contract is `gcnllr_add_native_dsp`, in `native/CMakeLists.txt`. Player AOT builds keep the interpreter linked, so a catalog miss runs there and is counted. Setting `GC_DSP_QA_STOP_ON_MISS=ON` selects the coverage product, which stops on a miss.

## Source

- [README](https://github.com/RetroPortingToolKit/gc-dsp-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/gc-dsp-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/gc-dsp-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/gc-dsp-core)
