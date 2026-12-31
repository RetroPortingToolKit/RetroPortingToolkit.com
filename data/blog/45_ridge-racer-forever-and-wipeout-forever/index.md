---
title: Announcing Ridge Racer Forever and WipEout Forever (and a call for beta testers!)
authors:
  - Shokunin
kicker: Announcement
tags:
  - Ridge Racer
  - WipEout
  - PlayStation
  - Announcement
featured: false
desc: >-
  The definitive, future-proof Godot homage to eleven classic Ridge Racer and WipEout games: blended into two unified
  games with original handling, ray-traced visuals, Modernized controls and rewind, 4-player split screen, and online
  netplay. Coming soon.
date: '2026-12-16'
layout: article
cover: ./cover.webp
heroVideos:
  - src: ./ridge-racer-forever-showcase.mp4
    caption: 'Ridge Racer Forever: Ridge Racer, Rave Racer, Revolution, Rage Racer, and Type 4, as one megamix game.'
  - src: ./wipeout-forever-showcase.mp4
    caption: 'WipEout Forever: WipEout, XL / 2097, WipEout 64, WipEout 3, Pure, and Pulse as one megamix game.'
---

> **These projects are work in progress!** I could use some help beta testing them. Neither is ready to be released yet. Both are in active final polish ahead of public builds and source releases, so there are no download links today.

After shipping [F-Zero Forever](/blog/f-zero-forever) and [Ridge Racer Type 4 Modernized](https://github.com/RidgeRacerForever/RidgeRacerType4Modernized), I wanted to build the **definitive homage** to the two [PlayStation](/hardware/playstation) racing series I love most: **Ridge Racer** and **WipEout**.

These are **not** *Super Mario All-Stars* or *WipEout Omega Collection* style compilations that just slap separate ports behind a launcher menu. Each project **blends an entire series into a single game, remade inside the Godot engine**. Moving them into a modern engine does two things at once: it **future-proofs** 30-year-old classics on today's hardware with native performance, widescreen and ultrawide support, and every modern graphics upgrade we can give them (real-time ray tracing, global illumination, per-material shading, curved vehicle smoothing, and volumetric tunnel lighting), and it lets every track, vehicle, era, and soundtrack live inside one cohesive game. You can go straight from a 1994 course into a 1995 arcade track into a 1998 circuit inside the same cup or campaign grid, while every single title keeps its own real driving or flight physics underneath instead of being flattened into a generic clone.

All the gameplay QOL I did for [Ridge Racer Type 4 Modernized](https://github.com/RidgeRacerForever/RidgeRacerType4Modernized) carry forward across all 11 games:

- analog throttle and brake triggers

- smooth widescreen camera

- right-stick 360-degree look-around

- Forza-style rewind(!)

- 4-player local split screen, and online rollback multiplayer.

It is worth being clear about what actually went into this: **these are not existing recomps and decomps slapped together behind a launcher.** Each of those 11 games originally lived on different hardware (PS1, N64, PSP, and Namco System 22 arcade) with completely different renderers, asset formats, coordinate systems, cameras, audio pipelines, and input models. Gluing separate ports together just gives you 11 inconsistent windows.

Turning an entire series into one cohesive megamix game meant building over **140,000 lines of original code** across Godot 4.7, Rust, C/C++, Python, and custom GPU shaders (working with AI coding agents, backed by more than 130 automated tests and frame-by-frame visual checks against original hardware): direct disc and ROM importers, native bridge layers feeding into one shared ray-traced renderer, cross-era campaigns, shared modes that never existed in the originals, reconstructed multi-seat split-screen HUDs, Forza-style rewind, and online rollback netplay. I directed the architecture, game design, controls, campaigns, and visual QA while agents did the heavy lifting on the low-level engine plumbing, importers, and shaders.

## Ridge Racer Forever

Ridge Racer Forever blends five classics into a single Godot 4.7 game: **Ridge Racer** (PS1, 1994), **Rave Racer** (Namco System 22 arcade, July 1995), **Ridge Racer Revolution** (PS1, December 1995), **Rage Racer** (PS1, 1996), and **Ridge Racer Type 4** (PS1, 1998). You can also register the Ridge Racer and Ridge Racer 2 arcade ROM sets to pull their music into the shared soundtrack jukebox.

A player feels a change in drift timing long before they can explain it, so I refused to flatten five different games into one generic physics model. Every title runs its own handling, rivals, and race rules.

Original **Ridge Racer** (1994) keeps its snappy arcade slide on Seaside Route 765, its countdown checkpoints, reverse courses, the 13th Racing Devil duel, and even the playable Galaga loading bonus.

![Ridge Racer (PS1, 1994) running in Ridge Racer Forever with real-time ray-traced shadows, smoked glass reflections, and smooth modern lighting.](./rrf-rr1.mp4)

**Rave Racer** (July 1995) brings Namco's System 22 arcade powerhouse out of the arcade cabinet with its high-speed pacing, City and Mountain circuits, elevated overpasses, and original arcade sound.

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

Every gameplay quality-of-life upgrade from [Ridge Racer Type 4 Modernized](https://github.com/RidgeRacerForever/RidgeRacerType4Modernized) is ported across all five games: analog throttle and brake triggers, full widescreen and ultrawide aspect ratio support, a smooth chase camera without PS1 integer jitter, a right-stick 360-degree look-around camera, and instant hold-to-rewind in solo races so you can retry a missed hairpin without restarting the whole event.

![Right-stick camera orbit and instant hold-to-rewind running live in Ridge Racer Revolution.](./rrf-rewind-camera.mp4)

Every title also supports **1 to 4 player local split screen** (including full multi-seat HUDs for Rage Racer and Type 4) and **2 to 4 machine online multiplayer** with rollback and relay netcode.

![Four-player local split screen running live across Ridge Racer Revolution and Ridge Racer Type 4.](./rrf-4p-split.mp4)

## WipEout Forever

WipEout Forever blends all six pre-Omega Collection titles into a single MIT-licensed Godot 4.7 and Rust game: **WipEout** (1995), **WipEout XL / 2097** (1996), **WipEout 64** (1998), **WipEout 3 & Special Edition** (1999 / 2000), **WipEout Pure** (2005), and **WipEout Pulse** (2007).

Just like Ridge Racer, every era of WipEout flies differently, and WipEout Forever keeps each generation's real handling instead of forcing one ship model across the whole series.

Original **WipEout** (1995) keeps its heavy pitch-sensitive nose and unforgiving dead-stop wall collisions on classic circuits like Altima VII.

![WipEout (1995) flying through Altima VII with real-time ray-traced shadows, curved ship smoothing, and modern atmospheric lighting.](./wo-1995.mp4)

**WipEout XL / 2097** (1996) keeps its fast wall-scraping carve across neon tunnels like Talon's Reach and snowy Himalayan canyons like Sagarmatha, with wet track reflections and volumetric tunnel light.

![WipEout XL / 2097 (1996) across Talon's Reach and Sagarmatha with multi-bounce GI and glowing tunnel lighting.](./wo-xl.mp4)

**WipEout 64** (1998) preserves its analog steering feel and firm hill-tracking suspension, paired with dedicated lighting profiles like polar auroras over Klies Bridge.

![WipEout 64 (1998) running Klies Bridge under a polar aurora sky with glowing track arches.](./wo-64.mp4)

**WipEout 3 & Special Edition** (1999 / 2000) keeps its planted F7200 grip, sharp airbrakes, and Hyperthrust across the full Special Edition track roster including Classic and Prototype circuits. We are also actively integrating **hueponik**'s [ship3out](https://codeberg.org/hueponik/ship3out) core to push WipEout 3: Special Edition fidelity even further.

![WipEout 3 Special Edition (1999 / 2000) gliding across Porto Kora at twilight.](./wo-3.mp4)

**WipEout Pure** (2005) and **WipEout Pulse** (2007) run full rigid-body anti-gravity physics (built on **topaxi** and contributors' [OpenAntiGrav](https://github.com/topaxi/OpenAntiGrav)) with double-tap sideshifts, airborne barrel rolls, weapon absorb, vertical magnetic strips, and title-specific Pure versus Pulse missile behavior and soft volumetric particles.

![WipEout Pure (2005) skimming across Vineta K with sunlit coastal reflections, underwater glass tunnels, and glowing beacons.](./wo-pure.mp4)

![WipEout Pulse (2007) climbing Talon's Junction's near-vertical glowing magnetic strip.](./wo-pulse.mp4)

Each game also keeps its own era-accurate HUD layout and series typography (`F5000`, `2097`, `Amalgama`, `F500 Ang-ular`, `FX300 Angular`, and `X2`, courtesy of **NR74W**'s [WipEout-Fonts](https://github.com/NR74W/WipEout-Fonts)) so switching eras immediately feels right on screen.

![Authentic per-game series typography and modern lighting on WipEout XL / 2097 (Talon's Reach, left) and WipEout Pure (Vineta K, right).](./wo-hud-fonts.webp)

### Fury Grid campaign, Ship Gallery, unlockable era themes, and Zone Mode

WipEout menus are half the identity of the series, so I wanted a front end that felt worthy of WipEout HD Fury. The Grid front end integrates **[FURIA-LWP](https://github.com/FURIA-dev/FURIA-LWP)**, the WipEout HD Fury 3D particle-ship backdrop created by **FURIA-dev** (which I also contributed to with a native macOS Metal port), alongside a lightweight built-in Godot fallback so the menu works out of the box across macOS, Windows, and Linux.

![FURIA-LWP by FURIA-dev, the real-time 3D particle ship backdrop integrated behind WipEout Forever's Fury-inspired front end.](./wo-fury-backdrop.mp4)

Inside the Grid sits an **8-class, 87-event campaign** spanning all six games from *Ignition*, *Slipstream*, *Surge*, and *Overdrive* up through *Apex*, *Redline*, *Zenith*, and *Singularity*. Events rotate across **9 distinct objectives** (Podium, Pursuit, Pole Position, Eliminator, Speed Lap, Negative Split, Clean Line, Boost Run, and Zone Endurance), with an offline JSON Grid editor included if you want to customize or rebalance events yourself.

![WipEout Forever's live Fury Grid hex campaign board and 68-track cross-game Track Selection running with animated track flyovers.](./wo-grid-campaign.mp4)

Clearing campaign milestones also unlocks **5 era UI themes** (*Fury*, *1995*, *2097*, *Wip3out*, and *Pure*) that restyle the entire interface on the fly. You also get a **3D Disc-Rendered Ship Gallery** that pulls every team's real geometry straight off your discs so you can spin FEISAR, AG Systems, Auricom, Qirex, and Piranha from 1995 through 2007 side by side.

![Browsing the 3D Disc-Rendered Ship Gallery across 1995 to 2007 and switching live into the unlockable Wip3out Designer's Republic theme.](./wo-gallery-themes.mp4)

Outside the campaign, you have Single Race, Time Trial with translucent racing ghosts, Eliminator combat, and a **multi-edition soundtrack jukebox** that pulls lossless music from PS1 (US/EU/JP and Special Edition), Sega Saturn (including Cold Storage's Saturn-exclusive soundtracks), PC, N64, PSP, and PS2 editions so you can race any track with any owned edition's music.

One of my favorite additions is **Zone Mode across all six games**, not just Pure and Pulse. Thrust ramps up continuously past original speed ceilings as you survive higher speed classes, earlier titles get dedicated Zone shader palettes, and the visual pulse reacts live to the real audio spectrum of whatever soundtrack track is playing.

![Live soundtrack-reactive Zone Mode running in WipEout Forever.](./wo-zone.mp4)

Like Ridge Racer Forever, WipEout Forever supports **1 to 4 player local split screen** with per-seat joypad mapping, online multiplayer with rollback and relay netcode, solo rewind, and full controller remapping with PlayStation, Xbox, Nintendo, and keyboard prompts.

![Four-player local split screen running live in WipEout XL / 2097.](./wo-4p-split.webp)

### One button back to 1995

Modern lighting is the default, because I want these games to look the way they felt in your head thirty years ago. Still, if you want crisp, dry classic pixels without ray tracing or modern shading, a single toggle switches straight back to Classic mode in both games (with `F2` in WipEout Forever cycling live between Classic, Remastered, and Ultra RT).

![Side-by-side split on Altima VII: Classic 1995 lighting on the left versus Modern real-time ray tracing and multi-bounce GI on the right.](./wo-classic-vs-modern.webp)

## How they work under the hood

Existing decompilations and preservation research gave us the ground truth needed to verify authentic handling, but blending five or six separate 1990s and 2000s games into one modern game meant engineering everything around those cores ourselves. In both projects, **Godot 4.7 is the single unified game** (front end, campaigns, renderer, lighting, audio mixer, controls, split screen, and online play), driving native simulation cores underneath so every title keeps its real feel while sharing every modern upgrade.

### Blending multiple eras into one Godot game

**Ridge Racer Forever (~84,500 lines, 116 test suites):** For Ridge Racer, Rave Racer, and Ridge Racer Revolution, custom Python importers unpack your PS1 discs and arcade ROMs directly into Godot assets and run clean-room physics verified against retail tables and frame-by-frame arcade CPU traces. For Rage Racer and Ridge Racer Type 4, a custom C/C++ native extension runs **Kris (`khasinski`)**'s compiled Rage Racer PC and Ridge Racer Type 4 PC decompilations right inside Godot, feeding their track geometry, lighting, mirrors, fog, off-screen shadow casters, and per-seat HUDs straight into our modern renderer every frame without touching the original race physics.

**WipEout Forever (~56,300 lines, 35,000+ lines of clean-room Rust):** Godot sits over a clean-room Rust backend that reads your PS1, Saturn, PC, N64, and PSP/PS2 images directly, verifies editions automatically, and unpacks tracks, ships, textures (with 15-bit to 24-bit color debanding), and lossless soundtracks on your computer. Dedicated native cores handle each era's deterministic flight physics, combat, Zone Mode, and UDP rollback netplay, adapting **Ninja Dynamics**'s MIT-licensed **WO4K** lighting and GI approach alongside **OpenAntiGrav** for Pure and Pulse. On Windows RTX hardware, an optional clean-room Direct3D 12 bridge also supports NVIDIA DLSS 5 Neural Rendering if you supply the runtime DLL (zero proprietary binaries are shipped).

### One shared modern rendering stack across every era

PlayStation 1 racers used flat vertex lighting and painted shadows, so raising resolution alone makes 1995 geometry look bare. Both Godot games share a custom Forward+ rendering pipeline built specifically for 1990s tracks and vehicles:

- **Real-time GPU ray tracing:** at track load, each game builds a fast 3D spatial tree on the graphics card so it can trace real light rays every frame. That powers soft sun shadows, grounded vehicle shadows, contact shadows in track creases, and real world reflections on car glass, ship canopies, wet puddles, skyscrapers, and glass tunnels.
- **Multi-bounce Global Illumination (GI):** parallel multi-threaded light bakers (cached locally on disk so tracks open immediately) let red barriers, cliffs, glowing tunnel signs, and neon arches bounce colored light naturally onto the road and passing vehicles.
- **Automatic per-material shading (PBR):** instead of making everything look like wet plastic, our local material generators inspect your discs' textures and synthesize roughness, metallic, normal, and clearcoat detail while keeping flat sponsor logos sharp. Asphalt stays dry and rough, tires stay matte, steel barriers catch grazing light, and windows reflect the sky.
- **Curved vehicle smoothing, volumetric tunnel light, and crisp filtering:** clean-room curved mesh refiners smooth blocky 1995 car fenders and ship hulls while preserving sharp body creases. Custom filtering removes PS1 texture shimmer and polygon seam cracks, and depth-occluded volumetric air shaders give tunnels and trackside lamps real glowing light shafts. Both games support MetalFX, FSR 2, and local HD texture upscaling tools.

Ridge Racer Forever targets Windows and Apple Silicon macOS; WipEout Forever targets Windows, Apple Silicon macOS, and Linux (as zero-Godot standalone builds).

## Credits and preservation scene

Neither of these projects would exist without the reverse engineers, engine developers, and artists across the Ridge Racer and WipEout communities. Full credit to everyone whose open-source work, decompilations, format research, or visual direction made this possible:

### Ridge Racer Forever

- **Kris (`khasinski`)** for the native **Rage Racer PC** and **Ridge Racer Type 4 PC** decompilations that power both games' simulation cores inside Ridge Racer Forever.
- **kazuyette** for [rr-decomp](https://github.com/kazuyette/rr-decomp) and [rr-pc-port](https://github.com/kazuyette/rr-pc-port), which made verifying PS1 Ridge Racer's rules, tables, and handling against retail possible.
- **RobGreenUK** for [Ridge-Racer-PS1-Recomp](https://github.com/RobGreenUK/Ridge-Racer-PS1-Recomp) and [Ridge-Racer-Revolution-PS1-Recomp](https://github.com/RobGreenUK/Ridge-Racer-Revolution-PS1-Recomp), and **AcidicVoid** for [extraction-racer-revolution](https://github.com/AcidicVoid/extraction-racer-revolution), whose file-format research guided our PS1 Ridge Racer and Revolution importers.
- **cmcrann (`spacestate1`)** for [namco22-decompile](https://github.com/spacestate1/namco22-decompile), **PantaRei1983** for `namco2x-decompile-custom`, and **MAME**'s **R. Belmont** and **superctr** (C352 sound emulation) for System 22 ROM decoding and Rave Racer arcade audio.
- **Snake (`snake_p`)** for [R4GE](https://gitlab.com/snake_p/r4ge) (presentation and Godot front-end inspiration; zero code copied) and **Ishan (`i5han`)** for [R4-remix](https://github.com/i5han/R4-remix) (inspiration for our ray-traced and PBR lighting bar).
- **Rich Geldreich (`richgel999`)** for [neural_upsampler](https://github.com/richgel999/neural_upsampler) public-domain weights used in our local texture upscaler.

### WipEout Forever

- **Ninja Dynamics** for **WO4K** (WipEout 2097 / XL modern mod), whose MIT-licensed work directly inspired and informed WipEout Forever's 4-bounce global illumination, wet puddles, volumetric tunnel light, hovercraft lighting, and visual direction.
- **FURIA-dev** for [FURIA-LWP](https://github.com/FURIA-dev/FURIA-LWP), the WipEout HD Fury 3D particle-ship backdrop integrated behind the Grid front end (which I also contributed a native macOS Metal port to).
- **topaxi** and contributors for [OpenAntiGrav](https://github.com/topaxi/OpenAntiGrav), whose MIT/Apache-2.0 format parsers and 3D anti-gravity physics power WipEout Pure and WipEout Pulse.
- **hueponik** for [ship3out](https://codeberg.org/hueponik/ship3out), the WipEout 3: Special Edition reconstruction we are actively integrating for native WipEout 3 SE fidelity.
- **Dominic Szablewski (`phoboslab`)** for [wipeout-rewrite](https://github.com/phoboslab/wipeout-rewrite) and **PierreBelmondo** for [vscode-wipeout](https://github.com/PierreBelmondo/vscode-wipeout), whose reverse engineering and format documentation helped verify classic Psygnosis data formats and audio mappings.
- **NR74W** for [WipEout-Fonts](https://github.com/NR74W/WipEout-Fonts), providing faithful OpenType remakes of WipEout's era typography across all six HUDs.

### Shared infrastructure

- **Retro Porting Toolkit** contributors behind [recomp-net](https://github.com/RetroPortingToolKit/recomp-net) for rollback and relay netplay, plus the **Godot Engine** and **godot-rust (`gdext`)** communities.

## How to help: follow along, beta test, or just hit me up!

Neither project is finished yet. I am still tightening lighting, textures, and edge-case visual checks against original footage before opening the repos.

Want to help me test? Download the beta of [WipEout Forever](https://downloaddownload.download/wipeout-forever) or [Ridge Racer Forever](https://downloaddownload.download/ridge-racer-forever).

If you want to follow progress, see more clips, or tell me which tracks and modes you want tested first, follow me on X at **[@tetrisgm](https://x.com/tetrisgm)** or ping me on Discord as **@tetrisgm** in the [Retro Porting Toolkit Discord](https://discord.gg/Jn6ZgtC85u).

*Ridge Racer is a trademark of Bandai Namco Entertainment. WipEout is a trademark of Sony Interactive Entertainment. Bring your own legally owned discs or ROMs; no retail game data or assets are distributed with either project.*
