# Tank Wars ROMs: BASIC

An annex of [the ROMs' design](../own-roms.md). It specifies the BASIC ROM in `roms/basic/`: where its source comes
from, and each change that makes it Commodore 64 BASIC V2.

## Source

Commodore 64 BASIC V2 is Microsoft's BASIC for the 6502 with Commodore's changes. Microsoft published that source,
version 1.1 of 1978, under the MIT License; it holds the configuration Microsoft built for Commodore's PET
(`REALIO=3`).

- `vendor/ms-basic/m6502.asm` is that file, byte for byte, with its `LICENSE`.
- `tools/basic-port.mjs` ports it to 64tass, mechanically: `node tools/basic-port.mjs vendor/ms-basic/m6502.asm
  <out>` keeps 188 conditional blocks, drops 109, and assembles to 8455 bytes. `roms/basic/macros.asm` holds the
  source's macros.
- `roms/basic/basic.asm` and `roms/basic/tail.asm` began as that output. Every change since is the project's own,
  made from this document, and carries or sits under a comment that begins `; C64:` and names what it does. A line
  the port translated wrongly is corrected in place under a comment that begins `; PORT:` and says what Microsoft's
  source has.

Labels are Microsoft's, cut to six characters as its assembler did, in upper case. Never copy a line from a
Commodore ROM listing or disassembly into these files ([provenance](../own-roms.md#provenance)).

## Layout

| From | To | File | Holds |
| --- | --- | --- | --- |
| page zero, page one | | `basic/basic.asm` | The variables, as `.virtual` blocks |
| `$A000` | `$A003` | `basic/basic.asm` | `.word $E394, $E37B`: the cold and warm start, which emulators also know the ROM by |
| `$A004` | `$A00B` | `basic/basic.asm` | `.text "TANKWARS"` |
| `$A00C` | `$BFFF` | `basic/basic.asm` | From `STMDSP`, the statement table, to the routine before `SQR` |
| `$E006` | `$E37A` | `basic/tail.asm` | From `SQR` to the end of `ATN`'s constants |

`roms/c64.asm` fails the build when `basic.asm` passes `$C000` or `tail.asm` passes `$E37B`, and fills what is left
of the BASIC ROM with `$AA`. Microsoft's `INIT`, the last routine of its source, is not in either file:
[start-up](#start-up) replaces it.

Bytes `$BF52/$BF53` of the BASIC ROM and `$E4B9/$E4BA` of the KERNAL ROM must not both be `$4F $52`: vc64web reads
that as another maker's ROM. `tools/roms-build.mjs` fails on it.

## Memory

The variables sit where the C64's published memory map has them. The port's page zero begins at 0 with the PET's
layout; these changes make it the C64's:

| Change | Result |
| --- | --- |
| The block begins at `$03`, with `ADRAY1 .word ?` and `ADRAY2 .word ?` in place of `USRPOK jmp FCERR` | `CHARAC` is `$07`, `ENDCHR` `$08` |
| `TRMPOS .fill 1` and `VERCK .fill 1` follow `ENDCHR` | `COUNT` is `$0B`, `VALTYP` `$0D`, `TANSGN` `$12` |
| `CNTWFL`, `LINWID` and `NCMWID` are gone | `CHANNL` is `$13`, `LINNUM` `$14`, `TXTTAB` `$2B`, `VARTAB` `$2D`, `MEMSIZ` `$37`, `FACEXP` `$61`, `CHRGET` `$73`, `TXTPTR` `$7A`, `RNDX` `$8B` |

Microsoft's `TRMPOS`, the cursor's column, is the KERNAL's `$D3`: every use of it in the code becomes `PNTR`,
defined as `$D3`, and the name `TRMPOS` goes to `$09`, which the map lists and the code doesn't use.

Constants: `ROMLOC` `$A000`, `RAMLOC` `$0800`, `BUF` `$0200`, `BUFLEN` 89, `LINLEN` 40, `CLMWID` 10, `STKEND` `$01FB`,
`CQTIMR` `$A0`, `CQSTAT` `$90`, `CQHTIM` `$DC04`. `USRPOK` is `$0310`: the `JMP` of the `USR` function, with its
address at `$0311`.

Six vectors at `$0300`, which [start-up](#start-up) fills, let programs take over parts of BASIC. Each is taken with
a `jmp ($03xx)` placed where the routine begins, the label moving to the instruction after it:

| Vector | Routine | Label after the jump |
| --- | --- | --- |
| `$0300` | `ERROR`: print an error, X its number | `IERROR` |
| `$0302` | `MAIN`: read a line in direct mode | `IMAIN` |
| `$0304` | `CRUNCH`: turn a line's words into tokens | `ICRNCH` |
| `$0306` | `QPLOP`: `LIST` prints a token | `IQPLOP` |
| `$0308` | `GONE`: run the next statement | `IGONE` |
| `$030A` | `EVAL`: read one operand of an expression | `IEVAL` |

`SYS` passes the registers through `$030C` (A), `$030D` (X), `$030E` (Y) and `$030F` (the status).

## Errors

`ERROR` takes a number in X, not Microsoft's two-letter code. Its table is 30 addresses of messages, each message
ending with its last character plus `$80`:

| X | Message | X | Message | X | Message |
| --- | --- | --- | --- | --- | --- |
| 1 | `TOO MANY FILES` | 11 | `SYNTAX` | 21 | `ILLEGAL DIRECT` |
| 2 | `FILE OPEN` | 12 | `RETURN WITHOUT GOSUB` | 22 | `TYPE MISMATCH` |
| 3 | `FILE NOT OPEN` | 13 | `OUT OF DATA` | 23 | `STRING TOO LONG` |
| 4 | `FILE NOT FOUND` | 14 | `ILLEGAL QUANTITY` | 24 | `FILE DATA` |
| 5 | `DEVICE NOT PRESENT` | 15 | `OVERFLOW` | 25 | `FORMULA TOO COMPLEX` |
| 6 | `NOT INPUT FILE` | 16 | `OUT OF MEMORY` | 26 | `CAN'T CONTINUE` |
| 7 | `NOT OUTPUT FILE` | 17 | `UNDEF'D STATEMENT` | 27 | `UNDEF'D FUNCTION` |
| 8 | `MISSING FILE NAME` | 18 | `BAD SUBSCRIPT` | 28 | `VERIFY` |
| 9 | `ILLEGAL DEVICE NUMBER` | 19 | `REDIM'D ARRAY` | 29 | `LOAD` |
| 10 | `NEXT WITHOUT FOR` | 20 | `DIVISION BY ZERO` | 30 | `BREAK` |

Microsoft's symbols take these numbers: `ERRNF` 10, `ERRSN` 11, `ERRRG` 12, `ERROD` 13, `ERRFC` 14, `ERROV` 15,
`ERROM` 16, `ERRUS` 17, `ERRBS` 18, `ERRDD` 19, `ERRDV0` 20, `ERRID` 21, `ERRTM` 22, `ERRLS` 23, `ERRBD` 24,
`ERRST` 25, `ERRCN` 26, `ERRUF` 27.

`ERROR`: when X has bit 7 set, go to `READY` with no message. Otherwise call `CLRCHN` (`$FFCC`) keeping X, set
`CHANNL` to 0, print a new line, `?`, the message, and `  ERROR` with two spaces; then, as Microsoft's code does,
` IN ` and the line number when a program was running, and `READY.`. Numbers 1 to 9 are also the KERNAL's own
[error numbers](kernal.md#channels).

Every call of the KERNAL's `CHKIN`, `CHKOUT`, `CHRIN`, `CHROUT`, `GETIN`, `OPEN` and `CLOSE` from BASIC checks the
carry on return: set, with A not 0, is `ERROR` with X = A; set with A 0 is the same path as the STOP key.

## Statements and Functions That Differ

- **`PRINT`, `POS`, `TAB(`, `SPC(` and the comma** use `PNTR`. A comma moves to the next column that is a multiple
  of 10.
- **A new line** (`CRDO`) sends 13, and then 10 only when `CHANNL` is 128 or more.
- **The messages** `READY.`, `BREAK`, `?EXTRA IGNORED` and `?REDO FROM START` keep the 13 and 10 Microsoft's source
  gives them: the [screen](kernal.md#the-screen) does nothing with 10.
- **`READY`** prints 13, 10, `READY.`, 13, 10, so `READY.` is on the row after the one the cursor is on. After a
  `PRINT` that ended its line the cursor is on an empty row, which stays blank above `READY.`; after an error
  message, `BREAK` or a listing, the cursor is still on their last row, and `READY.` is on the next one.
- **Line numbers** (`LINPRT`: `LIST`, ` IN ` and the banner) print with no space before them.
- **A typed line** is not followed by a second new line: the screen has already moved down.
- **`INLIN`** stops with `ERRLS` when a line passes `BUFLEN` characters.
- **`PEEK`** reads any address: the PET's refusal to read its ROM is gone.
- **`RND(0)`** takes its seed from `CQHTIM`: the CIA's timer and clock.
- **`TI`, `TI$`, `ST`** read the KERNAL's clock and status, through `CQTIMR` and `CQSTAT`.
- **`CLR`, `NEW` and `RUN`** close every file with `CLALL` (`$FFE7`), as Microsoft's code does through `CQCALL`.
- **The STOP key:** `ISCNTC` is a routine of its own, placed right before `STOP`: `jsr $FFE1`, then on into `STOP`
  with the KERNAL's flags, zero and carry both set while the key is down. The PET's KERNAL jumped into BASIC
  itself; the C64's only reports.
- **The `PRINT` of control-O**, Microsoft's switch that mutes output, is gone with `CNTWFL`.

Tokens are `$80` (`END`) to `$CB` (`GO`), and `$FF` for π, as the source's Commodore configuration has them:
`tools/basic-tokenize.mjs`, which tokenizes the game's listings, is the check.

## I/O Statements

In `roms/kernal/basic_io.asm`; the statement table's entries for `LOAD`, `SAVE`, `VERIFY`, `SYS`, `OPEN` and
`CLOSE` point at them, each as its address minus 1.

- **`SYS address`**: evaluate with `FRMNUM` and `GETADR`. Load A, X, Y and the status from `$030C`-`$030F`, call
  the address, and store all four back.
- **`LOAD`, `SAVE`, `VERIFY`** take `["name" [, device [, secondary]]]`. Defaults: an empty name, device 1,
  secondary 0, which go to the KERNAL first, through `SETNAM` and through `SETLFS` with logical number 0. Read the
  name with `FRMEVL` and `FRESTR`, each number with `GETBYT` after `CHKCOM`, and hand each one over as it is read,
  through `SETNAM` or `SETLFS` again: BASIC writes none of the KERNAL's locations itself. The name comes first: a
  comma with no name before it is a syntax error.
  - `SAVE`: `$FFD8` with A = `TXTTAB`'s address, X and Y = `VARTAB`.
  - `LOAD` and `VERIFY`: `VERCK` = 0 or 1; `$FFD5` with A = `VERCK`, X and Y = `TXTTAB`.
  - A set carry is an error, as [above](#errors).
  - After `VERIFY`: status bit 4 is error 28; otherwise print a new line, `OK` and a new line, so what a program
    prints next begins on a row of its own.
  - After `LOAD`: any status bit but 6 is error 29. In direct mode, set `VARTAB` to X and Y, print the `REDDY`
    message and jump to `FINI`, which clears the variables, links the lines and goes on at `MAIN`. In a program,
    keep `VARTAB`, call `STXTPT`, `LNKPRG`, the `RESTORE` statement's routine and `STKINI`, and go on at `NEWSTT`:
    the loaded program runs from its start with the variables kept.
- **`OPEN file [, device [, secondary [, "name"]]]`**: defaults device 1, secondary 0, an empty name, handed
  over through `SETNAM` and `SETLFS` in the same way; then `$FFC0`. **`CLOSE file`**: `$FFC3`.

Direct mode is `CURLIN + 1` equal to `$FF`. `READY` sets the KERNAL's message flag `$9D` to `$80`; `LOAD`, `SAVE`
and `VERIFY` set it to 0 first when a program runs them, so only a typed command prints `SEARCHING` and the like.

The same file holds BASIC's calls of the KERNAL's `CHKIN`, `CHKOUT`, `CHRIN`, `CHROUT` and `GETIN`: `basic_chkin`,
`basic_chkout`, `basic_chrin`, `basic_chrout` and `basic_getin` each call the routine and return when the carry is
clear. With the carry set they go to `basic_io_error`: A not 0 is `ERROR` with X = A; A 0 sets the carry and jumps
to `STOP`, as the STOP key does. `basic_chkin` and `basic_chkout` return with X as it came, the file number, which
BASIC stores in `CHANNL` after the call: the KERNAL's `CHKIN` and `CHKOUT` change X.

## Start-up

In `roms/kernal/basic_init.asm`.

- **`basic_cold`**, behind `$E394`: set the stack pointer to `$FA`, the byte below `STKEND`'s low byte, where
  `STKINI` puts it too: `STKEND` itself holds the 0 that `basic_ram` stores, so no return address may lie there.
  Call `basic_vectors`, `basic_ram` and `basic_banner`; then call `SCRTCH`, from `basic_cold` itself because it
  resets the stack, and go to `READY`.
- **`basic_vectors`**: copy the six addresses `IERROR`, `IMAIN`, `ICRNCH`, `IQPLOP`, `IGONE`, `IEVAL` to `$0300`.
- **`basic_ram`**, which does what Microsoft's `INIT` did to RAM: store `$4C` at `JMPER` and at `USRPOK`, and
  `FCERR`'s address after `USRPOK`; `AYINT`'s address at `ADRAY1` and `GIVAYF`'s at `ADRAY2`. Copy `INITAT`'s bytes
  to `CHRGET` with the `MOVCHG` loop: the routine and `RND`'s seed. Store `STRSIZ` at `FOUR6`; 0 at `BITS`,
  `CHANNL`, `LASTPT + 1` and `STKEND`, the end of the stack, where `FNDFOR` stops; 1 at `BUF - 3` and `BUF - 4`;
  `TEMPST`'s address at `TEMPPT`; `$80` at `$9D`. `MEMBOT` (`$FF9C`, carry set) gives `TXTTAB`: store 0 at that
  address, then add 1. `MEMTOP` (`$FF99`, carry set) gives `MEMSIZ` and `FRETOP`. `INITAT`'s table and `MOVCHG`'s
  loop are Microsoft's, moved here from its `INIT`.
- **`basic_banner`**: print the banner; the number is `MEMSIZ` minus `TXTTAB`, through `LINPRT`. The banner's last
  byte is a 13: its memory line is 39 characters, so the cursor stays on that row until the 13 moves it to the
  start of the next, and `READY`'s own 13 leaves that row blank.
- **`basic_warm`**, behind `$E37B`: `CLRCHN`, `CHANNL` = 0, `STKINI`, enable interrupts, go to `READY`.

The banner is a blank line, six spaces and `**** TANK WARS BASIC V2 ****`, a blank line, and
` 64K RAM SYSTEM  38911 BASIC BYTES FREE`. After it, a blank line and `READY.`:

```text

      **** TANK WARS BASIC V2 ****

 64K RAM SYSTEM  38911 BASIC BYTES FREE

READY.
```

## What BASIC V2 Is Known For

The port keeps Microsoft's code where Commodore kept it, so its arithmetic, its string handling, its speed and
its long-known faults are BASIC V2's. [The design](../own-roms.md#rollout-and-phases) lists, by phase, what is
checked against the published behaviour of a C64 and what is still to be matched.

A number prints as Microsoft's `FOUT` makes it: nine digits, found by multiplying by 10 with `MUL10` until the
value is 99,999,999.9 or more, adding one half and taking the whole part. `MUL10` rounds its result to 32 bits each
time, so the ninth digit can be one away from the nearest. `ATN(1)*4` is π rounded to 32 bits, the bytes
`$82 $49 $0F $DA $A2`, and `PRINT ATN(1)*4` shows ` 3.14159266`: seven of its eight roundings go up. The constant π
(`$FF`) is one unit lower, `$82 $49 $0F $DA $A1`, and shows ` 3.14159265`. These are kept as Microsoft's code has
them.
