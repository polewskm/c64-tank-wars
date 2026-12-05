# 1007. The web version embeds vc64web, vendored at a pinned commit

- **Status:** Accepted (amended by 1011)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

G6 of the [design](../designs/game-design.md) and story #23 need a C64 emulator in the browser. It must have a licence
that lets this MIT repository ship it beside the game as a separate work named with its licence; a download small
enough for phones; a gamepad and a touch joystick, or a way for the page to feed joystick state; loading a `.prg` and
a `.d64` from a URL on the same site; PAL and NTSC; and it is vendored at a pinned version, not loaded from another
site at run time (the template's [ADR-0008](project-template/0008-external-inputs-are-pinned-and-kept-current.md)),
though Dependabot can't see a vendored copy.

## Decision

1. The web version embeds vc64web, the web port of VirtualC64 (GPL-3.0): its published build, the repository
   `vc64web/vc64web.github.io`, built from the source repository `vc64web/virtualc64web`.
2. The files the page needs are copied unmodified into `vendor/vc64web/` from one commit of
   `vc64web/vc64web.github.io`, with the GPL-3.0 text from `vc64web/virtualc64web` as `vendor/vc64web/LICENSE` and a
   `vendor/vc64web/README.md` naming the published repository and its commit, the source repository and the commit it
   was built from, and the licence. The site serves that copy; the page loads nothing from another site.
3. The page and the emulator stay separate works
   ([GPL-3.0 section 5](https://www.gnu.org/licenses/gpl-3.0.html#section5), an aggregate). The page shows the
   vendored `index.html` in an `<iframe>`, configures it with vc64web's URL hash preconfiguration (such as
   `navbar=hidden`), and, once the emulator posts `render_run_state`, hands it the ROMs and the program with
   `postMessage({cmd: "load", kernal_rom, basic_rom, charset_rom, floppy_rom, file, file_name})`, the interface
   vc64web's own `js/vc64web_player.js` uses. The page's own code, under MIT, includes none of vc64web's.
4. The page never sets vc64web's `openROMS` option, which fetches ROMs from `https://mega65.github.io` at run time; it
   hands over the ROMs
   [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md)
   names, from the same site.
5. A weekly workflow compares the commit `vendor/vc64web/README.md` names with the newest commit of
   `vc64web/vc64web.github.io` and opens an issue when they differ. The update is a pull request that copies the files
   at that commit once it is three days old (the template's
   [ADR-0009](project-template/0009-new-dependency-versions-wait-a-cooldown.md)) and plays both versions in a browser
   before it lands.

Facts about vc64web (read 2026-12-05, at commit `3fd3ee2` of `vc64web/vc64web.github.io`, 2026-11-25): the published
files take 5.4 MB, of which `vc64.wasm` is 2.0 MB and `vc64.js` 176 KB; it reads gamepads through the browser's
Gamepad API and has a touch joystick and an on-screen keyboard; it emulates PAL and NTSC VIC-II models (6569, 8565,
6567, 8562), picked in its settings; it loads a `.prg` or a `.d64` handed to it as bytes or from a URL; it runs
whatever KERNAL, BASIC, character and 1541 ROMs it is given; it has no release tags, so the pin is a commit; it is
maintained (commits in November 2026).

## Options considered

- **vc64web (chosen):** every constraint is met.
- **EmulatorJS with libretro's VICE core `vice_x64sc`:** GPL-3.0, a 1.5 MB core (`vice_x64sc-wasm.data` on
  `cdn.emulatorjs.org`, read 2026-12-05), gamepad and touch controls, but its C64 needs no ROM files because the core
  carries VICE's copies of Commodore's ROMs, so shipping it ships them, and booting other ROMs takes a core rebuilt
  with Emscripten.
- **A WebAssembly build of VICE:** no maintained upstream web build, the same ROMs, and an Emscripten toolchain for
  the project to keep.
- **floooh's chips (zlib licence, small):** emulator chips and systems in C to compile to WebAssembly, not a page, so
  the project would write and keep the page, the controls and the loading itself.

## Consequences

- Story #23 vendors the files and writes the page, copying only the files the emulator page loads.
- `vendor/` folders are skipped by the file header check and the Markdown check, as other authors' files.
- vc64web's navigation bar holds a CSDb browser that reaches `csdb.dk` when opened, so the page hides that bar.
- The weekly update check is a story of its own.
- A vc64web update that changes the `postMessage` interface fails the page's play test before it lands.

## References

- [Game design](../designs/game-design.md) G6.
- [ADR-1008](1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md), which ROMs the page
  hands to the emulator.
- The template's [ADR-0008](project-template/0008-external-inputs-are-pinned-and-kept-current.md) and
  [ADR-0009](project-template/0009-new-dependency-versions-wait-a-cooldown.md).
- <https://github.com/vc64web/virtualc64web>.
- <https://github.com/vc64web/virtualc64web/wiki/vc64webplayer>.
- <https://emulatorjs.org/docs/systems/commodore-64/>.
- Issues [#9](https://github.com/polewskm/c64-tank-wars/issues/9) and
  [#23](https://github.com/polewskm/c64-tank-wars/issues/23).
