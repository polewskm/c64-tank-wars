# 1011. The site's vc64web page stays on the site, and the game's page takes the visitor's ROMs

- **Status:** Accepted (amended by 1015)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski
- **Amends:** 1007, 1008

## Context

[ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md) serves vc64web's files unmodified
from commit `3fd3ee2` of `vc64web/vc64web.github.io`, and the page loads nothing from another site.
[ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md) has the visitor give
their own ROMs through vc64web's ROM dialog. Read at that commit on 2026-12-05, and tried in a headless Chrome 158 on
a local copy of the site:

- vc64web's `index.html` loads an analytics script from `https://cloud.umami.is` on every visit, and sends a browser
  whose WebAssembly lacks exception references to `https://vc64web.github.io/legacy/`.
- Its `message` handler runs any script a parent window posts (`{cmd: "script"}`) without checking who sent it: a
  page on another origin that framed the emulator read the emulator's `localStorage`.
- A page on another origin that framed the game's page, or opened the emulator's page in a window, reached the
  emulator just the same, because its parent was the game's page, or it had none.
- It keeps each ROM it is given, through its dialog or the `load` message, in `localStorage` as base64, under
  `kernal_rom.bin`, `basic_rom.bin`, `char_rom.bin` and `vc1541_rom.bin`, replacing the one it held.
- With its menu hidden, as ADR-1007 has it, the visitor can't open its ROM dialog; and the dialog, closed without all
  four ROMs, fetches Open ROMs from `https://mega65.github.io`.
- Its service worker, `sw.js`, serves each file from a cache named by vc64web's version, so a changed copy of
  `index.html` reaches a returning visitor only once vc64web's version changes.
- With `dialog_on_disk: false`, it starts no file it is handed, not even a `.prg`.
- Handed Open ROMs and `tankwars.prg` by a page on the same site, it plays the assembly version to "PLAYER 1 WINS!"
  from the PC's cursor keys and RETURN, with no request to another site.

## Decision

1. `vendor/vc64web/` stays a copy of its pinned commits, without `sw.js`. `tools/site-build.mjs` writes the site's
   `vc64web/index.html` from it with three changes, each an exact text that occurs once, or the build fails:
   - after `<!doctypehtml>`, a comment saying what changed and when (GPL-3.0 section 5a), and a script that stops
     loading and goes to `about:blank` when any page above it, or the page that opened it, is from another origin;
   - the `cloud.umami.is` script left out;
   - the redirect to `vc64web.github.io/legacy/` left out, so a browser too old for vc64web stays on the site.
2. The game's page asks the visitor for their KERNAL, BASIC, character and 1541 ROM files, and hands them to the
   emulator with ADR-1007's `load` message, which keeps them. The page reads that `localStorage`, on the same origin,
   to know whether they are there, and hands Open ROMs only while they aren't, so it never replaces them.
3. The page configures vc64web with `navbar: false` and `dialog_on_missing_roms: false`, so vc64web opens no ROM
   dialog. A `.prg` starts as vc64web starts any program it is handed; for the disk the page adds
   `dialog_on_disk: false` and posts a script that types `LOAD"*",8` and `RUN` once the disk is in, as vc64web's wiki
   shows.

## Options considered

- **Serve vc64web's page unchanged, as ADR-1007 decision 2 has it:** every visit reports to `cloud.umami.is`, and
  any site can run code in this site's origin through a frame.
- **Change the vendored copy itself:** the folder no longer matches its commit, so its check against the pins and the
  weekly update check can't tell an upstream change from this project's.
- **Change the site's copy in the build (chosen):** the vendored folder matches its commit, the changes are three
  exact texts in `tools/site-build.mjs`, and an update that moves one fails the build.
- **A Content-Security-Policy instead:** GitHub Pages sets no response headers, a `<meta>` policy can't set
  `frame-ancestors`, and adding one is a change to `index.html` all the same.
- **vc64web's own ROM dialog:** reachable only through the menu ADR-1007 hides, and it reaches `mega65.github.io`.

## Consequences

- An update of vc64web checks the three texts again; a failing build names the one that moved.
- Without a service worker, the browser's own cache keeps the emulator's 5.8 MB between visits.
- The site is served at the root of a custom domain of its own
  ([ADR-1013](1013-the-site-is-served-at-the-root-of-its-custom-domain.md)), an origin no other site shares, so
  only the site's own pages can frame the emulator or read the ROMs it keeps.
- A browser whose WebAssembly lacks exception references shows vc64web failing to start, not its legacy build.

## References

- [ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md) and
  [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md).
- `tools/site-build.mjs`, `web/src/App.tsx` and `vendor/vc64web/README.md`.
- <https://github.com/vc64web/virtualc64web/wiki/vc64webplayer_roms> and
  <https://github.com/vc64web/virtualc64web/wiki/vc64webplayer_d64>.
- [GPL-3.0 section 5](https://www.gnu.org/licenses/gpl-3.0.html#section5).
- Issue [#23](https://github.com/polewskm/c64-tank-wars/issues/23).
