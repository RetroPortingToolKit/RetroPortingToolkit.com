---
title: "Controls: recomp-input-core"
summary: "The shared library that picks controllers, remaps buttons and reads what the player presses."
pageType: "reference"
tags: ["Cores", "Input"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-input-core"
---

recomp-input-core decides which controller belongs to which player and which button does what. It works on plain snapshots of keyboard and controller state. It does not talk to SDL itself.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the controller and remapping code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. This core came from the shared launcher and the Genesis runner.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [nesrecomp](https://github.com/mstan/nesrecomp) | NES |
| [snesrecomp](https://github.com/RetroPortingToolKit/snesrecomp) | Super Nintendo |
| [vbrecomp](https://github.com/mstan/vbrecomp) | Virtual Boy |
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis / Mega Drive |
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | Sega Master System / Game Gear |
| [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) | Sony PlayStation |
| [cdirecomp](https://github.com/mstan/cdirecomp) | Philips CD-i |
| [gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance |
| [ndsrecomp](https://github.com/RetroPortingToolKit/ndsrecomp) | Nintendo DS |
| [saturnllr](https://github.com/mstan/saturnllr) | Sega Saturn |
| [wiillr](https://github.com/mstan/wiillr) | Nintendo Wii |

segacdrecomp gets it through segagenesisrecomp, and [zn2llr](https://github.com/mstan/zn2llr) gets it through psxrecomp.
These consoles have recompilers that are in development and have no public release yet: 3DS, PS Vita, 3DO. They use this core too.


## What it does not do

- SDL handles, event loops and device names stay in the backend.
- Console-specific controllers, touch and guest analog rules stay in each console's adapter.
- It has no settings file format. The caller saves and restores the settings.
- The tests check the policy. They do not cover real controller hardware.

## License

MIT. The launcher code it came from keeps its MIT notice. See `LICENSE-SCOPE.md`.

## For developers

Link `recomp-input::core` and include `recomp_input.h`. Create one context for 1 to 8 players and 1 to 32 actions. Publish a snapshot with `ri_update`, then read each player's pressed actions with `ri_sample`. Save settings through your own callback. If the save fails, the whole edit is not applied. The core also has helpers for analog axis shaping and finite vibration effects in `recomp_input_effects.h`. Rebuild the core and every consumer together when you update it, because `ri_player` changed size.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-input-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-input-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-input-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-input-core)
