// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Ports Microsoft's BASIC for the 6502 (m6502.asm, MACRO-10 syntax, MIT, Copyright (c) Microsoft Corporation) to
// 64tass source, in the configuration Microsoft built for Commodore (REALIO=3). The port is mechanical: it keeps or
// drops each IFE/IFN block by the switches the source itself sets, then rewrites every line, one for one, with its
// label, its operands and its comment. It knows nothing about the Commodore 64: roms/basic/basic.asm starts as this
// tool's output, and every later change to that file is the project's own (docs/designs/own-roms.md).
//
// The method, flatten the conditionals first and translate line by line after, follows src/flatten.py and
// src/translate.py of Pascuals-BASIC (MIT, Copyright (c) 2026 Proyecto ROMs libres C64).
//
// Usage:
//   node tools/basic-port.mjs <m6502.asm> <out.asm>    writes the 64tass source and prints what it kept and dropped

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The switch that picks Commodore's configuration, forced whatever the source assigns it.
const FORCED = new Map([['REALIO', 3]]);

// MACRO-10 keeps six characters of a symbol; 64tass has no "$" or "." in names.
export function ident(name) {
  return name.toUpperCase().slice(0, 6).replace(/\$/g, 'S_').replace(/\./g, '_');
}

const ASSIGN = /^\s*([A-Za-z$.][A-Za-z0-9$.]*)\s*==?\s*([^;\n]+)/;
const CONDITIONAL = /\bIF(E|N|1|2|NDEF|DIF)\b[ \t]*,?[ \t]*([^,<\n]*)?,?[ \t]*</gi;

// The one conditional whose expression nests <> inside its own test: it asks whether the input buffer crosses a
// page, which it doesn't at BUF=$0200, so its body stays.
const BUFFER_PAGE_TEST = /IFN\t<<BUF\+BUFLEN>\/256>-<<BUF-1>\/256>,<\n\tDEC\tTXTPTR\+1>/;

function matching(text, start) {
  let depth = 1;
  for (let i = start; i < text.length; i += 1) {
    if (text[i] === '<') {
      depth += 1;
    } else if (text[i] === '>') {
      depth -= 1;
      if (depth === 0) {
        return i;
      }
    }
  }
  throw new Error(`a conditional block opened at offset ${start} never closes`);
}

// Keeps the body of each IFE/IFN block whose test holds for REALIO=3 and drops the others, tracking every symbol
// the source assigns on the way. Returns { text, kept, dropped, unresolved }.
export function flatten(source) {
  let text = source.replace(/\r\n/g, '\n').replace(BUFFER_PAGE_TEST, '\tDEC\tTXTPTR+1');
  const symbols = new Map(FORCED);

  const evaluate = (expression) => {
    let e = expression.trim();
    e = e.replace(/\^O([0-7]+)/g, (_, digits) => String(parseInt(digits, 8)));
    e = e.replace(/\^D(\d+)/g, '$1');
    e = e.replace(/</g, '(').replace(/>/g, ')').replace(/!/g, '|');
    e = e.replace(/[A-Za-z$.][A-Za-z0-9$.]*/g, (name) => {
      const value = symbols.get(name.toUpperCase().slice(0, 6));
      return value === undefined ? name : String(value);
    });
    if (!/^[\d()+\-*/&| ]+$/.test(e)) {
      return null;
    }
    try {
      return Math.trunc(Function(`"use strict";return (${e});`)());
    } catch {
      return null;
    }
  };
  const track = (line) => {
    const match = ASSIGN.exec(line);
    if (!match) {
      return;
    }
    const name = match[1].toUpperCase().slice(0, 6);
    if (FORCED.has(name)) {
      return;
    }
    const value = evaluate(match[2]);
    if (value !== null) {
      symbols.set(name, value);
    }
  };

  let flat = '';
  let position = 0;
  let kept = 0;
  let dropped = 0;
  const unresolved = [];
  for (;;) {
    CONDITIONAL.lastIndex = position;
    const match = CONDITIONAL.exec(text);
    if (!match) {
      const tail = text.slice(position);
      tail.split('\n').forEach(track);
      flat += tail;
      break;
    }
    const before = text.slice(position, match.index);
    before.split('\n').forEach(track);
    flat += before;
    const kind = match[1].toUpperCase();
    const test = (match[2] ?? '').trim();
    const bodyStart = match.index + match[0].length;
    const bodyEnd = matching(text, bodyStart);
    const body = text.slice(bodyStart, bodyEnd);
    if (kind === '1') {
      // Pass one only: listing control.
      position = bodyEnd + 1;
    } else if (kind === '2') {
      text = text.slice(0, match.index) + body + text.slice(bodyEnd + 1);
      position = match.index;
    } else if (kind === 'NDEF' || kind === 'DIF') {
      // Only inside a DEFINE the translator drops, and around the END line.
      unresolved.push(`IF${kind} ${test}`);
      position = bodyEnd + 1;
    } else {
      const value = evaluate(test);
      if (value === null) {
        throw new Error(`can't evaluate the conditional IF${kind} ${test}`);
      }
      if (kind === 'E' ? value === 0 : value !== 0) {
        text = text.slice(0, match.index) + body + text.slice(bodyEnd + 1);
        position = match.index;
        kept += 1;
      } else {
        position = bodyEnd + 1;
        dropped += 1;
      }
    }
  }
  return { text: flat, kept, dropped, unresolved };
}

// The DEFINEs of the source's "SWITCHES,MACROS" page, which roms/basic/macros.asm holds as 64tass macros.
const MACROS = new Set(`LDAI LDXI LDYI CMPI CPXI CPYI ADCI SBCI ANDI ORAI EORI LDADY STADY ADCDY SBCDY CMPDY ORADY
EORDY ANDDY JMPD LDWD STWD LDWDI LDWX STWX LDWXI LDXY STXY LDXYI PSHWD PULWD CLR COM INCW JEQ JNE BCCA BCSA BEQA BNEA
BMIA BPLA BVCA BVSA SKIP1 SKIP2 ADR DT DC DCI DCE ACRLF SYNCHK`.split(/\s+/));
const OPCODES = new Set(`ADC AND ASL BCC BCS BEQ BIT BMI BNE BPL BRK BVC BVS CLC CLD CLI CLV CMP CPX CPY DEC DEX DEY
EOR INC INX INY JMP JSR LDA LDX LDY LSR NOP ORA PHA PHP PLA PLP ROL ROR RTI RTS SBC SEC SED SEI STA STX STY TAX TAY TSX
TXA TXS TYA`.split(/\s+/));
const LISTING_CONTROL = /^(TITLE|SUBTTL|SEARCH|SALL|PAGE|XLIST|LIST|PRINTX|NLIST|PURGE|\.X?CREF|END)(?!:)\b/;

function splitComment(line) {
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '"') {
      quoted = !quoted;
    } else if (line[i] === ';' && !quoted) {
      return [line.slice(0, i), line.slice(i)];
    }
  }
  return [line, ''];
}

function format(label, code, comment) {
  const left = label ? `${label} `.padEnd(8) : '        ';
  return `${left}${code}${comment ? ` ${comment}` : ''}`.trimEnd();
}

// Rewrites flattened MACRO-10 source as 64tass source. Returns { text, warnings }: a warning names a line the
// translator left as a comment because it has no rule for it.
export function translate(flat) {
  const lines = flat.split('\n');
  const assigned = new Map();
  for (const line of lines) {
    const match = ASSIGN.exec(line);
    if (match) {
      assigned.set(ident(match[1]), (assigned.get(ident(match[1])) ?? 0) + 1);
    }
  }

  let radix = 10;
  const expression = (text) => {
    const literals = [];
    let e = text.replace(/"(.)"/g, (_, character) => {
      literals.push(character.charCodeAt(0));
      return `\u0001${literals.length - 1}\u0001`;
    });
    // A number with a radix of its own is kept from the octal reading below.
    const keep = (value) => {
      literals.push(value);
      return `\u0001${literals.length - 1}\u0001`;
    };
    e = e.replace(/\^O([0-7]+)/g, (_, digits) => keep(parseInt(digits, 8)));
    e = e.replace(/\^D(\d+)/g, (_, digits) => keep(Number(digits)));
    if (radix === 8) {
      e = e.replace(/(?<![\w$#.\u0001])\d+\b(?!\u0001)/g, (digits) => (
        /[89]/.test(digits) ? digits : String(parseInt(digits, 8))));
    }
    e = e.replace(/</g, '(').replace(/>/g, ')').replace(/!/g, '|');
    // "." alone is the location counter.
    e = e.replace(/(?<![\w)])\.(?=\+|-|\s|\)|$)/g, '*');
    e = e.replace(/[A-Za-z$.][A-Za-z0-9$.]*/g, (name) => ident(name));
    return e.replace(/\u0001(\d+)\u0001/g, (_, index) => String(literals[Number(index)]));
  };

  const out = [
    '; Ported from m6502.asm, Microsoft BASIC for 6502 Microprocessor, Version 1.1 (MIT License,',
    '; Copyright (c) Microsoft Corporation), by tools/basic-port.mjs: Commodore configuration (REALIO=3).',
    '',
    '        .cpu "6502"',
    '        .include "macros.asm"',
    '',
  ];
  const warnings = [];
  let origins = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].replace(/\f/g, '');
    let line = raw.trimEnd();
    const bare = line.trim();
    let match = /^COMMENT\s+(\S)/.exec(bare);
    if (match) {
      const delimiter = match[1];
      i += 1;
      while (i < lines.length && !lines[i].includes(delimiter)) {
        out.push(`; ${lines[i].replace(/\f/g, '')}`.trimEnd());
        i += 1;
      }
      continue;
    }
    if (/^DEFINE\b/.test(bare)) {
      let depth = 0;
      let opened = false;
      for (; i < lines.length; i += 1) {
        for (const character of lines[i]) {
          if (character === '<') {
            depth += 1;
            opened = true;
          } else if (character === '>') {
            depth -= 1;
          }
        }
        if (opened && depth <= 0) {
          break;
        }
      }
      continue;
    }
    if (!bare) {
      out.push('');
      continue;
    }
    match = /^RADIX\s+(\d+)/.exec(bare);
    if (match) {
      radix = Number(match[1]);
      out.push(`; RADIX ${radix}`);
      continue;
    }
    if (LISTING_CONTROL.test(bare)) {
      out.push(`; ${bare}`);
      continue;
    }
    line = line.replace(/^([A-Za-z$._][A-Za-z0-9$._]*):!/, '$1:').replace(/^([A-Za-z$.][A-Za-z0-9$.]*)::/, '$1:');
    const [code, comment] = splitComment(line);
    if (!code.trim()) {
      out.push(line);
      continue;
    }
    match = /^\s*ORG\s+(.*)$/.exec(code);
    if (match) {
      // Three origins: page zero, page one, and the ROM.
      const destination = expression(match[1].trim());
      if (origins === 0) {
        out.push(`        .virtual ${destination}`);
      } else if (origins === 1) {
        out.push('        .endv', `        .virtual ${destination}`);
      } else {
        out.push('        .endv', `        * = ${destination}`);
      }
      origins += 1;
      continue;
    }
    match = /^\s*([A-Za-z$._][A-Za-z0-9$._]*):\s*$/.exec(code);
    if (match) {
      out.push(format(ident(match[1]), '', comment));
      continue;
    }
    match = ASSIGN.exec(code);
    if (match) {
      const name = ident(match[1]);
      const operator = (assigned.get(name) ?? 0) > 1 ? ':=' : '=';
      out.push(`${name} ${operator} ${expression(match[2].trim())}${comment ? ` ${comment}` : ''}`.trimEnd());
      continue;
    }
    // Bare data: a number, an expression in <> or a quoted character.
    match = /^(\s*[A-Za-z$._][A-Za-z0-9$._]*:)?\s*([-\d^<("][^;]*)$/.exec(code);
    if (match && !/^\s*[A-Za-z]/.test(match[2])) {
      const label = match[1] ? ident(match[1].trim().slice(0, -1)) : '';
      out.push(format(label, `.byte ${expression(match[2].trim().replace(/,$/, ''))}`, comment));
      continue;
    }
    match = /^([A-Za-z$._][A-Za-z0-9$._]*:)?\s*([A-Za-z][A-Za-z0-9]*)\s*("[^"]*")?\s*(.*)$/.exec(code);
    if (!match) {
      warnings.push(`${i + 1}: ${raw}`);
      out.push(`; ?? ${raw}`);
      continue;
    }
    const label = match[1] ? ident(match[1].slice(0, -1)) : '';
    const mnemonic = match[2].toUpperCase();
    const string = match[3] ?? '';
    let rest = (match[4] ?? '').trim();
    if (mnemonic === 'BLOCK') {
      out.push(format(label, `.fill ${expression(rest)}`, comment));
    } else if (mnemonic === 'EXP') {
      out.push(format(label, `.byte ${expression(string || rest)}`, comment));
    } else if (mnemonic === 'XWD') {
      // A word of two halves: on the 6502 only the right half's low byte is assembled.
      out.push(format(label, `.byte ${expression(rest.split(',').pop().trim())}`, comment));
    } else if (mnemonic === 'REPEAT') {
      const repeat = /([^,]+),\s*<(.*)>/.exec(rest);
      out.push(format(label, `.rept ${expression(repeat[1])}`, ''), `        ${repeat[2].trim().toLowerCase()}`,
        '        .endrept');
    } else if (['DT', 'DC', 'DCI', 'DCE'].includes(mnemonic) && string) {
      out.push(format(label, `#${mnemonic} ${string}`, comment));
    } else {
      if (string) {
        rest = `${string} ${rest}`.trim();
      }
      rest = rest.replace(/,$/, '').trim();
      if (MACROS.has(mnemonic)) {
        out.push(format(label, `#${mnemonic} ${expression(rest)}`.trimEnd(), comment));
      } else if (OPCODES.has(mnemonic)) {
        // 64tass, case-sensitive, wants its register names in lower case.
        const operand = expression(rest).replace(/,\s*([XY])$/, (_, register) => `,${register.toLowerCase()}`)
          .replace(/^A$/, 'a');
        out.push(format(label, `${mnemonic.toLowerCase()} ${operand}`.trimEnd(), comment));
      } else if (!rest) {
        // A symbol alone on a line is a byte of data.
        out.push(format(label, `.byte ${ident(match[2])}`, comment));
      } else {
        warnings.push(`${i + 1}: ${raw}`);
        out.push(`; ?? ${raw}`);
      }
    }
  }
  return { text: `${out.join('\n').replace(/\n+$/, '')}\n`, warnings };
}

// Ports the whole source. Returns { text, kept, dropped, unresolved, warnings }.
export function port(source) {
  const flat = flatten(source);
  const translated = translate(flat.text);
  return { ...flat, text: translated.text, warnings: translated.warnings };
}

function main(argv) {
  if (argv.length !== 2) {
    console.error('Usage: node tools/basic-port.mjs <m6502.asm> <out.asm>');
    return 1;
  }
  const result = port(readFileSync(argv[0], 'latin1'));
  writeFileSync(argv[1], result.text);
  console.log(`${argv[1]}: ${result.text.split('\n').length - 1} lines; conditionals kept ${result.kept}, ` +
    `dropped ${result.dropped}, left out ${result.unresolved.length} (${result.unresolved.join('; ')})`);
  for (const warning of result.warnings) {
    console.error(`no rule for line ${warning}`);
  }
  return result.warnings.length > 0 ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
