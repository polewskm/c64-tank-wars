# 1016. The default ROMs are the project's own, built from this repository

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Marcin Polewski
- **Amends:** 1008, 1015

## Context

- The MEGA65 Open ROMs, the default profile of
  [ADR-1015](1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md), play only the
  assembly version, and they are LGPL.
- Commodore's ROMs can't be served from the site, so the BASIC version and the disk need the visitor's own files.
- Microsoft published its 6502 BASIC source under the MIT License, and Commodore 64 BASIC V2 descends from it.

## Decision

The site's default ROM set is the project's own, built from this repository.

1. The site's default ROM profile is **Free: Tank Wars ROMs**, built from `roms/` under the MIT License: BASIC ported
   from Microsoft's source and changed into BASIC V2, and the KERNAL, the 1541 DOS and the character set written from
   the published interface.
2. No Commodore ROM, listing or disassembly is used or consulted, and no GPL or LGPL code is copied.
3. A built-in profile's ROMs are either vendored with their licence or built from `roms/` and served with
   `LICENSE.txt` and `NOTICE.md`. This amends the rule of ADR-1008 and ADR-1015 that they are vendored.
4. The Open ROMs stay as a profile, and a chosen profile stays. A visitor who only had the earlier default, with no
   slot replaced, moves to the new default once, which the page tracks under `tankwars.rom-default`.
5. The page starts a disk by watching BASIC's end-of-program pointer at `$2D/$2E`.
6. The ROMs are tested on the project's own test machine in `tools/c64sim/` and tried on vc64web with
   `tools/site-try.mjs`.
7. Each ROM has its slot's exact size and begins with three bytes that vc64web's `RomFile::signatures` lists for that
   slot (`$94 $E3 $7B`, `$A9 $93 $20`, `$00 $3C $66` and `$97 $AA $AA`), never with `$FF`. It keeps them when vc64web
   loads by the slot a caller names, because its ROM dialog, dropped files, desktop VirtualC64 and older builds go by
   them ([#54](https://github.com/polewskm/c64-tank-wars/issues/54)). `ROM_SIGNATURES` in `tools/roms-build.mjs` holds
   the table and its source's address.

## Options considered

- **Keep the Open ROMs as the default:** the BASIC version and the disk stay out of reach.
- **Take another project's free ROMs whole:** their licences and their sources are not this project's to keep in step.
- **Ask every visitor for Commodore's ROMs:** the default would play nothing.
- **A clean-room BASIC written from scratch:** more work, and none of Microsoft's tested arithmetic and string code.

## Consequences

- The project maintains ROM sources and a test machine.
- Fidelity grows by phases, as [docs/designs/own-roms.md](../designs/own-roms.md) lays out.
- A fix may be needed when vc64web changes how it knows a ROM.

## References

- [docs/designs/own-roms.md](../designs/own-roms.md) and its annexes.
- [ADR-1001](1001-64tass-and-nodejs-build-every-program-and-disk.md),
  [ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md),
  [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md) and
  [ADR-1015](1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md).
- Microsoft's 6502 BASIC repository, `microsoft/BASIC-M6502` on GitHub.
- Issue [#54](https://github.com/polewskm/c64-tank-wars/issues/54).
