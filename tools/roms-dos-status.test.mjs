// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the drive's DOS (docs/designs/own-roms/dos1541.md, sections "The ROM's Start", "The command channel" and "The
// Main Loop") on the test machine: its reset, the command channel, the status text and the LED, with the KERNAL and
// BASIC on the other end of the bus.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { booted, direct, program } from './c64sim/rig.mjs';

const disk = new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.d64', import.meta.url)));

const READ = '10 OPEN 15,8,15:INPUT#15,A,B$,C,D:S=ST:CLOSE 15:PRINT A;B$;C;D;S';
const VERSION = ' 73 TANK WARS DOS V1 1541 0  0  64';
const OK = ' 0 OK 0  0  64';
const PROTECT = ' 26 WRITE PROTECT ON 0  0  64';
const SYNTAX = ' 31 SYNTAX ERROR 0  0  64';

const sent = (text) => `10 OPEN 15,8,15,"${text}":INPUT#15,A,B$,C,D:S=ST:CLOSE 15:PRINT A;B$;C;D;S`;
const long = (count, letter) => [
  `10 FOR I=1 TO ${count}:N$=N$+"${letter}":NEXT`,
  '20 OPEN 15,8,15,N$:INPUT#15,A,B$,C,D:S=ST:CLOSE 15:PRINT A;B$;C;D;S',
];

function released(c64) {
  const { bus } = c64.c64;
  assert.deepEqual(
    [bus.c64Atn, bus.c64Clk, bus.c64Data, bus.driveClk, bus.driveData],
    [false, false, false, false, false],
  );
}

test('dos1541.rom is 16384 bytes and begins $97 $AA $AA', () => {
  const rom = readFileSync(new URL('../artifacts/roms/dos1541.rom', import.meta.url));
  assert.equal(rom.length, 16384);
  assert.deepEqual([...rom.subarray(0, 3)], [0x97, 0xaa, 0xaa]);
});

for (const [name, ntsc] of [['PAL', false], ['NTSC', true]]) {
  const make = () => booted({ ntsc, drive: true, disk });

  test(`${name}: reset leaves the status 73, and reading it makes it 0`, () => {
    const c64 = make();
    assert.deepEqual(program(c64, [READ]), [VERSION]);
    assert.deepEqual(program(c64, [READ]), [OK]);
    assert.equal(c64.drive.led, false);
    assert.equal(c64.drive.motor, false);
    released(c64);
  });

  test(`${name}: commands sent with OPEN`, () => {
    const c64 = make();
    const cases = [
      ['N:X,01', PROTECT], ['S:X', PROTECT], ['R:A=B', PROTECT], ['C:A=B', PROTECT], ['V0', PROTECT],
      ['Q', SYNTAX], ['N', SYNTAX], ['U', SYNTAX], ['UX', SYNTAX],
      ['I', OK], ['I0', OK],
      ['UI', VERSION], ['UJ', VERSION], ['U:', VERSION],
    ];
    for (const [text, row] of cases) {
      assert.deepEqual(program(c64, [sent(text)]), [row], text);
    }
    released(c64);
  });

  test(`${name}: commands sent with PRINT#`, () => {
    const c64 = make();
    const line = (text) => `10 OPEN 15,8,15:PRINT#15,"${text}":INPUT#15,A,B$:PRINT A;B$:CLOSE 15`;
    assert.deepEqual(program(c64, [line('N:X,01')]), [' 26 WRITE PROTECT ON']);
    assert.deepEqual(program(c64, [line('I')]), [' 0 OK']);
  });

  test(`${name}: a command of 41 characters runs and one of 42 is error 32`, () => {
    const c64 = make();
    assert.deepEqual(program(c64, long(41, 'I')), [OK]);
    assert.deepEqual(program(c64, long(41, 'A')), [SYNTAX]);
    assert.deepEqual(program(c64, long(42, 'I')), [' 32 SYNTAX ERROR 0  0  64']);
  });

  test(`${name}: the status comes a byte at a time, each in a talk of its own`, () => {
    const c64 = make();
    program(c64, [READ]);
    const rows = program(c64, [
      '10 OPEN 15,8,15',
      '20 GET#15,A$:S=ST:PRINT A$;:IF S=0 THEN 20',
      '30 PRINT S',
      '40 CLOSE 15',
    ]);
    assert.deepEqual(rows, ['00, OK,00,00', ' 64']);
  });

  test(`${name}: the LED blinks while the status is an error and goes off when it is read`, () => {
    const c64 = make();
    assert.deepEqual(program(c64, ['10 OPEN 15,8,15,"Q":CLOSE 15']), []);
    c64.runUntil(() => c64.drive.led, 2000000);
    c64.runUntil(() => !c64.drive.led, 2000000);
    c64.runUntil(() => c64.drive.led, 2000000);
    assert.deepEqual(program(c64, [READ]), [SYNTAX]);
    c64.runUntil(() => !c64.drive.led, 2000000);
    for (let i = 0; i < 100; i++) {
      c64.run(10000);
      assert.equal(c64.drive.led, false);
    }
  });

  test(`${name}: another device number is not the drive`, () => {
    const c64 = make();
    assert.deepEqual(program(c64, ['10 OPEN 15,9,15:INPUT#15,A']), ['?DEVICE NOT PRESENT  ERROR IN 10']);
    assert.deepEqual(direct(c64, 'CLOSE 15'), []);
    assert.deepEqual(direct(c64, 'LOAD"X",9'), ['SEARCHING FOR X', '?DEVICE NOT PRESENT  ERROR']);
    assert.deepEqual(program(c64, [READ]), [VERSION]);
    released(c64);
  });
}
