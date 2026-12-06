// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The test machine's NMOS 6502: every documented opcode with its documented cycle count, decimal mode, IRQ, NMI and
// the SO pin (docs/designs/own-roms/simulator.md, section "CPU"). It never reads a file and has no memory of its own:
// the machine around it gives it `read(address)` and `write(address, value)`.

const READ_ONLY_MNEMONICS = new Set(['ADC', 'AND', 'CMP', 'EOR', 'LDA', 'LDX', 'LDY', 'ORA', 'SBC']);

// One row per documented opcode: [opcode, mnemonic, addressing mode, cycles]. Modes: imp (implied), acc, imm, zp, zpx,
// zpy, abs, abx, aby, ind, izx ((zp,X)), izy ((zp),Y) and rel. The cycles are the base ones: the extra cycle for a
// page crossed on an indexed read and for a branch taken is added by `step()`.
const ROWS = [
  [0x69, 'ADC', 'imm', 2], [0x65, 'ADC', 'zp', 3], [0x75, 'ADC', 'zpx', 4], [0x6d, 'ADC', 'abs', 4],
  [0x7d, 'ADC', 'abx', 4], [0x79, 'ADC', 'aby', 4], [0x61, 'ADC', 'izx', 6], [0x71, 'ADC', 'izy', 5],
  [0x29, 'AND', 'imm', 2], [0x25, 'AND', 'zp', 3], [0x35, 'AND', 'zpx', 4], [0x2d, 'AND', 'abs', 4],
  [0x3d, 'AND', 'abx', 4], [0x39, 'AND', 'aby', 4], [0x21, 'AND', 'izx', 6], [0x31, 'AND', 'izy', 5],
  [0x0a, 'ASL', 'acc', 2], [0x06, 'ASL', 'zp', 5], [0x16, 'ASL', 'zpx', 6], [0x0e, 'ASL', 'abs', 6],
  [0x1e, 'ASL', 'abx', 7],
  [0x90, 'BCC', 'rel', 2], [0xb0, 'BCS', 'rel', 2], [0xf0, 'BEQ', 'rel', 2], [0x30, 'BMI', 'rel', 2],
  [0xd0, 'BNE', 'rel', 2], [0x10, 'BPL', 'rel', 2], [0x50, 'BVC', 'rel', 2], [0x70, 'BVS', 'rel', 2],
  [0x24, 'BIT', 'zp', 3], [0x2c, 'BIT', 'abs', 4],
  [0x00, 'BRK', 'imp', 7],
  [0x18, 'CLC', 'imp', 2], [0xd8, 'CLD', 'imp', 2], [0x58, 'CLI', 'imp', 2], [0xb8, 'CLV', 'imp', 2],
  [0xc9, 'CMP', 'imm', 2], [0xc5, 'CMP', 'zp', 3], [0xd5, 'CMP', 'zpx', 4], [0xcd, 'CMP', 'abs', 4],
  [0xdd, 'CMP', 'abx', 4], [0xd9, 'CMP', 'aby', 4], [0xc1, 'CMP', 'izx', 6], [0xd1, 'CMP', 'izy', 5],
  [0xe0, 'CPX', 'imm', 2], [0xe4, 'CPX', 'zp', 3], [0xec, 'CPX', 'abs', 4],
  [0xc0, 'CPY', 'imm', 2], [0xc4, 'CPY', 'zp', 3], [0xcc, 'CPY', 'abs', 4],
  [0xc6, 'DEC', 'zp', 5], [0xd6, 'DEC', 'zpx', 6], [0xce, 'DEC', 'abs', 6], [0xde, 'DEC', 'abx', 7],
  [0xca, 'DEX', 'imp', 2], [0x88, 'DEY', 'imp', 2],
  [0x49, 'EOR', 'imm', 2], [0x45, 'EOR', 'zp', 3], [0x55, 'EOR', 'zpx', 4], [0x4d, 'EOR', 'abs', 4],
  [0x5d, 'EOR', 'abx', 4], [0x59, 'EOR', 'aby', 4], [0x41, 'EOR', 'izx', 6], [0x51, 'EOR', 'izy', 5],
  [0xe6, 'INC', 'zp', 5], [0xf6, 'INC', 'zpx', 6], [0xee, 'INC', 'abs', 6], [0xfe, 'INC', 'abx', 7],
  [0xe8, 'INX', 'imp', 2], [0xc8, 'INY', 'imp', 2],
  [0x4c, 'JMP', 'abs', 3], [0x6c, 'JMP', 'ind', 5],
  [0x20, 'JSR', 'abs', 6],
  [0xa9, 'LDA', 'imm', 2], [0xa5, 'LDA', 'zp', 3], [0xb5, 'LDA', 'zpx', 4], [0xad, 'LDA', 'abs', 4],
  [0xbd, 'LDA', 'abx', 4], [0xb9, 'LDA', 'aby', 4], [0xa1, 'LDA', 'izx', 6], [0xb1, 'LDA', 'izy', 5],
  [0xa2, 'LDX', 'imm', 2], [0xa6, 'LDX', 'zp', 3], [0xb6, 'LDX', 'zpy', 4], [0xae, 'LDX', 'abs', 4],
  [0xbe, 'LDX', 'aby', 4],
  [0xa0, 'LDY', 'imm', 2], [0xa4, 'LDY', 'zp', 3], [0xb4, 'LDY', 'zpx', 4], [0xac, 'LDY', 'abs', 4],
  [0xbc, 'LDY', 'abx', 4],
  [0x4a, 'LSR', 'acc', 2], [0x46, 'LSR', 'zp', 5], [0x56, 'LSR', 'zpx', 6], [0x4e, 'LSR', 'abs', 6],
  [0x5e, 'LSR', 'abx', 7],
  [0xea, 'NOP', 'imp', 2],
  [0x09, 'ORA', 'imm', 2], [0x05, 'ORA', 'zp', 3], [0x15, 'ORA', 'zpx', 4], [0x0d, 'ORA', 'abs', 4],
  [0x1d, 'ORA', 'abx', 4], [0x19, 'ORA', 'aby', 4], [0x01, 'ORA', 'izx', 6], [0x11, 'ORA', 'izy', 5],
  [0x48, 'PHA', 'imp', 3], [0x08, 'PHP', 'imp', 3], [0x68, 'PLA', 'imp', 4], [0x28, 'PLP', 'imp', 4],
  [0x2a, 'ROL', 'acc', 2], [0x26, 'ROL', 'zp', 5], [0x36, 'ROL', 'zpx', 6], [0x2e, 'ROL', 'abs', 6],
  [0x3e, 'ROL', 'abx', 7],
  [0x6a, 'ROR', 'acc', 2], [0x66, 'ROR', 'zp', 5], [0x76, 'ROR', 'zpx', 6], [0x6e, 'ROR', 'abs', 6],
  [0x7e, 'ROR', 'abx', 7],
  [0x40, 'RTI', 'imp', 6], [0x60, 'RTS', 'imp', 6],
  [0xe9, 'SBC', 'imm', 2], [0xe5, 'SBC', 'zp', 3], [0xf5, 'SBC', 'zpx', 4], [0xed, 'SBC', 'abs', 4],
  [0xfd, 'SBC', 'abx', 4], [0xf9, 'SBC', 'aby', 4], [0xe1, 'SBC', 'izx', 6], [0xf1, 'SBC', 'izy', 5],
  [0x38, 'SEC', 'imp', 2], [0xf8, 'SED', 'imp', 2], [0x78, 'SEI', 'imp', 2],
  [0x85, 'STA', 'zp', 3], [0x95, 'STA', 'zpx', 4], [0x8d, 'STA', 'abs', 4], [0x9d, 'STA', 'abx', 5],
  [0x99, 'STA', 'aby', 5], [0x81, 'STA', 'izx', 6], [0x91, 'STA', 'izy', 6],
  [0x86, 'STX', 'zp', 3], [0x96, 'STX', 'zpy', 4], [0x8e, 'STX', 'abs', 4],
  [0x84, 'STY', 'zp', 3], [0x94, 'STY', 'zpx', 4], [0x8c, 'STY', 'abs', 4],
  [0xaa, 'TAX', 'imp', 2], [0xa8, 'TAY', 'imp', 2], [0xba, 'TSX', 'imp', 2], [0x8a, 'TXA', 'imp', 2],
  [0x9a, 'TXS', 'imp', 2], [0x98, 'TYA', 'imp', 2],
];

/** The table of the 151 documented opcodes: `OPCODES[opcode]` is `{ mnemonic, mode, cycles }`, or undefined. */
export const OPCODES = new Array(256);
for (const [opcode, mnemonic, mode, cycles] of ROWS) {
  if (OPCODES[opcode]) throw new Error(`opcode $${opcode.toString(16)} is in the table twice`);
  OPCODES[opcode] = { mnemonic, mode, cycles };
}

const hex = (value, digits) => value.toString(16).toUpperCase().padStart(digits, '0');

export class Cpu6502 {
  constructor({ read, write }) {
    this.read = read;
    this.write = write;
    this.a = 0;
    this.x = 0;
    this.y = 0;
    this.sp = 0xfd;
    this.pc = 0;
    this.n = false;
    this.v = false;
    this.d = false;
    this.i = true;
    this.z = false;
    this.c = false;
    this.cycles = 0;
    this.irq = false;
    this.nmiPending = false;
    this.crossed = false;
  }

  reset() {
    this.pc = this.read(0xfffc) | (this.read(0xfffd) << 8);
    this.i = true;
    this.sp = 0xfd;
    this.nmiPending = false;
    this.cycles += 7;
  }

  /** Latches a falling edge on the NMI line: the next step() takes it. */
  nmi() {
    this.nmiPending = true;
  }

  /** The SO pin: sets the overflow flag. */
  setOverflow() {
    this.v = true;
  }

  /** The flags as a byte, bit 5 always set; `brk` is the break bit (bit 4). */
  flags(brk) {
    return (this.n ? 0x80 : 0) | (this.v ? 0x40 : 0) | 0x20 | (brk ? 0x10 : 0) | (this.d ? 0x08 : 0) |
      (this.i ? 0x04 : 0) | (this.z ? 0x02 : 0) | (this.c ? 0x01 : 0);
  }

  /** Loads the flags from a byte, ignoring bits 4 and 5. */
  setFlags(value) {
    this.n = (value & 0x80) !== 0;
    this.v = (value & 0x40) !== 0;
    this.d = (value & 0x08) !== 0;
    this.i = (value & 0x04) !== 0;
    this.z = (value & 0x02) !== 0;
    this.c = (value & 0x01) !== 0;
  }

  push(value) {
    this.write(0x100 + this.sp, value & 0xff);
    this.sp = (this.sp - 1) & 0xff;
  }

  pull() {
    this.sp = (this.sp + 1) & 0xff;
    return this.read(0x100 + this.sp);
  }

  setNZ(value) {
    this.n = (value & 0x80) !== 0;
    this.z = (value & 0xff) === 0;
    return value & 0xff;
  }

  interrupt(vector, brk) {
    this.push(this.pc >> 8);
    this.push(this.pc & 0xff);
    this.push(this.flags(brk));
    this.i = true;
    this.pc = this.read(vector) | (this.read(vector + 1) << 8);
  }

  /** Runs one instruction, or takes one pending interrupt instead, and returns the cycles it took. */
  step() {
    let taken = 0;
    if (this.nmiPending) {
      this.nmiPending = false;
      this.interrupt(0xfffa, false);
      taken = 7;
    } else if (this.irq && !this.i) {
      this.interrupt(0xfffe, false);
      taken = 7;
    } else {
      taken = this.execute();
    }
    this.cycles += taken;
    return taken;
  }

  fetch() {
    const value = this.read(this.pc);
    this.pc = (this.pc + 1) & 0xffff;
    return value;
  }

  /** The operand's address for `mode`; sets `crossed` when an indexed address leaves its page. */
  address(mode) {
    this.crossed = false;
    switch (mode) {
      case 'imm': {
        const at = this.pc;
        this.pc = (this.pc + 1) & 0xffff;
        return at;
      }
      case 'zp': return this.fetch();
      case 'zpx': return (this.fetch() + this.x) & 0xff;
      case 'zpy': return (this.fetch() + this.y) & 0xff;
      case 'abs': {
        const low = this.fetch();
        return low | (this.fetch() << 8);
      }
      case 'abx':
      case 'aby': {
        const low = this.fetch();
        const base = low | (this.fetch() << 8);
        const sum = (base + (mode === 'abx' ? this.x : this.y)) & 0xffff;
        this.crossed = (base & 0xff00) !== (sum & 0xff00);
        return sum;
      }
      case 'izx': {
        const zp = (this.fetch() + this.x) & 0xff;
        return this.read(zp) | (this.read((zp + 1) & 0xff) << 8);
      }
      case 'izy': {
        const zp = this.fetch();
        const base = this.read(zp) | (this.read((zp + 1) & 0xff) << 8);
        const sum = (base + this.y) & 0xffff;
        this.crossed = (base & 0xff00) !== (sum & 0xff00);
        return sum;
      }
      default: return -1;
    }
  }

  execute() {
    const opAddress = this.pc;
    const opcode = this.read(opAddress);
    const entry = OPCODES[opcode];
    if (!entry) throw new Error(`undocumented opcode $${hex(opcode, 2)} at $${hex(opAddress, 4)}`);
    this.pc = (this.pc + 1) & 0xffff;
    const { mnemonic, mode } = entry;
    let cycles = entry.cycles;

    if (mode === 'rel') {
      const offset = this.fetch();
      if (this.branchTaken(mnemonic)) {
        const target = (this.pc + (offset < 0x80 ? offset : offset - 0x100)) & 0xffff;
        cycles += (target & 0xff00) !== (this.pc & 0xff00) ? 2 : 1;
        this.pc = target;
      }
      return cycles;
    }

    const at = mode === 'ind' ? -1 : this.address(mode);
    if (this.crossed && READ_ONLY_MNEMONICS.has(mnemonic)) cycles += 1;
    this.run(mnemonic, mode, at);
    return cycles;
  }

  branchTaken(mnemonic) {
    switch (mnemonic) {
      case 'BCC': return !this.c;
      case 'BCS': return this.c;
      case 'BEQ': return this.z;
      case 'BMI': return this.n;
      case 'BNE': return !this.z;
      case 'BPL': return !this.n;
      case 'BVC': return !this.v;
      default: return this.v; // BVS
    }
  }

  compare(register, value) {
    this.c = register >= value;
    this.setNZ(register - value);
  }

  add(value) {
    if (this.d) {
      let low = (this.a & 0x0f) + (value & 0x0f) + (this.c ? 1 : 0);
      if (low > 9) low += 6;
      let high = (this.a & 0xf0) + (value & 0xf0) + (low > 0x0f ? 0x10 : 0) + (low & 0x0f);
      const binary = this.a + value + (this.c ? 1 : 0);
      this.z = (binary & 0xff) === 0;
      this.n = (high & 0x80) !== 0;
      this.v = (~(this.a ^ value) & (this.a ^ high) & 0x80) !== 0;
      if (high > 0x9f) high += 0x60;
      this.c = high > 0xff;
      this.a = high & 0xff;
      return;
    }
    const sum = this.a + value + (this.c ? 1 : 0);
    this.v = (~(this.a ^ value) & (this.a ^ sum) & 0x80) !== 0;
    this.c = sum > 0xff;
    this.a = this.setNZ(sum);
  }

  subtract(value) {
    if (this.d) {
      const borrow = this.c ? 0 : 1;
      const binary = this.a - value - borrow;
      let low = (this.a & 0x0f) - (value & 0x0f) - borrow;
      if (low & 0x10) low -= 6;
      let high = (this.a >> 4) - (value >> 4) - ((low & 0x10) ? 1 : 0);
      if (high & 0x10) high -= 6;
      this.v = ((this.a ^ value) & (this.a ^ binary) & 0x80) !== 0;
      this.c = binary >= 0;
      this.setNZ(binary);
      this.a = ((high << 4) | (low & 0x0f)) & 0xff;
      return;
    }
    this.add(value ^ 0xff);
  }

  /** Reads, changes and writes back a byte of memory, or the accumulator when `mode` is 'acc'. */
  modify(mode, at, change) {
    if (mode === 'acc') {
      this.a = change(this.a);
    } else {
      this.write(at, change(this.read(at)));
    }
  }

  run(mnemonic, mode, at) {
    switch (mnemonic) {
      case 'ADC': this.add(this.read(at)); break;
      case 'SBC': this.subtract(this.read(at)); break;
      case 'AND': this.a = this.setNZ(this.a & this.read(at)); break;
      case 'ORA': this.a = this.setNZ(this.a | this.read(at)); break;
      case 'EOR': this.a = this.setNZ(this.a ^ this.read(at)); break;
      case 'ASL':
        this.modify(mode, at, (m) => {
          this.c = (m & 0x80) !== 0;
          return this.setNZ(m << 1);
        });
        break;
      case 'LSR':
        this.modify(mode, at, (m) => {
          this.c = (m & 0x01) !== 0;
          return this.setNZ(m >> 1);
        });
        break;
      case 'ROL':
        this.modify(mode, at, (m) => {
          const carry = this.c ? 1 : 0;
          this.c = (m & 0x80) !== 0;
          return this.setNZ((m << 1) | carry);
        });
        break;
      case 'ROR':
        this.modify(mode, at, (m) => {
          const carry = this.c ? 0x80 : 0;
          this.c = (m & 0x01) !== 0;
          return this.setNZ((m >> 1) | carry);
        });
        break;
      case 'BIT': {
        const m = this.read(at);
        this.z = (this.a & m) === 0;
        this.n = (m & 0x80) !== 0;
        this.v = (m & 0x40) !== 0;
        break;
      }
      case 'BRK':
        // The byte after BRK is a signature the handler may skip: pc + 2 is pushed, with the break bit set.
        this.pc = (this.pc + 1) & 0xffff;
        this.interrupt(0xfffe, true);
        break;
      case 'CLC': this.c = false; break;
      case 'CLD': this.d = false; break;
      case 'CLI': this.i = false; break;
      case 'CLV': this.v = false; break;
      case 'SEC': this.c = true; break;
      case 'SED': this.d = true; break;
      case 'SEI': this.i = true; break;
      case 'CMP': this.compare(this.a, this.read(at)); break;
      case 'CPX': this.compare(this.x, this.read(at)); break;
      case 'CPY': this.compare(this.y, this.read(at)); break;
      case 'DEC': this.write(at, this.setNZ(this.read(at) - 1)); break;
      case 'INC': this.write(at, this.setNZ(this.read(at) + 1)); break;
      case 'DEX': this.x = this.setNZ(this.x - 1); break;
      case 'DEY': this.y = this.setNZ(this.y - 1); break;
      case 'INX': this.x = this.setNZ(this.x + 1); break;
      case 'INY': this.y = this.setNZ(this.y + 1); break;
      case 'JMP':
        if (mode === 'ind') {
          const low = this.fetch();
          const pointer = low | (this.fetch() << 8);
          // The NMOS chip doesn't carry into the high byte of the pointer: $xxFF is followed by $xx00.
          const high = (pointer & 0xff00) | ((pointer + 1) & 0x00ff);
          this.pc = this.read(pointer) | (this.read(high) << 8);
        } else {
          this.pc = at;
        }
        break;
      case 'JSR': {
        // The address pushed is that of the last byte of the instruction.
        const back = (this.pc - 1) & 0xffff;
        this.push(back >> 8);
        this.push(back & 0xff);
        this.pc = at;
        break;
      }
      case 'LDA': this.a = this.setNZ(this.read(at)); break;
      case 'LDX': this.x = this.setNZ(this.read(at)); break;
      case 'LDY': this.y = this.setNZ(this.read(at)); break;
      case 'NOP': break;
      case 'PHA': this.push(this.a); break;
      case 'PHP': this.push(this.flags(true)); break;
      case 'PLA': this.a = this.setNZ(this.pull()); break;
      case 'PLP': this.setFlags(this.pull()); break;
      case 'RTI': {
        this.setFlags(this.pull());
        const low = this.pull();
        this.pc = low | (this.pull() << 8);
        break;
      }
      case 'RTS': {
        const low = this.pull();
        this.pc = ((low | (this.pull() << 8)) + 1) & 0xffff;
        break;
      }
      case 'STA': this.write(at, this.a); break;
      case 'STX': this.write(at, this.x); break;
      case 'STY': this.write(at, this.y); break;
      case 'TAX': this.x = this.setNZ(this.a); break;
      case 'TAY': this.y = this.setNZ(this.a); break;
      case 'TSX': this.x = this.setNZ(this.sp); break;
      case 'TXA': this.a = this.setNZ(this.x); break;
      case 'TXS': this.sp = this.x; break;
      case 'TYA': this.a = this.setNZ(this.y); break;
      default: throw new Error(`no handler for ${mnemonic}`);
    }
  }
}
