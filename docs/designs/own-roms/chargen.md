# Tank Wars ROMs: the Character Set

An annex of [the ROMs' design](../own-roms.md). It specifies the character ROM in `roms/chargen/`: 4096 bytes, two
sets of 256 characters of 8 by 8 pixels, drawn for this project.

## The File

`roms/chargen/glyphs.txt` holds the drawings. A line that begins with `;` is a comment, and an empty line between
two characters is skipped. Each character is a header line and eight rows:

```text
= 1 00 @
........
..####..
.##..##.
.##.###.
.##.###.
.##.....
..####..
........
```

The header is `=`, the set (1 or 2), the screen code as two hexadecimal digits, and a name for the reader. A row
is eight characters, `.` for the background and `#` for a pixel, the leftmost first.

`tools/chargen-build.mjs` writes the ROM:

- Set 1, the upper-case and graphics set, is bytes 0 to 2047; set 2, lower and upper case, bytes 2048 to 4095.
- The file draws codes `00` to `7F` of set 1. A character it calls generated ([below](#graphics)) needs no drawing.
- Codes `80` to `FF` of each set are codes `00` to `7F` with every pixel flipped.
- Set 2 is set 1 with these changes: codes `01` to `1A` are the lower-case letters, which the file draws as set 2;
  codes `41` to `5A` are set 1's codes `01` to `1A`, the upper-case letters; and the file may draw any other code
  of set 2 again.
- The tool fails on a header that isn't as above, a character with fewer than eight rows, a row that isn't eight
  `.` or `#`, a code above `7F`, a code drawn twice in one set, a set 1 drawing of a generated character, a set 2
  drawing of a code from `41` to `5A`, a set 1 code that is neither drawn nor generated, or a missing lower-case
  letter.

The first three bytes of the ROM, the top rows of `@`, are `$00 $3C $66`, as drawn above: emulators know a
character ROM by them.

## The Characters

Screen codes of set 1:

| Codes | Are |
| --- | --- |
| `00` | `@` |
| `01`-`1A` | `A` to `Z` |
| `1B`-`1F` | `[`, `£`, `]`, `↑`, `←` |
| `20`-`3F` | The ASCII characters space to `?` |
| `40`-`7F` | [Graphics](#graphics) |

Letters and digits are at most six pixels wide and seven high, in columns 1 to 6 and rows 0 to 6: column 0,
column 7 and row 7 stay empty, so neighbours never touch, except that a lower-case letter's descender uses row 7.
Strokes are two pixels wide where the shape allows, as a television needs. `0` differs from `O`, and `1` from `I`
and `l`.

## Graphics

Rows count 0 to 7 from the top and columns 0 to 7 from the left. `H(a-b)` fills rows a to b; `V(a-b)` fills
columns a to b; `+` adds shapes together. A half or a quadrant is 4 by 4 or 4 by 8 pixels. "Drawn" characters are in
the file; the tool generates the others.

| Code | Shape | Code | Shape | Code | Shape | Code | Shape |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `40` | `H(3-4)` | `50` | `H(0)` + `V(7)` | `60` | empty | `70` | `H(3-4)` from column 3 + `V(3-4)` from row 3 |
| `41` | drawn: spade | `51` | drawn: filled circle | `61` | `V(0-3)` | `71` | `H(3-4)` + `V(3-4)` to row 4 |
| `42` | `V(4)` | `52` | `H(6)` | `62` | `H(4-7)` | `72` | `H(3-4)` + `V(3-4)` from row 3 |
| `43` | `H(2)` | `53` | drawn: heart | `63` | `H(0)` | `73` | `V(3-4)` + `H(3-4)` to column 4 |
| `44` | `H(1)` | `54` | `V(0)` | `64` | `H(7)` | `74` | `V(0-1)` |
| `45` | `H(0)` | `55` | drawn: round corner, right and down | `65` | `V(0)` | `75` | `V(0-2)` |
| `46` | `H(5)` | `56` | drawn: diagonal cross | `66` | checkerboard | `76` | `V(5-7)` |
| `47` | `V(2)` | `57` | drawn: circle | `67` | `V(7)` | `77` | `H(0-1)` |
| `48` | `V(1)` | `58` | drawn: club | `68` | checkerboard in rows 4-7 | `78` | `H(0-2)` |
| `49` | drawn: round corner, left and down | `59` | `V(6)` | `69` | drawn: triangle, top left | `79` | `H(5-7)` |
| `4A` | drawn: round corner, right and up | `5A` | drawn: diamond | `6A` | `V(6-7)` | `7A` | `H(7)` + `V(7)` |
| `4B` | drawn: round corner, left and up | `5B` | `H(3-4)` + `V(3-4)` | `6B` | `V(3-4)` + `H(3-4)` from column 3 | `7B` | quadrant: bottom left |
| `4C` | `H(7)` + `V(0)` | `5C` | checkerboard in columns 0-3 | `6C` | quadrant: bottom right | `7C` | quadrant: top right |
| `4D` | drawn: diagonal, top left to bottom right | `5D` | `V(3-4)` | `6D` | `H(3-4)` from column 3 + `V(3-4)` to row 4 | `7D` | `H(3-4)` to column 4 + `V(3-4)` to row 4 |
| `4E` | drawn: diagonal, bottom left to top right | `5E` | drawn: π | `6E` | `H(3-4)` to column 4 + `V(3-4)` from row 3 | `7E` | quadrant: top left |
| `4F` | `H(0)` + `V(0)` | `5F` | drawn: triangle, top right | `6F` | `H(6-7)` | `7F` | quadrants: top left and bottom right |

A checkerboard sets the pixels whose row plus column is even. The round corners meet `40` and `5D` at the cell's
edges: each joins rows 3-4 at one side to columns 3-4 at the top or the bottom.

In set 2 the file draws `5E` and `5F` again as a full checkerboard and a diagonal hatch, `69` as a hatch the other
way, and `7A` as a check mark.
