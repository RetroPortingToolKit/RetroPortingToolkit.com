---
title: "PowerPC: powerpc-recomp-core"
summary: "The shared PowerPC decoder, CPU rules and C emitter for GameCube and Wii recompilers."
pageType: "reference"
tags: ["Cores", "CPU", "PowerPC"]
updated: "2026-12-18"
repos:
  - "https://github.com/RetroPortingToolKit/powerpc-recomp-core"
---

powerpc-recomp-core is a source package for recompiling PowerPC code. It has instruction decoding, CPU semantics, code analysis and C emission. It has profiles for Gekko, Broadway and Espresso. The `dolrecomp` command-line tool and the container readers remain available.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the PowerPC code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. The GameCube and Wii recompilers were the first two users, so they share one source of truth. Each console keeps its own machine runtime, devices, boot policy and generated-code registration.

## Who uses it

**Last updated: 2026-12-18.** GameCube checked December 18. Other systems checked December 11.

| Recompiler | Console |
|---|---|
| [gcnllr](https://github.com/mstan/gcnllr) | Nintendo GameCube |
| [wiillr](https://github.com/mstan/wiillr) | Nintendo Wii |

The Wii U recompiler also uses this core and is still in development.

## Limits

- Consumers own the live CPU type, memory operations, cache and exception adapters, and the cost of each cycle.
- The generated function interface has versions. Newer versions need the DOL and REL sources regenerated together.
- A miss in native code goes to the consumer's callback. The callback does not compile code at run time.

## License

GPL-3.0-or-later. Imported GPL work, such as DolRecomp, keeps its notices. Matthew Stanley's own contributions are additionally offered under MIT. See `LICENSE-SCOPE.md`.

## For developers

Consumers add the repository and supply their own runtime. The native function interface publishes complete CPU state for every miss, so the host can continue in an interpreter. The interpreter semantics live in `include/powerpc/interpreter.inc`, and `dr_interpreter` exposes the include paths. The gc-wii-core runtime picks this file up through `GC_WII_POWERPC_CORE_DIR`.

## Source

- [README](https://github.com/RetroPortingToolKit/powerpc-recomp-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/powerpc-recomp-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/powerpc-recomp-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/powerpc-recomp-core)
