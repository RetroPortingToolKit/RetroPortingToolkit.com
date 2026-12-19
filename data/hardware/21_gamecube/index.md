---
title: "GameCube"
kicker: "PowerPC"
tags: ["gcnllr", "GBA link", "Widescreen", "System menu"]
featured: false
desc: "Explore twelve native GameCube projects, the standalone GameCube Menu and Game Boy Advance link support in gcnllr."
year: "2026"
status: "Public preview"
maturity: "Experimental"
availability: "Public build"
provenance: "core"
arch: "IBM Gekko (PowerPC) + ATI Flipper"
repo: "https://github.com/mstan/gcnllr"
group: "Early platform work"
links:
  - { label: "GameCube Menu for Windows", href: "https://github.com/mstan/gamecube-menu-recomp/releases/tag/v0.1.1" }
  - { label: "gcnllr on GitHub", href: "https://github.com/mstan/gcnllr" }
  - { label: "Windows compiler", href: "https://github.com/mstan/gcnllr/releases/tag/v0.1.0-preview.1" }
  - { label: "Read the announcement", href: "/blog/announcing-gcnllr" }
verified: "2026-12-18"
updated: "2026-12-18"
cover: "./menu.jpg"
---

[gcnllr](https://github.com/mstan/gcnllr) is a shared recompiler for the Nintendo GameCube (GCN). It turns each supported game into its own native app. [Watch all twelve games in 21:9](https://1379.tech/content/media/2026/12/gcnllr-gamecube-preview-3328c6fbda.mp4) or [read the announcement](/blog/announcing-gcnllr).

## What can I try?

**GameCube Menu.** [Download the Windows app](https://github.com/mstan/gamecube-menu-recomp/releases/tag/v0.1.1), extract the ZIP and open **GameCube Menu.exe**. Select your own 2 MiB IPL file, the firmware that starts the console, and press **Play**.

![The standalone GameCube Menu running on Windows.](./menu.jpg)

**Games.** All twelve projects here boot and appear to run well in early checks. Full playthroughs and netplay still need testing. Each project has public source and uses your own matching disc image. Build it yourself or [join RAID](https://discord.gg/Ad9BwSzctP) to request a playtest build.

**Developer tools.** The [Windows compiler](https://github.com/mstan/gcnllr/releases/tag/v0.1.0-preview.1) translates a GameCube executable into C. Start with the [GameCube developer guide](/docs/platforms/gamecube) to see how a game project uses that code.

## Game Boy Advance link

In [Four Swords Adventures](/games/four-swords-adventures), the TV shows the overworld. Each player can enter a different room on a separate handheld screen. Resize any of the five views independently.

![Lake Hylia and the four linked handhelds.](./lake-hylia.jpg)

Try the [Tingle Tuner](/games/the-wind-waker), the [Treasure Radar](/games/mega-man-x-command-mission) or [battles with your own Pokémon team](/games/pokemon-colosseum) for three other ways to use the link.
