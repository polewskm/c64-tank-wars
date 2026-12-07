# Tank Wars ROMs: the KERNAL

An annex of [the ROMs' design](../own-roms.md). It specifies the KERNAL ROM in `roms/kernal/`: what each routine
does, at which address, with which memory locations. It is written from the C64's published interface: the jump
table, the vectors and the memory locations programs use. The code is the project's own
([provenance](../own-roms.md#provenance)).

Numbers with `$` are hexadecimal. "Status" is `$90`.

## Layout

`roms/c64.asm` assembles BASIC and the KERNAL as one program, from `$A000` to `$FFFF`; `tools/roms-build.mjs` cuts
`basic.rom` (`$A000`-`$BFFF`) and `kernal.rom` (`$E000`-`$FFFF`) out of it. KERNAL labels are lower case with
underscores; the ported BASIC's are upper case; 64tass is run case-sensitive, so they never meet.

`roms/c64.asm` includes the files below in this order. An anchor is an address programs or an emulator rely on:
`#anchor $e544` fails the build when the code before it runs past the address, and fills the gap up to it with
`$FF`. Each file places its own anchors, so `roms/c64.asm` holds only the macro and the includes.

| From | To | File | Holds |
| --- | --- | --- | --- |
| `$E000` | `$E005` | `kernal/head.asm` | `lda #$93`, `jsr $FFD2`, `rts`: clears the screen |
| `$E006` | `$E37A` | `basic/tail.asm` | The ported BASIC's last routines, [basic.md](basic.md#layout) |
| `$E37B` | `$E37D` | `kernal/basic_init.asm` | `jmp basic_warm` |
| `$E37E` | `$E393` | | Free |
| `$E394` | `$E543` | `kernal/basic_init.asm` | `jmp basic_cold`, then BASIC's start-up, [basic.md](basic.md#start-up) |
| `$E544` | `$EA30` | `kernal/screen.asm` | `jmp clear_screen`, then the screen: output, scrolling, the cursor |
| `$EA31` | `$EA80` | `kernal/irq.asm` | The interrupt handler's body |
| `$EA81` | `$EA86` | `kernal/irq.asm` | `pla`, `tay`, `pla`, `tax`, `pla`, `rti` |
| `$EA87` | `$F6BB` | `kernal/keyboard.asm`, `kernal/editor.asm`, `kernal/channel.asm`, `kernal/serial.asm`, `kernal/loadsave.asm` | `jmp scan_keyboard`, then the keyboard, line input, the channels, the serial bus, `LOAD` and `SAVE` |
| `$F6BC` | `$F6EC` | `kernal/time.asm` | `read_stop_row`, then the clock |
| `$F6ED` | `$FCE1` | `kernal/time.asm`, `kernal/basic_io.asm`, `kernal/pool.asm` | `jmp stop_default`, then BASIC's I/O statements ([basic.md](basic.md#io-statements)), the small routines (`setlfs`, `setnam`, `readst`, `setmsg`, `settmo`, `memtop`, `membot`, `iobase`) and whatever a fuller region hands on |
| `$FCE2` | `$FE42` | `kernal/init.asm` | `jmp reset`, then reset, `RESTOR`, `VECTOR`, `RAMTAS`, `IOINIT`, `set_timer` and `CINT` |
| `$FE43` | `$FE46` | `kernal/nmi.asm` | `sei`, `jmp ($0318)` |
| `$FE47` | `$FE65` | `kernal/nmi.asm` | `jmp nmi_default` |
| `$FE66` | `$FEBB` | `kernal/nmi.asm` | `warm_start` |
| `$FEBC` | `$FEC1` | `kernal/nmi.asm` | `pla`, `tay`, `pla`, `tax`, `pla`, `rti` |
| `$FEC2` | `$FF47` | `kernal/nmi.asm` | `nmi_default`'s body |
| `$FF48` | `$FF5A` | `kernal/table.asm` | `irq_entry` |
| `$FF5B` | `$FF7F` | `kernal/table.asm` | `jmp cint` |
| `$FF80` | `$FF80` | `kernal/table.asm` | The version byte, `$03` |
| `$FF81` | `$FFF5` | `kernal/table.asm` | [The jump table](#the-jump-table) |
| `$FFF6` | `$FFF9` | `kernal/table.asm` | `$FF` four times |
| `$FFFA` | `$FFFF` | `kernal/table.asm` | The vectors: `$FE43`, `$FCE2`, `$FF48` |

When a region overflows, 64tass names it. The fix is always the same: move whole routines from the end of the
region's last file into `kernal/pool.asm`, until the region fits. When `kernal/pool.asm`'s region overflows, the
step stops and escalates.

## Memory Locations

The KERNAL keeps its state where the C64's published memory map says it is, because programs read and write these
locations. It uses none of the locations that map leaves to programs: `$02`, `$FB`-`$FE`, `$02A7`-`$02FF`,
`$0334`-`$033B` and `$03FC`-`$03FF`. A routine that needs a work pointer of its own takes `$AC/$AD` and
`$AE/$AF`; the interrupt handler uses neither.

| Address | Name | Holds |
| --- | --- | --- |
| `$90` | `status` | The I/O status, [iec.md](iec.md#status) |
| `$91` | `stop_row` | The keyboard row with STOP, as last read: `$7F` while STOP is down |
| `$94` | | Bit 7 set while `$95` holds a byte waiting to be sent on the serial bus |
| `$95` | | That byte |
| `$98` | | How many files are open |
| `$99` | | The input device: 0 is the keyboard |
| `$9A` | | The output device: 3 is the screen |
| `$9D` | | Messages: bit 7 lets `SEARCHING` and the like print, bit 6 lets `I/O ERROR #` print |
| `$A0`-`$A2` | | The clock: jiffies, 1/60 s, highest byte first |
| `$A3`-`$A5` | | Work bytes of the serial bus |
| `$AC`-`$AF` | | Work pointers: `$AE/$AF` is the address after the last byte loaded |
| `$B7` | | The file name's length |
| `$B8`, `$B9`, `$BA` | | The logical file number, the secondary address, the device |
| `$BB/$BC` | | The file name's address |
| `$C1/$C2`, `$C3/$C4` | | `SAVE`'s start address; `LOAD`'s target address |
| `$C5` | | The key number of the last scan, 64 for none |
| `$C6` | | How many characters are in the keyboard buffer |
| `$C7` | | Not 0 while reverse printing is on |
| `$C8` | | The column after the last one line input returns |
| `$C9`, `$CA` | | The row and column where line input began |
| `$CB` | | The key number of this scan, 64 for none |
| `$CC` | | 0 while the cursor blinks |
| `$CD` | | The cursor's countdown, from 20 |
| `$CE` | | The character under the cursor |
| `$CF` | | Not 0 while the cursor is showing its reversed phase |
| `$D0` | | Not 0 while line input returns characters from the screen |
| `$D1/$D2` | | The screen address of the first row of the cursor's logical line |
| `$D3` | | The cursor's column in its logical line, 0 to 79 |
| `$D4` | | Not 0 in quote mode |
| `$D5` | | The logical line's last column: 39 or 79 |
| `$D6` | | The screen row the cursor is on, 0 to 24: the line's second row when `$D3` is 40 or more |
| `$D7` | | The byte `print_screen` is printing |
| `$D8` | | How many inserted characters are still open |
| `$D9`-`$F1` | | One byte per screen row: bit 7 set when the row begins a logical line |
| `$F3/$F4` | | The colour RAM address of the first row of the cursor's logical line |
| `$0259`-`$0262`, `$0263`-`$026C`, `$026D`-`$0276` | | The open files' logical numbers, devices and secondary addresses |
| `$0277`-`$0280` | | The keyboard buffer |
| `$0281/$0282`, `$0283/$0284` | | The bottom and the top of memory: `$0800` and `$A000` |
| `$0285` | | The serial time-out flag `SETTMO` sets |
| `$0286` | | The colour of what is printed: 14 at start |
| `$0287` | | The colour under the cursor |
| `$0288` | | The screen's page: `$04` |
| `$0289` | | The keyboard buffer's size: 10 |
| `$028A` | | Key repeat: 0 repeats space, the cursor keys and INST/DEL; `$80` every key; `$40` none |
| `$028B`, `$028C` | | The repeat's countdowns: 4 scans between repeats, 16 before the first |
| `$028D`, `$028E` | | SHIFT (1), C= (2) and CTRL (4) in this scan, and in the last |
| `$0291` | | Bit 7 set stops SHIFT with C= from switching the character set |
| `$02A6` | | 1 on a PAL machine, 0 on NTSC |
| `$0314`-`$0333` | | [The vectors](#vectors) |

## Reset

`reset`, at `$FCE2` and the reset vector: disable interrupts, clear decimal mode, set the stack pointer to `$FF`.
If `$8004`-`$8008` hold `$C3 $C2 $CD $38 $30`, jump through `($8000)`. Otherwise call `IOINIT`, `RAMTAS`, `RESTOR`
and `CINT`, enable interrupts and jump through `($A000)`. From reset to BASIC's `READY.` takes under 2,000,000
cycles: an emulator starts typing after 2,700,000.

- **`IOINIT`** `$FF84`: both CIAs: interrupt masks off (`$7F` to `$DC0D` and `$DD0D`), timers stopped. CIA 1:
  `$DC02` = `$FF`, `$DC03` = `$00`, `$DC00` = `$7F`. CIA 2: `$DD02` = `$3F`, `$DD03` = `$00`, `$DD00` = `$07`. The
  CPU port: `$01` = `$E7`, then `$00` = `$2F`. `$D418` = 0. Then `set_timer`: CIA 1 timer A's latch to `$4025` when
  `$02A6` is 1 and `$4295` when it is 0, `$DC0D` = `$81`, `$DC0E` = `$11`: 60 interrupts a second on either machine.
- **`RAMTAS`** `$FF87`: clear `$0002`-`$0101` and `$0200`-`$03FF`. Find the first page from `$0400` whose first
  byte doesn't keep `$55` and then `$AA`, restoring each byte tried: its address is the top of memory, `$A000` on a
  C64. Set `$0281/$0282` to `$0800`, `$0288` to `$04` and `$B2/$B3` to `$033C`. It leaves `$02A6` alone: save it
  before the clear and put it back.
- **`RESTOR`** `$FF8A`: copy the 32 default [vectors](#vectors) to `$0314`. **`VECTOR`** `$FF8D`: with carry set,
  copy `$0314`-`$0333` to the address in X (low) and Y; with carry clear, copy from there.
- **`CINT`** `$FF81`: `screen_init`, then find the machine: wait until `$D011` bit 7 is set, then watch `$D012`
  while that bit stays set: a line number of `$20` or more (line 288) is PAL; set `$02A6`. Then `set_timer`.
- **`screen_init`**: `$0286` = 14, `$0289` = 10, `$028A` = 0, `$028B` = 4, `$028C` = 16, `$0291` = 0, `$CC` = 1,
  `$CD` = 20, `$9A` = 3, `$99` = 0. The VIC-II: `$D011` = `$1B`, `$D016` = `$C8`, `$D018` = `$15`, `$D015` = 0,
  `$D01A` = 0, `$D019` = `$0F`, `$D020` = 14, `$D021` = 6, `$D027`-`$D02E` = 1, 2, 3, 4, 5, 6, 7, 12. Then clear
  the screen.

## Interrupts

- **`irq_entry`** `$FF48`: push A, X and Y, in that order. Read the pushed status at `$0104,x` after `tsx`: with
  its bit 4 set, jump through `($0316)`; otherwise through `($0314)`.
- **The handler** `$EA31`: `udtim`; the cursor (below); `scan_keyboard`; read `$DC0D` to release the interrupt;
  jump to `$EA81`. It calls nothing below `$E000`: programs switch BASIC's ROM out.
- **The cursor**: when `$CC` is 0, count `$CD` down; at 0 set it to 20 and flip the character at the cursor
  between itself and itself with bit 7 flipped, keeping the original in `$CE` and the phase in `$CF`, and its
  colour between `$0287` and `$0286`.
- **`$EA81`** restores Y, X and A and returns: programs that hook `$0314` end by jumping here or to `$EA31`.
- **NMI** `$FE43`: `sei`, `jmp ($0318)`. **`nmi_default`**, behind `$FE47`: push A, X and Y; read `$DD0D`; if
  `$8004`-`$8008` hold `$C3 $C2 $CD $38 $30`, jump through `($8002)`; call `read_stop_row` and `STOP`; when STOP
  isn't down, jump to `$FEBC`; otherwise go on into `warm_start`.
- **`warm_start`** `$FE66`, also where `($0316)` points: `RESTOR`, `IOINIT`, `screen_init`, enable interrupts,
  jump through `($A002)`.
- **`$FEBC`** restores Y, X and A and returns.

### Vectors

`RESTOR` writes these to `$0314`-`$0333`: IRQ `$EA31`, BRK `$FE66`, NMI `$FE47`, then `open`, `close`, `chkin`,
`chkout`, `clrchn`, `chrin`, `chrout`, STOP `$F6ED`, `getin`, `clall`, the unused vector `$FE66`, `load` and
`save`: the addresses of the routines of those names, wherever they are assembled.

## The Keyboard

Eight columns on CIA 1 port A, eight rows on port B. A key's number is `column * 8 + row`; 64 means no key.

| | Row 0 | Row 1 | Row 2 | Row 3 | Row 4 | Row 5 | Row 6 | Row 7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Column 0** | DEL | RETURN | CRSR right | F7 | F1 | F3 | F5 | CRSR down |
| **Column 1** | 3 | W | A | 4 | Z | S | E | left SHIFT |
| **Column 2** | 5 | R | D | 6 | C | F | T | X |
| **Column 3** | 7 | Y | G | 8 | B | H | U | V |
| **Column 4** | 9 | I | J | 0 | M | K | O | N |
| **Column 5** | + | P | L | - | . | : | @ | , |
| **Column 6** | £ | * | ; | HOME | right SHIFT | = | ↑ | / |
| **Column 7** | 1 | ← | CTRL | 2 | SPACE | C= | Q | STOP |

`scan_keyboard`, behind `$EA87` and `SCNKEY` `$FF9F`, runs 60 times a second from the interrupt:

1. Write 0 to `$DC00`. If `$DC01` reads `$FF`, no key is down: `$CB` = 64, `$028D` = 0, `$028E` = 0, go to
   step 7.
2. For each column, write its bit as 0 and the others as 1 to `$DC00` and read `$DC01` until two reads agree. For
   each row bit that is 0: keys 15 and 52 set bit 0 of the new `$028D`, key 61 bit 1, key 58 bit 2; any other key
   becomes `$CB`, the last one found winning.
3. When `$028D` is 3 and `$028E` was not, and bit 7 of `$0291` is clear, flip bit 1 of `$D018`. Set `$028E`.
4. Pick the table: [control](#key-tables) when bit 2 is set, else C= when bit 1 is, else shifted when bit 0 is,
   else plain. The character is the table's byte for `$CB`; `$FF` means none.
5. A key that is the same as `$C5` repeats only if `$028A` lets it: count `$028C` down while it isn't 0; on the
   scan it reaches 0, and on every scan after, count `$028B` down, and put the character in the buffer each time
   `$028B` reaches 0, setting it back to 4. With the start values a held key repeats first on the 19th scan after
   it went down, then on every 4th. A key that differs from `$C5` goes into the buffer at once and sets `$028C`
   to 16. A key whose character is `$FF` skips this step and the next.
6. Into the buffer: when `$C6` is less than `$0289`, store the character at `$0277 + $C6` and add 1 to `$C6`.
7. `$C5` = `$CB`, and `$DC00` = `$7F`: the STOP key's column stays selected, which `read_stop_row` and the
   joysticks rely on.

### Key tables

Each table has 65 bytes, indexed by key number, the last `$FF`. In all four, key 15 and key 52 are `$FF` (SHIFT),
key 58 `$FF` (CTRL) and key 61 `$FF` (C=).

- **Plain:** DEL `$14`, RETURN `$0D`, CRSR right `$1D`, F7 `$88`, F1 `$85`, F3 `$86`, F5 `$87`, CRSR down `$11`,
  HOME `$13`, STOP `$03`, SPACE `$20`, £ `$5C`, ↑ `$5E`, ← `$5F`; every other key its ASCII character, letters in
  upper case (`$41`-`$5A`).
- **Shifted:** INST `$94`, shifted RETURN `$8D`, CRSR left `$9D`, F8 `$8C`, F2 `$89`, F4 `$8A`, F6 `$8B`, CRSR up
  `$91`, CLR `$93`, RUN `$FF`, shifted SPACE `$A0`; letters `$C1`-`$DA`; digits 1 to 9 `$21`-`$29`, 0 `$30`;
  `+` `$DB`, `-` `$DD`, `.` `$3E`, `:` `$5B`, `@` `$BA`, `,` `$3C`, £ `$A9`, `*` `$C0`, `;` `$5D`, `=` `$3D`,
  ↑ `$DE`, `/` `$3F`, ← `$5F`.
- **C=:** as shifted for the keys of column 0, HOME, `=`, ↑, `/`, `.`, `:`, `;`, `,`, ← and SPACE; digits 1 to 8
  `$81`, `$95`, `$96`, `$97`, `$98`, `$99`, `$9A`, `$9B`; 9 `$29`, 0 `$30`; `+` `$A6`, `-` `$DC`, £ `$A8`, `@`
  `$A4`, `*` `$DF`; letters A to Z: `$B0 $BF $BC $AC $B1 $BB $A5 $B4 $A2 $B5 $A1 $B6 $A7 $AA $B9 $AF $AB $B2 $AE
  $A3 $B8 $BE $B3 $BD $B7 $AD`; STOP `$FF`.
- **Control:** digits 1 to 8 `$90`, `$05`, `$1C`, `$9F`, `$9C`, `$1E`, `$1F`, `$9E`; 9 `$12`, 0 `$92`; a key whose
  plain character is `$40`-`$5F` gives that character and `$1F`; RETURN `$0D`; every other key `$FF`.

## The Screen

40 columns by 25 rows at `$0400`, colours at `$D800`. A logical line is one row or two: `$D9 + row` has bit 7 set
on the row that begins one. `print_screen` prints the byte in A at the cursor, keeps A, X and Y, and returns with
carry clear.

**Printable bytes** become screen codes: `$20`-`$3F` unchanged; `$40`-`$5F` minus `$40`; `$60`-`$7F` minus `$20`;
`$A0`-`$BF` minus `$40`; `$C0`-`$FE` minus `$80`; `$FF` is `$5E`. With `$C7` not 0, bit 7 is set. The code goes to
the screen and `$0286` to colour RAM, and the cursor moves right. `$22` flips `$D4`. When `$D8` is not 0 it counts
down.

**Moving right** after a character is printed at column 39 of a one-row logical line makes the line two rows: the
rows below move down one, the last falling off, a blank row opens and joins the line, `$D5` becomes 79, and the
cursor is at column 40, on the line's second row. On the bottom row the screen scrolls up one instead, and the new
bottom row joins the line. After a character at column 79 the cursor goes to the start of the next row, which
begins a new logical line, scrolling from the bottom row. Only a printed character makes a line longer: cursor
right never does. RETURN on that new line returns it alone, so a typed line of 80 characters is entered with cursor
left, which goes back to its column 79, and then RETURN.

**Control bytes** act when `$D4` and `$D8` are both 0. In quote mode only `$0D`, `$8D` and `$14` act; while `$D8`
is not 0 only `$0D` and `$8D` do. A control byte that doesn't act prints as a reversed character: `$00`-`$1F` as
screen code byte plus `$80`, `$80`-`$9F` as byte plus `$40`.

| Byte | Does |
| --- | --- |
| `$05`, `$1C`, `$1E`, `$1F`, `$81`, `$90`, `$95`-`$9C`, `$9E`, `$9F` | Sets `$0286`: `$90` 0, `$05` 1, `$1C` 2, `$9F` 3, `$9C` 4, `$1E` 5, `$1F` 6, `$9E` 7, `$81` 8, `$95` 9, `$96` 10, `$97` 11, `$98` 12, `$99` 13, `$9A` 14, `$9B` 15 |
| `$08`, `$09` | Sets, clears bit 7 of `$0291` |
| `$0D`, `$8D` | Moves to the start of the row after the logical line; clears `$C7`, `$D4` and `$D8` |
| `$0E`, `$8E` | Sets, clears bit 1 of `$D018`: lower case, upper case |
| `$11`, `$91` | Cursor down, up one screen row, keeping its column on the screen, so within a two-row line `$D3` changes by 40; down from the bottom row scrolls; up from the top row does nothing |
| `$1D`, `$9D` | Cursor right, left; right from its line's last column goes to the start of the next row, scrolling from the bottom row; left from column 0 goes to the last column of the logical line above, and does nothing at home |
| `$12`, `$92` | `$C7` = 1, `$C7` = 0 |
| `$13` | Home: row 0, column 0 |
| `$93` | Clears the screen and homes |
| `$14` | Delete: moves left and pulls the rest of the logical line left one, a space entering at its end; at the start of a logical line it only moves left |
| `$94` | Insert: when the logical line's last character is a space, pushes the rest right one, puts a space at the cursor and adds 1 to `$D8`; a full one-row line grows to two rows first, as moving right does; a full two-row line does nothing |
| any other | Nothing |

**Scrolling** moves every row up one, with its colours and its `$D9` byte, and blanks the bottom row; when the new
top row doesn't begin a logical line, it scrolls once more. The cursor's row goes up with it, and so does `$C9`,
the row where line input began: 1 less each time, unless its bit 7 is set, as it is once that row has left the top.

**Clearing** fills the screen with `$20`, colour RAM with `$0286`, sets bit 7 of every `$D9` byte and homes.

**`PLOT`** `$FFF0`: with carry set, X = `$D6` and Y = `$D3`. With carry clear, `$D6` = X and `$D3` = Y, and the
pointers follow. Every routine that moves the cursor leaves `$D1/$D2`, `$F3/$F4` and `$D5` right for its line.

**`SCREEN`** `$FFED` returns X = 40 and Y = 25. **`IOBASE`** `$FFF3` returns X = `$00` and Y = `$DC`.

## Line Input

`CHRIN` from the keyboard returns one logical line of the screen, a character a call, ending with `$0D`.

1. When `$D0` is 0, a line starts: `$C9` = `$D6` and `$CA` = `$D3`. To wait for a key, `$CC` = 0, so the cursor
   blinks, until `$C6` is not 0. Then, with interrupts off: `$CC` = 1; when `$CF` is not 0, the cursor's reversed
   phase is undone, the character in `$CE` going back to the cursor's place with the colour in `$0287`, and
   `$CF` = 0; and the first character leaves the buffer, the rest moving down. Interrupts go on again.
2. Any character but `$0D` is printed with `print_screen`; wait for the next key as in step 1.
3. On `$0D`: find the last column of the cursor's logical line that isn't a space; `$C8` is the column after it,
   0 on an empty line. When the line's first row is row `$C9`, reading starts at column `$CA`: what was on the
   line before the input began, such as a prompt, is left out, and a line with nothing from that column on
   returns only `$0D`. Otherwise it starts at column 0: a line the cursor was moved to is returned whole, and so
   is a prompt that ends on its line's second row, with the input after it. The cursor goes to that column:
   `$D3`, and `$D6` for the row that column is on. `$D0` = 1 and `$D4` = 0; `$CC` stays 1.
4. While `$D0` is not 0: when `$D3` is not less than `$C8`, set `$D0` to 0, print `$0D` and return `$0D`.
   Otherwise read the screen code at the cursor, move the cursor one column right in its line, `$D6` going to the
   line's second row at column 40, and return the code's byte: codes `$00`-`$1F` plus `$40`; `$20`-`$3F`
   unchanged; `$40`-`$5F` plus `$80`, except `$5E`, which is `$FF`; `$60`-`$7F` plus `$40`. Bit 7 of the code is
   dropped first; when it was set and `$D4` is not 0, the byte is the control byte instead: `$00`-`$1F` for codes
   `$80`-`$9F`, and `$80`-`$9F` for codes `$C0`-`$DF`. A `$22` flips `$D4`.

A call that finds `$D0` not 0 goes straight to step 4.

`CHRIN` from the screen, device 3: when `$D0` is 0, `$C8` is found as in step 3 and `$D0` = 1 and `$D4` = 0, the
cursor staying where it is; then step 4, so it returns the line from the cursor's place to its end, then `$0D`.
`GETIN` from the keyboard returns 0 when `$C6` is 0; otherwise, with interrupts off, the first character leaves
the buffer, the rest moving down, and it returns that character. It prints nothing and leaves the cursor alone.

## Channels

Up to ten files are open at once. A routine that ends without an error returns with carry clear. An error ends
the channels as `clrchn` does and returns with carry set and its number in A; when bit 6 of `$9D` is set, it
first prints `$0D`, `I/O ERROR #` and the number's digit with `print_screen`: nothing after them.

| Number | Error |
| --- | --- |
| 0 | Stopped with the STOP key |
| 1 | Too many files |
| 2 | File open |
| 3 | File not open |
| 4 | File not found |
| 5 | Device not present |
| 6 | Not input file |
| 7 | Not output file |
| 8 | Missing file name |
| 9 | Illegal device number |

Devices: 0 the keyboard, 3 the screen, 4 and above the serial bus. Devices 1 and 2, the tape and RS-232, give
error 5.

- **`SETLFS`** `$FFBA`: A to `$B8`, X to `$BA`, Y to `$B9`. **`SETNAM`** `$FFBD`: A to `$B7`, X and Y to
  `$BB/$BC`. **`READST`** `$FFB7`: A = `$90`. **`SETMSG`** `$FF90`: A to `$9D`. **`SETTMO`** `$FFA2`: A to `$0285`.
  **`MEMTOP`** `$FF99` and **`MEMBOT`** `$FF9C`: with carry set, X and Y = `$0283/$0284` or `$0281/$0282`; with
  carry clear, the other way.
- **`open`** `$FFC0`, the file `SETLFS` and `SETNAM` set: logical number 0 is error 6; a number already open,
  error 2; ten open, error 1; device 1 or 2, error 5, checked in that order, and none of them adds a file. Add the
  file after the last one and add 1 to `$98`: number, device, and secondary address with its bits 5 and 6 set.
  On the serial bus, when the name is not empty: `LISTEN`, `SECOND` with `$F0` plus the secondary address's low
  four bits, the name through `CIOUT`, `UNLSN`; status bit 7 after `LISTEN` is error 5.
- **`close`** `$FFC3`, A the logical number: a number that isn't open is no error. On the serial bus: `LISTEN`,
  `SECOND` with `$E0` plus the low four bits, `UNLSN`. Remove the file by moving the last one into its place.
- **`chkin`** `$FFC6`, X the logical number: not open is error 3. The keyboard and the screen become `$99`. On the
  serial bus: `TALK`, `TKSA` with the stored secondary address; status bit 7 is error 5; the device becomes `$99`.
- **`chkout`** `$FFC9`: not open is error 3; the keyboard is error 7; the screen becomes `$9A`. On the serial bus:
  `LISTEN`, `SECOND` with the stored secondary address; status bit 7 is error 5; the device becomes `$9A`.
- **`clrchn`** `$FFCC`: `UNLSN` when `$9A` is 4 or more, `UNTLK` when `$99` is; then `$9A` = 3 and `$99` = 0.
- **`chrin`** `$FFCF`, from the device in `$99`: [line input](#line-input) for devices 0 and 3. On the serial bus:
  13 when the status is not 0, else `ACPTR`. It keeps X and Y.
- **`getin`** `$FFE4`: the keyboard buffer for device 0; else as `chrin`. It keeps X and Y.
- **`chrout`** `$FFD2`, to the device in `$9A`: `print_screen` for device 3, `CIOUT` on the serial bus. It keeps
  A, X and Y.
- **`clall`** `$FFE7`: `$98` = 0, then `clrchn`.

The serial bus's own routines, `LISTEN` `$FFB1`, `TALK` `$FFB4`, `SECOND` `$FF93`, `TKSA` `$FF96`, `CIOUT`
`$FFA8`, `ACPTR` `$FFA5`, `UNLSN` `$FFAE` and `UNTLK` `$FFAB`, follow [iec.md](iec.md). `LISTEN` and `TALK` take
the device in A; `SECOND` and `TKSA` the whole byte to send in A, as `open`, `close`, `chkin` and `chkout` build
it; `CIOUT` the data byte in A, and `ACPTR` returns its byte in A. `CIOUT` holds each byte
back in `$95` until the next one comes, so `UNLSN` can send the last with EOI. Each clears the status's bits 0, 1
and 7 only when a new `LISTEN` or `TALK` begins; `open`, `LOAD` and `SAVE` set the status to 0 first.

## LOAD and SAVE

- **`LOAD`** `$FFD5`, A 0 to load or 1 to verify, X and Y the address to load to when the secondary address is 0:
  store them in `$93` and `$C3/$C4` and jump through `($0330)` to `load`. Devices 0 and 3 are error 9; 1 and 2
  error 5; an empty name is error 8. Print `SEARCHING FOR` and the name. `LISTEN`, `SECOND` `$F0`, the name,
  `UNLSN`; `TALK`, `TKSA` `$60`; read two bytes with `ACPTR`. Status bit 7 after `LISTEN` or after `TKSA` is error
  5, with nothing more sent. Status bit 1 after either byte is error 4, after `UNTLK` and the close below. The two
  bytes are the address, unless the secondary address is 0: then `$C3/$C4` is. Print `LOADING`, or `VERIFYING`.
  Then for each byte until status bit 6: `STOP`, which ends the load with error 0; `ACPTR`; store it, or compare it
  and set status bit 4 on a difference; move `$AE/$AF` on. `UNTLK`; close with `LISTEN`, `SECOND` `$E0`, `UNLSN`.
  Return with carry clear and X and Y = `$AE/$AF`.
- **`SAVE`** `$FFD8`, A the zero-page address of the start pointer, X and Y the address after the last byte:
  store them and jump through `($0332)` to `save`. Devices and the empty name as for `LOAD`. Print `SAVING` and the
  name. `LISTEN`, `SECOND` `$F1`, the name, `UNLSN`; status bit 7 is error 5. `LISTEN`, `SECOND` `$61`; `CIOUT` the
  start address, low byte first, then each byte, with `STOP` checked as for `LOAD`; `UNLSN`; close with `$E1`.
- **Messages**, printed only while bit 7 of `$9D` is set, each beginning on a new line: `SEARCHING FOR <name>`,
  `LOADING`, `VERIFYING`, `SAVING <name>`. Each is a `$0D` and the words: nothing after them.

## The Clock and the STOP Key

- **`udtim`** `$FFEA`: add 1 to the three-byte clock at `$A0`-`$A2`; at `$4F1A00`, 24 hours, it becomes 0. Then
  `read_stop_row`.
- **`read_stop_row`** `$F6BC`: read `$DC01` until two reads agree and store it in `$91`. It changes A only. With
  `$DC00` at `$7F`, as `scan_keyboard` leaves it, `$91` is `$7F` while STOP alone is down.
- **`RDTIM`** `$FFDE`: with interrupts off, A = `$A2`, X = `$A1`, Y = `$A0`. **`SETTIM`** `$FFDB`: the other way.
  Both return with interrupts on.
- **`stop_default`**, behind `$F6ED`, `($0328)` and `STOP` `$FFE1`: A = `$91`. When it is `$7F`: `clrchn`, `$C6` =
  0, and return with the zero flag and the carry set. Otherwise return with the zero flag clear.

## The Jump Table

Three bytes each from `$FF81`: `CINT`, `IOINIT`, `RAMTAS`, `RESTOR`, `VECTOR`, `SETMSG`, `SECOND`, `TKSA`,
`MEMTOP`, `MEMBOT`, `SCNKEY`, `SETTMO`, `ACPTR`, `CIOUT`, `UNTLK`, `UNLSN`, `LISTEN`, `TALK`, `READST`, `SETLFS`,
`SETNAM`, `OPEN`, `CLOSE`, `CHKIN`, `CHKOUT`, `CLRCHN`, `CHRIN`, `CHROUT`, `LOAD`, `SAVE`, `SETTIM`, `RDTIM`,
`STOP`, `GETIN`, `CLALL`, `UDTIM`, `SCREEN`, `PLOT`, `IOBASE`: the last at `$FFF3`.

`OPEN`, `CLOSE`, `CHKIN`, `CHKOUT`, `CLRCHN`, `CHRIN`, `CHROUT`, `STOP`, `GETIN` and `CLALL` are `jmp ($031A)`
to `jmp ($032C)`, in the order of [the vectors](#vectors). Every other entry is a `jmp` to its routine.
