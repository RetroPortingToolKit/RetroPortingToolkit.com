---
title: "Sonic the Hedgehog"
kicker: "Sega Genesis"
tags: ["Widescreen"]
featured: false
desc: "SegaGenesisRecomp's first public game target, believed playable end to end with experimental widescreen work."
year: "2026"
status: "Playable alpha"
availability: "Public build"
provenance: "core"
platform: "sega-genesis"
repo: "https://github.com/mstan/SonicTheHedgehogRecomp"
group: "Sega Genesis"
links:
  - { label: "segagenesisrecomp + Sonic the Hedgehog tech demo (1379.tech)", href: "https://1379.tech/segagenesisrecomp-sonic-the-hedgehog-tech-demo/" }
verified: "2026-08-18"
updated: "2026-12-05"
added: "2026-03-25"
cover: "/data/blog/19_journey-with-ai-and-recompilation/SonicTheHedgehogRecomp_cJeXxJybYL.png"
release: "v1.2.5"
download: "https://github.com/mstan/SonicTheHedgehogRecomp/releases/tag/v1.2.5"
oses: ["windows"]
---

Sonic the Hedgehog was the first game brought up on [SegaGenesisRecomp](/hardware/sega-genesis).

It proved the basic path for the Genesis ecosystem: native PC code, a launcher, and enough framework coverage to run a real Genesis game.

![Green Hill Zone, running as a native build.](/previews/sonic-the-hedgehog.mp4)

## Playable status

Playable alpha. The game is believed playable end to end, but has not been fully tested. Expect some visual and audio bugs.

Windows builds are on the releases page, alongside experimental Linux and macOS builds. The game is built from a ROM dump you provide.

## What the recomp adds

Experimental 16:9 widescreen. The renderer draws extra columns on each side instead of stretching the original picture.

The launcher also offers intro skip, window scaling, volume control, and controller setup.


## Sources

- [segagenesisrecomp + Sonic the Hedgehog tech demo (1379.tech)](https://1379.tech/segagenesisrecomp-sonic-the-hedgehog-tech-demo/)
- [Project README and release notes (GitHub)](https://github.com/mstan/SonicTheHedgehogRecomp)
