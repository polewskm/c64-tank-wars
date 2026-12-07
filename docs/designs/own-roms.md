# Design: Tank Wars ROMs

- **Status:** In progress (phase 1 of 6)
- **Date:** 2026-12-06
- **Issue:** none yet
- **Authors:** Marcin Polewski

## Summary

A set of Commodore 64 ROMs the project owns and publishes under its MIT licence: the KERNAL, BASIC V2, the
character set and the 1541 drive's ROM. With them the web version plays the assembly version, the BASIC version and
the disk with no file from the visitor. BASIC is a port of the source Microsoft published under the MIT License
([D2](#decisions)); the KERNAL, the drive's ROM and the character set are written and drawn here from the machine's
published interface ([D3](#decisions)); no line comes from a Commodore ROM ([D1](#decisions)). The target is
Commodore 64 BASIC V2 as programs and people know it, reached in phases, each stating what it checks
([D4](#decisions)).

## Goals and Non-Goals

- **G1.** The site's default ROM profile plays the assembly version, the BASIC version and the disk, with its menu,
  on ROMs built from this repository.
- **G2.** Every ROM is under the project's MIT licence, and a reader can check where each file comes from
  ([provenance](#provenance)).
- **G3.** A program written for a C64 finds the interface it expects: BASIC V2's statements, functions, tokens,
  error messages and number formats, the memory locations programs read and write, the vectors, the KERNAL's jump
  table, the screen editor and the serial bus.
- **G4.** Everything the game's later iterations use works: [what the game uses](#what-the-game-uses).
- **G5.** The ROMs match Commodore 64 BASIC V2 in everything observable: behaviour, timings, entry points programs
  call, its known faults and undocumented features. Each [phase](#rollout-and-phases) says how far this has come.
- **G6.** `./build/build.ps1` builds every ROM from source with 64tass and Node.js, and `./build/test.ps1` tests
  them without a browser.
- **G7.** Emulators that recognise ROMs by their first bytes accept all four.

Non-goals: ROMs that are byte for byte Commodore's, which only copying gives; other machines (VIC-20, C128, PET);
fast loaders and cartridges beyond the start-up check for one; removing the Open ROMs profile.

## Context

The web version starts vc64web with a ROM profile
([ADR-1015](../decisions/1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md)).
The default, the MEGA65 project's Open ROMs, plays only the assembly version: its BASIC doesn't run the BASIC
version, and no free 1541 ROM comes with it, so the disk needs the visitor's own Commodore ROMs
([ADR-1008](../decisions/1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md)). The
Open ROMs are under the LGPL-3.0, which the site meets by vendoring them unmodified; the project can't change them
under its own licence.

Microsoft published the source of its 6502 BASIC, version 1.1, under the MIT License in 2025. It holds the
configuration built for Commodore's PET, which Commodore 64 BASIC V2 grew from. That makes a BASIC under the MIT
licence possible without writing a floating-point package and an interpreter from nothing, and with the same
arithmetic, string handling and faults.

Constraints:

- **Licence.** Only MIT-compatible code enters the ROMs. Commodore's ROMs and their disassemblies are neither.
- **Recognition.** vc64web tells a ROM's kind by its size and first three bytes, and treats ROMs with `$4F $52` at
  two addresses as another maker's. It starts the drive's CPU at `$EAA0`, whatever the drive ROM's reset vector holds.
  `ROM_SIGNATURES` in `tools/roms-build.mjs` holds the sizes and first bytes vc64web takes, the build writes no ROM
  that fails them, and the bytes stay even when vc64web loads by slot
  ([#54](https://github.com/polewskm/c64-tank-wars/issues/54)).
- **The interface is public.** The memory map, the KERNAL's jump table, the vectors, the serial bus's protocol, the
  disk's format and the chips' registers are documented in manuals, books and datasheets. Programs depend on them,
  so the ROMs keep them.
- **Tools.** 64tass and Node.js build everything
  ([ADR-1001](../decisions/1001-64tass-and-nodejs-build-every-program-and-disk.md)).

## Design

### The ROMs

| ROM | Bytes | Made from | Specified in |
| --- | --- | --- | --- |
| `basic.rom` | 8192 | `roms/basic/`: Microsoft's source, ported by `tools/basic-port.mjs`, then changed here | [basic.md](own-roms/basic.md) |
| `kernal.rom` | 8192 | `roms/kernal/`, written here, and the end of BASIC in `roms/basic/tail.asm` | [kernal.md](own-roms/kernal.md), [iec.md](own-roms/iec.md) |
| `chargen.rom` | 4096 | `roms/chargen/glyphs.txt`, drawn here, built by `tools/chargen-build.mjs` | [chargen.md](own-roms/chargen.md) |
| `dos1541.rom` | 16384 | `roms/dos1541/`, written here | [dos1541.md](own-roms/dos1541.md), [iec.md](own-roms/iec.md) |

`roms/c64.asm` assembles BASIC and the KERNAL as one program from `$A000` to `$FFFF`, because BASIC's last routines
live in the KERNAL ROM and each calls the other by name. `tools/roms-build.mjs` runs 64tass, cuts the two ROMs out,
assembles the drive's ROM, builds the character set, checks each ROM's size, first bytes and the two addresses
above, and writes all four to `artifacts/roms/`. `./build/build.ps1` runs it before the site is built.

The set is named Tank Wars ROMs. BASIC's banner reads `**** TANK WARS BASIC V2 ****`: it names no other maker.

### What the game uses

| Iteration | Uses, or is expected to use |
| --- | --- |
| [#2](https://github.com/polewskm/c64-tank-wars/issues/2), built | Assembly: a `SYS` line; `$01` set to `$36` with the KERNAL kept; `GETIN` and the keyboard buffer's count at `$C6`, which the KERNAL's interrupt fills; the NMI vector at `$0318` with `$F6BC`, `STOP` and the warm start at `$FE66` for RUN/STOP with RESTORE; the character ROM, copied with interrupts off. BASIC: `POKE`, `PEEK`, `GET`, `WAIT`, `PRINT` with control characters, `SIN`, `COS`, `SQR`, `ABS`, `INT`, `FOR`, `GOSUB`, `ON`, `READ`, `DATA`, `DIM`, arrays and strings, and the top of BASIC lowered through `$37/$38` with `CLR`. |
| [#9](https://github.com/polewskm/c64-tank-wars/issues/9), built | The disk: `LOAD"*",8` typed by the page; the menu's `LOAD"name",8` and `RUN`, which it prints and starts through the keyboard buffer at `$0277` and `$C6`; the messages `LOAD` prints, on whose rows the menu counts; `$0291`; screen memory at `$0400`. |
| [#3](https://github.com/polewskm/c64-tank-wars/issues/3) Terrain | A character set copied from the ROM at `$D000` with the interrupt off and `$01` switched, `$D018`, `INPUT`, `DIM`. |
| [#4](https://github.com/polewskm/c64-tank-wars/issues/4) Wind, [#7](https://github.com/polewskm/c64-tank-wars/issues/7) Weather | `RND`, arithmetic, number formats in `PRINT`. |
| [#5](https://github.com/polewskm/c64-tank-wars/issues/5) Computer opponent | `SQR`, `ATN`, `LOG`, `EXP`, `TI` as a clock. |
| [#6](https://github.com/polewskm/c64-tank-wars/issues/6) Sound | The SID through `POKE`: the ROMs touch it only at reset. |
| [#8](https://github.com/polewskm/c64-tank-wars/issues/8) XC=BASIC | A compiled program's calls through the jump table, and whichever of BASIC's arithmetic routines its runtime calls at their published addresses ([phase 3](#rollout-and-phases)). |
| [#10](https://github.com/polewskm/c64-tank-wars/issues/10) Weapons, money, players | More of BASIC's strings and arrays, `DEF FN`, a program that loads another, and, if scores are kept, writing to the disk ([phase 4](#rollout-and-phases)). |

### The site

`web/src/rom-profiles.json` gains **Free: Tank Wars ROMs**, the default, which fills all four slots and plays all
three programs. `tools/site-build.mjs` copies the four ROMs from `artifacts/roms/` to the site's `tank-wars-roms/`
with the project's licence and `roms/NOTICE.md`. Free: MEGA65 Open ROMs and Your own ROMs stay.

The page keeps the chosen profile under `tankwars.rom-profile`, and stores the default there on a first visit, so a
visitor from before this default holds `open-roms` without having chosen it. The page therefore also keeps the
default it last met, under `tankwars.rom-default`. On a visit where that isn't the current default, a kept
`open-roms` with none of its slots replaced becomes the current default, once; every other kept choice stays.

The page starts the disk by typing `LOAD"*",8`, waiting until BASIC's end-of-program pointer at `$2D/$2E` moves,
and typing `RUN`. It reads the emulated machine's memory, so the start doesn't depend on how a drive's ROM times
the bus: vc64web's own wait counts two busy periods on the bus, which a drive ROM written here needn't show.

### Provenance

What may be used, and how:

1. **As code:** Microsoft's BASIC for the 6502 (`microsoft/BASIC-M6502`, MIT), vendored byte for byte in
   `vendor/ms-basic/` with its licence. Its copyright notice and licence text go wherever the ROMs go, in
   `roms/NOTICE.md`.
2. **As method and ideas, with credit:** Pascuals-BASIC and Pascual_DOS-1541 (both MIT): how to port Microsoft's
   source, and that a small free drive ROM is possible. No file of theirs is in the ROMs.
3. **As notes on the interface only:** the MEGA65 project's Open ROMs (LGPL-3.0) and vc64web (GPL-3.0). No code,
   table or data of theirs is copied.
4. **As facts:** published documentation of the interface: manuals, books and datasheets on the memory map, the
   jump table, the vectors, the character codes, the bus, the disk and the chips, and the words the machine prints.
   Programs and people depend on those words and on which rows they land, so the ROMs print the same ones.
5. **Never:** Commodore's ROM images, their disassemblies and commented listings. They are not read while writing
   or reviewing this code, and are never in the repository, the build, the tests or the site.

Each source file's first comment says where it comes from. In `roms/basic/`, a change to Microsoft's code carries a
comment beginning `; C64:`. A test's expected output comes from published behaviour, never from a ROM image. Every
glyph is drawn here. "Commodore 64" names only the machine the ROMs are for.

### Verification

- **The test machine.** [`tools/c64sim/`](own-roms/simulator.md) is a C64 and a 1541 in Node.js. Its own tests
  check it against software it didn't come with: the Open ROMs and the game.
- **ROM tests.** `tools/roms-*.test.mjs` run the ROMs on it: the KERNAL's routines by call, BASIC by typing
  programs and reading the screen, the drive by loading from the game's disk, and the game itself, on a PAL and an
  NTSC machine ([ADR-1002](../decisions/1002-the-game-targets-a-stock-c64-pal-or-ntsc.md)).
  `./build/test.ps1` runs them all.
- **The real emulator.** `node tools/site-try.mjs` opens the built site in a headless browser and plays each
  program on vc64web with the Tank Wars ROMs, reading the emulator's memory to see the game start. It needs a
  browser, so a person or an agent runs it before a change to the ROMs lands; `./build/test.ps1` doesn't. Its `roms`
  check reads the emulator's console to see that vc64web takes all four ROMs from the page, and again from its own
  storage after a reload.

## Security Analysis

| Threat | Mitigation | What remains |
| --- | --- | --- |
| Code from a Commodore ROM, or from a GPL or LGPL project, enters the ROMs | The [provenance](#provenance) rules; each file's stated origin; `; C64:` comments on every change to the port; the review checklist of each plan | Trust in the people and agents who write the ROMs |
| The vendored Microsoft source differs from the published one | `tools/vendor.mjs` pins the commit and each file's SHA-256, and `./build/test.ps1` checks them | Trust in Microsoft's repository at the pinned commit |
| A ROM on the site differs from its sources | The site's ROMs are copied from `artifacts/roms/`, built in the same run, and `tools/site.test.mjs` compares them and fails on a ROM no profile names | None beyond the build tools |
| A Commodore ROM ends up on the site | As today: only ROMs a built-in profile names are on the site, and those are vendored with a licence or built here | None |
| A program or disk image misuses the ROMs | The ROMs run inside the emulator, in the browser's sandbox, and handle only what the visitor loads | None: the ROMs are no security boundary |

## Failure Modes

| Failure | Impact | Detection | Response |
| --- | --- | --- | --- |
| A region of the KERNAL outgrows its addresses | The build fails | 64tass names the region | Move routines to `kernal/pool.asm`, as [kernal.md](own-roms/kernal.md#layout) says |
| A line of the port was translated wrongly | BASIC miscalculates or crashes | The BASIC tests' arithmetic and printing | Fix `roms/basic/`, and `tools/basic-port.mjs` with a test |
| The drive's ROM works on the test machine and not in vc64web | The disk doesn't load on the site | `tools/site-try.mjs` | Make the test machine show the difference, then fix the ROM |
| An emulator update stops recognising a ROM | The site shows no picture | `tools/site-try.mjs` after each vc64web update | Change the ROM's first bytes to what the emulator reads |
| A program behaves differently than on Commodore's ROMs | A game or tool fails | A report, or a later phase's tests | Add the case to the tests from published behaviour, then fix |
| BASIC and the KERNAL hold `$4F $52` at the two addresses | vc64web treats the set as another maker's | `tools/roms-build.mjs` fails | Move a byte |

## Decisions

- **D1.** The project has its own ROMs under MIT, built from `roms/`, with nothing from a Commodore ROM.
  Options: keep asking visitors for Commodore's ROMs; vendor another free set. Other sets are under copyleft
  licences or incomplete, and none plays the disk.
- **D2.** BASIC is Microsoft's published source, ported mechanically and then changed here to Commodore 64 BASIC V2.
  Options: write a BASIC from nothing, as the Open ROMs do; port Microsoft's. The port keeps the arithmetic and the
  faults programs rely on, and its licence is MIT.
- **D3.** The KERNAL, the drive's ROM and the character set are written and drawn here from the published interface.
  No MIT source for them exists that the project could build on with a provenance it can show.
- **D4.** Compatibility is with the interface, in phases. Phase 1 fixes the addresses the emulator, the game and
  everyday programs use: the jump table, the vectors, the interrupt's exits, the start addresses. Later phases move
  further routines to their published addresses and match timings.
- **D5.** The ROMs are tested on a machine of the project's own in Node.js, and tried on the real emulator by a
  script. Options: test only in a browser; vendor an emulator for tests. A small machine keeps the tests in
  `./build/test.ps1`, fast and without a browser.
- **D6.** Tank Wars ROMs are the default profile; the Open ROMs stay as a profile. A visitor's chosen profile stays,
  and one who only ever had the earlier default, with no slot replaced, moves to the new one once. Options: leave
  every kept value alone, which would hide the new default from everyone who has visited.
- **D7.** The first drive ROM reads only. The game loads and never saves; writing comes in phase 4.
- **D8.** The sources live in `roms/`, the built ROMs in `artifacts/roms/`, and on the site in `tank-wars-roms/`.

The decisions are recorded in
[ADR-1016](../decisions/1016-the-default-roms-are-the-projects-own-built-from-this-repository.md).

## Open Questions

- **Q1.** Whether the ROMs move to a repository of their own once other projects want them.
- **Q2.** How tape and RS-232 fit the KERNAL's 8192 bytes beside phase 1's code.
- **Q3.** What the comparison of phase 6 records about a Commodore ROM's behaviour, so that results can be shared
  without sharing anything of the ROM.
- **Q4.** Which of BASIC's routines XC=BASIC's runtime calls. Decided with
  [#8](https://github.com/polewskm/c64-tank-wars/issues/8).

## Rollout and Phases

Phase 1 is built: the test machine, the four ROMs, the build tool, the site's default profile and
`tools/site-try.mjs`. Each phase below is a release; its epic is filed when the phase before it lands.

1. **The site plays everything.** The four ROMs, the test machine, the tests of the KERNAL, of BASIC V2's
   statements, functions, errors and number formats, of the disk and of the game on PAL and NTSC, and the default
   profile on the site.
2. **BASIC V2, statement by statement.** A test for every statement, function, operator and error, for the
   screen editor's keys and modes, and for each known fault and undocumented feature of BASIC V2, one by one, from
   published descriptions.
3. **Published addresses.** BASIC's and the KERNAL's documented entry points, such as the arithmetic routines
   machine-code programs call, sit at their published addresses, and every vector's default is the published one.
4. **Devices.** The drive writes: `SAVE`, files opened for writing, scratch, rename, format and validate. Tape and
   RS-232 in the KERNAL.
5. **Timings.** The interrupt's length, the serial bus's and the drive's speeds, the cursor's blink and the clock
   match a C64's, on PAL and NTSC.
6. **Comparison.** A tool that a person who owns Commodore's ROMs runs on their own machine, which plays the same
   programs on both sets and reports each difference. No Commodore ROM enters the repository for it.

## References

- Microsoft's BASIC for the 6502: <https://github.com/microsoft/BASIC-M6502>, MIT.
- Pascuals-BASIC, <https://github.com/Pascual-Candel-Palazon/Pascuals-BASIC>, and Pascual_DOS-1541, MIT.
- The MEGA65 project's Open ROMs: <https://github.com/MEGA65/open-roms>, LGPL-3.0.
- vc64web, the emulator the site embeds
  ([ADR-1007](../decisions/1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md)).
- The annexes: [basic.md](own-roms/basic.md), [kernal.md](own-roms/kernal.md), [iec.md](own-roms/iec.md),
  [dos1541.md](own-roms/dos1541.md), [chargen.md](own-roms/chargen.md), [simulator.md](own-roms/simulator.md).
- The [1541 disk format](http://unusedino.de/ec64/technical/formats/d64.html) and the
  [64tass manual](https://tass64.sourceforge.net/).
- [The game's design](game-design.md).
