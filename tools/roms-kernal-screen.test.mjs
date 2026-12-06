// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's printing to the screen, with one-row logical lines (docs/designs/own-roms/kernal.md, section
// "The Screen") on the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady, label } from './c64sim/rig.mjs';

// A ready machine and helpers: print a byte, put the cursor somewhere, read the screen.
function setup() {
  const m = kernalReady();
  const { c64 } = m;
  const { ram } = c64;
  const print = (...bytes) => {
    for (const a of bytes) m.call(label('print_screen'), { a });
  };
  const plot = (row, col) => m.call(label('plot'), { x: row, y: col, carry: false });
  const cell = (row, col) => ram[0x0400 + row * 40 + col];
  const colour = (row, col) => c64.colorRam[row * 40 + col] & 0x0f;
  const cursor = () => [ram[0xd6], ram[0xd3]];
  // The row pointer, the colour pointer and the line's last column must follow the row.
  const pointers = () => {
    const row = ram[0xd6];
    assert.equal(ram[0xd1] | (ram[0xd2] << 8), 0x0400 + row * 40, 'row pointer');
    assert.equal(ram[0xf3] | (ram[0xf4] << 8), 0xd800 + row * 40, 'colour pointer');
    assert.equal(ram[0xd5], 39, 'last column');
  };
  return { m, c64, ram, print, plot, cell, colour, cursor, pointers };
}

test('printable bytes become their screen codes, and A, X and Y are kept with carry clear', () => {
  const { m, ram, cell } = setup();
  const cases = [
    [0x20, 0x20], [0x3f, 0x3f], [0x40, 0x00], [0x41, 0x01], [0x5a, 0x1a], [0x5f, 0x1f], [0x60, 0x40], [0x7f, 0x5f],
    [0xa0, 0x60], [0xbf, 0x7f], [0xc0, 0x40], [0xdb, 0x5b], [0xfe, 0x7e], [0xff, 0x5e],
  ];
  for (const [byte, code] of cases) {
    m.call(label('print_screen'), { a: 0x93 });
    const result = m.call(label('print_screen'), { a: byte, x: 5, y: 6, carry: true });
    assert.equal(cell(0, 0), code, `byte $${byte.toString(16)}`);
    assert.deepEqual([result.a, result.x, result.y, result.carry], [byte, 5, 6, false]);
    assert.equal(ram[0xd3], 1);
  }
});

test('a printed character takes the colour in $0286', () => {
  const { print, colour, ram, plot } = setup();
  const codes = [0x90, 0x05, 0x1c, 0x9f, 0x9c, 0x1e, 0x1f, 0x9e, 0x81, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b];
  codes.forEach((byte, number) => {
    print(byte);
    assert.equal(ram[0x0286], number, `byte $${byte.toString(16)}`);
    plot(2, number);
    print(0x41);
    assert.equal(colour(2, number), number);
  });
});

test('reverse printing sets bit 7 of what is printed', () => {
  const { print, cell, plot } = setup();
  print(0x12, 0x41);
  assert.equal(cell(0, 0), 0x81);
  print(0x92, 0x41);
  assert.equal(cell(0, 1), 0x01);
});

test('$0E and $8E set and clear bit 1 of $D018, $08 and $09 set and clear bit 7 of $0291', () => {
  const { print, c64, ram } = setup();
  assert.equal(c64.vic[0x18] & 2, 0);
  print(0x0e);
  assert.equal(c64.vic[0x18] & 2, 2);
  print(0x8e);
  assert.equal(c64.vic[0x18] & 2, 0);
  print(0x08);
  assert.equal(ram[0x0291] & 0x80, 0x80);
  print(0x09);
  assert.equal(ram[0x0291] & 0x80, 0);
});

test('$0D and $8D move to the start of the next row and end reverse printing, quote mode and insert', () => {
  for (const byte of [0x0d, 0x8d]) {
    const { print, plot, ram, cursor, pointers } = setup();
    plot(3, 5);
    print(0x12);
    ram[0xd4] = 1;
    ram[0xd8] = 2;
    print(byte);
    assert.deepEqual(cursor(), [4, 0]);
    assert.deepEqual([ram[0xc7], ram[0xd4], ram[0xd8]], [0, 0, 0]);
    pointers();
  }
});

test('the cursor bytes move the cursor and keep the pointers right, in the middle and at every edge', () => {
  const { print, plot, cursor, pointers, cell } = setup();
  plot(10, 10);
  print(0x11);
  assert.deepEqual(cursor(), [11, 10]);
  pointers();
  print(0x91);
  assert.deepEqual(cursor(), [10, 10]);
  pointers();
  print(0x1d);
  assert.deepEqual(cursor(), [10, 11]);
  pointers();
  print(0x9d);
  assert.deepEqual(cursor(), [10, 10]);
  pointers();
  // Up from the top row and left from home do nothing.
  plot(0, 7);
  print(0x91);
  assert.deepEqual(cursor(), [0, 7]);
  pointers();
  plot(0, 0);
  print(0x9d);
  assert.deepEqual(cursor(), [0, 0]);
  pointers();
  // Left from column 0 goes to the end of the row above.
  plot(5, 0);
  print(0x9d);
  assert.deepEqual(cursor(), [4, 39]);
  pointers();
  // Right from column 39 goes to the start of the next row.
  print(0x1d);
  assert.deepEqual(cursor(), [5, 0]);
  pointers();
  // Down from the bottom row scrolls and stays on it; right from its last column does the same.
  plot(23, 3);
  print(0x41);
  plot(24, 3);
  print(0x11);
  assert.deepEqual(cursor(), [24, 3]);
  pointers();
  assert.equal(cell(22, 3), 0x01);
  plot(24, 39);
  print(0x1d);
  assert.deepEqual(cursor(), [24, 0]);
  pointers();
  assert.equal(cell(21, 3), 0x01);
});

test('$13 homes the cursor', () => {
  const { print, plot, cursor, pointers } = setup();
  plot(12, 30);
  print(0x13);
  assert.deepEqual(cursor(), [0, 0]);
  pointers();
});

test('$93 clears the screen with the colour in $0286 and homes', () => {
  const { print, plot, ram, cell, colour, cursor, pointers } = setup();
  print(0x1c);
  plot(7, 7);
  print(0x41, 0x41);
  ram.fill(0, 0xd9, 0xf2);
  print(0x93);
  for (let row = 0; row < 25; row += 1) {
    for (let col = 0; col < 40; col += 1) {
      assert.equal(cell(row, col), 0x20);
      assert.equal(colour(row, col), 2);
    }
  }
  for (let row = 0; row < 25; row += 1) assert.equal(ram[0xd9 + row] & 0x80, 0x80, `row ${row}`);
  assert.deepEqual(cursor(), [0, 0]);
  pointers();
});

test('printing past column 39 of a row goes to the next row, and of the bottom row scrolls', () => {
  const { print, plot, ram, c64, cell, colour, cursor, pointers } = setup();
  plot(3, 39);
  print(0x41);
  assert.deepEqual(cursor(), [4, 0]);
  pointers();
  for (let row = 0; row < 25; row += 1) {
    for (let col = 0; col < 40; col += 1) {
      ram[0x0400 + row * 40 + col] = row;
      c64.colorRam[row * 40 + col] = row & 0x0f;
    }
  }
  ram.fill(0x80, 0xd9, 0xf2);
  print(0x1e);
  plot(24, 39);
  print(0x42);
  assert.deepEqual(cursor(), [24, 0]);
  pointers();
  for (let row = 0; row < 23; row += 1) {
    for (let col = 0; col < 40; col += 1) {
      assert.equal(cell(row, col), row + 1, `row ${row} column ${col}`);
      assert.equal(colour(row, col), (row + 1) & 0x0f);
    }
  }
  assert.equal(cell(23, 39), 0x02);
  assert.equal(colour(23, 39), 5);
  assert.equal(cell(23, 0), 24);
  for (let col = 0; col < 40; col += 1) {
    assert.equal(cell(24, col), 0x20);
    assert.equal(colour(24, col), 5);
  }
  for (let row = 0; row < 25; row += 1) assert.equal(ram[0xd9 + row] & 0x80, 0x80, `row ${row}`);
});

test('PLOT reads the cursor with carry set and moves it with carry clear', () => {
  const { m, ram, pointers } = setup();
  const set = m.call(label('plot'), { x: 12, y: 34, carry: false });
  assert.deepEqual([ram[0xd6], ram[0xd3]], [12, 34]);
  pointers();
  assert.ok(set);
  const read = m.call(label('plot'), { carry: true });
  assert.deepEqual([read.x, read.y], [12, 34]);
});

test('SCREEN returns 40 columns and 25 rows', () => {
  const { m } = setup();
  const result = m.call(label('screen'));
  assert.deepEqual([result.x, result.y], [40, 25]);
});

test('a call of $E544 clears the screen', () => {
  const { m, print, cell, cursor } = setup();
  print(0x41);
  m.call(0xe544);
  assert.equal(cell(0, 0), 0x20);
  assert.deepEqual(cursor(), [0, 0]);
});

test('screen_init sets the keyboard settings, the VIC-II and the colours', () => {
  const { m, ram, c64, colour } = setup();
  ram.fill(0, 0x0286, 0x0292);
  ram[0xcc] = 0;
  m.call(label('screen_init'));
  assert.deepEqual([ram[0x0286], ram[0x0289], ram[0x028a], ram[0x028b], ram[0x028c], ram[0x0291]], [14, 10, 0, 4, 16, 0]);
  assert.deepEqual([ram[0xcc], ram[0xcd], ram[0x9a], ram[0x99]], [1, 20, 3, 0]);
  assert.deepEqual([c64.vic[0x11], c64.vic[0x16], c64.vic[0x18]], [0x1b, 0xc8, 0x15]);
  assert.deepEqual([c64.vic[0x15], c64.vic[0x1a], c64.vic[0x20], c64.vic[0x21]], [0, 0, 14, 6]);
  assert.deepEqual([...c64.vic.subarray(0x27, 0x2f)], [1, 2, 3, 4, 5, 6, 7, 12]);
  assert.equal(colour(0, 0), 14);
});
