// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests BASIC's start-up and its six vectors (docs/designs/own-roms/basic.md, sections "Memory" and "Start-up") on
// the test machine.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { booted, label } from './c64sim/rig.mjs';

const lines = (m) => m.screenText().split('\n');

for (const ntsc of [false, true]) {
  const name = ntsc ? 'NTSC' : 'PAL';

  test(`${name}: READY. shows within 2,000,000 cycles of reset`, () => {
    const m = booted({ ntsc });
    assert.ok(m.c64.cycles <= 2000000, `READY. took ${m.c64.cycles} cycles`);
  });

  test(`${name}: the banner and the memory pointers`, () => {
    const m = booted({ ntsc });
    const screen = lines(m);
    assert.equal(screen[1], '      **** TANK WARS BASIC V2 ****');
    // step 21
    assert.ok([' 64K RAM SYSTEM  38911 BASIC BYTES FREE', ' 64K RAM SYSTEM   38911 BASIC BYTES FREE']
      .includes(screen[3]), screen[3]);
    assert.equal(screen[5], 'READY.');
    const { ram } = m.c64;
    assert.equal(ram[0x2b] | (ram[0x2c] << 8), 0x0801);
    assert.equal(ram[0x0800], 0);
    assert.equal(ram[0x37] | (ram[0x38] << 8), 0xa000);
  });

  test(`${name}: the six vectors hold their routines and $0310 is a JMP`, () => {
    const m = booted({ ntsc });
    const { ram } = m.c64;
    const names = ['IERROR', 'IMAIN', 'ICRNCH', 'IQPLOP', 'IGONE', 'IEVAL'];
    names.forEach((routine, index) => {
      assert.equal(ram[0x0300 + index * 2] | (ram[0x0301 + index * 2] << 8), label(routine), routine);
    });
    assert.equal(ram[0x0310], 0x4c);
  });

  test(`${name}: PRINT 2+3 prints 5 and a program runs`, () => {
    const m = booted({ ntsc });
    m.type('PRINT 2+3\r');
    m.runUntil(() => lines(m).includes(' 5'), 1000000);
    assert.ok(lines(m).includes(' 5'), m.screenText());
    m.type('10 PRINT "HI"\r');
    m.type('RUN\r');
    m.runUntil(() => lines(m).includes('HI'), 1000000);
    assert.ok(lines(m).includes('HI'), m.screenText());
  });
}
