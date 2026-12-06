# v1: The Walking Skeleton

The smallest playable duel ([epic #2](https://github.com/polewskm/c64-tank-wars/issues/2)): two players take turns on
flat ground, setting the barrel's angle (0–180) and the shot's power (0–100), and the shell flies under gravity.
Hitting the other tank wins; fire starts a new game. A joystick in either port or the cursor keys aim, and the fire
button, RETURN or SPACE fire.

| Version | Source | Screen |
| --- | --- | --- |
| 6502 assembly (64tass), 3 KB | [asm/tankwars.asm](asm/tankwars.asm) | ![The assembly version: a shell in flight over flat ground](asm/screenshot.png) |
| BASIC V2, 83 lines | [basic/tankwars.bas](basic/tankwars.bas) | ![The BASIC version: a shell in flight over flat ground](basic/screenshot.png) |

- **Assembly:** a hi-res bitmap, the barrel every 5 degrees, the shell one 8.8 fixed-point step a frame.
- **BASIC:** characters for the ground, the barrel every 15 degrees, three of the assembly version's steps a loop
  on the same path.
- At 45 degrees and power 76, either player hits the other.

The disk starts with a menu, [menu/menu.bas](menu/menu.bas), in BASIC V2: `LOAD"*",8` and `RUN`, or autostarting the
disk, show it. Pick a version with a joystick in either port or the cursor keys, then fire, RETURN or SPACE, and it
loads and runs.

Build it with `./build/build.ps1 -Iteration v1`, then autostart `artifacts/v1/tankwars.d64` and pick a version from its
menu. The [design](../../docs/designs/game-design.md) has the details.
