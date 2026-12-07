// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the test machine's 1541 (tools/c64sim/drive1541.mjs): its memory, its VIAs, the head and the bytes under it,
// and a drive inside a machine, with small ROMs the test assembles.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SerialBus } from './c64sim/c64.mjs';
import { Drive1541 } from './c64sim/drive1541.mjs';
import { decodeGcr, diskFromD64 } from './c64sim/gcr.mjs';
import { Machine } from './c64sim/machine.mjs';
import { assemble, callDrive } from './c64sim/rig.mjs';

// A 16 KB drive ROM whose code starts at $C000 and whose three vectors name it.
function rom(code) {
  return assemble([
    '        .cpu "6502"',
    '        * = $c000',
    'start',
    code,
    '        .fill $fffa - *, $ff',
    '        .word start, start, start',
    '',
  ].join('\n'));
}

const IDLE = rom('        jmp start');
const GAME = new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.d64', import.meta.url)));

// A reset drive on a bus of its own.
function drive(options) {
  const result = new Drive1541({ rom: IDLE, bus: new SerialBus(), ...options });
  result.reset();
  return result;
}

// A machine whose C64 loops at $0200 and whose drive runs `code`.
function machine(code, disk) {
  const kernal = new Uint8Array(0x2000);
  kernal[0x1ffd] = 0x02;
  const result = new Machine({
    kernal,
    basic: new Uint8Array(0x2000),
    chargen: new Uint8Array(0x1000),
    drive: rom(code),
    disk,
  });
  result.c64.ram.set([0x4c, 0x00, 0x02], 0x0200);
  result.reset();
  return result;
}

// Code that finds a header block's ten bytes under the head and stores them at $0200.
function readHeader(control, latch = '$01') {
  return `        lda #$6f
        sta $1c02
        lda #$ee
        sta $1c0c
        lda #${latch}
        sta $1c0b
        lda #${control}
        sta $1c00
sync    bit $1c00
        bmi sync
        clv
first   bvc first
        lda $1c01
        cmp #$52
        bne sync
        ldx #0
store   sta $0200,x
        inx
        cpx #10
        beq done
        clv
next    bvc next
        lda $1c01
        jmp store
done    rts`;
}

test('the idle ROM is 16384 bytes with its jump and its three vectors', () => {
  assert.equal(IDLE.length, 16384);
  assert.deepEqual([...IDLE.subarray(0, 3)], [0x4c, 0x00, 0xc0]);
  assert.equal(IDLE[3], 0xff);
  assert.deepEqual([...IDLE.subarray(0x3ffa)], [0x00, 0xc0, 0x00, 0xc0, 0x00, 0xc0]);
});

test('callDrive returns the registers and throws when the routine does not return', () => {
  const m = machine(`        jmp start
add     clc
        adc #1
        inx
        dey
        sec
        rts`);
  assert.deepEqual(callDrive(m, 0xc003, { a: 4, x: 5, y: 6 }), { a: 5, x: 6, y: 5, carry: true, cycles: 16 });
  assert.equal(m.drive.cpu.pc, 0x0100);
  assert.throws(() => callDrive(m, 0xc000, {}, 1000), /the drive did not return after 1000 cycles/);
});

test('the drive has its RAM, two VIAs and the ROM twice, and nothing else', () => {
  const d = drive();
  assert.equal(d.read(0xc000), 0x4c);
  assert.equal(d.read(0x8000), 0x4c);
  assert.equal(d.read(0xfffc), 0x00);
  assert.equal(d.read(0xbffd), 0xc0);
  d.write(0x07ff, 0x12);
  assert.equal(d.read(0x07ff), 0x12);
  assert.equal(d.ram[0x07ff], 0x12);
  d.write(0x0800, 0x34);
  d.write(0xc000, 0x34);
  assert.equal(d.ram[0], 0);
  assert.equal(d.read(0xc000), 0x4c);
  for (const address of [0x0800, 0x17ff, 0x1810, 0x1bff, 0x1c10, 0x7fff]) assert.equal(d.read(address), 0xff);
});

test("VIA 1's port B carries the serial bus", () => {
  for (const device of [8, 9, 10, 11]) {
    assert.equal(drive({ device }).read(0x1800) & 0x60, (device - 8) << 5);
  }
  const d = drive();
  const { bus } = d;
  d.write(0x1800, 0x0a);
  assert.equal(bus.driveData, false);
  assert.equal(bus.driveClk, false);
  assert.equal(d.read(0x1800), 0x1a);
  d.write(0x1800, 0);
  d.write(0x1802, 0x1a);
  assert.equal(d.read(0x1800), 0x00);
  bus.c64Clk = true;
  assert.equal(d.read(0x1800), 0x04);
  bus.c64Clk = false;
  bus.c64Data = true;
  assert.equal(d.read(0x1800), 0x01);
  bus.c64Data = false;
  d.write(0x1800, 0x02);
  assert.equal(bus.dataLow, true);
  assert.equal(d.read(0x1800), 0x03);
  d.write(0x1800, 0x08);
  assert.equal(bus.dataLow, false);
  assert.equal(bus.clkLow, true);
  assert.equal(d.read(0x1800), 0x0c);
  d.write(0x1800, 0);
  bus.c64Atn = true;
  assert.equal(bus.dataLow, false);
  assert.equal(d.read(0x180d) & 2, 0);
  d.watchBus();
  assert.equal(bus.dataLow, true);
  assert.equal(d.read(0x1800), 0x81);
  assert.equal(d.read(0x180d) & 2, 2);
  d.write(0x1800, 0x10);
  assert.equal(bus.dataLow, false);
  assert.equal(d.read(0x1800), 0x90);
  bus.c64Atn = false;
  d.watchBus();
  assert.equal(bus.dataLow, true);
  assert.equal(d.read(0x1800), 0x11);
  d.write(0x1800, 0);
  assert.equal(bus.dataLow, false);
  assert.equal(d.read(0x1800), 0x00);
  d.write(0x180d, 0x7f);
  d.write(0x180e, 0x82);
  bus.c64Atn = true;
  d.step();
  assert.equal(d.cpu.irq, true);
  d.read(0x1801);
  d.step();
  assert.equal(d.cpu.irq, false);
});

test("VIA 2's port B steps the head and switches the motor and the LED", () => {
  const d = drive();
  assert.equal(d.halfTrack, 34);
  d.write(0x1c00, 0x0d);
  assert.equal(d.halfTrack, 34);
  assert.equal(d.motor, false);
  assert.equal(d.led, false);
  assert.equal(d.read(0x1c00), 0xef);
  d.write(0x1c00, 0);
  d.write(0x1c02, 0x6f);
  assert.equal(d.read(0x1c00), 0x80);
  assert.equal(drive({ disk: diskFromD64(GAME) }).read(0x1c00), 0xff);
  const phases = [1, 2, 3, 0, 3, 2, 1, 0, 2, 3, 2, 2, 0];
  const expected = [35, 36, 37, 38, 37, 36, 35, 34, 34, 35, 34, 34, 34];
  phases.forEach((phase, i) => {
    d.write(0x1c00, phase);
    assert.equal(d.halfTrack, expected[i], `phase write ${i}`);
  });
  for (let i = 0; i < 40; i += 1) d.write(0x1c00, (3 - i) & 3);
  assert.equal(d.halfTrack, 0);
  for (let i = 0; i < 90; i += 1) d.write(0x1c00, (1 + i) & 3);
  assert.equal(d.halfTrack, 83);
  const flags = [[0x06, true, false], [0x0a, false, true], [0x0e, true, true], [0x02, false, false]];
  for (const [value, motor, led] of flags) {
    d.write(0x1c00, value);
    assert.equal(d.motor, motor);
    assert.equal(d.led, led);
    assert.equal(d.halfTrack, 83);
  }
  d.write(0x1c00, 0x0e);
  d.reset();
  assert.equal(d.motor, false);
  assert.equal(d.led, false);
  assert.equal(d.halfTrack, 83);
  assert.equal(d.cycles, 0);
});

test('a ROM reads header blocks from the track under the head', () => {
  const id1 = GAME[0x165a2];
  const id2 = GAME[0x165a3];
  const cases = [['$44', undefined, 18], ['$64', 0, 1], ['$04', 68, 35]];
  for (const [control, halfTrack, track] of cases) {
    const m = machine(readHeader(control), GAME);
    if (halfTrack !== undefined) m.drive.halfTrack = halfTrack;
    callDrive(m, 0xc000);
    const bytes = m.drive.ram.slice(0x0200, 0x020a);
    assert.deepEqual([...bytes], [...m.drive.disk[track - 1].subarray(5, 15)]);
    assert.deepEqual([...decodeGcr(bytes)], [8, track ^ id1 ^ id2, 0, track, id2, id1, 15, 15]);
    assert.equal(m.drive.motor, true);
  }
});

test('no sync is seen with the wrong bit rate, no motor, no disk or between tracks', () => {
  const limit = 400000;
  const never = (control, disk, setup = () => {}) => {
    const m = machine(readHeader(control), disk);
    setup(m.drive);
    assert.throws(() => callDrive(m, 0xc000, {}, limit), /the drive did not return after 400000 cycles/);
    return m.drive;
  };
  assert.ok(never('$64', GAME).position > 14000);
  assert.equal(never('$40', GAME).position, 0);
  never('$44');
  never('$44', GAME, (d) => { d.halfTrack = 35; });
  never('$04', GAME, (d) => { d.halfTrack = 70; });
  const wrong = never('$24', GAME);
  assert.equal(wrong.read(0x1c01), 0);
  assert.equal(wrong.read(0x1c00) & 0x80, 0x80);
});

test('port A reads the byte under the head only while VIA 2 latches it', () => {
  const m = machine(readHeader('$44', '$00'), GAME);
  assert.throws(() => callDrive(m, 0xc000, {}, 400000), /the drive did not return after 400000 cycles/);
  assert.ok(m.drive.position > 14000);
  assert.equal(m.drive.read(0x1c01), 0);
  m.drive.write(0x1c0b, 0x01);
  assert.equal(m.drive.read(0x1c01), m.drive.lastByte);
  assert.notEqual(m.drive.lastByte, 0);
});

test("a byte's time is the track's", () => {
  for (const [halfTrack, time] of [[0, 26], [32, 26], [34, 28], [46, 28], [48, 30], [58, 30], [60, 32], [68, 32]]) {
    const d = drive({ disk: diskFromD64(GAME) });
    d.halfTrack = halfTrack;
    d.write(0x1c02, 0x6f);
    d.write(0x1c00, 0x04);
    while (d.cycles < 3000 * time) d.step();
    assert.ok(Math.abs(d.position - 3000) <= 1, `half-track ${halfTrack}: ${d.position}`);
  }
});

test('the drive answers ATN without an instruction of its own', () => {
  const m = machine(`loop    lda $1800
        sta $10
        jmp loop`);
  m.run(100);
  assert.ok(m.drive.cycles >= m.c64.cycles);
  assert.equal(m.drive.ram[0x10], 0x1a);
  m.c64.ram.set([0xa9, 0x3f, 0x8d, 0x02, 0xdd, 0xa9, 0x08, 0x8d, 0x00, 0xdd, 0xad, 0x00, 0xdd, 0x85, 0x10, 0x4c, 0x0f,
    0x03], 0x0300);
  m.c64.cpu.pc = 0x0300;
  m.run(40);
  assert.equal(m.c64.ram[0x10] & 0x80, 0);
  assert.equal(m.drive.ram[0x10], 0x9b);
  assert.equal(m.c64.bus.dataLow, true);
  assert.equal(m.drive.via1.read(13) & 2, 2);
  m.reset();
  assert.equal(m.drive.cycles, 0);
  assert.equal(m.drive.cpu.pc, 0xc000);
});
