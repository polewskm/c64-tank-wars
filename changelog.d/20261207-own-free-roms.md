### Added

- The web version starts on ROMs of the project's own, **Free: Tank Wars ROMs**, the default ROM profile: the assembly version, the BASIC version and the disk all play at once, with no ROM file of your own. The set is a KERNAL, Commodore 64 BASIC V2 ported from Microsoft's MIT-licensed BASIC for the 6502, a character set and a 1541 DOS that reads disks, all under the MIT License and served with their notices at `tank-wars-roms/` ([ADR-1016](docs/decisions/1016-the-default-roms-are-the-projects-own-built-from-this-repository.md)).
- `node tools/roms-build.mjs` builds the ROMs from `roms/` into `artifacts/roms/`, and `./build/build.ps1` runs it; `tools/c64sim/`, a Commodore 64 and a 1541 in Node.js, tests them in `./build/test.ps1`, and `node tools/site-try.mjs` plays the built site in a headless browser ([ADR-1016](docs/decisions/1016-the-default-roms-are-the-projects-own-built-from-this-repository.md)).

### Changed

- **Free: MEGA65 Open ROMs** is a choice in the ROM panel instead of the default. A visitor who was on it without replacing a slot moves to **Free: Tank Wars ROMs** on the next visit, once; one who replaced a slot or chose **Your own ROMs** stays where they were ([ADR-1016](docs/decisions/1016-the-default-roms-are-the-projects-own-built-from-this-repository.md)).
- The page starts a disk by typing `LOAD"*",8`, waiting until the program is in memory and typing `RUN`, on any ROMs ([ADR-1016](docs/decisions/1016-the-default-roms-are-the-projects-own-built-from-this-repository.md)).
