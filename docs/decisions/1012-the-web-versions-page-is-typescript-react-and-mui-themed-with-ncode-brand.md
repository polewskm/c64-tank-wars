# 1012. The web version's page is TypeScript, React and MUI, themed with NCode Brand

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

The maintainer's web pages and apps, his personal sites among them, use NCode's frontend stack: TypeScript, React
and Material UI (MUI), built by Vite and tested by Vitest, as NCodeGroup/identity's frontend is, and themed with NCode
Brand's design system, Instrument, from a vendored release of NCodeGroup/brand. The page of
[ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md) loads nothing
from another site, and the project's tooling stays Node.js modules that use only Node's built-in modules (the
template's [ADR-0021](project-template/0021-tooling-is-written-in-nodejs-then-go-then-powershell.md)). Read on
2026-12-05:

- Node.js 26 ships no Corepack, so nothing installs the pnpm a `packageManager` field pins unless the project does.
- Dependabot supports pnpm up to version 10, and reads pnpm 12's lock file as an empty dependency graph
  (dependabot-core#16397 and #15904, which NCodeGroup/identity's ADR-1152 records). pnpm 10 holds back a version
  younger than `minimumReleaseAge`, and with `strictDepBuilds` fails on a dependency's install script it wasn't told
  to allow.
- typescript-eslint doesn't support TypeScript 7. Biome lints and formats TypeScript as one package (the template's
  ADR-0201).
- NCode Brand ships data and stylesheets and leaves a theme's code to the application (its ADR-1005). A consumer
  copies the files it takes from a release's archive with `vendoring/vendor-brand.mjs`, which verifies the archive's
  build provenance attestation, and checks them offline against `brand.lock.json` (its ADR-1001 and ADR-1009). Its
  code and data are under the Apache License 2.0 and its fonts under the SIL Open Font License 1.1; its names and
  marks are NCode Group's trademarks, which its `TRADEMARKS.md` reserves, and a mark is never combined with another.
- React's and MUI's production bundle names `https://react.dev/` and `https://mui.com/` in error messages and
  `http://www.w3.org/` in XML namespaces, and loads none of them.
- Style's C64 Pro Mono, which vc64web ships, may be embedded "without any modification and using the same filenames
  they were provided with for display on any web site using @font-face rules", and not provided for direct download
  ([its licence](https://style64.org/c64-truetype/license)).
- Evan-Amos's photos of a Commodore 64 and a 1541 drive on Wikimedia Commons are in the public domain. The Commodore
  names and logo in them are their owner's trademarks.

## Decision

1. **The stack.** `web/` holds the page as a package of its own: TypeScript 7 in strict mode with
   `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax`, as NCodeGroup/identity uses
   it; React 19; MUI 9 with Emotion; built by Vite 8 and tested by Vitest with jsdom and Testing Library. Biome lints
   and formats it with the template's ADR-0201 settings. `tools/*.mjs` stays plain Node.js.
2. **pnpm 10.** `web/package.json` pins every package exactly, and pnpm in `packageManager`; `web/pnpm-lock.yaml` is
   committed; `web/pnpm-workspace.yaml` sets `strictDepBuilds: true` and `minimumReleaseAge: 4320`, the three days of
   the template's [ADR-0009](project-template/0009-new-dependency-versions-wait-a-cooldown.md), which Dependabot's npm
   entry repeats. CI installs pnpm with `pnpm/action-setup`, pinned by commit; a PC installs it once with npm.
   `./build/build.ps1` installs the packages with `--frozen-lockfile` and builds the page; `./build/test.ps1`
   type-checks, lints and tests it.
3. **One build for every page.** Vite builds `web/index.html` with the relative base `./` into `artifacts/web/`.
   `tools/site-build.mjs` copies its `assets/` to the site's root once, and writes each version folder's page and the
   root page from the built `index.html`, pointing `./assets/` at the site's `assets/` and filling the page's
   settings, `data-version`, `data-shared` and `data-programs`. Every address on the site is relative, so it works at
   the root of any domain, in every version folder and under `node tools/serve.mjs`, and no hostname is built in.
4. **NCode Brand.** `vendor/brand/` holds release 0.14.0's Instrument data, its two typefaces, the `{N}` favicon and
   mark, its licence, copyright notice and trademark terms, and `vendor-brand.mjs`, pinned by SHA-256 in
   `vendor/brand/brand.lock.json`. `./build/test.ps1` runs its offline `--check`, and `tools/vendor.mjs` leaves the
   folder to it. `web/src/theme.ts` builds the MUI theme from `mui/instrument.json`, light or dark by the reader's
   system setting. The bundle carries the fonts, and the site carries the licence, the copyright notice, the trademark
   terms and the fonts' licences in `brand/`. The page shows the favicon, and the `{N}` mark once, in its About area,
   with its clear space and beside no other mark.
5. **C64 imagery.** The page shows only files whose licence lets this repository ship them: the public-domain photos
   of the Commodore 64 and the 1541, as Commons' 960-pixel renderings of about 130 KB together, which
   `tools/vendor.mjs` downloads into `vendor/imagery/` and pins by SHA-256, with each one's source, author and licence
   in its `README.md`. It shows no Commodore logo or wordmark as its own, names the Commodore 64 only to say what the
   game runs on, and says in its About area that Commodore 64 is a trademark of its owner, with whom the project has
   no affiliation. The game's title and the status line are set in C64 Pro Mono, loaded with `@font-face` from the
   site's copy in `vc64web/css/` under its own name; the rest is in NCode Brand's fonts.
6. **Nothing from another site.** The site test fails on any address in the pages, and on any address in the bundle
   other than the namespaces and documentation addresses above, which it lists.

## Options considered

- **Plain JavaScript and CSS:** no packages and no build step, but not the stack the maintainer's pages use.
- **npm, or pnpm 12:** npm has no release-age gate of its own, and Dependabot can't read pnpm 12's lock file.
- **ESLint with typescript-eslint and Prettier, as NCodeGroup/identity has:** two tools, and typescript-eslint
  doesn't support TypeScript 7.
- **An absolute base, `/`:** it works only at a domain's root, not in a sub-folder of another server.
- **A build per version folder:** a copy of the bundle in every folder.
- **MUI's own theme in C64 colours:** not NCode's look.
- **NCode Brand through `tools/vendor.mjs` from a commit:** it skips the release's attestation, which
  `vendor-brand.mjs` verifies.
- **C64 Pro Mono in the bundle:** Vite renames the file with a hash, which its licence doesn't allow.
- **The photos at full size:** about 3 MB each.

## Consequences

- Building the page needs pnpm, and the network once for the packages; `./build/build.ps1` names the install when
  pnpm is missing.
- Dependabot offers the page's package updates in one weekly pull request, and never moves `packageManager`, which
  moves by hand.
- A dependency with an install script fails `pnpm install` until `web/pnpm-workspace.yaml` allows it.
- A brand release reaches the page only when someone runs `vendor-brand.mjs --update`.
- A React, MUI or Emotion update that names another outside address fails the site test until someone checks it.
- Commons renders a photo again only rarely; then `node tools/vendor.mjs fetch` fails and names it.
- The page's script, styles, fonts and photos add about 0.8 MB to the emulator's 5.8 MB, and a browser loads only the
  font files its text needs.

## References

- `web/package.json`, `web/pnpm-workspace.yaml`, `web/vite.config.ts`, `web/src/`, `tools/site-build.mjs`,
  `tools/vendor.mjs`, `vendor/brand/README.md` and `vendor/imagery/README.md`.
- The template's [ADR-0009](project-template/0009-new-dependency-versions-wait-a-cooldown.md),
  [ADR-0021](project-template/0021-tooling-is-written-in-nodejs-then-go-then-powershell.md) and
  [ADR-0200](project-template/0200-nodejs-comes-from-nvs-and-a-node-version-file.md).
- NCodeGroup/brand's
  [ADR-1001](https://github.com/NCodeGroup/brand/blob/v0.14.0/docs/decisions/1001-consumers-vendor-files-from-a-tagged-release-and-check-their-hashes.md),
  [ADR-1005](https://github.com/NCodeGroup/brand/blob/v0.14.0/docs/decisions/1005-this-repository-ships-data-and-stylesheets-never-a-frameworks-theme-code.md),
  [ADR-1009](https://github.com/NCodeGroup/brand/blob/v0.14.0/docs/decisions/1009-a-release-carries-an-attested-archive-and-vendor-brand-verifies-it-before-writing.md)
  and [TRADEMARKS.md](https://github.com/NCodeGroup/brand/blob/v0.14.0/TRADEMARKS.md).
- NCodeGroup/identity's ADR-1151, ADR-1152 and ADR-1516, which this record follows for the stack, pnpm and the theme.
- The review comment that asked for TypeScript:
  <https://github.com/polewskm/c64-tank-wars/pull/31#discussion_r4814114592>.
- Issue [#23](https://github.com/polewskm/c64-tank-wars/issues/23).
