// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the page script's logic in web/play.js.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMULATOR_CONFIG,
  STORED_ROMS,
  emulatorUrl,
  hasCommodoreRoms,
  loadMessage,
  romProblems,
  toBase64,
} from '../web/play.js';

function hashConfig(url) {
  return JSON.parse(decodeURIComponent(url.slice(url.indexOf('#') + 1)));
}

function fakeStorage(entries) {
  const map = new Map(entries);
  return { getItem: (key) => map.get(key) ?? null };
}

test('emulatorUrl passes the configuration for a program in the hash', () => {
  const url = emulatorUrl('../', 'tankwars.prg');
  assert.ok(url.startsWith('../vc64web/index.html#'));
  assert.deepEqual(hashConfig(url), EMULATOR_CONFIG);
});

test('emulatorUrl turns off the disk dialog only for a disk and never asks for openROMS', () => {
  const disk = hashConfig(emulatorUrl('../', 'tankwars.d64'));
  assert.deepEqual(disk, { ...EMULATOR_CONFIG, dialog_on_disk: false });
  assert.equal('openROMS' in disk, false);
  assert.equal('openROMS' in hashConfig(emulatorUrl('../', 'tankwars.prg')), false);
});

test('toBase64 matches Node.js', () => {
  const bytes = new Uint8Array(8192).map((_, i) => (i * 7) & 0xff);
  assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'));
});

test('hasCommodoreRoms needs all four stored ROMs and a BASIC that is not Open ROMs', () => {
  const open = new Uint8Array(8192).map((_, i) => (i * 7) & 0xff);
  const other = new Uint8Array(8192).map((_, i) => (i * 5) & 0xff);
  const stored = (basic) => Object.values(STORED_ROMS).map((name) => [name, name === 'basic_rom.bin' ? basic : 'AAAA']);
  assert.equal(hasCommodoreRoms(fakeStorage([]), open), false);
  assert.equal(hasCommodoreRoms(fakeStorage(stored(toBase64(open))), open), false);
  assert.equal(hasCommodoreRoms(fakeStorage(stored(toBase64(other))), open), true);
  const withoutFloppy = stored(toBase64(other)).filter(([name]) => name !== 'vc1541_rom.bin');
  assert.equal(hasCommodoreRoms(fakeStorage(withoutFloppy), open), false);
});

test('romProblems names each missing or wrongly sized ROM', () => {
  const good = {
    kernal_rom: new Uint8Array(8192),
    basic_rom: new Uint8Array(8192),
    charset_rom: new Uint8Array(4096),
    floppy_rom: new Uint8Array(16384),
  };
  assert.deepEqual(romProblems(good), []);
  const problems = romProblems({ ...good, kernal_rom: new Uint8Array(100), floppy_rom: undefined });
  assert.equal(problems.length, 2);
  assert.ok(problems[0].includes('KERNAL') && problems[0].includes('8192'));
  assert.ok(problems[1].includes('1541'));
});

test('loadMessage carries the ROMs, the program and its name', () => {
  const roms = { kernal_rom: new Uint8Array([1]), basic_rom: new Uint8Array([2]) };
  const file = new Uint8Array([3, 4]);
  assert.deepEqual(loadMessage(file, 'tankwars.prg', roms), {
    cmd: 'load',
    kernal_rom: roms.kernal_rom,
    basic_rom: roms.basic_rom,
    file,
    file_name: 'tankwars.prg',
  });
});
