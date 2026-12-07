// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the drive's DOS (docs/designs/own-roms/dos1541.md, sections "The directory and files", "Channels", "The
// directory listing" and "The command channel") on the test machine: the directory, `LOAD`, `VERIFY`, `GET#`, three
// channels, the LED and the motor, and what a write is answered, with the KERNAL and BASIC on the other end of the
// bus.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readD64, writeD64 } from './d64-write.mjs';
import { booted, direct, program } from './c64sim/rig.mjs';

const disk = new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.d64', import.meta.url)));
const game = readD64(disk);

const READ = '10 OPEN 15,8,15:INPUT#15,A,B$,C,D:S=ST:CLOSE 15:PRINT A;B$;C;D;S';
const OK = ' 0 OK 0  0  64';
const LIMIT = 100000000;

function released(c64) {
  const { bus } = c64.c64;
  assert.deepEqual(
    [bus.c64Atn, bus.c64Clk, bus.c64Data, bus.driveClk, bus.driveData],
    [false, false, false, false, false],
  );
}

// The 25 rows of the screen as text: bit 7 of each code dropped, a code under 32 as the character 64 above it.
function rows(c64) {
  const { ram } = c64.c64;
  const result = [];
  for (let row = 0; row < 25; row += 1) {
    let text = '';
    for (let column = 0; column < 40; column += 1) {
      let code = ram[0x0400 + row * 40 + column] & 0x7f;
      if (code < 32) code += 64;
      text += String.fromCharCode(code);
    }
    result.push(text.replace(/ +$/, ''));
  }
  return result;
}

const word = (c64, address) => c64.c64.ram[address] + 256 * c64.c64.ram[address + 1];

function listing(c64) {
  assert.deepEqual(direct(c64, 'LOAD"$",8', LIMIT), ['SEARCHING FOR $', 'LOADING']);
  direct(c64, 'LIST');
  const all = rows(c64).slice(2);
  return all.slice(0, all.indexOf('READY.'));
}

function bytes(length) {
  const data = new Uint8Array(length);
  data[1] = 0xc0;
  for (let i = 2; i < length; i += 1) data[i] = (i * 7) & 0xff;
  return data;
}

const sum = (length) => bytes(length).reduce((total, byte) => total + byte, 0);

const SIZES = [
  ['ONE', 3], ['EXACT', 254], ['OVER', 255], ['TWO BLOCKS', 400], ['TEN', 2500], ['HUNDRED', 25200],
  ['SIXTEEN CHARS 16', 3], ['DELETED', 3], ['USER', 3], ['RELATIVE', 3], ['GONE', 3], ['LAST', 3],
];
const own = writeD64({
  name: 'TEST DISK',
  id: '64',
  files: SIZES.map(([name, length]) => ({ name, data: bytes(length) })),
});
[0x82, 0x82, 0x82, 0x81, 0xc2, 0x02, 0x82, 0x80, 0x83, 0x84, 0x00, 0x82].forEach((type, i) => {
  own[0x16600 + (i < 8 ? 0 : 0x300) + (i % 8) * 32 + 2] = type;
});

const OWN_LIST = [
  `0 "TEST DISK       " 64 2A`,
  `1    "ONE"              PRG`,
  `1    "EXACT"            PRG`,
  `2    "OVER"             PRG`,
  `2    "TWO BLOCKS"       SEQ`,
  `10   "TEN"              PRG<`,
  `100  "HUNDRED"         *PRG`,
  `1    "SIXTEEN CHARS 16" PRG`,
  `1    "DELETED"          DEL`,
  `1    "USER"             USR`,
  `1    "RELATIVE"         REL`,
  `1    "LAST"             PRG`,
  `542 BLOCKS FREE.`,
];

const count = (file) => [
  `10 OPEN 2,8,2,"${file}"`,
  '20 GET#2,A$:S=ST:N=N+1:T=T+ASC(A$+CHR$(0)):IF S=0 THEN 20',
  '30 CLOSE 2:PRINT N;T;S',
];

for (const [name, ntsc] of [['PAL', false], ['NTSC', true]]) {
  const make = (image = disk) => booted({ ntsc, drive: true, disk: image });

  test(`${name}: the game disk's directory`, () => {
    const c64 = make();
    const pad = (blocks) => (blocks < 10 ? '   ' : blocks < 100 ? '  ' : ' ');
    const expected = [
      '0 "TANK WARS V1    " TW 2A',
      ...game.files.map((file) => `${file.blocks} ${pad(file.blocks)}"${file.name}"${' '.repeat(17 - file.name.length)}PRG`),
      `${game.freeBlocks} BLOCKS FREE.`,
    ];
    assert.equal(game.files.length, 3);
    assert.deepEqual(listing(c64), expected);
    assert.deepEqual(program(c64, [READ]), [OK]);
    released(c64);
  });

  test(`${name}: own disk, a directory of two sectors`, () => {
    const c64 = make(own);
    assert.deepEqual(listing(c64), OWN_LIST);
    assert.equal(word(c64, 0x2d), 0x0801 + 387);
  });

  test(`${name}: LOAD of each program`, () => {
    const c64 = make();
    const cases = [
      ['*', 0], ['MENU', 0], ['TANK WARS', 1], ['TANK WARS BASIC', 2], ['TANK*', 1], ['T?NK WARS B*', 2],
      ['0:MENU', 0], ['TANK WARS,P', 1],
    ];
    for (const [pattern, index] of cases) {
      const { data } = game.files[index];
      assert.deepEqual(direct(c64, `LOAD"${pattern}",8`, LIMIT), [`SEARCHING FOR ${pattern}`, 'LOADING'], pattern);
      assert.deepEqual(c64.c64.ram.subarray(0x0801, 0x0801 + data.length - 2), data.subarray(2), pattern);
      assert.equal(word(c64, 0x2d), 0x0801 + data.length - 2, pattern);
      assert.equal(c64.c64.ram[0x90], 64, pattern);
      assert.deepEqual(program(c64, [READ]), [OK], pattern);
      released(c64);
    }
  });

  test(`${name}: a typed LOAD, the LED and the motor`, () => {
    const c64 = make();
    direct(c64, 'LOAD"MENU",8', LIMIT);
    assert.deepEqual(c64.screenText().split('\n').slice(0, 5), [
      'LOAD"MENU",8', '', 'SEARCHING FOR MENU', 'LOADING', 'READY.',
    ]);
    c64.run(10000);
    assert.equal(c64.drive.led, false);
    assert.equal(c64.drive.motor, true);
    const start = c64.c64.cycles;
    c64.runUntil(() => !c64.drive.motor, 3000000);
    const taken = c64.c64.cycles - start;
    assert.ok(taken > 1500000 && taken < 2500000, `the motor went off after ${taken} cycles`);
  });

  test(`${name}: own disk, the file's own address`, () => {
    const c64 = make(own);
    assert.deepEqual(direct(c64, 'LOAD"OVER",8,1', LIMIT), ['SEARCHING FOR OVER', 'LOADING']);
    assert.deepEqual(c64.c64.ram.subarray(0xc000, 0xc000 + 253), bytes(255).subarray(2));
    assert.equal(word(c64, 0xae), 0xc000 + 253);
    assert.deepEqual(direct(c64, 'NEW'), []);
    assert.deepEqual(direct(c64, 'LOAD"EXACT",8', LIMIT), ['SEARCHING FOR EXACT', 'LOADING']);
    assert.deepEqual(c64.c64.ram.subarray(0x0801, 0x0801 + 252), bytes(255).subarray(2, 254));
    assert.equal(word(c64, 0xae), 0x0801 + 252);
  });

  test(`${name}: VERIFY`, () => {
    const c64 = make();
    direct(c64, 'LOAD"TANK WARS",8', LIMIT);
    assert.deepEqual(direct(c64, 'VERIFY"TANK WARS",8', LIMIT), ['SEARCHING FOR TANK WARS', 'VERIFYING', 'OK']);
    assert.deepEqual(direct(c64, 'POKE 2100,PEEK(2100)+1'), []);
    assert.deepEqual(
      direct(c64, 'VERIFY"TANK WARS",8', LIMIT),
      ['SEARCHING FOR TANK WARS', 'VERIFYING', '?VERIFY  ERROR'],
    );
  });

  test(`${name}: errors`, () => {
    const c64 = make();
    assert.deepEqual(direct(c64, 'LOAD"NOPE",8', LIMIT), ['SEARCHING FOR NOPE', '?FILE NOT FOUND  ERROR']);
    c64.runUntil(() => c64.drive.led, 2000000);
    c64.runUntil(() => !c64.drive.led, 2000000);
    assert.deepEqual(program(c64, [READ]), [' 62 FILE NOT FOUND 0  0  64']);
    assert.deepEqual(program(c64, [READ]), [OK]);
    assert.deepEqual(
      direct(c64, 'LOAD"TANK WARS,S",8', LIMIT),
      ['SEARCHING FOR TANK WARS,S', '?FILE NOT FOUND  ERROR'],
    );
    assert.deepEqual(program(c64, [READ]), [' 64 FILE TYPE MISMATCH 0  0  64']);
    assert.deepEqual(direct(c64, 'LOAD"MENU",8', LIMIT), ['SEARCHING FOR MENU', 'LOADING']);
    assert.deepEqual(program(c64, [READ]), [OK]);
    released(c64);

    const empty = booted({ ntsc, drive: true });
    assert.deepEqual(direct(empty, 'LOAD"MENU",8', LIMIT), ['SEARCHING FOR MENU', '?FILE NOT FOUND  ERROR']);
    assert.deepEqual(program(empty, [READ]), [' 74 DRIVE NOT READY 18  1  64']);
    assert.deepEqual(direct(empty, 'LOAD"$",8', LIMIT), ['SEARCHING FOR $', '?FILE NOT FOUND  ERROR']);
    assert.deepEqual(program(empty, [READ]), [' 74 DRIVE NOT READY 18  0  64']);
    assert.deepEqual(
      program(empty, ['10 OPEN 15,8,15,"I":INPUT#15,A,B$,C,D:S=ST:CLOSE 15:PRINT A;B$;C;D;S']),
      [' 74 DRIVE NOT READY 18  0  64'],
    );
  });

  test(`${name}: own disk, GET#`, () => {
    const c64 = make(own);
    for (const [file, length] of [['ONE,P,R', 3], ['EXACT', 254], ['OVER', 255], ['TWO BLOCKS,S', 400]]) {
      assert.deepEqual(program(c64, count(file), LIMIT), [` ${length}  ${sum(length)}  64`], file);
    }
    assert.deepEqual(program(c64, [READ]), [OK]);
    assert.deepEqual(
      program(c64, [
        '10 OPEN 2,8,2,"ONE":OPEN 3,8,3,"$"',
        '20 GET#3,A$:GET#2,B$:GET#3,C$:PRINT ASC(A$);ASC(B$+CHR$(0));ASC(C$);ST',
        '30 CLOSE 3:CLOSE 2:OPEN 3,8,3:GET#3,A$:PRINT ASC(A$);ST:CLOSE 3',
      ], LIMIT),
      [' 1  0  4  0', ' 13  66'],
    );
    assert.deepEqual(program(c64, [READ]), [OK]);
    released(c64);
  });

  test(`${name}: three channels and the LED`, () => {
    const c64 = make();
    const status = '20 OPEN 15,8,15:INPUT#15,A,B$:CLOSE 15:PRINT A;B$';
    assert.deepEqual(
      program(c64, ['10 OPEN 2,8,2,"MENU":OPEN 3,8,3,"TANK*":OPEN 4,8,4,"$"', status], LIMIT),
      [' 0 OK'],
    );
    for (let i = 0; i < 100; i += 1) {
      c64.run(10000);
      assert.equal(c64.drive.led, true);
    }
    const cases = [
      ['10 OPEN 5,8,5,"MENU"', ' 70 NO CHANNEL'],
      ['10 OPEN 6,8,2,"TANK WARS"', ' 0 OK'],
      ['10 OPEN 7,8,7,"MENU"', ' 70 NO CHANNEL'],
      ['10 OPEN 7,8,3:CLOSE 7:OPEN 7,8,7,"MENU"', ' 0 OK'],
      ['10 OPEN 8,8,15,"UI":CLOSE 8:OPEN 8,8,8,"MENU"', ' 0 OK'],
    ];
    for (const [line, row] of cases) {
      assert.deepEqual(program(c64, [line, status], LIMIT), [row], line);
    }
    assert.deepEqual(program(c64, ['10 OPEN 8,8,8:CLOSE 8']), []);
    c64.run(10000);
    assert.equal(c64.drive.led, false);
    released(c64);
  });

  test(`${name}: nothing is written`, () => {
    const c64 = make();
    const protect = ' 26 WRITE PROTECT ON 0  0  64';
    for (const line of [
      '10 OPEN 2,8,2,"X,S,W":CLOSE 2',
      '10 OPEN 2,8,2,"MENU,P,A":CLOSE 2',
      '10 OPEN 2,8,1,"MENU":CLOSE 2',
      '10 OPEN 2,8,2,"MENU":PRINT#2,"X":CLOSE 2',
    ]) {
      assert.deepEqual(program(c64, [line]), [], line);
      assert.deepEqual(program(c64, [READ]), [protect], line);
    }
    assert.deepEqual(direct(c64, 'SAVE"X",8', LIMIT), ['SAVING X']);
    assert.deepEqual(program(c64, [READ]), [protect]);
    released(c64);
  });

  test(`${name}: names`, () => {
    const c64 = make();
    for (const text of ['0:', ',S', ':']) {
      assert.deepEqual(program(c64, [`10 OPEN 2,8,2,"${text}":CLOSE 2`]), [], text);
      assert.deepEqual(program(c64, [READ]), [' 34 SYNTAX ERROR 0  0  64'], text);
    }
    assert.deepEqual(program(c64, [`10 OPEN 2,8,2,"${'A'.repeat(42)}":CLOSE 2`]), []);
    assert.deepEqual(program(c64, [READ]), [' 32 SYNTAX ERROR 0  0  64']);
  });
}
