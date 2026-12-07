# Tank Wars ROMs: the Serial Bus

An annex of [the ROMs' design](../own-roms.md). It specifies the Commodore serial bus as the KERNAL in
`roms/kernal/serial.asm` and the drive's ROM in `roms/dos1541/` speak it: the standard protocol, at standard speed,
so each side also works with another maker's ROM on the other end.

## The Lines

Three lines, ATN, CLK and DATA. Each is high until a device pulls it low. Below, "pull" means drive low and
"release" means stop pulling; a released line is high only when every device has released it.

| Line | C64, CIA 2 port A `$DD00` | Drive, VIA 1 port B `$1800` |
| --- | --- | --- |
| ATN | bit 3 written 1 pulls | bit 7 reads 1 while ATN is low |
| CLK | bit 4 written 1 pulls; bit 6 reads 1 while CLK is high | bit 3 written 1 pulls; bit 2 reads 1 while CLK is low |
| DATA | bit 5 written 1 pulls; bit 7 reads 1 while DATA is high | bit 1 written 1 pulls; bit 0 reads 1 while DATA is low |

The C64 sets `$DD02`, the direction register, to `$3F`, and keeps bits 0 to 2 of `$DD00` as they are (the VIC-II's
bank and the RS-232 output). The drive sets `$1802` to `$1A`. Note the two sides read with opposite sense.

The drive's bit 4, ATNA, answers ATN in hardware: the drive pulls DATA whenever ATNA differs from bit 7. So the
moment the C64 pulls ATN, a drive whose ATNA is 0 pulls DATA without running any code.

Read a line twice until two reads agree before trusting it, on both sides: a line can change between the two
halves of a read. A look at one line alone, as in step 4 of [a byte](#a-byte), needs one read: one bit can't be
half read.

## Roles and Commands

The C64 is the controller. It pulls ATN and sends command bytes, to which every device listens:

| Byte | Command |
| --- | --- |
| `$20 + device` | LISTEN |
| `$3F` | UNLISTEN |
| `$40 + device` | TALK |
| `$5F` | UNTALK |
| `$60 + channel` | Secondary address: the data channel that follows |
| `$E0 + channel` | CLOSE the channel |
| `$F0 + channel` | OPEN the channel: the bytes that follow are its file name |

After a LISTEN and its secondary address the C64 releases ATN and talks: file-name or data bytes. After a TALK
and its secondary address the roles turn around and the drive talks.

## A Byte

Between bytes the talker pulls CLK and the listener pulls DATA.

1. **Ready to send.** The talker releases CLK.
2. **Ready for data.** The listener releases DATA, whenever it is ready: the talker waits without limit, and
   from step 1 until the byte is sent it serves no interrupt. The listener counts steps 3 and 4 from the moment
   it releases DATA: a talker away in an interrupt then makes the byte look like the last one, or misses the
   listener's answer in step 4.
3. **Not the last byte:** the talker pulls CLK within 200 µs of seeing DATA high. Both ROMs here wait about 60 µs.
4. **The last byte (EOI):** the talker leaves CLK high. When the listener has seen CLK high for 250 µs, it pulls
   DATA for at least 60 µs and releases it; the talker sees that, waits 40 µs and pulls CLK. The talker looks at
   DATA often enough to see an answer of 60 µs, and records a write time-out when none comes within 2500 µs.
5. **Eight bits, lowest first.** For each bit the talker, holding CLK, sets DATA: released for a 1, pulled for a 0.
   It waits at least 70 µs, releases CLK, holds everything for at least 80 µs, then pulls CLK and releases DATA.
   The listener reads DATA when it sees CLK go high.
6. **Accepted.** After the eighth bit the talker holds CLK and has released DATA. The listener pulls DATA within
   1000 µs. A talker that doesn't see DATA low in that time records a write time-out.
7. The talker waits at least 100 µs before the next byte.

The times are minimums both ROMs meet with room: the C64's CPU stops for 40 µs at a time while the screen is on, so
the drive's 80 µs hold in step 5 is what lets the C64 see every bit. For the answer in step 4 the KERNAL reads
DATA alone in a loop of 11 cycles, 256 times at most: with a stop between two looks they are 51 µs apart, where
a loop that reads the port twice, 31 cycles, is 71 µs apart and lets a 60 µs answer pass unseen.

## Under ATN

- **Start.** The C64 pulls CLK, then ATN, and releases DATA: CLK is low before ATN is, so a device that answers
  ATN at once never takes a CLK that is still high for "ready to send". Before LISTEN and TALK it then waits
  1000 µs and reads DATA. If DATA is high, no device answered: the status gets bit 7, "device not present", and the
  C64 releases ATN and CLK.
- **A number no device has.** Every device acknowledges every command byte, so beside another device the start
  finds DATA low. After such a LISTEN each byte ends in a write time-out, status bit 0. After such a TALK
  [the turnaround](#the-turnaround) finds no talker: status bit 7.
- **A command byte** is sent as [a byte](#a-byte), never with EOI, with ATN held low throughout.
- **A device** that sees ATN low stops what it is doing on the bus within 1000 µs, releases CLK, pulls DATA and
  listens. When the byte is not for it (another device's number, or a secondary address while it is not
  addressed), it stops pulling DATA once ATN goes high and stays off the bus until ATN is pulled again.
- **After LISTEN**, the C64 releases ATN and sends bytes as the talker.
- **After UNLISTEN or UNTALK**, the C64 releases ATN, then CLK and DATA, after 100 µs.

## The Turnaround

After TALK and its secondary address, with ATN still low and the last byte accepted:

1. The C64 pulls DATA, releases ATN, then releases CLK.
2. The drive, seeing ATN high, pulls CLK and releases DATA within 1000 µs, and holds CLK for at least 100 µs before
   it releases it, for its first byte or because it has nothing to send. The C64 watches CLK with interrupts off,
   so it sees those 100 µs, for at least 2000 µs. When CLK stays high all that time, no device took the talker's
   role: the status gets bit 7, "device not present", and the C64 releases DATA.
3. The drive is the talker and the C64 the listener: the drive sends [bytes](#a-byte).

A drive with nothing to send on that channel, such as after a file that wasn't found, does step 2, holds CLK for
100 µs, then releases CLK and DATA and goes idle. The C64, waiting in step 2 of [a byte](#a-byte) and then in step
4, sees no CLK after its EOI answer for another 250 µs and records a read time-out: status bit 1.

## The C64 Listening

`ACPTR`, the KERNAL's "read a byte", is the listener's half of [a byte](#a-byte):

1. Wait for CLK high (step 1), without limit.
2. Release DATA. Count up to 250 µs for CLK to go low. If it does, go to 4.
3. EOI: pull DATA for 60 µs, release it, set status bit 6, and count another 250 µs for CLK low. If it doesn't
   come, set status bit 1, the read time-out, pull DATA and return 13 (`$0D`).
4. Read eight bits: wait for CLK high, read DATA, wait for CLK low.
5. Pull DATA: accepted.

## Status

The KERNAL keeps the bus's status in `$90`, which `READST` returns and BASIC's `ST` reads:

| Bit | Value | Meaning |
| --- | --- | --- |
| 0 | 1 | Write time-out: the listener didn't accept a byte |
| 1 | 2 | Read time-out: the talker sent nothing |
| 6 | 64 | End of file: the byte just read was the last |
| 7 | 128 | Device not present |
