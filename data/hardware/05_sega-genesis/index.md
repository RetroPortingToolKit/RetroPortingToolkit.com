---
title: "Sega Genesis"
kicker: "68000"
tags: ["Widescreen", "Clean-room runtime"]
featured: false
desc: "An alpha ecosystem for native Genesis ports, with public Sonic projects and opt-in widescreen work."
year: "2026"
status: "Playable alpha"
maturity: "Alpha"
availability: "Source only"
provenance: "core"
arch: "Motorola 68000"
repo: "https://github.com/mstan/segagenesisrecomp"
group: "Active platform ecosystems"
links:
  - { label: "segagenesisrecomp + Sonic the Hedgehog tech demo (1379.tech)", href: "https://1379.tech/segagenesisrecomp-sonic-the-hedgehog-tech-demo/" }
  - { label: "SegaGenesisRecomp Gets Game #2: Sonic the Hedgehog 2 (1379.tech)", href: "https://1379.tech/segagenesisrecomp-gets-game-2-sonic-the-hedgehog-2/" }
verified: "2026-08-18"
updated: "2026-12-12"
cover: "./mascot-room.webp"
---

SegaGenesisRecomp turns Genesis games into native apps.

The public work today is centered on Sonic games. That makes it a useful ecosystem, but it is still younger than the PlayStation and SNES work.

You provide your own cartridge dump.

## What runs today

Public projects include [Sonic the Hedgehog](/games/sonic-the-hedgehog), [Sonic the Hedgehog 2](/games/sonic-the-hedgehog-2), and [Sonic 3 & Knuckles](/games/sonic-3-and-knuckles).

Treat them as playable alpha projects. They are real ports, but each one still owns its own testing, bugs, and enhancement work.

The exact state still belongs on each game page. The platform page is here to explain the ecosystem.

The [Sega CD](/hardware/sega-cd) recompiler is built on top of this one, the same way the Sega CD plugged into a Genesis. [Sonic CD](/games/sonic-cd) is its first game.

## What Genesis ports can add

- Widescreen that opens the view instead of stretching the image.
- Gamepad-friendly native runners.
- Netplay experiments where the project chooses to support them.
- Display and audio options around the original game.
- Game-specific quality-of-life features.

## What to expect

SegaGenesisRecomp has useful public results, but it is not a finished whole-console solution.

The Genesis also has a sound CPU, timing behavior, mappers, and game-specific tricks that still need care. A Sonic port working well does not automatically mean every Genesis game is ready.
