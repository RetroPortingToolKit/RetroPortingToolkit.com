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
heroVideos:
  - src: "./ridge-racer-forever-showcase.mp4"
    caption: "Ridge Racer Forever: Ridge Racer, Rave Racer, Revolution, Rage Racer, and Type 4."
  - src: "./wipeout-forever-showcase.mp4"
    caption: "WipEout Forever: WipEout, XL / 2097, WipEout 64, WipEout 3, Pure, and Pulse."
---

If you played games in the mid-1990s, two racing series defined what 3D consoles felt like.

On one side was Namco's **Ridge Racer**: blue skies, coastal tunnels, upbeat jazz and techno, and throwing a car sideways around a hairpin at 200 km/h. On the other was Psygnosis's **WipEout**: razor-sharp anti-gravity ships, airbrakes, Designers Republic typography, and electronic beats echoing through rain-soaked circuits.

After shipping [F-Zero Forever](/blog/f-zero-forever) and [Ridge Racer Type 4 Modernized](https://github.com/RidgeRacerForever/RidgeRacerType4Modernized), which I built earlier using psxrecomp, we wanted to push that same ambition onto the [PlayStation](/hardware/playstation) era's two defining racers. Not a frontend launcher, and not a thin wrapper around someone else's ports. We wanted two complete, modern racing engines built from the ground up to unify each series: point one app at your own discs and ROMs, keep every game's authentic handling intact, and bring all eleven classics up to the same modern visual, multiplayer, and campaign bar.

Between the two projects, that turned into **over 140,000 lines of original code** across Rust, C/C++, GDScript, Python, and custom GPU shaders, backed by more than 130 automated tests and relentless frame-by-frame visual checks against original hardware.

Today we are sharing a first look at **Ridge Racer Forever** and **WipEout Forever**.

## Ridge Racer Forever

Ridge Racer Forever brings **five classic Ridge Racer titles** into one native Godot 4.7 app (~84,500 lines of original code across runtime, importers, native bridges, shaders, and 116 test suites):

- **Ridge Racer** (PS1, 1994)
- **Rave Racer** (Namco System 22 arcade, July 1995)
- **Ridge Racer Revolution** (PS1, December 1995)
- **Rage Racer** (PS1, 1996)
- **Ridge Racer Type 4** (PS1, 1998)

If you also own the Ridge Racer and Ridge Racer 2 arcade ROM sets, you can register them to pull their soundtracks straight into the shared music player.

A player can feel a difference in drift timing before they can explain it, so we refused to flatten five distinct games into one generic driving model. Every game keeps its real handling, rivals, and race rules: the snappy arcade slide of original Ridge Racer, the high-speed arcade pace of Rave Racer, the uphill gear holds of Revolution, the heavy bite of Rage Racer, and the drift versus grip split of Type 4.

Around those five games, we built one cohesive modern package from scratch:

- **World Tour and Championship Cups:** an 8-tier, 78-event cross-game World Tour weaving all five titles together across 10 objective types (Podium, Pursuit, Boss duels, Drift Chain, Speed Blitz, Clean Run, Negative Split, and Elimination), plus 6 multi-game Championship Cups and every title's classic progression ladder.
- **Multiplayer and rewind:** 1 to 4 player local split screen (including full multi-seat HUD reconstruction for Rage Racer and Type 4), 2 to 4 machine online rollback and relay netplay, and solo rewind when you miss an apex.
- **Modern controls and soundtrack:** analog throttle and brake triggers, a smooth quantization-proof chase camera plus 360-degree right-stick look, widescreen and ultrawide framing, Rage Racer and R4 Garages, and a cross-game jukebox importing CD audio, PS1 XA streams, and arcade music directly from your discs.

## WipEout Forever

WipEout Forever unites **all six pre-Omega Collection WipEout titles** inside a completely clean-room, MIT-licensed Rust and Godot 4.7 engine we wrote from scratch (~56,300 lines of original code, including over 35,000 lines of Rust across a 10-crate workspace):

- **WipEout** (1995)
- **WipEout XL / 2097** (1996)
- **WipEout 64** (1998)
- **WipEout 3 & Special Edition** (1999 / 2000)
- **WipEout Pure** (2005)
- **WipEout Pulse** (2007)

Every era keeps its true handling instead of sharing one generic ship: original WipEout's pitch-sensitive nose and unforgiving dead-stop walls, XL/2097's fast wall-scraping carve, WipEout 64's analog suspension, WipEout 3's planted F7200 grip and Hyperthrust, and Pure and Pulse's rigid-body hover physics with double-tap sideshifts, airborne barrel rolls, mag-strips, and weapon absorb.

Everything lives inside a Fury-inspired 3D Grid menu we built from the ground up, complete with a real-time 16,384-particle 3D ship backdrop:

- **87-event campaign and full modes:** Campaign across 9 objective types, Single Race, Time Trial with translucent ghosts, Eliminator, and a live music-reactive **Zone Mode** (driven by real-time soundtrack audio analysis) that works across all six games.
- **Universal multi-edition media engine:** drop in your PS1, PC, N64, or PSP discs and ROMs (plus Sega Saturn and PC releases for extra soundtracks, and PSP `.at3` music) and race to any track from your own collection.
- **Split screen, online, and rewind:** 1 to 4 player local split screen, our own clean-room UDP rollback and relay netplay engine, solo rewind, and remappable controls with PlayStation, Xbox, Nintendo, and keyboard prompts.

## What we actually built under the hood

Getting old games running natively is only step one. Turning eleven different 1990s and 2000s engines across PS1, N64, PSP, PC, and arcade boards into two cohesive modern games took serious engine work across simulation, asset pipelines, and real-time rendering.

### Native bridges, binary parsers, and verified physics

In **Ridge Racer Forever**, we did not just shell out to standalone executables. For **Ridge Racer**, **Rave Racer**, and **Ridge Racer Revolution**, we wrote over 21,000 lines of clean-room Python importers and runtime engines from scratch. They unpack original PS1 discs and Namco System 22 arcade ROMs directly on your machine (decoding planar-Z quad geometry, mid-course VRAM bank streaming, terrain occlusion, Q12 normals, SPU VAB audio, and C352 arcade sound) and drive each title with faithful handling verified against retail tables and frame-by-frame 68020 arcade CPU traces.

For **Rage Racer** and **Ridge Racer Type 4**, we wrote a custom C/C++ GDExtension host and 27 surgical native patches over the compiled decompilations so both games run as embedded native libraries inside Godot. Our scene bridge intercepts each game's PlayStation geometry ordering tables, lighting matrices, fog, rear-view mirrors, off-screen shadow casters, PGXP transparency effects, and per-seat HUD draw packets every frame, turning 1990s PlayStation renderers into live 3D worlds without altering a single line of original race physics.

In **WipEout Forever**, we built the entire multi-console engine from scratch in Rust: a universal disc and ROM virtual filesystem (`wo-media`) with content-signature detection across PS1, Saturn, PC/eXoDOS, N64, and PSP; clean-room binary parsers (`wo-formats`) for Psygnosis LZSS/CMP archives, TIM textures with 15-bit to 24-bit color debanding, WipEout 64 and WipEout 3 packs, and PSP VEXX containers; two deterministic Rust simulation cores (`wo-core-psx` and `wo-core-oag`); a custom UDP rollback netcode crate (`wo-net`); and a procedural anti-gravity audio engine alongside authentic disc SFX extraction.

### Our own real-time ray tracing, GI, PBR, and geometry stack

PlayStation 1 racers had flat vertex lighting and painted-on shadows. Simply bumping the resolution makes 1995 geometry look bare and plastic. Rather than bolting on generic post-processing, we engineered a full Godot 4.7 Forward+ rendering stack across both projects to bring classic art into the modern era without breaking its identity:

- **Real-time GPU ray tracing (BVH):** we wrote our own GPU ray tracers from scratch. When a track loads, the engine builds a **BVH** (Bounding Volume Hierarchy, a fast 3D tree structure that lets your graphics card trace light rays without checking every triangle on the track). That drives soft real-time sun shadows, accurate grounded car and ship shadows, 4-ray contact shadows tucked into track creases, and true world reflections on car windows, ship canopies, wet puddles, architectural skyscrapers, and glass tunnels.
- **Multi-bounce Global Illumination (GI):** we built parallel multi-threaded radiosity bakers (8-bounce chromatic GI in Ridge Racer Forever, 4-bounce emissive SAH-BVH GI in WipEout Forever, cached locally on disk so tracks open immediately without freezing). Red barriers, cliffs, glowing tunnel signs, and neon arches bounce real colored light onto the track and onto passing vehicles.
- **Per-texture PBR material synthesis:** **PBR** (Physically Based Rendering) controls how different surfaces react to light. Instead of smearing uniform shine across old textures, we wrote clean-room local PBR synthesizers (CUDA-accelerated in Ridge Racer Forever, multi-threaded Rust at load time in WipEout Forever) that generate normal, roughness, metallic, cavity, and clearcoat maps straight from your game's own textures while protecting flat logos and sponsor text. Asphalt stays dry and rough, rubber tires stay matte, steel guardrails catch grazing light, and glass reflects the sky.
- **Curved vehicle smoothing, volumetric light, and clean filtering:** we wrote clean-room 4x curved **PN-triangle** mesh refiners in both engines to gently smooth jagged 1995 car fenders and ship hulls while keeping sharp creases intact. We added per-quad UV clamping and clamped bicubic and anisotropic filtering to stop PS1 texture shimmer and atlas seam cracks without blurring pixel art, plus depth-occluded single-scattering Mie volumetric air compute shaders in WipEout Forever (and underway in Ridge Racer Forever) for real glowing shafts in tunnels and around trackside lamps.
- **Instant Classic toggle:** if you want pure 1995 pixels and classic lighting, one button switches straight back.

Both engines also support native **MetalFX** and **FSR 2** upscaling, optional local HD texture upscaling tools that run strictly on your own PC, and clean-room Windows RTX upscaling hooks in WipEout Forever.

## Your own discs, zero retail data shipped

Neither Ridge Racer Forever nor WipEout Forever distributes any copyrighted game code, ROMs, disc images, models, textures, or music. Everything is loaded or imported locally on your own computer from the copies you already own, guarded by automated leakage checks in both repositories.

Ridge Racer Forever runs natively on Windows and Apple Silicon macOS. WipEout Forever runs natively on Windows, Apple Silicon macOS, and Linux.

## Credit to the preservation community

While both engines, renderers, importers, campaigns, and multiplayer layers are our own work, faithful behavior starts with understanding the original binaries. We are grateful to the reverse engineers and preservationists whose open-source decompilations and format documentation gave us accurate references to check against: **rr-decomp**, **namco2x-decompile-custom**, **Revolution Recomp**, **rage-racer-pc**, **ridge-racer-type-4-pc**, **wipeout-rewrite**, **wo4k**, **OpenAntiGrav**, and Retro Porting Toolkit's own **recomp-net**.

## What comes next

Both projects are still in active polish. We are finishing visual checks against original hardware, refining lighting and textures across tracks, and putting both builds through more real playtesting before opening the repositories and public releases.

If you grew up chasing the black Devil car on Seaside Route 765 or scraping the walls of Talon's Reach at Phantom speed, come hang out in the [Retro Porting Toolkit Discord](https://discord.gg/Jn6ZgtC85u) to follow progress and tell us which tracks you want to see next.

*Ridge Racer is a trademark of Bandai Namco Entertainment. WipEout is a trademark of Sony Interactive Entertainment. No retail game files, ROMs, or assets are distributed with either project.*
