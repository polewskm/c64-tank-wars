# 1008. Open ROMs boot the web version, and Commodore's ROMs come from the visitor

- **Status:** Accepted (amended by 1011, 1015, 1016)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

Commodore's KERNAL, BASIC, character and 1541 ROMs aren't freely redistributable: Debian's `vice` package leaves them
out because their copyright holder doesn't permit redistribution
([packages.debian.org](https://packages.debian.org/stable/otherosfs/vice), read 2026-12-05). The BASIC version is
stock BASIC V2 and runs unchanged, its `SIN`/`COS` barrel drawing included
([ADR-1000](1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md)); the assembly version keeps the
KERNAL for the keyboard and the interrupt; the disk loads from an emulated 1541.

The check (2026-12-05): VICE 3.10 `x64sc` ran v1.0.0's release files `tankwars-v1.0.0.prg` and
`tankwars-basic-v1.0.0.prg` (built from `src/v1`) on PAL and NTSC, with VICE's own ROMs and with Open ROMs' generic
build (`bin/kernal_generic.rom`, `bin/basic_generic.rom`, `bin/chargen_openroms.rom` of MEGA65/open-roms, release
DEV.210823.FC.1, unchanged at commit `ad178dbe` of 2026-05-16).

- With VICE's ROMs both programs start and play.
- With Open ROMs the assembly version starts, takes keys through the KERNAL's `GETIN` and plays to a winning hit (angle
  45, power 75: "PLAYER 1 WINS!") on PAL and on NTSC.
- With Open ROMs the BASIC version stops at once with `?NOT IMPLEMENTED ERROR IN 30`: Open ROMs' BASIC sends `FOR`,
  `NEXT`, `DATA`, `READ`, `GOSUB`, `RETURN`, `ON`, `DEF`, `GET`, `INPUT`, `OPEN` and `CLOSE`, among others, to that
  error (`src/basic/basic_commands/cmd__unimplemented.s` at commit `ad178dbe`), and its `STATUS.md` lists numeric
  variables and expressions as missing.
- Open ROMs has no 1541 ROM, as vc64web's documentation also says.

## Decision

1. The web version boots Open ROMs, the MEGA65 project's free ROMs (LGPL-3.0): the generic build's `kernal_generic.rom`,
   `basic_generic.rom` and `chargen_openroms.rom`, vendored unmodified in `vendor/open-roms/` at one commit of
   `MEGA65/open-roms`, with its `LICENSE`, `COPYING` and `COPYING.LESSER` and a `README.md` naming the commit, served
   from the same site and handed to the emulator
   ([ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md)). With them the page plays the
   assembly version, which the emulator puts straight into memory and runs, with no drive.
2. The BASIC version and the disk need Commodore's ROMs. The page offers them once the visitor has given the emulator
   their own KERNAL, BASIC, character and 1541 ROMs through vc64web's ROM dialog, which keeps them in the browser's
   storage (IndexedDB) for later visits; until then the page says which files it needs and why.
3. No Commodore ROM is ever in the repository, the build or the site. The weekly check of ADR-1007 covers
   `vendor/open-roms/` too.

## Options considered

- **Open ROMs alone:** free, but runs only the assembly version and loads no disk.
- **ROMs an emulator ships under a licence that allows it:** none found. VICE ships Commodore's ROMs, which Debian
  strips, and EmulatorJS's VICE core carries the same.
- **Only ROMs the visitor supplies:** everything runs, but a visitor without ROMs, as on most phones, plays nothing.
- **Open ROMs, and the visitor's ROMs for the rest (chosen):** everyone plays the assembly version at once, and a
  visitor with ROMs plays everything.
- **A BASIC V2 ROM built from Microsoft's MIT-licensed 6502 BASIC (`microsoft/BASIC-M6502`):** its source targets other
  machines, not the C64, and making a C64 BASIC from it is a project of its own, the one Open ROMs is working on.

## Consequences

- Story #23's page starts with the assembly version, and its test of the BASIC version and the disk uses the tester's
  own ROMs, which never enter the repository.
- The disk menu
  ([ADR-1010](1010-each-disk-starts-with-a-basic-v2-menu-from-its-version-folder.md)) runs only on Commodore's ROMs
  too.
- The assembly version runs on Open ROMs while it calls the KERNAL through its jump table, and its RUN/STOP and RESTORE
  handler, which calls `$F6BC` and `$FE66` inside Commodore's KERNAL, wasn't tried there, so #23 tries it.
- When Open ROMs' BASIC runs `src/v1/basic/tankwars.bas` unchanged (its `LICENSE` already names BASIC files under
  Microsoft's MIT licence), a record that amends this one boots the BASIC version on it too.

## References

- [ADR-1000](1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md),
  [ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md) and
  [ADR-1010](1010-each-disk-starts-with-a-basic-v2-menu-from-its-version-folder.md).
- <https://github.com/MEGA65/open-roms> and its `STATUS.md`.
- <https://github.com/microsoft/BASIC-M6502>.
- <https://github.com/vc64web/virtualc64web/wiki/vc64webplayer_roms>.
- The Debian link above.
