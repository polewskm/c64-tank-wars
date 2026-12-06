; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The screen: docs/designs/own-roms/kernal.md, section "The Screen".

#anchor $e544
        jmp clear_screen

; Prints the byte in A at the cursor and keeps A, X and Y. $D7 holds the byte meanwhile.
print_screen
        sta $d7
        pha
        txa
        pha
        tya
        pha
        jsr print_char
        pla
        tay
        pla
        tax
        pla
        clc
        rts

print_char
        lda $d7
        cmp #$22
        bne print_class
        lda #1
        ldx $d4
        beq print_quote
        lda #0
print_quote
        sta $d4
print_class
        lda $d7
        and #$60
        beq control_gate
        lda $d7
        cmp #$ff
        bne print_range
        lda #$5e
        bne print_store
; Bytes to screen codes: $C0-$FE minus $80, $A0-$BF and $40-$5F minus $40, $60-$7F minus $20, $20-$3F as they are.
print_range
        cmp #$c0
        bcs print_80
        cmp #$a0
        bcs print_40
        cmp #$60
        bcs print_20
        cmp #$40
        bcc print_store
print_40
        sbc #$40
        bcs print_store
print_20
        sbc #$20
        bcs print_store
print_80
        sbc #$80
print_store
        ldx $c7
        beq print_put
        ora #$80
print_put
        ldy $d3
        sta ($d1),y
        lda $0286
        sta ($f3),y
        lda $d8
        beq print_next
        dec $d8
print_next
        jsr step_right
        bcc print_done
        lda $d5
        cmp #79
        bne print_grow
        jmp next_row
print_grow
        jsr extend_line
        inc $d6
        jmp cursor_pointers
print_done
        rts

; A control byte acts outside quote mode and insert; $0D and $8D always act, $14 also in quote mode, and the rest print
; as reversed characters.
control_gate
        lda $d7
        and #$7f
        cmp #$0d
        beq control_byte
        lda $d8
        bne control_shown
        lda $d4
        beq control_byte
        lda $d7
        cmp #$14
        beq control_byte
control_shown
        lda $d7
        bmi control_high
        ora #$80
        bne print_store
control_high
        clc
        adc #$40
        bne print_store

; A control byte: a colour sets $0286, any other acts through the jump table, anything else does nothing.
control_byte
        lda $d7
        ldx #15
control_colour
        cmp colour_codes,x
        beq control_set_colour
        dex
        bpl control_colour
        ldx #control_end - control_list - 1
control_find
        cmp control_list,x
        beq control_go
        dex
        bpl control_find
        rts
control_set_colour
        stx $0286
        rts
control_go
        txa
        asl a
        tax
        lda control_jump + 1,x
        pha
        lda control_jump,x
        pha
        rts

; The control bytes that set the colour, the number of each being its colour.
colour_codes
        .byte $90, $05, $1c, $9f, $9c, $1e, $1f, $9e, $81, $95, $96, $97, $98, $99, $9a, $9b

control_list
        .byte $08, $09, $0d, $8d, $0e, $8e, $11, $91, $1d, $9d, $12, $92, $13, $93, $14, $94
control_end

control_jump
        .word control_lock - 1, control_unlock - 1, control_return - 1, control_return - 1
        .word control_lower - 1, control_upper - 1, control_down - 1, control_up - 1
        .word move_right - 1, control_left - 1, control_reverse - 1, control_plain - 1
        .word control_home - 1, clear_screen - 1, control_delete - 1, control_insert - 1

control_lock
        lda $0291
        ora #$80
        sta $0291
        rts

control_unlock
        lda $0291
        and #$7f
        sta $0291
        rts

control_lower
        lda $d018
        ora #$02
        sta $d018
        rts

control_upper
        lda $d018
        and #$fd
        sta $d018
        rts

control_reverse
        lda #1
        sta $c7
        rts

control_plain
        lda #0
        sta $c7
        rts

; Carriage return: past the whole logical line, with reverse printing, quote mode and insert off.
control_return
        lda #0
        sta $c7
        sta $d4
        sta $d8
        lda $d5
        cmp #79
        bne control_return_row
        lda $d3
        cmp #40
        bcs control_return_row
        inc $d6
control_return_row
        jmp next_row

control_home
        lda #0
        sta $d3
        sta $d6
        jmp cursor_pointers

; Down one screen row, keeping the column on the screen: within a two-row line $D3 changes by 40.
control_down
        lda $d3
        cmp #40
        bcc control_down_first
        sbc #40
        sta $d3
        jmp move_down
control_down_first
        lda $d5
        cmp #79
        bne control_down_go
        lda $d3
        clc
        adc #40
        sta $d3
control_down_go
        jmp move_down

; Up one screen row, the same way; nothing at the top row.
control_up
        lda $d6
        beq control_up_end
        lda $d3
        cmp #40
        bcc control_up_first
        sbc #40
        sta $d3
        bcs control_up_move
control_up_first
        ldx $d6
        lda $d8,x
        bmi control_up_move
        lda $d3
        clc
        adc #40
        sta $d3
control_up_move
        dec $d6
        jmp cursor_pointers
control_up_end
        rts

; Left: from column 0 to the last column of the logical line above, and nothing at home.
control_left
        lda $d3
        beq control_left_wrap
        dec $d3
        lda $d3
        cmp #39
        bne control_up_end
        dec $d6
        jmp cursor_pointers
control_left_wrap
        lda $d6
        beq control_up_end
        dec $d6
        jsr cursor_pointers
        lda $d5
        sta $d3
        rts

; Delete: moves left and pulls the rest of the logical line left one, a space entering at its end.
control_delete
        lda $d3
        beq control_left
        jsr control_left
        ldy $d3
control_delete_loop
        cpy $d5
        beq control_delete_end
        iny
        lda ($d1),y
        dey
        sta ($d1),y
        iny
        lda ($f3),y
        dey
        sta ($f3),y
        iny
        jmp control_delete_loop
control_delete_end
        lda #$20
        sta ($d1),y
        lda $0286
        sta ($f3),y
        rts

; Insert: a full one-row line grows to two rows first, a full two-row line does nothing; otherwise the rest of the
; line moves right one, a space opens at the cursor and $D8 counts it.
control_insert
        ldy $d5
        lda ($d1),y
        cmp #$20
        beq control_insert_go
        lda $d5
        cmp #79
        beq control_up_end
        jsr extend_line
        jsr cursor_pointers
control_insert_go
        ldy $d5
control_insert_loop
        cpy $d3
        beq control_insert_end
        dey
        lda ($d1),y
        iny
        sta ($d1),y
        dey
        lda ($f3),y
        iny
        sta ($f3),y
        dey
        jmp control_insert_loop
control_insert_end
        lda #$20
        sta ($d1),y
        lda $0286
        sta ($f3),y
        inc $d8
        rts

; One column right, onto the line's second row at column 40 of a two-row line. Carry is set when the cursor went past
; the line's last column, which it leaves at $D5 + 1.
step_right
        inc $d3
        lda $d5
        cmp $d3
        bcc step_past
        lda $d3
        cmp #40
        bne step_ok
        inc $d6
step_ok
        clc
        rts
step_past
        sec
        rts

; Cursor right: past the line's last column goes to the start of the next row.
move_right
        jsr step_right
        bcs next_row
        rts
next_row
        lda #0
        sta $d3

; One row down, scrolling from the bottom row.
move_down
        lda $d6
        cmp #24
        bcc move_down_row
        jsr scroll_up
move_down_row
        inc $d6

; Points $D1/$D2 and $F3/$F4 at the first row of the cursor's logical line and sets $D5, for the row in $D6.
cursor_pointers
        ldx $d6
        beq cursor_first
        lda $d9,x
        bmi cursor_first
        dex
cursor_first
        lda #39
        sta $d5
        cpx #24
        bcs cursor_rows
        lda $da,x
        bmi cursor_rows
        lda #79
        sta $d5
cursor_rows
        lda #0
        sta $d1
        lda #4
        sta $d2
        txa
        beq cursor_pointers_set
cursor_pointers_add
        lda $d1
        clc
        adc #40
        sta $d1
        bcc cursor_pointers_next
        inc $d2
cursor_pointers_next
        dex
        bne cursor_pointers_add
cursor_pointers_set
        lda $d1
        sta $f3
        lda $d2
        clc
        adc #$d4
        sta $f4
        rts

; Makes the one-row logical line the cursor is on two rows: the rows below move down one, or the screen scrolls on the
; bottom row, and the blank row joins the line. $D6 ends on the line's first row.
extend_line
        lda $d6
        cmp #24
        bcc extend_open
        jsr scroll_up
        jmp extend_join
extend_open
        ldx $d6
        inx
        jsr open_row
extend_join
        ldx $d6
        lda #0
        sta $da,x
        rts

; Opens a blank row at row X, 1 to 24: rows X to 23 move down one with their colours and $D9 bytes, the last row
; falling off. $AC-$AF are its pointers.
open_row
        stx $ac
        ldy #23
open_bits
        cpy $ac
        bcc open_bits_end
        lda $d9,y
        sta $da,y
        dey
        bpl open_bits
open_bits_end
        lda #24
        sec
        sbc $ac
        tax
        lda #$98
        sta $ac
        lda #$07
        sta $ad
        lda #$c0
        sta $ae
        lda #$07
        sta $af
        cpx #0
        beq open_blank
open_loop
        jsr open_copy
        lda $ad
        clc
        adc #$d4
        sta $ad
        lda $af
        clc
        adc #$d4
        sta $af
        jsr open_copy
        lda $ad
        sec
        sbc #$d4
        sta $ad
        lda $af
        sec
        sbc #$d4
        sta $af
        lda $ac
        sec
        sbc #40
        sta $ac
        bcs open_src
        dec $ad
open_src
        lda $ae
        sec
        sbc #40
        sta $ae
        bcs open_dst
        dec $af
open_dst
        dex
        bne open_loop
open_blank
        ldy #39
        lda #$20
open_blank_text
        sta ($ae),y
        dey
        bpl open_blank_text
        lda $af
        clc
        adc #$d4
        sta $af
        ldy #39
        lda $0286
open_blank_colour
        sta ($ae),y
        dey
        bpl open_blank_colour
        rts

; Copies one row of 40 bytes from ($AC) to ($AE).
open_copy
        ldy #39
open_copy_byte
        lda ($ac),y
        sta ($ae),y
        dey
        bpl open_copy_byte
        rts

; Copies 240 bytes from a higher address to a lower one, going up.
copy_up .macro
        ldx #0
-       lda \2,x
        sta \1,x
        inx
        cpx #240
        bne -
        .endm

; Moves every row up one with its colours and its $D9 byte, blanks the bottom row and takes the cursor's row up.
scroll_once
        #copy_up $0400, $0428
        #copy_up $04f0, $0518
        #copy_up $05e0, $0608
        #copy_up $06d0, $06f8
        #copy_up $d800, $d828
        #copy_up $d8f0, $d918
        #copy_up $d9e0, $da08
        #copy_up $dad0, $daf8
        ldx #39
scroll_blank
        lda #$20
        sta $07c0,x
        lda $0286
        sta $dbc0,x
        dex
        bpl scroll_blank
        ldx #0
scroll_bits
        lda $da,x
        sta $d9,x
        inx
        cpx #24
        bne scroll_bits
        lda #$80
        sta $f1
        lda $c9
        bmi scroll_row
        dec $c9
scroll_row
        lda $d6
        beq scroll_end
        dec $d6
scroll_end
        rts

; Scrolls once, and once more when the new top row continues a logical line.
scroll_up
        jsr scroll_once
        lda $d9
        bmi scroll_up_end
        jsr scroll_once
scroll_up_end
        rts

; Fills the screen with spaces and colour RAM with $0286, sets bit 7 of every $D9 byte and homes the cursor.
clear_screen
        ldx #0
clear_fill
        lda #$20
        sta $0400,x
        sta $04f0,x
        sta $05e0,x
        sta $06d0,x
        lda $0286
        sta $d800,x
        sta $d8f0,x
        sta $d9e0,x
        sta $dad0,x
        inx
        cpx #240
        bne clear_fill
        ldx #39
clear_last
        lda #$20
        sta $07c0,x
        lda $0286
        sta $dbc0,x
        dex
        bpl clear_last
        ldx #24
        lda #$80
clear_bits
        sta $d9,x
        dex
        bpl clear_bits
        lda #0
        sta $d3
        sta $d6
        jmp cursor_pointers

; With carry set X = row and Y = column; with carry clear they set the cursor.
plot
        bcc plot_set
        ldx $d6
        ldy $d3
        rts
plot_set
        stx $d6
        sty $d3
        jmp cursor_pointers

screen
        ldx #40
        ldy #25
        rts

; The screen's and the keyboard's settings, the VIC-II's registers and the sprites' colours, then clears the screen.
screen_init
        lda #14
        sta $0286
        lda #10
        sta $0289
        lda #0
        sta $028a
        sta $0291
        sta $99
        sta $d015
        sta $d01a
        lda #4
        sta $028b
        lda #16
        sta $028c
        lda #1
        sta $cc
        lda #20
        sta $cd
        lda #3
        sta $9a
        lda #$1b
        sta $d011
        lda #$c8
        sta $d016
        lda #$15
        sta $d018
        lda #$0f
        sta $d019
        lda #14
        sta $d020
        lda #6
        sta $d021
        ldx #7
screen_sprites
        lda sprite_colours,x
        sta $d027,x
        dex
        bpl screen_sprites
        jmp clear_screen

sprite_colours
        .byte 1, 2, 3, 4, 5, 6, 7, 12
