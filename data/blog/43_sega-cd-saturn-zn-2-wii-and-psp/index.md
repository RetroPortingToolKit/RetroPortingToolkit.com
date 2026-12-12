---
title: "Sega CD, Saturn, ZN-2, Wii, and PSP join the recompilation family"
authors: ["Matthew Stanley"]
kicker: "1379.tech"
tags: ["PSPLLR", "WiiLLR", "SaturnLLR", "ZN2LLR", "GBCLLR", "Sega CD", "Recompilation"]
featured: false
desc: "PSPLLR, WiiLLR, SaturnLLR, ZN2LLR and the Sega CD recompiler, plus every recompiler and console menu I have running."
date: "2026-12-12"
venue: "1379.tech"
layout: "article"
cover: "./cover.webp"
links:
  - { label: "Read the original on 1379.tech", href: "https://1379.tech/new-recompilers-psp-wii-saturn-sega-cd-zn2/" }
  - { label: "PSP", href: "/hardware/psp" }
  - { label: "Wii", href: "/hardware/wii" }
  - { label: "Sega CD", href: "/hardware/sega-cd" }
  - { label: "Saturn", href: "/hardware/saturn" }
  - { label: "Sony ZN-2", href: "/hardware/sony-zn-2" }
  - { label: "Game Boy and Game Boy Color", href: "/hardware/game-boy" }
---

In the past month, I have been stuck in build mode. Just now, I am coming up for some air to focus less on building, and more on releasing.

A lot of ground has been covered in the past month due to some generous backers. This release is only a part of the fruits of that generosity.

I've made a number of these already public, somewhat anticlimactically. This was done more out of necessity to collaborate with some of my QA testers and enthusiasts keeping a close eye on my GitHub.

I figured since they're already out, I should go ahead and announce them here, all in one place.

## What is "LLR"?

Before I present, I'll be covering the notation of "llr", which is the naming of most of these releases (wiillr, pspllr, etc). LLR stands for "low level recompiler".

In my experience, most recompilers focus on being HLE (high level emulation) first and only. While this sounds compelling, in my experience, it ends up being an architectural footgun as you try to expand into other games that either require or use various subsystems differently.

Therefore, I aim to take a low level approach to start, with HLE subsystems that replace said LLE subsystems. You end up with the performance while maintaining an architecture that is compatible with faithful emulation. [What are HLE and LLE?](/docs/concepts/hle-and-lle) covers the idea in more depth.

## PSPLLR (PSP)

[PSPLLR](/hardware/psp) is PlayStation Portable's recompiler. A PSP game is translated faithfully into code that can be recompiled for a target system. The first game on it is [Mega Man Maverick Hunter X](/games/maverick-hunter-x), with the basic enhancements like widescreen and higher internal resolutions.

In the spirit of my low level ecosystems, the OS is bootable as well. In this scenario, that is the XMB menu. XMB boots in a basic capacity, but most of its applications are still ultimately untested. The goal was really only to stand it up at a basic level, but most of the QA went into Maverick Hunter X.

![The original PSP XMB, running natively on PSPLLR.](./psp-xmb.webp)

![Mega Man Maverick Hunter X on PSPLLR.](./psp-mmmhx-1.webp)

## WiiLLR (Wii)

Up next is the Nintendo Wii with [WiiLLR](/hardware/wii). The first game on it is [Mega Man 9](/games/mega-man-9). Of course, it is accompanied by the [Wii Menu](https://github.com/mstan/wii-menu-recomp).

For most systems, I just stood up the OS menu and moved on. I wanted to experiment a bit with the Wii Menu though. I came up with a few novelties I'm sure people would appreciate:

- **Resizable channel grid.** Turn on Adaptive channel grid, pick Fit to screen, and resize the window. You keep the original three rows, with two columns in portrait and up to six in a wide window. Paging still uses the original sliding animation.
- **Bigger channel library.** The stock Menu holds 48 channels. The Expanded channel library mod takes that from 2x up to 128x. A Wii-style page counter keeps track: at max capacity that's 342 pages with six columns, or 1,024 in portrait.

![The Wii Menu at 21:9 with the adaptive grid, paging and pointer.](./wii-menu-clip.mp4)

![The stock Wii Menu channel grid.](./wii-stock.webp)

![The same Menu squeezed into a portrait window.](./wii-portrait.webp)

![Expanded library at 21:9. Page 1 of 342.](./wii-expanded-wide.webp)

## Sega CD

The [Sega CD recompiler](/hardware/sega-cd) was a very interesting exercise for me. It was the first time I ended up using a recompiler as a *subsystem* for another one. The Sega CD was a hardware attachment to the original Sega Genesis / Mega Drive. This hardware tie-in is just as relevant in software. The Sega CD introduces its own hardware requirements, but because it is literally built on top of a Sega Genesis, so is this recompiler.

The Sega CD introduces another 68k, alongside CDs (of course), and another sound chip and some other scaling/rotation hardware.

The obvious first game to stand it up with is [Sonic CD](/games/sonic-cd). Its early enhancement is adaptive fit-to-screen widescreen.

Like all my other ecosystems, the BIOS is made bootable in the same low level commitment.

![Sonic CD, running natively.](./segacd-sonic-cd-1.webp)

![The Sega CD BIOS's own CD player.](./segacd-bios.webp)

## SaturnLLR (Saturn)

[SaturnLLR](/hardware/saturn) is a curious one for me to release as I never actually owned a Saturn. The library never had many titles that were of interest to me. The only one that I was interested in was [Sonic R](/games/sonic-r), so that's what I chose to stand it up with.

The Sega Saturn both re-uses and introduces new cores to my ecosystem. The re-used piece is the 68000. There's a sort of trend with Sega systems, wherein the previous generation's main CPU is the sound CPU for the next. The Z80 powers SMS/Game Gear. But in the Genesis, it's the sound system, and the Genesis runs on the 68k. The 68k here is the sound system, making it a great [core](/docs/cores/m68k-recomp-core) candidate.

As is required for an LLR, the [Saturn BIOS](https://github.com/mstan/SaturnBIOSRecomp) runs too.

![Sonic R at 21:9 on SaturnLLR.](./saturn-sonic-r-1.webp)

![The Saturn's own settings menu.](./saturn-bios.webp)

## ZN2LLR (Sony ZN-2 arcade)

[ZN2LLR](/hardware/sony-zn-2) is the Sega CD story again, this time on Sony's side. The ZN-2 is an arcade board, and once you look inside, it's pretty clear Sony basically took a PlayStation and refactored it. Same everything, just with double the RAM and VRAM and some arcade hardware bolted on.

So, just like the Sega CD recompiler sits on top of the Genesis one, ZN2LLR is built on top of psxrecomp. It only adds what the board adds: the security chip, ROM banking, EEPROM saves and, on Capcom's version of the board, a Z80 driving QSound audio.

The first game is [Tetris The Grand Master](/games/tetris-the-grand-master) to prove the concept. I never interacted with arcade machines much, so my experience here is limited. However, in the spirit of wanting to exercise this new method of ecosystem building, I took the time to prove it out.

## GBCLLR (Game Boy and Game Boy Color)

My earlier Game Boy releases were built on gb-recompiled. It's a great project, and it got Pokémon running far sooner than I could have managed on my own.

As the rest of my ecosystem grew, though, I wanted Game Boy to work the same way as every other system I support: the same launcher, settings, saves, rewind and mods. So I built [GBCLLR](/hardware/game-boy) from the ground up to fit that shape. This was about consistency, not about anything being wrong with gb-recompiled.

It currently runs [Pokémon Red and Blue](/games/pokemonredandbluerecomp-f21ce565), [Pokémon Yellow](/games/pokemonyellowrecomp-77d3c638), [Tetris](/games/tetrisgbrecomp-e10e1ad7) and [Super Mario Land 2](/games/supermarioland2recomp-57709e65).

## Every recompiler, so far

- [**NESRecomp**](https://github.com/mstan/nesrecomp) (NES)
- [**FDSRecomp**](https://github.com/mstan/fdsrecomp) (Famicom Disk System)
- [**SNESRecomp**](https://github.com/RetroPortingToolKit/snesrecomp) (Super Nintendo)
- [**VBRecomp**](https://github.com/mstan/vbrecomp) (Virtual Boy)
- [**GBCLLR**](https://github.com/mstan/gbcllr) (Game Boy and Game Boy Color)
- [**GBARecomp**](https://github.com/mstan/gbarecomp) (Game Boy Advance)
- [**NDSRecomp**](https://github.com/RetroPortingToolKit/ndsrecomp) (Nintendo DS)
- [**WiiLLR**](https://github.com/mstan/wiillr) (Wii)
- [**SMSGGRecomp**](https://github.com/mstan/smsggrecomp) (Master System and Game Gear)
- [**SegaGenesisRecomp**](https://github.com/mstan/segagenesisrecomp) (Genesis / Mega Drive)
- [**SegaCDRecomp**](https://github.com/mstan/segacdrecomp) (Sega CD)
- [**SaturnLLR**](https://github.com/mstan/saturnllr) (Saturn)
- [**PSXRecomp**](https://github.com/RetroPortingToolKit/psxrecomp) (PlayStation)
- [**ZN2LLR**](https://github.com/mstan/zn2llr) (Sony ZN-2 arcade)
- [**PSPLLR**](https://github.com/mstan/pspllr) (PSP)
- [**XboxLLR**](https://github.com/mstan/xboxllr) (Xbox)
- [**CDiRecomp**](https://github.com/mstan/cdirecomp) (Philips CD-i)

In the works, with no public release yet: GameCube, Wii U, Dreamcast, 32X and 3DO.

## Every console menu and BIOS

This is the part that shows off the "low level" best. Each one is the console's own system software, recompiled and running natively:

- [PlayStation BIOS](https://github.com/mstan/PlayStationBIOSRecomp), with its Memory Card and CD Player menus
- [Xbox Dashboard](https://github.com/mstan/XboxDashboardRecomp)
- GameCube menu (no public release yet)
- [Wii Menu](https://github.com/mstan/wii-menu-recomp)
- [Nintendo DS firmware menu](https://github.com/mstan/NintendoDSMenuRecomp)
- [PSP XMB](https://github.com/mstan/psp-xmb-recomp)
- [Saturn BIOS](https://github.com/mstan/SaturnBIOSRecomp)
- Sega CD BIOS (no public release yet)
- [CD-i menu](https://github.com/mstan/CDiMenuRecomp)

![The PlayStation BIOS main menu.](./psx-bios.webp)

![The GameCube menu cube.](./gcn-menu.webp)

![The Philips CD-i player menu.](./cdi-menu.webp)

![The original Xbox Dashboard.](./xbox-dashboard.webp)

![The Nintendo DS firmware settings menu.](./nds-menu.webp)

Most of this is early, and every one of these takes your own original files. Nothing from the console is included.

If you want to follow along, or try building on one of these yourself, come hang out at [R.A.I.D. (Retro AI Development)](https://discord.gg/Ad9BwSzctP).
