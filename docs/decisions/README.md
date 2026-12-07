# Architecture Decision Records

How C64 Tank Wars records its decisions: one short Markdown file per decision, kept in this folder and changed in
the same pull request as the code it explains.

## When to Write One

Write a record for a non-obvious choice that someone would otherwise question again: a design with real alternatives,
a trade-off that looks wrong without its reasons, or a departure from the project template. The conventions themselves
go in `AGENTS.md` or the instruction files it lists; a record explains why a convention is what it is.
`/analyze-decision` compares the options and writes one, in a worktree of its own, where it lands with the plan that
builds it. Work bigger than one plan starts as a design document in `docs/designs/`, from
[its template](../designs/_template.md), and each of its decisions becomes a record here when its phase lands.

## How to Write One

- Copy [0000-template.md](0000-template.md) to `NNNN-kebab-case-title.md`, starting from `1000`. Numbers below 1000
  are the project template's, in [project-template/](project-template/README.md), so an ADR number names one record
  across both folders. `.template/Test-AdrIndex.ps1` fails a new record numbered below 1000; records the project
  already had keep their numbers.
- Take a number no one else holds. Fetch first, then take the next number above both the highest record numbered 1000
  or more on `origin/<default branch>` and any record an open branch, pull request or worktree is writing. Check again
  after rebasing or merging the default branch, and when the number was taken meanwhile, renumber the file, its title,
  its index row and every link to it. Two records never share a number; `.template/Test-AdrIndex.ps1` fails when they
  do.
- Add the record to the index below, in the same change.

## Statuses

- `Proposed`: the decision is open.
- `Accepted`: the decision holds.
- `Deprecated`: the decision no longer applies, and nothing replaces it.
- `Superseded by NNNN`: a later record replaces it whole.

Never rewrite the decision of an accepted record; fixing a typo or a broken link is fine. A changed decision is a new
record, and the old record's status and index row say so. When the new record changes only part of the old one, the
old one stays `Accepted` with a note, "Accepted (amended by NNNN)", and the new one's index row says "(amends NNNN)".
The old record's text is not edited beyond its status line.

## What a Record Is

A record is a decision the project made, not an authority. Where an external standard or current security practice
governs, it wins: a record that conflicts with one is superseded to align with it, never cited to justify the
deviation.

## Writing Rules

- Write every section in the present tense, so it reads the same a year later: what is, and why. Avoid words that
  date it, such as "now", "new", "currently", "previously", "originally", "we decided to change" or "the first
  version"; the history belongs in the commit log and in the records a record supersedes.
- Give a volatile fact (a price, a quota, a limit, a supported version) its source and the date it was read, and mark
  an estimate as an estimate.
- Keep a record short, and link to the code, issues and records it depends on rather than restating them.

## The Template's Decisions

The project template's own decisions are in [project-template/](project-template/README.md). Template updates replace
that folder. To decide otherwise, write a record here that says "Supersedes: project-template ADR-NNNN" and list the
override in `AGENTS.md`.

## Index

One row per record of C64 Tank Wars's own, numbered from 1000; an empty table means it has none. The template's
records are indexed in [project-template/](project-template/README.md).

| ADR | Decision | Status |
| --- | --- | --- |
| [1000](1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md) | The game is written in BASIC V2 and 6502 assembly, side by side | Accepted (amended by 1005) |
| [1001](1001-64tass-and-nodejs-build-every-program-and-disk.md) | 64tass and Node.js build every program and disk | Accepted (amended by 1005) |
| [1002](1002-the-game-targets-a-stock-c64-pal-or-ntsc.md) | The game targets a stock C64, PAL or NTSC | Accepted |
| [1003](1003-both-joystick-ports-and-the-keyboard-control-whoever-is-playing.md) | Both joystick ports and the keyboard control whoever is playing | Accepted |
| [1004](1004-bitmap-terrain-in-assembly-character-terrain-in-basic-sprites-for-the-rest.md) | Bitmap terrain in assembly, character terrain in BASIC, sprites for the rest | Accepted |
| [1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md) | Each iteration is a major version with a folder of its own (amends 1000, 1001) | Accepted (amended by 1006) |
| [1006](1006-iteration-folders-live-under-src.md) | Iteration folders live under src/ (amends 1005) | Accepted |
| [1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md) | The web version embeds vc64web, vendored at a pinned commit | Accepted (amended by 1011) |
| [1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md) | Open ROMs boot the web version, and Commodore's ROMs come from the visitor | Accepted (amended by 1011, 1015, 1016) |
| [1009](1009-github-pages-serves-every-version-folder-rebuilt-at-each-release.md) | GitHub Pages serves every version folder, rebuilt at each release | Accepted (amended by 1013) |
| [1010](1010-each-disk-starts-with-a-basic-v2-menu-from-its-version-folder.md) | Each disk starts with a BASIC V2 menu from its version folder | Accepted |
| [1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md) | The site's vc64web page stays on the site, and the game's page takes the visitor's ROMs (amends 1007, 1008) | Accepted (amended by 1015) |
| [1012](1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md) | The web version's page is TypeScript, React and MUI, themed with NCode Brand | Accepted |
| [1013](1013-the-site-is-served-at-the-root-of-its-custom-domain.md) | The site is served at the root of its custom domain (amends 1009) | Accepted |
| [1014](1014-the-page-steers-joystick-port-2-from-its-own-gamepad-and-touch-controls.md) | The page steers joystick port 2 from its own gamepad and touch controls | Accepted |
| [1015](1015-the-web-versions-page-offers-rom-profiles-and-any-slot-takes-the-visitors-own-rom.md) | The web version's page offers ROM profiles, and any slot takes the visitor's own ROM (amends 1008, 1011) | Accepted (amended by 1016) |
| [1016](1016-the-site-takes-its-default-roms-from-c64-roms-releases-pinned-by-sha-256.md) | The site takes its default ROMs from c64-roms releases, pinned by SHA-256 (amends 1008, 1015) | Accepted |
