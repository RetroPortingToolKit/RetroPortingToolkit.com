---
title: "2026: Year in Review"
authors: ["Matthew Stanley"]
kicker: "1379.tech"
tags: ["Year in Review", "Recompilation", "RetroPortingToolKit"]
featured: false
desc: "From a one system prototype to a 19 system ecosystem in a year"
date: "2026-12-16"
venue: "1379.tech"
layout: "article"
cover: "./cover.webp"
draft: true
links:
  - { label: "Read the original on 1379.tech", href: "https://1379.tech/2026-year-in-review/" }
  - { label: "NES", href: "/hardware/nes" }
  - { label: "Super Nintendo", href: "/hardware/super-nintendo" }
  - { label: "Virtual Boy", href: "/hardware/virtual-boy" }
  - { label: "Game Boy and Game Boy Color", href: "/hardware/game-boy" }
  - { label: "Game Boy Advance", href: "/hardware/game-boy-advance" }
  - { label: "Nintendo DS", href: "/hardware/nintendo-ds" }
  - { label: "Wii", href: "/hardware/wii" }
  - { label: "Master System and Game Gear", href: "/hardware/master-system-game-gear" }
  - { label: "Sega Genesis", href: "/hardware/sega-genesis" }
  - { label: "Sega CD", href: "/hardware/sega-cd" }
  - { label: "Saturn", href: "/hardware/saturn" }
  - { label: "CD-i", href: "/hardware/cd-i" }
  - { label: "PlayStation", href: "/hardware/playstation" }
  - { label: "PSP", href: "/hardware/psp" }
  - { label: "Original Xbox", href: "/hardware/xbox" }
---

![Year in Review showcasing various projects across recompilers](https://www.youtube.com/watch?v=eHMwO_qdFm0)

![The Year in Review map: every system, the shared cores it uses, and its released titles.](/embeds/2026-year-in-review-map.html)

This past February marked my first Eureka moment of a recomp. I was able to get an NES title, Faxanadu, to barely run natively after spending weeks iterating with Opus 4.8. Not long after, I stood up a very basic Tomba! for Playstation.

Both booted and paly the game to an extent. They were very barebones though. What was exciting about them wasn't how they differentiated themselves from their faithful/emulated counterparts, but how they would, and the underlying ecosystems being built underneath them.

I work in software, and I'd done reverse engineering in other areas. But I'd never done static recompilation work. I understood the principles of it, but I never attempted to get into it myself because I understood just how much time it would take, and that was time I simply didn't have to give. But with the introduction of AI, it enabled so many new possibilities. I'd been trying to prove it every single model release since I got my hands on Claude Code in October of 2025 and first got access to Opus 4.5. 4.5 wasn't quite there, but as mentoined above, 4.8 was finally my breakthrough.

Ten months later, I have recompilers for over a dozen systems and a healthy pool of games I've stood up to prove and improve them. I put together a video to look back on all of it, and this is the written version: everything that's out, a few things that aren't yet, and a thank you to the people who made it possible.

## The year at a glance

- **February:** Tomba! boots on PC. psxrecomp is born.
- **March:** The NES gets its first release (Faxanadu), followed by the Genesis (Sonic the Hedgehog).
- **April:** Game Boy (Pokémon Red & Blue, Tetris) and SNES (Super Mario World).
- **May:** Virtual Boy (Mario's Tennis) and Game Boy Advance (The Minish Cap). The PlayStation recompiler is rebuilt.
- **June:** PlayStation's first public release (Tomba!), plus Master System and Game Gear (Sonic the Hedgehog, Sonic Blast).
- **July:** The shared launcher and the first shared CPU cores (68000, Z80) begin. Work starts on 3DS and Dreamcast.
- **August:** Nintendo DS (Metroid Prime Hunters). Netplay, rewind and save states, courtesy of TechnicallyComputers (CobaltCryptid). Retro Porting Toolkit is formed.
- **September:** Famicom Disk System (Super Mario Bros. 2).
- **October:** Sega CD (Sonic CD) and Xbox (Blinx and Jet Set Radio Future). Mega Man X, X4 and X5 get co-op and netplay. Work starts on GameCube.
- **November:** The busiest month yet: CD-i (Hotel Mario), PSP (Maverick Hunter X), Wii (Wii Menu), Saturn (Sonic R) and the ZN-2 arcade board (Tetris The Grand Master). The consoles' own menus boot natively too: PlayStation BIOS, DS Menu, Xbox Dashboard and CD-i. Work starts on 3DO, 32X, Xbox 360, Wii U and Vita. Every recompiler gets a lot faster.
- **December:** Shared cores for saves, input, audio, mods and more, so every system benefits from every fix. The PSP's XMB joins the menus.

## The showcase

Here's every system, and a couple showcases for each. Anything marked *coming soon* doesn't have a public release yet.

## Nintendo

### NES / Famicom

NES and Playstation were the two first target systems I took to stood up. While it seems counter intuitive to choose these two, NES was chosen due to being an 8-bit system, which I was hopeful would make it more approachable as an early project. I contrasted it with Playstation because it was MIPS, which allegedly would also be easy due to the architecture's ability to be statically analyzed.

NES's relative simplicity in architecture did help, but it also had a lot of footguns, particularly around its mappers. To date, it likely has my largest title deapth, in part due to the simplicity of the games themselves.

![Super Mario Bros.](./nes-smb.webp)

![The Legend of Zelda](./nes-zelda.webp)

![Mega Man 2](./nes-mm2-nes.webp)

![Super Mario Bros. 2 (coming soon)](./nes-smb2-usa.webp)

![Monster Party](./nes-monster-party.webp)

Recompiler: [nesrecomp](https://github.com/mstan/nesrecomp)

### Super Nintendo

Super Mario World was the first. Since then: F-Zero with all sorts of visual enhancements and the introduction of multiplpayer, Mega Man X with a playable Zero and co-op, and Gundam Wing: Endless Duel translated into eleven languages without touching the ROM with much, much more not shown here.

![F-Zero Forever](./snes-fzero.webp)

![Mega Man X](./snes-mmx.webp)

![Gundam Wing: Endless Duel](./snes-gundam-endless-duel.webp)

![Super Mario Kart (coming soon)](./snes-smk.webp)

![Yoshi's Island (coming soon)](./snes-yoshis-island.webp)

Recompiler: [snesrecomp](https://github.com/RetroPortingToolKit/snesrecomp)

### Virtual Boy

Virtualboy was one of my earlier ecosystems. I wasn't sure what to expect, but fortunately, it was a very easy standup given it's simple graphics. Because we are decoupling from the original hardware constraints too, it also meant a lot more opportunity for enhancements. Most importantly: color!

It has few titles to work with, but a lot to be done to them. shown below are four titles, all colorized. In the top left is Zero Racers, a previously unreleased title, working in both color and now multiplayer.

![Zero Racers](./vb-zero-racers.webp)

![Mario's Tennis](./vb-marios-tennis.webp)

![SD Gundam: Dimension War (translated)](./vb-sd-gundam-vb.webp)

![Virtual Boy Wario Land (coming soon)](./vb-wario-land-vb.webp)

Recompiler: [vbrecomp](https://github.com/mstan/vbrecomp)

### Game Boy / Game Boy Color

DX colorization, widescreen, and a Pokémon Yellow with all 251 Pokémon.

![Super Mario Land 2 DX](./gb-sml2.webp)

![Mega Man I-V in DX color (coming soon)](./gb-megaman-gb.webp)

![Pokémon Yellow Extended](./gb-pokemon-yellow.webp)

![Zelda: Oracle of Ages (coming soon)](./gb-oracles.webp)

Recompiler: [gbcllr](https://github.com/mstan/gbcllr)

### Game Boy Advance

Gameboy Advance was one of the ecosystems that got the most benefit from being recompiled, in my opinion. The most meaningful enhancement was by far adding widescreen, especially to titles like the Megaman Zero series that suffered notoriously for "jump scares" in such a cramped resolution.

![The Minish Cap](./gba-minish-cap.webp)

![Pokémon Emerald](./gba-emerald.webp)

![Mario Kart: Super Circuit](./gba-mksc.webp)

![Mega Man Zero 4 (coming soon)](./gba-mmz4.webp)

Recompiler: [gbarecomp](https://github.com/mstan/gbarecomp)

### Nintendo DS

Two screens, now arranged however you like, with a widescreen top screen.

![Metroid Prime Hunters](./nds-mph.webp)

![Mario Kart DS (coming soon)](./nds-mkds.webp)

![Super Mario 64 DS](./nds-sm64ds.webp)

Recompiler: [ndsrecomp](https://github.com/RetroPortingToolKit/ndsrecomp)

### GameCube

Still early, but Metroid Prime 2: Echoes is running, with split screen in the works.

![Metroid Prime 2: Echoes (coming soon)](./gcn-mp2-echoes.webp)

Recompiler: **gcnllr**

### Wii

The Wii Menu itself, with a widescreen channel grid, and Mega Man 9 with a Proto Man switch.

![Wii Menu](./wii-wii-menu.webp)

![Mega Man 9 (coming soon)](./wii-mm9.webp)

Recompiler: [wiillr](https://github.com/mstan/wiillr)

## Sega

### Master System / Game Gear

Sega's 8-bit side, rendered on the GPU at up to 16x.

![Sonic the Hedgehog (Master System)](./smsgg-sonic-sms.webp)

![Sonic Blast (Game Gear)](./smsgg-sonic-blast.webp)

Recompiler: [smsggrecomp](https://github.com/mstan/smsggrecomp)

### Genesis / Mega Drive

This ecosystem started out with the Sonic trilogy because Sonic, by far, is the most documented games for the system.

A lot of fun was had with the sonic games, including six player sonic 2 and a Knuckles & Knuckles.

Sonic has been the heart of this one: six-player split screen in Sonic 2, and a Knuckles & Knuckles mode in Sonic 3 that brings the meme to life.

![Sonic the Hedgehog 2](./genesis-sonic2.webp)

![Sonic 3 & Knuckles](./genesis-s3k.webp)

![Sonic the Hedgehog](./genesis-sonic1.webp)

![Rocket Knight Adventures](./genesis-rka.webp)

Recompiler: [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp)

### Sega CD

Sonic CD, booting through the real BIOS, in widescreen.

![Sonic CD](./segacd-sonic-cd.webp)

Recompiler: [segacdrecomp](https://github.com/mstan/segacdrecomp)

### 32X

Knuckles' Chaotix, playable from a cold boot through the campaign.

![Knuckles' Chaotix (coming soon)](./32x-chaotix.webp)

Recompiler: **32xllr**

### Saturn

Sonic R, with widescreen and supersampling.

![Sonic R](./saturn-sonic-r.webp)

Recompiler: [saturnllr](https://github.com/mstan/saturnllr)

### Dreamcast

Sonic Adventure. The Dreamcast original, recompiled, not the PC port.

![Sonic Adventure (coming soon)](./dreamcast-sonic-adventure.webp)

Recompiler: **dreamcastllr**

## And the rest

### 3DO

DOOM, running the original 3DO game code.

![DOOM (3DO) (coming soon)](./3do-doom-3do.webp)

Recompiler: **3dollr**

### Philips CD-i

Yes, Hotel Mario. Booting through the real CD-i operating system.

![Hotel Mario](./cdi-hotel-mario.webp)

Recompiler: [cdirecomp](https://github.com/mstan/cdirecomp)

### PlayStation

Where all of this began, with Tomba! back in February. It's still my most active ecosystem: X and Zero co-op in Mega Man X4 and X5, seamless loading in Tomba!, merged Vigilante 8 games, netplay, and a lot more.

![Mega Man X4](./psx-mmx4.webp)

![Tomba!](./psx-tomba.webp)

![Tomba! 2](./psx-tomba2.webp)

![Ape Escape](./psx-ape-escape.webp)

![Vigilante 8: 2nd Offense](./psx-v82.webp)

![Um Jammer Lammy](./psx-lammy.webp)

![Dragon Ball GT: Final Bout](./psx-dbgt.webp)

![Final Fantasy VII (community port)](./psx-ff7.webp)

![Mega Man X5](./psx-mmx5.webp)

Recompiler: [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp)

### PSP

Mega Man Maverick Hunter X, in widescreen and higher native internal resolution.

![Mega Man Maverick Hunter X](./psp-mmmhx.webp)

Recompiler: [pspllr](https://github.com/mstan/pspllr)

### Xbox

The newest public one. Blinx and Jet Set Radio Future, running natively and in widescreen.

![Blinx: The Time Sweeper](./xbox-blinx.webp)

![Jet Set Radio Future](./xbox-jsrf.webp)

Recompiler: [xboxllr](https://github.com/mstan/xboxllr)

## What's to come

A lot of what you saw above is marked *coming soon*, and getting those out the door is the plan. Some highlights:

- **Sonic Adventure** on Dreamcast, recompiled from the original.
- **Knuckles' Chaotix**, **DOOM (3DO)**, **Mario Kart DS** and **Metroid Prime 2: Echoes**.
- **Various Gamecube titles**, booting through the real GameCube startup and into their respective gameplay with resolution & widescreen visual enhancements.

Behind the scenes, the new [shared cores](https://1379.tech/recompiler-shared-cores/) mean the newer systems start with saves, controls, mods and the rest already done. This should reduce the amount of surface area to maintain and accelerate new system developments.

## Thank you

I started this initiative solo this year. I have interacted with *hundreds* of people, all excited to see this new world. I will apologize in advance because there is simply no way to recognize every single person by name, but I'm going to do my best.

### Special thanks

- **Thomu**, whose generous support made so much of this year's engine work possible, and who did extensive QA on various works
- **Emissary (JRickey)**, co-founder of Retro AI Development, for his supports and contributions to a number of early ecosystem cores
- **TechnicallyComputers**, developer of recomp-net, and support across psxrecomp and snesrecomp.
- **Alexbeav**, for outstanding QA on psxrecomp.
- **The Retro AI Development community**: every participant, every test, every idea.

### F-Zero Forever

- Project leads, QA and feedback: Worthy MF9, Fennor
- Product support and design: Shokunin
- QA and feedback: MatoLabu
- BS F-Zero Deluxe, with permission: GuyPerfect, Porthor, PowerPanda

### Testing and QA

- Mega Man X4 & X5 co-op: Thomu, Moro, JMOTZU
- Sonic 1, Sonic 2, Sonic 3 & Knuckles: thegabemaster
- Super Metroid: HoeMoe
- Tomba!: RaikouSRL
- Rocket Knight Adventures: l0ll0\_76

### Collaborators and community ports

- Gundam Wing: Endless Duel: TechnicallyComputers/CobaltCryptid
- Final Fantasy VII: TechnicallyComputers/CobaltCryptid
- SimCity (UrbanRecomp): blackerking
- Tombi! European release: michaelm-afk

### Mods, translations and references

- Monster Party Prototype Restoration: Cubivore10
- Saber Zero (Mega Man X): RaphaelAzev
- Gundam Wing translation data: Aeon Genesis, Max1323
- Mega Man X4 movie subtitles: acediez, Hondoori, El Retro Dan
- Mega Man X6 English retranslation: DuoDynamo
- Megaman X6 Tweaks: acediez
- Mario Kart: Super Circuit decompilation: jellees, Gericom, aplerdal, GolyBidoof
- Mario Kart: Super Circuit 60 FPS patch: antimattur
- Vigilante 8 reference: GTTeancum
- Sonic campaign and characters: sonsegajp (Sonic Anthology), Team Megamix
- A Link to the Past MSU-1: qwertymodo, Conn

### Built on the work of

- Disassembly and decompilation: pret, zeldaret, Sonic Retro, snesrev, IsoFrieze (SMWDisX), Aldo Nunez, Nostaljipi, H4v0c21, NESDev
- Emulation and references: LakeSnes (elzo-d), Snes9x, TriCNES (Chris Siebert), Mesen, melonDS, MphRead (NoneGiven), Dolphin, ares, xemu, OpenBIOS
- Xbox recompilation: sp00nznet, Phobos, NoRain, apexJCL, JuMatt

And so many more. This year has been shared with hundreds of people, far too many to list here.

If you'd like to be part of next year, come join us at [Retro AI Development (R.A.I.D.)](https://discord.gg/Ad9BwSzctP) on Discord, or check out [Retro Porting Toolkit](https://retroportingtoolkit.com).

**P.S.** I am looking for QA testers for a number of unreleased titles. If you're interested, please come join!
