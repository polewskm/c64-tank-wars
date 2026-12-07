// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The test machine's 6522 VIA (docs/designs/own-roms/simulator.md, section "Drive"): two ports with their direction
// registers, timer 1 in one-shot or free-running mode, the auxiliary and peripheral control registers as plain
// storage, and the interrupt flag and enable registers. The drive around it says what is wired to the pins:
// `readA()` and `readB()` return a byte whose 0 bits are pins something outside pulls low, and `writeA(value)` and
// `writeB(value)` are called with the bits the port drives (output bits only, the others 0) after a port or its
// direction register is written.

const FLAG_CA1 = 0x02;
const FLAG_TIMER_1 = 0x40;

export class Via6522 {
  constructor({ readA = () => 0xff, readB = () => 0xff, writeA = () => {}, writeB = () => {} } = {}) {
    this.readA = readA;
    this.readB = readB;
    this.writeA = writeA;
    this.writeB = writeB;
    this.reset();
  }

  reset() {
    this.ora = 0;
    this.orb = 0;
    this.ddra = 0;
    this.ddrb = 0;
    this.latch = 0xffff;
    this.counter = 0xffff;
    this.armed = false;
    this.acr = 0;
    this.pcr = 0;
    this.ifr = 0;
    this.ier = 0;
  }

  /** True while an enabled flag is set: the interrupt line. */
  get irq() {
    return (this.ifr & this.ier & 0x7f) !== 0;
  }

  /** Flags CA1: the line's active edge. */
  ca1() {
    this.ifr |= FLAG_CA1;
  }

  // A port's pins: an output bit reads what was written, an input bit reads the outside.
  pinsA() {
    return (this.ora & this.ddra) | (this.readA() & ~this.ddra & 0xff);
  }

  pinsB() {
    return (this.orb & this.ddrb) | (this.readB() & ~this.ddrb & 0xff);
  }

  read(register) {
    switch (register & 0x0f) {
      case 0: return this.pinsB();
      case 1: this.ifr &= ~FLAG_CA1; return this.pinsA();
      case 2: return this.ddrb;
      case 3: return this.ddra;
      case 4: this.ifr &= ~FLAG_TIMER_1; return this.counter & 0xff;
      case 5: return this.counter >> 8;
      case 6: return this.latch & 0xff;
      case 7: return this.latch >> 8;
      case 11: return this.acr;
      case 12: return this.pcr;
      case 13: return this.ifr | (this.irq ? 0x80 : 0);
      case 14: return this.ier | 0x80;
      case 15: return this.pinsA();
      default: return 0;
    }
  }

  write(register, value) {
    switch (register & 0x0f) {
      case 0: this.orb = value; this.writeB(this.orb & this.ddrb); break;
      case 1: this.ora = value; this.ifr &= ~FLAG_CA1; this.writeA(this.ora & this.ddra); break;
      case 2: this.ddrb = value; this.writeB(this.orb & this.ddrb); break;
      case 3: this.ddra = value; this.writeA(this.ora & this.ddra); break;
      case 4: case 6: this.latch = (this.latch & 0xff00) | value; break;
      case 5:
        this.latch = (this.latch & 0x00ff) | (value << 8);
        this.counter = this.latch;
        this.ifr &= ~FLAG_TIMER_1;
        this.armed = true;
        break;
      case 7:
        this.latch = (this.latch & 0x00ff) | (value << 8);
        this.ifr &= ~FLAG_TIMER_1;
        break;
      case 11: this.acr = value; break;
      case 12: this.pcr = value; break;
      case 13: this.ifr &= ~value & 0x7f; break;
      case 14:
        if (value & 0x80) this.ier |= value & 0x7f;
        else this.ier &= ~value & 0x7f;
        break;
      case 15: this.ora = value; this.writeA(this.ora & this.ddra); break;
      default: break;
    }
  }

  /** Counts `cycles` system cycles on timer 1: an underflow flags it, and a free-running timer reloads. */
  tick(cycles) {
    this.counter -= cycles;
    while (this.counter < 0) {
      if (this.armed) this.ifr |= FLAG_TIMER_1;
      if (this.acr & 0x40) {
        this.counter += this.latch + 2;
      } else {
        this.armed = false;
        this.counter += 0x10000;
      }
    }
  }
}
