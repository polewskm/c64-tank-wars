// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks the files ./build/build.ps1 wrote to artifacts/<folder>/, for each version folder under src/.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tokenize } from './basic-tokenize.mjs';
import { readD64 } from './d64-write.mjs';
import { listIterations } from './iterations.mjs';

const root = join(import.meta.dirname, '..');

for (const { name } of listIterations(root)) {
  const asmSource = join(root, 'src', name, 'asm/tankwars.asm');
  const basicSource = join(root, 'src', name, 'basic/tankwars.bas');
  const menuSource = join(root, 'src', name, 'menu/menu.bas');
  const artifact = (file) => {
    const path = join(root, 'artifacts', name, file);
    assert.ok(existsSync(path), `artifacts/${name}/${file} is missing: run ./build/build.ps1 first`);
    return new Uint8Array(readFileSync(path));
  };

  test(`${name}: the assembly program loads at $0801 and starts with a SYS line`, { skip: !existsSync(asmSource) }, () => {
    const prg = artifact('tankwars.prg');
    assert.deepEqual([...prg.subarray(0, 2)], [0x01, 0x08]);
    assert.equal(prg[6], 0x9e, 'the first line is SYS');
    assert.ok(prg.length < 0x8000 - 0x0801, 'the program stays below the VIC-II bank at $8000');
  });

  test(`${name}: the BASIC program is the tokenized listing`, { skip: !existsSync(basicSource) }, () => {
    assert.deepEqual(artifact('tankwars-basic.prg'), tokenize(readFileSync(basicSource, 'utf8')));
  });

  test(`${name}: the menu is the tokenized listing`, { skip: !existsSync(menuSource) }, () => {
    assert.deepEqual(artifact('menu.prg'), tokenize(readFileSync(menuSource, 'utf8')));
  });

  test(`${name}: the menu names its version and loads each program on the disk`, { skip: !existsSync(menuSource) }, () => {
    const listing = readFileSync(menuSource, 'utf8');
    assert.ok(listing.includes(`c64 tank wars ${name}"`), `the menu's title doesn't name the version ${name}`);
    for (const file of readD64(artifact('tankwars.d64')).files) {
      if (file.name === 'MENU') continue;
      const loaded = `"${file.name.toLowerCase()}"`;
      assert.ok(listing.includes(loaded), `the menu doesn't name the disk's program ${loaded}`);
    }
  });

  test(`${name}: the disk holds the menu first, then each program, the assembly one first`, () => {
    const disk = readD64(artifact('tankwars.d64'));
    assert.equal(disk.name, `TANK WARS ${name.toUpperCase()}`);
    const expected = [];
    if (existsSync(menuSource)) expected.push(['MENU', artifact('menu.prg')]);
    if (existsSync(asmSource)) expected.push(['TANK WARS', artifact('tankwars.prg')]);
    if (existsSync(basicSource)) expected.push(['TANK WARS BASIC', artifact('tankwars-basic.prg')]);
    assert.deepEqual(disk.files.map((f) => [f.name, f.data]), expected);
  });
}
