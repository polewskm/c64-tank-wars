// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tokenize, tokenizeLine } from './basic-tokenize.mjs';

const hex = (bytes) => Buffer.from(bytes).toString('hex');

test('a one-line program has its load address, link, line number, tokens and end marker', () => {
  const prg = tokenize('10 print "hi"\n');
  assert.equal(hex(prg), '01080c080a00992022484922000000');
});

test('keywords are found inside names, as the C64 finds them', () => {
  assert.equal(hex(tokenizeLine('score=1').bytes), '5343b045b231');
});

test('? is PRINT and lists as PRINT', () => {
  const { bytes, listLength } = tokenizeLine('?1');
  assert.equal(hex(bytes), '9931');
  assert.equal(listLength, 'print1'.length);
});

test('INPUT# and PRINT# win over INPUT and PRINT', () => {
  assert.equal(hex(tokenizeLine('input#1,a').bytes), '84312c41');
  assert.equal(hex(tokenizeLine('print#1').bytes), '9831');
});

test('REM keeps the rest of the line as text', () => {
  assert.equal(hex(tokenizeLine('rem print').bytes), '8f205052494e54');
});

test('DATA keeps text up to an unquoted colon', () => {
  assert.equal(hex(tokenizeLine('data abc,print:print').bytes), '83204142432c5052494e543a99');
});

test('strings keep case and take codes', () => {
  assert.equal(hex(tokenizeLine('print "{clr}{$41}aA"').bytes), '9920229341' + '41c1' + '22');
});

test('codes work outside strings too, and {pi} is the pi character', () => {
  assert.equal(hex(tokenizeLine('a={pi}').bytes), '41b2ff');
});

test('line links chain from $0801', () => {
  const prg = tokenize('1 a=1\n2 b=2\n');
  assert.equal(prg[2] | (prg[3] << 8), 0x0801 + 4 + 3 + 1);
  const second = (prg[2] | (prg[3] << 8)) - 0x0801 + 2;
  assert.equal(prg[second] | (prg[second + 1] << 8), 0x0801 + 2 * 8);
});

test('blank lines and Windows line ends are fine', () => {
  assert.equal(hex(tokenize('10 end\r\n\r\n20 end\r\n')), hex(tokenize('10 end\n20 end\n')));
});

test('line numbers must rise', () => {
  assert.throws(() => tokenize('20 end\n10 end\n'), /line number 10 doesn't follow 20/);
});

test('an unknown code is an error', () => {
  assert.throws(() => tokenize('10 print "{nope}"\n'), /unknown code \{nope\}/);
});

test('a line LIST would show longer than 80 characters is an error', () => {
  assert.throws(() => tokenize(`10 rem ${'x'.repeat(75)}\n`), /lists as 82 characters/);
});

test('a line without a number is an error', () => {
  assert.throws(() => tokenize('print 1\n'), /must start with its line number/);
});
