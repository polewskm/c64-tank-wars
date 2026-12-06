// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests tools/roms-build.mjs: the label reader, the 64tass finder, the signature check and the build itself.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildRoms, checkSignature, findTass, readLabels, ROM_SIGNATURES } from './roms-build.mjs';

const root = join(import.meta.dirname, '..');

test('readLabels reads decimal and hexadecimal values', () => {
  const labels = readLabels('SQR\t\t= $e006\nSTART = 40960\nbad line\nlow_case\t= $00FF\n');
  assert.equal(labels.get('SQR'), 0xE006);
  assert.equal(labels.get('START'), 40960);
  assert.equal(labels.get('low_case'), 0xFF);
  assert.equal(labels.size, 3);
});

test('findTass fails when TASS64 names a missing file', () => {
  assert.throws(() => findTass({ TASS64: join(root, 'no', 'such', '64tass') }), /TASS64 names .*doesn't exist/);
});

test('checkSignature takes every table entry and refuses the rest', () => {
  for (const [file, { size, starts }] of Object.entries(ROM_SIGNATURES)) {
    for (const start of starts) {
      const bytes = Buffer.alloc(size);
      bytes.set(start);
      checkSignature(file, bytes);
    }
  }
  const basic = (start, size = 8192) => {
    const bytes = Buffer.alloc(size);
    bytes.set(start);
    return bytes;
  };
  assert.throws(() => checkSignature('basic.rom', basic([0x94, 0xE3, 0x7B], 8191)), /basic\.rom/);
  assert.throws(() => checkSignature('basic.rom', basic([0xFF, 0xE3, 0x7B])), /basic\.rom/);
  assert.throws(() => checkSignature('basic.rom', basic([0x01, 0x02, 0x03])), /\$01 \$02 \$03.*vc64web would not/);
  assert.throws(() => checkSignature('other.rom', basic([0x94, 0xE3, 0x7B])), /other\.rom/);
});

test('the built BASIC and KERNAL ROMs have their sizes, first bytes and vectors', async () => {
  const { dir, labels } = await buildRoms(root);
  const basic = readFileSync(join(dir, 'basic.rom'));
  const kernal = readFileSync(join(dir, 'kernal.rom'));
  assert.equal(basic.length, 8192);
  assert.equal(kernal.length, 8192);
  assert.deepEqual([...basic.subarray(0, 3)], [0x94, 0xE3, 0x7B]);
  assert.deepEqual([...kernal.subarray(0, 3)], [0xA9, 0x93, 0x20]);
  assert.deepEqual([...kernal.subarray(8186)], [0x43, 0xFE, 0xE2, 0xFC, 0x48, 0xFF]);
  assert.equal(labels.get('SQR'), 0xE006);
});
