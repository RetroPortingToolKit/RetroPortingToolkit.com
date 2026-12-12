---
title: "CD-i"
kicker: "SCC68070"
tags: ["System ROM recomp", "OS-9"]
featured: false
desc: "A research project for the Philips CD-i system software. The BIOS shell runs, and Hotel Mario is a playable research preview booted by the real BIOS."
year: "2026"
status: "Research"
maturity: "Tech demo"
availability: "Source only"
provenance: "core"
arch: "Philips SCC68070"
repo: "https://github.com/mstan/cdirecomp"
group: "Early platform work"
links:
  - { label: "cdirecomp on GitHub", href: "https://github.com/mstan/cdirecomp" }
verified: "2026-12-12"
updated: "2026-12-12"
cover: "./mascot-room.webp"
---

cdirecomp is CD-i research.

It focuses first on the Philips CD-i system software. That means the BIOS shell matters here before normal games do.

You provide your own system ROM and disc dumps.

## What runs today

The recompiled CD-i system software boots into the player shell.

[Hotel Mario](/games/hotel-mario) is a research preview. The real recompiled CD-RTOS BIOS boots it, and you start it from the player shell. Earlier checks cleared Hotel 1, stages 1 to 3. Complete campaigns, every boss and ending, and restoring saved games are not verified yet.

## What CD-i ports can add

- Native desktop builds for the CD-i shell and future game projects.
- Mouse-driven pointer input.
- Modern window handling.
- Debugging tools for learning how CD-i software behaves.

## What to expect

Treat this as research, not a playable platform.

The important milestone today is that the system software can run. Commercial game support is still much earlier than that.
