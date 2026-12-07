# Design: C64 Tank Wars

- **Status:** In progress (phase 1 of 9)
- **Date:** 2026-12-05
- **Issue:** [#2](https://github.com/polewskm/c64-tank-wars/issues/2) and the epics after it
- **Authors:** Marcin Polewski

## Summary

An artillery duel for the Commodore 64 in the style of Kenny Morse's Tank Wars (1990, MS-DOS): tanks on a
landscape take turns setting a barrel angle and a shot's power, and the shell flies under gravity and wind. It is
written twice, in BASIC V2 and in 6502 assembly ([D1](#decisions)), built by 64tass and Node.js scripts
([D2](#decisions)), for any stock C64, PAL or NTSC ([D3](#decisions)), and grows one playable iteration at a time,
each a release.

## Goals and Non-Goals

- **G1.** Every iteration is playable on its own, ships as a GitHub release with `.prg` and `.d64` files, and stays in
  the repository as a folder of its own.
- **G2.** The BASIC V2 and assembly versions offer the same game in each iteration, each in its own style and speed.
- **G3.** One or two human players, or the computer against either, with computer against computer as a demo.
- **G4.** Angle and power are the controls, with the joystick in either port or the keyboard ([D4](#decisions)).
- **G5.** Terrain, wind and later weather are settings chosen on the setup screen.
- **G6.** It runs on VICE, on web emulators that take a `.prg` or `.d64`, and on the C64 Ultimate:
  [README.md](../../README.md#play-it) says how on each.
- **G7.** Anyone can rebuild every release from this repository with 64tass and Node.js.

Non-goals: copying the original's code, graphics or text (this is a tribute, not a port); fast loaders, cartridges or
memory expansions; more than two players before [#10](https://github.com/polewskm/c64-tank-wars/issues/10).

## Context

The original Tank Wars has a status bar across the top with the angle, the power, the weapon, whose turn it is, and
the wind's direction and speed; a randomly generated landscape; two to ten players, any of them computer-controlled with
seven computer styles; and a shop of eighteen weapons between rounds
([MobyGames](https://www.mobygames.com/game/67542/tank-wars/), read 2026-12-05). This project keeps the duel at its
heart and adds the rest in iterations.

A C64 has a 1 MHz 6502, 64 KB of RAM, the VIC-II (320×200 hi-res bitmap, 40×25 characters, 8 hardware sprites) and the
SID. BASIC V2 runs on the order of a thousand simple statements a second, so the BASIC version leans on what the
hardware does for free: sprites move with one `POKE`, characters draw terrain eight pixels at a time.

## Design

### The screen and the rules

- 320×200 pixels, `y` growing downwards. The top 16 pixels (two character rows) are the status line; the battlefield
  is below it.
- Each tank is a 24×21 sprite: hull and tracks in its bottom rows, a dome, and a barrel of 8 pixels from the pivot at
  sprite pixel (12, 15), drawn at the current angle.
- The angle runs 0–180 degrees: 0 points right, 90 up, 180 left. Power runs 0–100.
- A turn: the player sets angle and power and fires; the shell flies until it hits a tank, the ground, or leaves the
  battlefield at the left or right edge. Flying above the top edge is allowed: the shell comes back down.
- Iteration 1: one hit on the other tank wins. Health and blast damage arrive with terrain
  ([#3](https://github.com/polewskm/c64-tank-wars/issues/3)).

### Physics (both versions)

Positions are in pixels with a fraction, velocities in pixels per step, and one step runs per video frame in the
assembly version.

| Quantity | Value |
| --- | --- |
| Gravity | 12/256 ≈ 0.047 px/step² |
| Launch speed | power × 11/256 px/step (4.3 at power 100) |
| Muzzle | 8 px from the pivot along the barrel |
| Wind ([#4](https://github.com/polewskm/c64-tank-wars/issues/4)) | wind × 1/512 px/step², wind from −10 to +10 |

At power 100 and 45 degrees a shell travels about 390 pixels and rises about 100, so every target on the screen is in
reach. Each step adds the velocity to the position, then gravity (and wind) to the velocity. The assembly version
does this in 8.8 fixed point: angles index tables of 176 × cos θ for θ from 0 to 90 that 64tass computes, and the
quadrant picks the signs. BASIC does the same arithmetic in floating point.

### Assembly version (64tass)

- **Memory:** the program loads at `$0801` behind a `SYS` line. The VIC-II uses bank 2 (`$8000`–`$BFFF`): colours
  (the screen matrix) at `$8000`, sprite shapes from `$8400`, the bitmap at `$A000`. BASIC's ROM is switched out
  (`$01 = $36`) so the CPU can read and write the bitmap underneath it, while the KERNAL stays for the keyboard and the
  interrupt. `$9000`–`$9FFF` holds data only the CPU reads (the VIC-II sees the character ROM there): the copy of the
  character set the status line is drawn with, and the terrain's height map.
- **Terrain:** one byte per pixel column, the `y` of the ground's top. Drawing writes whole bitmap bytes, column of
  cells by column of cells, from the eight heights each cell covers, so it never reads the bitmap back; a crater
  redraws only the cells it touched.
- **Status line:** text drawn into the bitmap from the ROM character set.
- **Timing:** the main loop waits for raster line 250, which every PAL and NTSC C64 has, once per frame.
- **Sprites:** 0 and 1 are the tanks, 2 the shell, 3 the explosion (double size). The barrel's 37 angles (every
  5 degrees) are generated at start-up into the sprite area.

### BASIC V2 version

- **Memory:** the screen stays at `$0400` with the ROM characters, and the top of BASIC is lowered to `$3000` so the
  sprite shapes can live at `$3000`–`$37FF`. Custom characters for terrain come with
  [#3](https://github.com/polewskm/c64-tank-wars/issues/3) ([D5](#decisions)).
- **Terrain:** iteration 1's flat ground is a row of solid characters. From #3, terrain is drawn with characters that
  fill a cell from the bottom, two 4-pixel half-columns per character, from a height map of 80 columns.
- **Barrel:** 13 frames (every 15 degrees) are drawn into sprite memory with `SIN` and `COS` at start-up, which takes a
  few seconds and says so.
- **Screen:** a blue background with the ROM characters: the status line in the current player's colour, the ground two
  rows of reversed spaces, green over brown.
- **Speed:** BASIC runs about 16 loops of the flight a second, so each loop takes three of the assembly version's steps:
  the velocity is tripled, gravity multiplied by nine, and the vertical start speed raised by three times gravity,
  which puts the shell on exactly the assembly version's path at every third step. A shell then moves up to 13 pixels a
  loop, more than a tank is tall, so any position at or below the top of a tank's box, within 9 pixels of its centre,
  hits it.

### Controls

| Action | Joystick (either port) | Keyboard |
| --- | --- | --- |
| Barrel left / right | left / right | cursor left / right |
| More / less power | up / down | cursor up / down |
| Fire | fire button | RETURN or SPACE |

Holding a direction repeats it, faster the longer it is held. A joystick in port 1 shares wires with the keyboard, so
while it is pushed the keyboard is ignored and its buffer emptied, which stops it typing phantom keys.

In the web version, every gamepad and, on a touch screen, a joystick and fire button the page shows by the emulator
steer joystick port 2: the left stick or the d-pad gives the directions, and A, B, X, Y, the shoulder buttons and the
triggers fire ([D13](#decisions)).

### Build and release

Each iteration is a major version with a folder of its own, `src/v<major>`, holding its `basic/tankwars.bas`,
`asm/tankwars.asm` and `menu/menu.bas` ([D6](#decisions)); fixes and small additions are patch and minor releases made
in place. `./build/build.ps1` builds every folder into `artifacts/<folder>/`: 64tass assembles `tankwars.prg`,
`tools/basic-tokenize.mjs` tokenizes `tankwars-basic.prg` and the menu's `menu.prg`, and
`tools/d64-write.mjs` writes the three to `tankwars.d64`, the menu first ([D2](#decisions)). CI runs it on every pull
request; each GitHub release carries the three files built from the folder that holds its version, which
`tools/iterations.mjs <version>` names. Then `tools/release-links.mjs` points each relative link in the release's notes
at its file at the release's tag, so the links work on the release page.

The disk's first file, `MENU`, is a BASIC V2 menu ([D10](#decisions)), so `LOAD"*",8` and `RUN`, or an emulator's
autostart, show the title, the folder's version, such as `v1`, and the disk's two programs. Up and down move its marker
and fire picks, on a joystick in either port or on the keys (cursor up and down, RETURN or SPACE), as in the game's
[controls](#controls). While the joystick in port 1 is pushed the keyboard is ignored and its buffer emptied, and
because pushing it can also switch the character set, the menu locks SHIFT and C= from switching it and leaves them
locked for the game. Once both joysticks are let go, the menu prints `LOAD"<name>",8` on row 2 and `RUN` on row 7, puts
two RETURNs in the keyboard buffer and ends: BASIC's direct mode loads the program with its own pointers and runs it.
The menu runs on the Tank Wars ROMs and on Commodore's ([D8](#decisions)).

`./build/build.ps1` also builds the web version. pnpm installs the page's packages from `web/pnpm-lock.yaml` and
Vite builds its TypeScript, React and MUI sources in `web/` into `artifacts/web/` ([D12](#decisions)); then
`tools/site-build.mjs` writes `artifacts/site/`: each version folder's page at `<folder>/`, with its
`tankwars.prg`, `tankwars-basic.prg` and `tankwars.d64`, the newest folder's page at the root, and once for every
page the page's `assets/`, the emulator from `vendor/vc64web/` in `vc64web/`, the Tank Wars ROMs with their licence
and notices from `vendor/tank-wars-roms/` in `tank-wars-roms/`, the Open ROMs from `vendor/open-roms/` in
`open-roms/`, NCode Brand's notices in `brand/` and the photos' credits in `imagery/` ([D7](#decisions),
[D8](#decisions), [D11](#decisions), [D14](#decisions)). Every address on the site is relative, so it works at the
root of any domain ([D9](#decisions)). The page starts the emulator in an `<iframe>` and hands it the ROMs of the
visitor's ROM profile and the program picked. `node tools/vendor.mjs fetch` copies the vendored files from their pinned
commits and addresses, `node vendor/brand/vendoring/vendor-brand.mjs --update` takes NCode Brand's from a release,
`node tools/serve.mjs` serves the site at `http://127.0.0.1:8064/`, and `node tools/site-try.mjs` plays the built
site in a headless browser on its default ROMs.

## Security Analysis

| Threat | Mitigation | What remains |
| --- | --- | --- |
| A tampered build tool changes the released programs | 64tass comes from the distribution's package manager in CI; the Node.js tools use only Node's built-in modules; actions are pinned by commit (the template's ADR-0008) | Trust in the distribution's 64tass package |
| A released file differs from its sources | Releases attach only what CI built from the tagged commit | None beyond the above |
| The web version reports visits to another site or leaves it | The build serves vc64web's page without its analytics script and its redirect to another site, and `./build/test.ps1` fails on an outside script, stylesheet or redirect in it, on any outside URL in the game's pages, or on any address in the page's bundle but the namespaces and documentation addresses it names and never loads ([D11](#decisions)) | vc64web's hidden menu holds a CSDb browser and an Open ROMs download that reach `csdb.dk` and `mega65.github.io` if a visitor opens it |
| Another site frames the emulator and runs code in this site's origin through vc64web's `script` message | The site's copy of vc64web's page stops loading when any page above it, or the page that opened it, is from another origin ([D11](#decisions)) | None: the site is served at the root of its own custom domain, an origin no other site shares ([D9](#decisions)) |
| A vendored file differs from its pinned commit | `tools/vendor.mjs` checks each download against the commit's git blob hash, and `./build/test.ps1` checks every vendored file against `vendored.json` ([D7](#decisions)) | Trust in the upstream repositories at their pinned commits; Dependabot can't see vendored files, so a weekly check keeps them current |
| A compromised npm package reaches the page | pnpm installs only the exact versions `web/pnpm-lock.yaml` holds, with `--frozen-lockfile`; a version must be three days old before pnpm or Dependabot takes it; no package's install script runs (`strictDepBuilds`); pnpm and `pnpm/action-setup` are pinned ([D12](#decisions)) | Trust in React, MUI, Emotion and the tools that build the bundle (Vite, TypeScript), at their pinned versions |
| A vendored NCode Brand file differs from its release | `vendor-brand.mjs` verifies the release archive's build provenance attestation before it writes, and `./build/test.ps1` checks every file against `vendor/brand/brand.lock.json` ([D12](#decisions)) | Trust in NCodeGroup/brand's publish workflow |
| A photo differs from the one whose licence was read | `tools/vendor.mjs` refuses a download whose SHA-256 isn't its pin, and `./build/test.ps1` checks the files offline ([D12](#decisions)) | None |
| A Tank Wars ROM differs from the one its release attached | `tools/vendor.mjs` refuses a download whose SHA-256 isn't its pin, and `./build/test.ps1` checks the files offline and fails when the site's ROMs differ from the vendored ones ([D14](#decisions)) | Trust in NCodeGroup/c64-roms: its release workflow, and its rules for where a ROM's code may come from |
| A Commodore ROM ends up on the site | Only the built-in ROM profiles' ROMs are vendored, each with its licence, and `./build/test.ps1` fails on any file on the site the build doesn't put there and on any `.rom` or `.bin` file no built-in profile names ([D8](#decisions)) | None |
| The visitor's own ROMs leak | The page keeps them in the browser's `localStorage`, for each profile, and hands them only to the emulator, which keeps the ones it is handed there too; nothing uploads them | Only the site's own pages, on its own origin, can read them |

The programs themselves run offline on an 8-bit computer and handle no data from anyone else; the web version's page
handles only the ROM files a visitor picks.

The page's own files carry other licences and marks: NCode Brand's code and data are under the Apache License 2.0, its
fonts under the SIL Open Font License 1.1 and its names and `{N}` mark are NCode Group's trademarks, so the site
carries its licence, copyright notice, trademark terms and font licences in `brand/`; C64 Pro Mono is embedded
unchanged from vc64web's copy, as its licence asks; the Tank Wars ROMs are NCode Group's, under the MIT License, and
the site carries their licence and their notices beside them in `tank-wars-roms/` ([D14](#decisions)); the photos are
in the public domain; and the page shows no
Commodore logo, naming the Commodore 64 only to say what the game runs on, with a notice that it is a trademark of its
owner ([D12](#decisions)).

## Failure Modes

| Failure | Impact | Detection | Response |
| --- | --- | --- | --- |
| The program outgrows its memory map | Corrupted graphics or a crash | 64tass `.cerror` checks on each region's end | Move the region; record it here |
| BASIC tokenizer mistokenizes a line | `?SYNTAX ERROR` on the C64 | Tokenizer tests with known listings; running the program in VICE | Fix the tokenizer, add the case |
| A joystick in port 1 types phantom keys | Unwanted angle or power changes | Playing with a joystick in port 1 | Keyboard ignored while port 1 is active |
| 50 Hz versus 60 Hz | The game runs 20% faster on NTSC | Testing both | Accepted ([D3](#decisions)) |
| A vc64web update moves a text the build changes in its page | The build fails | `tools/site-build.mjs` names the text | Update `EMULATOR_PAGE_CHANGES` in `tools/site-build.mjs` |
| A vc64web update changes how it knows a ROM or starts a program | The site's default ROMs stop starting | `node tools/site-try.mjs` | Pin a c64-roms release whose ROMs it knows, or change the page's code that starts a program |
| Commons renders a pinned photo again with other bytes | `node tools/vendor.mjs fetch` fails | It names the address | Check the new file, then pin its SHA-256 in `DOWNLOADS` |
| A React, MUI or Emotion update names a new outside address in the bundle | `./build/test.ps1` fails | `tools/site.test.mjs` names the address | Add it to `NOT_LOADED` only once it is shown never to be loaded |

## Decisions

- **D1.** Two versions, BASIC V2 and 64tass assembly, side by side, levelled in every iteration; XC=BASIC follows.
  [ADR-1000](../decisions/1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md).
- **D2.** 64tass is the only outside build tool; BASIC tokenizing and the `.d64` are Node.js modules.
  [ADR-1001](../decisions/1001-64tass-and-nodejs-build-every-program-and-disk.md).
- **D3.** A stock C64, PAL or NTSC, nothing in the expansion port; one step per frame.
  [ADR-1002](../decisions/1002-the-game-targets-a-stock-c64-pal-or-ntsc.md).
- **D4.** On a human's turn, both joystick ports and the keyboard steer the current player.
  [ADR-1003](../decisions/1003-both-joystick-ports-and-the-keyboard-control-whoever-is-playing.md).
- **D5.** Assembly draws terrain on a hi-res bitmap from a per-pixel height map; BASIC draws it with characters; both
  use sprites for tanks, shells and explosions.
  [ADR-1004](../decisions/1004-bitmap-terrain-in-assembly-character-terrain-in-basic-sprites-for-the-rest.md).
- **D6.** Each iteration is a major version with its folder in `src/`; patch and minor releases change it in
  place, and a minor version gets a folder only when asked for.
  [ADR-1005](../decisions/1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md), with the folders under `src/`
  ([ADR-1006](../decisions/1006-iteration-folders-live-under-src.md)).

### Play anywhere

- **D7.** The web version embeds vc64web, VirtualC64's web port (GPL-3.0), vendored unmodified at a pinned commit in
  `vendor/vc64web/` and kept apart from the page in an `<iframe>`.
  [ADR-1007](../decisions/1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md).
- **D8.** The web version's page offers ROM profiles, each naming a ROM for the emulator's KERNAL, BASIC, character set
  and 1541 slots. The built-in profiles hold only ROMs the site may serve, vendored with their licences: Free: Tank
  Wars ROMs, the default, plays all three programs, Free: MEGA65 Open ROMs plays the assembly version, and Your own
  ROMs holds none. The visitor can replace any slot with a file of their own, kept in the browser for that profile;
  the page then offers each program whose slots are filled, and warns when only one of KERNAL and BASIC is replaced.
  [ADR-1008](../decisions/1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md), amended by
  [ADR-1015](../decisions/1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md)
  and [ADR-1016](../decisions/1016-the-site-takes-its-default-roms-from-c64-roms-releases-pinned-by-sha-256.md).
- **D9.** GitHub Pages serves each version folder at `/<folder>/` and the newest at the root of the custom domain
  the repository's Pages settings name, rebuilt from the newest release's commit by a workflow of its own at each
  release. [ADR-1009](../decisions/1009-github-pages-serves-every-version-folder-rebuilt-at-each-release.md),
  with the domain from [ADR-1013](../decisions/1013-the-site-is-served-at-the-root-of-its-custom-domain.md).
- **D10.** Each version folder's `menu/menu.bas`, a BASIC V2 listing, is its disk's first file and starts the pick by
  printing `LOAD` and `RUN` and filling the keyboard buffer.
  [ADR-1010](../decisions/1010-each-disk-starts-with-a-basic-v2-menu-from-its-version-folder.md).
- **D11.** The site's copy of vc64web's page loads nothing from another site and stops when another site's page
  frames or opens it, and the game's page takes the visitor's ROMs and hands them to the emulator.
  [ADR-1011](../decisions/1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md).
- **D12.** The page is TypeScript, React and MUI, built by Vite with pnpm, themed from a vendored NCode Brand
  release, with public-domain photos of the C64 and the 1541 and C64 Pro Mono for its title; every address on the
  site is relative.
  [ADR-1012](../decisions/1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md).
- **D13.** The web version's page steers joystick port 2 from every gamepad and, on a touch screen, from a joystick
  and fire button of its own, sending each change to vc64web as action-script commands.
  [ADR-1014](../decisions/1014-the-page-steers-joystick-port-2-from-its-own-gamepad-and-touch-controls.md).
- **D14.** The site's default ROMs, the Tank Wars ROMs, are the KERNAL, BASIC, character set and 1541 DOS that
  NCodeGroup/c64-roms builds and releases under the MIT License: the files of one release, vendored in
  `vendor/tank-wars-roms/` and pinned by SHA-256. This repository holds no ROM source and builds no ROM.
  [ADR-1016](../decisions/1016-the-site-takes-its-default-roms-from-c64-roms-releases-pinned-by-sha-256.md).

## Open Questions

- **Q1.** How terrain is generated (midpoint displacement, sums of sine waves, or both) and how a seed is shown so a
  landscape can be played again. Decided with [#3](https://github.com/polewskm/c64-tank-wars/issues/3).
- **Q2.** How the computer aims in BASIC, where simulating every candidate shot is slow: a closed-form solution
  corrected by its last miss is the candidate. Decided with [#5](https://github.com/polewskm/c64-tank-wars/issues/5).
- **Q3.** Which web emulators load a `.d64` reliably enough to link from a release. Decided with
  [#9](https://github.com/polewskm/c64-tank-wars/issues/9): neither web emulator tried opens the disk from a link
  without Commodore's ROMs. C64 Online brings its own ROMs and starts the disk's menu, from a file picked on your
  computer; VirtualC64 Web opens a file from a link, but asks for Commodore's ROMs before it loads a disk. So a
  release's notes link its version's page on the site ([D9](#decisions)), and [README.md](../../README.md#play-it)
  gives each emulator's steps, VirtualC64 Web's link to the assembly version, and where each way was tried
  ([#27](https://github.com/polewskm/c64-tank-wars/issues/27)).

## Rollout and Phases

Each phase is an epic, a major version and a folder in [src/](../../src/README.md).

1. [#2](https://github.com/polewskm/c64-tank-wars/issues/2) Walking skeleton (v1.0.0): the duel on flat ground, the
   build and the release pipeline.
2. [#3](https://github.com/polewskm/c64-tank-wars/issues/3) Terrain and the setup screen (v2.0.0).
3. [#4](https://github.com/polewskm/c64-tank-wars/issues/4) Wind (v3.0.0).
4. [#5](https://github.com/polewskm/c64-tank-wars/issues/5) Computer opponent and demo mode (v4.0.0).
5. [#6](https://github.com/polewskm/c64-tank-wars/issues/6) Sound (v5.0.0).
6. [#7](https://github.com/polewskm/c64-tank-wars/issues/7) Weather (v6.0.0).
7. [#8](https://github.com/polewskm/c64-tank-wars/issues/8) XC=BASIC version.
8. [#9](https://github.com/polewskm/c64-tank-wars/issues/9) Play anywhere: the web version, disk menu, web emulators, the C64 Ultimate.
9. [#10](https://github.com/polewskm/c64-tank-wars/issues/10) Weapons, money and more players.

## References

- Tank Wars (1990) on [MobyGames](https://www.mobygames.com/game/67542/tank-wars/).
- [64tass manual](https://tass64.sourceforge.net/).
- VICE's [petcat](https://vice-emu.sourceforge.io/vice_15.html) listing format, which each iteration's `basic/tankwars.bas` follows.
- The [1541 disk format](http://unusedino.de/ec64/technical/formats/d64.html).
