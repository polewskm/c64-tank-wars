// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the test machine's group code, its disk rings and its 6522 VIA (docs/designs/own-roms/simulator.md,
// section "Drive").

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sectorsOnTrack } from './d64-write.mjs';
import { decodeGcr, diskFromD64, encodeGcr } from './c64sim/gcr.mjs';
import { Via6522 } from './c64sim/via6522.mjs';

const image = () => new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.d64', import.meta.url)));

test('encodeGcr of 08 01 02 03 is worked out from the table', () => {
  // The nybbles 0 8 0 1 0 2 0 3 are 01010 01001 01010 01011 01010 10010 01010 10011 in the table. Packed high bit
  // first, the 40 bits are 01010010 01010100 10110101 01001001 01010011 (the bytes $52 $54 $B5 $49 $53).
  assert.deepEqual([...encodeGcr([8, 1, 2, 3])], [0x52, 0x54, 0xb5, 0x49, 0x53]);
});

test('decodeGcr undoes encodeGcr for 256 bytes and rejects a code the table lacks', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => (i * 37 + 11) & 0xff);
  assert.deepEqual(decodeGcr(encodeGcr(bytes)), bytes);
  assert.throws(() => decodeGcr(Uint8Array.of(0, 0, 0, 0, 0)));
});

test('every sector of the game disk is in its track\'s ring as a header block and a data block', () => {
  const bytes = image();
  const disk = diskFromD64(bytes);
  assert.equal(disk.length, 35);
  const directory = sectorsOnTrack(1) * 17 * 256;
  const id1 = bytes[directory + 0xa2];
  const id2 = bytes[directory + 0xa3];
  let first = 0;
  for (let track = 1; track <= 35; track += 1) {
    const ring = disk[track - 1];
    const count = sectorsOnTrack(track);
    assert.equal(ring.length, count * 363);
    for (let sector = 0; sector < count; sector += 1) {
      let at = sector * 363;
      for (let i = 0; i < 5; i += 1) assert.equal(ring[at + i], 0xff);
      at += 5;
      const header = decodeGcr(ring.subarray(at, at + 10));
      assert.deepEqual([...header], [0x08, sector ^ track ^ id2 ^ id1, sector, track, id2, id1, 0x0f, 0x0f]);
      at += 10 + 9;
      for (let i = 0; i < 5; i += 1) assert.equal(ring[at + i], 0xff);
      at += 5;
      const block = decodeGcr(ring.subarray(at, at + 325));
      const data = bytes.subarray((first + sector) * 256, (first + sector + 1) * 256);
      assert.equal(block[0], 0x07);
      assert.deepEqual(block.subarray(1, 257), data);
      assert.equal(block[257], data.reduce((sum, byte) => sum ^ byte, 0));
    }
    first += count;
  }
  assert.equal(disk[0].length / 363, 21);
  assert.equal(disk[34].length / 363, 17);
});

test('timer 1 in one-shot mode flags once and in free-running mode again and again', () => {
  const via = new Via6522();
  via.write(11, 0x00);
  via.write(4, 9);
  via.write(5, 0);
  assert.equal(via.read(13) & 0x40, 0);
  via.tick(5);
  assert.equal(via.read(13) & 0x40, 0);
  via.tick(10);
  assert.equal(via.read(13) & 0x40, 0x40);
  via.write(13, 0x40);
  via.tick(1000);
  assert.equal(via.read(13) & 0x40, 0);

  via.write(11, 0x40);
  via.write(4, 9);
  via.write(5, 0);
  for (let round = 0; round < 3; round += 1) {
    via.tick(11);
    assert.equal(via.read(13) & 0x40, 0x40);
    via.write(13, 0x40);
    assert.equal(via.read(13) & 0x40, 0);
  }
});

test('reading the timer\'s low counter clears its flag', () => {
  const via = new Via6522();
  via.write(4, 3);
  via.write(5, 0);
  via.tick(10);
  assert.equal(via.read(13) & 0x40, 0x40);
  via.read(4);
  assert.equal(via.read(13) & 0x40, 0);
});

test('the enable mask sets and clears through bit 7 and irq follows', () => {
  const via = new Via6522();
  via.write(4, 1);
  via.write(5, 0);
  via.tick(10);
  assert.equal(via.irq, false);
  via.write(14, 0xc0);
  assert.equal(via.read(14), 0xc0);
  assert.equal(via.irq, true);
  assert.equal(via.read(13) & 0x80, 0x80);
  via.write(14, 0x40);
  assert.equal(via.read(14), 0x80);
  assert.equal(via.irq, false);
});

test('port directions mask what is written and what is read', () => {
  const written = [];
  const via = new Via6522({ readB: () => 0xaa, readA: () => 0x55, writeB: (v) => written.push(v) });
  via.write(2, 0x0f);
  via.write(0, 0xff);
  assert.equal(written.at(-1), 0x0f);
  assert.equal(via.read(0), 0x0f | (0xaa & 0xf0));
  via.write(3, 0xf0);
  via.write(1, 0x3c);
  assert.equal(via.read(1), 0x30 | (0x55 & 0x0f));
  assert.equal(via.read(2), 0x0f);
  assert.equal(via.read(3), 0xf0);
});

test('ca1 sets flag bit 1 and reading port A clears it', () => {
  const via = new Via6522();
  via.ca1();
  assert.equal(via.read(13) & 0x02, 0x02);
  via.write(14, 0x82);
  assert.equal(via.irq, true);
  via.read(1);
  assert.equal(via.read(13) & 0x02, 0);
  assert.equal(via.irq, false);
});
