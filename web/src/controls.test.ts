// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { expect, test } from 'vitest';
import {
  combineSticks,
  createJoystickLink,
  joystickCommands,
  joystickScript,
  type PadState,
  RELEASED,
  stickFromGamepads,
} from './controls';

function pad(axes: number[], pressed: number[] = []): PadState {
  return { axes, buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index) })) };
}

test('joystickCommands releases first, then presses, and sends nothing when nothing changed', () => {
  expect(joystickCommands({ ...RELEASED, left: true }, { ...RELEASED, right: true, fire: true })).toEqual([
    'j2left0',
    'j2right1',
    'j2fire1',
  ]);
  expect(joystickCommands(RELEASED, RELEASED)).toEqual([]);
});

test('joystickScript awaits one action call per command', () => {
  expect(joystickScript(['j2left0', 'j2up1'])).toBe('await action("j2left0");await action("j2up1");');
});

test('combineSticks cancels opposite directions and keeps fire', () => {
  expect(combineSticks({ ...RELEASED, up: true, left: true }, { ...RELEASED, down: true, fire: true })).toEqual({
    ...RELEASED,
    left: true,
    fire: true,
  });
});

test('stickFromGamepads reads the stick, the d-pad and the fire buttons of every gamepad', () => {
  expect(stickFromGamepads([])).toEqual(RELEASED);
  expect(stickFromGamepads([null, pad([-0.9, 0.2])])).toEqual({ ...RELEASED, left: true });
  expect(stickFromGamepads([pad([0, 0.6])])).toEqual({ ...RELEASED, down: true });
  expect(stickFromGamepads([pad([0.4, -0.4])])).toEqual(RELEASED);
  expect(stickFromGamepads([pad([0, 0], [12, 15])])).toEqual({ ...RELEASED, up: true, right: true });
  expect(stickFromGamepads([pad([0, 0], [7])])).toEqual({ ...RELEASED, fire: true });
  expect(stickFromGamepads([pad([0, 0], [8, 9, 10, 11, 16])])).toEqual(RELEASED);
  expect(stickFromGamepads([pad([0, 0], [0]), pad([1, 0])])).toEqual({ ...RELEASED, right: true, fire: true });
});

test('createJoystickLink posts only changes', () => {
  const posted: string[] = [];
  const send = createJoystickLink((script) => posted.push(script));
  send(RELEASED);
  send({ ...RELEASED, up: true });
  send({ ...RELEASED, up: true });
  send(RELEASED);
  expect(posted).toEqual(['await action("j2up1");', 'await action("j2up0");']);
});
