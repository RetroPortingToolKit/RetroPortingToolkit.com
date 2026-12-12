---
title: "Saturn"
summary: "saturnllr is an early Saturn engine. Sonic R is its first retail game, and the Saturn BIOS and system menu run too."
pageType: "project"
tags: ["Saturn", "SH-2", "68000", "Early"]
repos:
  - "https://github.com/mstan/saturnllr"
  - "https://github.com/mstan/SonicRRecomp"
  - "https://github.com/mstan/SaturnBIOSRecomp"
updated: "2026-12-12"
---

Saturn work is early. Sonic R is the first retail game, and the Saturn boot screen and system menu run as a second project.

[saturnllr](https://github.com/mstan/saturnllr) is the shared engine. Its README says a title owns its identity, artwork and hook bodies. The engine owns the machine, the shared launcher, settings, controllers, mods, build profiles and release packaging.

## What does it translate?

The Saturn has two SH-2 main CPUs and a 68000 for sound.

saturnllr gets its SH-2 and 68000 translation from the shared cores [sh2-recomp-core](/docs/cores/sh2-recomp-core) and [m68k-recomp-core](/docs/cores/m68k-recomp-core). The Genesis project supplies its existing 68000 generator and release tools at build time. The README says no Genesis runtime is linked into the Saturn app.

## What does the runtime handle?

The app uses a function and events CPU provider, direct disc access, direct boot, block audio and GPU presentation. The VDP and SCSP (the video and sound chips) are still modeled. The README says translating the CPUs natively is not a claim that every device is a high-level implementation.

The supported BIOS is still required for firmware services.

Player builds always link real, counted fallbacks for the SH-2, 68000 and DSP. Missing compiled code runs there and the game continues. The exit report prints native and interpreted guest instruction counts.

Guarded mod plans can write RAM and the loaded disc image in every profile. The original disc files stay read-only.

## What files does it need?

You supply an original disc image and a Saturn BIOS. For Sonic R, that is the CUE/BIN image of Sonic R (USA, Brazil), with all BIN tracks beside the CUE file, and the North American BIOS MPR-17933. The launcher remembers them.

For the BIOS project, you supply only the MPR-17933 BIOS. No disc is needed.

## What makes the Saturn hard?

It has many processors working together. The engine's exit report counts five CPUs. A small mistake in timing between them can break a game.

The hardware is also large. The VDP graphics and the SCSP sound chip stay modeled rather than replaced. The README says so directly.

## What is proven today?

- [Sonic R Recompiled](https://github.com/mstan/SonicRRecomp) plays the Saturn version of Sonic R on Windows. It has adaptive widescreen, supersampling, optional frame interpolation and controller support.
- [Sega Saturn BIOS](https://github.com/mstan/SaturnBIOSRecomp) runs the original boot screen and system menu. Its README says the Windows integration passed its boot-screen, menu, sound and control review.

## What are the main limits?

- One retail game so far.
- The BIOS project says other platform packages are unqualified.
- The engine README says a startup check is evidence of startup, not human gameplay acceptance.
- A second title needs its own manifest, artwork and hook bodies.

## Which shared cores does it use?

**Last updated: 2026-12-12.** Read from the recompiler's `.gitmodules` on that date.

saturnllr pins these [shared cores](/docs/cores) as submodules, so a fix in any of them reaches this console too:

- [SH-2: sh2-recomp-core](/docs/cores/sh2-recomp-core)
- [68000: m68k-recomp-core](/docs/cores/m68k-recomp-core)
- [Discs: recomp-image-core](/docs/cores/recomp-image-core)
- [Mods: recomp-mod-core](/docs/cores/recomp-mod-core)
- [Saves: recomp-persistence-core](/docs/cores/recomp-persistence-core)
- [Controls: recomp-input-core](/docs/cores/recomp-input-core)
- [Diagnostics: recomp-diagnostics-core](/docs/cores/recomp-diagnostics-core)

It also pins [Musashi](https://github.com/kstenerud/Musashi), a third-party 68000 library, and takes release tools from segagenesisrecomp.
