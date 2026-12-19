---
title: "Announcing gcnllr: A universal GameCube recompiler"
authors: ["Matthew Stanley"]
kicker: "1379.tech"
tags: ["gcnllr", "GameCube", "Game Boy Advance", "gbarecomp", "Recompilation"]
featured: false
desc: "My first GameCube project was the boot screen. Now twelve games run, and Four Swords Adventures can link four native Game Boy Advance screens to the same overworld."
date: "2026-12-18"
venue: "1379.tech"
layout: "article"
cover: "./outset-island-wide.jpg"
repo: "https://github.com/mstan/gcnllr"
links:
  - { label: "Read the original on 1379.tech", href: "https://1379.tech/gcnllr-gamecube-playtest/" }
  - { label: "GameCube", href: "/hardware/gamecube" }
  - { label: "gcnllr on GitHub", href: "https://github.com/mstan/gcnllr" }
---

The GameCube was the first console that was actually mine. All the consoles before it belonged to my older siblings.

I’ve been working my way forward through the systems that meant something to me growing up. I wanted to do them in order, and I figured a few things would get easier along the way. AI models keep improving. More people are taking games apart and building native ports, too. By the time I got to the GameCube, I had a whole collection of projects I could learn from.

Today I’m making [gcnllr](https://github.com/mstan/gcnllr) public, along with the GameCube Menu and twelve games.

## Starting with the boot screen

I like to start at a low level. I want to understand what the console does when a game asks it to do something. Once I have that working, I can replace a slow piece with a faster native version and still have something to check it against when the next game comes along.

The first thing I got running was the GameCube BIOS.

![The GameCube Menu, my first project on gcnllr.](./gcnllr-bios.jpg)

You can [download the standalone GameCube Menu for Windows](https://github.com/mstan/gamecube-menu-recomp/releases/tag/v0.1.1). Open the launcher and point it at your own IPL, the small piece of firmware that runs the startup animation and menu.

That gave me a starting point for the games. Every time a new game uncovers a gap in the recompiler, I can fix it once for the games that follow.

## Four Swords, five screens

I was fascinated by the Game Boy Advance link cable as a kid. I rarely got to use it. Finding one cable was hard enough. For a four-player game of *The Legend of Zelda: Four Swords Adventures*, we’d have needed four cables, four handhelds and three friends willing to bring their gear over.

This was the game I most wanted to try. Everyone starts out on the same TV. Walk into a cave and your Link disappears from the TV and turns up on your Game Boy Advance. The other three players can keep exploring outside, follow you in or go somewhere else entirely.

![Four players at Lake Hylia with the overworld and all four Game Boy Advance screens visible.](./lake-hylia-five-screens.jpg)

That gave me a first for this project. I could put two recompiler ecosystems to work on the same game.

The GameCube runs PowerPC code. The little program it sends down the cable runs on an ARM processor. That program is already on the GameCube disc. I use [gbarecomp](https://github.com/mstan/gbarecomp) to translate the ARM code ahead of time, just as gcnllr does for the PowerPC code. A link adapter connects the two running programs.

You can resize all five windows independently. When the action moves indoors, you can enlarge one handheld view and keep the overworld in sight.

![A larger handheld view for the player inside, with the overworld still in sight.](./lake-hylia-inside.jpg)

The two systems also share the same netplay code. In the experimental netplay build, the host can let everyone see all five screens or give each player just the overworld and their own handheld.

Follow both lines to the input core in the diagram, then trace each system back to its own processor. Pick a console to see its games.

![Explore the nine cores shared by GameCube and Game Boy Advance.](/embeds/gamecube-gba.html)

## More than Four Swords

In *The Wind Waker*, I can call Tingle from the pier on Outset Island. Player 2 gets the Tingle Tuner map on the handheld and can follow Link while I keep moving on the main screen.

![The Tingle Tuner on Outset Island.](./outset-tingle-tuner.jpg)

In *Mega Man X: Command Mission*, the second screen becomes a Treasure Radar. After Chapter 3, select **Treasure Radar** in the camp menu. The game sends the program to the handheld, where you can watch for hidden items as you move. This feature was exclusive to the GameCube version.

![The Treasure Radar running alongside Command Mission.](./command-mission-linked-radar.jpg)

*Pokémon Colosseum* takes me back to Pokémon Stadium on the Nintendo 64. Supply a supported Game Boy Advance Pokémon game and its save for each handheld, and you can bring your own party into Colosseum.

![Game Boy Advance connections in Pokémon Colosseum.](./gcnllr-colosseum-linked.jpg)

## Twelve games in 21:9

![The GameCube showcase, including linked handhelds, multiplayer and the extra Melee fighters.](https://1379.tech/content/media/2026/12/gcnllr-gamecube-preview-3328c6fbda.mp4)

[Watch the GameCube preview in 21:9](https://1379.tech/content/media/2026/12/gcnllr-gamecube-preview-3328c6fbda.mp4) (1 minute, 39 seconds).

Each project below has its own screenshots, source code and setup notes.

- [Super Mario Sunshine](/games/super-mario-sunshine). Explore Delfino Airstrip in widescreen and put FLUDD to work on the first patch of goop.
- [Luigi’s Mansion](/games/luigis-mansion). Explore the mansion in widescreen, starting with the staircase and locked doors in the foyer.
- [Mega Man Network Transmission](/games/mega-man-network-transmission). Jump past enemies and fire the Mega Buster in a wide view of Den Area.
- [Pokémon Channel](/games/pokemon-channel). Watch TV with Pikachu and bring scanned e-Reader cards into Smeargle Paint.
- [Metroid Prime](/games/metroid-prime). See the frigate through Samus’s visor in ultrawide before landing on Tallon IV.
- [Metroid Prime 2: Echoes](/games/metroid-prime-2-echoes). Fight a split-screen match on Sidehopper Station or try separate views in experimental netplay.
- [Mario Kart: Double Dash!!](/games/mario-kart-double-dash). Link two GameCubes on one Windows PC for up to eight players in LAN mode.
- [Super Smash Bros. Melee](/games/super-smash-bros-melee). Pick Giga Bowser, Master Hand, Crazy Hand or the Wire Frames and fight on bonus stages.
- [Pokémon Colosseum](/games/pokemon-colosseum). Bring your own party from a supported Game Boy Advance Pokémon save into Colosseum.
- [Mega Man X: Command Mission](/games/mega-man-x-command-mission). Track hidden items with the GameCube version’s Treasure Radar on a linked handheld.
- [The Legend of Zelda: The Wind Waker](/games/the-wind-waker). Call Tingle from Outset Island and follow Link on a second screen.
- [The Legend of Zelda: Four Swords Adventures](/games/four-swords-adventures). Keep the overworld in view while four players explore caves and houses on their own screens.

## What’s next?

All twelve games boot and have run well in my spot checks. I haven’t played any of them through to the credits or finished testing netplay. I’m opening up the source now and holding back public game builds until we’ve had time to play through them.

If you’d like to help, build a game from source or [join RAID](https://discord.gg/Ad9BwSzctP) and ask for a playtest build. Tell me how far you got, where you last saved and what happened next.

For developers, the [Windows compiler](https://github.com/mstan/gcnllr/releases/tag/v0.1.0-preview.1) is available too. I welcome issues and pull requests on [gcnllr](https://github.com/mstan/gcnllr).

Thanks to everyone who helped make this project and this community possible!
