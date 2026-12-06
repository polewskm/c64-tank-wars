// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the test machine's 6502 (tools/c64sim/cpu6502.mjs) on small programs given as byte arrays.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cpu6502, OPCODES } from './c64sim/cpu6502.mjs';

const START = 0x0200;

// A CPU on 64 KB of RAM with `program` at `at` and the reset vector pointing there, reset, with its 7 cycles taken
// off, so a test counts only the instructions it runs.
function machine(program, at = START) {
  const mem = new Uint8Array(0x10000);
  mem.set(program, at);
  mem[0xfffc] = at & 0xff;
  mem[0xfffd] = at >> 8;
  const cpu = new Cpu6502({ read: (address) => mem[address], write: (address, value) => { mem[address] = value; } });
  cpu.reset();
  cpu.cycles = 0;
  return { cpu, mem };
}

// Runs `count` instructions and returns the cycles they took.
function run(cpu, count) {
  const before = cpu.cycles;
  for (let n = 0; n < count; n += 1) cpu.step();
  return cpu.cycles - before;
}

test('the table holds the 151 documented opcodes and no other', () => {
  assert.equal(Array.from(OPCODES).filter(Boolean).length, 151);
  assert.deepEqual(OPCODES[0xa9], { mnemonic: 'LDA', mode: 'imm', cycles: 2 });
});

test('reset loads pc from $FFFC, sets sp to $FD and i, and takes 7 cycles', () => {
  const mem = new Uint8Array(0x10000);
  mem[0xfffc] = 0x34;
  mem[0xfffd] = 0x12;
  const cpu = new Cpu6502({ read: (address) => mem[address], write: (address, value) => { mem[address] = value; } });
  cpu.sp = 0;
  cpu.i = false;
  cpu.reset();
  assert.equal(cpu.pc, 0x1234);
  assert.equal(cpu.sp, 0xfd);
  assert.equal(cpu.i, true);
  assert.equal(cpu.cycles, 7);
});

test('LDA in all eight addressing modes, with the extra cycle for a page crossed', () => {
  const cases = [
    // [name, program, setup, expected cycles]
    ['immediate', [0xa9, 0x11], () => {}, 2],
    ['zero page', [0xa5, 0x10], (m) => { m[0x10] = 0x22; }, 3],
    ['zero page,X', [0xb5, 0x10], (m) => { m[0x13] = 0x33; }, 4],
    ['absolute', [0xad, 0x00, 0x30], (m) => { m[0x3000] = 0x44; }, 4],
    ['absolute,X', [0xbd, 0x00, 0x30], (m) => { m[0x3003] = 0x55; }, 4],
    ['absolute,Y', [0xb9, 0x00, 0x30], (m) => { m[0x3002] = 0x66; }, 4],
    ['(zp,X)', [0xa1, 0x20], (m) => { m[0x23] = 0x00; m[0x24] = 0x31; m[0x3100] = 0x77; }, 6],
    ['(zp),Y', [0xb1, 0x20], (m) => { m[0x20] = 0x00; m[0x21] = 0x32; m[0x3202] = 0x88; }, 5],
  ];
  const expected = [0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88];
  cases.forEach(([name, program, setup, cycles], index) => {
    const { cpu, mem } = machine(program);
    setup(mem);
    cpu.x = 3;
    cpu.y = 2;
    assert.equal(run(cpu, 1), cycles, name);
    assert.equal(cpu.a, expected[index], name);
  });

  const crossX = machine([0xbd, 0xfe, 0x30]);
  crossX.cpu.x = 3;
  crossX.mem[0x3101] = 0x99;
  assert.equal(run(crossX.cpu, 1), 5, 'absolute,X across a page');
  assert.equal(crossX.cpu.a, 0x99);

  const crossY = machine([0xb9, 0xff, 0x30]);
  crossY.cpu.y = 1;
  assert.equal(run(crossY.cpu, 1), 5, 'absolute,Y across a page');

  const crossIndirect = machine([0xb1, 0x20]);
  crossIndirect.mem[0x20] = 0xff;
  crossIndirect.mem[0x21] = 0x32;
  crossIndirect.cpu.y = 1;
  assert.equal(run(crossIndirect.cpu, 1), 6, '(zp),Y across a page');

  const storeAcross = machine([0x9d, 0xfe, 0x30]);
  storeAcross.cpu.x = 3;
  assert.equal(run(storeAcross.cpu, 1), 5, 'STA absolute,X takes 5 cycles, crossing or not');
});

test('LDA sets the zero and negative flags, and zero page,X wraps within the page', () => {
  const { cpu, mem } = machine([0xa9, 0x00, 0xa9, 0x80, 0xb5, 0xff]);
  mem[0x01] = 0x5a;
  cpu.x = 2;
  run(cpu, 1);
  assert.deepEqual([cpu.z, cpu.n], [true, false]);
  run(cpu, 1);
  assert.deepEqual([cpu.z, cpu.n], [false, true]);
  run(cpu, 1);
  assert.equal(cpu.a, 0x5a);
});

test('ADC in binary sets the carry and overflow flags', () => {
  const sum = machine([0x18, 0x69, 0x50]);
  sum.cpu.a = 0x50;
  run(sum.cpu, 2);
  assert.equal(sum.cpu.a, 0xa0);
  assert.deepEqual([sum.cpu.v, sum.cpu.c, sum.cpu.n, sum.cpu.z], [true, false, true, false]);

  const carry = machine([0x18, 0x69, 0x90]);
  carry.cpu.a = 0xd0;
  run(carry.cpu, 2);
  assert.equal(carry.cpu.a, 0x60);
  assert.deepEqual([carry.cpu.v, carry.cpu.c], [true, true]);

  const withCarry = machine([0x38, 0x69, 0x01]);
  withCarry.cpu.a = 0xff;
  run(withCarry.cpu, 2);
  assert.equal(withCarry.cpu.a, 0x01);
  assert.deepEqual([withCarry.cpu.c, withCarry.cpu.v], [true, false]);
});

test('SBC in binary borrows through the carry', () => {
  const { cpu } = machine([0x38, 0xe9, 0x10, 0xe9, 0x01]);
  cpu.a = 0x30;
  run(cpu, 2);
  assert.equal(cpu.a, 0x20);
  assert.equal(cpu.c, true);
  run(cpu, 1);
  assert.equal(cpu.a, 0x1f);

  const under = machine([0x38, 0xe9, 0x01]);
  under.cpu.a = 0x00;
  run(under.cpu, 2);
  assert.equal(under.cpu.a, 0xff);
  assert.deepEqual([under.cpu.c, under.cpu.n], [false, true]);

  const overflow = machine([0x38, 0xe9, 0xb0]);
  overflow.cpu.a = 0x50;
  run(overflow.cpu, 2);
  assert.equal(overflow.cpu.a, 0xa0);
  assert.equal(overflow.cpu.v, true);
});

test('ADC and SBC in decimal mode', () => {
  const add = machine([0xf8, 0x38, 0x69, 0x46]);
  add.cpu.a = 0x58;
  run(add.cpu, 3);
  assert.equal(add.cpu.a, 0x05);
  assert.equal(add.cpu.c, true);

  const plain = machine([0xf8, 0x18, 0x69, 0x25]);
  plain.cpu.a = 0x12;
  run(plain.cpu, 3);
  assert.equal(plain.cpu.a, 0x37);
  assert.equal(plain.cpu.c, false);

  const subtract = machine([0xf8, 0x38, 0xe9, 0x12]);
  subtract.cpu.a = 0x46;
  run(subtract.cpu, 3);
  assert.equal(subtract.cpu.a, 0x34);
  assert.equal(subtract.cpu.c, true);

  const borrow = machine([0xf8, 0x38, 0xe9, 0x21]);
  borrow.cpu.a = 0x12;
  run(borrow.cpu, 3);
  assert.equal(borrow.cpu.a, 0x91);
  assert.equal(borrow.cpu.c, false);
});

test('CMP, CPX and CPY set the carry, zero and negative flags and keep the register', () => {
  const { cpu } = machine([0xc9, 0x40, 0xc9, 0x50, 0xc9, 0x60, 0xe0, 0x05, 0xc0, 0x09]);
  cpu.a = 0x50;
  cpu.x = 0x05;
  cpu.y = 0x08;
  run(cpu, 1);
  assert.deepEqual([cpu.c, cpu.z, cpu.n], [true, false, false]);
  run(cpu, 1);
  assert.deepEqual([cpu.c, cpu.z, cpu.n], [true, true, false]);
  run(cpu, 1);
  assert.deepEqual([cpu.c, cpu.z, cpu.n], [false, false, true]);
  assert.equal(cpu.a, 0x50);
  run(cpu, 1);
  assert.deepEqual([cpu.c, cpu.z], [true, true]);
  run(cpu, 1);
  assert.deepEqual([cpu.c, cpu.z, cpu.n], [false, false, true]);
});

test('shifts and rotates work on the accumulator and on memory', () => {
  const { cpu, mem } = machine([
    0x0a, // ASL A
    0x4a, // LSR A
    0x38, // SEC
    0x2a, // ROL A
    0x6a, // ROR A
    0x06, 0x10, // ASL $10
    0x46, 0x11, // LSR $11
    0x26, 0x12, // ROL $12
    0x66, 0x13, // ROR $13
    0x1e, 0x00, 0x30, // ASL $3000,X
  ]);
  cpu.a = 0x81;
  mem[0x10] = 0x81;
  mem[0x11] = 0x03;
  mem[0x12] = 0x80;
  mem[0x13] = 0x01;
  mem[0x3002] = 0x40;
  cpu.x = 2;
  run(cpu, 1);
  assert.deepEqual([cpu.a, cpu.c], [0x02, true]);
  run(cpu, 1);
  assert.deepEqual([cpu.a, cpu.c], [0x01, false]);
  run(cpu, 2);
  assert.deepEqual([cpu.a, cpu.c], [0x03, false]);
  run(cpu, 1);
  assert.deepEqual([cpu.a, cpu.c], [0x01, true]);
  assert.equal(run(cpu, 1), 5);
  assert.deepEqual([mem[0x10], cpu.c, cpu.n], [0x02, true, false]);
  run(cpu, 1);
  assert.deepEqual([mem[0x11], cpu.c], [0x01, true]);
  run(cpu, 1);
  assert.deepEqual([mem[0x12], cpu.c], [0x01, true]);
  run(cpu, 1);
  assert.deepEqual([mem[0x13], cpu.c, cpu.n], [0x80, true, true]);
  assert.equal(run(cpu, 1), 7);
  assert.deepEqual([mem[0x3002], cpu.n], [0x80, true]);
});

test('INC and DEC change memory and the registers, and set the flags', () => {
  const { cpu, mem } = machine([0xe6, 0x10, 0xc6, 0x11, 0xe8, 0xc8, 0xca, 0x88, 0x88]);
  mem[0x10] = 0xff;
  mem[0x11] = 0x01;
  cpu.x = 0x7f;
  cpu.y = 0x00;
  run(cpu, 1);
  assert.deepEqual([mem[0x10], cpu.z], [0x00, true]);
  run(cpu, 1);
  assert.deepEqual([mem[0x11], cpu.z], [0x00, true]);
  run(cpu, 1);
  assert.deepEqual([cpu.x, cpu.n], [0x80, true]);
  run(cpu, 1);
  assert.deepEqual([cpu.y, cpu.z], [0x01, false]);
  run(cpu, 1);
  assert.equal(cpu.x, 0x7f);
  run(cpu, 2);
  assert.deepEqual([cpu.y, cpu.n], [0xff, true]);
});

test('BIT copies bits 7 and 6 of memory and tests the accumulator', () => {
  const { cpu, mem } = machine([0x24, 0x10, 0x2c, 0x00, 0x30]);
  mem[0x10] = 0xc0;
  mem[0x3000] = 0x01;
  cpu.a = 0x0f;
  run(cpu, 1);
  assert.deepEqual([cpu.n, cpu.v, cpu.z], [true, true, true]);
  run(cpu, 1);
  assert.deepEqual([cpu.n, cpu.v, cpu.z], [false, false, false]);
});

test('AND, ORA and EOR', () => {
  const { cpu } = machine([0x29, 0x0f, 0x09, 0x80, 0x49, 0xff]);
  cpu.a = 0xf5;
  run(cpu, 1);
  assert.equal(cpu.a, 0x05);
  run(cpu, 1);
  assert.deepEqual([cpu.a, cpu.n], [0x85, true]);
  run(cpu, 1);
  assert.deepEqual([cpu.a, cpu.n], [0x7a, false]);
});

test('the transfers set the flags, except TXS', () => {
  const { cpu } = machine([0xaa, 0xa8, 0xba, 0x8a, 0x98, 0x9a]);
  cpu.a = 0x80;
  cpu.sp = 0x40;
  run(cpu, 1);
  assert.deepEqual([cpu.x, cpu.n], [0x80, true]);
  run(cpu, 1);
  assert.equal(cpu.y, 0x80);
  run(cpu, 1);
  assert.deepEqual([cpu.x, cpu.n], [0x40, false]);
  run(cpu, 1);
  assert.equal(cpu.a, 0x40);
  cpu.y = 0x00;
  run(cpu, 1);
  assert.deepEqual([cpu.a, cpu.z], [0x00, true]);
  cpu.x = 0x90;
  cpu.n = false;
  run(cpu, 1);
  assert.deepEqual([cpu.sp, cpu.n], [0x90, false]);
});

test('a branch takes 2 cycles not taken, 3 taken and 4 taken across a page', () => {
  const notTaken = machine([0xd0, 0x10]);
  notTaken.cpu.z = true;
  assert.equal(run(notTaken.cpu, 1), 2);
  assert.equal(notTaken.cpu.pc, START + 2);

  const taken = machine([0xd0, 0x10]);
  assert.equal(run(taken.cpu, 1), 3);
  assert.equal(taken.cpu.pc, START + 2 + 0x10);

  const backwards = machine([0xd0, 0xfc]);
  // The target $01FE is on the page below the next instruction's $0202, so a backwards branch can cross too.
  assert.equal(run(backwards.cpu, 1), 4);
  assert.equal(backwards.cpu.pc, START + 2 - 4);

  const loop = machine([0xea, 0xea, 0xd0, 0xfc]);
  loop.cpu.pc = START + 2;
  assert.equal(run(loop.cpu, 1), 3);
  assert.equal(loop.cpu.pc, START + 4 - 4);

  const across = machine([0xd0, 0x7f], 0x02f0);
  assert.equal(run(across.cpu, 1), 4);
  assert.equal(across.cpu.pc, 0x02f0 + 2 + 0x7f);

  const within = machine([0xd0, 0x04], 0x02f0);
  assert.equal(run(within.cpu, 1), 3);
});

test('JSR pushes the address of its last byte and RTS returns after it', () => {
  const { cpu, mem } = machine([0x20, 0x00, 0x03, 0xea], START);
  mem[0x0300] = 0x60;
  assert.equal(run(cpu, 1), 6);
  assert.equal(cpu.pc, 0x0300);
  assert.equal(cpu.sp, 0xfb);
  assert.equal(mem[0x01fd], 0x02);
  assert.equal(mem[0x01fc], 0x02);
  assert.equal(run(cpu, 1), 6);
  assert.equal(cpu.pc, START + 3);
  assert.equal(cpu.sp, 0xfd);
});

test('PHA, PLA, PHP and PLP: PHP sets bits 4 and 5, PLP ignores them', () => {
  const { cpu, mem } = machine([0x48, 0xa9, 0x00, 0x68, 0x08, 0x28]);
  cpu.a = 0x42;
  assert.equal(run(cpu, 1), 3);
  assert.equal(mem[0x01fd], 0x42);
  run(cpu, 1);
  assert.equal(run(cpu, 1), 4);
  assert.deepEqual([cpu.a, cpu.z], [0x42, false]);
  cpu.c = true;
  cpu.n = true;
  assert.equal(run(cpu, 1), 3);
  assert.equal(mem[0x01fd], 0b10110101);
  mem[0x01fd] = 0xff;
  assert.equal(run(cpu, 1), 4);
  assert.deepEqual([cpu.n, cpu.v, cpu.d, cpu.i, cpu.z, cpu.c], [true, true, true, true, true, true]);
  assert.equal(cpu.flags(false), 0xef);
  mem[0x01fd] = 0x00;
  cpu.sp = 0xfc;
  cpu.pc = START + 5;
  run(cpu, 1);
  assert.deepEqual([cpu.n, cpu.v, cpu.d, cpu.i, cpu.z, cpu.c], [false, false, false, false, false, false]);
});

test('BRK goes through $FFFE with pc + 2 and the break bit pushed, and RTI returns', () => {
  const { cpu, mem } = machine([0x00, 0xff, 0xea]);
  mem[0xfffe] = 0x00;
  mem[0xffff] = 0x04;
  mem[0x0400] = 0x40;
  cpu.i = false;
  cpu.c = true;
  assert.equal(run(cpu, 1), 7);
  assert.equal(cpu.pc, 0x0400);
  assert.equal(cpu.i, true);
  assert.equal(cpu.sp, 0xfa);
  assert.equal(mem[0x01fd], 0x02);
  assert.equal(mem[0x01fc], START + 2 & 0xff);
  assert.equal(mem[0x01fb], 0b00110001);
  assert.equal(run(cpu, 1), 6);
  assert.equal(cpu.pc, START + 2);
  assert.equal(cpu.i, false);
  assert.equal(cpu.c, true);
  assert.equal(cpu.sp, 0xfd);
});

test('irq is a level taken only while i is clear, and pushes the flags with bit 4 clear', () => {
  const { cpu, mem } = machine([0xea, 0xea, 0x58, 0xea, 0xea]);
  mem[0xfffe] = 0x00;
  mem[0xffff] = 0x04;
  mem[0x0400] = 0x40;
  cpu.irq = true;
  run(cpu, 1);
  assert.equal(cpu.pc, START + 1);
  run(cpu, 2);
  assert.equal(cpu.i, false);
  assert.equal(cpu.pc, START + 3);
  assert.equal(run(cpu, 1), 7);
  assert.equal(cpu.pc, 0x0400);
  assert.equal(cpu.i, true);
  assert.equal(mem[0x01fb], 0b00100000);
  assert.equal(mem[0x01fd] * 256 + mem[0x01fc], START + 3);
  cpu.irq = false;
  assert.equal(run(cpu, 1), 6);
  assert.equal(cpu.pc, START + 3);
  assert.equal(cpu.i, false);
});

test('nmi() is taken once per call through $FFFA, even while i is set', () => {
  const { cpu, mem } = machine([0xea, 0xea, 0xea]);
  mem[0xfffa] = 0x00;
  mem[0xfffb] = 0x05;
  mem.fill(0xea, 0x0500, 0x0504);
  cpu.nmi();
  assert.equal(run(cpu, 1), 7);
  assert.equal(cpu.pc, 0x0500);
  assert.equal(mem[0x01fb], 0b00100100);
  run(cpu, 2);
  assert.equal(cpu.pc, 0x0502);
  cpu.nmi();
  run(cpu, 1);
  assert.equal(cpu.pc, 0x0500);
  assert.equal(cpu.sp, 0xfd - 6);
});

test('setOverflow() sets v, which BVS then tests', () => {
  const { cpu } = machine([0x70, 0x10]);
  assert.equal(cpu.v, false);
  cpu.setOverflow();
  assert.equal(cpu.v, true);
  assert.equal(run(cpu, 1), 3);
  assert.equal(cpu.pc, START + 2 + 0x10);

  const clear = machine([0xb8, 0x50, 0x10]);
  clear.cpu.v = true;
  run(clear.cpu, 2);
  assert.equal(clear.cpu.v, false);
  assert.equal(clear.cpu.pc, START + 3 + 0x10);
});

test('JMP absolute, and JMP (indirect) reads its high byte from the start of the page at $xxFF', () => {
  const direct = machine([0x4c, 0x34, 0x12]);
  assert.equal(run(direct.cpu, 1), 3);
  assert.equal(direct.cpu.pc, 0x1234);

  const indirect = machine([0x6c, 0x00, 0x30]);
  indirect.mem[0x3000] = 0x78;
  indirect.mem[0x3001] = 0x56;
  assert.equal(run(indirect.cpu, 1), 5);
  assert.equal(indirect.cpu.pc, 0x5678);

  const edge = machine([0x6c, 0xff, 0x30]);
  edge.mem[0x30ff] = 0x34;
  edge.mem[0x3000] = 0x12;
  edge.mem[0x3100] = 0x99;
  run(edge.cpu, 1);
  assert.equal(edge.cpu.pc, 0x1234);
});

test('an undocumented opcode throws with its value and address', () => {
  const { cpu } = machine([0xea, 0x02]);
  run(cpu, 1);
  assert.throws(() => cpu.step(), { message: 'undocumented opcode $02 at $0201' });
  const other = machine([0xab], 0xc000);
  assert.throws(() => other.cpu.step(), { message: 'undocumented opcode $AB at $C000' });
  assert.equal(Array.from(OPCODES, (entry) => entry).filter((entry) => !entry).length, 105);
});

test('a loop of repeated addition gives 13 times 11 and takes the cycles counted by hand', () => {
  // LDA #$00      2 cycles, once
  // LDX #$0D      2 cycles, once
  // loop: CLC     2 cycles, 13 times
  //       ADC #$0B  2 cycles, 13 times
  //       DEX     2 cycles, 13 times
  //       BNE loop  3 cycles taken (12 times), 2 not taken (once), no page crossed
  // BRK           not run: the test stops when pc reaches it.
  // Total: 2 + 2 + 13 * (2 + 2 + 2) + 12 * 3 + 2 = 4 + 78 + 36 + 2 = 120 cycles.
  const { cpu } = machine([0xa9, 0x00, 0xa2, 0x0d, 0x18, 0x69, 0x0b, 0xca, 0xd0, 0xfa, 0x00]);
  const end = START + 10;
  while (cpu.pc !== end) cpu.step();
  assert.equal(cpu.a, 143);
  assert.equal(cpu.x, 0);
  assert.equal(cpu.cycles, 120);
});
