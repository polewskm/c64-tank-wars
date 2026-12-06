// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the C64 Ultimate sender, tools/ultimate.mjs, against a fake of its REST API on 127.0.0.1.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeD64 } from './d64-write.mjs';
import { buildKind, firstProgram, ultimateUrl } from './ultimate.mjs';

test("ultimateUrl turns a host into the Ultimate's http address", () => {
  assert.equal(ultimateUrl('192.168.1.64'), 'http://192.168.1.64');
  assert.equal(ultimateUrl(' ultimate.local:8080 '), 'http://ultimate.local:8080');
  assert.equal(ultimateUrl('http://192.168.1.64/'), 'http://192.168.1.64');
  assert.equal(ultimateUrl('HTTP://Ultimate.Local'), 'http://ultimate.local');
  assert.equal(ultimateUrl('[::1]:8064'), 'http://[::1]:8064');
});

test("ultimateUrl refuses a host it can't send to, without repeating it", () => {
  assert.throws(() => ultimateUrl(undefined), /C64_ULTIMATE_HOST/);
  assert.throws(() => ultimateUrl('  '), /C64_ULTIMATE_HOST/);
  assert.throws(() => ultimateUrl('bad host name'), /isn't an address/);
  assert.throws(() => ultimateUrl('https://192.168.1.64'), /plain http/);
  assert.throws(() => ultimateUrl('192.168.1.64/v1'), /path/);
  assert.throws(() => ultimateUrl('http://admin:hunter2@192.168.1.64'), (error) => {
    assert.match(error.message, /C64_ULTIMATE_PASSWORD/);
    assert.ok(!error.message.includes('hunter2'));
    return true;
  });
});

test('buildKind tells a .prg from a .d64 and refuses anything else', () => {
  assert.equal(buildKind('artifacts/v1/tankwars.prg'), 'prg');
  assert.equal(buildKind('TANKWARS.D64'), 'd64');
  assert.throws(() => buildKind('game.crt'), /isn't a \.prg or a \.d64/);
  assert.throws(() => buildKind('README'), /isn't a \.prg or a \.d64/);
});

test("firstProgram finds the disk's first program", () => {
  const image = writeD64({
    name: 'TANK WARS V1',
    id: 'TW',
    files: [
      { name: 'MENU', data: Uint8Array.of(1, 8, 1, 2) },
      { name: 'TANK WARS', data: Uint8Array.of(0, 16, 3) },
    ],
  });
  const program = firstProgram(image);
  assert.equal(program.name, 'MENU');
  assert.deepEqual(program.data, Uint8Array.of(1, 8, 1, 2));
  assert.throws(() => firstProgram(writeD64({ name: 'EMPTY', id: 'TW', files: [] })), /first file isn't a program/);
  assert.throws(() => firstProgram(new Uint8Array(100)), /35-track/);
});
