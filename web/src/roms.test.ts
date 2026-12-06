// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { expect, test } from 'vitest';
import { readPageConfig, STORED_ROMS, toBase64 } from './play';
import {
  ADOPTED_NAME,
  loadRomChoice,
  offeredPrograms,
  ownRomKey,
  pairWarning,
  PROFILE_KEY,
  ROM_PROFILES,
  profileById,
  readOwnRoms,
  sizeProblem,
  writeOwnRom,
} from './roms';

const programs = readPageConfig({ programs: 'tankwars.prg tankwars-basic.prg tankwars.d64' }).programs;
const openRoms = profileById('open-roms');
const own = profileById('own');

function fakeStorage(entries: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(entries));
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
  return { map, storage };
}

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

test("a visitor's file is kept for its profile only, replaced, removed, and refused without storage", () => {
  const { map, storage } = fakeStorage();
  const bytes = new Uint8Array(8192).fill(7);
  expect(writeOwnRom(storage, 'open-roms', 'kernal_rom', { name: 'k.bin', bytes })).toBe(true);
  expect([...map.keys()]).toEqual([ownRomKey('open-roms', 'kernal_rom')]);
  expect(readOwnRoms(storage, 'open-roms')).toEqual({ kernal_rom: { name: 'k.bin', bytes } });
  expect(readOwnRoms(storage, 'own')).toEqual({});
  expect(writeOwnRom(storage, 'open-roms', 'kernal_rom', null)).toBe(true);
  expect(map.size).toBe(0);
  expect(writeOwnRom(null, 'open-roms', 'kernal_rom', { name: 'k.bin', bytes })).toBe(false);
});

test('a stored value that does not parse or has the wrong size counts as no file', () => {
  const { storage } = fakeStorage({
    [ownRomKey('own', 'kernal_rom')]: 'not json',
    [ownRomKey('own', 'basic_rom')]: JSON.stringify({ name: 'b.bin', base64: toBase64(new Uint8Array(10)) }),
  });
  expect(readOwnRoms(storage, 'own')).toEqual({});
});

test('the chosen profile is kept, an unknown one falls back to the default, and a fresh visit stores the default', () => {
  expect(loadRomChoice(fakeStorage({ [PROFILE_KEY]: 'own' }).storage).profileId).toBe('own');
  const gone = fakeStorage({ [PROFILE_KEY]: 'gone' });
  expect(loadRomChoice(gone.storage).profileId).toBe('open-roms');
  expect(gone.map.get(PROFILE_KEY)).toBe('gone');
  const fresh = fakeStorage();
  expect(loadRomChoice(fresh.storage).profileId).toBe('open-roms');
  expect(fresh.map.get(PROFILE_KEY)).toBe('open-roms');
  expect(loadRomChoice(null)).toEqual({ profileId: 'open-roms', own: { 'open-roms': {}, own: {} } });
});

test("a visitor with the emulator's four ROMs keeps them as Your own ROMs", () => {
  const stored = {
    [STORED_ROMS.kernal_rom]: toBase64(new Uint8Array(8192)),
    [STORED_ROMS.basic_rom]: toBase64(new Uint8Array(8192)),
    [STORED_ROMS.charset_rom]: toBase64(new Uint8Array(4096)),
    [STORED_ROMS.floppy_rom]: toBase64(new Uint8Array(16384)),
  };
  const full = fakeStorage(stored);
  const choice = loadRomChoice(full.storage);
  expect(choice.profileId).toBe('own');
  expect(Object.values(choice.own.own ?? {}).map((rom) => rom.name)).toEqual([
    ADOPTED_NAME,
    ADOPTED_NAME,
    ADOPTED_NAME,
    ADOPTED_NAME,
  ]);
  expect(full.map.get(PROFILE_KEY)).toBe('own');

  const { [STORED_ROMS.floppy_rom]: _floppy, ...three } = stored;
  expect(loadRomChoice(fakeStorage(three).storage).profileId).toBe('open-roms');
});
