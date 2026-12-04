---
title: "Super-Dodge-Ball-Recomp"
desc: "Super Dodge Ball (NES) static recompilation via NESRecomp — bring your own ROM"
kicker: "Community submission"
tags: ["Community"]
provenance: "community"
repo: "https://github.com/saftle/Super-Dodge-Ball-Recomp"
status: "Community submission"
platform: "nes"
links: [{"label":"Project on GitHub","href":"https://github.com/saftle/Super-Dodge-Ball-Recomp"}]
added: "2026-12-04"
updated: "2026-12-04"
submissionId: "da6839e94543f808"
draft: false
creator: {"github":"saftle","discord":"saftle"}
cover: "./submission-1.png"
---

Super Dodge Ball \(NES\) static recompilation via [NESRecomp](/hardware/nes) — bring your own ROM

## Project

Super Dodge Ball \(NES, 1989, Technōs Japan\) recompiled to native C and running on your PC. Also available as Nekketsu Koukou Dodgeball-bu \(Famicom, 1989\) — the Japanese original, same engine, same mods, its own release builds.

Both cartridges are fully playable start to finish — title, menus, team select, every round and the level-switch screens — throws land, damage numbers show, HUD and menus render. All enhancements are optional, off-by-default mods.

You bring the ROM. Nothing from the cartridge ships here.

All enhancements below are optional and off by default. With everything off, the build is byte-identical to the unmodded game.

Widescreen's margin originally ended where the nametable art suggested the world ended — by measuring how many tiles in from the edge repeated that edge column. That was right on the stadium by luck, because its end wall happens to be a uniform band. On the London course, whose edge column varies immediately, it collapsed to a one-tile floor and produced no bound at all — drawing past the court's own edge for a whole 4,355-frame played session, and only being caught because the backdrop there is a dark blue rather than black, so a scan for "not black" reports a full backdrop as content.

The bound was in the game's code the whole time: two immediate operands at the camera clamp, giving world columns 40 to 480. No per-level table, no measurement, and both ends of the evidence agreed with the disassembly rather than being fitted to it.

The art of an end wall is not a fact about the game's limits; the camera is.
