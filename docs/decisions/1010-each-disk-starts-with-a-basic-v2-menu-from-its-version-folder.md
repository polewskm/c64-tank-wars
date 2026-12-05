# 1010. Each disk starts with a BASIC V2 menu from its version folder

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

Story #22 puts a menu first on each release's disk, so `LOAD"*",8` and `RUN`, or an emulator's autostart, show it. It
takes keys and a joystick in either port
([ADR-1003](1003-both-joystick-ports-and-the-keyboard-control-whoever-is-playing.md)), so a touch joystick can pick.
Each release's disk holds only its own version
([ADR-1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md)). A BASIC program that `LOAD`s another
keeps its own variable pointers, which breaks a longer program loaded over it.

## Decision

1. The menu is a BASIC V2 listing in each version folder, `src/v<major>/menu/menu.bas`, written as the other listings
   are (petcat-style text, lines of at most 80 characters as `LIST` shows them), copied with the folder when an
   iteration starts (ADR-1005, [ADR-1006](1006-iteration-folders-live-under-src.md)).
2. `./build/build.ps1` tokenizes it with `tools/basic-tokenize.mjs` into `artifacts/<folder>/menu.prg` and writes it
   as the disk's first file, named `MENU`, before `TANK WARS` and `TANK WARS BASIC`.
3. It shows the title, the version and the two programs, moves its marker with up and down and picks with fire, on the
   keys (cursor keys, RETURN or SPACE) and on a joystick in either port, read from 56320 and 56321 as the game reads
   them, emptying the keyboard buffer while the joystick in port 1 is pushed.
4. It starts the pick by printing `LOAD"<name>",8` and `RUN` on the screen, putting RETURNs in the keyboard buffer
   (from address 631, their count at 198) and ending, so BASIC's direct mode loads the program with its own pointers
   and runs it.

## Options considered

- **A BASIC V2 listing in each version folder (chosen):** readable and editable on a C64, built by the existing
  tokenizer, frozen with its folder.
- **One listing under `tools/` that the build fills with each disk's programs:** one source, but a change to it
  changes every older version's disk at the next build, against ADR-1005's frozen folders, and `tools/` holds the
  Node.js tooling.
- **Machine code:** starts at once, but adds a second assembly source to every folder for a screen that only waits
  for a key, and loads from the disk only with a 1541 ROM, as the BASIC menu does.

## Consequences

- The menu runs only on Commodore's ROMs, since Open ROMs' BASIC lacks `FOR` and `GET`
  ([ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md)).
- `./build/test.ps1` checks that the disk lists `MENU` first.
- A version folder holds `menu/` beside `asm/` and `basic/`.
- Story #22 writes it.

## References

- [ADR-1003](1003-both-joystick-ports-and-the-keyboard-control-whoever-is-playing.md),
  [ADR-1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md),
  [ADR-1006](1006-iteration-folders-live-under-src.md) and
  [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md).
- [tools/basic-tokenize.mjs](../../tools/basic-tokenize.mjs).
- [tools/d64-write.mjs](../../tools/d64-write.mjs).
- Issue [#22](https://github.com/polewskm/c64-tank-wars/issues/22).
