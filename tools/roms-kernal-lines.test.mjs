// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's logical lines of two rows, insert, delete and quote mode (docs/designs/own-roms/kernal.md,
// section "The Screen") on the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady, label } from './c64sim/rig.mjs';

// A ready machine and helpers: print a byte, put the cursor somewhere, read and fill the screen.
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
  const first = (row) => ram[0xd9 + row] & 0x80;
  // Every cell of row r holds 100 + r and its colour r & 15, and every row begins a logical line.
  const mark = () => {
    for (let row = 0; row < 25; row += 1) {
      for (let col = 0; col < 40; col += 1) {
        ram[0x0400 + row * 40 + col] = 100 + row;
        c64.colorRam[row * 40 + col] = row & 0x0f;
      }
      ram[0xd9 + row] = 0x80;
    }
  };
  // Puts the screen codes 1 to n on the line's cells, the colour of cell i being i & 15, and joins row 1 to row 0
  // when n is 80.
  const text = (row, n) => {
    for (let i = 0; i < n; i += 1) {
      ram[0x0400 + row * 40 + i] = i + 1;
      c64.colorRam[row * 40 + i] = i & 0x0f;
    }
    if (n > 40) ram[0xd9 + row + 1] = 0;
  };
  // The cell i of the line that starts on a row, i from 0 to 79.
  const at = (row, i) => cell(row + (i >= 40 ? 1 : 0), i % 40);
  const atColour = (row, i) => colour(row + (i >= 40 ? 1 : 0), i % 40);
  // The row pointer and the colour pointer follow the line's first row and the last column its length.
  const pointers = (row, last) => {
    assert.equal(ram[0xd1] | (ram[0xd2] << 8), 0x0400 + row * 40, 'row pointer');
    assert.equal(ram[0xf3] | (ram[0xf4] << 8), 0xd800 + row * 40, 'colour pointer');
    assert.equal(ram[0xd5], last, 'last column');
  };
  return { m, c64, ram, print, plot, cell, colour, cursor, first, mark, text, at, atColour, pointers };
}

test('40 characters make a two-row line and move the rows below down one', () => {
  const { print, plot, ram, cell, colour, cursor, first, mark, pointers } = setup();
  mark();
  plot(0, 0);
  print(0x1e);
  for (let i = 0; i < 40; i += 1) print(0x41);
  assert.equal(first(1), 0);
  assert.deepEqual(cursor(), [1, 40]);
  pointers(0, 79);
  assert.equal(first(0), 0x80);
  for (let col = 0; col < 40; col += 1) {
    assert.equal(cell(0, col), 0x01);
    assert.equal(colour(0, col), 5);
    assert.equal(cell(1, col), 0x20);
  }
  for (let row = 2; row < 25; row += 1) {
    assert.equal(first(row), 0x80, `row ${row}`);
    for (let col = 0; col < 40; col += 1) {
      assert.equal(cell(row, col), 100 + row - 1, `row ${row}`);
      assert.equal(colour(row, col), (row - 1) & 0x0f, `row ${row}`);
    }
  }
  print(0x42);
  assert.equal(cell(1, 0), 0x02);
  assert.equal(ram[0xd3], 41);
  assert.equal(colour(1, 0), 5);
});

test('40 characters on the bottom row scroll, and the line is rows 23 and 24', () => {
  const { print, plot, cell, colour, cursor, first, mark, pointers } = setup();
  mark();
  plot(24, 0);
  for (let i = 0; i < 40; i += 1) print(0x41);
  assert.deepEqual(cursor(), [24, 40]);
  pointers(23, 79);
  assert.equal(first(23), 0x80);
  assert.equal(first(24), 0);
  for (let row = 0; row < 23; row += 1) {
    assert.equal(first(row), 0x80);
    for (let col = 0; col < 40; col += 1) {
      assert.equal(cell(row, col), 100 + row + 1, `row ${row}`);
      assert.equal(colour(row, col), (row + 1) & 0x0f, `row ${row}`);
    }
  }
  for (let col = 0; col < 40; col += 1) {
    assert.equal(cell(23, col), 0x01);
    assert.equal(cell(24, col), 0x20);
  }
});

test('a character at column 79 starts a new logical line', () => {
  const { print, plot, cursor, first, mark, pointers } = setup();
  mark();
  plot(0, 0);
  for (let i = 0; i < 80; i += 1) print(0x41);
  assert.deepEqual(cursor(), [2, 0]);
  assert.equal(first(2), 0x80);
  assert.equal(first(1), 0);
  pointers(2, 39);
});

test('$1D from column 39 of a one-row line goes to the next row and leaves both lines one row', () => {
  const { print, plot, cursor, first, mark, pointers } = setup();
  mark();
  plot(3, 39);
  print(0x1d);
  assert.deepEqual(cursor(), [4, 0]);
  assert.equal(first(3), 0x80);
  assert.equal(first(4), 0x80);
  pointers(4, 39);
});

test('$11 and $91 within a two-row line change the column by 40', () => {
  const { print, plot, cursor, mark, pointers, text } = setup();
  mark();
  text(0, 80);
  plot(0, 5);
  pointers(0, 79);
  print(0x11);
  assert.deepEqual(cursor(), [1, 45]);
  pointers(0, 79);
  print(0x91);
  assert.deepEqual(cursor(), [0, 5]);
  pointers(0, 79);
  print(0x11, 0x11);
  assert.deepEqual(cursor(), [2, 5]);
  pointers(2, 39);
  print(0x91);
  assert.deepEqual(cursor(), [1, 45]);
  pointers(0, 79);
});

test('$9D from column 0 below a two-row line lands on its column 79, and $9D at column 40 goes up a row', () => {
  const { print, plot, cursor, mark, pointers, text } = setup();
  mark();
  text(0, 80);
  plot(2, 0);
  print(0x9d);
  assert.deepEqual(cursor(), [1, 79]);
  pointers(0, 79);
  plot(1, 40);
  print(0x9d);
  assert.deepEqual(cursor(), [0, 39]);
  pointers(0, 79);
  print(0x1d);
  assert.deepEqual(cursor(), [1, 40]);
});

test('$0D on the first row of a two-row line lands two rows down', () => {
  const { print, plot, cursor, mark, pointers, text } = setup();
  mark();
  text(0, 80);
  plot(0, 5);
  print(0x0d);
  assert.deepEqual(cursor(), [2, 0]);
  pointers(2, 39);
  plot(1, 50);
  print(0x0d);
  assert.deepEqual(cursor(), [2, 0]);
});

test('$14 in the middle of a line pulls the rest left and a space enters at the end', () => {
  const { print, plot, cursor, ram, mark, text, at, atColour, pointers } = setup();
  mark();
  text(0, 40);
  plot(0, 10);
  print(0x14);
  assert.deepEqual(cursor(), [0, 9]);
  pointers(0, 39);
  for (let i = 0; i < 40; i += 1) {
    const old = i < 9 ? i : i + 1;
    assert.equal(at(0, i), i === 39 ? 0x20 : old + 1, `cell ${i}`);
    assert.equal(atColour(0, i), i === 39 ? 14 : old & 0x0f, `colour ${i}`);
  }
  assert.equal(ram[0xd8], 0);
});

test('$14 at column 40 of a two-row line moves to column 39 and pulls the second row left', () => {
  const { print, plot, cursor, mark, text, at, pointers } = setup();
  mark();
  text(0, 80);
  plot(1, 40);
  pointers(0, 79);
  print(0x14);
  assert.deepEqual(cursor(), [0, 39]);
  pointers(0, 79);
  for (let i = 0; i < 80; i += 1) assert.equal(at(0, i), i < 39 ? i + 1 : i === 79 ? 0x20 : i + 2, `cell ${i}`);
});

test('$14 at the start of a line only moves left', () => {
  const { print, plot, cursor, mark, cell, pointers } = setup();
  mark();
  plot(5, 0);
  print(0x14);
  assert.deepEqual(cursor(), [4, 39]);
  pointers(4, 39);
  for (let col = 0; col < 40; col += 1) assert.equal(cell(4, col), 104);
  plot(0, 0);
  print(0x14);
  assert.deepEqual(cursor(), [0, 0]);
  assert.equal(cell(0, 0), 100);
});

test('$94 on a line with room pushes the rest right and counts in $D8', () => {
  const { print, plot, cursor, ram, mark, text, cell, colour } = setup();
  mark();
  text(0, 39);
  ram[0x0400 + 39] = 0x20;
  plot(0, 10);
  print(0x94);
  assert.deepEqual(cursor(), [0, 10]);
  assert.equal(ram[0xd8], 1);
  for (let col = 0; col < 40; col += 1) {
    const expected = col < 10 ? col + 1 : col === 10 ? 0x20 : col;
    assert.equal(cell(0, col), expected, `cell ${col}`);
  }
  assert.equal(colour(0, 11), 10 & 0x0f);
  assert.equal(cell(1, 0), 101);
});

test('$94 on a full one-row line grows it to two rows', () => {
  const { print, plot, cursor, ram, mark, text, cell, first, at, pointers } = setup();
  mark();
  text(3, 40);
  plot(3, 10);
  print(0x94);
  assert.deepEqual(cursor(), [3, 10]);
  assert.equal(ram[0xd8], 1);
  assert.equal(first(4), 0);
  pointers(3, 79);
  for (let i = 0; i < 41; i += 1) assert.equal(at(3, i), i < 10 ? i + 1 : i === 10 ? 0x20 : i, `cell ${i}`);
  assert.equal(first(5), 0x80);
  assert.equal(cell(5, 0), 104);
  assert.equal(cell(24, 0), 123);
});

test('$94 on a full two-row line does nothing', () => {
  const { print, plot, ram, mark, text } = setup();
  mark();
  text(0, 80);
  plot(0, 5);
  const before = Array.from(ram.subarray(0x0400, 0x0800));
  print(0x94);
  assert.deepEqual(Array.from(ram.subarray(0x0400, 0x0800)), before);
  assert.equal(ram[0xd8], 0);
});

test('after $22 control bytes print reversed, and $0D still acts and ends quote mode', () => {
  const { print, plot, cursor, ram, cell } = setup();
  print(0x22, 0x13, 0x11);
  assert.equal(ram[0xd4], 1);
  assert.equal(cell(0, 0), 0x22);
  assert.equal(cell(0, 1), 0x93);
  assert.equal(cell(0, 2), 0x91);
  assert.deepEqual(cursor(), [0, 3]);
  print(0x0d);
  assert.equal(ram[0xd4], 0);
  assert.deepEqual(cursor(), [1, 0]);
  plot(2, 0);
  print(0x22, 0x1d, 0x9d, 0x22);
  assert.equal(ram[0xd4], 0);
  assert.equal(cell(2, 1), 0x1d + 0x80);
  assert.equal(cell(2, 2), 0x9d + 0x40);
});

test('$14 acts in quote mode and $94 prints reversed', () => {
  const { print, cursor, cell } = setup();
  print(0x22, 0x41, 0x14);
  assert.deepEqual(cursor(), [0, 1]);
  assert.equal(cell(0, 1), 0x20);
  print(0x94);
  assert.equal(cell(0, 1), 0x94 + 0x40);
});

test('after one $94 the next character prints, so $13 prints reversed and $D8 returns to 0', () => {
  const { print, plot, cursor, ram, cell } = setup();
  plot(5, 5);
  print(0x94);
  assert.equal(ram[0xd8], 1);
  print(0x13);
  assert.equal(ram[0xd8], 0);
  assert.equal(cell(5, 5), 0x93);
  assert.deepEqual(cursor(), [5, 6]);
  print(0x13);
  assert.deepEqual(cursor(), [0, 0]);
});

test('scrolling twice when the new top row continues a logical line', () => {
  const { print, plot, cursor, ram, mark, cell, colour, first, pointers } = setup();
  mark();
  ram[0xda] = 0;
  plot(24, 3);
  print(0x11);
  assert.deepEqual(cursor(), [23, 3]);
  pointers(23, 39);
  for (let row = 0; row < 23; row += 1) {
    assert.equal(first(row), 0x80, `row ${row}`);
    assert.equal(cell(row, 0), 100 + row + 2, `row ${row}`);
    assert.equal(colour(row, 0), (row + 2) & 0x0f, `row ${row}`);
  }
  for (const row of [23, 24]) {
    assert.equal(first(row), 0x80, `row ${row}`);
    assert.equal(cell(row, 0), 0x20);
    assert.equal(colour(row, 0), 14);
  }
});

test('PLOT with carry set on a line second row returns the screen row and a column of 40 or more', () => {
  const { m, print, plot, mark, text } = setup();
  mark();
  text(0, 80);
  plot(0, 0);
  print(0x1d);
  plot(1, 45);
  const read = m.call(label('plot'), { carry: true });
  assert.deepEqual([read.x, read.y], [1, 45]);
});


test('growing a line, scrolling and inserting leave $02 and $FB-$FE as they were', () => {
  const { print, plot, ram, mark } = setup();
  mark();
  const spare = [0x02, 0xfb, 0xfc, 0xfd, 0xfe];
  const values = [0x5a, 0xa5, 0x3c, 0xc3, 0x69];
  spare.forEach((addr, i) => { ram[addr] = values[i]; });
  const kept = () => spare.map((addr) => ram[addr]);
  plot(0, 0);
  for (let i = 0; i < 40; i += 1) print(0x41);
  assert.deepEqual(kept(), values, 'after the line grew');
  plot(24, 0);
  for (let i = 0; i < 40; i += 1) print(0x41);
  assert.deepEqual(kept(), values, 'after the screen scrolled');
  print(0x94);
  assert.deepEqual(kept(), values, 'after an insert on a full one-row line');
});
