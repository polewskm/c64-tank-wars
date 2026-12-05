# 1006. Iteration folders live under src/

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski
- **Amends:** 1005

## Context

[ADR-1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md) keeps each iteration in a version folder
of its own. Most repositories keep their source under `src/`, and a reader looking for the game's code looks there
first.

## Decision

The version folders live under `src/`: `src/v1`, `src/v2`, and, when asked for, a minor folder such as `src/v1.4`.
Everything else ADR-1005 decides holds as it is: each iteration is a major version with a folder, patch and minor
releases change their folder in place, and a release attaches the files built from the folder its version picks.
`src/` holds only version folders and its README, which indexes them.

## Options considered

- **A top-level `iterations/` folder:** names the concept, but is unusual for a repository's sources.
- **`src/` holding the version folders (chosen):** the conventional place for source, with the iterations one level
  down, where each folder's name is its version.
- **`src/basic/v1` and `src/asm/v1`:** splits each iteration across two trees, so one folder no longer holds one game.

## Consequences

- `tools/iterations.mjs` reads `src/` and refuses any folder there that isn't named `vN` or `vN.M`, so shared code
  for every iteration, if it ever exists, goes elsewhere, such as `lib/`.

## References

- [ADR-1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md).
- [`src/README.md`](../../src/README.md).
