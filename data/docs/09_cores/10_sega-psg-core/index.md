---
title: "Sega sound chip: sega-psg-core"
summary: "A shared copy of the SN76489 sound chip used in Sega consoles."
pageType: "reference"
tags: ["Cores", "Audio", "SN76489"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/sega-psg-core"
---

sega-psg-core makes the sound of the SN76489 chip, a simple chip with three tone channels and one noise channel. Each instance owns its own chip state. It needs no game data, no SDL and no threads.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the SN76489 code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. It has two profiles. The Genesis profile and the Master System and Game Gear profile keep their old differences, such as how noise is clocked, so both sound as they did before.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis / Mega Drive |
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | Sega Master System / Game Gear |

segacdrecomp gets it through segagenesisrecomp.

## What it does not do

- It matches the earlier implementations. It does not claim a new hardware accuracy result.
- It does not claim full PAL qualification.
- Only the Genesis profile has audition controls, paired drains, memory rollback and state hashing.
- Save-state files only work with the same build.

## License

PolyForm Noncommercial 1.0.0. The code comes from Genesis work that includes contributions by Alex Vanderveen, and those keep their PolyForm Noncommercial terms. Matthew Stanley's own contributions are also offered under MIT, but that does not relicense the others. See `LICENSE-SCOPE.md`.

## For developers

Link `sega-psg::core` and include `sega_psg.h`. Create an instance with `SEGA_PSG_GENESIS` or `SEGA_PSG_SMS_GG` and an input clock. Write bytes with `sega_psg_write`, run time forward with `sega_psg_advance`, then take samples with `sega_psg_available` and `sega_psg_render`. Calls on one instance must be serialized.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/sega-psg-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/sega-psg-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/sega-psg-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/sega-psg-core)
