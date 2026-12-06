// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests BASIC's tokens against the game's tokenizer (tools/basic-tokenize.mjs): the ROM's reserved words are the
// tokenizer's keywords, and the game's listings, typed on the test machine, crunch to the bytes the tokenizer writes.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KEYWORDS, tokenize } from './basic-tokenize.mjs';
import { booted, label } from './c64sim/rig.mjs';

const ROOT = new URL('../', import.meta.url);

// The lines of a tokenized program as { number, bytes }.
function programLines(prg) {
  const lines = [];
  let offset = 2;
  while (prg[offset] !== 0 || prg[offset + 1] !== 0) {
    const number = prg[offset + 2] | (prg[offset + 3] << 8);
    const start = offset + 4;
    let end = start;
    while (prg[end] !== 0) end += 1;
    lines.push({ number, bytes: prg.subarray(start, end) });
    offset = end + 1;
  }
  return lines;
}

// The bytes a person types for a line: no space follows the number, so no line is longer than 79 characters.
function typed(line) {
  const out = [...String(line.number)].map((digit) => digit.charCodeAt(0));
  let quoted = false;
  for (const byte of line.bytes) {
    if (byte === 0x22) quoted = !quoted;
    if (!quoted && byte >= 0x80 && byte <= 0xcb) {
      for (const letter of KEYWORDS[byte - 0x80].toUpperCase()) out.push(letter.charCodeAt(0));
    } else {
      out.push(byte);
    }
  }
  return out;
}

// Puts bytes into the keyboard buffer as they are, ten at a time.
function typeBytes(m, bytes) {
  const { ram } = m.c64;
  for (let i = 0; i < bytes.length; i += 10) {
    const batch = bytes.slice(i, i + 10);
    ram.set(batch, 0x0277);
    ram[0xc6] = batch.length;
    m.runUntil(() => ram[0xc6] === 0, 5000000);
  }
}

// The program without its load address, with the bytes inside quotes as the screen returns them.
function expected(prg) {
  const out = Uint8Array.from(prg.subarray(2));
  for (const line of programLines(prg)) {
    const start = line.bytes.byteOffset - prg.byteOffset - 2;
    let quoted = false;
    line.bytes.forEach((byte, i) => {
      if (byte === 0x22) {
        quoted = !quoted;
        return;
      }
      if (!quoted) return;
      if (byte >= 0x60 && byte <= 0x7f) out[start + i] = byte + 0x60;
      else if (byte >= 0xe0 && byte <= 0xfe) out[start + i] = byte - 0x40;
    });
  }
  return out;
}

test('the reserved words are the tokenizer\'s keywords', () => {
  const rom = readFileSync(new URL('artifacts/roms/basic.rom', ROOT));
  const words = [];
  let offset = label('RESLST') - 0xa000;
  while (rom[offset] !== 0) {
    let word = '';
    for (;;) {
      const byte = rom[offset++];
      word += String.fromCharCode(byte & 0x7f);
      if (byte & 0x80) break;
    }
    words.push(word);
  }
  assert.equal(words.length, 76);
  assert.deepEqual(words, KEYWORDS.map((keyword) => keyword.toUpperCase()));
});

for (const [name, path] of [
  ['the menu', 'src/v1/menu/menu.bas'],
  ['the game', 'src/v1/basic/tankwars.bas'],
]) {
  test(`${name}'s listing typed in crunches to the tokenizer's bytes`, () => {
    const m = booted();
    const { ram } = m.c64;
    const prg = tokenize(readFileSync(new URL(path, ROOT), 'utf8'));
    for (const line of programLines(prg)) typeBytes(m, [...typed(line), 13]);
    m.run(500000);
    const end = ram[0x2d] | (ram[0x2e] << 8);
    assert.equal(end - 0x0801, prg.length - 2);
    assert.deepEqual(Buffer.from(ram.subarray(0x0801, end)), Buffer.from(expected(prg)));
  });
}

test('a line of 80 characters is entered with cursor left and RETURN', () => {
  const m = booted();
  const { ram } = m.c64;
  const text = '430 GET K$:FB=-((J AND 16)>0):IF K$=CHR$(13) OR K$=" " OR (FB AND PF=0) THEN 600';
  assert.equal(text.length, 80);
  m.type(text);
  m.type('\x9d\r');
  m.run(500000);
  const end = ram[0x2d] | (ram[0x2e] << 8);
  const listing = '430 get k$:fb=-((j and 16)>0):if k$=chr$(13) or k$=" " or (fb and pf=0) then 600\n';
  const prg = tokenize(listing);
  assert.equal(prg.length - 2, 68);
  assert.deepEqual(Buffer.from(ram.subarray(0x0801, end)), Buffer.from(prg.subarray(2)));
});

test('LIST shows the typed lines', () => {
  const m = booted();
  for (const line of ['10 PRINT"A"', '20 GOTO10', '30 END']) m.type(`${line}\r`);
  m.type('\x93LIST\r');
  m.waitForText('READY.', 5000000);
  const rows = m.screenText().split('\n').slice(0, 6);
  assert.deepEqual(rows, ['LIST', '', '10 PRINT"A"', '20 GOTO10', '30 END', 'READY.']);
});
