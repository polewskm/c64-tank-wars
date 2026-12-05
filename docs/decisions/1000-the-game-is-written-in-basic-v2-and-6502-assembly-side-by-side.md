# 1000. The game is written in BASIC V2 and 6502 assembly, side by side

- **Status:** Accepted (amended by 1005)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

The project wants a game that shows both ways people programmed the C64: the BASIC V2 every C64 starts in, and machine
code. The two differ in speed by two orders of magnitude, so the same feature costs very different work in each.

## Decision

Both versions live in this repository, `src/basic/tankwars.bas` and `src/asm/tankwars.asm`, and every iteration adds
its features to both, so each release has two programs offering the same game. BASIC V2 means the C64's own BASIC with
no machine code in it; assembly means 64tass syntax. A third version in XC=BASIC follows in
[#8](https://github.com/polewskm/c64-tank-wars/issues/8), catching up with the other two when it starts.

A feature that BASIC can't do at a playable speed may be simpler there (fewer frames, coarser terrain), never missing.

## Options considered

- **Assembly only:** the best game, but loses the BASIC listing people can read and type in.
- **BASIC only:** readable, but too slow for bitmap terrain and smooth flight.
- **One version first, the other later:** the second would chase a moving target; levelling them per iteration keeps
  the design honest for both.

## Consequences

- Every iteration's epic has a story for each version.
- Design choices are made for both, and the [design](../designs/game-design.md) records where they differ.
- BASIC's slowness sets the pace for features such as the computer player's aiming.

## References

- [Game design](../designs/game-design.md), D1.
