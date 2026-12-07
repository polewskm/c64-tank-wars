# C64 Tank Wars

A Tank Wars (1990) style artillery duel for the Commodore 64, in BASIC V2 and 6502 assembly, grown one playable iteration at a time.

Instructions for every coding agent in this repository. This file is an index: read each file it lists, in order, then the sections below. Where the project's instructions differ from the template's, the project's win. Claude Code reads this file through `CLAUDE.md` and imports each `@` file. GitHub Copilot reads it directly and loads every `.github/instructions/*.instructions.md` file on its own.

This file belongs to the project: template updates never change it. Keep it under 200 lines; put anything longer in a listed file.

## Outside Contributions

For an agent working for someone without write access to this repository. First read the contribution policy at the top of [CONTRIBUTING.md](CONTRIBUTING.md); it is `maintainers`. Stop here: post no issue comment and open no pull request.

## Instructions

- @.github/instructions/project-template.instructions.md — the plan-then-execute workflow and base conventions, from the project template. Template updates replace it; never edit it. To change one of its rules, override it below or in a listed file.
- `docs/decisions/` — this project's architecture decision records, and in `project-template/` the template's; read the ones a change touches before deciding otherwise.
- @docs/designs/game-design.md — the game's design: screen, rules, physics, memory maps and controls of both versions, and the iterations.

## Commands

Run from the repository root in PowerShell 7.6 or later.

- Build: `./build/build.ps1`
- Test: `./build/test.ps1`

## Landing

How `/ship-plan` lands a reviewed plan. `integrate`: `pull-request` pushes the plan's branch and opens a pull request; `direct` pushes to the default branch. `release`: `none`; `tag` tags the plan's `Release:` version, or the next free one when another plan landed it first, and a plan has that line only when it changes something a release ships, such as the product's code, its package's readme or its build, so one that changes only site pages, CI, decision records, tests or repository docs lands with no tag and no release (ADR-0032 in `docs/decisions/project-template/`); when this project's releases ship something else, say what under `## Conventions`; `tag+release` also publishes a release from that version's section of `changelog`. On GitHub, `.github/workflows/tag-release.yml` tags and publishes it as the pull request merges, from the `Release:` line `/ship-plan` writes in its description or the changelog's newest section, and for a .NET library starts `.github/workflows/publish.yml`; where the project builds a container image, it also starts `.github/workflows/publish-image.yml`, which pushes each container image to the GitHub container registry and records them on the release (ADR-0071 in `docs/decisions/project-template/`); `/ship-plan` run after the merge does only what that workflow didn't. `changelog`: the file every plan's changelog step writes, the last step or, in a template update's plan, the one right before the gate, in the Keep a Changelog format, `CHANGELOG.md` by default. `pre-release`: `untracked` keeps the project pre-release until a version tag of 1.0.0 or later: nothing it released or stored has a reader that must keep working, so every text describes the product as it is, the changelog's `## [Unreleased]` is a catalog of what the product does that each plan edits in place, and a breaking change needs no deprecation or migration path, as ADR-0015 in `docs/decisions/project-template/` says; `tracked`, the default when the line is missing, tracks every change from the first release, for a project whose releases or stored data already have readers. `draft`: `no`, the default when the line is missing, which a template update never changes, so a project lands as it did; `yes` opens every pull request as a draft, as `/ship-plan draft` does, and `/run-issues` opens its pull requests as drafts either way. `merge`: `person`, the default when the line is missing, which a template update never changes, so a person merges every pull request (ADR-0006); `auto` has `/run-issues`, `/run-issues-all-in` and `/run-feedback` land a clean pull request themselves once `.template/Test-MergeGate.ps1 -Landing` finds the merge gate complete: they resolve only the threads ADR-0066 lets them, mark it ready and turn on auto-merge, never press merge, and after the merge run `/finish-plan` and wait for every Actions run on the merge commit, and a failed run, or a workflow whose `push` trigger takes the merge commit and that has no run on it two hours after the commit landed, stops every agent's landing here until the default branch is green again (ADR-0064, ADR-0065, ADR-0067 and ADR-0080 in `docs/decisions/project-template/`); `.template/Get-PlanState.ps1` prints any other value as `merge=invalid`, and `merge=unenforceable` where GitHub refuses the rulesets the repository's merge gate needs, as for a private repository on GitHub Free, and the commands land both as `person` does. Under every value, they recommend no merge while an Actions run on the default branch's newest commit has failed, or a workflow whose `push` trigger takes that commit has no run on it two hours after it landed (ADR-0067 and ADR-0080). `follow-ups`: `issues` files a plan's follow-ups as issues in this repository; `<owner/repo>` files them in that repository; `none` files none, and `/ship-plan` lists them for you to record. `follow-up-label`: the label those issues get, `follow-up` by default; write a name with spaces as it is, such as `tech debt`. `gate`: `none`; a command, such as `./build/dod.ps1 -Fast`, that `/ship-plan`, `/run-issues`, `/address-feedback` and `/run-feedback` run from the repository root before each push, stopping when it exits non-zero or changes a file. `protect`: `none`; `hook` makes `.githooks/pre-push` refuse any push to the default branch, for a host that can't require pull requests, such as a private repository on GitHub Free. `pr-format`: `none`; `<file>#<heading>`, such as `AGENTS.md#Pull requests`, names the section that sets the title and description of the pull requests `/ship-plan` opens, which still end with their `Closes` lines. `review-bots`: the review bots, by login and separated by commas, whose findings `/run-issues`, `/address-feedback` and `/run-feedback` may fix, `ncode-review` by default, or `none`; `/run-issues` and `/run-feedback` judge every one of NCode Review's findings, whatever its severity, and fix each that holds, and a bot's finding alone never changes CI, the template, agent configuration, the build or the dependencies: `/address-feedback` and `/run-feedback` change them only when you approve it in their start question. `max-review-rounds`: `3`; after that many rounds of review feedback on a pull request, `/run-issues` and `/run-feedback` comment no further `/review` after a push of fixes, so NCode Review isn't asked to review them again, and still fix and answer every finding; a push that only merges the default branch in, such as a renumber or merge step's, counts as no round, and they and `/ship-plan` follow it with `/review` whatever the rounds, because the ruleset's approval must be of the last push; they recommend the merge once every finding is fixed, declined or answered and the review of the last push they asked for is in. `board`: `none`; `<owner>/<number>`, such as `NCodeGroup/7`, names the GitHub Project whose Status columns, Backlog, Ready, In progress, In review and Done, show this project's stories, as ADR-0042 in `docs/decisions/project-template/` says: `/triage-issues` moves a ready story to Ready, a plan snapshot moves its issues to In progress, `/ship-plan` moves them to In review when it opens the pull request, and the board's own workflows move them to Done. The project template's `tools/kanban-board.mjs` sets a board up and prints this line. Each move needs the `gh` token's `project` scope, and a move that fails is reported and stops nothing. `planning`: `none`; `<owner/repo>`, such as `NCodeGroup/planning`, names the organization's private planning repository, which holds the epics that span repositories and the planning that isn't public, while this repository's stories are filed here as sub-issues of those epics, as ADR-0057 in `docs/decisions/project-template/` says; with `none`, this project's epics stay in this repository. `/decompose-issue <owner/repo>#<number>` splits an epic there into stories filed where their files are, and `.template/Get-PlanState.ps1` prints a value that is neither `none` nor a plain `<owner/repo>` as `planning=invalid`. `prelude`: `none`; one PowerShell command that sets up the shell the workflow's commands run in, such as `./build/env.ps1`, a script in the repository, or `nvs use 26`, to put a tool installed through a version manager on `PATH`. `/ship-plan`, `/run-issues`, `/address-feedback` and `/run-feedback` run it before the gate, and executors and coordinators before each Done-when command, dot-sourced in the same PowerShell; a plan names it under Context for the executor, so no step repeats it. When it fails, they stop and show its error. Write it on one line, without a leading `. ` or `& ` operator, a `#` comment, or `;`, `|`, `&`, `&&` or `||`; `.template/Get-PlanState.ps1` prints any other value as `prelude=invalid`, and `/ship-plan` stops on it. `template-feedback`: `NCodeGroup/project-template`; the repository where every command and prompt the template ships, except `execute-step`, files each problem its run met with a shipped command, script or file, as an issue labelled `feedback` that describes the shipped text alone, since that repository is public, or comments on an open one that covers it; `none` files none, and the run lists them in its reply instead; the lessons a run learns about this project go where `follow-ups` says (ADR-0092 in `docs/decisions/project-template/`). `.template/Get-PlanState.ps1` prints a value that is neither `none` nor a plain `<owner/repo>` as `template-feedback=invalid`. `/run-issues` runs only when the host requires pull requests into the default branch, or `protect` is `hook` and the hooks are enabled.

- integrate: pull-request
- release: tag+release
- changelog: CHANGELOG.md
- pre-release: untracked
- draft: no
- merge: person
- follow-ups: issues
- follow-up-label: follow-up
- gate: none
- protect: none
- pr-format: none
- review-bots: ncode-review
- max-review-rounds: 3
- board: none
- planning: none
- prelude: ./.template/Use-Node.ps1
- template-feedback: NCodeGroup/project-template

## Conventions

- **Two versions, one game.** Each iteration's `basic/tankwars.bas` (stock BASIC V2, no machine code) and
  `asm/tankwars.asm` (64tass) gain the same features in the same iteration ([ADR-1000](docs/decisions/1000-the-game-is-written-in-basic-v2-and-6502-assembly-side-by-side.md)).
  [docs/designs/game-design.md](docs/designs/game-design.md) is the design both follow: memory maps, physics constants,
  controls. Change it in the same pull request as a change to any of them.
- **Iterations.** Each iteration is an epic (label `epic`), a major version and a folder, `src/v<major>`; its
  stories are its sub-issues. Fixes are patch releases and small additions minor ones, made in place in their major
  version's folder; `src/v<major>.<minor>` exists only when asked for, and holds that minor version onwards
  ([ADR-1005](docs/decisions/1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md),
  [ADR-1006](docs/decisions/1006-iteration-folders-live-under-src.md)). `src/` holds only version folders. A new iteration's first
  step copies the newest folder to the next major version and adds it to [src/README.md](src/README.md);
  earlier folders change only for their own patch releases. Split the next epic with `/decompose-issue` only when its
  turn comes, using what the last iteration taught.
- **Issue types.** This repository is owned by a user, whose issue types are Task, Bug and Feature: an Epic is a
  `Feature` with the `epic` label, a Story is a `Feature`, a decision record or chore is a `Task`. Ignore the
  template's Epic and Story type names where they would fail.
- **Tooling** is Node.js ES modules using only Node's built-in modules (`tools/*.mjs`), with PowerShell 7.6 or later as glue
  (`build/*.ps1`); never Python ([ADR-1001](docs/decisions/1001-64tass-and-nodejs-build-every-program-and-disk.md)).
- **The web page.** `web/` holds the one page every version folder shares: a TypeScript, React and MUI package of
  its own, pinned exactly in `web/package.json` and `web/pnpm-lock.yaml` and installed with pnpm 10
  ([ADR-1012](docs/decisions/1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md)).
  Change the page in `web/index.html` and `web/src/`: `./build/build.ps1` builds it into `artifacts/web/`,
  `./build/test.ps1` type-checks, lints and tests it, and `tools/site-build.mjs` writes each version's page on the
  site from it.
- **Vendored files.** `vendor/` holds other projects' files byte for byte as their pins have them: never edit one by
  hand, except a folder's `README.md`, which names its pins; `./build/test.ps1` fails on a vendored file that
  differs from its pin. `node tools/vendor.mjs fetch` writes `vc64web/`, `open-roms/`, `imagery/` and
  `tank-wars-roms/` from `SOURCES` and `DOWNLOADS` in `tools/vendor.mjs` (`node tools/vendor.mjs fetch
  vendor/tank-wars-roms` for a download folder alone), where a pin moves together with the folder's `README.md`
  ([ADR-1007](docs/decisions/1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md)), and the weekly
  vendor-updates workflow keeps a `vendor-update` issue open while vc64web's or the Open ROMs' upstream has moved.
  `brand/` changes only through `node vendor/brand/vendoring/vendor-brand.mjs --update <version> --lock
  vendor/brand/brand.lock.json`, run from the repository root, as
  [vendor/brand/README.md](vendor/brand/README.md) shows. The site's `vc64web/index.html` differs from the vendored
  one only by `EMULATOR_PAGE_CHANGES` in `tools/site-build.mjs`: change the emulator's page there, never in
  `vendor/vc64web/` ([ADR-1011](docs/decisions/1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md)).
- **The ROMs.** The site's default ROMs are the files of one release of
  [NCodeGroup/c64-roms](https://github.com/NCodeGroup/c64-roms), vendored in `vendor/tank-wars-roms/` and pinned by
  `ROMS_RELEASE` and `DOWNLOADS` in `tools/vendor.mjs`
  ([ADR-1016](docs/decisions/1016-the-site-takes-its-default-roms-from-c64-roms-releases-pinned-by-sha-256.md)).
  This repository holds no ROM source, build or test: change a ROM in that repository, then pin its new release
  here. Never open or copy a Commodore ROM, listing or disassembly here. Before a new pin, a change to
  `web/src/play.ts` or a vc64web update lands, play the built site with `node tools/site-try.mjs`, which needs
  Chrome, Chromium or Edge.
- **PowerShell.** Write `${env:NAME}:` where a colon follows an environment variable: PowerShell reads `$env:NAME:`
  as one drive-qualified name and prints nothing, and `tools/pages-workflow.test.mjs` fails on it in any workflow.
  `Select-String` matches without regard to case by default, so a check for a name uses `-CaseSensitive` and `\b`,
  not a trailing space.
- **Built in GitHub Actions.** Everything a release ships is built by GitHub Actions from this repository, and no
  build, release or story needs a machine at hand: a C64 Ultimate plays a release's `.d64` or `.prg` from a USB
  stick, so nothing sends builds to one ([#26](https://github.com/polewskm/c64-tank-wars/issues/26), closed as not
  planned).
- **BASIC listings** are petcat-style text: lower-case keywords, `{codes}` inside strings, one numbered line per line,
  each line at most 80 characters as `LIST` shows it, so it can be edited on a real C64.
- **Assembly** is 64tass syntax. Guard each memory region's end with `.cerror`, and keep the memory map in the design
  in step with the code. `size(label)` covers only the line the label is on: measure a table of several lines with an
  end label (`body_end - body`).
- **Machines.** A change is tried on a PAL and an NTSC C64 before it lands
  ([ADR-1002](docs/decisions/1002-the-game-targets-a-stock-c64-pal-or-ntsc.md)): any VICE
  (`x64sc -autostart artifacts/v1/tankwars.d64`, `-ntsc` or `-pal`) or, when the session has it, the `c64` MCP server, a
  VICE with a build server: write the sources into its library, build and run them there, look with `screenshot`, and
  play with `hold_joystick` (a held state; short `joystick` taps can be missed) and `type_text` for keys. Its
  `tokenize_basic` is VICE's petcat: its bytes for `src/v1/basic/tankwars.bas` match `artifacts/v1/tankwars-basic.prg`.
- **Journal.** [docs/journal.md](docs/journal.md) keeps, per iteration, the prompts that steered it and what it taught,
  so the project's progress can be followed and reproduced. Add to it in each iteration's last pull request. A lesson
  that is a rule goes into this file or an ADR as well.
