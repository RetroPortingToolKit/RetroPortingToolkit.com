---
title: "Sound output: recomp-audio-core"
summary: "The shared library that turns a console's sound samples into smooth audio for the speakers."
pageType: "reference"
tags: ["Cores", "Audio"]
updated: "2026-12-18"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-audio-core"
---

recomp-audio-core takes the sound a game makes and delivers it to the computer's audio device. It converts the sample rate, keeps a small buffer, and hides short stalls so the sound does not crackle. It does not make the sound itself. It also has no mixer.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the audio output code. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. This one was extracted from the working NES and Genesis implementations. It also has profiles for GBA and other consoles.

## Who uses it

**Last updated: 2026-12-18.** GameCube checked December 18. Other systems checked December 11.

| Recompiler | Console |
|---|---|
| [nesrecomp](https://github.com/mstan/nesrecomp) | NES |
| [segagenesisrecomp](https://github.com/mstan/segagenesisrecomp) | Sega Genesis / Mega Drive |
| [smsggrecomp](https://github.com/mstan/smsggrecomp) | Sega Master System / Game Gear |
| [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) | Sony PlayStation |
| [gbarecomp](https://github.com/mstan/gbarecomp) | Game Boy Advance |
| [gcnllr](https://github.com/mstan/gcnllr) | Nintendo GameCube |
| [ndsrecomp](https://github.com/RetroPortingToolKit/ndsrecomp) | Nintendo DS |

segacdrecomp gets it through segagenesisrecomp, and [zn2llr](https://github.com/mstan/zn2llr) gets it through psxrecomp.
These consoles have recompilers that are in development and have no public release yet: Wii U, 3DS, PS Vita. They use this core too.


## What it does not do

- It runs no guest code and does no console sound synthesis.
- The caller must serialize push, pull, reset and destroy. The queue is not lock-free.
- Its tests do not measure speaker quality or latency on a real device.

## License

MIT for the default `core` and `session` targets. There is also an optional Aurora profile, selected separately, that links a GPL-3.0-or-later backend by Chris Sotraidis. The default build and the portable targets never include it. See `LICENSE-SCOPE.md`.

## For developers

Link `recomp-audio::core` and include `recomp_audio.h`. Fill a config with `rab_config_defaults`, set channels and rates, and pick a delivery profile: Genesis, legacy NES or GBA. Then call `recomp_audio_create`, push blocks with `recomp_audio_push`, and let the device callback call `recomp_audio_pull`. A second target, `recomp-audio::session`, owns the output stream itself.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-audio-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-audio-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-audio-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-audio-core)
