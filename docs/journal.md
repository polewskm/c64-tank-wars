# Journal

How C64 Tank Wars came to be, one iteration at a time: the prompts that steered each one, what was built, and what it
taught. The [releases](https://github.com/polewskm/c64-tank-wars/releases) hold the programs each iteration produced;
the epics ([#2](https://github.com/polewskm/c64-tank-wars/issues/2) onwards) hold the work.

Lessons that became rules live in [AGENTS.md](../AGENTS.md) or a [decision record](decisions/README.md); this page
says where each came from.

## Iteration 0: the idea and the plan (2026-12-05)

### Prompts

Marcin, to an AI agent (GitHub Copilot) in VS Code:

> lets create a c64 game. specifically something similar to the classic Tank Wars 1990 game.
> - one or two player where one player is vs the computer, and also computer vs computer (maybe for a demo mode)
> - i believe the only controls were velocity/speed/power and angle, correct?
> - i believe the environment had factors like wind speed and wind direction, correct? let this be an in game
>   configurable option/setting.
> - i believe the environment had terrain (mountains, etc), correct? let this be an in game configurable
>   option/setting. for example one option could be flat no terrarin, then i am not sure how to make
>   random/configurable terrain/mountains/etc?
> - joystick compatible for either player
> - maybe sound later
> - maybe rain and weather later
> - two versions: basic and assembly
> - I do want to save our content/iterations/phases/progress with different versions in a new dedicated public github
>   repo so we can reproduce later, actions to assemble, export, show our progression, save our
>   notes/prompts/lessons-learned, etc. beneath my account name `https://github.com/polewskm/` , use gh.
> - be able to run on our emulator, other online web based emulators, my eventual c64 ultimate which I havent
>   received yet, etc.
> - we will iterate/improve on this

Asked for the choices left open, Marcin picked: repository `c64-tank-wars`; BASIC V2 first and XC=BASIC later; the
assembler the homelab's online IDE already supports, the better one if it has both (64tass); PAL and NTSC.

> when I said iterations, what i meant is we can progressively add features, so we can start off we very low
> fidelity, minimal features, etc. and each new iteration produces new versions. also, attempt to adopt my project
> template from here: `C:\GitHub\NCode\project-template` which has rich AI tooling, so we can plan epics/issues for the
> features/iterations incrementally and not have to do it all in the first version/release. try not to use python,
> see my project-template for preferred scripting languages.

### What was done

- The answers to "correct?": yes. Tank Wars (Kenny Morse, 1990) is played with angle and power; its status bar shows
  the wind's direction and speed; its landscape is generated at random. It also has two to ten players, any of them
  computer-controlled, and a shop of weapons between rounds
  ([MobyGames](https://www.mobygames.com/game/67542/tank-wars/)), which became
  [#10](https://github.com/polewskm/c64-tank-wars/issues/10).
- The repository was made from the project template (`New-Project.ps1 -CreateRemote`): stack "Other", MIT licence,
  `release: tag+release`.
- The game's [design](designs/game-design.md) and decisions [1000](decisions/1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md)
  to [1004](decisions/1004-bitmap-terrain-in-assembly-character-terrain-in-basic-sprites-for-the-rest.md) were written.
- Nine epics were filed, one per iteration, and the first one split into stories; the rest wait for their turn.
- "Random/configurable terrain" has a plan: a height map per column, generated from a seed by midpoint displacement
  (jagged mountains) or smoothed (rolling hills), or flat; craters lower the height map
  ([#3](https://github.com/polewskm/c64-tank-wars/issues/3) decides the details).

### Lessons

- A user-owned GitHub repository has the issue types Task, Bug and Feature only, so the template's Epic and Story map
  to Feature, with an `epic` label for epics ([AGENTS.md](../AGENTS.md#conventions)).
- The template's tooling order is Node.js, Go, then PowerShell, never Python, so the BASIC tokenizer and the disk
  writer are Node.js modules and VICE's `petcat` and `c1541` aren't needed
  ([ADR-1001](decisions/1001-64tass-and-nodejs-build-every-program-and-disk.md)).
- The homelab's build server runs 64tass 1.60, which computes trigonometry tables at assembly time
  (`.byte round(176*cos(rad(i)))` in a `.for` loop) and list expressions such as `range(200)`.
