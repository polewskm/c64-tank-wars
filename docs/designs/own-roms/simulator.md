# Tank Wars ROMs: the Test Machine

An annex of [the ROMs' design](../own-roms.md). It specifies `tools/c64sim/`: a Commodore 64 and a 1541 drive in
Node.js, small enough to read and exact enough to test the ROMs in `roms/` without a browser. It uses only Node's
built-in modules ([ADR-1001](../../decisions/1001-64tass-and-nodejs-build-every-program-and-disk.md)).

It is a test rig, not an emulator for play: it models what the ROMs and the game touch, and says so when a program
touches anything else.

## Files

| File | Exports | Holds |
| --- | --- | --- |
| `tools/c64sim/cpu6502.mjs` | `Cpu6502` | The NMOS 6502: every documented opcode, decimal mode, IRQ, NMI and the SO pin |
| `tools/c64sim/via6522.mjs` | `Via6522` | The drive's two VIAs: ports, timer 1, the interrupt flags, CA1 and CA2 |
| `tools/c64sim/cia6526.mjs` | `Cia6526` | The C64's two CIAs: ports, timers A and B, the interrupt register |
| `tools/c64sim/gcr.mjs` | `encodeGcr`, `decodeGcr`, `diskFromD64` | The 1541's group code and a disk's tracks as the head reads them |
| `tools/c64sim/drive1541.mjs` | `Drive1541` | The drive: its CPU, RAM, ROM, VIAs, motor, head and disk |
| `tools/c64sim/c64.mjs` | `C64` | The computer: its CPU, memory map, VIC-II and SID registers, CIAs, keyboard and bus |
| `tools/c64sim/machine.mjs` | `Machine`, `loadRoms` | A C64 with or without a drive, stepped together, with the helpers the tests use |

Every class takes plain `Uint8Array` ROM images and never reads a file; `loadRoms` is the one function that does.

## CPU

`new Cpu6502({ read, write })`, where `read(address)` returns a byte and `write(address, value)` stores one.

- State: `a`, `x`, `y`, `sp`, `pc`, the flags as booleans `n`, `v`, `d`, `i`, `z`, `c`, and `cycles`, a count that only
  grows.
- `reset()` loads `pc` from `$FFFC`, sets `i`, sets `sp` to `$FD` and adds 7 cycles.
- `step()` runs one instruction, or takes one pending interrupt instead, and returns the cycles it took.
- `irq` is a level: while it is true and `i` is clear, the next `step()` takes the interrupt through `$FFFE`.
  `nmi()` latches an edge, which the next `step()` takes through `$FFFA`. Both push `pc` and the flags with the break
  bit clear, set `i` and take 7 cycles. `BRK` pushes `pc + 2` and the flags with the break bit set.
- `setOverflow()` sets `v`: the drive's byte-ready line.
- Cycle counts are the documented ones, with the extra cycle for a page crossed on indexed reads and for a branch
  taken, and one more for a branch taken to another page.
- Decimal mode: `ADC` and `SBC` give the NMOS results for valid BCD operands.
- An undocumented opcode throws `Error("undocumented opcode $xx at $xxxx")`: no ROM in `roms/` uses one.

## C64

`new C64({ kernal, basic, chargen, ntsc = false })`.

### Memory

64 KB of RAM. The CPU port at `$00` (direction) and `$01` (data) picks what the CPU sees; a port bit that is an
input reads 1. With `l`, `h` and `c` the low three bits of the port's value:

| Address | Reads | Writes |
| --- | --- | --- |
| `$A000`-`$BFFF` | BASIC ROM when `l` and `h` are 1, else RAM | RAM |
| `$D000`-`$DFFF` | I/O when `c` is 1 and `l` or `h` is 1; the character ROM when `c` is 0 and `l` or `h` is 1; else RAM | I/O when `c` is 1 and `l` or `h` is 1; else RAM |
| `$E000`-`$FFFF` | KERNAL ROM when `h` is 1, else RAM | RAM |

### I/O

- `$D000`-`$D3FF`, the VIC-II: 64 registers, mirrored. A write stores the byte; a read returns it, except:
  registers 47 to 63 read `$FF`; `$D011` bit 7 and `$D012` give the raster line; `$D019` reads `$71` while the
  raster flag is latched and `$70` while it isn't; `$D01E` and `$D01F` read 0. The raster line advances every
  63 cycles and wraps at 312 (PAL), or every 65 cycles at 263 (`ntsc`). Each time the line advances to the compare
  value (`$D012`, bit 8 from `$D011` bit 7, as last written), the raster flag, bit 0 of `$D019`, latches,
  whatever `$D01A` holds, and stays until 1 is written to that bit: a program that leaves the interrupt off
  polls the flag to wait for a line, as the game's `wait_frame` does. The IRQ line is held while the flag is
  latched and `$D01A` bit 0 is set.
- Bad lines: while `$D011` bit 4 is set, on each line from 48 to 247 whose low three bits equal `$D011`'s low three
  bits, the C64's CPU loses 40 cycles: the machine adds them to the C64's cycle count without running it.
- `$D400`-`$D7FF`, the SID: writes are kept in `sid[0..28]` for tests; reads give 0.
- `$D800`-`$DBFF`, colour RAM: the low four bits are kept; the high four read 1.
- `$DC00`-`$DCFF`, CIA 1, and `$DD00`-`$DDFF`, CIA 2: 16 registers each, mirrored.
- `$DE00`-`$DFFF`: reads give `$FF`.

### CIAs

`Cia6526` models registers 0 to 3 (ports and directions), 4 to 7 (timers A and B, which count system cycles, in
one-shot or continuous mode, with force-load), 13 (the interrupt mask on write; on read the flags, which the read
clears, with bit 7 set when a flagged source is enabled) and 14 and 15 (the control registers: bit 0 starts a
timer, bit 3 is one-shot, bit 4 force-loads). Timer B counts cycles only. Registers 8 to 11, the time of day, hold
what is written; register 12 reads 0. CIA 1's interrupt drives the CPU's `irq`; CIA 2's drives `nmi()` on its
rising edge. `restoreKey()` on the machine also calls `nmi()`.

CIA 1's ports are the keyboard and the joysticks. `keys` is a set of key numbers 0 to 63, `column * 8 + row`, as
[kernal.md](kernal.md#the-keyboard) lists them. Port A's pins are the columns and port B's the rows:

- A pin of port B reads 0 when a pressed key joins its row to a column whose port A pin is 0, or when joystick 1
  pulls it (bits 0 to 4: up, down, left, right, fire).
- A pin of port A reads 0 when it is an output writing 0, when joystick 2 pulls it (bits 0 to 4), or when a pressed
  key joins its column to a row whose port B pin is an output writing 0.
- Every other pin reads 1.

CIA 2's port A carries the serial bus, as [iec.md](iec.md#the-lines) lays out; bits 0 to 2 read what was written.

## The serial bus

Three open-collector lines, `atn`, `clk` and `data`: a line is low when any device pulls it. The C64 pulls a line
while its CIA 2 port A bit (3 ATN, 4 CLK, 5 DATA) is an output writing 1; bit 6 reads 1 while `clk` is high and bit 7
reads 1 while `data` is high. The drive side is in [Drive](#drive). With no drive in the machine, nothing else
pulls a line.

## Drive

`new Drive1541({ rom, device = 8, bus, disk })`: `rom` is 16384 bytes, `bus` the serial bus the drive is on (the
C64's `bus`; a `SerialBus` of its own when left out) and `disk` what `diskFromD64` returns, or `null` for no disk.

- Members: `cpu`, `ram` (2048 bytes), `via1`, `via2`, `bus`, `disk`, `read(address)` and `write(address, value)`
  (memory as the drive's CPU sees it), `halfTrack`, `motor` and `led` (booleans), `position`, `cycles`, `step()`,
  `watchBus()` and `reset()`.
- `step()` runs one instruction of the drive's CPU, or takes a pending interrupt, adds the cycles it took to
  `cycles`, counts them on both VIAs' timers, turns the disk by them and returns them. `reset()` resets both VIAs
  and the CPU, sets `cycles` to 0, turns the motor and the LED off and releases the bus; the RAM, `halfTrack` and
  `position` stay as they are, and port A reads `$00` with no sync seen until the next byte passes the head.
- Memory: RAM at `$0000`-`$07FF`; VIA 1 at `$1800`-`$180F`; VIA 2 at `$1C00`-`$1C0F`; the ROM at `$C000`-`$FFFF`,
  and again at `$8000`-`$BFFF`. Any other address reads `$FF`: the RAM and the VIAs have no mirrors. A write
  anywhere but the RAM and the VIAs does nothing.
- `Via6522` models registers 0 to 3 (ports and directions), 4 to 7 (timer 1: counter and latch, one-shot or
  free-running by ACR bit 6), 11 (ACR, whose bit 0 the drive reads for VIA 2's port A), 12 (PCR), 13 (the flags:
  bit 6 timer 1, bit 1 CA1, bit 7 any enabled flag; writing a 1 clears a flag, and so does reading the timer's low
  counter for bit 6 and reading or writing port A for bit 1) and 14 (the enable mask, set and cleared through
  bit 7). Either VIA's enabled flag drives the drive CPU's `irq`.
- A port's pins: a bit whose direction bit is 1 is an output, and drives and reads the bit written; a bit whose
  direction bit is 0 is an input and drives nothing. So "written 1" below means an output bit written 1, and
  each of the drive's outputs is a bit of `orb & ddrb`: after `reset()`, with every bit an input, the drive pulls
  no line, the phase is 0, the motor and the LED are off and the bit rate is `00`. An input the lists below give
  no reading for reads 1.
- VIA 1 port B: bit 0 reads 1 while `data` is low; bit 1 written 1 pulls `data`; bit 2 reads 1 while `clk` is low;
  bit 3 written 1 pulls `clk`; bit 4 is ATNA; bits 5 and 6 read `device - 8`; bit 7 reads 1 while `atn` is low. The
  drive also pulls `data` whenever bit 7's state differs from ATNA: the hardware's answer to ATN. CA1 is flagged
  when `atn` goes low. Bits 0 and 2 read the lines as they stand, the drive's own pull included.
- `watchBus()` brings the drive up to date with the lines: it flags CA1 when `atn` is low and was high at the
  call before, pulls or releases `data` by bit 1 and by ATNA against `atn`, and sets the CPU's `irq`. The drive
  calls it when VIA 1's port B or its direction is written and before and after each instruction in `step()`,
  and the machine calls it after each C64 instruction: the answer to ATN needs no instruction of the drive's.
- VIA 2 port B: bits 0 and 1 are the stepper's phase, bit 2 the motor, bit 3 the LED, bit 4 reads 1 (not write
  protected) when a disk is in, bits 5 and 6 the bit rate, bit 7 reads 0 while a sync mark is under the head. Port A
  reads the last byte read from the disk while VIA 2's ACR bit 0, the port's latch, is set (`$1C0B`). With the bit
  clear it reads `$00`: a real port then follows the bits passing the head, so a ROM that reads it without the
  latch reads no byte, and the test machine makes that plain.
- The head: `halfTrack` runs from 0 (track 1) to 83 and starts at 34 (track 18). Writing a phase one more than the
  last, modulo 4, moves it up one; one less moves it down one; it stops at both ends. The last phase is the one
  port B drove before the write, 0 when the drive is made and after `reset()`. A write that leaves the phase as it
  is, or moves it by two, moves nothing, and so does a step at either end; the phase written is the last one all
  the same. An odd `halfTrack` is between tracks and reads nothing, and so does one above 68 (track 35).
- The disk turns while the motor bit is set, and stands still, with port A and the sync bit as they are, while it
  is clear. `position` counts the bytes that have passed the head, from 0: the byte that passes at position `p` is
  byte `p` modulo the ring's length of the ring under the head.
- `diskFromD64(bytes)` gives each of the 35 tracks as a ring of GCR
  bytes: for each sector, 5 bytes `$FF`, the header block (10 bytes: `encodeGcr` of `$08`, the checksum, the sector,
  the track, the second and the first id byte, `$0F`, `$0F`), 9 bytes `$55`, 5 bytes `$FF`, the data block (325
  bytes: `encodeGcr` of `$07`, the 256 data bytes, their exclusive-or, `$00`, `$00`) and 9 bytes `$55`. The header's
  checksum is the exclusive-or of the sector, the track and the two id bytes, which come from offsets `$A2` and
  `$A3` of track 18, sector 0. Tracks 1 to 17 have 21 sectors, 18 to 24 have 19, 25 to 30 have 18 and 31 to 35
  have 17.
- A byte passes the head every 26 cycles on tracks 1 to 17, 28 on 18 to 24, 30 on 25 to 30 and 32 on 31 to 35.
  The bit rate the ROM must select (port B bits 6 and 5) is `11`, `10`, `01` and `00` for those four zones. With
  the wrong bit rate, or between tracks, or with no disk, port A reads `$00`, no sync is seen and no byte is ready.
  The disk turns all the same, a byte's time being the one of the track under the head, 32 cycles past track 35.
  A byte arrives at the end of the instruction in which its time is up.
- Sync: bit 7 of port B reads 0 from the second byte of a run of `$FF` until the first other byte arrives. A byte
  that isn't part of a sync run is "ready" as it arrives: the drive calls the CPU's `setOverflow()` if VIA 2's PCR
  has bits 1 to 3 set (`(pcr & $0E) == $0E`). The first `$FF` of a run is not part of the sync run: it is ready
  as it arrives, as the one `$FF` a data block can hold is, and every later `$FF` of the run is not. The byte
  that ends the run is ready.
- `encodeGcr` turns each 4 bytes into 5: each nybble, high first, becomes five bits by this table, and the 40 bits
  are packed high bit first.

| Nybble | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Code | 01010 | 01011 | 10010 | 10011 | 01110 | 01111 | 10110 | 10111 | 01001 | 11001 | 11010 | 11011 | 01101 | 11101 | 11110 | 10101 |

## Machine

`new Machine({ kernal, basic, chargen, drive, disk, ntsc })`: `drive` is a 1541 ROM image or absent, `disk` a `.d64`
image or absent.

- `c64` is the computer and `drive` the drive, or `null`: a `Drive1541` with device number 8 on the C64's
  `bus`, made when `drive` is given, with `diskFromD64(disk)` as its disk when `disk` is given too. The tests
  read and set `c64.cpu`, `c64.ram` (the 64 KB
  under everything), `c64.read(address)` and `c64.write(address, value)` (memory as the CPU sees it), `c64.vic`
  (the 64 registers as last written), `c64.sid`, `c64.keys`, `c64.rasterLine`, and `drive.cpu`, `drive.ram`,
  `drive.halfTrack`, `drive.motor`, `drive.led`, `drive.disk` and the rest of the [drive](#drive)'s members.
- The C64 and the drive count the same cycles: `step()` runs one C64 instruction, calls the drive's `watchBus()`
  and then steps the drive while its `cycles` are below the C64's. `run(cycles)` and `runUntil` go by `step()`,
  and so does every helper below. Bus lines are read as they stand at each step.
- `reset()` resets both machines. `runUntil(test, limit)` runs until `test(machine)` is true, checked after each C64
  instruction, and throws `Error("no ... after <limit> cycles")`, with the screen's text, when `limit` C64 cycles
  pass first.
- `screenText()` gives the 25 lines of the screen at the address `$0288` names (page `$04` when that byte is 0),
  each screen code as a character (`@` for 0, `A`-`Z` for 1-26, codes 32 to 63 as ASCII, anything else `.`),
  with trailing spaces removed and the lines joined by `\n`.
- `waitForText(text, limit)` runs until `screenText()` holds `text`.
- `type(text)` puts PETSCII bytes into the keyboard buffer (`$0277`, count at `$C6`), at most 10 at a time, running
  until the buffer is empty before the next ones: `\r` is 13, the letters `a` to `z` are sent in upper case, and
  every other character is sent as its code, 0 to 255, so `'\x93'` clears the screen and `'\xff'` is BASIC's π.
- `press(keyNumber, cycles)` adds a key to `keys`, runs, and removes it: the keyboard matrix's own path.
- `joystick(port, { up, down, left, right, fire })` sets what joystick 1 or 2 pulls.
- `load(prg)` copies a `.prg` to its load address and, when that is `$0801`, sets `$2D/$2E`, `$2F/$30` and
  `$31/$32` to the address after it, as an emulator's "flash" does before it types `RUN`.
- `call(address, { a, x, y, carry }, limit = 2000000)` pushes a return address that lands on a `BRK` in unused
  RAM (`$033C`), sets `pc` and the registers, runs until that `BRK` is reached, and returns
  `{ a, x, y, carry, zero, cycles }`. It throws when `limit` cycles pass first.
- `idle(cycles)` runs the C64 in a loop of its own with interrupts on: it stores a `jmp` to itself at `$0334`,
  sets `pc` there, clears `i` and runs. Tests use it to let the interrupt work between calls.
- `loadRoms(names)` reads ROM images for tests: `loadRoms('tank-wars')` from `artifacts/roms/` (`kernal.rom`,
  `basic.rom`, `chargen.rom`, `dos1541.rom`) and `loadRoms('open-roms')` from `vendor/open-roms/`. A missing file
  throws an error that says to run `./build/build.ps1` first.

## What Checks the Rig Itself

The rig is trusted because software it didn't come with runs on it as it does on real emulators:

- the Open ROMs in `vendor/open-roms/` boot to their `READY.` prompt;
- under them, the game's assembly version, `artifacts/v1/tankwars.prg`, starts and turns sprites 0 and 1 on
  (`$D015` reads 3), as it does in vc64web;
- `diskFromD64` and `decodeGcr` round-trip every sector of `artifacts/v1/tankwars.d64`.

The last word is the real emulator: [`tools/site-try.mjs`](../own-roms.md#verification) plays the built site in a
browser.
