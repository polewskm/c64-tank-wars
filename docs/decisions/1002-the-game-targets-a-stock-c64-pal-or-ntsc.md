# 1002. The game targets a stock C64, PAL or NTSC

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

The game should run on VICE, on web emulators, and on the C64 Ultimate, which can be set to PAL or NTSC. PAL draws 50
frames a second with 312 raster lines; NTSC draws 60 with 262 or 263. Expansions such as an REU or a second SID are
common on the Ultimate and rare elsewhere.

## Decision

The game needs nothing but a stock C64 and a 1541 or anything that loads a `.prg`: no REU, no second SID, no fast
loader, no cartridge. It runs on PAL and NTSC alike: timing waits for raster line 250, which both have, and the assembly
version runs one physics step per frame, so a game plays about 20% faster on NTSC. That difference is accepted.

## Options considered

- **Detect PAL or NTSC and scale the physics:** equal speed, but every constant doubles and the computer player's
  simulation must match; not worth it for a turn-based game.
- **Fixed-rate timer interrupt:** equal speed, at the cost of an interrupt handler the BASIC version can't have.

## Consequences

- Each release is tested on both a PAL and an NTSC machine.
- Features that would want an expansion, such as sampled sound, are out of scope.

## References

- [Game design](../designs/game-design.md), D3.
