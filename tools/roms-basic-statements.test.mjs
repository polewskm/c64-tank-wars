// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests BASIC's statements (docs/designs/own-roms/basic.md, section "What BASIC V2 Is Known For") on the test
// machine: each case types a short program and checks what it prints.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { booted, direct, program } from './c64sim/rig.mjs';

const screenRows = (m) => m.screenText().split('\n');

// Types NEW, each line of a program, clears the screen and types RUN, and returns without waiting for READY.
function start(m, lines) {
  m.type('NEW\r');
  for (const line of lines) m.type(`${line}\r`);
  m.type('\x93RUN\r');
}

// Runs until READY. shows with the cursor at the start of the row below it, and returns the rows after RUN, the
// empty ones left out.
function finish(m, limit = 50000000) {
  const { ram } = m.c64;
  m.runUntil(() => ram[0xd6] > 1 && ram[0xd3] === 0 && screenRows(m)[ram[0xd6] - 1] === 'READY.', limit);
  return screenRows(m).slice(1, ram[0xd6] - 1).filter((row) => row !== '');
}

// Types NEW and each line of a program, and lets the machine settle.
function enter(m, lines) {
  m.type('NEW\r');
  for (const line of lines) m.type(`${line}\r`);
  m.run(500000);
}

const LISTING = ['10 PRINT "A"', '20 PRINT "B"', '30 PRINT "C"'];

// A program and what it prints.
const PROGRAMS = [
  ['FOR with a positive STEP', ['10 FOR I=1 TO 5 STEP 2:PRINT I:NEXT'], [' 1', ' 3', ' 5']],
  ['FOR with a negative STEP', ['10 FOR I=3 TO 1 STEP -1:PRINT I:NEXT'], [' 3', ' 2', ' 1']],
  ['FOR with a fractional STEP', ['10 FOR I=0 TO 1 STEP .25:PRINT I:NEXT'], [' 0', ' .25', ' .5', ' .75', ' 1']],
  [
    'nested FOR loops',
    ['10 FOR I=1 TO 2:FOR J=1 TO 2:PRINT I*10+J:NEXT J:NEXT I'],
    [' 11', ' 12', ' 21', ' 22'],
  ],
  [
    'NEXT I,J',
    ['10 FOR J=1 TO 2:FOR I=1 TO 2:PRINT J*10+I:NEXT I,J'],
    [' 11', ' 12', ' 21', ' 22'],
  ],
  ['a FOR loop whose limit is already passed runs once', ['10 FOR I=5 TO 1:PRINT I:NEXT'], [' 5']],
  [
    'nested GOSUB and RETURN',
    [
      '10 GOSUB 100:PRINT "D":END',
      '100 PRINT "A":GOSUB 200:PRINT "C":RETURN',
      '200 PRINT "B":RETURN',
    ],
    ['A', 'B', 'C', 'D'],
  ],
  [
    'IF THEN with a statement',
    ['10 IF 1=1 THEN PRINT "YES"', '20 IF 1=2 THEN PRINT "NO"', '30 PRINT "END"'],
    ['YES', 'END'],
  ],
  [
    'IF THEN with a line number',
    ['10 IF 1=1 THEN 30', '20 PRINT "SKIPPED"', '30 PRINT "END"'],
    ['END'],
  ],
  [
    'IF with GOTO',
    ['10 IF 1=1 GOTO 30', '20 PRINT "SKIPPED"', '30 PRINT "END"'],
    ['END'],
  ],
  [
    'ON GOTO in and out of range',
    [
      '10 FOR I=0 TO 3:ON I GOTO 100,200',
      '20 PRINT "OUT";I',
      '30 GOTO 300',
      '100 PRINT "ONE":GOTO 300',
      '200 PRINT "TWO"',
      '300 NEXT:END',
    ],
    ['OUT 0', 'ONE', 'TWO', 'OUT 3'],
  ],
  [
    'ON GOSUB in and out of range',
    [
      '10 FOR I=0 TO 3:ON I GOSUB 100,200:PRINT "BACK";I:NEXT:END',
      '100 PRINT "ONE":RETURN',
      '200 PRINT "TWO":RETURN',
    ],
    ['BACK 0', 'ONE', 'BACK 1', 'TWO', 'BACK 2', 'BACK 3'],
  ],
  [
    'DIM of a two-dimensional array',
    ['10 DIM A(2,3):A(2,3)=7:A(1,1)=5:PRINT A(2,3):PRINT A(1,1):PRINT A(0,0)'],
    [' 7', ' 5', ' 0'],
  ],
  [
    'DIM of a string array',
    ['10 DIM S$(2):S$(0)="A":S$(2)="C":PRINT S$(0);S$(1);S$(2)'],
    ['AC'],
  ],
  [
    'an undimensioned array has 11 elements',
    ['10 A(10)=4:PRINT A(10):PRINT A(11)'],
    [' 4', '?BAD SUBSCRIPT  ERROR IN 10'],
  ],
  ['an integer variable truncates', ['10 A%=7/2:PRINT A%'], [' 3']],
  [
    'string concatenation and comparison',
    [
      '10 A$="TANK"+"WARS":PRINT A$:PRINT A$="TANKWARS"',
      '20 PRINT "A"<"B":PRINT "B"<"A":PRINT "AB">"A"',
    ],
    ['TANKWARS', '-1', '-1', ' 0', '-1'],
  ],
  [
    'DATA, READ and RESTORE',
    [
      '10 READ A,B,C$:PRINT A:PRINT B:PRINT C$',
      '20 RESTORE:READ D:PRINT D',
      '30 DATA 1,2.5,"HI, THERE"',
    ],
    [' 1', ' 2.5', 'HI, THERE', ' 1'],
  ],
  ['DEF FN and its use', ['10 DEF FNA(X)=X*X+1:PRINT FNA(3)'], [' 10']],
  ['POKE and PEEK at $C000', ['10 POKE 49152,123:PRINT PEEK(49152)'], [' 123']],
  ['CLR clears a variable', ['10 A=5:CLR:PRINT A'], [' 0']],
  ['REM and a colon after it are ignored', ['10 REM HELLO:PRINT "NO"', '20 PRINT "YES"'], ['YES']],
  ['END in the middle', ['10 PRINT "A":END:PRINT "B"'], ['A']],
  ['LET with and without the word', ['10 LET A=3:B=4:PRINT A+B'], [' 7']],
  ['AB and ABC are the same variable', ['10 AB=5:ABC=6:PRINT AB:PRINT ABC'], [' 6', ' 6']],
  [
    'a 255-character string prints',
    ['10 A$="":FOR I=1 TO 255:A$=A$+"X":NEXT', '20 PRINT LEN(A$)', '30 PRINT A$'],
    [' 255', ...Array(6).fill('X'.repeat(40)), 'X'.repeat(15)],
  ],
  [
    'a 256-character string is too long',
    ['10 A$="":FOR I=1 TO 256:A$=A$+"X":NEXT'],
    ['?STRING TOO LONG  ERROR IN 10'],
  ],
  [
    'many string operations end normally',
    ['10 FOR I=1 TO 500:A$=A$+"X":A$="":NEXT:PRINT "OK"'],
    ['OK'],
  ],
];

for (const ntsc of [false, true]) {
  const name = ntsc ? 'NTSC' : 'PAL';

  for (const [title, lines, shown] of PROGRAMS) {
    test(`${name}: ${title}`, () => {
      assert.deepEqual(program(booted({ ntsc }), lines), shown);
    });
  }

  test(`${name}: INPUT with a prompt takes two typed values`, () => {
    const m = booted({ ntsc });
    start(m, ['10 INPUT "A,B";A,B:PRINT A+B']);
    m.runUntil(() => screenRows(m)[1] === 'A,B?', 3000000);
    m.type('3,4\r');
    assert.deepEqual(finish(m), ['A,B? 3,4', ' 7']);
  });

  test(`${name}: a letter typed for a number prints ?REDO FROM START`, () => {
    const m = booted({ ntsc });
    start(m, ['10 INPUT "A,B";A,B:PRINT A+B']);
    m.runUntil(() => screenRows(m)[1] === 'A,B?', 3000000);
    m.type('X,1\r');
    m.runUntil(() => screenRows(m).includes('?REDO FROM START'), 3000000);
    m.run(1000000);
    m.type('5,6\r');
    assert.deepEqual(finish(m).slice(0, 2), ['A,B? X,1', '?REDO FROM START']);
    assert.equal(screenRows(m).includes(' 11'), true);
  });

  test(`${name}: GET in a loop ends when a key is typed`, () => {
    const m = booted({ ntsc });
    start(m, ['10 GET A$:IF A$="" THEN 10', '20 PRINT "KEY=";A$']);
    m.run(2000000);
    assert.equal(screenRows(m).includes('KEY=Q'), false);
    m.type('Q');
    assert.deepEqual(finish(m), ['KEY=Q']);
  });

  test(`${name}: WAIT 198,1 ends when a key is typed`, () => {
    const m = booted({ ntsc });
    start(m, ['10 WAIT 198,1:PRINT "GO"']);
    m.run(2000000);
    assert.equal(screenRows(m).includes('GO'), false);
    m.type('A');
    m.runUntil(() => screenRows(m).includes('GO'), 3000000);
  });

  test(`${name}: STOP then CONT carries on`, () => {
    const m = booted({ ntsc });
    assert.deepEqual(program(m, ['10 PRINT "A":STOP:PRINT "B"']), ['A', 'BREAK IN 10']);
    assert.deepEqual(direct(m, 'CONT'), ['B']);
  });

  test(`${name}: LIST of a three-line program`, () => {
    const m = booted({ ntsc });
    enter(m, LISTING);
    assert.deepEqual(direct(m, 'LIST'), LISTING);
  });

  test(`${name}: LIST 20 lists one line`, () => {
    const m = booted({ ntsc });
    enter(m, LISTING);
    assert.deepEqual(direct(m, 'LIST 20'), [LISTING[1]]);
  });

  test(`${name}: LIST 10-20 lists two lines`, () => {
    const m = booted({ ntsc });
    enter(m, LISTING);
    assert.deepEqual(direct(m, 'LIST 10-20'), [LISTING[0], LISTING[1]]);
  });

  test(`${name}: a line is replaced and a line is deleted by typing its number`, () => {
    const m = booted({ ntsc });
    enter(m, LISTING);
    m.type('20 PRINT "X"\r');
    m.type('30\r');
    assert.deepEqual(direct(m, 'LIST'), [LISTING[0], '20 PRINT "X"']);
  });

  test(`${name}: NEW leaves LIST empty`, () => {
    const m = booted({ ntsc });
    enter(m, LISTING);
    assert.deepEqual(direct(m, 'NEW'), []);
    assert.deepEqual(direct(m, 'LIST'), []);
  });
}
