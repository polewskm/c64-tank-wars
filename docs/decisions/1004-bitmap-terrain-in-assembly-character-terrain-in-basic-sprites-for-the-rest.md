# 1004. Bitmap terrain in assembly, character terrain in BASIC, sprites for the rest

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

The landscape has to be drawn, dug into by explosions, and tested against the shell every step. A hi-res bitmap gives
single-pixel terrain but costs 8,000 bytes and per-pixel work; characters cost 1,000 bytes and draw eight pixels at a
time. The tanks, the shell and the explosion move every frame.

## Decision

- **Assembly:** a 320×200 hi-res bitmap. The terrain is a height map of one byte per pixel column; drawing builds whole
  bitmap bytes from it, and collisions read the height map, never the bitmap.
- **BASIC:** characters. Flat ground is a row of solid characters; shaped terrain uses custom characters that fill a
  cell from the bottom, two 4-pixel half-columns per character, from a height map of 80 columns.
- **Both:** hardware sprites for the two tanks, the shell and the explosion, so moving them never redraws the
  background. The tank sprite holds the barrel, with a frame per angle step.

## Options considered

- **Bitmap in BASIC:** plotting a landscape pixel by pixel takes BASIC minutes.
- **Characters in assembly:** cheaper, but gives up the pixel-fine craters the bitmap allows.
- **Multicolour bitmap:** more colours, half the horizontal resolution; the hi-res bitmap's per-cell colours already
  give the sky and the ground their bands.

## Consequences

- The two versions look different, the BASIC one blockier; the game plays the same.
- Hits are decided by height maps and sprite positions, which the computer player can simulate without the screen.

## References

- [Game design](../designs/game-design.md), D5.
