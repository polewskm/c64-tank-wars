// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { expect, test } from 'vitest';
import {
  EMULATOR_CONFIG,
  emulatorUrl,
  hasCommodoreRoms,
  loadMessage,
  readPageConfig,
  romProblems,
  STORED_ROMS,
  toBase64,
} from './play';

function hashConfig(url: string): unknown {
  return JSON.parse(decodeURIComponent(url.slice(url.indexOf('#') + 1)));
}

function fakeStorage(entries: [string, string][]): Pick<Storage, 'getItem'> {
  const map = new Map(entries);
  return { getItem: (key) => map.get(key) ?? null };
}

test('emulatorUrl passes the configuration for a program in the hash', () => {
  const url = emulatorUrl('../', 'tankwars.prg');
  expect(url.startsWith('../vc64web/index.html#')).toBe(true);
  expect(hashConfig(url)).toEqual(EMULATOR_CONFIG);
});

test('emulatorUrl turns off the disk dialog only for a disk and never asks for openROMS', () => {
  const disk = hashConfig(emulatorUrl('../', 'tankwars.d64'));
  expect(disk).toEqual({ ...EMULATOR_CONFIG, dialog_on_disk: false });
  expect(disk).not.toHaveProperty('openROMS');
  expect(hashConfig(emulatorUrl('../', 'tankwars.prg'))).not.toHaveProperty('openROMS');
});

test('toBase64 encodes bytes as base64', () => {
  expect(toBase64(new Uint8Array([0, 1, 2, 253, 254, 255]))).toBe('AAEC/f7/');
  const bytes = new Uint8Array(8192).map((_, i) => (i * 7) & 0xff);
  expect(Uint8Array.from(atob(toBase64(bytes)), (c) => c.charCodeAt(0))).toEqual(bytes);
});

test('hasCommodoreRoms needs all four stored ROMs and a BASIC that is not Open ROMs', () => {
  const open = new Uint8Array(8192).map((_, i) => (i * 7) & 0xff);
  const other = new Uint8Array(8192).map((_, i) => (i * 5) & 0xff);
  const stored = (basic: string): [string, string][] =>
    Object.values(STORED_ROMS).map((name) => [name, name === 'basic_rom.bin' ? basic : 'AAAA']);
  expect(hasCommodoreRoms(fakeStorage([]), open)).toBe(false);
  expect(hasCommodoreRoms(fakeStorage(stored(toBase64(open))), open)).toBe(false);
  expect(hasCommodoreRoms(fakeStorage(stored(toBase64(other))), open)).toBe(true);
  const withoutFloppy = stored(toBase64(other)).filter(([name]) => name !== 'vc1541_rom.bin');
  expect(hasCommodoreRoms(fakeStorage(withoutFloppy), open)).toBe(false);
});

test('romProblems names each missing or wrongly sized ROM', () => {
  const good = {
    kernal_rom: new Uint8Array(8192),
    basic_rom: new Uint8Array(8192),
    charset_rom: new Uint8Array(4096),
    floppy_rom: new Uint8Array(16384),
  };
  expect(romProblems(good)).toEqual([]);
  const { floppy_rom: _, ...withoutFloppy } = good;
  const problems = romProblems({ ...withoutFloppy, kernal_rom: new Uint8Array(100) });
  expect(problems).toHaveLength(2);
  expect(problems[0]).toContain('KERNAL');
  expect(problems[0]).toContain('8192');
  expect(problems[1]).toContain('1541');
});

test('loadMessage carries the ROMs, the program and its name', () => {
  const roms = { kernal_rom: new Uint8Array([1]), basic_rom: new Uint8Array([2]) };
  const file = new Uint8Array([3, 4]);
  expect(loadMessage(file, 'tankwars.prg', roms)).toEqual({
    cmd: 'load',
    kernal_rom: roms.kernal_rom,
    basic_rom: roms.basic_rom,
    file,
    file_name: 'tankwars.prg',
  });
});

test('readPageConfig reads the settings site-build.mjs writes, in their order', () => {
  const config = readPageConfig({ version: 'v1', shared: '', programs: 'v1/tankwars.prg v1/tankwars.d64' });
  expect(config.version).toBe('v1');
  expect(config.shared).toBe('');
  expect(config.programs.map((p) => [p.path, p.label, p.roms])).toEqual([
    ['v1/tankwars.prg', 'Assembly version', 'any'],
    ['v1/tankwars.d64', 'Disk', 'commodore'],
  ]);
  expect(() => readPageConfig({ programs: 'v1/other.prg' })).toThrow(/other\.prg/);
});
