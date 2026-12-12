---
title: "CD-i"
summary: "cdirecomp is CD-i research built around the real system ROM. Hotel Mario is its first game, a research preview with no complete campaign verified."
pageType: "project"
tags: ["CD-i", "68000", "System ROM", "Research"]
repos:
  - "https://github.com/mstan/cdirecomp"
updated: "2026-12-12"
---

CD-i is a BIOS-focused research demo today.

[cdirecomp](https://github.com/mstan/cdirecomp) explores recompilation for a disc-based 68000 system where the system ROM matters before normal game-port work can be trusted.

The cdirecomp README calls it "development software". [HotelMarioRecomp](https://github.com/mstan/HotelMarioRecomp) is its first standalone game, released as a research preview. The real recompiled CD-RTOS BIOS boots the game, and selected native jobs speed up work that has been checked against the low-level reference.

Treat this as machine research, not a route for starting your own playable port.

## What does it translate?

CD-i uses a 68000-family CPU.

cdirecomp translates 68000 machine code into C and links it against a runtime that models the machine around it.

The important target today is the BIOS and system path. That comes before game compatibility.

The 68000 work is related to other 68000 recomp work in the ecosystem, especially [Sega Genesis](/docs/platforms/sega-genesis), but the console around the CPU is very different.

## What files does it need?

CD-i work can need both a system ROM and disc images.

Use legally obtained files. This site does not provide system ROMs, disc images, game files, or copyrighted retail BIOS files.

That requirement is part of why CD-i sits in the research group. The system path itself has to be proven before this becomes a normal game-port route.

## What makes CD-i hard?

The hard part is that the system software matters so much.

On some consoles, a game can be treated mostly as a self-contained cartridge or disc program. CD-i depends heavily on the BIOS and platform services around it.

That means shortcuts are risky. If the runtime guesses what the BIOS would have done, it might pass one screen and fail everywhere else.

The safer path is to model the low-level behavior first, then build higher-level convenience only after the faithful path can prove it.

## What is proven today?

The proof point is the real recompiled BIOS booting a commercial game.

Hotel Mario is playable as a research preview. Earlier input-driven checks cleared Hotel 1, stages 1 to 3. A separate two-player build reached partial early-game checkpoints.

It is not a full compatibility claim. Every hotel, boss and ending, both player modes and restoring saved games are still open.

Read it as a technical milestone, not a compatibility promise.

## What are the main limits?

- This is research, not a recommended first port target.
- Hotel Mario is a research preview. No complete campaign is verified.
- Audio quality and long-session reliability are not qualified.
- BIOS and system behavior are still the main problem.

## Which shared cores does it use?

**Last updated: 2026-12-11.** Read from the recompiler's `.gitmodules` on that date.

cdirecomp pins these [shared cores](/docs/cores) as submodules, so a fix in any of them reaches this console too:

- [68000: m68k-recomp-core](/docs/cores/m68k-recomp-core)
- [Mods: recomp-mod-core](/docs/cores/recomp-mod-core)
- [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core)
- [Controls: recomp-input-core](/docs/cores/recomp-input-core)
- [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core)

The Genesis and Saturn recompilers share the same 68000 core.
