# 1005. Each iteration is a major version with a folder of its own

- **Status:** Accepted (amended by 1006)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski
- **Amends:** 1000, 1001

## Context

The game grows one playable iteration at a time, and every earlier iteration should stay easy to see, read, build and
play from the repository itself, without checking out a tag or downloading a release. Fixes to an iteration are
common and small, and need a release of their own but not a copy of the game.

## Decision

- **Versions.** Each iteration is a major version: v1 is the walking skeleton, v2 adds terrain, v3 wind, and so on. A
  fix within an iteration is a patch release (v1.0.1), and a small addition within it a minor release (v1.1.0). The
  first iteration is v1.0.0; the project has no 0.x releases.
- **Folders.** Each major version has a folder, `iterations/v<major>`, holding that version's `basic/tankwars.bas` and
  `asm/tankwars.asm`, a README and screenshots. Patch and minor releases change the folder of their major version in
  place, and get a tag and a release but no folder.
- **Minor folders, when wanted.** A minor version that deserves to be kept apart gets `iterations/v<major>.<minor>`,
  such as `iterations/v1.4`, copied from the folder before it. It holds v1.4 onwards, and `iterations/v1` then holds
  v1.0 to v1.3. No minor folder is made by default.
- **Frozen history.** A new iteration starts as a copy of the newest folder; earlier folders change only for a fix
  released as a patch of their own version.
- **Build and release.** `./build/build.ps1` builds every folder into `artifacts/<folder>/`, so every version keeps
  building and its tests keep running. A release attaches the files built from the folder that holds its version,
  which `tools/iterations.mjs <version>` names.

## Options considered

- **Only tags and releases:** the history is there, but not browsable in the repository.
- **A folder per minor version:** every small addition copies the whole game.
- **A folder per major version, minor folders on request (chosen):** one copy per iteration, with a way to keep a
  minor version apart when it matters.
- **Iterations as minor versions of 0.x:** semantic versioning treats 0.x as unstable, and every iteration is a whole,
  playable game.

## Consequences

- Each new iteration's first change copies the newest folder to the next major version; its diff then shows only what
  the iteration adds.
- A fix to an older iteration lands in its folder and releases as a patch of that version, while the newest version
  goes on; the release takes the right files because the version picks the folder.
- Every compatibility promise semantic versioning makes is about gameplay: a major version changes how the game plays.

## References

- [ADR-1000](1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md), where the two versions live.
- [ADR-1001](1001-64tass-and-nodejs-build-every-program-and-disk.md), what the build writes.
- [Semantic Versioning 2.0.0](https://semver.org/).
- [`tools/iterations.mjs`](../../tools/iterations.mjs).
