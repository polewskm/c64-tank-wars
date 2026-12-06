// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { expect, test } from 'vitest';
import { readPageConfig } from './play';
import { offeredPrograms, pairWarning, ROM_PROFILES, profileById, sizeProblem } from './roms';

const programs = readPageConfig({ programs: 'tankwars.prg tankwars-basic.prg tankwars.d64' }).programs;
const openRoms = profileById('open-roms');
const own = profileById('own');

function labels(profile: typeof openRoms, slots: Parameters<typeof offeredPrograms>[1]): string[] {
  return offeredPrograms(profile, slots, programs).map((p) => p.label);
}

test('the built-in profiles are Open ROMs and Your own ROMs, and an unknown id gives Open ROMs', () => {
  expect(ROM_PROFILES.map((p) => [p.id, p.name])).toEqual([
    ['open-roms', 'Free: MEGA65 Open ROMs'],
    ['own', 'Your own ROMs'],
  ]);
  expect(profileById('gone').id).toBe('open-roms');
});

test('with no slot replaced, a profile offers the programs its own ROMs play', () => {
  expect(labels(openRoms, [])).toEqual(['Assembly version']);
  expect(labels(own, [])).toEqual([]);
});

test('with a slot replaced, the page offers each program whose slots are all filled', () => {
  expect(labels(openRoms, ['charset_rom'])).toEqual(['Assembly version', 'BASIC version']);
  expect(labels(openRoms, ['floppy_rom'])).toEqual(['Assembly version', 'BASIC version', 'Disk']);
  expect(labels(own, ['kernal_rom', 'basic_rom'])).toEqual([]);
  expect(labels(own, ['kernal_rom', 'basic_rom', 'charset_rom'])).toEqual(['Assembly version', 'BASIC version']);
  expect(labels(own, ['kernal_rom', 'basic_rom', 'charset_rom', 'floppy_rom'])).toEqual([
    'Assembly version',
    'BASIC version',
    'Disk',
  ]);
});

test('pairWarning is true when only one of KERNAL and BASIC is replaced and the profile has the other', () => {
  expect(pairWarning(openRoms, ['kernal_rom'])).toBe(true);
  expect(pairWarning(openRoms, ['basic_rom', 'floppy_rom'])).toBe(true);
  expect(pairWarning(openRoms, ['kernal_rom', 'basic_rom'])).toBe(false);
  expect(pairWarning(openRoms, ['charset_rom', 'floppy_rom'])).toBe(false);
  expect(pairWarning(own, ['kernal_rom'])).toBe(false);
});

test('sizeProblem names a file of the wrong size for its slot and accepts the right size', () => {
  expect(sizeProblem('kernal_rom', new Uint8Array(100))).toBe('Your KERNAL ROM has 100 bytes, not 8192.');
  expect(sizeProblem('floppy_rom', new Uint8Array(8192))).toBe('Your 1541 ROM has 8192 bytes, not 16384.');
  expect(sizeProblem('kernal_rom', new Uint8Array(8192))).toBeNull();
});
