---
title: "SH-2: sh2-recomp-core"
summary: "A shared recompilation core for the Hitachi SH-2 processor."
pageType: "reference"
tags: ["Cores", "CPU", "SH-2"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/sh2-recomp-core"
---

sh2-recomp-core is a platform-neutral C11 core for recompiling SH-2 code. It supports power-on reset, integer and control instructions, selected memory transfers and delayed branches. It also has models of parts of the SH7604 chip, such as the bus controller and the cache.

## Why it is shared

The SH-2 is used in more than one Sega console, and the work of decoding and emitting its code is the same each time. One core keeps that work in one place. Each board's recompiler supplies its own bus, firmware and timeline.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [saturnllr](https://github.com/mstan/saturnllr) | Sega Saturn |
These consoles have recompilers that are in development and have no public release yet: 32X. They use this core too.


## Limits

- Only a first subset of SH-2 instructions is implemented. Unsupported ones are reported, not hidden.
- Board adapters own the bus, clock domains and interrupt sources.
- The caller owns peripheral clock gating and cache storage.

## License

MIT. Contributor copyrights and per-file notices remain applicable.

## For developers

Use `add_subdirectory`. Link `sh2-recomp-core::core` for strict execution, or `sh2-recomp-core::interpreter` for the fallback that continues after a missing function. The `sh2-aot` tool writes C operation functions from a big-endian image. `sh2-function-aot` writes a native function graph and can write to stdout with `-`.

```sh
sh2-aot input.bin catalog.c name [base]
```

## Source

- [README](https://github.com/RetroPortingToolKit/sh2-recomp-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/sh2-recomp-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/sh2-recomp-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/sh2-recomp-core)
