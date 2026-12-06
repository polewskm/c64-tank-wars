# NCode Brand

The files the web version's page takes from [NCodeGroup/brand](https://github.com/NCodeGroup/brand) release 0.14.0
(`brand.lock.json` pins each one's SHA-256): Instrument's Material UI data, `mui/instrument.json`, which
`web/src/theme.ts` builds the page's theme from; its two typefaces, `css/fonts.css` and `fonts/`; NCode's `{N}`
favicon and mark, in `logo/ncode/`; the release's `LICENSE.txt`, `COPYRIGHT.txt` and `TRADEMARKS.md`; and
`vendoring/vendor-brand.mjs`, which copied them from the release's archive after verifying its build provenance
attestation, and checks them
([ADR-1012](../../docs/decisions/1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md)).

- Check them, offline: `node vendor/brand/vendoring/vendor-brand.mjs --check --lock vendor/brand/brand.lock.json`.
  `./build/test.ps1` runs it.
- Take another release: `node vendor/brand/vendoring/vendor-brand.mjs --update <version> --lock
  vendor/brand/brand.lock.json`, which needs the GitHub CLI, signed in.
- Updates: the weekly vendor-updates workflow (`.github/workflows/vendor-updates.yml`) compares the release the lock
  pins with NCodeGroup/brand's newest release at least three days old, and keeps one issue, labeled `vendor-update`,
  open while that release is newer; `node tools/vendor-updates.mjs check` makes the same comparison.

Never edit a file here by hand except this README: a changed byte fails the check.

## Licences and Marks

These files are not under C64 Tank Wars's MIT License:

- The code, data and stylesheet are NCode Group's, under the Apache License 2.0: [LICENSE.txt](LICENSE.txt) and
  [COPYRIGHT.txt](COPYRIGHT.txt).
- The fonts are their authors', under the SIL Open Font License 1.1:
  [Instrument Sans](fonts/OFL-Instrument-Sans.txt) and [Martian Mono](fonts/OFL-Martian-Mono.txt).
- The names NCode and NCode Group and the `{N}` mark are NCode Group's trademarks, and the files in `logo/` are
  copyright NCode Group, all rights reserved. [TRADEMARKS.md](TRADEMARKS.md) says how they may be used; the page
  shows the mark unchanged, with its clear space and beside no other mark.

The site carries the licence, the copyright notice, the trademark terms and the fonts' licences in `brand/`.
