---
title: "Diagnostics: recomp-diagnostics-core"
summary: "The shared library for debugging connections and replay recording."
pageType: "reference"
tags: ["Cores", "Diagnostics", "Replay"]
updated: "2026-12-18"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-diagnostics-core"
---

recomp-diagnostics-core gives each engine two tools for finding problems. One is a local server that takes simple text commands, such as pause, read memory or take a screenshot. The other is a replay writer that records a play session to disk in the background.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the debug server and replay writer. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. This core was extracted from working engine code. The replay and framing formats stay the same, so older tools keep working.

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
These consoles have recompilers that are in development and have no public release yet: 3DS, PS Vita, 3DO. They use this core too.


## What it does not do

- It does not know about game state. The engine supplies callbacks for pause, memory, input and screenshots.
- The replay hash is a local fingerprint for debugging. It is not a cryptographic identity.
- Reports only read registered diagnostic files. They do not look for game files or saves.
- Recording limits are bounded, and an overflow stops with a warning in some profiles.

## License

MIT. The framing code from vbrecomp keeps its MIT notice. See `LICENSE-SCOPE.md`.

## For developers

Link the CMake target `recomp-diagnostics-core::core`. The server listens only on the loopback address and can serve up to eight clients. `recomp_diagnostics/session.hpp` owns a recording session. It has named profiles such as the GBA and Game Boy ones. Engines written in C use `recomp_diagnostics/session_c.h`, and `json_command.h` gives a JSON line-command layer. The engine adapter decides what the commands do.

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-diagnostics-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-diagnostics-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-diagnostics-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-diagnostics-core)
