---
title: "PSP"
kicker: "Allegrex"
tags: ["Adaptive widescreen", "Internal resolution", "System menu"]
featured: false
desc: "PSPLLR runs Mega Man Maverick Hunter X and the original XMB as native apps, with widescreen and higher internal resolutions."
year: "2026"
status: "Experimental"
maturity: "Experimental"
availability: "Public build"
provenance: "core"
arch: "Sony Allegrex (MIPS)"
repo: "https://github.com/mstan/pspllr"
group: "Early platform work"
links:
  - { label: "pspllr on GitHub", href: "https://github.com/mstan/pspllr" }
  - { label: "PSP XMB Recomp", href: "https://github.com/mstan/psp-xmb-recomp" }
  - { label: "Read: Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family", href: "/blog/sega-cd-saturn-zn-2-wii-and-psp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./cover.webp"
---

PSPLLR is a static recompiler for the Sony PSP.

It translates a PSP game's Allegrex code, a MIPS CPU, into C++ ahead of time and builds it into a native desktop app. The PSP's hardware and system services come from a host runtime adapted from [PPSSPP](https://github.com/hrydgard/ppsspp).

PSPLLR is immature. It runs one game and the PSP system menu. It does not play arbitrary ISOs, and each new game takes real per-title work.

You provide your own game ISO, or your own firmware dump for the XMB. No game code or firmware is included.

## What runs today

- [Mega Man Maverick Hunter X](/games/maverick-hunter-x). A playable preview with widescreen and higher internal resolutions.
- [The PSP XMB](https://github.com/mstan/psp-xmb-recomp), firmware 6.61. It boots and navigates. Most of its functions are untested or not implemented.

[Fate Unlimited Codes](/games/fuc-recomp-b1210a4c) is a community PSP project with its own separate tooling.

## How it is built

1. The build reads your ISO or firmware dump, then decrypts and relocates its modules.
2. The recompiler translates the code it discovers into C++.
3. That code is compiled with the host runtime into a native app and launcher.
4. Code that was not discovered ahead of time still runs on a built-in interpreter, and is counted so coverage can improve.

The [platform page](/docs/platforms/psp) explains more.

## What PSP ports can add

- Widescreen with Fit to screen, plus fixed 16:9, 21:9 and 32:9 views.
- 2x, 3x or 4x internal resolution and optional supersampling.
- A resizable window, keyboard and XInput controllers.
- Native PSP saves kept outside the app, so updates do not touch them.
