// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IMAGE_SIZE, readD64, sectorsOnTrack, writeD64 } from './d64-write.mjs';

const program = (length, seed) => Uint8Array.from({ length }, (_, i) => (i < 2 ? [0x01, 0x08][i] : (i * seed) & 0xff));

test('an empty disk is 683 sectors with 664 blocks free', () => {
  const image = writeD64({ name: 'empty', id: 'xy', files: [] });
  assert.equal(image.length, 174848);
  assert.equal(IMAGE_SIZE, 174848);
  const disk = readD64(image);
  assert.equal(disk.name, 'EMPTY');
  assert.equal(disk.id, 'XY');
  assert.equal(disk.freeBlocks, 664);
  assert.deepEqual(disk.files, []);
});

test('files read back with their names, sizes and bytes, in order', () => {
  const small = program(100, 7);
  const large = program(1000, 13);
  const exact = program(254, 3);
  const disk = readD64(writeD64({
    name: 'c64 tank wars', id: 'tw', files: [
      { name: 'tank wars', data: small },
      { name: 'tank wars basic', data: large },
      { name: 'exact', data: exact },
    ],
  }));
  assert.deepEqual(disk.files.map((f) => [f.name, f.type, f.blocks]), [
    ['TANK WARS', 0x82, 1],
    ['TANK WARS BASIC', 0x82, 4],
    ['EXACT', 0x82, 1],
  ]);
  assert.deepEqual(disk.files[0].data, small);
  assert.deepEqual(disk.files[1].data, large);
  assert.deepEqual(disk.files[2].data, exact);
  assert.equal(disk.freeBlocks, 664 - 6);
});

test('the BAM\'s free counts match its bitmaps, and the first file starts on track 17', () => {
  const image = writeD64({ name: 'bam', id: 'bm', files: [{ name: 'a', data: program(3000, 5) }] });
  const bam = 17 * 21 * 256; // track 18, sector 0: after 17 tracks of 21 sectors
  for (let track = 1; track <= 35; track += 1) {
    const entry = bam + 4 * track;
    let bits = 0;
    for (let sector = 0; sector < sectorsOnTrack(track); sector += 1) {
      if (image[entry + 1 + (sector >> 3)] & (1 << (sector & 7))) bits += 1;
    }
    assert.equal(image[entry], bits, `track ${track}`);
  }
  const directory = bam + 256;
  assert.equal(image[directory + 3], 17);
});

test('more than eight files chain a second directory sector', () => {
  const files = Array.from({ length: 10 }, (_, i) => ({ name: `file ${i}`, data: program(10, i + 1) }));
  const disk = readD64(writeD64({ name: 'many', id: 'mn', files }));
  assert.deepEqual(disk.files.map((f) => f.name), files.map((f) => f.name.toUpperCase()));
});

test('a name longer than 16 characters is refused', () => {
  assert.throws(() => writeD64({ name: 'x', id: 'x', files: [{ name: 'a'.repeat(17), data: program(4, 1) }] }), /longer than 16/);
});

test('a disk too small for its files is refused', () => {
  assert.throws(() => writeD64({ name: 'full', id: 'fl', files: [{ name: 'big', data: program(665 * 254, 1) }] }), /full/);
});
