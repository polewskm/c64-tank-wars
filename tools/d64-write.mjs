// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Writes a 1541 disk image (.d64, 35 tracks) holding program files, and reads one back.
//
// Usage: node tools/d64-write.mjs <out.d64> <disk name> <id> <NAME=file.prg>...
//
// Each NAME=file pair adds a PRG file named NAME (upper-cased, at most 16 characters) with the file's bytes, load
// address included, in the order given, so the first one is what LOAD"*",8 loads. Files are laid out the way a 1541
// lays them out: the track nearest the directory first, every tenth sector.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TRACKS = 35;
const DIRECTORY_TRACK = 18;
const SECTOR_SIZE = 256;
const DATA_PER_SECTOR = 254;
const INTERLEAVE = 10;
const DIRECTORY_INTERLEAVE = 3;
const ENTRIES_PER_SECTOR = 8;
const PRG = 0x82;
const PAD = 0xa0;

export function sectorsOnTrack(track) {
  if (track <= 17) return 21;
  if (track <= 24) return 19;
  if (track <= 30) return 18;
  return 17;
}

function sectorOffset(track, sector) {
  let offset = 0;
  for (let t = 1; t < track; t += 1) {
    offset += sectorsOnTrack(t);
  }
  return (offset + sector) * SECTOR_SIZE;
}

export const IMAGE_SIZE = sectorOffset(TRACKS + 1, 0);

// ASCII to PETSCII for names: letters upper case, the rest as it is.
function petsciiName(text, length) {
  const bytes = new Uint8Array(length).fill(PAD);
  const upper = text.toUpperCase();
  if (upper.length > length) {
    throw new Error(`"${text}" is longer than ${length} characters`);
  }
  for (let i = 0; i < upper.length; i += 1) {
    const code = upper.charCodeAt(i);
    if (code < 0x20 || code > 0x5f) {
      throw new Error(`"${text}" has a character a disk name can't hold`);
    }
    bytes[i] = code;
  }
  return bytes;
}

class Allocator {
  constructor() {
    this.used = Array.from({ length: TRACKS + 1 }, (_, t) => new Array(t === 0 ? 0 : sectorsOnTrack(t)).fill(false));
    // Tracks a file is placed on, nearest the directory first: 17, 19, 16, 20, ...
    this.order = [];
    for (let d = 1; d < TRACKS; d += 1) {
      if (DIRECTORY_TRACK - d >= 1) this.order.push(DIRECTORY_TRACK - d);
      if (DIRECTORY_TRACK + d <= TRACKS) this.order.push(DIRECTORY_TRACK + d);
    }
  }

  take(track, sector) {
    this.used[track][sector] = true;
    return [track, sector];
  }

  // The next free sector on track, interleave sectors after `from`, or null.
  nextOnTrack(track, from, interleave) {
    const count = sectorsOnTrack(track);
    for (let step = 0; step < count; step += 1) {
      const sector = (from + interleave + step) % count;
      if (!this.used[track][sector]) {
        return this.take(track, sector);
      }
    }
    return null;
  }

  // The sector after [track, sector] in a file's chain, moving outwards from the directory when a track fills.
  nextForFile(previous) {
    if (previous) {
      const onTrack = this.nextOnTrack(previous[0], previous[1], INTERLEAVE);
      if (onTrack) return onTrack;
    }
    for (const track of this.order) {
      const sector = this.nextOnTrack(track, previous && previous[0] === track ? previous[1] : -INTERLEAVE, INTERLEAVE);
      if (sector) return sector;
    }
    throw new Error('the disk is full');
  }

  free(track) {
    return this.used[track].filter((u) => !u).length;
  }
}

// Builds a .d64 image; files is [{ name, data }] with data a Uint8Array starting with the load address.
export function writeD64({ name, id, files }) {
  const image = new Uint8Array(IMAGE_SIZE);
  const alloc = new Allocator();
  const bam = alloc.take(DIRECTORY_TRACK, 0);
  const directory = [alloc.take(DIRECTORY_TRACK, 1)];
  const entries = [];

  for (const file of files) {
    if (file.data.length < 2) {
      throw new Error(`${file.name}: a program needs at least its load address`);
    }
    const chunks = Math.max(1, Math.ceil(file.data.length / DATA_PER_SECTOR));
    const chain = [];
    for (let i = 0; i < chunks; i += 1) {
      chain.push(alloc.nextForFile(chain.at(-1)));
    }
    chain.forEach(([track, sector], i) => {
      const at = sectorOffset(track, sector);
      const part = file.data.subarray(i * DATA_PER_SECTOR, (i + 1) * DATA_PER_SECTOR);
      if (i + 1 < chain.length) {
        image[at] = chain[i + 1][0];
        image[at + 1] = chain[i + 1][1];
      } else {
        image[at] = 0;
        image[at + 1] = part.length + 1;
      }
      image.set(part, at + 2);
    });
    entries.push({ name: petsciiName(file.name, 16), start: chain[0], blocks: chain.length });
  }

  // Directory sectors: eight 32-byte entries each, chained on track 18.
  while (directory.length * ENTRIES_PER_SECTOR < entries.length) {
    const next = alloc.nextOnTrack(DIRECTORY_TRACK, directory.at(-1)[1], DIRECTORY_INTERLEAVE);
    if (!next) throw new Error('the directory is full');
    directory.push(next);
  }
  directory.forEach(([track, sector], d) => {
    const at = sectorOffset(track, sector);
    if (d + 1 < directory.length) {
      image[at] = directory[d + 1][0];
      image[at + 1] = directory[d + 1][1];
    } else {
      image[at] = 0;
      image[at + 1] = 0xff;
    }
    entries.slice(d * ENTRIES_PER_SECTOR, (d + 1) * ENTRIES_PER_SECTOR).forEach((entry, e) => {
      const base = at + e * 32;
      image[base + 2] = PRG;
      image[base + 3] = entry.start[0];
      image[base + 4] = entry.start[1];
      image.set(entry.name, base + 5);
      image[base + 30] = entry.blocks & 0xff;
      image[base + 31] = entry.blocks >> 8;
    });
  });

  // The BAM: where the directory starts, the DOS version, each track's free sectors, the disk's name and id.
  const at = sectorOffset(...bam);
  image[at] = DIRECTORY_TRACK;
  image[at + 1] = 1;
  image[at + 2] = 0x41;
  for (let track = 1; track <= TRACKS; track += 1) {
    const entry = at + 4 * track;
    image[entry] = alloc.free(track);
    alloc.used[track].forEach((used, sector) => {
      if (!used) image[entry + 1 + (sector >> 3)] |= 1 << (sector & 7);
    });
  }
  image.set(petsciiName(name, 16), at + 0x90);
  image.fill(PAD, at + 0xa0, at + 0xab);
  image.set(petsciiName(id, 2), at + 0xa2);
  image[at + 0xa5] = 0x32;
  image[at + 0xa6] = 0x41;
  return image;
}

// Reads a .d64 image back: { name, id, freeBlocks, files: [{ name, type, blocks, data }] }.
export function readD64(image) {
  if (image.length !== IMAGE_SIZE) {
    throw new Error(`a 35-track image is ${IMAGE_SIZE} bytes, not ${image.length}`);
  }
  const text = (bytes) => String.fromCharCode(...bytes.filter((b) => b !== PAD));
  const bam = sectorOffset(DIRECTORY_TRACK, 0);
  let freeBlocks = 0;
  for (let track = 1; track <= TRACKS; track += 1) {
    if (track !== DIRECTORY_TRACK) freeBlocks += image[bam + 4 * track];
  }
  const files = [];
  let [track, sector] = [image[bam], image[bam + 1]];
  const seen = new Set();
  while (track !== 0) {
    const key = `${track}/${sector}`;
    if (seen.has(key)) throw new Error(`the directory loops at ${key}`);
    seen.add(key);
    const at = sectorOffset(track, sector);
    for (let e = 0; e < ENTRIES_PER_SECTOR; e += 1) {
      const base = at + e * 32;
      if (image[base + 2] === 0) continue;
      files.push({
        name: text(image.subarray(base + 5, base + 21)),
        type: image[base + 2],
        blocks: image[base + 30] | (image[base + 31] << 8),
        data: readChain(image, image[base + 3], image[base + 4]),
      });
    }
    [track, sector] = [image[at], image[at + 1]];
  }
  return {
    name: text(image.subarray(bam + 0x90, bam + 0xa0)),
    id: text(image.subarray(bam + 0xa2, bam + 0xa4)),
    freeBlocks,
    files,
  };
}

function readChain(image, track, sector) {
  const parts = [];
  const seen = new Set();
  while (true) {
    const key = `${track}/${sector}`;
    if (seen.has(key)) throw new Error(`a file's chain loops at ${key}`);
    seen.add(key);
    const at = sectorOffset(track, sector);
    if (image[at] === 0) {
      parts.push(image.subarray(at + 2, at + image[at + 1] + 1));
      break;
    }
    parts.push(image.subarray(at + 2, at + SECTOR_SIZE));
    [track, sector] = [image[at], image[at + 1]];
  }
  const data = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.length;
  }
  return data;
}

function main(argv) {
  if (argv.length < 4) {
    console.error('Usage: node tools/d64-write.mjs <out.d64> <disk name> <id> <NAME=file.prg>...');
    return 2;
  }
  const [output, name, id, ...pairs] = argv;
  const files = pairs.map((pair) => {
    const eq = pair.indexOf('=');
    if (eq <= 0) throw new Error(`"${pair}" isn't NAME=file`);
    return { name: pair.slice(0, eq), data: readFileSync(pair.slice(eq + 1)) };
  });
  const image = writeD64({ name, id, files });
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, image);
  console.log(`${output}: ${files.length} files, ${readD64(image).freeBlocks} blocks free`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
