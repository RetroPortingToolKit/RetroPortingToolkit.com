---
title: "GameCube/Wii hardware: gc-wii-core"
summary: "The shared machine and device code for GameCube and Wii low-level recompilation."
pageType: "reference"
tags: ["Cores", "GameCube", "Wii"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/gc-wii-core"
---

gc-wii-core holds the low-level machine and device code shared by GameCube and Wii projects. It covers memory and CPU glue, interrupts, the GX graphics pipe and FIFO, video output, DSP registers, audio DMA, the disc drive, EXI, SI and persistence.

## Why it is shared

It was extracted from the GameCube recompiler, and the original runtime sources were left unchanged. Pulling it out lets the Wii recompiler use the same machine code instead of keeping a second copy.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [wiillr](https://github.com/mstan/wiillr) | Nintendo Wii |
These consoles have recompilers that are in development and have no public release yet: GameCube. They use this core too.

This core pulls in `gc-dsp-core` as a submodule.

## Limits

- The first package keeps the GameCube executable and the reference GX renderer as compatible consumers. It does not establish a working Wii machine.
- Wii IOS, NAND, IPC and input integration is still pending.
- Console composition, memory-map extensions and firmware policy belong to the consumers.
- Firmware, games, generated guest code and saves must never be committed.

## License

GPL-3.0-or-later, with the notices of imported files kept. Matthew Stanley's own contributions are additionally offered under MIT. See `LICENSE-SCOPE.md`.

## For developers

Consumers add the directory through CMake. If your layout differs from the GameCube recompiler's, set `GC_WII_POWERPC_CORE_DIR`, `GC_WII_IPL_TOOLS_DIR` and `GC_WII_TRACE_INCLUDE_DIR`. Initialize submodules recursively so `dsp_lle` is present. The native GX service lives in `native/gx`, and its interface is `include/gcnllr/native_gx.h`. Diagnostic rings are a development build option and are off for player builds.

## Source

- [README](https://github.com/RetroPortingToolKit/gc-wii-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/gc-wii-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/gc-wii-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/gc-wii-core)
