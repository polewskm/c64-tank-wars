# 1009. GitHub Pages serves every version folder, rebuilt at each release

- **Status:** Accepted (amended by 1013)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

Every iteration stays playable at its own URL, and a Pages deployment replaces the whole site. Deploying needs
`pages: write` and `id-token: write`, which no job of `ci.yml` may ask for, because `tag-release.yml` calls it with
`contents: read` (the note in `ci.yml`, the template's
[ADR-0026](project-template/0026-tests-gate-coverage-at-the-gold-thresholds-and-a-release-waits-for-them.md)).
`tag-release.yml`'s token starts no other workflow, so a workflow that acts on a release follows its runs as
`release-files.yml` does (the template's
[ADR-0016](project-template/0016-releases-are-tagged-and-published-when-their-pull-request-merges.md)). Pages answers
with `Access-Control-Allow-Origin: *`, while a release download redirects to `release-assets.githubusercontent.com`,
which sends no such header (both read 2026-12-05), so a web emulator on another site can load the game from Pages and
not from a release.

## Decision

1. A workflow of its own, `.github/workflows/pages.yml`, named "Publish the web version", builds the site and deploys
   it as a Pages artifact with `actions/upload-pages-artifact` and `actions/deploy-pages`, pinned by commit. Only its
   deploy job has `pages: write` and `id-token: write`. Pages' source is GitHub Actions, a one-time setting:
   `gh api -X POST repos/polewskm/c64-tank-wars/pages -f build_type=workflow`.
2. It runs on `workflow_run` of "Tag and publish release", acting only when that run's "Tag and publish" job
   concluded `success` and a version tag points at the run's `head_sha`, as `release-files.yml` does, and on Run
   workflow, which publishes the same site again.
3. Every run builds the whole site from one commit, the newest version tag on the default branch
   (`git describe --tags --abbrev=0 --match "v[0-9]*" origin/main`). A folder changes only through its own releases
   ([ADR-1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md)), so that commit holds each
   folder's newest release, and `./build/build.ps1` builds every folder.
4. Each version folder `src/<folder>` has the URL `https://polewskm.github.io/c64-tank-wars/<folder>/`, such as `/v1/`,
   `/v2/` or a minor folder's `/v1.4/`, holding its page, `tankwars.prg`, `tankwars-basic.prg` and `tankwars.d64`. The
   site's root holds the newest folder's page, the last folder `tools/iterations.mjs` lists, so the root plays the
   newest version. The emulator and the ROMs are on the site once, for every version's page. A folder keeps its URL for
   good; a patch or minor release replaces its page with the release's build.

## Options considered

- **A Pages deployment from an Actions artifact, rebuilt from every folder at each release (chosen):** one workflow,
  nothing committed, every version at a fixed URL.
- **A `gh-pages` branch that gains a folder per release tag:** it keeps every release without rebuilding, but the
  branch gains a 5 MB emulator copy per release, the workflow needs `contents: write` to push it, and an old folder
  never gets a fixed page or emulator.
- **Pages from a folder of the default branch:** the built programs and the emulator would be committed at every
  release.
- **A repository of its own for the site:** a token for a second repository, and the site's history apart from the
  game's.

## Consequences

- Each release republishes every version, so the run grows with the folders (each builds in seconds).
- A merge with no release publishes nothing.
- Story #25 writes the workflow, and each release's notes link its folder's URL.
- Published sites may be no larger than 1 GB and a deployment times out after 10 minutes
  ([GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits),
  read 2026-12-05), far above a site of a few MB per version.

## References

- [ADR-1005](1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md) and
  [ADR-1006](1006-iteration-folders-live-under-src.md).
- The template's [ADR-0016](project-template/0016-releases-are-tagged-and-published-when-their-pull-request-merges.md)
  and
  [ADR-0026](project-template/0026-tests-gate-coverage-at-the-gold-thresholds-and-a-release-waits-for-them.md).
- [ci.yml](../../.github/workflows/ci.yml), [release-files.yml](../../.github/workflows/release-files.yml) and
  [tag-release.yml](../../.github/workflows/tag-release.yml).
- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
- Issue [#25](https://github.com/polewskm/c64-tank-wars/issues/25).
