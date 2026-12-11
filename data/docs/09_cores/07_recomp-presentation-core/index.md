---
title: "Picture: recomp-presentation-core"
summary: "The shared library that puts the game picture on screen at the right size and speed."
pageType: "reference"
tags: ["Cores", "Video", "Presentation"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-presentation-core"
---

recomp-presentation-core shows the game's picture in the window. It handles uploading the image to the graphics card, fitting it to the window, sharp scaling, screenshots and frame timing. The host program still owns the window, the menus and the clear and present calls.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the picture display code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. The image pipeline came from the Retro-Launcher, and the frame-timing header came from the Genesis recompiler.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [nesrecomp](https://github.com/mstan/nesrecomp) | NES |
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis / Mega Drive |
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | Sega Master System / Game Gear |
| [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) | Sony PlayStation |
| [gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance |

segacdrecomp gets it through segagenesisrecomp, and [zn2llr](https://github.com/mstan/zn2llr) gets it through psxrecomp.
These consoles have recompilers that are in development and have no public release yet: Wii U, 3DS, PS Vita. They use this core too.


## What it does not do

- It does not make guest GPU commands or game shaders. The engine owns those.
- Its clocks never advance the game simulation.
- It creates no extra player window and needs no SDL or ImGui. An optional SDL2 backend is a separate source file.
- Its tests do not prove gameplay or measure speed.

## License

MIT. The image pipeline keeps its original MIT notice, with the copyright of Alex Vanderveen and TechnicallyComputers. Matthew Stanley's own parts are also MIT. See `LICENSE-SCOPE.md`.

## For developers

Use `add_subdirectory` and link `retro-runtime::presentation`. It needs C++17. The main interface is `retro_presentation/presentation.hpp`. A `Presenter` owns one session, and the frontend supplies its window, GL and draw callbacks. `retro_presentation/pacing.h` also works from C. If there is no compatible GL, a portable CPU RGBA path gives the same interface.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-presentation-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-presentation-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-presentation-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-presentation-core)
