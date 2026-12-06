# Roadmap

What C64 Tank Wars intends to do over the next year. Open issues hold the detail and the current state; this page
is the direction. It is reviewed at least once a year and when a release changes it.

## Scope

C64 Tank Wars covers what [README.md](README.md) describes. A feature outside that starts as an issue, where the
maintainers say whether it fits.

## Next Twelve Months

Each iteration is an epic and a playable release; [docs/designs/game-design.md](docs/designs/game-design.md) holds the
design they share.

- **Walking skeleton** (v1.0.0): the duel on flat ground in BASIC and assembly, built and released by CI
  ([#2](https://github.com/polewskm/c64-tank-wars/issues/2)).
- **Terrain and the setup screen** (v2.0.0): generated hills and mountains, craters, health
  ([#3](https://github.com/polewskm/c64-tank-wars/issues/3)).
- **Wind** (v3.0.0) ([#4](https://github.com/polewskm/c64-tank-wars/issues/4)).
- **Computer opponent and demo mode** (v4.0.0) ([#5](https://github.com/polewskm/c64-tank-wars/issues/5)).
- **Sound** (v5.0.0) ([#6](https://github.com/polewskm/c64-tank-wars/issues/6)).
- **Weather** (v6.0.0) ([#7](https://github.com/polewskm/c64-tank-wars/issues/7)).
- **XC=BASIC version** ([#8](https://github.com/polewskm/c64-tank-wars/issues/8)).
- **Play anywhere** (v1.1.0 to v1.3.0): the web version at <https://c64.ncode.io/>, a disk menu, web emulators and
  the C64 Ultimate ([#9](https://github.com/polewskm/c64-tank-wars/issues/9)).
- **Weapons, money and more players** ([#10](https://github.com/polewskm/c64-tank-wars/issues/10)).
- **Supply chain.** Keep external inputs pinned and current
  ([ADR-0008](docs/decisions/project-template/0008-external-inputs-are-pinned-and-kept-current.md)).

## Not Planned

- Copying the original game's code, graphics or text: this is a tribute, written from scratch.
- Memory expansions, fast loaders or cartridges: the game runs on a stock C64
  ([ADR-1002](docs/decisions/1002-the-game-targets-a-stock-c64-pal-or-ntsc.md)).