// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests tools/basic-port.mjs, which ports Microsoft's BASIC source (vendor/ms-basic/m6502.asm) to 64tass.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { flatten, ident, port, translate } from './basic-port.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('a symbol keeps six upper-case characters and 64tass-safe punctuation', () => {
  assert.equal(ident('Foobarbaz'), 'FOOBAR');
  assert.equal(ident('A$B'), 'AS_B');
  assert.equal(ident('A.B'), 'A_B');
});

test('flatten keeps the body of a conditional that holds for REALIO=3 and drops one that does not', () => {
  const result = flatten('IFE REALIO-3,<\n\tLDA\t#1\n>\nIFN REALIO-3,<\n\tLDA\t#2\n>\n');
  assert.match(result.text, /LDA\t#1/);
  assert.doesNotMatch(result.text, /LDA\t#2/);
  assert.equal(result.kept, 1);
  assert.equal(result.dropped, 1);
  assert.deepEqual(result.unresolved, []);
});

test('translate writes labels, numbers, strings and macro calls as 64tass and lower-cases opcodes', () => {
  const { text, warnings } = translate(
    'FOOBARBAZ:\tLDA\t#^O17\t;c\n\tLDX\t#^D10\n\tLDA\t#"A"\n\tLDAI\tFOO\n\tJMP\tFOOBARBAZ\n');
  assert.deepEqual(warnings, []);
  const lines = text.split('\n');
  assert.ok(lines.includes('FOOBAR  lda #15 ;c'));
  assert.ok(lines.includes('        ldx #10'));
  assert.ok(lines.includes('        lda #65'));
  assert.ok(lines.includes('        #LDAI FOO'));
  assert.ok(lines.includes('        jmp FOOBAR'));
});

test('the whole source ports without warnings and assembles to 8455 bytes', () => {
  const result = port(readFileSync(join(root, 'vendor/ms-basic/m6502.asm'), 'latin1'));
  assert.equal(result.text.split('\n').length - 1, 6214);
  assert.equal(result.kept, 188);
  assert.equal(result.dropped, 109);
  assert.deepEqual(result.warnings, []);

  const folder = mkdtempSync(join(tmpdir(), 'basic-port-'));
  try {
    writeFileSync(join(folder, 'basic.asm'), result.text);
    copyFileSync(join(root, 'roms/basic/macros.asm'), join(folder, 'macros.asm'));
    const tass = process.env.TASS64 || '64tass';
    const run = spawnSync(tass, ['--quiet', '--case-sensitive', '-b', '-Wall', '-o', join(folder, 'basic.bin'),
      join(folder, 'basic.asm')], { encoding: 'utf8' });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
    assert.equal(statSync(join(folder, 'basic.bin')).size, 8455);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
