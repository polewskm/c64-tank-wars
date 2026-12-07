# C64 Tank Wars

A Tank Wars (1990) style artillery duel for the Commodore 64, in BASIC V2 and 6502 assembly, grown one playable iteration at a time.

[![CI](https://github.com/polewskm/c64-tank-wars/actions/workflows/ci.yml/badge.svg)](https://github.com/polewskm/c64-tank-wars/actions/workflows/ci.yml)

This repository is public for transparency and doesn't take outside contributions, as [CONTRIBUTING.md](CONTRIBUTING.md) says.

## The Game

Two tanks face each other across a landscape. On your turn, set the barrel's angle and the shot's power, fire, and
watch the shell arc under gravity and, in later iterations, the wind. Hit the other tank to win. It is a tribute to
Kenny Morse's Tank Wars (1990), written from scratch for the Commodore 64, twice:

- **BASIC V2**, the C64's own BASIC: readable and typeable, at BASIC's pace.
- **6502 assembly** for 64tass: smooth, pixel-fine.

Every version so far is in [src/](src/README.md), one folder per iteration, each a whole game in both
languages with its screenshots: [v1](src/v1/README.md) is the duel on flat ground.

Both run on any stock C64, PAL or NTSC: VICE, web emulators that load a `.prg` or `.d64`, and the C64 Ultimate. A
joystick in either port or the keyboard controls whoever's turn it is.

## Play It

Each [release](https://github.com/polewskm/c64-tank-wars/releases) carries the disk `tankwars-<tag>.d64`, such as
`tankwars-v1.3.0.d64`, with both versions, and each program on its own as a `.prg`. The site serves each version
folder's files too, such as <https://c64.ncode.io/v1/tankwars.d64>, <https://c64.ncode.io/v1/tankwars.prg> and
<https://c64.ncode.io/v1/tankwars-basic.prg>, to a page on any site.

- **VICE:** `x64sc -autostart tankwars-v1.3.0.d64` shows the disk's menu; or drag the file onto its window. Pick a
  version with a joystick in either port or the cursor keys, then fire, RETURN or SPACE.
- **From the disk, on any C64:** `LOAD"*",8` then `RUN` shows the menu; or `LOAD"TANK WARS",8,1` then `RUN` for the
  assembly version, `LOAD"TANK WARS BASIC",8` then `RUN` for BASIC, which shows `DRAWING THE TANKS, PLEASE WAIT...`
  while it draws its tanks.
- **C64 Ultimate:** copy the `.d64` or a `.prg` to a USB stick and plug it into the Ultimate. In the Ultimate's menu,
  browse to the stick and pick the file: a `.prg` runs straight from the menu, and the `.d64` with the menu's
  Mount & Run command, which mounts it in the Ultimate's drive, as
  [the Ultimate 64's manual](https://1541u-documentation.readthedocs.io/en/latest/ultimate64-manual.html) describes.
- **In a browser:** <https://c64.ncode.io/> plays the newest version, and each version folder has a page of its own,
  such as <https://c64.ncode.io/v1/>, which each release's notes link. The page's ROM panel offers ROM profiles, each
  naming a ROM for the emulator's KERNAL, BASIC, character set and 1541 drive slots: **Free: Tank Wars ROMs**, the
  default, starts all three programs at once on NCode Group's MIT-licensed
  [C64 ROMs](vendor/tank-wars-roms/README.md), **Free: MEGA65 Open ROMs** starts the assembly version, and **Your own
  ROMs** plays every program once its four slots hold your own Commodore ROM files. In any profile you can replace
  any slot with a file of your own, which stays in your browser, kept for that profile; the page then offers each
  program whose slots are all filled, and warns when only one of KERNAL and BASIC is replaced, since each BASIC calls
  into its own KERNAL. Click the C64's screen and play with the
  keys below, or with a gamepad: its left stick or d-pad, and A, B, X, Y, a shoulder button or a trigger to fire. On a
  touch screen, the page shows a joystick and a Fire button by the C64's screen.
- **C64 Online,** <https://c64online.com/c64-online-emulator/>, brings its own ROMs and runs all three files:
  download one from a release, click the Load Program button (the folder) under the C64's screen and pick the file.
  A `.prg` starts at once, the BASIC version once it has drawn its tanks. The `.d64` starts the disk's menu: RETURN
  picks the assembly version, and cursor down then RETURN the BASIC version. It loads files from your computer, so
  no link here opens the game in it.
- **VirtualC64 Web,** <https://vc64web.github.io/>, the emulator the site's page embeds, opens a file from a link:
  <https://vc64web.github.io/#openROMS=true#https://c64.ncode.io/v1/tankwars.prg> starts the assembly version at
  once on the MEGA65 project's free Open ROMs. On them the BASIC version stops with `?NOT IMPLEMENTED ERROR IN 30`,
  and a link to the disk, <https://vc64web.github.io/#https://c64.ncode.io/v1/tankwars.d64>, first opens its System
  ROMs dialog, which asks for Commodore's BASIC, KERNAL and character ROMs, and the 1541's for a disk.
- **A local preview:** `./build/build.ps1` also builds the web version into `artifacts/site/` (it needs pnpm, as
  [CONTRIBUTING.md](CONTRIBUTING.md) says), and `node tools/serve.mjs` serves it at <http://127.0.0.1:8064/>, each
  version folder at its own path, such as <http://127.0.0.1:8064/v1/>.

| Action | Joystick (either port) | Keyboard |
| --- | --- | --- |
| Barrel left / right | left / right | cursor left / right |
| More / less power | up / down | cursor up / down |
| Fire | fire button | RETURN or SPACE |

Hit the other tank to win.

### Where Each Way Was Tried

| Where | How it was tried | Assembly version | BASIC version | The disk's menu |
| --- | --- | --- | --- | --- |
| VICE | PAL and NTSC, with the keys and a joystick in each port, when the menu was written ([#22](https://github.com/polewskm/c64-tank-wars/issues/22)); the programs haven't changed since v1.1.0 | Starts | Starts | Starts both |
| The site, <https://c64.ncode.io/v1/> | The built site on the Tank Wars ROMs v0.1.0, with `node tools/site-try.mjs` in a new headless Chrome 158 profile | Starts at once | Starts | Starts, and starts the assembly version |
| C64 Online | v1.3.0's files, picked with its Load Program button, in a new headless Chrome 158 profile | Starts | Starts | Starts both |
| VirtualC64 Web | The links above, in a new headless Chrome 158 profile | Starts at once on Open ROMs | Stops with `?NOT IMPLEMENTED ERROR IN 30` on Open ROMs; not tried with Commodore ROMs | Asks for ROMs; not tried with Commodore ROMs |
| C64 Ultimate | Not tried yet | – | – | – |

A script drove Chrome through each browser's steps above, with the keys they name, and took a screenshot of the
C64's screen after each.

## Iterations

The game grows one playable iteration at a time, each a major version with its folder in [src/](src/README.md): a duel on flat ground first, then terrain, wind, the
computer opponent and demo mode, sound and weather. [ROADMAP.md](ROADMAP.md) lists them with their epics,
[docs/designs/game-design.md](docs/designs/game-design.md) is the design, and [docs/journal.md](docs/journal.md) tells the
story so far: the prompts that steered each iteration and what it taught.

## Development

The quickest way to start is the dev container: open the repository in a GitHub Codespace, or in VS Code with the Dev Containers extension, and [.devcontainer/devcontainer.json](.devcontainer/devcontainer.json) installs PowerShell 7, so the commands below run as they are. [CONTRIBUTING.md](CONTRIBUTING.md) says what to install without it.

Run from the repository root in PowerShell 7.6 or later:

| Task | Command |
|---|---|
| Build | `./build/build.ps1` |
| Test | `./build/test.ps1` |
| Preview the web version | `./build/build.ps1`, then `node tools/serve.mjs` |
| Format the page's code | `pnpm --dir web format` |

## AI-Assisted Workflow

This repository is set up for plan-then-execute coding: Claude Opus plans each change into `PLAN.md`, a cheaper model executes it one verified step at a time, and any step that needs a decision goes back to Opus. [AGENTS.md](AGENTS.md) is the index of the instructions every agent follows.

Work in Claude Code or GitHub Copilot, and switch whenever you like: both have the same commands, and `PLAN.md` is the only state they share, so one can plan and the other execute. Each bills its own subscription.

| Tool | Plan | Execute | Re-plan one step | Review | Land, then finish |
|---|---|---|---|---|---|
| Claude Code | `/plan-feature <what to build>` (or `/plan-bugfix`, `/plan-refactor`, `/plan-tests`, …), or `/plan-issue #42` for an issue, then review `PLAN.md` | `/orchestrate-plan` | `/replan-step N` | `/review-plan-diff` | `/ship-plan`, then `/finish-plan` |
| Copilot Chat in VS Code | The Copilot Planner agent on Opus, or `/plan-feature` or `/plan-issue #42` | Run all steps with subagents, or Execute next step | Re-plan with the planner | Review the work | `/ship-plan`, then `/finish-plan` |
| Copilot CLI | `copilot --model claude-opus-5.5`, then `/plan-feature` or `/plan-issue #42` | `/orchestrate-plan` | `/replan-step N` | `/review-plan-diff` | `/ship-plan`, then `/finish-plan` |

In Claude Code, plan in Accept edits mode and execute in Auto.

Each plan gets its own git worktree under `.claude/worktrees/`, in every tool, so several sessions can work on different plans at once.

The workflow files come from a Copier template, which owns them: never edit `.template/`, `.template-version`, `.githooks/pre-push`, `.github/instructions/project-template.instructions.md`, `.copier-answers.yml`, `CLAUDE.md` or the commands, agents and skills the template generates. To change how agents work here, edit `AGENTS.md` or a file it lists. To pull in template improvements, run `.\.template\Update-Project.ps1`: it updates itself, replaces the template's files, merges template changes into the shared settings files, and never touches `AGENTS.md` or this README. To plan the update first, with a trial run, the project files that need changing and the checks, run `/plan-template-update`. The weekly `template-update` workflow opens an issue, labeled `template-update`, when a newer template version is out, and closes it once the project has updated; `/plan-issue` plans it.

## Project

- [CONTRIBUTING.md](CONTRIBUTING.md): how to set up, build, test and propose a change.
- [SECURITY.md](SECURITY.md): how to report a vulnerability privately.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [GOVERNANCE.md](GOVERNANCE.md) and [ROADMAP.md](ROADMAP.md): how we work together, who decides, and where the project is going.
- [docs/architecture.md](docs/architecture.md) and [docs/assurance-case.md](docs/assurance-case.md): how the project is built, and why it meets its security requirements.
- [docs/decisions/](docs/decisions/README.md): the decisions behind the design, the project's and the template's.
- [docs/replies.md](docs/replies.md): the replies the maintainers post to people outside the project.
- `CHANGELOG.md`: in the Keep a Changelog format, what the product does until its first stable release, while `AGENTS.md`'s Landing section says `pre-release: untracked`, and what changed in each release from then on. The first plan creates it.
- [LICENSE.txt](LICENSE.txt): the license.

## License

C64 Tank Wars is licensed under the [MIT License](LICENSE.txt).

The web version starts with the [Tank Wars ROMs](vendor/tank-wars-roms/README.md), NCode Group's C64 ROMs from
[NCodeGroup/c64-roms](https://github.com/NCodeGroup/c64-roms), under the MIT License, whose BASIC is ported from
Microsoft's MIT-licensed BASIC for the 6502. Its emulator, [vc64web](vendor/vc64web/README.md), is under the
GPL-3.0, and it offers the [Open ROMs](vendor/open-roms/README.md), under the LGPL-3.0, as a choice. Each is vendored
unmodified with its licence. Its page is styled with [NCode Brand](vendor/brand/README.md): its code and data are
under the Apache License 2.0 and its fonts under the SIL Open Font License 1.1, while the NCode names and the `{N}`
mark are NCode Group's trademarks, used as its terms allow. The page's title is set in Style's C64 Pro Mono, which
vc64web ships and whose licence lets a page embed it unchanged. The [photos](vendor/imagery/README.md) of the
Commodore 64 and the 1541 are Evan-Amos's, in the public domain. Commodore 64 is a trademark of its owner; C64 Tank
Wars is not affiliated with or endorsed by it.
