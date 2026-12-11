---
title: "A new layer of abstraction: keeping code DRY"
authors: ["Matthew Stanley"]
kicker: "1379.tech"
tags: ["Shared cores", "Recompilation", "RetroPortingToolKit"]
featured: false
desc: "I pulled the work every recompiler kept rebuilding into sixteen shared cores. Fix it once, and every console gets it."
date: "2026-12-11"
venue: "1379.tech"
layout: "article"
cover: "./cover.webp"
repo: "https://github.com/RetroPortingToolKit"
links:
  - { label: "Read the original on 1379.tech", href: "https://1379.tech/recompiler-shared-cores/" }
  - { label: "Shared cores in the docs", href: "/docs/cores" }
---

This year has been a journey on working on various system recompilers. I started on a target few: NES, SNES, Virtualboy, Sega Genesis, Playstation, and Phillips CD-i. And, as time has gone on, I've continued to grow it steadily with more systems like Gameboy (Color), Gameboy Advance, Nintendo DS, and Playstation Portable, Xbox, and the Sony ZN-2. Unreleased, but in active development are the Sega 32X, Sega CD, Dreamcast, Saturn, 3DO, Gamecube, and a unannounced few surprises.

Early on, I was trying to make abstractions for systems that had very obvious re-usable patterns. Namely, the Sega Genesis and Phillips CD-i sharing the 68000, which I abstracted into a [shared repo](https://github.com/RetroPortingToolKit/m68k-recomp-core) both consumed from. But increasingly, there became other emerging patterns, somewhat obvious in hindsight, but also potentially tedious to know whether they'd abstract well. But the more ecosystems I add, the more risk of drift and need for parity, especially when I was trying to centralize testing and behavior patterns, the more compelling they became. The most obvious of them all was an essential one that every system needed: [input](https://github.com/RetroPortingToolKit/recomp-input-core).

## Why bother?

Both from a complexity and tokenized cost, I wanted to stop resolving the same problem for my ecosystems, and solve it once, and patch it once when an issue arose amongst them.

When I got a controller bug in one game repo, it was really for that ecosystem. And likely, because I (or my agent) copy-pasted that from another pre-existing ecosystem, it had it too, and would go undiscovered until someone ran into that game there, which meant more time (and tokens) triaging it. Take that across 18+ systems and one little common bug is now death by a thousand cuts.

Software abstraction into modules/cores is not uncommon. And it's not uncommon to not try to prematurely optimize. In AI, iteration is faster, so we can find ourselves abstracting sooner than later. Fortunately, it also makes it approachable to do so (relatively speaking) more easily than in the pre-AI area where you've already become too ingrained in your pre-existing (drifted) architecture.

## What's this mean for the users?

The average consumer of a game recomp probably won't notice any difference. That's sort of the point, we aren't changing anything behaviorally. We have a faithfulness baseline we still have to aim for. The ultimate user benefit is faster iteration and more bugfixing and less bugs. Also, ideally more features, since one system implementing it puts the groundwork in for every other one to adopt from the respective core.

For developers, this should be exciting because they can do more with less and inherit a shared ecosystem.

## The cores

Each core does one job, and each recompiler only pulls in the ones it needs. Some of them are features every system wants. The rest are the processors and chips that consoles happen to share.

### Features

- [**Mods**](https://github.com/RetroPortingToolKit/recomp-mod-core) loads mods, makes sure they're actually for your game, and rolls them back cleanly if something breaks. Translations and widescreen both run on it.
- [**Discs**](https://github.com/RetroPortingToolKit/recomp-image-core) opens disc games from the files you already have: ISO, BIN/CUE or CHD.
- [**Saves**](https://github.com/RetroPortingToolKit/recomp-persistence-core) handles save files, save states and rewind, and writes them so a crash can't corrupt them.
- [**Sound output**](https://github.com/RetroPortingToolKit/recomp-audio-core) gets the game's audio to your speakers without crackling or drifting out of sync.
- [**Controls**](https://github.com/RetroPortingToolKit/recomp-input-core) finds your controller, handles remapping and remembers your setup.
- [**Diagnostics**](https://github.com/RetroPortingToolKit/recomp-diagnostics-core) lets me look inside a running game and replay exactly what was pressed, so I can reproduce your bug instead of guessing at it.
- [**Picture**](https://github.com/RetroPortingToolKit/recomp-presentation-core) puts the frame on your screen at the right size and the right speed.

### Processors and chips

A lot of consoles share hardware. The 68000 alone shows up in five of them. This is where most of my copy-pasting used to live.

- [**68000**](https://github.com/RetroPortingToolKit/m68k-recomp-core): [Genesis](https://github.com/mstan/segagenesisrecomp), [Sega CD](https://github.com/mstan/segacdrecomp), [Saturn](https://github.com/mstan/saturnllr), [CD-i](https://github.com/mstan/cdirecomp) and 32X
- [**Z80**](https://github.com/RetroPortingToolKit/z80-recomp-core): [Master System and Game Gear](https://github.com/mstan/smsggrecomp), [Genesis](https://github.com/mstan/segagenesisrecomp), [Sega CD](https://github.com/mstan/segacdrecomp) and 32X
- [**Sega sound chip**](https://github.com/RetroPortingToolKit/sega-psg-core): [Master System and Game Gear](https://github.com/mstan/smsggrecomp), [Genesis](https://github.com/mstan/segagenesisrecomp), [Sega CD](https://github.com/mstan/segacdrecomp) and 32X
- [**MIPS**](https://github.com/RetroPortingToolKit/mips-recomp-core): [PlayStation](https://github.com/RetroPortingToolKit/psxrecomp), [PSP](https://github.com/mstan/pspllr) and [ZN-2](https://github.com/mstan/zn2llr)
- [**ARM**](https://github.com/RetroPortingToolKit/arm-recomp-core): [Game Boy Advance](https://github.com/mstan/gbarecomp), [DS](https://github.com/RetroPortingToolKit/ndsrecomp), [Wii](https://github.com/mstan/wiillr), 3DS and 3DO
- [**SH-2**](https://github.com/RetroPortingToolKit/sh2-recomp-core): [Saturn](https://github.com/mstan/saturnllr) and 32X
- [**PowerPC**](https://github.com/RetroPortingToolKit/powerpc-recomp-core): GameCube, [Wii](https://github.com/mstan/wiillr) and Wii U
- [**GameCube/Wii hardware**](https://github.com/RetroPortingToolKit/gc-wii-core): GameCube and [Wii](https://github.com/mstan/wiillr). Graphics and everything else those two need, drawn natively on your GPU.
- [**GameCube/Wii audio chip**](https://github.com/RetroPortingToolKit/gc-dsp-core): GameCube and [Wii](https://github.com/mstan/wiillr)

## What it looks like in practice

Every game runs on a recompiler, and every recompiler picks the cores it needs. On the cards below, blue is a feature core, orange is a processor or chip, and gray is something that already lives in RetroPortingToolKit.

![NES and SNES: the same feature cores, no processor in common.](./cards-nes-snes.webp)

![The Master System and the Genesis share a Z80 and a sound chip, so they now run the exact same code for both.](./cards-sms-genesis.webp)

![Sega CD builds on the Genesis and adds Discs. The CD-i shares its 68000.](./cards-segacd-cdi.webp)

![The Game Boy Advance and the DS both run ARM, so they share one core.](./cards-gba-nds.webp)

![Two very different consoles, one disc reader.](./cards-psx-xbox.webp)

Saturn and Wii also are making uses of these cores; but I don't have any good screenshots since given that they're still early.

## What about unreleased ecosystems?

This abstraction work took a fair amount of time, but was with the intent to slow down to speed up. Since having made these abstractions, standup is becoming increasingly faster. Wii, for example, was a relatively fast standup by being able to share so much with Gamecube, which I've had in development for some time.

For an idea of how this pays dividends moving forward:

- The Wii U will re-use the PowerPC core built for Gamecube and Wii
- The 3DS will share the same ARM code the 3DO uses
- The 32X is using the same SH-2 core that the Sega Saturn is using
- All of these systems are sharing the same saves, sound, controls, and other feature cores as necessary

## Where they'll live

These cores grew up under my personal GitHub while I was proving them out. Now that they're load bearing, I'm moving them over to [RetroPortingToolkit](https://github.com/RetroPortingToolKit). They'll join the family of recomp-ui, recomp-net and the rollback engine, which were already shared the same way. All the building blocks will live together.

If you'd like to follow along or start your own ecosystem, come say hi over at Retro AI Development (RAID) on Discord.

> **Update:** the move is done. All sixteen cores now live in the [RetroPortingToolKit organization](https://github.com/RetroPortingToolKit), and each one has its own page in the [shared cores docs](/docs/cores).
