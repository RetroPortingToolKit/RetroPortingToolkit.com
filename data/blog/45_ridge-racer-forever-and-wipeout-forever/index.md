---
title: "Announcing Ridge Racer Forever and WipEout Forever"
authors: ["Shokunin"]
kicker: "Announcement"
tags: ["Ridge Racer", "WipEout", "PlayStation", "Announcement"]
featured: false
draft: true
desc: "Two sister projects uniting eleven classic Ridge Racer and WipEout games with original handling, real-time ray tracing, 4-player split screen, and rollback netplay."
date: "2026-12-16"
layout: "article"
cover: "./cover.webp"
---

If you played games in the mid-1990s, two racing series defined what 3D consoles felt like.

On one side was Namco's **Ridge Racer**: blue skies, coastal tunnels, upbeat jazz and techno, and throwing a car sideways around a hairpin at 200 km/h. On the other was Psygnosis's **WipEout**: razor-sharp anti-gravity ships, airbrakes, Designers Republic typography, and electronic beats echoing through rain-soaked circuits.

After shipping [F-Zero Forever](/blog/f-zero-forever), we wanted to push that same idea onto the [PlayStation](/hardware/playstation) era's two defining racers. Open one modern app for each series, point it at your own discs and ROMs, and race across the whole classic lineup with modern lighting, 4-player split screen, online play, and one shared campaign. Most importantly, keep every game's original feel intact.

Today we are sharing a first look at **Ridge Racer Forever** and **WipEout Forever**.

## Ridge Racer Forever

Ridge Racer Forever brings **five classic Ridge Racer titles** into a single Godot 4.7 app:

- **Ridge Racer** (PS1, 1994)
- **Ridge Racer Revolution** (PS1, 1995)
- **Rave Racer** (Namco System 22 arcade, 1995)
- **Rage Racer** (PS1, 1996)
- **Ridge Racer Type 4** (PS1, 1998)

If you also own the Ridge Racer and Ridge Racer 2 arcade ROM sets, you can register them to pull their soundtracks straight into the shared music player.

![Five Ridge Racer eras running in one engine: Rage Racer, Ridge Racer Type 4, Ridge Racer, Ridge Racer Revolution, and Rave Racer with real-time ray tracing and modern lighting.](./ridge-racer-forever-showcase.mp4)

A player can feel a difference in drift timing before they can explain it. Because of that, we refused to fake the driving with one generic car physics model. Every title keeps its own handling, rivals, and race rules. You still get the snappy arcade slide of original Ridge Racer, the uphill gear holds of Revolution, the heavy bite of Rage Racer, and the drift versus grip split of Type 4.

Around those five games sits one cohesive package:

- **World Tour and Championship Cups:** an 8-tier, 78-event cross-game World Tour weaves all five titles together across 10 disciplines (Podium, Pursuit, Boss duels, Drift Chain, Speed Blitz, Clean Run, Negative Split, and Elimination). You also get 6 multi-game Championship Cups and every title's classic ladder.
- **Multiplayer and rewind:** 1 to 4 player local split screen and online rollback netplay (built on Retro Porting Toolkit's `recomp-net`), plus solo rewind when you miss a hairpin.
- **Modern controls and soundtrack:** analog throttle and brake triggers, a full right-stick camera, widescreen and ultrawide views, R4 and Rage Garages, and a shared jukebox built from your own CD audio, XA streams, and arcade soundtracks.

## WipEout Forever

WipEout Forever unites **all six pre-Omega Collection WipEout titles** inside one clean-room Godot 4.7 and Rust engine:

- **WipEout** (1995)
- **WipEout XL / 2097** (1996)
- **WipEout 64** (1998)
- **WipEout 3 & Special Edition** (1999 / 2000)
- **WipEout Pure** (2005)
- **WipEout Pulse** (2007)

![All six pre-Omega WipEout games running in WipEout Forever: WipEout, WipEout XL / 2097, WipEout 64, WipEout 3, WipEout Pure, and WipEout Pulse.](./wipeout-forever-showcase.mp4)

WipEout fans know every game flew differently, and WipEout Forever keeps each era's physics separate. Original WipEout keeps its pitch-sensitive nose and unforgiving dead-stop walls. XL/2097 keeps its fast wall-scraping carve. WipEout 64 keeps its analog suspension. WipEout 3 keeps its planted F7200 grip and Hyperthrust. Pure and Pulse run rigid-body hover physics with double-tap sideshifts, airborne barrel rolls, mag-strips, and weapon absorb.

Everything runs from a Fury-inspired 3D particle-ship Grid menu:

- **87-event campaign and full modes:** Campaign across 9 objective types, Single Race, Time Trial with translucent ghosts, Eliminator, and a live music-reactive **Zone Mode** across all six games.
- **Multi-edition disc and music support:** drop in your PS1, PC, N64, or PSP files (plus Sega Saturn and PC releases for extra soundtracks, and PSP `.at3` audio) and race to any track from your own collection.
- **Split screen, online, and rewind:** 1 to 4 player local split screen, online rollback and relay multiplayer, solo rewind, and remappable controls with PlayStation, Xbox, Nintendo, and keyboard prompts.

## Under the hood, in plain English

Both projects look like modern remasters on top while keeping the classic simulation underneath. Here is what is actually doing the work.

### Original driving underneath

Neither project is an emulator wrapper, and neither guesses at the driving from scratch.

In **Ridge Racer Forever**, Rage Racer and Ridge Racer Type 4 run directly on native compiled decompilation libraries (`rage-racer-pc` and `ridge-racer-type-4-pc`) embedded inside Godot. The original C race code runs natively on your processor, while Godot handles the 3D rendering, modern cameras, and audio. Ridge Racer and Ridge Racer Revolution import tracks, cars, audio, and drivetrain tables straight from your PS1 discs and run faithful PS1 handling checked against decompilation and recompilation references. Rave Racer imports Namco System 22 geometry and C352 audio from your ROMs and verifies its driving frame-by-frame against original 68020 arcade CPU traces.

In **WipEout Forever**, the engine is clean-room MIT-licensed Rust inside a Godot 4.7 host. One Rust core (`wo-core-psx`) reads PS1, PC, and N64 track and ship formats and runs distinct per-game handling profiles. A second Rust core (`wo-core-oag`, built on `OpenAntiGrav` physics) runs PSP VEXX tracks and ships with rigid-body hover physics. In both projects, the simulation stays deterministic so rewind and rollback netplay stay in sync.

### Real-time ray tracing and multi-bounce light

PlayStation 1 racers used flat vertex lighting and painted-on shadows. Raising the resolution alone makes 1995 geometry look bare and plastic. Both projects share a clean-room Godot 4.7 Forward+ rendering stack built to respect the original art:

- **GPU ray tracing with a BVH:** when a track loads, the engine builds a **BVH** (Bounding Volume Hierarchy, a fast 3D tree that lets your graphics card trace light rays without testing every triangle on the track). That drives soft sun shadows, grounded car and ship shadows, contact shadows in track corners, and real world reflections on car windows, ship canopies, wet puddles, and glass tunnels.
- **Multi-bounce Global Illumination (GI):** light bounces around walls, tunnels, cliffs, and glowing signs instead of sitting in flat gray ambient fog. Both engines bake multi-bounce radiosity across CPU threads and cache it locally so tracks open fast, letting colored signs and tunnel walls bleed natural light onto the track and passing vehicles.
- **Per-texture PBR materials:** **PBR** (Physically Based Rendering) tells the renderer how each surface reacts to light. Instead of making everything shiny, both apps generate local normal, roughness, metallic, and cavity maps from your game's own textures. Asphalt stays dry and gritty, rubber tires stay matte, steel guardrails catch light at steep angles, and glass reflects the sky and scenery.
- **Curved smoothing and clean filtering:** optional curved **PN-triangle** subdivision smooths jagged 1995 vehicle curves while keeping sharp creases intact. Clamped bicubic and anisotropic filtering cleans up PS1 texture shimmer without seam bleed, and WipEout Forever adds depth-occluded volumetric light-in-the-air passes through tunnels and trackside lamps.
- **One-button Classic toggle:** if you want pure 1995 pixels and classic lighting, one press switches right back.

Both projects also support native **MetalFX** and **FSR 2** upscaling, optional local HD texture upscaling generated on your own PC, and clean-room Windows RTX hooks in WipEout Forever.

## Your own discs, zero retail data shipped

Just like every project on Retro Porting Toolkit, neither Ridge Racer Forever nor WipEout Forever ships any copyrighted game code, ROMs, discs, models, textures, or music. Everything loads or imports locally on your computer from the copies you already own.

Ridge Racer Forever runs natively on Windows and Apple Silicon macOS. WipEout Forever runs natively on Windows, Apple Silicon macOS, and Linux.

## Built on community preservation work

Projects like these only happen because reverse engineers spent years documenting these games carefully. Both builds stand on open-source research and reference projects across the scene, including **ridge-racer-type-4-pc**, **rage-racer-pc**, **rr-decomp**, **Revolution Recomp**, **namco2x-decompile-custom**, **wo4k**, **OpenAntiGrav**, **wipeout-rewrite**, and Retro Porting Toolkit's own **recomp-net**.

## What comes next

Both projects are still in active polish. We are doing more visual checks against original hardware, tightening lighting and textures across tracks, and running real playtests before opening the repositories and public releases.

If you grew up chasing the black Devil car on Seaside Route 765 or scraping the walls of Talon's Reach at Phantom speed, come hang out in the [Retro Porting Toolkit Discord](https://discord.gg/Jn6ZgtC85u) to follow along and tell us which tracks you want to see next.

*Ridge Racer is a trademark of Bandai Namco Entertainment. WipEout is a trademark of Sony Interactive Entertainment. No retail game files, ROMs, or assets are distributed with either project.*
