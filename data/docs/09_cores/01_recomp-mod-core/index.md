---
title: "Mods: recomp-mod-core"
summary: "The shared library that reads, checks and installs mod packages for the recompilers."
pageType: "reference"
tags: ["Cores", "Mods"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-mod-core"
---

recomp-mod-core handles mod packages. It reads a package, checks that it is valid, remembers which options the player picked, and applies the changes to the running game. It is a plain library with a C interface. It needs no emulator, launcher, SDL or game files to build.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the mod package code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. The package machinery was first written for Virtual Boy and SNES and then pulled out into this core.

One rule matters here: a mod may write to the game's memory while it runs, and the original game file is never changed.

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
| [gbcllr](https://github.com/mstan/gbcllr) | Game Boy / Game Boy Color |
| [gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance |
| [ndsrecomp](https://github.com/RetroPortingToolKit/ndsrecomp) | Nintendo DS |
| [pspllr](https://github.com/mstan/pspllr) | PlayStation Portable |
| [xboxllr](https://github.com/mstan/xboxllr) | original Xbox |
| [saturnllr](https://github.com/mstan/saturnllr) | Sega Saturn |

segacdrecomp gets it through segagenesisrecomp, and [zn2llr](https://github.com/mstan/zn2llr) gets it through psxrecomp.
These consoles have recompilers that are in development and have no public release yet: 3DS, PS Vita, 3DO. They use this core too.


## What it does not do

- It does not define console memory maps, instruction hooks, asset conversion or save serialization. The recompiler for each console supplies those.
- It does not open file dialogs. The launcher or the host picks the files.
- It does not promise that every older console-specific package imports unchanged. Some need an adapter.
- Archives are limited to 256 MiB and 4,096 entries. Unknown manifest fields are rejected.

## License

MIT. The CRC helper keeps its original MIT notice, and the SHA-256 code is a public-domain reference implementation. The repository's `LICENSE-SCOPE.md` explains the details.

## For developers

Add the repository with `add_subdirectory` and link the CMake target `recomp-mod-core::core`. The C interface is in `include/recomp_mod.h`. A launcher can list installed features with `rmod_feature_at`. The engine installs a mod with `rmod_apply`. It checks every expected byte first and restores the bytes if anything fails. `ram` and `cartridge` are both valid writable spaces. Building the implementation needs C++17.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-mod-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-mod-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-mod-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-mod-core)
