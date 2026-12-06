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

## Iteration 1: the walking skeleton (2026-12-05)

Epic [#2](https://github.com/polewskm/c64-tank-wars/issues/2), stories #11 to #14.

### Prompts

> fyi, i cant merge this because of failing checks: https://github.com/polewskm/c64-tank-wars/pull/15

> hah, a thought, can we also ship (in some iteration), a playable online web version that is hosted on github pages?

On pull request #16, as review comments on the BASIC listing:

> ohh, I want to be able to see/view/list all prior major versions easily in the repo without having to use github
> tags, releases, etc; so can we flatten and maintain a major version folder hierarchy please?

> this applies to both basic and assembly versions

Asked how to version it, Marcin wanted each iteration to be a major or minor version, with fixes released by tag but
without folders of their own, folders named `iterations/v1`, and the choice of a minor folder such as
`iterations/v1.4` when he wants one: `v1` then holds v1.0 to v1.3. Each release's disk holds only its own version.
Iteration 1 became v1.0.0, so the project skips 0.x
([ADR-1005](decisions/1005-each-iteration-is-a-major-version-with-a-folder-of-its-own.md)).

After v1.0.0 shipped:

> hmm, im torn about the top level `iterations` folder vs `src` folder. i prefer src for consistency but still want to
> maintain the concept of iterations, so do you think it would be okay to just rename iterations to src and still
> continue the concept of versioned iteration folders?

The folders moved to `src/v1` and onwards, the scheme unchanged
([ADR-1006](decisions/1006-iteration-folders-live-under-src.md)).

The web version joined [#9](https://github.com/polewskm/c64-tank-wars/issues/9), with its two decisions first: which
emulator to embed, and which ROMs it may boot, since Commodore's aren't freely redistributable.

### What was built

- The duel on flat ground, twice: [6502 assembly](../src/v1/asm/tankwars.asm) (a hi-res bitmap, 3 KB) and
  [BASIC V2](../src/v1/basic/tankwars.bas) (characters, 83 lines). Both draw the tank sprite with its barrel at every angle
  step at start-up, fly the shell with the same constants, and hit the far tank at 45 degrees and power 76.
- `./build/build.ps1`, a Node.js [BASIC tokenizer](../tools/basic-tokenize.mjs) and [disk writer](../tools/d64-write.mjs),
  CI that installs 64tass, and a workflow that attaches the programs and disk to every release.
- Tried on the homelab's VICE through its MCP server and API: PAL and NTSC, both joystick ports, the cursor keys,
  RETURN, a hit and a miss in each version, and autostarting the disk through the emulated 1541.

### Lessons

- The template's CI runs `./build/build.ps1` and `./build/test.ps1` from the first commit, so the first pull request
  failed until it added them; they now say "nothing to build yet" when there are no sources.
- The template's baseline turns on immutable releases, which refuse files attached after publishing; a project whose
  workflow attaches release files turns them off (the template's ADR-0028) and drops `SECURITY.md`'s paragraph on them.
- 64tass's `size(label)` measures only the label's own line: the tank hull's six-line table copied three bytes, and the
  tanks showed only their barrels ([AGENTS.md](../AGENTS.md#conventions)).
- BASIC V2 manages about 16 loops of the flight a second, so a shot took five seconds. Taking three steps a loop, with
  the start speed corrected by three times gravity, keeps the exact path at a third of the time
  ([design](designs/game-design.md#basic-v2-version)).
- The project's tokenizer and VICE's petcat (behind the homelab's `tokenize_basic`) produce identical bytes for the
  listing: a cheap cross-check whenever the tokenizer changes.
- The line-length check earns its keep: two lines were over 80 characters, which a real C64's editor couldn't edit.
- Keeping every iteration in a folder of its own makes the repository its own history: the next iteration starts as a
  copy, and comparing `src/v1` with `src/v2` shows what it added. A release picks its folder by its
  version, so a fix to an old iteration still ships that iteration's files.
- The template's release script needs `CHANGELOG.md` to exist even when every entry lives in `changelog.d/`: v1.0.0's
  merge tagged nothing ("CHANGELOG.md is missing: nothing to publish") until a pull request added the file's skeleton.
  The release-files workflow also learned that a merge which releases nothing isn't a failure.

## Play anywhere: the web version, the disk menu and the C64 Ultimate (2026-12-05 to 2026-12-06)

Epic [#9](https://github.com/polewskm/c64-tank-wars/issues/9), stories #21 to #27, run by `/run-epic` on autopilot in
GitHub Copilot in VS Code.

### Prompts

Marcin, in order:

> `/run-epic 9`

> `/run-epic #9 mode:autopilot`

> github security left some feedback, can you remediate and close them out please?

> i also left a comment

The comment, on pull request #31, the web version, then plain JavaScript:

> our preference is Typescript not Javascript

> also, in that epic, consider whether project-template should have a related/child task to have the standard
> mentioned/documented there so that when its adopted in our projects, this isnt relitigated again

> shouldnt that epic also have a project-template issue mention that docs and brand should be used for any of our
> deployables that want a frontend?

> fyi, I already setup the pages configuration to use `c64.ncode.io` for hosting

> for now, use our own theming and marks, the DNS may change but it will always be rooted to some domain

> yes, use NCode branding and themeing

> obvisouly add Commodore 64, vintage computers, ROMs, and other similar (free) images and marks where applicable.

> `/run-epic #9 mode:autopilot`

With a screenshot of the Pages workflow's run, its build and deploy jobs skipped:

> was wasnt the entire pipeline ran?

> fix it so that the next PR publishes as expected

> 40 has github security feedback

> also i added a comment

The comment, on pull request #40, which sent a build to a C64 Ultimate over the network (`tools/ultimate.mjs`):

> wait a minute? i didn't know that producing a package/disk/binary for C64 ultimate requires the actual c64u
> machine? I only wanted to produce/compile/etc a package/disk/binary if we can do that entirely from github actions
> only.

Offered to close #40 and #26 as not planned, since GitHub Actions already builds every release's `.d64` and `.prg`
and a C64 Ultimate runs them from a USB stick (option 1):

> yes to option 1 and cleanup any references to this story/capability that we dont need anymore.

> `/run-epic #9 mode:autopilot and finished the epic to completion.`
