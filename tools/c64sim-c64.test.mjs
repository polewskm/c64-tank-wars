// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the test machine's C64 and CIAs (tools/c64sim/c64.mjs, tools/c64sim/cia6526.mjs) on ROM images the test fills.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C64, SerialBus } from './c64sim/c64.mjs';

const PROGRAM = 0x0200;

// A C64 whose ROMs are filled with one byte each, whose reset vector points at a `jmp` to itself at $0200, and
// which is reset with the CPU port at its power-on value. The CPU never takes an interrupt: `i` stays set.
function machine(options = {}) {
  const kernal = new Uint8Array(0x2000).fill(0xe0);
  const basic = new Uint8Array(0x2000).fill(0xb0);
  const chargen = new Uint8Array(0x1000).fill(0xc0);
  kernal[0x1ffc] = PROGRAM & 0xff;
  kernal[0x1ffd] = PROGRAM >> 8;
  const c64 = new C64({ kernal, basic, chargen, ...options });
  c64.ram.set([0x4c, 0x00, 0x02], PROGRAM);
  c64.reset();
  return c64;
}

function stepUntil(c64, done, limit = 100000) {
  for (let count = 0; count < limit; count += 1) {
    if (done()) return;
    c64.step();
  }
  throw new Error('condition not reached');
}

test('the CPU port picks what the CPU sees', () => {
  const c64 = machine();
  c64.ram[0xa000] = 0x11;
  c64.ram[0xd000] = 0x22;
  c64.ram[0xe000] = 0x33;
  c64.write(0, 0x2f);
  // [port value, $A000, $D000 (a VIC-II register when I/O), $E000]
  const rows = [
    [0x37, 0xb0, 'io', 0xe0],
    [0x36, 0x11, 'io', 0xe0],
    [0x35, 0x11, 'io', 0x33],
    [0x34, 0x11, 0x22, 0x33],
    [0x33, 0xb0, 0xc0, 0xe0],
  ];
  for (const [port, a000, d000, e000] of rows) {
    c64.write(1, 0x37);
    c64.write(0xd000, 0x5a);
    c64.write(1, port);
    assert.equal(c64.read(0xa000), a000, `$A000 at port $${port.toString(16)}`);
    assert.equal(c64.read(0xd000), d000 === 'io' ? 0x5a : d000, `$D000 at port $${port.toString(16)}`);
    assert.equal(c64.read(0xe000), e000, `$E000 at port $${port.toString(16)}`);
  }
});

test('a write under a ROM lands in RAM', () => {
  const c64 = machine();
  c64.write(0xa000, 0x44);
  c64.write(0xe000, 0x55);
  assert.equal(c64.ram[0xa000], 0x44);
  assert.equal(c64.ram[0xe000], 0x55);
  assert.equal(c64.read(0xa000), 0xb0);
  c64.write(1, 0x34);
  c64.write(0xd000, 0x66);
  assert.equal(c64.ram[0xd000], 0x66);
  assert.equal(c64.read(0xe000), 0x55);
});

test('an input bit of the CPU port reads 1', () => {
  const c64 = machine();
  c64.write(0, 0x2f);
  c64.write(1, 0x07);
  assert.equal(c64.read(1) & 0x10, 0x10);
  assert.equal(c64.read(1) & 0x07, 0x07);
  c64.write(1, 0x00);
  assert.equal(c64.read(1) & 0x07, 0x00);
});

test('the VIC-II registers read back, with the exceptions', () => {
  const c64 = machine();
  c64.write(0xd020, 0x0e);
  assert.equal(c64.read(0xd020), 0x0e);
  assert.equal(c64.vic[0x20], 0x0e);
  for (let register = 47; register < 64; register += 1) assert.equal(c64.read(0xd000 + register), 0xff);
  assert.equal(c64.read(0xd01e), 0);
  assert.equal(c64.read(0xd01f), 0);
  assert.equal(c64.read(0xd400), 0);
  c64.write(0xd404, 0x21);
  assert.equal(c64.sid[4], 0x21);
  assert.equal(c64.read(0xd404), 0);
  assert.equal(c64.read(0xde00), 0xff);
});

test('colour RAM keeps four bits', () => {
  const c64 = machine();
  c64.write(0xd800, 0x5a);
  assert.equal(c64.read(0xd800), 0xfa);
});

test('the raster follows 312 lines of 63 cycles on PAL and 263 of 65 on NTSC', () => {
  for (const [ntsc, lines, length] of [[false, 312, 63], [true, 263, 65]]) {
    const c64 = machine({ ntsc });
    assert.equal(c64.rasterLine, 0);
    stepUntil(c64, () => c64.rasterLine === 1);
    assert.ok(c64.cycles >= length && c64.cycles < length + 3);
    stepUntil(c64, () => c64.rasterLine === lines - 1);
    assert.equal(c64.read(0xd012), (lines - 1) & 0xff);
    assert.equal(c64.read(0xd011) & 0x80, 0x80);
    const before = c64.cycles;
    stepUntil(c64, () => c64.rasterLine === 0);
    assert.ok(c64.cycles - before >= length && c64.cycles - before < length + 3);
    assert.equal(c64.read(0xd011) & 0x80, 0);
    assert.ok(c64.cycles >= lines * length && c64.cycles < lines * length + 3);
  }
});

test('the raster interrupt latches, holds the IRQ and clears on a write to $D019', () => {
  const c64 = machine();
  c64.write(0xd012, 100);
  c64.write(0xd01a, 0x01);
  assert.equal(c64.cpu.irq, false);
  stepUntil(c64, () => c64.rasterLine === 100);
  assert.equal(c64.cpu.irq, true);
  assert.equal(c64.read(0xd019) & 1, 1);
  c64.step();
  assert.equal(c64.cpu.irq, true);
  c64.write(0xd019, 0x01);
  assert.equal(c64.cpu.irq, false);
  assert.equal(c64.read(0xd019) & 1, 0);
});

test('the raster flag latches with $D01A clear and holds the IRQ only once it is set', () => {
  const c64 = machine();
  c64.write(0xd012, 100);
  assert.equal(c64.read(0xd019), 0x70);
  stepUntil(c64, () => c64.rasterLine === 100);
  assert.equal(c64.read(0xd019), 0x71);
  assert.equal(c64.cpu.irq, false);
  c64.write(0xd01a, 0x01);
  assert.equal(c64.cpu.irq, true);
  c64.write(0xd019, 0x01);
  assert.equal(c64.read(0xd019), 0x70);
  assert.equal(c64.cpu.irq, false);
  stepUntil(c64, () => c64.rasterLine === 101);
  assert.equal(c64.read(0xd019), 0x70);
});

test('a bad line adds 40 cycles', () => {
  const c64 = machine();
  c64.write(0xd011, 0x13);
  stepUntil(c64, () => c64.rasterLine === 50);
  let extra = 0;
  stepUntil(c64, () => {
    const cycles = c64.cycles;
    const cpuCycles = c64.cpu.cycles;
    c64.step();
    extra = c64.cycles - cycles - (c64.cpu.cycles - cpuCycles);
    return c64.rasterLine === 51;
  });
  assert.equal(extra, 40);
});

test('timer A in continuous mode flags, raises the IRQ and is cleared by a read of $DC0D', () => {
  const c64 = machine();
  c64.write(0xdc04, 10);
  c64.write(0xdc05, 0);
  assert.equal(c64.cia1.latchA, 10);
  c64.write(0xdc0d, 0x81);
  c64.write(0xdc0e, 0x01);
  stepUntil(c64, () => c64.cpu.irq, 100);
  assert.equal(c64.cia1.flags & 1, 1);
  assert.equal(c64.read(0xdc0d), 0x81);
  assert.equal(c64.cpu.irq, false);
  assert.equal(c64.read(0xdc0d), 0);
  stepUntil(c64, () => c64.cpu.irq, 100);
});

test('timer A with the mask clear flags without an IRQ', () => {
  const c64 = machine();
  c64.write(0xdc04, 5);
  c64.write(0xdc05, 0);
  c64.write(0xdc0e, 0x01);
  stepUntil(c64, () => c64.cia1.flags === 1, 100);
  assert.equal(c64.cpu.irq, false);
  assert.equal(c64.read(0xdc0d), 0x01);
});

test('one-shot mode stops the timer and force-load loads the latch', () => {
  const c64 = machine();
  c64.write(0xdc04, 8);
  c64.write(0xdc05, 0);
  c64.write(0xdc0e, 0x09);
  stepUntil(c64, () => c64.cia1.flags === 1, 100);
  assert.equal(c64.read(0xdc0e) & 1, 0);
  c64.read(0xdc0d);
  for (let count = 0; count < 20; count += 1) c64.step();
  assert.equal(c64.cia1.flags, 0);
  c64.write(0xdc04, 0x34);
  c64.write(0xdc05, 0x12);
  c64.write(0xdc0e, 0x10);
  assert.equal(c64.read(0xdc04), 0x34);
  assert.equal(c64.read(0xdc05), 0x12);
  assert.equal(c64.cia1.latchA, 0x1234);
});

test('timer B counts cycles and has its own latch', () => {
  const c64 = machine();
  c64.write(0xdc06, 6);
  c64.write(0xdc07, 0);
  assert.equal(c64.cia1.latchB, 6);
  c64.write(0xdc0f, 0x01);
  stepUntil(c64, () => c64.cia1.flags === 2, 100);
});

test('CIA 2 timer interrupts raise the NMI on the rising edge only', () => {
  const c64 = machine();
  let edges = 0;
  c64.cpu.nmi = () => { edges += 1; };
  c64.write(0xdd04, 4);
  c64.write(0xdd05, 0);
  c64.write(0xdd0d, 0x81);
  c64.write(0xdd0e, 0x01);
  for (let count = 0; count < 20; count += 1) c64.step();
  assert.equal(edges, 1);
  assert.equal(c64.cpu.irq, false);
});

test('the keyboard matrix: key 1 is column 0, row 1', () => {
  const c64 = machine();
  c64.write(0xdc02, 0xff);
  c64.write(0xdc03, 0x00);
  c64.keys.add(1);
  c64.write(0xdc00, 0xfe);
  assert.equal(c64.read(0xdc01), 0xfd);
  c64.write(0xdc00, 0xff);
  assert.equal(c64.read(0xdc01), 0xff);
  c64.write(0xdc00, 0xfd);
  assert.equal(c64.read(0xdc01), 0xff);
});

test('a pressed key pulls its column when the row is an output writing 0', () => {
  const c64 = machine();
  c64.write(0xdc02, 0x00);
  c64.write(0xdc03, 0xff);
  c64.keys.add(10);
  c64.write(0xdc01, 0xfb);
  assert.equal(c64.read(0xdc00), 0xfd);
  c64.write(0xdc01, 0xff);
  assert.equal(c64.read(0xdc00), 0xff);
});

test('joystick 2 pulls port A and joystick 1 pulls port B', () => {
  const c64 = machine();
  c64.joy2 = 0x10;
  assert.equal(c64.read(0xdc00), 0xef);
  c64.joy2 = 0x05;
  assert.equal(c64.read(0xdc00), 0xfa);
  c64.joy2 = 0;
  c64.joy1 = 0x01;
  assert.equal(c64.read(0xdc01), 0xfe);
  c64.joy1 = 0x1f;
  assert.equal(c64.read(0xdc01), 0xe0);
  c64.joy1 = 0;
  assert.equal(c64.read(0xdc01), 0xff);
});

test('CIA 2 port A carries the serial bus', () => {
  const bus = new SerialBus();
  const c64 = machine({ bus });
  assert.equal(c64.bus, bus);
  c64.write(0xdd02, 0x3f);
  c64.write(0xdd00, 0x03);
  assert.equal(bus.c64Atn, false);
  assert.equal(c64.read(0xdd00) & 0xc3, 0xc3);
  c64.write(0xdd00, 0x0b);
  assert.equal(bus.c64Atn, true);
  assert.equal(bus.atnLow, true);
  c64.write(0xdd00, 0x23);
  assert.equal(bus.c64Atn, false);
  assert.equal(bus.c64Data, true);
  assert.equal(bus.dataLow, true);
  assert.equal(c64.read(0xdd00) & 0x80, 0);
  c64.write(0xdd00, 0x13);
  assert.equal(bus.c64Clk, true);
  assert.equal(bus.clkLow, true);
  assert.equal(c64.read(0xdd00) & 0x40, 0);
  c64.write(0xdd00, 0x03);
  bus.driveClk = true;
  assert.equal(c64.read(0xdd00) & 0xc0, 0x80);
  bus.driveClk = false;
  bus.driveData = true;
  assert.equal(c64.read(0xdd00) & 0xc0, 0x40);
  bus.driveClk = true;
  assert.equal(c64.read(0xdd00) & 0xc0, 0x00);
  assert.equal(bus.dataLow, true);
  bus.driveClk = false;
  bus.driveData = false;
  assert.equal(c64.read(0xdd00) & 0xc0, 0xc0);
  assert.equal(c64.read(0xdd00) & 0x03, 0x03);
});
