# 1014. The page steers joystick port 2 from its own gamepad and touch controls

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

Story #24 has the web version play with a gamepad and, on a touch screen, with an on-screen joystick and fire button,
on a page that fits a phone held either way. The game reads the joysticks in both ports for whoever is playing
([ADR-1003](1003-both-joystick-ports-and-the-keyboard-control-whoever-is-playing.md)). Read at commit `3fd3ee2` of
`vc64web/vc64web.github.io` on 2026-12-05, and tried in a headless Chrome 158 on a local copy of the site:

- vc64web reads a gamepad only once its settings, behind the menu the page hides
  ([ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md)), pick it
  for a port; no hash option picks one.
- Its hash options `touch: true` and `port2: true` put its touch joystick on port 2. The stick is invisible until
  touched, the left half of the emulator's screen is the stick and the right half fire, under the player's fingers,
  and it answers a mouse as well, so a click on a desktop moves the stick.
- Its `script` message, which the page already posts for the disk, runs action-script commands such as `j2left1` and
  `j2left0`, which press and release a direction or fire on port 2, as vc64web's wiki documents. Posted by the game's
  page, they turn the barrel, change the power and fire in the assembly version.
- The browser's Gamepad API gives a page every connected gamepad once one of its buttons is pressed. Its standard
  mapping puts the left stick on axes 0 and 1, the d-pad on buttons 12 to 15, and A, B, X, Y, the shoulder buttons
  and the triggers on buttons 0 to 7.

## Decision

1. The page reads the gamepads itself, once a frame, and shows a joystick and a fire button of its own, in MUI, when
   the screen's main pointer is coarse (`(pointer: coarse)`). vc64web's own gamepad settings and touch joystick stay
   off.
2. Every gamepad and the touch controls steer joystick port 2 together: a direction is held while any of them holds
   it and none holds its opposite, and fire while any holds it. On a gamepad, the left stick past half-way or the
   d-pad gives the directions, and buttons 0 to 7 fire.
3. Once the emulator answers, the page posts each change as one `script` message of action-script commands,
   releases first, such as `await action("j2left0");await action("j2right1");`.
4. Port 2, because the keyboard shares port 1's wires; the game reads either port.
5. On a touch screen, the joystick and the fire button sit below the emulator when the screen is upright and either
   side of it when it is turned, and the emulator is never taller than the screen.

## Options considered

- **vc64web's touch joystick and gamepad settings:** no page code for touch, but its stick is invisible until
  touched and covers the game under the fingers, it answers a desktop mouse, and a gamepad needs a port setting that
  the page could reach only by writing vc64web's internal variables through a script.
- **The page's own controls (chosen):** visible, labelled buttons that leave the game in view, styled with the
  page's theme and tested with Vitest, using only the action-script commands vc64web documents.

## Consequences

- A gamepad counts once one of its buttons is pressed while the page is shown, as browsers require.
- A gamepad the browser doesn't give the standard mapping may put its d-pad or buttons elsewhere; its left stick, on
  axes 0 and 1, still steers.
- The keyboard reaches the emulator only while the emulator has the focus; the gamepads and the touch controls don't
  need it.
- A vc64web update that changes the action-script joystick commands stops the controls; the update's play test in a
  browser ([ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md) decision 5) covers them.

## References

- [ADR-1003](1003-both-joystick-ports-and-the-keyboard-control-whoever-is-playing.md),
  [ADR-1007](1007-the-web-version-embeds-vc64web-vendored-at-a-pinned-commit.md),
  [ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md) and
  [ADR-1012](1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md).
- `web/src/controls.ts`, `web/src/TouchControls.tsx` and `web/src/App.tsx`.
- <https://github.com/vc64web/virtualc64web/wiki/action_sequence_script>, vc64web's action-script commands.
- [Using the Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API).
- Issue [#24](https://github.com/polewskm/c64-tank-wars/issues/24).
