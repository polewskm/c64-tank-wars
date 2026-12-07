// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's serial bus (docs/designs/own-roms/iec.md and kernal.md, section "Channels") on the test machine,
// against a listener written here that follows iec.md.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady } from './c64sim/rig.mjs';

const SECOND = 0xff93;
const TKSA = 0xff96;
const ACPTR = 0xffa5;
const CIOUT = 0xffa8;
const UNTLK = 0xffab;
const UNLSN = 0xffae;
const LISTEN = 0xffb1;
const TALK = 0xffb4;

const STATUS = 0x90;

// A machine after start-up with interrupts running and, when `present`, a device 8 on its bus: after every C64
// instruction it reads the bus's lines and sets the drive's. It pulls DATA while ATN is low; for each byte it
// releases DATA when CLK goes high, takes EOI when CLK stays high for 200 cycles, reads DATA on each of eight
// rising CLK edges, lowest bit first, and pulls DATA again. After TALK and a secondary address it does the
// turnaround, holds CLK for 100 cycles and lets go: it has nothing to send.
// With readyAfter it lets that many cycles pass, outside ATN, before it releases DATA for a byte.
function setup({ present = true, readyAfter = 0 } = {}) {
  const m = kernalReady();
  const { c64 } = m;
  c64.cpu.i = false;
  const { bus } = c64;
  const received = [];
  if (present) {
    let state = 'idle';
    let atn = false;
    let mark = 0;
    let byte = 0;
    let bit = 0;
    let last = false;
    let clk = false;
    let talking = false;
    let command = 0;
    let since = null;
    const finish = () => {
      bus.driveData = true;
      received.push({ byte, atn: bus.atnLow, last });
      if (bus.atnLow) {
        command = byte;
        if (byte === 0x48) talking = true;
        if (byte === 0x28) talking = false;
      }
      state = 'ready';
    };
    const step = c64.step.bind(c64);
    c64.step = () => {
      const added = step();
      const now = c64.cycles;
      const atnLow = bus.atnLow;
      if (atnLow && !atn) {
        bus.driveClk = false;
        bus.driveData = true;
        state = 'start';
      } else if (!atnLow && atn) {
        if (command === 0x3f || command === 0x5f) {
          bus.driveData = false;
          bus.driveClk = false;
          state = 'idle';
        } else if (talking && command >= 0x60) {
          bus.driveClk = true;
          bus.driveData = false;
          mark = now;
          state = 'talk';
        }
      }
      atn = atnLow;
      if (state === 'start' && bus.c64Clk) state = 'ready';
      if (state === 'ready' && !bus.c64Clk && since === null) since = now;
      if (state === 'ready' && !bus.c64Clk && now - since >= (atnLow ? 0 : readyAfter)) {
        since = null;
        bus.driveData = false;
        mark = now;
        last = false;
        byte = 0;
        bit = 0;
        state = 'first';
      } else if (state === 'first') {
        if (bus.c64Clk) {
          clk = true;
          state = 'bits';
        } else if (now - mark >= 200) {
          last = true;
          bus.driveData = true;
          mark = now;
          state = 'eoi';
        }
      } else if (state === 'eoi' && now - mark >= 60) {
        bus.driveData = false;
        state = 'eoi-wait';
      } else if (state === 'eoi-wait' && bus.c64Clk) {
        clk = true;
        state = 'bits';
      } else if (state === 'bits') {
        if (clk && !bus.c64Clk) {
          if (!bus.c64Data) byte |= 1 << bit;
          bit += 1;
          state = bit === 8 ? 'low' : 'bits';
        }
        clk = bus.c64Clk;
      } else if (state === 'low' && bus.c64Clk) {
        finish();
      } else if (state === 'talk' && now - mark >= 100) {
        bus.driveClk = false;
        bus.driveData = false;
        state = 'idle';
      }
      return added;
    };
  }
  return { m, bus, received };
}

test('with no device LISTEN 8 sets status bit 7 within 5000 cycles and leaves ATN and CLK released', () => {
  const { m, bus } = setup({ present: false });
  const result = m.call(LISTEN, { a: 8 });
  assert.equal(m.c64.ram[STATUS] & 0x80, 0x80);
  assert.ok(result.cycles < 5000, `${result.cycles} cycles`);
  assert.deepEqual([bus.c64Atn, bus.c64Clk, bus.c64Data], [false, false, false]);
});

test('LISTEN, SECOND, three CIOUTs and UNLSN send the commands under ATN and the bytes, the last with EOI', () => {
  const { m, bus, received } = setup();
  m.call(LISTEN, { a: 8 });
  assert.equal(m.c64.ram[STATUS], 0);
  assert.equal(bus.c64Atn, true);
  m.call(SECOND, { a: 0xf0 });
  assert.equal(bus.c64Atn, false);
  for (const letter of [0x41, 0x42, 0x43]) m.call(CIOUT, { a: letter });
  m.call(UNLSN);
  assert.deepEqual(received, [
    { byte: 0x28, atn: true, last: false },
    { byte: 0xf0, atn: true, last: false },
    { byte: 0x41, atn: false, last: false },
    { byte: 0x42, atn: false, last: false },
    { byte: 0x43, atn: false, last: true },
    { byte: 0x3f, atn: true, last: false },
  ]);
  assert.equal(m.c64.ram[STATUS], 0);
  assert.deepEqual([bus.c64Atn, bus.c64Clk, bus.c64Data], [false, false, false]);
});

test('the last byte goes out with EOI however long the listener takes to get ready', () => {
  for (let readyAfter = 20000; readyAfter < 37000; readyAfter += 50) {
    const { m, received } = setup({ readyAfter });
    m.call(LISTEN, { a: 8 });
    m.call(SECOND, { a: 0xf0 });
    m.call(CIOUT, { a: 0x2a });
    m.call(UNLSN);
    assert.deepEqual(received.slice(2), [
      { byte: 0x2a, atn: false, last: true },
      { byte: 0x3f, atn: true, last: false },
    ], `ready after ${readyAfter} cycles`);
    assert.equal(m.c64.ram[STATUS], 0, `ready after ${readyAfter} cycles`);
  }
});

test('CIOUT keeps A, X and Y', () => {
  const { m } = setup();
  m.call(LISTEN, { a: 8 });
  m.call(SECOND, { a: 0xf0 });
  const result = m.call(CIOUT, { a: 0x41, x: 5, y: 7 });
  assert.deepEqual([result.a, result.x, result.y], [0x41, 5, 7]);
  m.call(UNLSN);
});

test('TALK 8 and TKSA $60 leave the C64 holding DATA with ATN and CLK released, and UNTLK sends $5F', () => {
  const { m, bus, received } = setup();
  m.call(TALK, { a: 8 });
  m.call(TKSA, { a: 0x60 });
  assert.deepEqual(received, [
    { byte: 0x48, atn: true, last: false },
    { byte: 0x60, atn: true, last: false },
  ]);
  assert.deepEqual([bus.c64Atn, bus.c64Clk, bus.c64Data], [false, false, true]);
  m.call(UNTLK);
  assert.equal(received.length, 3);
  assert.deepEqual(received[2], { byte: 0x5f, atn: true, last: false });
  assert.deepEqual([bus.c64Atn, bus.c64Clk, bus.c64Data], [false, false, false]);
});

test('ACPTR from a device that never pulls CLK returns 13 with status bits 1 and 6', () => {
  const { m, bus } = setup();
  m.call(TALK, { a: 8 });
  m.call(TKSA, { a: 0x60 });
  const result = m.call(ACPTR, { x: 3, y: 4 });
  assert.deepEqual([result.a, result.x, result.y], [13, 3, 4]);
  assert.equal(m.c64.ram[STATUS], 0x42);
  assert.equal(bus.c64Data, true);
});

test('TALK 9 and TKSA $6F beside a device 8 set status bit 7 and leave the bus released', () => {
  const { m, bus, received } = setup();
  m.call(TALK, { a: 9 });
  assert.equal(m.c64.ram[STATUS], 0);
  const result = m.call(TKSA, { a: 0x6f, x: 3, y: 4 });
  assert.deepEqual(received, [
    { byte: 0x49, atn: true, last: false },
    { byte: 0x6f, atn: true, last: false },
  ]);
  assert.equal(m.c64.ram[STATUS], 0x80);
  assert.ok(result.cycles > 3000 && result.cycles < 20000, `${result.cycles} cycles`);
  assert.deepEqual([result.x, result.y], [3, 4]);
  assert.equal(m.c64.cpu.i, false);
  assert.deepEqual([bus.c64Atn, bus.c64Clk, bus.c64Data], [false, false, false]);
});

test('UNTLK and UNLSN pull CLK before ATN', () => {
  for (const [first, second, third, secondary] of [[TALK, TKSA, UNTLK, 0x6f], [LISTEN, SECOND, UNLSN, 0x6f]]) {
    const { m, bus } = setup();
    m.call(first, { a: 8 });
    m.call(second, { a: secondary });
    assert.equal(bus.c64Atn, false);
    const pulled = [];
    const step = m.c64.step.bind(m.c64);
    let atn = false;
    m.c64.step = () => {
      const added = step();
      if (bus.c64Atn && !atn) pulled.push(bus.c64Clk);
      atn = bus.c64Atn;
      return added;
    };
    m.call(third);
    assert.deepEqual(pulled, [true]);
  }
});
