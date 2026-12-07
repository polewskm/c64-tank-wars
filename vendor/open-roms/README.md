# Open ROMs

The free KERNAL, BASIC and character ROMs the web version offers as a choice, from the MEGA65 project, vendored for
[ADR-1008](../../docs/decisions/1008-open-roms-boot-the-web-version-and-commodore-roms-come-from-the-visitor.md).

- **Files:** `kernal_generic.rom`, `basic_generic.rom` and `chargen_openroms.rom`, copied unmodified from `bin/` of
  <https://github.com/MEGA65/open-roms> at commit `ad178dbe4d48cd6a317737a8e0e7e662f7e33d32` (2026-05-16), release
  DEV.210823.FC.1, with `LICENSE`, `COPYING` and `COPYING.LESSER` from the same commit.
- **Licence:** the GNU Lesser General Public License, version 3 or later, as [LICENSE](LICENSE) says, with
  [COPYING](COPYING) and [COPYING.LESSER](COPYING.LESSER); `LICENSE` names the BASIC files under Microsoft's MIT
  licence.
- **Source:** the same repository and commit.
- **Checked:** `vendored.json` lists each file with its git blob hash. `node tools/vendor.mjs fetch` writes this
  folder, and `node tools/vendor.mjs check` checks it.
- **Updates:** the weekly vendor-updates workflow (`.github/workflows/vendor-updates.yml`) compares this commit with
  the newest commit of `MEGA65/open-roms` and keeps one issue, labeled `vendor-update`, open while they differ;
  `node tools/vendor-updates.mjs check` makes the same comparison.

No Commodore ROM is ever in this folder, the build or the site (ADR-1008).
