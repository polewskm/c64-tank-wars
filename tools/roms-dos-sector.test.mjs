// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the drive's sector reader (docs/designs/own-roms/dos1541.md, sections "The Disk" and "Reading a sector") on
// the test machine: `read_sector` is called in the drive's own CPU, on a disk made from the game's .d64.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sectorsOnTrack } from './d64-write.mjs';
import { decodeGcr, diskFromD64, encodeGcr } from './c64sim/gcr.mjs';
import { callDrive, dosLabel, machine } from './c64sim/rig.mjs';

const image = new Uint8Array(readFileSync(new URL('../artifacts/v1/tankwars.d64', import.meta.url)));
const BUFFER = 0x0500;

function sectorOf(track, sector) {
  let offset = 0;
  for (let t = 1; t < track; t += 1) offset += sectorsOnTrack(t);
  return image.subarray((offset + sector) * 256, (offset + sector + 1) * 256);
}

// A machine whose drive has run to its main loop, with the disk's rings given.
function driveReady(options) {
  const c64 = machine({ drive: true, ...options });
  c64.reset();
  const main = dosLabel('main');
  c64.runUntil((m) => m.drive.cpu.pc === main, 3000000);
  return c64;
}

function read(c64, track, sector, limit) {
  const { ram } = c64.drive;
  ram[dosLabel('job_track')] = track;
  ram[dosLabel('job_sector')] = sector;
  ram[dosLabel('job_buffer')] = BUFFER & 0xff;
  ram[dosLabel('job_buffer') + 1] = BUFFER >> 8;
  ram.fill(0, BUFFER, BUFFER + 256);
  return callDrive(c64, dosLabel('read_sector'), {}, limit);
}

test('read_sector reads sectors of the tracks 1, 17, 18, 19 and 35', () => {
  const c64 = driveReady({ disk: image });
  const cases = [[18, 0], [18, 1], [1, 0], [17, 20], [19, 0], [35, 16]];
  for (const [track, sector] of cases) {
    const { carry } = read(c64, track, sector);
    assert.equal(carry, false, `track ${track} sector ${sector}`);
    assert.deepEqual(c64.drive.ram.subarray(BUFFER, BUFFER + 256), sectorOf(track, sector),
      `track ${track} sector ${sector}`);
  }
});

test('read_sector steps the head to the track', () => {
  const c64 = driveReady({ disk: image });
  assert.equal(read(c64, 18, 0).carry, false);
  assert.equal(c64.drive.halfTrack, 34);
  assert.equal(read(c64, 1, 0).carry, false);
  assert.equal(c64.drive.halfTrack, 0);
  assert.equal(read(c64, 35, 16).carry, false);
  assert.equal(c64.drive.halfTrack, 68);
});

test('read_sector answers error 23 for a data block that fails its checksum', () => {
  const rings = diskFromD64(image);
  // The ring's track 18 sector 1: header, then data block; one data byte changes before it is encoded again.
  const ring = rings[17];
  const sectorLength = 5 + 10 + 9 + 5 + 325 + 9;
  const block = 5 + 10 + 9 + 5;
  const at = sectorLength + block;
  const decoded = decodeGcr(ring.subarray(at, at + 325));
  decoded[10] ^= 0x01;
  ring.set(encodeGcr(decoded), at);
  const c64 = driveReady({});
  c64.drive.disk = rings;
  const { carry } = read(c64, 18, 1);
  assert.equal(carry, true);
  assert.equal(c64.drive.ram[dosLabel('status')], 23);
});

test('read_sector answers error 74 when the drive has no disk', () => {
  const c64 = driveReady({});
  const { carry, cycles } = read(c64, 18, 0, 3000000);
  assert.equal(carry, true);
  assert.equal(c64.drive.ram[dosLabel('status')], 74);
  assert.ok(cycles < 3000000);
});

test('read_sector answers error 20 for a sector the track does not have', () => {
  const c64 = driveReady({ disk: image });
  const { carry } = read(c64, 18, 19);
  assert.equal(carry, true);
  assert.equal(c64.drive.ram[dosLabel('status')], 20);
});
