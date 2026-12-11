---
title: "68000: m68k-recomp-core"
summary: "The shared front end of the recompilers for Motorola 68000 family processors."
pageType: "reference"
tags: ["Cores", "CPU", "Motorola 68000"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/m68k-recomp-core"
---

m68k-recomp-core reads machine code for the Motorola 68000 family and helps turn it into C. It holds the decoder, the validator and a timing table. It also has a portable runtime for stepping generated operations one at a time.

## Why it is shared

The Genesis and CD-i recompilers each had their own 68000 decoder. This core keeps the instruction layer that is the same for every 68000 chip in one place. Differences stay in small profiles: one for the plain Genesis 68000 and one for the CD-i's SCC68070. A fix to the common layer reaches every console that uses it.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

The consoles that use a 68000 family processor:

| Recompiler | Console |
|---|---|
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis / Mega Drive |
| [cdirecomp](https://github.com/mstan/cdirecomp) | Philips CD-i |
| [saturnllr](https://github.com/mstan/saturnllr) | Sega Saturn |

segacdrecomp gets it through segagenesisrecomp. The shared runtime also serves the 32X, whose recompiler is in development and has no public release yet.

## Limits

- The step runtime stops and reports bus and address faults. Group-zero exception frames are not built yet.
- Snapshots must be taken between completed instructions.
- A complete step front end and scheduler are still the consumer's job.
- Each consumer supplies its own ROM parser, game config, CLI and generated runtime.

## License

MIT, except four Genesis-profile files. Those four are PolyForm Noncommercial 1.0.0 because other authors contributed to them under that license. A project that uses the Genesis profile must follow that license for those files. See `LICENSE-SCOPE.md` and `PERMISSIONS.md`.

## For developers

Include `cmake/M68kRecompCore.cmake` and choose a profile with `m68k_recomp_core_sources()`: `genesis` or `scc68070`. You provide your own `rom_parser.h` and `game_config.h`. The runtime in `runtime/m68k_step` is exposed through `m68k_recomp_step_sources()` and `m68k_recomp_step_include_dirs()`. Decoding services are exposed through `m68k_recomp_decode_sources()`.

## Source

- [README](https://github.com/RetroPortingToolKit/m68k-recomp-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/m68k-recomp-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/m68k-recomp-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/m68k-recomp-core)
