---
title: "Discs: recomp-image-core"
summary: "A read-only library for opening disc images such as ISO, BIN/CUE and CHD files."
pageType: "reference"
tags: ["Cores", "Disc images"]
updated: "2026-12-11"
repos:
  - "https://github.com/RetroPortingToolKit/recomp-image-core"
---

recomp-image-core opens disc images and reads sectors, tracks and files from them. It never writes to the disc image. No console runtime or game file is needed to build it.

## Why it is shared

Before this core existed, each recompiler carried its own copy of the disc image reader. The copies drifted apart, and the same bug had to be found and fixed in each one. Now the code lives in one repository. A fix made there reaches every console that uses it. One reader now handles the common formats, and each console adds only what is special to it.

## Who uses it

**Last updated: 2026-12-11.** Read from each recompiler's `.gitmodules` on that date.

| Recompiler | Console |
|---|---|
| [segacdrecomp](https://github.com/mstan/segacdrecomp) | Sega CD |
| [psxrecomp](https://github.com/RetroPortingToolKit/psxrecomp) | Sony PlayStation |
| [xboxllr](https://github.com/mstan/xboxllr) | original Xbox |
| [saturnllr](https://github.com/mstan/saturnllr) | Sega Saturn |

zn2llr gets it through psxrecomp.
These consoles have recompilers that are in development and have no public release yet: 3DO. They use this core too.


## What it does not do

- It does not supply Rock Ridge or Joliet extensions, console copy-protection checks or disc drive timing.
- Console boot logic stays with the caller. Examples are Saturn boot fields and Portfolio items.
- It does not read MODE2/2336 files, WAVE or MP3 CUE tracks, or CHD files that need a parent.

## License

PolyForm Noncommercial 1.0.0 for the repository as a whole. The PlayStation image reader and CUE parser include work by Alexandros Mandravillis, Alex Vanderveen and Pegasus, who released it under that license. The newer CHD, Opera, cached CUE, byte source and XDVDFS parts are separately written and MIT under the owner's grant. The bundled libchdr source keeps its own permissive licenses. See `LICENSE-SCOPE.md`.

## For developers

Add the repository with `add_subdirectory`. Link `recomp-image-core::core` for the main reader. Other targets cover specific formats: `::chd`, `::opera`, `::cue` and `::xdvdfs`. C++ code uses `ImageReader` from `recomp_image/image_reader.hpp`. C code uses `recomp_image/image.h`. One reader belongs to one thread. The library also offers an explicit identity check, which reads the whole image and makes a versioned SHA-256 fingerprint. It never runs automatically when an image is opened.

```sh
cmake -S . -B build -DBUILD_TESTING=ON
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure --timeout 0
```

## Source

- [README](https://github.com/RetroPortingToolKit/recomp-image-core/blob/main/README.md)
- [LICENSE](https://github.com/RetroPortingToolKit/recomp-image-core/blob/main/LICENSE)
- [LICENSE-SCOPE.md](https://github.com/RetroPortingToolKit/recomp-image-core/blob/main/LICENSE-SCOPE.md)
- [Repository](https://github.com/RetroPortingToolKit/recomp-image-core)
