---
title: "ARM: arm-recomp-core"
summary: "The shared ARM and Thumb decoder, instruction model and code emitter for ARM recompilers."
pageType: "reference"
tags: ["Cores", "CPU", "ARM"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/arm-recomp-core"
---

arm-recomp-core holds the parts of an ARM recompiler that depend only on the processor. That means ARM and Thumb decoding, a normalized instruction form, a reference interpreter, CPU state types and code generation. It is a source package. It is not a runtime by itself.

## Why it is shared

The recompilers for ARM consoles each needed the same arithmetic, shifts, conditions and decoding. This core keeps that work in one repository. Each console keeps its own runtime, memory map, scheduler and device models.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance |
| [ndsrecomp](https://github.com/RetroPortingToolKit/ndsrecomp) | Nintendo DS |
| [wiillr](https://github.com/mstan/wiillr) | Nintendo Wii |
These consoles have recompilers that are in development and have no public release yet: 3DS, 3DO. They use this core too.


## What it does not do

- It does not own the runtime ABI, memory map, dispatch tables, scheduler or devices. Each consumer does.
- Profiles are separate: `armv4t`, `armv4t_gba` and `armv5te_nds`.

## License

MIT. Contributor copyrights and per-file notices remain applicable.

## For developers

Include `cmake/ArmRecompCore.cmake`, then ask for sources and include paths for a profile. The GBA emitter can also count executed instructions into a counter that the consumer owns.

```cmake
set(ARM_RECOMP_CORE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/external/arm-recomp-core")
include("${ARM_RECOMP_CORE_DIR}/cmake/ArmRecompCore.cmake")
arm_recomp_core_sources(ARM_RECOMP_CORE_SOURCES armv5te_nds)
arm_recomp_core_include_dirs(ARM_RECOMP_CORE_INCLUDE_DIRS armv5te_nds)
```

## Source

- [README](https://github.com/RetroPortingToolKit/arm-recomp-core/blob/master/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/arm-recomp-core/blob/master/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/arm-recomp-core/blob/master/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/arm-recomp-core)
