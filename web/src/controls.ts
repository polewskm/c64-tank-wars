// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The page's own joystick. Every gamepad and the touch controls steer joystick port 2, which the game reads for whoever
// is playing (ADR-1003); the page sends each change to vc64web as action-script commands, such as `j2left1`, in the
// `script` message (ADR-1014).

export type Stick = { up: boolean; down: boolean; left: boolean; right: boolean; fire: boolean };
export type Direction = 'up' | 'down' | 'left' | 'right';
export type PadState = { readonly axes: readonly number[]; readonly buttons: readonly { readonly pressed: boolean }[] };

export const RELEASED: Stick = { up: false, down: false, left: false, right: false, fire: false };

export const JOYSTICK_PORT = 2;
export const AXIS_THRESHOLD = 0.5;
export const FIRE_BUTTONS = [0, 1, 2, 3, 4, 5, 6, 7];
export const DPAD_BUTTONS: Record<Direction, number> = { up: 12, down: 13, left: 14, right: 15 };

const PARTS = ['up', 'down', 'left', 'right', 'fire'] as const;

export function joystickCommands(from: Stick, to: Stick): string[] {
  const changed = PARTS.filter((part) => from[part] !== to[part]);
  return [
    ...changed.filter((part) => !to[part]).map((part) => `j${JOYSTICK_PORT}${part}0`),
    ...changed.filter((part) => to[part]).map((part) => `j${JOYSTICK_PORT}${part}1`),
  ];
}

export function joystickScript(commands: readonly string[]): string {
  return commands.map((command) => `await action("${command}");`).join('');
}

export function combineSticks(a: Stick, b: Stick): Stick {
  const up = a.up || b.up;
  const down = a.down || b.down;
  const left = a.left || b.left;
  const right = a.right || b.right;
  return {
    up: up && !down,
    down: down && !up,
    left: left && !right,
    right: right && !left,
    fire: a.fire || b.fire,
  };
}

export function stickFromGamepad(pad: PadState): Stick {
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  const pressed = (index: number): boolean => pad.buttons[index]?.pressed === true;
  return combineSticks(
    {
      up: y < -AXIS_THRESHOLD,
      down: y > AXIS_THRESHOLD,
      left: x < -AXIS_THRESHOLD,
      right: x > AXIS_THRESHOLD,
      fire: false,
    },
    {
      up: pressed(DPAD_BUTTONS.up),
      down: pressed(DPAD_BUTTONS.down),
      left: pressed(DPAD_BUTTONS.left),
      right: pressed(DPAD_BUTTONS.right),
      fire: FIRE_BUTTONS.some(pressed),
    },
  );
}

export function stickFromGamepads(pads: readonly (PadState | null)[]): Stick {
  return pads.reduce<Stick>(
    (stick, pad) => (pad === null ? stick : combineSticks(stick, stickFromGamepad(pad))),
    RELEASED,
  );
}

export function createJoystickLink(post: (script: string) => void): (stick: Stick) => void {
  let sent = RELEASED;
  return (stick) => {
    const commands = joystickCommands(sent, stick);
    if (commands.length > 0) {
      post(joystickScript(commands));
      sent = stick;
    }
  };
}

export function readGamepads(): readonly (PadState | null)[] {
  return typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
}
