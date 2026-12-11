---
title: "What are the recompiler and runtime?"
summary: "Most recomp ports have two major parts: a tool that translates the game before launch, and a runtime that acts like the console around it."
pageType: "concept"
tags: ["Architecture", "Recompiler", "Runtime"]
updated: "2026-12-11"
---

Most recomp ports have two major parts.

The **recompiler** is a tool used while building the port. It reads the game's machine code and writes new source code from it. That happens before the port starts.

The **runtime** is the program that runs beside the translated game. It provides the parts of the console the game still expects: memory, video, audio, input, saves, timing, and sometimes a fallback interpreter.

The recompiler turns the game's instructions into native code. The runtime gives that native code a world to live in.

## Why does the port need both?

Translated game code is not enough by itself.

A game does not only do math and jump between functions. It reads controllers. It draws graphics. It talks to sound hardware. It waits for timing. It saves data. It expects memory to behave like the original console.

Your PC does not have that console inside it, so the runtime fills that role.

## What happens during a build?

The usual flow looks like this:

1. The project checks the game file.
2. The recompiler finds and translates the game's code.
3. A normal compiler builds the generated source.
4. The generated code and runtime are linked together.
5. The result runs like a normal app.

Some projects also compile a BIOS or other system software. Some do not need one. It depends on the console.

## What happens while the port is running?

The translated game code runs natively.

When it needs console behavior, it calls the runtime. The runtime answers those requests by acting like the original hardware or firmware closely enough for the game to behave correctly.

If the game reaches code that was not translated ahead of time, the runtime may use an interpreter. That is slower, but it keeps the game correct while the project learns about that missing code path.

Inside the runtime, each console service can have more than one version. A faithful low-level version follows the hardware closely and acts as the reference. A faster host-native version can replace it, sometimes covering several low-level parts at once, as long as it keeps the same inputs and outputs. The project picks one when the game is built. See [What are HLE and LLE?](/docs/concepts/hle-and-lle) and [How does host-native HLE make a port faster?](/docs/concepts/host-native-hle).

## Which side owns a bug?

A good first question is: did the translated instruction do the wrong thing, or did the console around it behave wrong?

If an instruction was decoded incorrectly, that is usually a recompiler bug.

If input, audio, graphics, saves, timing, or hardware behavior is wrong, that is usually runtime work.

The split matters because a runtime fix can improve many games on the same console, while a discovery or translation fix may change the generated code for one game or one class of games.

## Where do shared cores fit?

Much of a runtime is not specific to one console. Saving files, reading controllers, playing sound, showing frames, applying mods and reading disc images work the same way everywhere. Several consoles also share processors, such as the Motorola 68000 or the Z80.

Those parts live in [shared cores](/docs/cores): separate repositories that each recompiler pins as a submodule. A console's runtime keeps only what is truly its own, such as its video chip or memory map, and uses the shared cores for the rest. A fix in a core reaches every console that uses it.

## What does this mean for users?

For players, it mostly means a finished port should feel like a normal application.

For developers, it means the work is not just "turn ROM into C." A real port is translated game code plus a runtime that is faithful enough to make the game behave like it did on original hardware.
