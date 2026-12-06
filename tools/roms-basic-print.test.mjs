// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests BASIC's printing, line numbers and STOP key (docs/designs/own-roms/basic.md, section "Statements and
// Functions That Differ") on the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { booted } from './c64sim/rig.mjs';

const lines = (m) => m.screenText().split('\n');

// Types each string with a RETURN, runs until row `ready` is READY. with the cursor on the row below it, and returns
// the screen's rows.
function rows(m, typed, ready) {
  for (const text of typed) m.type(`${text}\r`);
  m.runUntil(() => m.c64.ram[0xd6] === ready + 1 && lines(m)[ready] === 'READY.', 3000000);
  return lines(m);
}

const STATEMENTS = [
  ['PRINT 2+3', [' 5'], 9],
  ['PRINT 1,2', [' 1' + ' '.repeat(8) + ' 2'], 9],
  ['PRINT 1;2', [' 1  2'], 9],
  ['PRINT "A";TAB(10);"B"', ['A' + ' '.repeat(9) + 'B'], 9],
  ['PRINT "A";SPC(3);"B"', ['A   B'], 9],
  ['PRINT "A":PRINT POS(0)', ['A', ' 0'], 10],
];

for (const ntsc of [false, true]) {
  const name = ntsc ? 'NTSC' : 'PAL';

  for (const [source, printed, ready] of STATEMENTS) {
    test(`${name}: ${source} prints ${JSON.stringify(printed)}`, () => {
      const m = booted({ ntsc });
      const screen = rows(m, [source], ready);
      assert.deepEqual(screen.slice(5, ready + 1), ['READY.', source, ...printed, '', 'READY.']);
    });
  }

  test(`${name}: LIST prints the line with no space before its number`, () => {
    const m = booted({ ntsc });
    const screen = rows(m, ['10 PRINT"A"', 'LIST'], 10);
    assert.deepEqual(screen.slice(6, 11), ['10 PRINT"A"', 'LIST', '', '10 PRINT"A"', 'READY.']);
  });

  test(`${name}: the STOP key breaks a program and CONT goes on`, () => {
    const m = booted({ ntsc });
    m.type('10 GOTO 10\r');
    m.type('RUN\r');
    m.run(100000);
    assert.equal(lines(m)[9], '');
    m.press(63);
    let screen = rows(m, [], 10);
    assert.deepEqual(screen.slice(6, 11), ['10 GOTO 10', 'RUN', '', 'BREAK IN 10', 'READY.']);
    m.type('CONT\r');
    m.run(100000);
    screen = lines(m);
    assert.equal(screen[11], 'CONT');
    assert.equal(screen[13], '');
    m.press(63);
    screen = rows(m, [], 14);
    assert.deepEqual(screen.slice(11, 15), ['CONT', '', 'BREAK IN 10', 'READY.']);
  });

  test(`${name}: STOP and END end a program`, () => {
    const m = booted({ ntsc });
    let screen = rows(m, ['10 PRINT"A":STOP', '20 PRINT"B":END', '30 PRINT"C"', 'RUN'], 13);
    assert.deepEqual(screen.slice(9, 14), ['RUN', 'A', '', 'BREAK IN 10', 'READY.']);
    screen = rows(m, ['CONT'], 17);
    assert.deepEqual(screen.slice(14, 18), ['CONT', 'B', '', 'READY.']);
    assert.ok(!screen.includes('C'), m.screenText());
  });
}
