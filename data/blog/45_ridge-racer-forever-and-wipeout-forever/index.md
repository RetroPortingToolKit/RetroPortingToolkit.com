---
title: "Announcing Ridge Racer Forever and WipEout Forever"
authors: ["Shokunin"]
kicker: "Announcement"
tags: ["Ridge Racer", "WipEout", "PlayStation", "Announcement"]
featured: false
draft: true
desc: "Two modern racing engines uniting eleven classic Ridge Racer and WipEout games with original handling, unified campaigns, real-time ray tracing, 4-player split screen, and rollback netplay."
date: "2026-12-16"
layout: "article"
cover: "./cover.webp"
heroVideos:
  - src: "./ridge-racer-forever-showcase.mp4"
    caption: "Ridge Racer Forever: Ridge Racer, Rave Racer, Revolution, Rage Racer, and Type 4."
  - src: "./wipeout-forever-showcase.mp4"
    caption: "WipEout Forever: WipEout, XL / 2097, WipEout 64, WipEout 3, Pure, and Pulse."
---

After shipping [F-Zero Forever](/blog/f-zero-forever) and [Ridge Racer Type 4 Modernized](https://github.com/RidgeRacerForever/RidgeRacerType4Modernized) (my earlier static recompilation built with `psxrecomp`), I wanted to push the same idea further on the two [PlayStation](/hardware/playstation) racing series I love most: **Ridge Racer** and **WipEout**.

I did not want a launcher wrapping a pile of separate ports, and I did not want an emulator frontend. I wanted one cohesive modern game for each series. Open one app, pick a mode or jump into a unified campaign across every era, race in 4-player split screen or online, and keep every single original game's real handling intact.

Working with AI coding agents across Rust, C/C++, GDScript, Python, and custom GPU shaders, we built over **140,000 lines of original code** between the two projects, backed by more than 130 automated tests and frame-by-frame visual checks against original hardware. I directed the architecture, game design, controls, campaigns, and visual QA while agents did the heavy lifting on the low-level engine plumbing, parsers, and shaders.

Both projects are still in active polish before public release, but they are far enough along to show properly.

## Ridge Racer Forever

Ridge Racer Forever puts five classics into one native Godot 4.7 engine: **Ridge Racer** (PS1, 1994), **Rave Racer** (Namco System 22 arcade, July 1995), **Ridge Racer Revolution** (PS1, December 1995), **Rage Racer** (PS1, 1996), and **Ridge Racer Type 4** (PS1, 1998). You can also register the Ridge Racer and Ridge Racer 2 arcade ROM sets to pull their music into the shared soundtrack jukebox.

A player feels a change in drift timing long before they can explain it, so I refused to flatten five different games into one generic physics model. Every title runs its own handling, rivals, and race rules.

Original **Ridge Racer** (1994) keeps its snappy arcade slide on Seaside Route 765, its countdown checkpoints, reverse courses, the 13th Racing Devil duel, and even the playable Galaga loading bonus.

![Ridge Racer (PS1, 1994) running in Ridge Racer Forever with real-time ray-traced shadows, smoked glass reflections, and smooth modern lighting.](./rrf-rr1.mp4)

**Rave Racer** (July 1995) brings Namco's System 22 arcade powerhouse out of MAME with its high-speed arcade pacing, City and Mountain circuits, elevated overpasses, and original C352 arcade sound.

![Rave Racer (System 22 arcade, July 1995) tearing under the City highway overpass with real-time ray tracing.](./rrf-raverace.mp4)

**Ridge Racer Revolution** (December 1995) keeps its uphill automatic gear holds, live top-center rear-view mirror, day-to-sunset-to-night lighting shifts, all five courses, and boss time trials against White Angel and 13th Racing.

![Ridge Racer Revolution (PS1, December 1995) diving through the lit tunnel with its live rear-view mirror and exiting onto the sunlit coast.](./rrf-rrrev.mp4)

**Rage Racer** (1996) keeps its heavier grip, steeper climbs, credit-earned Grand Prix classes, Extra Grand Prix, and full garage progression, with off-screen buildings casting real shadows onto the track.

![Rage Racer (PS1, 1996) blasting down Mythical Coast into the illuminated tunnel.](./rrf-rage.mp4)

**Ridge Racer Type 4** (1998) keeps its drift versus grip split, all four racing teams, full Grand Prix progression, garage unlocks, and both NTSC and PAL dialogue and HUD layouts.

![Ridge Racer Type 4 (PS1, 1998) running Helter Skelter in the Mappy #83 car with ray-traced reflections and global illumination.](./rrf-r4.mp4)

### World Tour, Championship Cups, and new modes

A collection only feels like a real game when its menu and progression give you a reason to jump between eras. Instead of dumping everything into a flat track list, I designed a cross-game **World Tour**: 8 tiers and 78 events laid out on a connected hex board from *Coastal Heat* to *Forever Masters*. Every tier mixes all five titles, tracks Gold, Silver, and Bronze medals, and scales unlock gates automatically if you only have some of the games installed. Classic per-game ladders are still one click away.

![The cross-game World Tour hex board mixing all five Ridge Racer eras with medal targets and tier unlocks.](./rrf-world-tour.webp)

Alongside World Tour, there are **6 cross-game Championship Cups** (*Coastal Grand Prix*, *Mountain & Tunnel Cup*, *Twilight Drift Series*, *High-Speed Express Cup*, *Reverse & Extra Trophy*, and the 5-round *Forever World Championship*). Points carry across multi-game rounds against persistent rival teams like R.T. Solvalou, Pac Racing Club, and Dig Racing Team.

![Six cross-game Championship Cups linking tracks from 1994 through 1998 into multi-round points series.](./rrf-cups.webp)

To keep events varied across the board, I added **10 live objective disciplines** across all five games: Podium, Pursuit, Win, Boss duels, Hot Lap, Negative Split, Clean Run, Drift Chain, Speed Blitz, and lap-boundary Elimination Knockout. Elimination, Drift Challenge, and Speed Blitz are also playable standalone on every track, with a compact live HUD bar clear of each game's original gauges and rear-view mirror.

![In-race Drift Chain objective bar running live in Ridge Racer without covering the original HUD.](./rrf-drift-challenge.webp)

### Modern controls, rewind, and 4-player multiplayer

Every game gets analog throttle and brake triggers, a smooth chase camera without PS1 integer jitter, a full right-stick 360-degree look-around camera, and instant hold-to-rewind in solo races so you can retry a missed hairpin without restarting the whole event.

![Right-stick camera orbit and instant hold-to-rewind running live in Ridge Racer Revolution.](./rrf-rewind-camera.mp4)

Every title also supports **1 to 4 player local split screen** (including full multi-seat HUD reconstruction for Rage Racer and Type 4) and **2 to 4 machine online multiplayer** with rollback and relay netcode powered by `recomp-net`.

![Four-player local split screen running live across Ridge Racer Revolution and Ridge Racer Type 4.](./rrf-4p-split.mp4)

## WipEout Forever

WipEout Forever unites all six pre-Omega Collection titles inside a clean-room MIT-licensed Rust and Godot 4.7 engine: **WipEout** (1995), **WipEout XL / 2097** (1996), **WipEout 64** (1998), **WipEout 3 & Special Edition** (1999 / 2000), **WipEout Pure** (2005), and **WipEout Pulse** (2007).

Just like Ridge Racer, every era of WipEout flies differently, and WipEout Forever keeps each generation's real handling instead of forcing one ship model across the whole series.

Original **WipEout** (1995) keeps its heavy pitch-sensitive nose and unforgiving dead-stop wall collisions on classic circuits like Altima VII.

![WipEout (1995) flying through Altima VII with real-time ray-traced shadows, curved ship smoothing, and modern atmospheric lighting.](./wo-1995.mp4)

**WipEout XL / 2097** (1996) keeps its fast wall-scraping carve across neon tunnels like Talon's Reach and snowy Himalayan canyons like Sagarmatha, with wet track reflections and volumetric tunnel light.

![WipEout XL / 2097 (1996) across Talon's Reach and Sagarmatha with multi-bounce GI and glowing tunnel lighting.](./wo-xl.mp4)

**WipEout 64** (1998) preserves its analog steering feel and firm hill-tracking suspension, paired with dedicated lighting profiles like polar auroras over Klies Bridge.

![WipEout 64 (1998) running Klies Bridge under a polar aurora sky with glowing track arches.](./wo-64.mp4)

**WipEout 3 & Special Edition** (1999 / 2000) keeps its planted F7200 grip, sharp airbrakes, and Hyperthrust across the full Special Edition track roster including Classic and Prototype circuits. We are also actively integrating the native `ship3out` core to push WipEout 3: Special Edition fidelity even further.

![WipEout 3 Special Edition (1999 / 2000) gliding across Porto Kora at twilight.](./wo-3.mp4)

**WipEout Pure** (2005) and **WipEout Pulse** (2007) run full rigid-body anti-gravity physics with double-tap sideshifts, airborne barrel rolls, weapon absorb, vertical magnetic strips, and title-specific Pure versus Pulse missile physics and soft volumetric particles.

![WipEout Pure (2005) skimming across Vineta K with sunlit coastal reflections, underwater glass tunnels, and glowing beacons.](./wo-pure.mp4)

![WipEout Pulse (2007) climbing Talon's Junction's near-vertical glowing magnetic strip.](./wo-pulse.mp4)

Each game also gets its own era-accurate HUD layout and series typography powered by `NR74W/WipEout-Fonts` (`F5000`, `2097`, `Amalgama`, `F500 Ang-ular`, `FX300 Angular`, and `X2`) so switching eras immediately feels right on screen.

![Authentic per-game series typography and modern lighting on WipEout XL / 2097 (Talon's Reach, left) and WipEout Pure (Vineta K, right).](./wo-hud-fonts.webp)

### Fury Grid campaign, Ship Gallery, unlockable era themes, and Zone Mode

WipEout menus are half the identity of the series, so I wanted a front end that felt worthy of WipEout HD Fury. We built a standalone Grid front end backed by a real-time **16,384-particle 3D anti-gravity ship backdrop** that morphs between ship silhouettes natively on macOS, Windows, and Linux without external wallpaper software.

![The built-in 16,384-particle 3D ship backdrop powering WipEout Forever's Fury-inspired front end.](./wo-fury-backdrop.mp4)

Inside the Grid sits an **8-class, 87-event campaign** spanning all six games from *Ignition*, *Slipstream*, *Surge*, and *Overdrive* up through *Apex*, *Redline*, *Zenith*, and *Singularity*. Events rotate across **9 distinct objectives** (Podium, Pursuit, Pole Position, Eliminator, Speed Lap, Negative Split, Clean Line, Boost Run, and Zone Endurance), with an offline JSON Grid editor included if you want to customize or rebalance events yourself.

![WipEout Forever's live Fury Grid hex campaign board and 68-track cross-game Track Selection running with animated track flyovers.](./wo-grid-campaign.mp4)

Clearing campaign milestones also unlocks **5 era UI themes** (*Fury*, *1995*, *2097*, *Wip3out*, and *Pure*) that restyle the entire interface on the fly. You also get a **3D Disc-Rendered Ship Gallery** that pulls every team's real geometry straight off your discs so you can spin FEISAR, AG Systems, Auricom, Qirex, and Piranha from 1995 through 2007 side by side.

![Browsing the 3D Disc-Rendered Ship Gallery across 1995 to 2007 and switching live into the unlockable Wip3out Designer's Republic theme.](./wo-gallery-themes.mp4)

Outside the campaign, you have Single Race, Time Trial with translucent racing ghosts, Eliminator combat, and a **multi-edition soundtrack jukebox** that pulls lossless music from PS1 (US/EU/JP and Special Edition), Sega Saturn (including Cold Storage's Saturn-exclusive soundtracks), PC/eXoDOS, N64, and PSP `.at3` / PS2 editions so you can race any track with any owned edition's music.

One of my favorite additions is **Zone Mode across all six games**, not just Pure and Pulse. Thrust ramps up continuously past original speed ceilings as you survive higher speed classes, earlier titles get dedicated Zone shader palettes, and the visual pulse reacts live to the actual FFT audio spectrum of whatever soundtrack track is playing.

![Live soundtrack-reactive Zone Mode running in WipEout Forever.](./wo-zone.mp4)

Like Ridge Racer Forever, WipEout Forever supports **1 to 4 player local split screen** with per-seat joypad mapping, online multiplayer with a clean-room Rust UDP rollback and relay engine, solo rewind, and full controller remapping with PlayStation, Xbox, Nintendo, and keyboard prompts.

![Four-player local split screen running live in WipEout XL / 2097.](./wo-4p-split.webp)

### One button back to 1995

Modern lighting is the default, because I want these games to look the way they felt in your head thirty years ago. Still, if you want crisp, dry classic pixels without ray tracing or modern shading, a single toggle switches straight back to Classic mode in both engines (with `F2` in WipEout Forever cycling live between Classic Parity, WO4K Remaster, and Ultra RT).

![Side-by-side split on Altima VII: Classic 1995 lighting on the left versus Modern real-time ray tracing and multi-bounce GI on the right.](./wo-classic-vs-modern.webp)

## How they work under the hood

Neither project is an emulator wrapper, and neither is a thin shell glued over existing repos. Across both codebases, we built the engines, rendering stack, importers, campaigns, and multiplayer layers to a shared standard.

### Native cores, binary importers, and clean-room Rust

**Ridge Racer Forever (~84,500 lines, 116 test suites):** For Ridge Racer, Rave Racer, and Ridge Racer Revolution, we wrote over 21,000 lines of clean-room Python importers and runtime engines that unpack PS1 discs and System 22 arcade ROMs directly on your computer (decoding planar-Z quad geometry, mid-course VRAM streaming, Q12 normals, SPU VAB audio, and C352 arcade sound) and verify handling against retail tables and frame-by-frame 68020 arcade CPU traces. For Rage Racer and Ridge Racer Type 4, we wrote a custom C/C++ GDExtension host and 27 surgical native patches over the compiled decompilations so both games run as embedded native libraries inside Godot. Our scene bridge intercepts PlayStation ordering tables, lighting matrices, mirrors, fog, off-screen shadow casters, PGXP transparency effects, and per-seat HUD packets every frame without touching the original race physics.

**WipEout Forever (~56,300 lines, 35,000+ lines of clean-room MIT Rust across 10 crates):** The whole multi-console backend is original Rust inside a Godot 4.7 host. `wo-media` reads PS1, Saturn, PC/eXoDOS, N64, and PSP/PS2 images and verifies editions by content signature. `wo-formats` parses Psygnosis LZSS/CMP archives, TIM textures (with 15-bit to 24-bit color debanding), WipEout 64 and 3 packs, and PSP VEXX containers. `wo-core-psx` and `wo-core-oag` (with native `wo-core-ship3out` actively joining for WipEout 3: Special Edition) run deterministic per-title physics, combat, and Zone Mode, while `wo-net` handles UDP rollback and relay netplay and `wo-upscale` adds an optional clean-room Direct3D 12 bridge for NVIDIA DLSS 5 Neural Rendering on Windows RTX hardware (using a player-supplied runtime DLL with zero proprietary binaries shipped).

### Custom GPU ray tracing, GI, PBR, and curved geometry

PlayStation 1 racers used flat vertex lighting and painted shadows, so raising resolution alone makes 1995 geometry look bare. We engineered a custom Godot 4.7 Forward+ rendering stack across both engines:

- **Real-time GPU ray tracing (BVH):** at track load, each engine builds a **BVH** (Bounding Volume Hierarchy, a fast 3D tree that lets the graphics card trace light rays without checking every triangle on the course). That powers soft sun shadows, grounded vehicle shadows, 4-ray contact shadows in track creases, and real world reflections on car glass, ship canopies, wet puddles, skyscrapers, and glass tunnels.
- **Multi-bounce Global Illumination (GI):** parallel multi-threaded radiosity bakers (8-bounce chromatic GI in Ridge Racer Forever, 4-bounce emissive SAH-BVH GI in WipEout Forever, cached locally on disk so tracks open immediately) let red barriers, cliffs, glowing tunnel signs, and neon arches bounce colored light naturally onto the road and passing vehicles.
- **Per-texture PBR synthesis:** **PBR** (Physically Based Rendering) tells the shader how each material reacts to light. Instead of making everything look like wet plastic, our local PBR synthesizers (CUDA in Ridge Racer Forever, multi-threaded Rust at track load in WipEout Forever) generate normal, roughness, metallic, cavity, and clearcoat maps from your game's textures while keeping flat logos and sponsor text sharp. Asphalt stays dry and rough, tires stay matte, steel barriers catch grazing light, and windows reflect the sky.
- **Curved smoothing, volumetric air, and crisp filtering:** clean-room 4x curved **PN-triangle** mesh refiners smooth blocky 1995 car fenders and ship hulls while preserving sharp creases. Per-quad UV clamping and clamped bicubic/anisotropic filtering remove PS1 texture shimmer and seam cracks, and depth-occluded Mie volumetric air compute shaders give tunnels and trackside lamps real glowing light shafts. Both engines support native MetalFX and FSR 2 upscaling plus local HD texture upscaling tools, with WipEout Forever also packaging zero-Godot standalone builds for Windows, Apple Silicon macOS, and Linux.

Ridge Racer Forever targets Windows and Apple Silicon macOS; WipEout Forever targets Windows, Apple Silicon macOS, and Linux.

## Credit to the preservation scene

Even when you write the engines, renderers, importers, campaigns, and multiplayer layers yourself, faithful handling starts with understanding the original binaries. Huge respect to the reverse engineers and artists behind **rr-decomp**, **namco2x-decompile-custom**, **Revolution Recomp**, **rage-racer-pc**, **ridge-racer-type-4-pc**, **wipeout-rewrite**, **wo4k**, **ship3out**, **OpenAntiGrav**, **NR74W/WipEout-Fonts**, and Retro Porting Toolkit's **recomp-net**, whose research and open-source work made verifying behavior and authentic presentation against retail hardware possible.

## Follow along

Both projects are in final polish right now. I am still tightening lighting, textures, and edge-case visual checks against original footage before opening the repos and posting public builds.

If you want to follow progress, see more clips, or tell me which tracks and modes you want tested first, follow me on X at **[@tetrisgm](https://x.com/tetrisgm)** or ping me on Discord as **@tetrisgm** in the [Retro Porting Toolkit Discord](https://discord.gg/Jn6ZgtC85u).

*Ridge Racer is a trademark of Bandai Namco Entertainment. WipEout is a trademark of Sony Interactive Entertainment. Bring your own legally owned discs or ROMs; no retail game data or assets are distributed with either project.*
