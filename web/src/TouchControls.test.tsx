// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { RELEASED } from './controls';
import { TouchControls } from './TouchControls';

afterEach(cleanup);

test('the joystick group holds the four arrows and a Fire button sits beside it', () => {
  render(<TouchControls onChange={vi.fn()} />);
  const group = screen.getByRole('group', { name: 'Joystick' });
  for (const name of ['Up', 'Down', 'Left', 'Right']) {
    expect(within(group).getByRole('button', { name })).toBeTruthy();
  }
  expect(screen.getByRole('button', { name: 'Fire' })).toBeTruthy();
});

test('a part counts as held while a finger is on it and reports only changes', () => {
  const onChange = vi.fn();
  render(<TouchControls onChange={onChange} />);
  const left = screen.getByRole('button', { name: 'Left' });
  const fire = screen.getByRole('button', { name: 'Fire' });

  fireEvent.pointerDown(left);
  expect(onChange).toHaveBeenLastCalledWith({ ...RELEASED, left: true });
  fireEvent.pointerDown(fire);
  expect(onChange).toHaveBeenLastCalledWith({ ...RELEASED, left: true, fire: true });
  fireEvent.pointerUp(left);
  expect(onChange).toHaveBeenLastCalledWith({ ...RELEASED, fire: true });
  fireEvent.pointerLeave(fire);
  expect(onChange).toHaveBeenLastCalledWith(RELEASED);
  fireEvent.pointerUp(left);
  expect(onChange).toHaveBeenCalledTimes(4);

  const up = screen.getByRole('button', { name: 'Up' });
  fireEvent.pointerDown(up);
  fireEvent.pointerCancel(up);
  expect(onChange).toHaveBeenLastCalledWith(RELEASED);
});
