// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's line input and channels (docs/designs/own-roms/kernal.md, sections "Line Input" and "Channels")
// on the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady } from './c64sim/rig.mjs';

const SETLFS = 0xffba;
const SETNAM = 0xffbd;
const OPEN = 0xffc0;
const CLOSE = 0xffc3;
const CHKIN = 0xffc6;
const CHKOUT = 0xffc9;
const CLRCHN = 0xffcc;
const CHRIN = 0xffcf;
const CHROUT = 0xffd2;
const GETIN = 0xffe4;
const CLALL = 0xffe7;
const PLOT = 0xfff0;

const CODE = 0xc000;
const DONE = 0xc00d;
const BYTES = 0xc100;
const CR = 0x0d;

const codes = (text) => [...text].map((char) => char.charCodeAt(0));

// A machine after start-up with interrupts running.
function setup() {
  const m = kernalReady();
  m.c64.cpu.i = false;
  return m;
}

// Prints each byte with CHROUT.
function print(m, bytes) {
  for (const byte of typeof bytes === 'string' ? codes(bytes) : bytes) m.call(CHROUT, { a: byte });
}

function plot(m, row, column) {
  m.call(PLOT, { x: row, y: column, carry: false });
}

function cursor(m) {
  const { x, y } = m.call(PLOT, { carry: true });
  return [x, y];
}

function row(m, number) {
  return m.screenText().split('\n')[number];
}

// Calls CHRIN until it returns $0D, with a routine in RAM that stores each byte from $C100 on, while the text, which
// ends with RETURN, is typed past the keyboard buffer's ten characters.
function readLine(m, text) {
  const { c64 } = m;
  // ldy #0; jsr $FFCF; sta $C100,y; iny; cmp #$0D; bne -11; jmp *
  c64.ram.set([0xa0, 0x00, 0x20, 0xcf, 0xff, 0x99, 0x00, 0xc1, 0xc8, 0xc9, 0x0d, 0xd0, 0xf5, 0x4c, 0x0d, 0xc0], CODE);
  c64.cpu.pc = CODE;
  c64.cpu.i = false;
  m.type(text);
  m.runUntil((x) => x.c64.cpu.pc === DONE, 5000000);
  const bytes = [];
  for (let at = BYTES; ; at += 1) {
    bytes.push(c64.ram[at]);
    if (c64.ram[at] === CR) break;
  }
  return bytes;
}

function open(m, number, device, secondary = 0) {
  m.call(SETLFS, { a: number, x: device, y: secondary });
  m.call(SETNAM, { a: 0, x: 0, y: 0 });
  return m.call(OPEN);
}

test('CHROUT prints a character and keeps A, X and Y', () => {
  const m = setup();
  const result = m.call(CHROUT, { a: 0x41, x: 5, y: 7 });
  assert.deepEqual([result.a, result.x, result.y, result.carry], [0x41, 5, 7, false]);
  assert.equal(m.c64.ram[0x0400], 1);
  assert.deepEqual(cursor(m), [0, 1]);
});

test('six CHRIN calls return HELLO and $0D from the keyboard buffer, which leaves the screen with HELLO', () => {
  const m = setup();
  const { ram } = m.c64;
  ram.set([...codes('HELLO'), CR], 0x0277);
  ram[0xc6] = 6;
  const got = [];
  for (let n = 0; n < 6; n += 1) got.push(m.call(CHRIN).a);
  assert.deepEqual(got, [...codes('HELLO'), CR]);
  assert.equal(row(m, 0), 'HELLO');
  assert.deepEqual(cursor(m), [1, 0]);
});

test('with a prompt printed first only the typed text returns', () => {
  const m = setup();
  print(m, '? ');
  assert.deepEqual(readLine(m, 'HI\r'), [...codes('HI'), CR]);
  assert.equal(row(m, 0), '? HI');
});

test('with a prompt printed first and only RETURN typed the first CHRIN returns $0D', () => {
  const m = setup();
  print(m, '? ');
  assert.deepEqual(readLine(m, '\r'), [CR]);
  assert.deepEqual(cursor(m), [1, 0]);
});

test('a line of 45 characters typed over two rows returns whole', () => {
  const m = setup();
  const text = 'A'.repeat(45);
  assert.deepEqual(readLine(m, `${text}\r`), [...codes(text), CR]);
  assert.deepEqual(cursor(m), [2, 0]);
});

test('with the cursor on row 24 and a prompt, 45 typed characters scroll the screen and only they return', () => {
  const m = setup();
  plot(m, 24, 0);
  print(m, '? ');
  const text = 'B'.repeat(45);
  assert.deepEqual(readLine(m, `${text}\r`), [...codes(text), CR]);
  assert.equal(cursor(m)[0], 24);
  assert.equal(row(m, 22), `? ${text}`.slice(0, 40));
});

test('a prompt that ends on its line second row returns whole with the input after it', () => {
  const m = setup();
  const before = 'X'.repeat(39);
  print(m, before);
  print(m, '? ');
  assert.deepEqual(readLine(m, 'AB\r'), [...codes(`${before}? AB`), CR]);
});

test('a typed quote and then $13 return $22 and $13', () => {
  const m = setup();
  assert.deepEqual(readLine(m, '"\x13\r'), [0x22, 0x13, CR]);
});

test('CHRIN with the cursor moved up onto an old line returns that line', () => {
  const m = setup();
  print(m, 'HELLO');
  plot(m, 5, 0);
  assert.deepEqual(readLine(m, '\x91\x91\x91\x91\x91\r'), [...codes('HELLO'), CR]);
});

test('CHRIN from a file on device 3 returns the line from the cursor on and moves to the next row', () => {
  const m = setup();
  plot(m, 4, 0);
  print(m, 'HELLO');
  assert.equal(open(m, 1, 3).carry, false);
  assert.equal(m.call(CHKIN, { x: 1 }).carry, false);
  assert.equal(m.c64.ram[0x99], 3);
  plot(m, 4, 2);
  const got = [];
  for (let n = 0; n < 4; n += 1) got.push(m.call(CHRIN).a);
  assert.deepEqual(got, [...codes('LLO'), CR]);
  assert.deepEqual(cursor(m), [5, 0]);
});

test('GETIN returns 0 on an empty buffer and the key otherwise', () => {
  const m = setup();
  const { ram } = m.c64;
  assert.equal(m.call(GETIN, { x: 3, y: 4 }).a, 0);
  ram.set([0x41, 0x42], 0x0277);
  ram[0xc6] = 2;
  const first = m.call(GETIN, { x: 3, y: 4 });
  assert.deepEqual([first.a, first.x, first.y], [0x41, 3, 4]);
  assert.equal(ram[0xc6], 1);
  assert.equal(ram[0x0277], 0x42);
  assert.equal(m.call(GETIN).a, 0x42);
  assert.equal(m.call(GETIN).a, 0);
  assert.deepEqual(cursor(m), [0, 0]);
});

test('OPEN gives error 6 for number 0, 2 for an open number, 1 for an eleventh file, 5 for devices 1 and 2', () => {
  const m = setup();
  const { ram } = m.c64;
  const zero = open(m, 0, 3);
  assert.deepEqual([zero.carry, zero.a, ram[0x98]], [true, 6, 0]);
  assert.equal(open(m, 2, 3).carry, false);
  const again = open(m, 2, 3);
  assert.deepEqual([again.carry, again.a, ram[0x98]], [true, 2, 1]);
  for (let number = 3; number <= 11; number += 1) assert.equal(open(m, number, 3).carry, false);
  assert.equal(ram[0x98], 10);
  const many = open(m, 12, 3);
  assert.deepEqual([many.carry, many.a, ram[0x98]], [true, 1, 10]);
  m.call(CLALL);
  for (const device of [1, 2]) {
    const tape = open(m, 5, device);
    assert.deepEqual([tape.carry, tape.a, ram[0x98]], [true, 5, 0]);
  }
});

test('CHKIN and CHKOUT of a number that is not open give 3, and CHKOUT to the keyboard gives 7', () => {
  const m = setup();
  for (const call of [CHKIN, CHKOUT]) {
    const result = m.call(call, { x: 9 });
    assert.deepEqual([result.carry, result.a], [true, 3]);
  }
  assert.equal(open(m, 4, 0).carry, false);
  const keyboard = m.call(CHKOUT, { x: 4 });
  assert.deepEqual([keyboard.carry, keyboard.a], [true, 7]);
});

test('after OPEN 1 to device 3, CHKOUT 1, CHROUT and CLRCHN the character is on the screen and $9A is 3', () => {
  const m = setup();
  const { ram } = m.c64;
  open(m, 1, 3);
  assert.equal(m.call(CHKOUT, { x: 1 }).carry, false);
  assert.equal(ram[0x9a], 3);
  m.call(CHROUT, { a: 0x5a });
  m.call(CLRCHN);
  assert.equal(ram[0x0400], 26);
  assert.equal(ram[0x9a], 3);
  assert.equal(ram[0x99], 0);
});

test('CLOSE moves the last file into the gap and CLALL leaves $98 at 0', () => {
  const m = setup();
  const { ram } = m.c64;
  open(m, 1, 3, 1);
  open(m, 2, 3, 2);
  open(m, 3, 3, 3);
  assert.equal(m.call(CLOSE, { a: 1 }).carry, false);
  assert.equal(ram[0x98], 2);
  assert.deepEqual([ram[0x0259], ram[0x025a]], [3, 2]);
  assert.deepEqual([ram[0x0263], ram[0x0264]], [3, 3]);
  assert.deepEqual([ram[0x026d], ram[0x026e]], [0x63, 0x62]);
  assert.equal(m.call(CLOSE, { a: 9 }).carry, false);
  assert.equal(ram[0x98], 2);
  m.call(CLALL);
  assert.equal(ram[0x98], 0);
});

test('with $9D at $40 an error prints I/O ERROR #3 on the next row, and with $9D at 0 it prints nothing', () => {
  const m = setup();
  const { ram } = m.c64;
  print(m, 'AB');
  ram[0x9d] = 0x40;
  const failed = m.call(CHKIN, { x: 5 });
  assert.deepEqual([failed.carry, failed.a], [true, 3]);
  assert.equal(row(m, 0), 'AB');
  assert.equal(row(m, 1), 'I/O ERROR #3');
  ram[0x9d] = 0;
  m.call(CHKIN, { x: 5 });
  assert.equal(row(m, 2), '');
  assert.equal(row(m, 1), 'I/O ERROR #3');
});

test('an error after CHKIN of a file on device 3 leaves $99 at 0', () => {
  const m = setup();
  const { ram } = m.c64;
  open(m, 1, 3);
  m.call(CHKIN, { x: 1 });
  assert.equal(ram[0x99], 3);
  assert.equal(m.call(CHKIN, { x: 8 }).carry, true);
  assert.equal(ram[0x99], 0);
});
