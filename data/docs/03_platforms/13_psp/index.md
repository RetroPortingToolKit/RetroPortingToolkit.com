---
title: "PSP"
summary: "pspllr is an immature PSP engine. It runs one game, Mega Man Maverick Hunter X, plus the PSP system menu."
pageType: "project"
tags: ["PSP", "Allegrex", "MIPS", "Early"]
repos:
  - "https://github.com/mstan/pspllr"
  - "https://github.com/mstan/MaverickHunterXRecomp"
  - "https://github.com/mstan/psp-xmb-recomp"
updated: "2026-12-12"
---

PSP work is immature. It runs one game and the system menu.

[pspllr](https://github.com/mstan/pspllr) says so itself: "PSPLLR is immature. It currently runs one game, Mega Man Maverick Hunter X, plus the PSP system menu (XMB). It is not a drop-in emulator and will not play arbitrary ISOs."

It adds that bringing up another game takes considerable per-title work. That means code coverage, service and hardware gaps, title hooks and validation.

## What does it translate?

The PSP's CPU is called Allegrex, and it is a MIPS chip. pspllr translates a PSP game's Allegrex code into C++ ahead of time, and builds it into a native desktop app.

The MIPS work uses [mips-recomp-core](/docs/cores/mips-recomp-core), the same core the PlayStation recompiler uses.

## What does the runtime handle?

The PSP's hardware and system services come from a host runtime adapted from [PPSSPP](https://github.com/hrydgard/ppsspp). The README says the runtime is derived from PPSSPP and is GPL-licensed.

The build works in four steps:

1. It reads your own game ISO or firmware dump, then decrypts and relocates its modules.
2. The recompiler translates the discovered game code into C++.
3. That code is compiled with the host runtime into a native executable and launcher.
4. Code that was not found ahead of time still runs on a built-in interpreter. It is counted, so coverage can be improved.

## What files does it need?

- **Mega Man Maverick Hunter X:** your own copy of the USA v1.01 game (ULUS10068) as an `.iso` file. Its README lists the size and a SHA-256 checksum. Compressed `.cso` files must be converted back to `.iso` first.
- **XMB:** firmware 6.61 system files dumped from your own PSP, as a folder with `flash0` and `flash1`.

No game, firmware or generated output is stored in the repositories or the releases.

## What makes the PSP hard?

The PSP loads its program in pieces at run time. Modules are relocated by the guest's own loader, so the build has to track their real addresses.

The pspllr notes describe other hard parts. The PSP has a second Allegrex-class CPU, the Media Engine. It has a vector math unit, the VFPU, with its own rules. Its graphics engine, the GE, reads memory itself. Each of these has a written contract in the repository's `docs` folder.

## What is proven today?

| Project | Status in its README |
|---|---|
| [Mega Man Maverick Hunter X](https://github.com/mstan/MaverickHunterXRecomp) | "Early preview. The game is playable, but it has not been verified from start to finish." It has widescreen, 2x to 4x internal resolution and controller support, on Windows and Linux |
| [PSP XMB](https://github.com/mstan/psp-xmb-recomp) | "Very early." The menu boots and every column can be browsed, but most functions are untested or unimplemented |

## What are the main limits?

- One game and the system menu. No other PSP game is supported.
- The XMB cannot launch games, and it has no UMD drive, network or save state support. Its README has a full table.
- Other PSP models, languages and regions are untested for the XMB.
- Another game needs considerable per-title work.

## Which shared cores does it use?

**Last updated: 2026-12-12.** Read from the recompiler's `.gitmodules` on that date.

pspllr pins these [shared cores](/docs/cores) as submodules, so a fix in any of them reaches this console too:

- [MIPS: mips-recomp-core](/docs/cores/mips-recomp-core)
- [Mods: recomp-mod-core](/docs/cores/recomp-mod-core)
- [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core)
- [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core)
