# 1003. Both joystick ports and the keyboard control whoever is playing

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

Players may have one joystick, two, or none, and emulators map a gamepad to port 1 or port 2 differently. The game is
turn-based, so only one player acts at a time.

## Decision

On a human player's turn, the joysticks in port 1 and port 2 and the keyboard all control that player. Left and right
turn the barrel, up and down change the power, fire shoots; the keyboard uses the cursor keys, RETURN and SPACE. While
the joystick in port 1 is pushed, the keyboard is ignored and its buffer emptied, because port 1 shares the keyboard's
wires and would otherwise type phantom keys.

## Options considered

- **Player 1 on port 1, player 2 on port 2:** conventional, but one joystick, or an emulator that maps the pad to the
  "wrong" port, would leave a player stuck.
- **A setting to bind ports:** more to learn and get wrong, for no gain in a turn-based game.

## Consequences

- Two players can share one joystick.
- A computer player's turn ignores the controls, except to leave the demo.

## References

- [Game design](../designs/game-design.md), D4.
