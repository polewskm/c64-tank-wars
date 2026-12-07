// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The 1541's group code and a disk's tracks as the head reads them (docs/designs/own-roms/simulator.md, section
// "Drive"): `encodeGcr` and `decodeGcr` turn 4 bytes into 5 and back, and `diskFromD64` gives each of a .d64's 35
// tracks as a ring of group-coded bytes with its sync runs, header blocks and data blocks.

import { sectorsOnTrack } from '../d64-write.mjs';

const CODES = [
  0b01010, 0b01011, 0b10010, 0b10011, 0b01110, 0b01111, 0b10110, 0b10111,
  0b01001, 0b11001, 0b11010, 0b11011, 0b01101, 0b11101, 0b11110, 0b10101,
];

const SECTOR_SIZE = 256;
const TRACKS = 35;
const SYNC_LENGTH = 5;
const GAP_AFTER_HEADER = 9;
const GAP_AFTER_DATA = 9;

/** Turns each 4 bytes into 5: every nybble, high first, becomes five bits, packed high bit first. */
export function encodeGcr(bytes) {
  if (bytes.length % 4 !== 0) throw new Error(`encodeGcr takes a multiple of 4 bytes, not ${bytes.length}`);
  const out = new Uint8Array((bytes.length / 4) * 5);
  let bits = 0;
  let count = 0;
  let at = 0;
  for (const byte of bytes) {
    for (const nybble of [byte >> 4, byte & 0x0f]) {
      bits = (bits << 5) | CODES[nybble];
      count += 5;
      while (count >= 8) {
        out[at] = (bits >> (count - 8)) & 0xff;
        at += 1;
        count -= 8;
      }
      bits &= (1 << count) - 1;
    }
  }
  return out;
}

/** Turns each 5 bytes back into 4; throws on a five-bit code the table doesn't hold. */
export function decodeGcr(bytes) {
  if (bytes.length % 5 !== 0) throw new Error(`decodeGcr takes a multiple of 5 bytes, not ${bytes.length}`);
  const nybbles = [];
  let bits = 0;
  let count = 0;
  for (const byte of bytes) {
    bits = (bits << 8) | byte;
    count += 8;
    while (count >= 5) {
      const code = (bits >> (count - 5)) & 0x1f;
      const nybble = CODES.indexOf(code);
      if (nybble < 0) throw new Error(`group code ${code.toString(2).padStart(5, '0')} is not in the table`);
      nybbles.push(nybble);
      count -= 5;
    }
    bits &= (1 << count) - 1;
  }
  const out = new Uint8Array(nybbles.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = (nybbles[2 * i] << 4) | nybbles[2 * i + 1];
  return out;
}

/** A disk image's 35 tracks as rings of group-coded bytes, index 0 for track 1. */
export function diskFromD64(bytes) {
  const offsets = [];
  let sectors = 0;
  for (let track = 1; track <= TRACKS; track += 1) {
    offsets.push(sectors);
    sectors += sectorsOnTrack(track);
  }
  const directory = (offsets[17] + 0) * SECTOR_SIZE;
  const id1 = bytes[directory + 0xa2];
  const id2 = bytes[directory + 0xa3];
  return offsets.map((first, index) => {
    const track = index + 1;
    const parts = [];
    for (let sector = 0; sector < sectorsOnTrack(track); sector += 1) {
      const at = (first + sector) * SECTOR_SIZE;
      const data = bytes.subarray(at, at + SECTOR_SIZE);
      const header = Uint8Array.of(0x08, sector ^ track ^ id2 ^ id1, sector, track, id2, id1, 0x0f, 0x0f);
      const block = new Uint8Array(4 + SECTOR_SIZE);
      block[0] = 0x07;
      block.set(data, 1);
      block[257] = data.reduce((sum, byte) => sum ^ byte, 0);
      parts.push(
        new Uint8Array(SYNC_LENGTH).fill(0xff), encodeGcr(header), new Uint8Array(GAP_AFTER_HEADER).fill(0x55),
        new Uint8Array(SYNC_LENGTH).fill(0xff), encodeGcr(block), new Uint8Array(GAP_AFTER_DATA).fill(0x55),
      );
    }
    const ring = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let position = 0;
    for (const part of parts) {
      ring.set(part, position);
      position += part.length;
    }
    return ring;
  });
}
