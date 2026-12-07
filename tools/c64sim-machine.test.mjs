// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the test machine (tools/c64sim/machine.mjs): the Open ROMs boot on it and the game's assembly version starts,
// and its helpers work on ROM images the test fills.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Drive1541 } from './c64sim/drive1541.mjs';
import { Machine, loadRoms } from './c64sim/machine.mjs';

// A machine whose ROMs are zeros and whose reset vector points at $0200.
function blank(options = {}) {
  const kernal = new Uint8Array(0x2000);
  kernal[0x1ffc] = 0x00;
  kernal[0x1ffd] = 0x02;
  const machine = new Machine({
    kernal,
    basic: new Uint8Array(0x2000),
    chargen: new Uint8Array(0x1000),
    ...options,
  });
  machine.reset();
  return machine;
}

for (const ntsc of [false, true]) {
  test(`the Open ROMs boot and run the assembly version on ${ntsc ? 'an NTSC' : 'a PAL'} machine`, () => {
    const machine = new Machine({ ...loadRoms('open-roms'), ntsc });
    machine.reset();
    machine.waitForText('READY.', 8000000);
    const prg = new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.prg', import.meta.url)));
    machine.load(prg);
    machine.type('RUN\r');
    machine.runUntil((m) => (m.c64.vic[0x15] & 3) === 3, 30000000);
  });
}

test('a missing ROM file names the file and says to build', () => {
  assert.throws(() => loadRoms('nonexistent'), /unknown ROM set/);
});

test('call runs a routine in RAM and returns its registers', () => {
  const machine = blank();
  machine.c64.ram.set([0xa9, 0x05, 0x18, 0x69, 0x03, 0x60], 0x0300);
  const result = machine.call(0x0300, { carry: true });
  assert.equal(result.a, 8);
  assert.equal(result.carry, false);
  assert.ok(result.cycles > 0);
});

test('call throws when the routine does not return', () => {
  const machine = blank();
  machine.c64.ram.set([0x4c, 0x00, 0x03], 0x0300);
  assert.throws(() => machine.call(0x0300, {}, 1000), /no match after 1000 cycles/);
});

test('idle runs with interrupts enabled', () => {
  const machine = blank();
  machine.idle(1000);
  assert.equal(machine.c64.cpu.i, false);
});

test('press adds a key while it runs and removes it', () => {
  const machine = blank();
  machine.c64.ram.set([0x4c, 0x00, 0x02], 0x0200);
  let seen = false;
  const step = machine.c64.step.bind(machine.c64);
  machine.c64.step = () => {
    if (machine.c64.keys.has(5)) seen = true;
    return step();
  };
  machine.press(5, 100);
  assert.equal(seen, true);
  assert.equal(machine.c64.keys.size, 0);
});

test('joystick sets and clears what a port pulls', () => {
  const machine = blank();
  machine.joystick(2, { fire: true });
  assert.equal(machine.c64.joy2, 16);
  machine.joystick(1, { up: true, left: true });
  assert.equal(machine.c64.joy1, 5);
  machine.joystick(2, {});
  assert.equal(machine.c64.joy2, 0);
});

test('screenText maps screen codes and trims trailing spaces', () => {
  const machine = blank();
  const { ram } = machine.c64;
  ram.fill(32, 0x0400, 0x0400 + 1000);
  ram.set([0, 1, 26, 32, 48, 63, 64, 200], 0x0400);
  const lines = machine.screenText().split('\n');
  assert.equal(lines.length, 25);
  assert.equal(lines[0], '@AZ 0?..');
  assert.equal(lines[1], '');
});

test('runUntil throws an error that holds the screen text', () => {
  const machine = blank();
  machine.c64.ram.set([0x4c, 0x00, 0x02], 0x0200);
  machine.c64.ram.fill(32, 0x0400, 0x0400 + 1000);
  machine.c64.ram.set([8, 9], 0x0400);
  assert.throws(() => machine.runUntil(() => false, 500), (error) => error.message.includes('HI'));
});

test('a drive ROM puts a drive in the machine, and run steps it with the C64', () => {
  assert.equal(blank().drive, null);
  const rom = new Uint8Array(0x4000);
  rom.set([0x4c, 0x00, 0xc0]);
  rom.set([0x00, 0xc0], 0x3ffc);
  assert.equal(blank({ drive: rom }).drive.disk, null);
  const disk = new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.d64', import.meta.url)));
  const machine = blank({ drive: rom, disk });
  assert.ok(machine.drive instanceof Drive1541);
  assert.ok(machine.drive.bus === machine.c64.bus);
  assert.equal(machine.drive.disk.length, 35);
  assert.equal(machine.drive.cpu.pc, 0xc000);
  machine.c64.ram.set([0x4c, 0x00, 0x02], 0x0200);
  machine.run(1000);
  assert.ok(machine.drive.cycles >= machine.c64.cycles);
  assert.ok(machine.drive.cycles < machine.c64.cycles + 7);
  machine.runUntil((m) => m.c64.cycles >= 2000, 5000);
  assert.ok(machine.drive.cycles >= 2000);
  machine.reset();
  assert.equal(machine.drive.cycles, 0);
});
