// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's keyboard scan (docs/designs/own-roms/kernal.md, sections "The Keyboard" and "Key tables") on
// the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady, label } from './c64sim/rig.mjs';

const DEL = 0;
const RETURN = 1;
const CRSR_RIGHT = 2;
const F7 = 3;
const F1 = 4;
const F3 = 5;
const F5 = 6;
const CRSR_DOWN = 7;
const A = 10;
const LEFT_SHIFT = 15;
const HOME = 51;
const RIGHT_SHIFT = 52;
const ONE = 56;
const CTRL = 58;
const SPACE = 60;
const CBM = 61;
const STOP = 63;

// The matrix as the annex lists it, one string of eight keys per column, "~" for the keys that are no character.
const COLUMNS = ['~~~~~~~~', '3WA4ZSE~', '5RD6CFTX', '7YG8BHUV', '9IJ0MKON', '+PL-.:@,', '£*;~~=^/', '1<~2~~Q~'];

// A ready machine with interrupts held off, so only the test's own scans run, and helpers.
function setup() {
  const m = kernalReady();
  const { c64 } = m;
  const { ram } = c64;
  c64.cpu.i = true;
  const reset = () => {
    c64.keys.clear();
    ram[0xc6] = 0;
    ram[0xc5] = 64;
    ram[0x028a] = 0;
    ram[0x028b] = 4;
    ram[0x028c] = 16;
    ram[0x028d] = 0;
    ram[0x028e] = 0;
    ram[0x0291] = 0;
  };
  const scan = () => m.call(label('scan_keyboard'));
  const buffer = () => [...ram.subarray(0x0277, 0x0277 + ram[0xc6])];
  // Holds the keys, scans once from a clean state and returns what the buffer holds.
  const press = (...keys) => {
    reset();
    for (const key of keys) c64.keys.add(key);
    scan();
    return buffer();
  };
  reset();
  return { m, c64, ram, reset, scan, buffer, press };
}

test('with no key down $CB is 64 and the buffer stays empty', () => {
  const { ram, press, c64 } = setup();
  assert.deepEqual(press(), []);
  assert.equal(ram[0xcb], 64);
  assert.equal(ram[0xc5], 64);
  assert.equal(ram[0x028d], 0);
  assert.equal(c64.read(0xdc00), 0x7f);
});

test('A gives $41, with SHIFT $C1, with C= $B0, with CTRL $01', () => {
  const { ram, press } = setup();
  assert.deepEqual(press(A), [0x41]);
  assert.equal(ram[0xcb], A);
  assert.deepEqual(press(A, LEFT_SHIFT), [0xc1]);
  assert.deepEqual(press(A, RIGHT_SHIFT), [0xc1]);
  assert.deepEqual(press(A, CBM), [0xb0]);
  assert.deepEqual(press(A, CTRL), [0x01]);
});

test('1 with CTRL gives $90, with C= $81, with SHIFT $21', () => {
  const { press } = setup();
  assert.deepEqual(press(ONE, CTRL), [0x90]);
  assert.deepEqual(press(ONE, CBM), [0x81]);
  assert.deepEqual(press(ONE, LEFT_SHIFT), [0x21]);
});

test('RETURN, DEL, the cursor keys, the function keys, HOME, CLR, SPACE and STOP', () => {
  const { press } = setup();
  assert.deepEqual(press(RETURN), [0x0d]);
  assert.deepEqual(press(RETURN, LEFT_SHIFT), [0x8d]);
  assert.deepEqual(press(DEL), [0x14]);
  assert.deepEqual(press(DEL, LEFT_SHIFT), [0x94]);
  assert.deepEqual(press(CRSR_RIGHT), [0x1d]);
  assert.deepEqual(press(CRSR_RIGHT, RIGHT_SHIFT), [0x9d]);
  assert.deepEqual(press(CRSR_DOWN), [0x11]);
  assert.deepEqual(press(CRSR_DOWN, RIGHT_SHIFT), [0x91]);
  const functions = [[F1, 0x85, 0x89], [F3, 0x86, 0x8a], [F5, 0x87, 0x8b], [F7, 0x88, 0x8c]];
  for (const [key, plain, shifted] of functions) {
    assert.deepEqual(press(key), [plain], `key ${key}`);
    assert.deepEqual(press(key, LEFT_SHIFT), [shifted], `key ${key} with SHIFT`);
  }
  assert.deepEqual(press(HOME), [0x13]);
  assert.deepEqual(press(HOME, LEFT_SHIFT), [0x93]);
  assert.deepEqual(press(SPACE), [0x20]);
  assert.deepEqual(press(SPACE, LEFT_SHIFT), [0xa0]);
  assert.deepEqual(press(STOP), [0x03]);
});

test('every letter and digit of the plain table, and the shifted and C= letters', () => {
  const { press } = setup();
  const letters = new Map();
  COLUMNS.forEach((column, c) => {
    [...column].forEach((char, row) => {
      if (/[A-Z0-9]/.test(char)) letters.set(char, c * 8 + row);
    });
  });
  assert.equal(letters.size, 36);
  const cbm = [0xb0, 0xbf, 0xbc, 0xac, 0xb1, 0xbb, 0xa5, 0xb4, 0xa2, 0xb5, 0xa1, 0xb6, 0xa7, 0xaa, 0xb9, 0xaf, 0xab,
    0xb2, 0xae, 0xa3, 0xb8, 0xbe, 0xb3, 0xbd, 0xb7, 0xad];
  for (const [char, key] of letters) {
    const code = char.charCodeAt(0);
    assert.deepEqual(press(key), [code], `${char}`);
    if (code >= 0x41) {
      assert.deepEqual(press(key, LEFT_SHIFT), [code + 0x80], `SHIFT ${char}`);
      assert.deepEqual(press(key, CBM), [cbm[code - 0x41]], `C= ${char}`);
      assert.deepEqual(press(key, CTRL), [code - 0x40], `CTRL ${char}`);
    }
  }
  // Digits with SHIFT: 1 to 9 are $21-$29 and 0 is $30.
  for (let digit = 1; digit <= 9; digit++) {
    assert.deepEqual(press(letters.get(String(digit)), LEFT_SHIFT), [0x20 + digit], `SHIFT ${digit}`);
  }
  assert.deepEqual(press(letters.get('0'), LEFT_SHIFT), [0x30]);
});

test('the other keys of the plain and shifted tables', () => {
  const { press } = setup();
  const key = (char) => {
    for (let c = 0; c < 8; c++) if (COLUMNS[c].includes(char)) return c * 8 + COLUMNS[c].indexOf(char);
    throw new Error(char);
  };
  const cases = [['+', 0x2b, 0xdb], ['-', 0x2d, 0xdd], ['.', 0x2e, 0x3e], [':', 0x3a, 0x5b], ['@', 0x40, 0xba],
    [',', 0x2c, 0x3c], ['£', 0x5c, 0xa9], ['*', 0x2a, 0xc0], [';', 0x3b, 0x5d], ['=', 0x3d, 0x3d], ['^', 0x5e, 0xde],
    ['/', 0x2f, 0x3f], ['<', 0x5f, 0x5f]];
  for (const [char, plain, shifted] of cases) {
    assert.deepEqual(press(key(char)), [plain], char);
    assert.deepEqual(press(key(char), LEFT_SHIFT), [shifted], `SHIFT ${char}`);
  }
});

test('the control table: digits, 9, 0, and the keys without a control character', () => {
  const { press } = setup();
  const digits = [0x90, 0x05, 0x1c, 0x9f, 0x9c, 0x1e, 0x1f, 0x9e];
  const keys = [56, 59, 8, 11, 16, 19, 24, 27];
  keys.forEach((key, i) => assert.deepEqual(press(key, CTRL), [digits[i]], `digit ${i + 1}`));
  assert.deepEqual(press(32, CTRL), [0x12]);
  assert.deepEqual(press(35, CTRL), [0x92]);
  assert.deepEqual(press(RETURN, CTRL), [0x0d]);
  assert.deepEqual(press(SPACE, CTRL), []);
  assert.deepEqual(press(DEL, CTRL), []);
  assert.deepEqual(press(HOME, CTRL), []);
  assert.deepEqual(press(STOP, CTRL), []);
  assert.deepEqual(press(40 + 6, CTRL), [0x00]);
  assert.deepEqual(press(48 + 6, CTRL), [0x1e]);
});

test('SHIFT, CTRL and C= alone enter nothing', () => {
  const { press, ram } = setup();
  assert.deepEqual(press(LEFT_SHIFT), []);
  assert.deepEqual(press(RIGHT_SHIFT), []);
  assert.deepEqual(press(CTRL), []);
  assert.deepEqual(press(CBM), []);
  assert.equal(ram[0xcb], 64);
});

test('a held A enters once in 40 scans', () => {
  const { c64, scan, buffer, reset } = setup();
  reset();
  c64.keys.add(A);
  for (let i = 0; i < 40; i++) scan();
  assert.deepEqual(buffer(), [0x41]);
});

test('a held SPACE enters at once, again after 16 scans and the rest of the countdown, then every 4', () => {
  const { c64, ram, scan, buffer, reset } = setup();
  reset();
  c64.keys.add(SPACE);
  const entered = [];
  for (let i = 0; i < 40; i++) {
    const before = ram[0xc6];
    scan();
    if (ram[0xc6] > before) entered.push(i);
  }
  // The scan that brings $028C to 0 goes on into $028B's countdown from 4, so the first repeat is the 19th scan
  // after the first, then each 4th.
  assert.deepEqual(entered, [0, 19, 23, 27, 31, 35, 39]);
  assert.deepEqual(buffer(), Array(7).fill(0x20));
});

test('$028A = $80 repeats a held A and $40 stops SPACE repeating', () => {
  const { c64, ram, scan, buffer, reset } = setup();
  reset();
  ram[0x028a] = 0x80;
  c64.keys.add(A);
  for (let i = 0; i < 40; i++) scan();
  assert.deepEqual(buffer(), Array(7).fill(0x41));
  reset();
  ram[0x028a] = 0x40;
  c64.keys.clear();
  c64.keys.add(SPACE);
  for (let i = 0; i < 40; i++) scan();
  assert.deepEqual(buffer(), [0x20]);
});

test('the cursor keys and DEL repeat with $028A = 0, a letter does not', () => {
  const { c64, scan, buffer, reset } = setup();
  for (const [key, code] of [[CRSR_DOWN, 0x11], [CRSR_RIGHT, 0x1d], [DEL, 0x14]]) {
    reset();
    c64.keys.add(key);
    for (let i = 0; i < 20; i++) scan();
    assert.deepEqual(buffer(), [code, code], `key ${key}`);
  }
});

test('a different key enters at once, releasing the key lets it enter again', () => {
  const { c64, scan, buffer, reset } = setup();
  reset();
  c64.keys.add(A);
  scan();
  c64.keys.clear();
  scan();
  c64.keys.add(A);
  scan();
  c64.keys.delete(A);
  c64.keys.add(RETURN);
  scan();
  assert.deepEqual(buffer(), [0x41, 0x41, 0x0d]);
});

test('the eleventh character is dropped', () => {
  const { c64, ram, scan, buffer, reset } = setup();
  reset();
  for (let i = 0; i < 12; i++) {
    c64.keys.clear();
    scan();
    c64.keys.add(i % 2 ? A : RETURN);
    scan();
  }
  assert.equal(ram[0xc6], 10);
  assert.deepEqual(buffer(), [0x0d, 0x41, 0x0d, 0x41, 0x0d, 0x41, 0x0d, 0x41, 0x0d, 0x41]);
});

test('SHIFT with C= flips bit 1 of $D018 once per press, and not when $0291 has bit 7 set', () => {
  const { c64, ram, scan, reset } = setup();
  reset();
  const before = c64.vic[0x18] & 2;
  c64.keys.add(LEFT_SHIFT);
  c64.keys.add(CBM);
  scan();
  assert.equal(c64.vic[0x18] & 2, before ^ 2);
  scan();
  scan();
  assert.equal(c64.vic[0x18] & 2, before ^ 2);
  c64.keys.clear();
  scan();
  c64.keys.add(RIGHT_SHIFT);
  c64.keys.add(CBM);
  scan();
  assert.equal(c64.vic[0x18] & 2, before);
  c64.keys.clear();
  scan();
  ram[0x0291] = 0x80;
  c64.keys.add(LEFT_SHIFT);
  c64.keys.add(CBM);
  scan();
  assert.equal(c64.vic[0x18] & 2, before);
  assert.equal(ram[0xc6], 0);
});

test('after a scan $DC00 reads $7F, and $C5 holds the key', () => {
  const { c64, ram, press } = setup();
  press(A);
  assert.equal(c64.read(0xdc00), 0x7f);
  assert.equal(ram[0xc5], A);
});
