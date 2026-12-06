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
        and #$60
        beq control_byte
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
        jmp move_right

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
        .byte $08, $09, $0d, $8d, $0e, $8e, $11, $91, $1d, $9d, $12, $92, $13, $93
control_end

control_jump
        .word control_lock - 1, control_unlock - 1, control_return - 1, control_return - 1
        .word control_lower - 1, control_upper - 1, move_down - 1, control_up - 1
        .word move_right - 1, control_left - 1, control_reverse - 1, control_plain - 1
        .word control_home - 1, clear_screen - 1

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

; Carriage return: to the start of the next row, with reverse printing and quote mode off.
control_return
        lda #0
        sta $c7
        sta $d4
        sta $d8
        beq next_row

control_home
        lda #0
        sta $d3
        sta $d6
        beq cursor_pointers

control_up
        lda $d6
        beq control_up_end
        dec $d6
        jmp cursor_pointers
control_up_end
        rts

; Left: from column 0 to the end of the row above, and nothing at home.
control_left
        lda $d3
        beq control_left_wrap
        dec $d3
        rts
control_left_wrap
        lda $d6
        beq control_up_end
        dec $d6
        jsr cursor_pointers
        lda $d5
        sta $d3
        rts

; One column right; past the last column of the row, to the start of the next.
move_right
        inc $d3
        lda $d5
        cmp $d3
        bcs control_up_end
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

; Points $D1/$D2 and $F3/$F4 at the cursor's row and sets $D5, for the row in $D6.
cursor_pointers
        lda #0
        sta $d1
        lda #4
        sta $d2
        ldx $d6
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
        lda #39
        sta $d5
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
scroll_up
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
        lda $d6
        beq scroll_end
        dec $d6
scroll_end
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
