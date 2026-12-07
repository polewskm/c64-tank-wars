// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The helpers every ROM test uses: labels from the built ROMs' label file, a machine with the Tank Wars ROMs, and a
// machine that has finished the KERNAL's start-up.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findTass, readLabels } from '../roms-build.mjs';
import { Machine } from './machine.mjs';

const ROMS = new URL('../../artifacts/roms/', import.meta.url);
const BUILD_HINT = 'run node tools/roms-build.mjs first';

let labels = null;

// The number a label of artifacts/roms/c64.lbl has; throws when there is none.
export function label(name) {
  if (!labels) {
    try {
      labels = readLabels(readFileSync(new URL('c64.lbl', ROMS), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`artifacts/roms/c64.lbl is missing: ${BUILD_HINT}`);
    }
  }
  if (!labels.has(name)) throw new Error(`no label ${name} in artifacts/roms/c64.lbl`);
  return labels.get(name);
}

let dosLabels = null;

// The number a label of artifacts/roms/dos1541.lbl has; throws when there is none.
export function dosLabel(name) {
  if (!dosLabels) {
    try {
      dosLabels = readLabels(readFileSync(new URL('dos1541.lbl', ROMS), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`artifacts/roms/dos1541.lbl is missing: ${BUILD_HINT}`);
    }
  }
  if (!dosLabels.has(name)) throw new Error(`no label ${name} in artifacts/roms/dos1541.lbl`);
  return dosLabels.get(name);
}

function rom(file) {
  try {
    return new Uint8Array(readFileSync(new URL(file, ROMS)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    throw new Error(`artifacts/roms/${file} is missing: ${BUILD_HINT}`);
  }
}

// A machine with the built ROMs; the character set is zeros until chargen.rom exists, and the drive's ROM and a disk
// go in only when `drive` is true.
export function machine({ ntsc = false, drive = false, disk } = {}) {
  const options = {
    kernal: rom('kernal.rom'),
    basic: rom('basic.rom'),
    chargen: existsSync(new URL('chargen.rom', ROMS)) ? rom('chargen.rom') : new Uint8Array(4096),
    ntsc,
  };
  if (drive) {
    options.drive = rom('dos1541.rom');
    options.disk = disk;
  }
  return new Machine(options);
}

// A machine after reset, with BASIC's banner and READY. on the screen.
export function booted(options) {
  const c64 = machine(options);
  c64.reset();
  c64.waitForText('READY.', 3000000);
  return c64;
}

// A machine after reset, stopped where BASIC's cold start begins.
export function kernalReady(options) {
  const c64 = machine(options);
  c64.reset();
  const start = label('basic_cold');
  c64.runUntil((m) => m.c64.cpu.pc === start, 3000000);
  return c64;
}

// Assembles 64tass source in a folder of its own and returns the bytes it writes.
export function assemble(source) {
  const folder = mkdtempSync(join(tmpdir(), 'c64sim-'));
  try {
    writeFileSync(join(folder, 'source.asm'), source);
    execFileSync(findTass(), [
      '--quiet', '--case-sensitive', '-b', '--output', join(folder, 'source.bin'), join(folder, 'source.asm'),
    ]);
    return new Uint8Array(readFileSync(join(folder, 'source.bin')));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// Calls a routine in the machine's drive as a subroutine and returns its registers; steps the drive only.
export function callDrive(machine, address, { a = 0, x = 0, y = 0 } = {}, limit = 20000000) {
  const { drive } = machine;
  const { cpu, ram } = drive;
  ram[0x0100] = 0x00;
  ram[0x0100 + cpu.sp] = 0x00;
  ram[0x0100 + ((cpu.sp - 1) & 0xff)] = 0xff;
  cpu.sp = (cpu.sp - 2) & 0xff;
  cpu.pc = address;
  cpu.a = a;
  cpu.x = x;
  cpu.y = y;
  const start = drive.cycles;
  while (cpu.pc !== 0x0100) {
    if (drive.cycles - start >= limit) throw new Error(`the drive did not return after ${limit} cycles`);
    drive.step();
  }
  return { a: cpu.a, x: cpu.x, y: cpu.y, carry: cpu.c, cycles: drive.cycles - start };
}

// Types one line in direct mode on a cleared screen and runs until READY. shows with the cursor at the start of
// the row below it. Returns the rows the line printed: those between the typed line and READY., the empty ones
// left out.
export function direct(c64, text, limit = 20000000) {
  const { ram } = c64.c64;
  const rows = () => c64.screenText().split('\n');
  c64.type(`\x93${text}\r`);
  c64.runUntil(() => ram[0xd6] > 1 && ram[0xd3] === 0 && rows()[ram[0xd6] - 1] === 'READY.', limit);
  return rows().slice(1, ram[0xd6] - 1).filter((row) => row !== '');
}

// Types NEW and each line of a program, clears the screen and types RUN, and runs until READY. shows with the cursor
// at the start of the row below it. Returns the rows the program printed: those between RUN and READY., the empty
// ones left out.
export function program(c64, lines, limit = 50000000) {
  const { ram } = c64.c64;
  const rows = () => c64.screenText().split('\n');
  c64.type('NEW\r');
  for (const line of lines) c64.type(`${line}\r`);
  c64.type('\x93RUN\r');
  c64.runUntil(() => ram[0xd6] > 1 && ram[0xd3] === 0 && rows()[ram[0xd6] - 1] === 'READY.', limit);
  return rows().slice(1, ram[0xd6] - 1).filter((row) => row !== '');
}
