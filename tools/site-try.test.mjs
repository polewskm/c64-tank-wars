// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the parts of tools/site-try.mjs that need no browser.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jammed, parseArgs, romLines, screenLines, tanksOn } from './site-try.mjs';

test('parseArgs runs all four checks when none is named, and in order when some are', () => {
  assert.deepEqual(parseArgs([]), ['roms', 'asm', 'basic', 'disk']);
  assert.deepEqual(parseArgs(['disk', 'roms']), ['roms', 'disk']);
  assert.deepEqual(parseArgs(['basic']), ['basic']);
});

test('parseArgs refuses a name it does not know', () => {
  assert.throws(() => parseArgs(['roms', 'tape']), /tape/);
});

test('screenLines maps the screen codes to 25 lines of text', () => {
  const codes = new Array(1000).fill(32);
  [20, 1, 14, 11].forEach((code, i) => { codes[i] = code; });
  codes[40] = 0;
  codes[41] = 49;
  codes[42] = 100;
  const lines = screenLines(codes);
  assert.equal(lines.length, 25);
  assert.equal(lines[0], 'TANK');
  assert.equal(lines[1], '@1.');
  assert.equal(lines[24], '');
});

test('romLines counts the lines that detect a ROM and the lines that load its stored copy', () => {
  const lines = [
    'load drive=0 file=basic_rom.bin len=8192, header bytes= 94, e3, 7b',
    'detected rom_type=basic_rom.',
    'load drive=0 file=basic.rom len=8192, header bytes= 94, e3, 7b',
    'detected rom_type=basic_rom.',
    'load drive=0 file=1541.rom len=16384, header bytes= 97, aa, aa',
    'detected rom_type=vc1541_rom.',
  ];
  assert.deepEqual(romLines(lines), {
    basic_rom: { detected: 2, stored: 1 },
    kernal_rom: { detected: 0, stored: 0 },
    char_rom: { detected: 0, stored: 0 },
    vc1541_rom: { detected: 1, stored: 0 },
  });
});

test('jammed finds the line vc64web logs when a CPU stops', () => {
  assert.equal(jammed(['wasm_run', 'vC64 message=CPU_JAMMED, data=0', 'wasm_halt']), true);
  assert.equal(jammed(['wasm_run', 'vC64 message=RUN, data=51436033']), false);
  assert.equal(jammed([]), false);
});

test('tanksOn holds for sprites 0 and 1 and never for -1, the answer of a frame with no emulator', () => {
  assert.equal(tanksOn(3), true);
  assert.equal(tanksOn(7), true);
  assert.equal(tanksOn(1), false);
  assert.equal(tanksOn(0), false);
  assert.equal(tanksOn(-1), false);
});
