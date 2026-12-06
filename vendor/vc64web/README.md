# vc64web

The C64 emulator the web version runs in: vc64web, the web port of VirtualC64, vendored for
[ADR-1007](../../docs/decisions/1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md).

- **Files:** copied unmodified from <https://github.com/vc64web/vc64web.github.io> at commit
  `3fd3ee2055d5a97dc6055817d09a24ccf9200e8e` (2026-11-25), vc64web's published build.
- **Source:** <https://github.com/vc64web/virtualc64web> at commit `1d168a567410f6aac7dd91e5e784066b4ba53095`
  (2026-11-25), which the files are built from: the Corresponding Source of `vc64.js` and `vc64.wasm`.
- **Licence:** the GNU General Public License, version 3, in [LICENSE](LICENSE), from that source commit. C64 Tank
  Wars's own code, under the MIT licence, is a separate work that runs this emulator in an `<iframe>` and talks to
  it through `postMessage` (an aggregate, GPL-3.0 section 5).
- **Left out:** `doc/`, `roms/`, `.well-known/`, `run.html`, `js/vc64web_player.js`, `sw.js`, `README.md`,
  `start.sh` and the source maps, which the emulator's page doesn't need.
- **Checked:** `vendored.json` lists each file with its git blob hash. `node tools/vendor.mjs fetch` writes this
  folder from the commits `tools/vendor.mjs` pins, and `node tools/vendor.mjs check`, which `./build/test.ps1` runs
  too, checks it.
- **Updates:** the weekly vendor-updates workflow (`.github/workflows/vendor-updates.yml`) compares the published
  repository's commit with the newest commit of `vc64web/vc64web.github.io` and keeps one issue, labeled
  `vendor-update`, open while they differ; `node tools/vendor-updates.mjs check` makes the same comparison. An update
  moves the source commit with it.

## The Site's Copy of index.html

`tools/site-build.mjs` changes the copy of `index.html` it puts on the site, and marks it with a notice, as
[ADR-1011](../../docs/decisions/1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md)
records: it stops loading when another site's page frames or opens it, and leaves out an analytics script from
`cloud.umami.is` and the redirect to `vc64web.github.io/legacy/` for browsers too old for vc64web, so the page loads
nothing from another site. This folder's copy is unchanged.
