---
title: "MIPS: mips-recomp-core"
summary: "A shared decoder for the MIPS R3000 processor, plus instruction tables for other tools."
pageType: "reference"
tags: ["Cores", "CPU", "MIPS"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/mips-recomp-core"
---

mips-recomp-core reads MIPS R3000 instructions. It splits each word into its fields, names and classifies the instruction, and works out where a branch or jump goes.

## Why it is shared

This decoder was first written inside the PlayStation recompiler. It was moved into its own repository so another recompiler can use the same code. A single instruction table now feeds C++, Rust and Python.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) | Sony PlayStation |
| [pspllr](https://github.com/mstan/pspllr) | PlayStation Portable |

zn2llr gets it through psxrecomp.

## What it does not do

- It claims no execution engine and no extra CPU profile.
- Container loading, memory maps, the GTE, interrupts and code generation stay in the recompiler.
- Reserved encodings, coprocessors and extensions belong to the caller.

## License

MIT. The history of the original decoder file names Matthew Stanley as its author. See `LICENSE-SCOPE.md`.

## For developers

Use the CMake target `mips-recomp-core::core`. `decode_words` takes instruction words in host order and a guest base address. The file `isa/integer.json` owns the instruction selectors. `tools/generate_integer.py --check` verifies the generated C++, Rust and Python bindings. The Rust crate in `bindings/rust` supports `no_std`.

## Source

- [README](https://github.com/RetroPortingToolKit/mips-recomp-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/mips-recomp-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/mips-recomp-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/mips-recomp-core)
