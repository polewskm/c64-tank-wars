// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests that vc64web takes each of the four built ROMs (issue #54): it picks a ROM's slot from its size and first three
// bytes alone, so those bytes are part of each ROM's layout. The table is the one in the comment above ROM_SIGNATURES
// in tools/roms-build.mjs: https://github.com/vc64web/virtualc64web/blob/1d168a567410f6aac7dd91e5e784066b4ba53095/Emulator/Media/RomFile.cpp#L20-L46

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildRoms, checkSignature, ROM_SIGNATURES } from './roms-build.mjs';

const root = join(import.meta.dirname, '..');

const hexes = (starts) => starts.map(
  (start) => start.map((byte) => byte.toString(16).toUpperCase().padStart(2, '0')).join(' '),
);

const ISSUE = {
  'basic.rom': { size: 8192, starts: ['94 E3 7B', '94 E3 B7'] },
  'kernal.rom': { size: 8192, starts: ['85 56 20', 'A9 93 20', '20 2E BA', '20 02 BE'] },
  'chargen.rom': { size: 4096, starts: ['3C 66 6E', '00 3C 66', '70 88 08', '00 3C 4A', '7C C6 DE', '38 44 5C'] },
  'dos1541.rom': { size: 16384, starts: ['97 AA AA', '97 E0 43', '97 46 AD', '97 DB 43'] },
};
const BUILT = {
  'basic.rom': '94 E3 7B',
  'kernal.rom': 'A9 93 20',
  'chargen.rom': '00 3C 66',
  'dos1541.rom': '97 AA AA',
};

test('ROM_SIGNATURES is the table of issue #54', () => {
  const table = Object.fromEntries(
    Object.entries(ROM_SIGNATURES).map(([file, { size, starts }]) => [file, { size, starts: hexes(starts) }]),
  );
  assert.deepEqual(table, ISSUE);
});

test('each built ROM has its slot, its size and a first three bytes vc64web takes', async () => {
  const { dir } = await buildRoms(root);
  for (const [file, { size, starts }] of Object.entries(ISSUE)) {
    const bytes = readFileSync(join(dir, file));
    assert.equal(bytes.length, size, file);
    const first = hexes([[...bytes.subarray(0, 3)]])[0];
    assert.ok(starts.includes(first), `${file} begins ${first}`);
    assert.notEqual(bytes[0], 0xff, file);
    assert.equal(first, BUILT[file], file);
    checkSignature(file, bytes);
  }
});

test('the bytes the signatures stand on are never run', async () => {
  const { dir } = await buildRoms(root);
  const kernal = readFileSync(join(dir, 'kernal.rom'));
  assert.equal(kernal[0x0394], 0x4c);
  assert.equal(kernal[0x037b], 0x4c);
  const dos = readFileSync(join(dir, 'dos1541.rom'));
  const reset = dos[0x3ffc] | (dos[0x3ffd] << 8);
  assert.ok(reset >= 0xc003 && reset <= 0xfff9, `reset vector $${reset.toString(16)}`);
});

test("the drive's ROM starts at $EAA0, where vc64web starts the drive's CPU", async () => {
  const { dir } = await buildRoms(root);
  const dos = readFileSync(join(dir, 'dos1541.rom'));
  assert.equal(dos[0x3ffc] | (dos[0x3ffd] << 8), 0xeaa0);
  assert.equal(dos[0x2aa0], 0x4c);
  const target = dos[0x2aa1] | (dos[0x2aa2] << 8);
  assert.ok(target >= 0xc003 && target < 0xeaa0, `$EAA0 jumps to $${target.toString(16)}`);
});
