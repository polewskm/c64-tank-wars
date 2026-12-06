// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The test machine's Commodore 64 (docs/designs/own-roms/simulator.md, sections "C64" and "The serial bus"): its CPU,
// the memory map the CPU port picks, the VIC-II and SID registers, colour RAM, the two CIAs with the keyboard and the
// joysticks, and the serial bus's three lines.

import { Cia6526 } from './cia6526.mjs';
import { Cpu6502 } from './cpu6502.mjs';

const BAD_LINE_CYCLES = 40;

/** The serial bus: each flag is true while that side pulls the line low. */
export class SerialBus {
  constructor() {
    this.c64Atn = false;
    this.c64Clk = false;
    this.c64Data = false;
    this.driveClk = false;
    this.driveData = false;
  }

  get atnLow() {
    return this.c64Atn;
  }

  get clkLow() {
    return this.c64Clk || this.driveClk;
  }

  get dataLow() {
    return this.c64Data || this.driveData;
  }
}

export class C64 {
  constructor({ kernal, basic, chargen, ntsc = false, bus = new SerialBus() }) {
    this.kernal = kernal;
    this.basic = basic;
    this.chargen = chargen;
    this.ntsc = ntsc;
    this.bus = bus;
    this.lineCycles = ntsc ? 65 : 63;
    this.lineCount = ntsc ? 263 : 312;
    this.ram = new Uint8Array(0x10000);
    this.vic = new Uint8Array(64);
    this.sid = new Uint8Array(29);
    this.colorRam = new Uint8Array(0x400);
    this.keys = new Set();
    this.joy1 = 0;
    this.joy2 = 0;
    this.cpu = new Cpu6502({
      read: (address) => this.read(address),
      write: (address, value) => this.write(address, value),
    });
    this.cia1 = new Cia6526({ externalA: () => this.keyboardColumns(), externalB: () => this.keyboardRows() });
    this.cia2 = new Cia6526({ externalA: () => this.busPins(), onPorts: () => this.driveBus() });
    this.resetState();
  }

  resetState() {
    this.portDirection = 0x2f;
    this.portData = 0x37;
    this.rasterLine = 0;
    this.lineCycle = 0;
    this.rasterLatched = false;
    this.nmiLevel = false;
    this.cycles = 0;
    this.vic.fill(0);
    this.cia1.reset();
    this.cia2.reset();
    this.driveBus();
  }

  reset() {
    this.resetState();
    this.cpu.irq = false;
    this.cpu.reset();
  }

  // The keyboard and the joysticks. Port A's pins are the columns and port B's the rows; a key's number is
  // column * 8 + row.
  keyboardColumns() {
    let pins = ~(this.joy2 & 0x1f) & 0xff;
    const { prb, ddrb } = this.cia1;
    for (const key of this.keys) {
      const row = key & 7;
      if (((ddrb >> row) & 1) && !((prb >> row) & 1)) pins &= ~(1 << (key >> 3));
    }
    return pins;
  }

  keyboardRows() {
    let pins = ~(this.joy1 & 0x1f) & 0xff;
    const columns = this.cia1.pinsA();
    for (const key of this.keys) {
      if (!((columns >> (key >> 3)) & 1)) pins &= ~(1 << (key & 7));
    }
    return pins;
  }

  // CIA 2 port A: bit 6 reads 1 while CLK is high, bit 7 while DATA is high.
  busPins() {
    return 0x3f | (this.bus.clkLow ? 0 : 0x40) | (this.bus.dataLow ? 0 : 0x80);
  }

  // CIA 2 port A: an output bit written 1 pulls ATN (bit 3), CLK (4) or DATA (5).
  driveBus() {
    const out = this.cia2.pra & this.cia2.ddra;
    this.bus.c64Atn = (out & 0x08) !== 0;
    this.bus.c64Clk = (out & 0x10) !== 0;
    this.bus.c64Data = (out & 0x20) !== 0;
  }

  // The CPU port's value as the CPU sees it: an input bit reads 1.
  port() {
    return (this.portData & this.portDirection) | (~this.portDirection & 0xff);
  }

  read(address) {
    address &= 0xffff;
    if (address === 0) return this.portDirection;
    if (address === 1) return this.port();
    if (address < 0xa000) return this.ram[address];
    const port = this.port();
    const loram = (port & 1) !== 0;
    const hiram = (port & 2) !== 0;
    const charen = (port & 4) !== 0;
    if (address < 0xc000) return loram && hiram ? this.basic[address - 0xa000] : this.ram[address];
    if (address < 0xd000) return this.ram[address];
    if (address < 0xe000) {
      if (!(loram || hiram)) return this.ram[address];
      return charen ? this.readIo(address) : this.chargen[address - 0xd000];
    }
    return hiram ? this.kernal[address - 0xe000] : this.ram[address];
  }

  write(address, value) {
    address &= 0xffff;
    value &= 0xff;
    if (address === 0) {
      this.portDirection = value;
    } else if (address === 1) {
      this.portData = value;
    } else if (address >= 0xd000 && address < 0xe000 && (this.port() & 4) && (this.port() & 3)) {
      this.writeIo(address, value);
    } else {
      this.ram[address] = value;
    }
  }

  readIo(address) {
    if (address < 0xd400) return this.readVic(address & 0x3f);
    if (address < 0xd800) return 0;
    if (address < 0xdc00) return this.colorRam[address & 0x3ff] | 0xf0;
    if (address < 0xde00) {
      const value = (address < 0xdd00 ? this.cia1 : this.cia2).read(address & 0x0f) & 0xff;
      if ((address & 0x0f) === 13) this.updateInterrupts();
      return value;
    }
    return 0xff;
  }

  writeIo(address, value) {
    if (address < 0xd400) {
      this.writeVic(address & 0x3f, value);
    } else if (address < 0xd800) {
      if ((address & 0x1f) < this.sid.length) this.sid[address & 0x1f] = value;
    } else if (address < 0xdc00) {
      this.colorRam[address & 0x3ff] = value & 0x0f;
    } else if (address < 0xdd00) {
      this.cia1.write(address & 0x0f, value);
      this.updateInterrupts();
    } else if (address < 0xde00) {
      this.cia2.write(address & 0x0f, value);
      this.updateInterrupts();
    }
  }

  readVic(register) {
    if (register >= 47) return 0xff;
    if (register === 0x11) return (this.vic[0x11] & 0x7f) | ((this.rasterLine >> 1) & 0x80);
    if (register === 0x12) return this.rasterLine & 0xff;
    if (register === 0x19) return 0x70 | (this.rasterLatched ? 1 : 0);
    if (register === 0x1e || register === 0x1f) return 0;
    return this.vic[register];
  }

  writeVic(register, value) {
    if (register === 0x19) {
      if (value & 1) this.rasterLatched = false;
    } else {
      this.vic[register] = value;
    }
    this.updateInterrupts();
  }

  // Sets the CPU's IRQ line from CIA 1 and the raster interrupt, and takes CIA 2's rising edge as an NMI.
  updateInterrupts() {
    this.cpu.irq = this.cia1.irq || (this.rasterLatched && (this.vic[0x1a] & 1) !== 0);
    const nmi = this.cia2.irq;
    if (nmi && !this.nmiLevel) this.cpu.nmi();
    this.nmiLevel = nmi;
  }

  // The raster's compare value: $D012 and bit 8 from $D011 as last written.
  rasterCompare() {
    return this.vic[0x12] | ((this.vic[0x11] & 0x80) << 1);
  }

  /** Runs one CPU instruction and returns the cycles it added to `cycles`, a bad line's 40 included. */
  step() {
    const taken = this.cpu.step();
    let added = taken;
    this.lineCycle += taken;
    while (this.lineCycle >= this.lineCycles) {
      this.lineCycle -= this.lineCycles;
      this.rasterLine = (this.rasterLine + 1) % this.lineCount;
      if ((this.vic[0x1a] & 1) && this.rasterLine === this.rasterCompare()) this.rasterLatched = true;
      const line = this.rasterLine;
      if ((this.vic[0x11] & 0x10) && line >= 48 && line <= 247 && (line & 7) === (this.vic[0x11] & 7)) {
        added += BAD_LINE_CYCLES;
        this.lineCycle += BAD_LINE_CYCLES;
      }
    }
    this.cycles += added;
    this.cia1.step(added);
    this.cia2.step(added);
    this.updateInterrupts();
    return added;
  }
}
