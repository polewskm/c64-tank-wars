// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests BASIC's numbers and functions (docs/designs/own-roms/basic.md, section "What BASIC V2 Is Known For") on the
// test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { booted, direct } from './c64sim/rig.mjs';

const PRINTS = [
  ['2+2', ' 4'],
  ['-5', '-5'],
  ['7/2', ' 3.5'],
  ['1/3', ' .333333333'],
  ['.5', ' .5'],
  ['0.01', ' .01'],
  ['1E10', ' 1E+10'],
  ['1E-5', ' 1E-05'],
  ['123456789', ' 123456789'],
  ['1234567890', ' 1.23456789E+09'],
  ['2^10', ' 1024'],
  ['ATN(1)', ' .785398163'],
  // The value is pi rounded to 32 bits; Microsoft's FOUT rounds it up on its way to nine digits.
  ['ATN(1)*4', ' 3.14159266'],
  ['\xff', ' 3.14159265'],
  ['SQR(2)', ' 1.41421356'],
  ['EXP(1)', ' 2.71828183'],
  ['LOG(10)', ' 2.30258509'],
  ['SIN(1)', ' .841470985'],
  ['COS(1)', ' .540302306'],
  ['TAN(1)', ' 1.55740772'],
  ['INT(-3.5)', '-4'],
  ['ABS(-2)', ' 2'],
  ['SGN(-9)', '-1'],
  ['3=3', '-1'],
  ['3<2', ' 0'],
  ['5 AND 3', ' 1'],
  ['5 OR 3', ' 7'],
  ['NOT 0', '-1'],
  ['VAL("12AB")', ' 12'],
  ['ASC("A")', ' 65'],
  ['LEN("TANK")', ' 4'],
  ['STR$(5)+"!"', ' 5!'],
  ['CHR$(65)', 'A'],
  ['LEFT$("TANKWARS",4)', 'TANK'],
  ['MID$("TANKWARS",5,3)', 'WAR'],
  ['RIGHT$("TANKWARS",4)', 'WARS'],
  ['PEEK(1)AND7', ' 7'],
  ['LOG(0)', '?ILLEGAL QUANTITY  ERROR'],
];

for (const ntsc of [false, true]) {
  const name = ntsc ? 'NTSC' : 'PAL';
  const shared = booted({ ntsc });

  for (const [expression, shown] of PRINTS) {
    const title = expression === '\xff' ? 'the byte $FF' : expression;
    test(`${name}: PRINT ${title} shows ${JSON.stringify(shown)}`, () => {
      assert.deepEqual(direct(shared, 'PRINT ' + expression), [shown]);
    });
  }

  test(`${name}: ATN(1)*4 is pi rounded to 32 bits`, () => {
    const m = booted({ ntsc });
    const { ram } = m.c64;
    assert.deepEqual(direct(m, 'A=ATN(1)*4'), []);
    const variable = ram[0x2d] | (ram[0x2e] << 8);
    assert.deepEqual([...ram.subarray(variable, variable + 7)], [0x41, 0x00, 0x82, 0x49, 0x0f, 0xda, 0xa2]);
  });

  test(`${name}: PRINT FRE(0) shows "-26627" on a fresh machine`, () => {
    assert.deepEqual(direct(booted({ ntsc }), 'PRINT FRE(0)'), ['-26627']);
  });

  test(`${name}: RND(-1) shows the same value on two fresh machines`, () => {
    const first = direct(booted({ ntsc }), 'PRINT RND(-1)');
    assert.equal(first.length, 1);
    assert.deepEqual(direct(booted({ ntsc }), 'PRINT RND(-1)'), first);
  });

  test(`${name}: RND(1) is at least 0 and below 1`, () => {
    const shown = direct(booted({ ntsc }), 'PRINT RND(1)');
    assert.equal(shown.length, 1);
    assert.ok(Number(shown[0]) >= 0 && Number(shown[0]) < 1);
  });

  test(`${name}: two RND(0) calls a second apart differ`, () => {
    const m = booted({ ntsc });
    const first = direct(m, 'PRINT RND(0)');
    m.run(1000000);
    const second = direct(m, 'PRINT RND(0)');
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    assert.notEqual(first[0], second[0]);
  });

  test(`${name}: TI counts while a program runs`, () => {
    const m = booted({ ntsc });
    m.type('10 T=TI:FOR I=1 TO 500:NEXT:PRINT TI-T\r');
    const shown = direct(m, 'RUN');
    assert.equal(shown.length, 1);
    assert.ok(Number(shown[0]) > 0);
  });

  test(`${name}: TI$ takes a time and shows it`, () => {
    const shown = direct(booted({ ntsc }), 'TI$="000000":PRINT TI$');
    assert.equal(shown.length, 1);
    assert.ok(['000000', '000001'].includes(shown[0]));
  });
}
