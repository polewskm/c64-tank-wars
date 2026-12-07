# Tank Wars ROMs

The free KERNAL, BASIC, character set and 1541 DOS ROMs the web version starts with: NCode Group's C64 ROMs, vendored
for [ADR-1016](../../docs/decisions/1016-the-site-takes-its-default-roms-from-c64-roms-releases-pinned-by-sha-256.md).

- **Files:** the four ROMs, `LICENSE.txt` and `roms/NOTICE.md`, copied unmodified from the files attached to release
  [v0.1.0](https://github.com/NCodeGroup/c64-roms/releases/tag/v0.1.0) of <https://github.com/NCodeGroup/c64-roms>,
  which builds them from its own sources. `NOTICE.md` is in `roms/`, its place in that repository, so its link to
  `../LICENSE.txt` reaches the licence here.
- **Licence:** the MIT License, Copyright (c) NCode Group, as [LICENSE.txt](LICENSE.txt) says.
  [roms/NOTICE.md](roms/NOTICE.md) holds the notices: the BASIC ROM is ported from Microsoft's MIT-licensed BASIC for
  the 6502, and no ROM holds Commodore code.
- **Source:** the same repository, at the tag `v0.1.0`.
- **Checked:** `node tools/vendor.mjs fetch vendor/tank-wars-roms` downloads each file and refuses it unless its
  SHA-256 is the one `DOWNLOADS` in `tools/vendor.mjs` pins, and `node tools/vendor.mjs check` compares them offline.
- **Updates:** to take a newer release, set `ROMS_RELEASE`'s tag and each file's SHA-256 in `tools/vendor.mjs` from
  the release's `SHA256SUMS`, name them here, run the fetch above, then `./build/build.ps1`, `./build/test.ps1` and
  `node tools/site-try.mjs`.

| File | The emulator's slot | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `kernal.rom` | KERNAL | 8192 | `2f86ea186ea910f3c70e5984e5d599a2f8071741ef945cfe8141f174b95df554` |
| `basic.rom` | BASIC | 8192 | `beee230f8791edd41e0fed274c6725eb6ea7253f69f9ec60276b6cafa9394f5f` |
| `chargen.rom` | Character set | 4096 | `7cb88c114a77572084a509c040335e7a1dd1ec99cb4833b43563ab1c552c0c71` |
| `dos1541.rom` | 1541 drive | 16384 | `a6aafa928d81072cbd05b3872dbfd5d03ad0eec2e5ed2d2c3de0956e48d5fc61` |
| `LICENSE.txt` | – | 1063 | `2ae8f05b277feca4d92a42d8602a302b2ee8c082884e78290cf0811db1ff478e` |
| `roms/NOTICE.md` | – | 2167 | `dd0a1b4c9b6c0d3a4246201ce421608c60bd24167bca306f391b6f08cde8d97e` |

Downloaded from:

- `kernal.rom`: <https://github.com/NCodeGroup/c64-roms/releases/download/v0.1.0/kernal.rom>
- `basic.rom`: <https://github.com/NCodeGroup/c64-roms/releases/download/v0.1.0/basic.rom>
- `chargen.rom`: <https://github.com/NCodeGroup/c64-roms/releases/download/v0.1.0/chargen.rom>
- `dos1541.rom`: <https://github.com/NCodeGroup/c64-roms/releases/download/v0.1.0/dos1541.rom>
- `LICENSE.txt`: <https://github.com/NCodeGroup/c64-roms/releases/download/v0.1.0/LICENSE.txt>
- `roms/NOTICE.md`: <https://github.com/NCodeGroup/c64-roms/releases/download/v0.1.0/NOTICE.md>

No Commodore ROM is ever in this folder, the build or the site (ADR-1008).
