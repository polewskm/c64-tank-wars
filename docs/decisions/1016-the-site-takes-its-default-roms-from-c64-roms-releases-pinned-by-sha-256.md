# 1016. The site takes its default ROMs from c64-roms releases, pinned by SHA-256

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** Marcin Polewski
- **Amends:** 1008, 1015

## Context

- The MEGA65 Open ROMs, the default profile of
  [ADR-1015](1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md), play only the
  assembly version, and they are LGPL.
- Commodore's ROMs can't be served from the site, so on Open ROMs the BASIC version and the disk need the visitor's
  own files.
- [NCodeGroup/c64-roms](https://github.com/NCodeGroup/c64-roms), a public repository of NCode Group under the MIT
  License, holds the sources of a KERNAL, a Commodore 64 BASIC V2 ported from Microsoft's MIT-licensed BASIC for the
  6502, a character set and a 1541 DOS, with their tests and the rules for where their code may come from. Each of
  its releases attaches `kernal.rom`, `basic.rom`, `chargen.rom`, `dos1541.rom`, `LICENSE.txt`, `NOTICE.md` and
  `SHA256SUMS`, and a published release's files can't be replaced (release v0.1.0, read 2026-12-07).
- `NOTICE.md` links the licence as `../LICENSE.txt`, its place in that repository.
- vc64web's `disk_loading_finished()` counts bus activity that a DOS need not show.

## Decision

The site's default ROM set is the C64 ROMs of one NCodeGroup/c64-roms release, vendored and pinned by SHA-256.

1. The default ROM profile is **Free: Tank Wars ROMs**: the release's `kernal.rom`, `basic.rom`, `chargen.rom` and
   `dos1541.rom`. It plays the assembly version, the BASIC version and the disk. This amends decisions 1 and 2 of
   ADR-1008 and decision 1 of ADR-1015, whose default is the Open ROMs.
2. `tools/vendor.mjs` names the release's tag in `ROMS_RELEASE` and pins each file's SHA-256 in `DOWNLOADS`.
   `node tools/vendor.mjs fetch vendor/tank-wars-roms` downloads the files and refuses one whose hash differs, and
   they are committed in `vendor/tank-wars-roms/` like every other vendored file, so a build needs no network and
   `./build/test.ps1` checks them offline.
3. This repository holds no ROM source, builds no ROM and tests none on a machine of its own: a ROM changes in
   NCodeGroup/c64-roms, and reaches the site through a release there and a new pin here.
4. The site serves the folder at `tank-wars-roms/`, with `LICENSE.txt` beside the ROMs and the notices at
   `roms/NOTICE.md`, their path in c64-roms, so the notices' link reaches the ROMs' licence and not the game's. The
   page links both.
5. A built-in profile's ROMs are vendored with their licence either at a pinned commit, listed in the folder's
   `vendored.json`, or as pinned downloads, listed in `DOWNLOADS`. This amends decision 2 of ADR-1015, which names
   a pinned commit and the weekly vendor check: that check doesn't watch c64-roms' releases, so the pin moves by
   hand.
6. The Open ROMs stay as a profile, and a chosen profile stays. A visitor whose kept profile is the Open ROMs with
   no slot replaced, in a browser that hasn't met the current default, moves to the default once; the page keeps the
   default it last met under `tankwars.rom-default`.
7. The page starts a disk by typing `LOAD"*",8`, waiting until BASIC's end-of-program pointer at `$2D/$2E` moves,
   and typing `RUN`.
8. `node tools/site-try.mjs` plays the built site in a headless browser: vc64web takes each of the four ROMs the
   page hands it, and again from its storage after a reload, and the assembly version, the BASIC version and the
   disk start. It runs before a new pin, a change to the page's start code or a vc64web update lands.

## Options considered

- **Build the ROMs in this repository:** the game would carry a second product, its test machine and its provenance
  rules, and no other project could take the ROMs without the game.
- **A git submodule of c64-roms:** it pins sources, not the tested files of a release, so the build here would
  assemble the ROMs again, and a checkout without submodules builds no site.
- **Download the files at each build, uncommitted:** every build and every Pages deployment would need the network
  and GitHub's release storage, for 40 KB.
- **Keep the Open ROMs as the default:** the BASIC version and the disk stay out of reach.
- **Ask every visitor for Commodore's ROMs:** the default would play nothing.

## Consequences

- A fix to a ROM reaches the site in two steps: a c64-roms release, then its tag and hashes in `tools/vendor.mjs`
  and `vendor/tank-wars-roms/README.md`.
- Nothing tells this repository that c64-roms has a newer release until the weekly vendor check watches it.
- The game is tested on the ROMs only in the real emulator, by `tools/site-try.mjs`, which needs a browser.
- A new pin may be needed when vc64web changes how it knows a ROM.

## References

- [vendor/tank-wars-roms/README.md](../../vendor/tank-wars-roms/README.md), `tools/vendor.mjs`,
  `tools/site-build.mjs` and `tools/site-try.mjs`.
- [ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md),
  [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md),
  [ADR-1012](1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md) and
  [ADR-1015](1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md).
- NCodeGroup/c64-roms, release [v0.1.0](https://github.com/NCodeGroup/c64-roms/releases/tag/v0.1.0).
- Issue [#54](https://github.com/polewskm/c64-tank-wars/issues/54).
