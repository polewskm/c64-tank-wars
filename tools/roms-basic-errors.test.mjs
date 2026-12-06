// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests BASIC's error messages (docs/designs/own-roms/basic.md, section "Errors") on the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { booted } from './c64sim/rig.mjs';

const lines = (m) => m.screenText().split('\n');

const CASES = [
  ['X', '?SYNTAX  ERROR'],
  ['PRINT 1/0', '?DIVISION BY ZERO  ERROR'],
  ['PRINT SQR(-1)', '?ILLEGAL QUANTITY  ERROR'],
  ['PRINT 1E38*10', '?OVERFLOW  ERROR'],
  ['GOTO 5', "?UNDEF'D STATEMENT  ERROR"],
  ['NEXT', '?NEXT WITHOUT FOR  ERROR'],
  ['RETURN', '?RETURN WITHOUT GOSUB  ERROR'],
  ['READ A', '?OUT OF DATA  ERROR'],
  ['PRINT "A"+1', '?TYPE MISMATCH  ERROR'],
  ['DIM A(2):DIM A(2)', "?REDIM'D ARRAY  ERROR"],
  ['DIM B(2):PRINT B(3)', '?BAD SUBSCRIPT  ERROR'],
  ['INPUT A', '?ILLEGAL DIRECT  ERROR'],
  ['CONT', "?CAN'T CONTINUE  ERROR"],
  ['PRINT FNA(1)', "?UNDEF'D FUNCTION  ERROR"],
  ['DIM C(20000)', '?OUT OF MEMORY  ERROR'],
];

for (const ntsc of [false, true]) {
  const name = ntsc ? 'NTSC' : 'PAL';

  for (const [source, message] of CASES) {
    test(`${name}: ${source} gives ${message}`, () => {
      const m = booted({ ntsc });
      m.type(`${source}\r`);
      m.runUntil(() => {
        const at = lines(m).indexOf(message);
        return at >= 0 && lines(m)[at + 1] === 'READY.';
      }, 3000000);
      const screen = lines(m);
      const at = screen.indexOf(message);
      assert.ok(at >= 0, m.screenText());
      assert.equal(screen[at + 1], 'READY.', m.screenText());
    });
  }

  test(`${name}: an error in a program names its line`, () => {
    const m = booted({ ntsc });
    m.type('10 PRINT 1/0\r');
    m.type('RUN\r');
    const wanted = ['?DIVISION BY ZERO  ERROR IN 10', '?DIVISION BY ZERO  ERROR IN  10']; // step 21
    const find = () => lines(m).findIndex((line) => wanted.includes(line));
    m.runUntil(() => find() >= 0 && lines(m)[find() + 1] === 'READY.', 3000000);
    const at = find();
    assert.ok(at >= 0, m.screenText());
    assert.equal(lines(m)[at + 1], 'READY.', m.screenText());
  });
}
