// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Plays the game's release files, artifacts/v1/, on the Tank Wars ROMs on the test machine, on PAL and NTSC: the
// assembly version and the BASIC version each start and fire a shell, the disk's menu loads each of them through the
// drive, and a reset reaches READY. quickly. Both versions take a fire only after they have seen it released (`aim`
// in src/v1/asm/tankwars.asm sets `fireprev` to 1, and line 410 of src/v1/basic/tankwars.bas sets `pf=1`), so each
// firing test runs the game with nothing held before it fires.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { booted, machine } from './c64sim/rig.mjs';

const artifact = (name) => new Uint8Array(readFileSync(new URL(`../artifacts/v1/${name}`, import.meta.url)));
const assembly = artifact('tankwars.prg');
const basic = artifact('tankwars-basic.prg');
const disk = artifact('tankwars.d64');

// Puts all the codes into the keyboard buffer at once and waits for nothing.
function keys(c64, ...codes) {
  c64.c64.ram.set(codes, 0x0277);
  c64.c64.ram[0xc6] = codes.length;
}

// Loads a program from the disk's menu: LOAD"*",8, RUN, then the menu's keys.
function menuLoads(ntsc, menuKeys, name, until, limit) {
  const c64 = booted({ ntsc, drive: true, disk });
  const rows = () => c64.screenText().split('\n');
  c64.type('LOAD"*",8\r');
  c64.runUntil(() => {
    const index = rows().indexOf('LOADING');
    return index >= 0 && rows().slice(index + 1).includes('READY.');
  }, 100000000);
  c64.type('RUN\r');
  c64.waitForText('TANK WARS', 100000000);
  keys(c64, ...menuKeys);
  c64.runUntil(() => rows()[6] === 'READY.', 100000000);
  assert.equal(rows()[2], `LOAD"${name}",8`);
  assert.equal(rows()[4], `SEARCHING FOR ${name}`);
  assert.equal(rows()[5], 'LOADING');
  assert.equal(rows()[7], 'RUN');
  c64.runUntil(() => until(c64.c64.vic[0x15]), limit);
}

for (const [name, ntsc] of [['PAL', false], ['NTSC', true]]) {
  test(`${name}: the assembly version starts and fires with joystick 2`, () => {
    const c64 = booted({ ntsc });
    c64.load(assembly);
    c64.type('RUN\r');
    c64.runUntil(() => (c64.c64.vic[0x15] & 3) === 3, 30000000);
    c64.run(2000000);
    c64.joystick(2, { fire: true });
    c64.runUntil(() => (c64.c64.vic[0x15] & 4) !== 0, 30000000);
  });

  test(`${name}: the assembly version fires with the SPACE key`, () => {
    const c64 = booted({ ntsc });
    c64.load(assembly);
    c64.type('RUN\r');
    c64.runUntil(() => (c64.c64.vic[0x15] & 3) === 3, 30000000);
    c64.run(2000000);
    c64.c64.keys.add(60);
    c64.runUntil(() => (c64.c64.vic[0x15] & 4) !== 0, 30000000);
  });

  test(`${name}: the BASIC version starts and fires with joystick 2`, () => {
    const c64 = booted({ ntsc });
    c64.load(basic);
    c64.type('RUN\r');
    c64.runUntil(() => c64.c64.vic[0x15] === 3, 300000000);
    c64.run(3000000);
    c64.joystick(2, { fire: true });
    c64.runUntil(() => c64.c64.vic[0x15] === 7, 100000000);
  });

  test(`${name}: the disk's menu loads the assembly version`, () => {
    menuLoads(ntsc, [13], 'TANK WARS', (sprites) => (sprites & 3) === 3, 100000000);
  });

  test(`${name}: the disk's menu loads the BASIC version`, () => {
    menuLoads(ntsc, [0x11, 13], 'TANK WARS BASIC', (sprites) => sprites === 3, 400000000);
  });

  test(`${name}: reset to READY. takes under 2,000,000 cycles`, () => {
    const c64 = machine({ ntsc });
    c64.reset();
    const start = c64.c64.cycles;
    c64.waitForText('READY.', 3000000);
    const taken = c64.c64.cycles - start;
    assert.ok(taken < 2000000, `${taken} cycles`);
  });
}
