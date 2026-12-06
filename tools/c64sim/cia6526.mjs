// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The test machine's 6526 CIA (docs/designs/own-roms/simulator.md, section "CIAs"): two ports with their direction
// registers, timers A and B counting system cycles, the interrupt register and the time-of-day registers as plain
// storage. The machine around it says what is wired to the pins: `externalA()` and `externalB()` return a byte whose
// 0 bits are pins something outside pulls low, and `onPorts()` is called after a port or a direction register is
// written.

const FLAG_TIMER_A = 0x01;
const FLAG_TIMER_B = 0x02;

export class Cia6526 {
  constructor({ externalA = () => 0xff, externalB = () => 0xff, onPorts = () => {} } = {}) {
    this.externalA = externalA;
    this.externalB = externalB;
    this.onPorts = onPorts;
    this.reset();
  }

  reset() {
    this.pra = 0xff;
    this.prb = 0xff;
    this.ddra = 0;
    this.ddrb = 0;
    this.latchA = 0xffff;
    this.latchB = 0xffff;
    this.counterA = 0xffff;
    this.counterB = 0xffff;
    this.cra = 0;
    this.crb = 0;
    this.mask = 0;
    this.flags = 0;
    this.tod = new Uint8Array(4);
  }

  /** True while an enabled source has flagged: the interrupt line. */
  get irq() {
    return (this.flags & this.mask & 0x1f) !== 0;
  }

  // A port's pins: an output drives its bit, an input reads 1, and either reads 0 where something outside pulls.
  pinsA() {
    return (this.pra | (~this.ddra & 0xff)) & this.externalA();
  }

  pinsB() {
    return (this.prb | (~this.ddrb & 0xff)) & this.externalB();
  }

  read(register) {
    switch (register & 0x0f) {
      case 0: return this.pinsA();
      case 1: return this.pinsB();
      case 2: return this.ddra;
      case 3: return this.ddrb;
      case 4: return this.counterA & 0xff;
      case 5: return this.counterA >> 8;
      case 6: return this.counterB & 0xff;
      case 7: return this.counterB >> 8;
      case 8: case 9: case 10: case 11: return this.tod[(register & 0x0f) - 8];
      case 12: return 0;
      case 13: {
        const value = this.flags | (this.irq ? 0x80 : 0);
        this.flags = 0;
        return value;
      }
      case 14: return this.cra;
      default: return this.crb;
    }
  }

  write(register, value) {
    switch (register & 0x0f) {
      case 0: this.pra = value; this.onPorts(); break;
      case 1: this.prb = value; this.onPorts(); break;
      case 2: this.ddra = value; this.onPorts(); break;
      case 3: this.ddrb = value; this.onPorts(); break;
      case 4: this.latchA = (this.latchA & 0xff00) | value; break;
      case 5:
        this.latchA = (this.latchA & 0x00ff) | (value << 8);
        if (!(this.cra & 1)) this.counterA = this.latchA;
        break;
      case 6: this.latchB = (this.latchB & 0xff00) | value; break;
      case 7:
        this.latchB = (this.latchB & 0x00ff) | (value << 8);
        if (!(this.crb & 1)) this.counterB = this.latchB;
        break;
      case 8: case 9: case 10: case 11: this.tod[(register & 0x0f) - 8] = value; break;
      case 12: break;
      case 13:
        if (value & 0x80) this.mask |= value & 0x1f;
        else this.mask &= ~value & 0x1f;
        break;
      case 14:
        if (value & 0x10) this.counterA = this.latchA;
        this.cra = value & ~0x10;
        break;
      default:
        if (value & 0x10) this.counterB = this.latchB;
        this.crb = value & ~0x10;
        break;
    }
  }

  /** Counts `cycles` system cycles on whichever timers are running. */
  step(cycles) {
    this.cra = this.count('A', this.cra, cycles, FLAG_TIMER_A);
    this.crb = this.count('B', this.crb, cycles, FLAG_TIMER_B);
  }

  // Counts one timer and returns its control register: an underflow flags it, reloads it and, in one-shot mode,
  // stops it.
  count(timer, control, cycles, flag) {
    if (!(control & 1)) return control;
    const latch = timer === 'A' ? this.latchA : this.latchB;
    let counter = (timer === 'A' ? this.counterA : this.counterB) - cycles;
    if (counter < 0) {
      this.flags |= flag;
      if (control & 0x08) {
        counter = latch;
        control &= ~1;
      } else {
        const period = latch + 1;
        counter = ((counter % period) + period) % period;
      }
    }
    if (timer === 'A') this.counterA = counter;
    else this.counterB = counter;
    return control;
  }
}
