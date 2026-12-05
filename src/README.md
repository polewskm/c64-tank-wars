# Iterations

Every version of C64 Tank Wars, one folder per iteration, oldest first. Each folder is a whole, playable game in both
BASIC V2 and 6502 assembly; the next iteration starts as a copy of the one before it, so comparing two folders shows
what an iteration added ([ADR-1005](../docs/decisions/1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md)).

| Folder | Versions | What it adds | Epic |
| --- | --- | --- | --- |
| [v1](v1/README.md) | v1.x | The duel on flat ground: angle, power, gravity, joystick in either port or keys | [#2](https://github.com/polewskm/c64-tank-wars/issues/2) |

- A folder is named for its major version, `v1`, `v2`, and holds every release of it: fixes (v1.0.1) and small
  additions (v1.1.0) change it in place, with a tag and a release of their own.
- A minor version can have a folder of its own when it's worth keeping apart, such as `v1.4`: it holds v1.4 onwards,
  and `v1` then holds v1.0 to v1.3.
- `./build/build.ps1` builds every folder into `artifacts/<folder>/`; `./build/build.ps1 -Iteration v1` builds one.
- Each folder's `menu/menu.bas` is the menu its disk starts with, which loads and runs the folder's assembly or BASIC
  version ([ADR-1010](../docs/decisions/1010-each-disk-starts-with-a-basic-v2-menu-from-its-version-folder.md)); a new
  iteration's copy changes the version its title shows.
- Each [release](https://github.com/polewskm/c64-tank-wars/releases) attaches the programs and disk built from the
  folder that holds its version.
