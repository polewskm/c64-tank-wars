// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Builds the character ROM (4096 bytes: two sets of 256 characters of 8 by 8 pixels) from the drawings in
// roms/chargen/glyphs.txt, as docs/designs/own-roms/chargen.md specifies.
//
// Usage: node tools/chargen-build.mjs <glyphs.txt> <chargen.rom>
//
// A character is a header line `= <set> <code> <name>` and eight rows of `.` and `#`. Set 1 is bytes 0 to 2047, set 2
// bytes 2048 to 4095. Codes 80 to FF of each set are codes 00 to 7F with every pixel flipped. The graphics of set 1
// that are plain shapes (lines, quadrants, checkerboards) are generated here; the others are drawn in the file.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export class ChargenError extends Error {}

// A shape is a test on the pixel at row r and column c, both 0 to 7.
const rows = (a, b) => (r) => r >= a && r <= b;
const cols = (a, b) => (r, c) => c >= a && c <= b;
const H = (a, b = a) => (r) => r >= a && r <= b;
const V = (a, b = a) => (r, c) => c >= a && c <= b;
const and = (shape, limit) => (r, c) => shape(r, c) && limit(r, c);
const add = (...shapes) => (r, c) => shapes.some((shape) => shape(r, c));
const fromColumn = (shape, column) => and(shape, (r, c) => c >= column);
const toColumn = (shape, column) => and(shape, (r, c) => c <= column);
const fromRow = (shape, row) => and(shape, (r) => r >= row);
const toRow = (shape, row) => and(shape, (r) => r <= row);
const checker = (shape = () => true) => and(shape, (r, c) => (r + c) % 2 === 0);
const quadrant = (top, left) => (r, c) => (r < 4) === top && (c < 4) === left;

// The generated characters of set 1, by code. The codes of the others in 40 to 7F are drawn in the file.
const GENERATED = new Map([
  [0x40, H(3, 4)], [0x42, V(4)], [0x43, H(2)], [0x44, H(1)], [0x45, H(0)], [0x46, H(5)], [0x47, V(2)], [0x48, V(1)],
  [0x4C, add(H(7), V(0))], [0x4F, add(H(0), V(0))],
  [0x50, add(H(0), V(7))], [0x52, H(6)], [0x54, V(0)], [0x59, V(6)],
  [0x5B, add(H(3, 4), V(3, 4))], [0x5C, checker(cols(0, 3))], [0x5D, V(3, 4)],
  [0x60, () => false], [0x61, V(0, 3)], [0x62, H(4, 7)], [0x63, H(0)], [0x64, H(7)], [0x65, V(0)], [0x66, checker()],
  [0x67, V(7)], [0x68, checker(rows(4, 7))], [0x6A, V(6, 7)],
  [0x6B, add(V(3, 4), fromColumn(H(3, 4), 3))], [0x6C, quadrant(false, false)],
  [0x6D, add(fromColumn(H(3, 4), 3), toRow(V(3, 4), 4))], [0x6E, add(toColumn(H(3, 4), 4), fromRow(V(3, 4), 3))],
  [0x6F, H(6, 7)],
  [0x70, add(fromColumn(H(3, 4), 3), fromRow(V(3, 4), 3))], [0x71, add(H(3, 4), toRow(V(3, 4), 4))],
  [0x72, add(H(3, 4), fromRow(V(3, 4), 3))], [0x73, add(V(3, 4), toColumn(H(3, 4), 4))],
  [0x74, V(0, 1)], [0x75, V(0, 2)], [0x76, V(5, 7)], [0x77, H(0, 1)], [0x78, H(0, 2)], [0x79, H(5, 7)],
  [0x7A, add(H(7), V(7))], [0x7B, quadrant(false, true)], [0x7C, quadrant(true, false)],
  [0x7D, add(toColumn(H(3, 4), 4), toRow(V(3, 4), 4))], [0x7E, quadrant(true, true)],
  [0x7F, add(quadrant(true, true), quadrant(false, false))],
]);

const render = (shape) => {
  const bytes = [];
  for (let r = 0; r < 8; r++) {
    let byte = 0;
    for (let c = 0; c < 8; c++) {
      if (shape(r, c)) byte |= 0x80 >> c;
    }
    bytes.push(byte);
  }
  return bytes;
};

const hex = (code) => code.toString(16).toUpperCase().padStart(2, '0');

// Reads the drawings: returns two maps, set number to a map from code to its eight bytes.
function parse(text) {
  const sets = { 1: new Map(), 2: new Map() };
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === '' || line.startsWith(';')) continue;
    const at = `line ${i + 1}`;
    const header = /^= ([12]) ([0-9A-Fa-f]{2})(?: (.+))?$/.exec(line);
    if (!header) throw new ChargenError(`${at}: expected a header "= <set> <code> <name>", found "${line}".`);
    const set = Number(header[1]);
    const code = parseInt(header[2], 16);
    if (code > 0x7f) throw new ChargenError(`${at}: code ${hex(code)} is above 7F; codes 80 to FF are not drawn.`);
    const bytes = [];
    for (let row = 1; row <= 8; row++) {
      const rowLine = lines[i + row];
      if (rowLine === undefined || !/^[.#]{8}$/.test(rowLine)) {
        throw new ChargenError(`line ${i + row + 1}: row ${row} of code ${hex(code)} in set ${set} is not eight "." or ` +
          `"#" characters${rowLine === undefined ? ' (the file ends)' : `: "${rowLine}"`}.`);
      }
      bytes.push(parseInt(rowLine.replaceAll('.', '0').replaceAll('#', '1'), 2));
    }
    if (sets[set].has(code)) throw new ChargenError(`${at}: code ${hex(code)} is drawn twice in set ${set}.`);
    if (set === 1 && GENERATED.has(code)) {
      throw new ChargenError(`${at}: code ${hex(code)} of set 1 is generated and must not be drawn.`);
    }
    if (set === 2 && code >= 0x41 && code <= 0x5a) {
      throw new ChargenError(`${at}: code ${hex(code)} of set 2 is set 1's upper-case letter and must not be drawn.`);
    }
    sets[set].set(code, bytes);
    i += 8;
  }
  return sets;
}

// Returns the 4096 bytes of the character ROM for the text of glyphs.txt, or throws a ChargenError.
export function buildChargen(text) {
  const sets = parse(text);

  const set1 = [];
  for (let code = 0; code < 0x80; code++) {
    const drawn = sets[1].get(code);
    if (drawn) set1.push(drawn);
    else if (GENERATED.has(code)) set1.push(render(GENERATED.get(code)));
    else throw new ChargenError(`code ${hex(code)} of set 1 is neither drawn nor generated.`);
  }

  const set2 = set1.map((bytes) => bytes);
  for (let code = 0x01; code <= 0x1a; code++) {
    if (!sets[2].has(code)) {
      throw new ChargenError(`code ${hex(code)} of set 2, a lower-case letter, is not drawn.`);
    }
    set2[code + 0x40] = set1[code];
  }
  for (const [code, bytes] of sets[2]) set2[code] = bytes;

  const rom = new Uint8Array(4096);
  [set1, set2].forEach((set, index) => {
    set.forEach((bytes, code) => {
      for (let r = 0; r < 8; r++) {
        rom[index * 2048 + code * 8 + r] = bytes[r];
        rom[index * 2048 + (code + 0x80) * 8 + r] = bytes[r] ^ 0xff;
      }
    });
  });
  return rom;
}

function main(argv) {
  if (argv.length !== 2) {
    console.error('Usage: node tools/chargen-build.mjs <glyphs.txt> <chargen.rom>');
    return 2;
  }
  const [input, output] = argv;
  try {
    const rom = buildChargen(readFileSync(input, 'utf8'));
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, rom);
    console.log(`${output}: ${rom.length} bytes`);
    return 0;
  } catch (error) {
    if (error instanceof ChargenError) {
      console.error(`${input}: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
