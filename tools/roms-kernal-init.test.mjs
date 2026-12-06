// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the KERNAL's reset, memory, vector and small routines (docs/designs/own-roms/kernal.md, sections "Reset",
// "Vectors" and "Channels") on the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kernalReady, label, machine } from './c64sim/rig.mjs';

for (const ntsc of [false, true]) {
  const name = ntsc ? 'an NTSC' : 'a PAL';

  test(`reset starts BASIC within 2,000,000 cycles on ${name} machine`, () => {
    const m = kernalReady({ ntsc });
    assert.ok(m.c64.cycles <= 2000000, `${m.c64.cycles} cycles`);
  });

  test(`reset finds ${name} machine and sets its timer`, () => {
    const { c64 } = kernalReady({ ntsc });
    assert.equal(c64.ram[0x02a6], ntsc ? 0 : 1);
    assert.equal(c64.cia1.latchA, ntsc ? 0x4295 : 0x4025);
  });

  test(`reset sets the memory and the vectors on ${name} machine`, () => {
    const { c64 } = kernalReady({ ntsc });
    const word = (address) => c64.ram[address] | (c64.ram[address + 1] << 8);
    assert.equal(word(0x0281), 0x0800);
    assert.equal(word(0x0283), 0xa000);
    assert.equal(c64.ram[0x0288], 0x04);
    assert.equal(word(0x0314), 0xea31);
    assert.equal(word(0x0316), 0xfe66);
    assert.equal(word(0x0318), 0xfe47);
    assert.equal(word(0x0328), 0xf6ed);
    assert.equal(word(0x031a), label('open'));
  });
}

test('VECTOR copies the vectors out with carry set and back with carry clear', () => {
  const m = kernalReady();
  const { ram } = m.c64;
  m.call(label('vector'), { x: 0x00, y: 0xc0, carry: true });
  for (let i = 0; i < 32; i += 1) assert.equal(ram[0xc000 + i], ram[0x0314 + i]);
  const copy = [...ram.subarray(0xc000, 0xc020)];
  ram.fill(0, 0x0314, 0x0334);
  m.call(label('vector'), { x: 0x00, y: 0xc0, carry: false });
  assert.deepEqual([...ram.subarray(0x0314, 0x0334)], copy);
});

test('RESTOR writes the default vectors again', () => {
  const m = kernalReady();
  const { ram } = m.c64;
  const copy = [...ram.subarray(0x0314, 0x0334)];
  ram.fill(0, 0x0314, 0x0334);
  m.call(label('restor'));
  assert.deepEqual([...ram.subarray(0x0314, 0x0334)], copy);
});

test('MEMTOP and MEMBOT read and set', () => {
  const m = kernalReady();
  const { ram } = m.c64;
  for (const [name, at] of [['memtop', 0x0283], ['membot', 0x0281]]) {
    const read = m.call(label(name), { carry: true });
    assert.equal(read.x | (read.y << 8), ram[at] | (ram[at + 1] << 8));
    m.call(label(name), { x: 0x34, y: 0x12, carry: false });
    assert.equal(ram[at], 0x34);
    assert.equal(ram[at + 1], 0x12);
  }
});

test('SETLFS, SETNAM, SETMSG and SETTMO store, and READST returns the status', () => {
  const m = kernalReady();
  const { ram } = m.c64;
  m.call(label('setlfs'), { a: 1, x: 8, y: 2 });
  assert.deepEqual([ram[0xb8], ram[0xba], ram[0xb9]], [1, 8, 2]);
  m.call(label('setnam'), { a: 3, x: 0x34, y: 0x12 });
  assert.deepEqual([ram[0xb7], ram[0xbb], ram[0xbc]], [3, 0x34, 0x12]);
  m.call(label('setmsg'), { a: 0xc0 });
  assert.equal(ram[0x9d], 0xc0);
  m.call(label('settmo'), { a: 0x80 });
  assert.equal(ram[0x0285], 0x80);
  ram[0x90] = 0x42;
  assert.equal(m.call(label('readst')).a, 0x42);
});

test('IOBASE returns the first CIA', () => {
  const result = kernalReady().call(label('iobase'));
  assert.equal(result.x, 0x00);
  assert.equal(result.y, 0xdc);
});

test('RAMTAS clears $0300 and keeps $02A6', () => {
  const m = kernalReady();
  const { ram } = m.c64;
  ram[0x0300] = 0x55;
  ram[0x0200] = 0x77;
  ram[0x02a6] = 1;
  m.call(label('ramtas'));
  assert.equal(ram[0x0300], 0);
  assert.equal(ram[0x0200], 0);
  assert.equal(ram[0x02a6], 1);
});

test('reset jumps through $8000 when a cartridge signature is at $8004', () => {
  const m = machine();
  m.c64.ram.set([0xc3, 0xc2, 0xcd, 0x38, 0x30], 0x8004);
  m.c64.ram.set([0x00, 0xc0], 0x8000);
  m.reset();
  m.runUntil((x) => x.c64.cpu.pc === 0xc000, 1000);
});
