// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the character ROM (docs/designs/own-roms/chargen.md): the ROM tools/roms-build.mjs wrote from
// roms/chargen/glyphs.txt, and the tool that builds it.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildChargen } from './chargen-build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const glyphs = readFileSync(join(root, 'roms', 'chargen', 'glyphs.txt'), 'utf8');
const rom = readFileSync(join(root, 'artifacts', 'roms', 'chargen.rom'));

const glyph = (set, code) => [...rom.subarray((set - 1) * 2048 + code * 8, (set - 1) * 2048 + code * 8 + 8)];
const hexes = (bytes) => bytes.map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
const letters = Array.from({ length: 26 }, (_, i) => i + 1);
const digits = Array.from({ length: 10 }, (_, i) => 0x30 + i);

test('the ROM is the build of the drawings, 4096 bytes starting $00 $3C $66', () => {
  assert.equal(rom.length, 4096);
  assert.deepEqual([...rom.subarray(0, 3)], [0x00, 0x3c, 0x66]);
  assert.deepEqual([...buildChargen(glyphs)], [...rom]);
});

test('the second half of each set is the first half with every bit flipped', () => {
  for (const set of [1, 2]) {
    for (let code = 0; code < 0x80; code++) {
      assert.deepEqual(glyph(set, code + 0x80), glyph(set, code).map((byte) => byte ^ 0xff), `set ${set} code ${code}`);
    }
  }
});

test('set 2 has set 1 upper case at $41-$5A and its own lower case at $01-$1A', () => {
  for (const code of letters) {
    assert.deepEqual(glyph(2, code + 0x40), glyph(1, code), `upper case ${code}`);
    assert.notDeepEqual(glyph(2, code), glyph(1, code), `lower case ${code}`);
  }
});

test('no two of set 1 codes $01 to $3F are equal, and only $20 is empty', () => {
  const seen = new Map();
  for (let code = 1; code <= 0x3f; code++) {
    const key = hexes(glyph(1, code));
    assert.ok(!seen.has(key), `codes ${seen.get(key)} and ${code} are equal`);
    seen.set(key, code);
    assert.equal(key === '00 00 00 00 00 00 00 00', code === 0x20, `code ${code}`);
  }
});

test('code $20 is empty and $A0 is full in both sets', () => {
  for (const set of [1, 2]) {
    assert.deepEqual(glyph(set, 0x20), new Array(8).fill(0x00));
    assert.deepEqual(glyph(set, 0xa0), new Array(8).fill(0xff));
  }
});

test('letters and digits keep columns 0 and 7 empty, and set 1 ones row 7 too', () => {
  const inside = (bytes) => bytes.every((byte) => (byte & 0x81) === 0);
  for (const code of [...letters, ...digits]) {
    assert.ok(inside(glyph(1, code)), `set 1 code ${code}`);
    assert.equal(glyph(1, code)[7], 0, `set 1 code ${code} row 7`);
  }
  for (const code of letters) assert.ok(inside(glyph(2, code)), `set 2 code ${code}`);
});

test('zero differs from O, and one from I and l', () => {
  assert.notDeepEqual(glyph(1, 0x30), glyph(1, 0x0f));
  assert.notDeepEqual(glyph(1, 0x31), glyph(1, 0x09));
  assert.notDeepEqual(glyph(1, 0x31), glyph(2, 0x0c));
});

test('the generated characters match the Graphics table', () => {
  assert.deepEqual(glyph(1, 0x40), [0x00, 0x00, 0x00, 0xff, 0xff, 0x00, 0x00, 0x00]);
  assert.deepEqual(glyph(1, 0x66), [0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55]);
  assert.deepEqual(glyph(1, 0x7f), [0xf0, 0xf0, 0xf0, 0xf0, 0x0f, 0x0f, 0x0f, 0x0f]);
});

test('the tool refuses each kind of bad file, naming the line or the code', () => {
  const lines = glyphs.split('\n');
  const join_ = (list) => list.join('\n');
  const start = lines.indexOf('= 1 00 @');

  const shortRow = [...lines];
  shortRow[start + 2] = '..###..';
  assert.throws(() => buildChargen(join_(shortRow)), new RegExp(`line ${start + 3}\\b`));

  const twice = [...lines.slice(0, start + 9), ...lines.slice(start, start + 9), ...lines.slice(start + 9)];
  assert.throws(() => buildChargen(join_(twice)), /line \d+: code 00 is drawn twice in set 1/);

  const generated = [...lines, '', '= 1 40 line', ...new Array(8).fill('........')];
  assert.throws(() => buildChargen(join_(generated)), /line \d+: code 40 of set 1 is generated/);

  const at = lines.indexOf('= 2 05 e');
  const missing = [...lines.slice(0, at), ...lines.slice(at + 9)];
  assert.throws(() => buildChargen(join_(missing)), /code 05 of set 2/);
});
