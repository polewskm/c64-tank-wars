// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The test machine (docs/designs/own-roms/simulator.md, section "Machine"): a C64 stepped with the helpers the ROM
// tests use, a 1541 on its bus when a drive ROM is given, and `loadRoms`, the one function that reads ROM files.

import { readFileSync } from 'node:fs';
import { C64 } from './c64.mjs';
import { Drive1541 } from './drive1541.mjs';
import { diskFromD64 } from './gcr.mjs';

const ROOT = new URL('../../', import.meta.url);
const RETURN_TRAP = 0x033c;
const IDLE_LOOP = 0x0334;
const KEYBOARD_BUFFER = 0x0277;
const KEYBOARD_COUNT = 0xc6;
const BUFFER_SIZE = 10;

const ROM_SETS = {
  'open-roms': {
    folder: 'vendor/open-roms/',
    files: { kernal: 'kernal_generic.rom', basic: 'basic_generic.rom', chargen: 'chargen_openroms.rom' },
  },
  'tank-wars': {
    folder: 'artifacts/roms/',
    files: { kernal: 'kernal.rom', basic: 'basic.rom', chargen: 'chargen.rom', drive: 'dos1541.rom' },
  },
};

/** Reads a ROM set: `open-roms` from `vendor/open-roms/` or `tank-wars` from `artifacts/roms/`. */
export function loadRoms(names) {
  const set = ROM_SETS[names];
  if (!set) throw new Error(`unknown ROM set ${names}`);
  const roms = {};
  for (const [slot, file] of Object.entries(set.files)) {
    const path = new URL(set.folder + file, ROOT);
    try {
      roms[slot] = new Uint8Array(readFileSync(path));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`${set.folder}${file} is missing: run ./build/build.ps1 first`);
    }
  }
  return roms;
}

export class Machine {
  constructor({ kernal, basic, chargen, drive, disk, ntsc = false }) {
    this.disk = disk ?? null;
    this.c64 = new C64({ kernal, basic, chargen, ntsc });
    this.drive = drive
      ? new Drive1541({ rom: drive, bus: this.c64.bus, disk: disk ? diskFromD64(disk) : null })
      : null;
  }

  /** Runs one C64 instruction, then the drive until its cycles catch up. */
  step() {
    this.c64.step();
    if (this.drive) {
      this.drive.watchBus();
      while (this.drive.cycles < this.c64.cycles) this.drive.step();
    }
  }

  /** Runs the C64 for at least `cycles` cycles. */
  run(cycles) {
    const end = this.c64.cycles + cycles;
    while (this.c64.cycles < end) this.step();
  }

  reset() {
    this.c64.reset();
    if (this.drive) this.drive.reset();
  }

  /** Runs until `test(machine)` is true, checked after each instruction. */
  runUntil(test, limit) {
    const end = this.c64.cycles + limit;
    while (!test(this)) {
      if (this.c64.cycles >= end) throw new Error(`no match after ${limit} cycles; the screen:\n${this.screenText()}`);
      this.step();
    }
  }

  screenText() {
    const { ram } = this.c64;
    const base = (ram[0x0288] || 0x04) << 8;
    const lines = [];
    for (let row = 0; row < 25; row += 1) {
      let line = '';
      for (let column = 0; column < 40; column += 1) {
        const code = ram[base + row * 40 + column];
        if (code === 0) line += '@';
        else if (code <= 26) line += String.fromCharCode(0x40 + code);
        else if (code >= 32 && code <= 63) line += String.fromCharCode(code);
        else line += '.';
      }
      lines.push(line.replace(/ +$/, ''));
    }
    return lines.join('\n');
  }

  waitForText(text, limit) {
    this.runUntil(() => this.screenText().includes(text), limit);
  }

  /** Puts PETSCII bytes into the keyboard buffer, at most 10 at a time, and runs until each batch is taken. */
  type(text) {
    const bytes = [...text].map((char) => {
      if (char === '\r') return 13;
      return (char >= 'a' && char <= 'z' ? char.toUpperCase() : char).charCodeAt(0);
    });
    const { ram } = this.c64;
    for (let at = 0; at < bytes.length; at += BUFFER_SIZE) {
      const batch = bytes.slice(at, at + BUFFER_SIZE);
      ram.set(batch, KEYBOARD_BUFFER);
      ram[KEYBOARD_COUNT] = batch.length;
      this.runUntil(() => ram[KEYBOARD_COUNT] === 0, 5000000);
    }
  }

  /** Holds a key of the keyboard matrix (`column * 8 + row`) for `cycles` cycles. */
  press(keyNumber, cycles = 200000) {
    this.c64.keys.add(keyNumber);
    try {
      this.run(cycles);
    } finally {
      this.c64.keys.delete(keyNumber);
    }
  }

  joystick(port, { up = false, down = false, left = false, right = false, fire = false } = {}) {
    const bits = (up ? 1 : 0) | (down ? 2 : 0) | (left ? 4 : 0) | (right ? 8 : 0) | (fire ? 16 : 0);
    if (port === 1) this.c64.joy1 = bits;
    else if (port === 2) this.c64.joy2 = bits;
    else throw new Error(`no joystick port ${port}`);
  }

  /** Copies a `.prg` to its load address; at `$0801` also sets BASIC's program pointers behind it. */
  load(prg) {
    const address = prg[0] | (prg[1] << 8);
    const { ram } = this.c64;
    ram.set(prg.subarray(2), address);
    if (address === 0x0801) {
      const end = address + prg.length - 2;
      for (const pointer of [0x2d, 0x2f, 0x31]) {
        ram[pointer] = end & 0xff;
        ram[pointer + 1] = end >> 8;
      }
    }
  }

  /** Calls a routine as a subroutine and returns its registers once it returns. */
  call(address, { a = 0, x = 0, y = 0, carry = false } = {}, limit = 2000000) {
    const { cpu, ram } = this.c64;
    ram[RETURN_TRAP] = 0x00;
    const back = RETURN_TRAP - 1;
    ram[0x100 + cpu.sp] = back >> 8;
    ram[0x100 + ((cpu.sp - 1) & 0xff)] = back & 0xff;
    cpu.sp = (cpu.sp - 2) & 0xff;
    cpu.pc = address;
    cpu.a = a;
    cpu.x = x;
    cpu.y = y;
    cpu.c = carry;
    const start = this.c64.cycles;
    this.runUntil(() => cpu.pc === RETURN_TRAP, limit);
    return { a: cpu.a, x: cpu.x, y: cpu.y, carry: cpu.c, zero: cpu.z, cycles: this.c64.cycles - start };
  }

  /** Runs the C64 in a loop of its own with interrupts on. */
  idle(cycles) {
    const { cpu, ram } = this.c64;
    ram.set([0x4c, IDLE_LOOP & 0xff, IDLE_LOOP >> 8], IDLE_LOOP);
    cpu.pc = IDLE_LOOP;
    cpu.i = false;
    this.run(cycles);
  }

  restoreKey() {
    this.c64.cpu.nmi();
  }
}
