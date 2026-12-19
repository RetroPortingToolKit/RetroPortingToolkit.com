---
title: "Saves: recomp-persistence-core"
summary: "The shared library that writes save files and save states safely, so a crash cannot ruin them."
pageType: "reference"
tags: ["Cores", "Saves", "Save states"]
updated: "2026-12-18"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-persistence-core"
---

recomp-persistence-core stores game progress on disk. It covers native save files and save-state slots. Its main goal is that a failed write never destroys the old file.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the save and snapshot code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. It combines the snapshot envelope code from Retro-Runtime with the background save writer from the Genesis recompiler.

## Who uses it

**Last updated: 2026-12-18.** GameCube checked December 18. Other systems checked December 11.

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
| [gcnllr](https://github.com/mstan/gcnllr) | Nintendo GameCube |
| [wiillr](https://github.com/mstan/wiillr) | Nintendo Wii |

segacdrecomp gets it through segagenesisrecomp, and [zn2llr](https://github.com/mstan/zn2llr) gets it through psxrecomp.
These consoles have recompilers that are in development and have no public release yet: Wii U, 3DS, PS Vita, 3DO. They use this core too.


## What it does not do

- It does not serialize the machine. The engine gives it the bytes and restores state itself.
- Save states are tied to the current build. There is no migration of old states.
- Its tests are synthetic. They do not prove a particular game's save or load works.

## License

MIT. Parts from Retro-Runtime keep their MIT notice. zlib is a separate dependency with its own license. See `LICENSE-SCOPE.md`.

## For developers

Add the repository with `add_subdirectory` and link `recomp-persistence-core::core`. It needs C11, C++17 and threads. zlib comes from the system, or the build uses a bundled copy. `SlotStore` handles save-state slots and checks identity and hashes before the engine restores anything. C code uses `native_writer.h` for save files and `atomic_file.h` for atomic file replacement. A new file can also be created without ever replacing an existing one.

```sh
cmake -S . -B build -DBUILD_TESTING=ON
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-persistence-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-persistence-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-persistence-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-persistence-core)
