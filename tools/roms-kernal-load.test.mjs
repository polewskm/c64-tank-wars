// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's LOAD and SAVE with no drive (docs/designs/own-roms/kernal.md, section "LOAD and SAVE") on the
// test machine: the device and name errors, the messages, and the vectors.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady } from './c64sim/rig.mjs';

const SETLFS = 0xffba;
const SETNAM = 0xffbd;
const LOAD = 0xffd5;
const SAVE = 0xffd8;

const NAME = 0xc100;
const HOOK = 0xc000;
const SEEN = 0xc200;

// A machine after start-up with interrupts running, the name `X` set and the device and its secondary address set.
function setup({ device, name = 'X', messages = 0x80 }) {
  const m = kernalReady();
  const { c64 } = m;
  c64.cpu.i = false;
  c64.ram[0x9d] = messages;
  [...name].forEach((char, at) => {
    c64.ram[NAME + at] = char.charCodeAt(0);
  });
  m.call(SETNAM, { a: name.length, x: NAME & 0xff, y: NAME >> 8 });
  m.call(SETLFS, { a: 1, x: device, y: 0 });
  return m;
}

const rows = (m) => m.screenText().split('\n');

for (const [what, call] of [
  ['LOAD', (m) => m.call(LOAD, { a: 0, x: 0, y: 0x08 })],
  ['SAVE', (m) => m.call(SAVE, { a: 0xfb, x: 0, y: 0x10 })],
]) {
  for (const [device, error] of [[0, 9], [3, 9], [1, 5], [2, 5]]) {
    test(`${what} from device ${device} returns carry and error ${error}`, () => {
      const m = setup({ device });
      const result = call(m);
      assert.equal(result.carry, true);
      assert.equal(result.a, error);
    });
  }

  test(`${what} with device 8 and an empty name returns carry and error 8`, () => {
    const m = setup({ device: 8, name: '' });
    const result = call(m);
    assert.equal(result.carry, true);
    assert.equal(result.a, 8);
  });
}

test('LOAD from device 8 with no device on the bus prints SEARCHING FOR X on a new line and returns error 5', () => {
  const m = setup({ device: 8 });
  const result = m.call(LOAD, { a: 0, x: 0, y: 0x08 });
  assert.equal(result.carry, true);
  assert.equal(result.a, 5);
  assert.equal(rows(m)[1], 'SEARCHING FOR X');
});

test('SAVE to device 8 with no device on the bus prints SAVING X on a new line and returns error 5', () => {
  const m = setup({ device: 8 });
  const result = m.call(SAVE, { a: 0xfb, x: 0, y: 0x10 });
  assert.equal(result.carry, true);
  assert.equal(result.a, 5);
  assert.equal(rows(m)[1], 'SAVING X');
});

test('LOAD with $9D at 0 prints nothing', () => {
  const m = setup({ device: 8, messages: 0 });
  const result = m.call(LOAD, { a: 0, x: 0, y: 0x08 });
  assert.equal(result.a, 5);
  assert.equal(m.screenText().replaceAll('\n', ''), '');
});

test('LOAD is reached through the vector at $0330, with $93 holding A and $C3/$C4 holding X and Y', () => {
  const m = setup({ device: 8 });
  const { ram } = m.c64;
  // lda $93; sta $C200; rts
  ram.set([0xa5, 0x93, 0x8d, 0x00, 0xc2, 0x60], HOOK);
  ram[0x0330] = HOOK & 0xff;
  ram[0x0331] = HOOK >> 8;
  m.call(LOAD, { a: 1, x: 0x34, y: 0x12 });
  assert.equal(ram[SEEN], 1);
  assert.deepEqual([ram[0xc3], ram[0xc4]], [0x34, 0x12]);
});

test('SAVE is reached through the vector at $0332, with the start address in $C1/$C2 and the end in $AE/$AF', () => {
  const m = setup({ device: 8 });
  const { ram } = m.c64;
  ram.set([0x78, 0x56], 0xfb);
  ram.set([0xa9, 0x07, 0x8d, 0x00, 0xc2, 0x60], HOOK);
  ram[0x0332] = HOOK & 0xff;
  ram[0x0333] = HOOK >> 8;
  m.call(SAVE, { a: 0xfb, x: 0x34, y: 0x12 });
  assert.equal(ram[SEEN], 7);
  assert.deepEqual([ram[0xc1], ram[0xc2], ram[0xae], ram[0xaf]], [0x78, 0x56, 0x34, 0x12]);
});
