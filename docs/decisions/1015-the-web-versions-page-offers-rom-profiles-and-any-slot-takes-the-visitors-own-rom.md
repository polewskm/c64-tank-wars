# 1015. The web version's page offers ROM profiles, and any slot takes the visitor's own ROM

- **Status:** Accepted (amended by 1016)
- **Date:** 2026-12-06
- **Deciders:** Marcin Polewski
- **Amends:** 1008, 1011

## Context

The emulator has four ROM slots: KERNAL (8192 bytes), BASIC (8192), character set (4096) and the 1541 drive (16384).
[ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md) boots Open ROMs, which play
only the assembly version. Decision 2 of
[ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md) has the page ask
the visitor for all four files, and read vc64web's `localStorage` to choose between Open ROMs and the visitor's.

- vc64web keeps one set, the last it is handed, under `kernal_rom.bin`, `basic_rom.bin`, `char_rom.bin` and
  `vc1541_rom.bin`.
- Each set's BASIC calls into its own KERNAL: Open ROMs' BASIC uses its KERNAL's internals, and Pascual's BASIC keeps
  code in its KERNAL ROM at `$E000`. The character set and the 1541 ROM stand alone.
- More free sets, such as Pascual's ([#52](https://github.com/polewskm/c64-tank-wars/issues/52)), need room in the
  panel.

## Decision

The page offers ROM profiles, and any slot of any profile takes a file of the visitor's own.

1. The profiles are in `web/src/rom-profiles.json`: each has an id, a name, a site path for each slot its own ROMs
   fill, and the programs those ROMs play. **Free: MEGA65 Open ROMs**, the default, plays the assembly version.
   **Your own ROMs** holds no ROM.
2. A built-in profile holds only ROMs the site may serve: each is vendored unmodified at a pinned commit, with its
   licence, through `tools/vendor.mjs`, and the weekly vendor check covers it. `tools/site.test.mjs` fails on a `.rom`
   or `.bin` file on the site that no profile names.
3. Any slot of any profile takes a file of the visitor's, of the slot's size. The page keeps it in `localStorage`
   under `tankwars.rom.<profile id>.<slot>` as `{name, base64}`, keeps the chosen profile under
   `tankwars.rom-profile`, and hands the file only to the emulator, in the `load` message. The panel marks each
   replaced slot, and one click puts the profile's ROM back.
4. The programs offered: with no slot replaced, the programs the profile's own ROMs play; with a slot replaced, each
   program whose slots the profile's ROMs and the visitor's files all fill (`PROGRAM_NEEDS` in `web/src/roms.ts`).
   Whether a program then runs depends on the visitor's ROMs.
5. The panel warns when exactly one of KERNAL and BASIC is replaced and the other slot holds the profile's own ROM.
6. Each `load` message hands every filled slot. When the profile, its ROMs or the visitor's files change, the page
   restarts the program played, or the first one offered when it is no longer offered.
7. On a visit with no kept profile, when vc64web keeps all four ROMs, they become the slots of Your own ROMs, and the
   page picks that profile.

## Options considered

- **Four Commodore fields (ADR-1011 decision 2):** one set, all four before anything else, and no room for free sets.
- **The list in TypeScript only:** the Node site test can't read it.
- **vc64web's storage alone:** one set shared by every profile, replaced by each load.
- **IndexedDB:** asynchronous, while about 49 KB of base64 for a full profile fits `localStorage`.
- **Offering only a profile's own programs after a replacement:** the visitor can't try a combination.

## Consequences

- A free profile is a `SOURCES` entry in `tools/vendor.mjs`, its `vendor/` folder with licence and README, and an
  entry in `rom-profiles.json`.
- Clearing the site's data drops the visitor's files. With storage refused, they play for that visit only, and the
  panel says so.
- A mismatched pair shows as the emulator failing, which the warning names.

## References

- [ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md),
  [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md) and
  [ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md).
- Issues [#51](https://github.com/polewskm/c64-tank-wars/issues/51) and
  [#52](https://github.com/polewskm/c64-tank-wars/issues/52).
- `web/src/rom-profiles.json`, `web/src/roms.ts`, `web/src/App.tsx` and `tools/site.test.mjs`.
