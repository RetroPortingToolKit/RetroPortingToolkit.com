---
title: "Z80: z80-recomp-core"
summary: "The shared runtime and instruction code for recompilers that translate Z80 programs."
pageType: "reference"
tags: ["Cores", "CPU", "Z80"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/z80-recomp-core"
---

z80-recomp-core holds what is needed to recompile Zilog Z80 code. It has a decoder, a code emitter and a runtime header that the generated code uses.

## Why it is shared

The Master System and Game Gear recompiler and the Genesis recompiler both needed a Z80. On the Master System and Game Gear it is the main processor. On the Genesis it runs the sound driver. Both now share the same instruction rules, so a fix in one place helps both.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | Sega Master System / Game Gear |
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis / Mega Drive |

segacdrecomp gets it through segagenesisrecomp.

## What it does not do

- Consumers keep image checks, function discovery, bank mapping and scheduling.
- The core holds no ROM, RAM capture or generated game source.
- The `sms_*` callback names are kept for compatibility. They do not mean the consumer must emulate a Master System.

## License

MIT. The helpers in `include/z80_ops.h` that come from SuperZazu keep their MIT notice and the attribution to Nicolas Allemand.

## For developers

Add the repository as a submodule. Generated code links the header-only `z80-recomp-core::core` target. A recompiler also links `z80-recomp-core::frontend`, which owns decoding and native instruction emission. Key calls are `z80_decode` and `z80_emit_step_body`. The `include/sms_runtime.h` header defines the packed `Z80State`.

```cmake
add_subdirectory(external/z80-recomp-core)
target_link_libraries(my_generated_z80 PRIVATE z80-recomp-core::core)
```

## Source

- [README](https://github.com/RetroPortingToolKit/z80-recomp-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/z80-recomp-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/z80-recomp-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/z80-recomp-core)
