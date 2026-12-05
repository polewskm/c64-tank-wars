// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks the files ./build/build.ps1 wrote to artifacts/, for each source that exists.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tokenize } from './basic-tokenize.mjs';
import { readD64 } from './d64-write.mjs';

const root = join(import.meta.dirname, '..');
const asmSource = join(root, 'src/asm/tankwars.asm');
const basicSource = join(root, 'src/basic/tankwars.bas');
const artifact = (name) => {
  const path = join(root, 'artifacts', name);
  assert.ok(existsSync(path), `artifacts/${name} is missing: run ./build/build.ps1 first`);
  return new Uint8Array(readFileSync(path));
};

test('the assembly program loads at $0801 and starts with a SYS line', { skip: !existsSync(asmSource) }, () => {
  const prg = artifact('tankwars.prg');
  assert.deepEqual([...prg.subarray(0, 2)], [0x01, 0x08]);
  assert.equal(prg[6], 0x9e, 'the first line is SYS');
  assert.ok(prg.length < 0x8000 - 0x0801, 'the program stays below the VIC-II bank at $8000');
});

test('the BASIC program is the tokenized listing', { skip: !existsSync(basicSource) }, () => {
  assert.deepEqual(artifact('tankwars-basic.prg'), tokenize(readFileSync(basicSource, 'utf8')));
});

test('the disk holds each program, the assembly one first', {
  skip: !existsSync(asmSource) && !existsSync(basicSource),
}, () => {
  const disk = readD64(artifact('tankwars.d64'));
  assert.equal(disk.name, 'C64 TANK WARS');
  const expected = [];
  if (existsSync(asmSource)) expected.push(['TANK WARS', artifact('tankwars.prg')]);
  if (existsSync(basicSource)) expected.push(['TANK WARS BASIC', artifact('tankwars-basic.prg')]);
  assert.deepEqual(disk.files.map((f) => [f.name, f.data]), expected);
});
