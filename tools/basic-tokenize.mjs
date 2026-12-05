// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Turns a BASIC V2 listing in petcat's text style into a C64 program file (.prg) that loads at $0801.
//
// Usage: node tools/basic-tokenize.mjs <listing.bas> <program.prg>
//
// The listing has one numbered line per line. Keywords are matched the way the C64's own tokenizer matches them:
// outside strings, at every position, the first keyword in the ROM's table that the text starts with becomes its token,
// so a variable can't contain a keyword. After REM the rest of the line is kept as typed, and after DATA up to the next
// colon outside quotes. Letters outside strings are upper case on the C64; inside strings, REM and DATA a lower-case
// letter is the unshifted letter (a capital on the C64's default screen) and an upper-case letter the shifted one.
// {name} and {$xx} put in a control or graphics character.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// The ROM's keyword table, in its order: token $80 is END.
export const KEYWORDS = [
  'end', 'for', 'next', 'data', 'input#', 'input', 'dim', 'read', 'let', 'goto', 'run', 'if', 'restore', 'gosub',
  'return', 'rem', 'stop', 'on', 'wait', 'load', 'save', 'verify', 'def', 'poke', 'print#', 'print', 'cont', 'list',
  'clr', 'cmd', 'sys', 'open', 'close', 'get', 'new', 'tab(', 'to', 'fn', 'spc(', 'then', 'not', 'step', '+', '-', '*',
  '/', '^', 'and', 'or', '>', '=', '<', 'sgn', 'int', 'abs', 'usr', 'fre', 'pos', 'sqr', 'rnd', 'log', 'exp', 'cos',
  'sin', 'tan', 'atn', 'peek', 'len', 'str$', 'val', 'asc', 'chr$', 'left$', 'right$', 'mid$', 'go',
];

const TOKEN_DATA = 0x83;
const TOKEN_REM = 0x8f;
const TOKEN_PRINT = 0x99;

// petcat's names for the characters a listing can't hold as text, with a few common aliases.
export const CODES = {
  wht: 0x05, white: 0x05, red: 0x1c, grn: 0x1e, green: 0x1e, blu: 0x1f, blue: 0x1f, orng: 0x81, orange: 0x81,
  blk: 0x90, black: 0x90, brn: 0x95, brown: 0x95, lred: 0x96, gry1: 0x97, gry2: 0x98, lgrn: 0x99, lblu: 0x9a,
  gry3: 0x9b, pur: 0x9c, purple: 0x9c, yel: 0x9e, yellow: 0x9e, cyn: 0x9f, cyan: 0x9f,
  clr: 0x93, home: 0x13, down: 0x11, up: 0x91, rght: 0x1d, right: 0x1d, left: 0x9d, rvon: 0x12, rvof: 0x92, del: 0x14,
  inst: 0x94, return: 0x0d, sret: 0x8d, swlc: 0x0e, swuc: 0x8e, bell: 0x07, f1: 0x85, f3: 0x86, f5: 0x87, f7: 0x88,
  f2: 0x89, f4: 0x8a, f6: 0x8b, f8: 0x8c, pound: 0x5c, pi: 0xff, 'shift-space': 0xa0, space: 0x20,
};

const MAX_LINE_NUMBER = 63999;
const MAX_LIST_LENGTH = 80;

export class ListingError extends Error {
  constructor(lineIndex, message) {
    super(`line ${lineIndex + 1}: ${message}`);
    this.name = 'ListingError';
  }
}

// Reads the {code} that starts at text[i]; returns [byte, index after it].
function readCode(text, i, lineIndex) {
  const end = text.indexOf('}', i);
  if (end < 0) {
    throw new ListingError(lineIndex, `unclosed "{" at column ${i + 1}`);
  }
  const name = text.slice(i + 1, end).trim().toLowerCase();
  if (/^\$[0-9a-f]{1,2}$/.test(name)) {
    return [Number.parseInt(name.slice(1), 16), end + 1];
  }
  if (Object.hasOwn(CODES, name)) {
    return [CODES[name], end + 1];
  }
  throw new ListingError(lineIndex, `unknown code {${name}}`);
}

// One character as PETSCII. Literal text (strings, REM, DATA) keeps the case distinction; code is upper case.
function petscii(ch, literal, lineIndex) {
  const code = ch.charCodeAt(0);
  if (ch >= 'a' && ch <= 'z') {
    return code - 0x20;
  }
  if (ch >= 'A' && ch <= 'Z') {
    return literal ? code + 0x80 : code;
  }
  if (code >= 0x20 && code <= 0x5f) {
    return code;
  }
  throw new ListingError(lineIndex, `character ${JSON.stringify(ch)} has no PETSCII equivalent; use a {code}`);
}

// Tokenizes the text of one line after its number; returns { bytes, listLength }, where listLength is how many
// characters LIST shows for it.
export function tokenizeLine(text, lineIndex = 0) {
  const bytes = [];
  let listLength = 0;
  let inString = false;
  let mode = 'code'; // 'code', 'rem' (the rest of the line is literal) or 'data' (literal up to an unquoted colon)
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '{') {
      const [byte, next] = readCode(text, i, lineIndex);
      bytes.push(byte);
      listLength += 1;
      i = next;
      continue;
    }
    listLength += 1;
    i += 1;
    if (inString || mode === 'rem') {
      if (ch === '"') {
        inString = false;
      }
      bytes.push(petscii(ch, true, lineIndex));
      continue;
    }
    if (ch === '"') {
      inString = true;
      bytes.push(0x22);
      continue;
    }
    if (mode === 'data') {
      if (ch === ':') {
        mode = 'code';
      }
      bytes.push(petscii(ch, true, lineIndex));
      continue;
    }
    if (ch === '?') {
      bytes.push(TOKEN_PRINT);
      listLength += 'print'.length - 1;
      continue;
    }
    const rest = text.slice(i - 1).toLowerCase();
    const index = KEYWORDS.findIndex((keyword) => rest.startsWith(keyword));
    if (index < 0) {
      bytes.push(petscii(ch, false, lineIndex));
      continue;
    }
    const token = 0x80 + index;
    bytes.push(token);
    listLength += KEYWORDS[index].length - 1;
    i += KEYWORDS[index].length - 1;
    if (token === TOKEN_REM) {
      mode = 'rem';
    } else if (token === TOKEN_DATA) {
      mode = 'data';
    }
  }
  return { bytes, listLength };
}

// Tokenizes a whole listing into the bytes of a .prg, load address first.
export function tokenize(listing, { loadAddress = 0x0801 } = {}) {
  const out = [loadAddress & 0xff, loadAddress >> 8];
  let address = loadAddress;
  let previous = -1;
  const lines = listing.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, lineIndex) => {
    if (raw.trim() === '') {
      return;
    }
    const match = /^\s*(\d+) ?(.*)$/.exec(raw);
    if (!match) {
      throw new ListingError(lineIndex, 'a line must start with its line number');
    }
    const number = Number.parseInt(match[1], 10);
    if (number > MAX_LINE_NUMBER) {
      throw new ListingError(lineIndex, `line number ${number} is above ${MAX_LINE_NUMBER}`);
    }
    if (number <= previous) {
      throw new ListingError(lineIndex, `line number ${number} doesn't follow ${previous}`);
    }
    previous = number;
    const { bytes, listLength } = tokenizeLine(match[2], lineIndex);
    const shown = String(number).length + 1 + listLength;
    if (shown > MAX_LIST_LENGTH) {
      throw new ListingError(lineIndex, `line ${number} lists as ${shown} characters, more than ${MAX_LIST_LENGTH}`);
    }
    const next = address + 4 + bytes.length + 1;
    out.push(next & 0xff, next >> 8, number & 0xff, number >> 8, ...bytes, 0);
    address = next;
  });
  out.push(0, 0);
  return Uint8Array.from(out);
}

function main(argv) {
  if (argv.length !== 2) {
    console.error('Usage: node tools/basic-tokenize.mjs <listing.bas> <program.prg>');
    return 2;
  }
  const [input, output] = argv;
  try {
    const program = tokenize(readFileSync(input, 'utf8'));
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, program);
    console.log(`${output}: ${program.length} bytes`);
    return 0;
  } catch (error) {
    if (error instanceof ListingError) {
      console.error(`${input}: ${error.message}`);
      return 1;
    }
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
