// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { expect, test } from 'vitest';
import { DISK_START, EMULATOR_CONFIG, emulatorUrl, loadMessage, readPageConfig, toBase64 } from './play';

function hashConfig(url: string): unknown {
  return JSON.parse(decodeURIComponent(url.slice(url.indexOf('#') + 1)));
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

test("the disk start waits for BASIC's end-of-program pointer, not for the emulator's bus count", () => {
  expect(DISK_START).toContain('wasm_peek(45)');
  expect(DISK_START).toContain('load"*",8');
  expect(DISK_START).toContain("'run'=>Enter");
  expect(DISK_START).not.toContain('disk_loading_finished');
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (body: string) => unknown;
  expect(() => new AsyncFunction(DISK_START)).not.toThrow();
});

test('readPageConfig reads the settings site-build.mjs writes, in their order', () => {
  const config = readPageConfig({ version: 'v1', shared: '', programs: 'v1/tankwars.prg v1/tankwars.d64' });
  expect(config.version).toBe('v1');
  expect(config.shared).toBe('');
  expect(config.programs.map((p) => [p.path, p.label])).toEqual([
    ['v1/tankwars.prg', 'Assembly version'],
    ['v1/tankwars.d64', 'Disk'],
  ]);
  expect(() => readPageConfig({ programs: 'v1/other.prg' })).toThrow(/other\.prg/);
});
