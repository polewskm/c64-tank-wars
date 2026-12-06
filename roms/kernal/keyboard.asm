; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The keyboard: docs/designs/own-roms/kernal.md, sections "The Keyboard" and "Key tables".

#anchor $ea87
        jmp scan_keyboard

; Reads the keyboard matrix once, as the annex's seven steps say. It uses no zero-page work pointer, because the
; interrupt handler calls it; the registers are not kept.
scan_keyboard
        lda #0                  ; step 1: all columns on
        sta $dc00
        lda $dc01
        cmp #$ff
        bne scan_keys
        lda #64                 ; no key is down
        sta $cb
        lda #0
        sta $028d
        sta $028e               ; so the next press of SHIFT with C= flips the character set again
        jmp scan_done

scan_keys
        lda #64                 ; step 2: column by column
        sta $cb
        lda #0
        sta $028d
        ldx #0                  ; the number of the key the loop is at
        lda #$fe                ; the column's mask: its bit 0, the others 1
scan_column
        pha
        sta $dc00
scan_read
        lda $dc01               ; two reads agree
        cmp $dc01
        bne scan_read
        ldy #8
scan_row
        lsr a
        bcs scan_up            ; bit 1: the key is up
        cpx #15
        beq scan_shift
        cpx #52
        beq scan_shift
        cpx #61
        beq scan_cbm
        cpx #58
        beq scan_ctrl
        stx $cb                 ; the last key found wins
scan_up
        inx
        dey
        bne scan_row
        pla
        sec
        rol a                   ; the next column
        cpx #64
        bne scan_column
        jmp scan_modifiers

scan_shift
        pha
        lda $028d
        ora #1
        sta $028d
        pla
        jmp scan_up

scan_cbm
        pha
        lda $028d
        ora #2
        sta $028d
        pla
        jmp scan_up

scan_ctrl
        pha
        lda $028d
        ora #4
        sta $028d
        pla
        jmp scan_up

scan_modifiers
        lda $028d               ; step 3: SHIFT with C= switches the character set once per press
        cmp #3
        bne scan_flag_done
        cmp $028e
        beq scan_flag_done
        bit $0291
        bmi scan_flag_done
        lda $d018
        eor #2
        sta $d018
scan_flag_done
        lda $028d
        sta $028e

        ldy $cb                 ; step 4: the table
        lda $028d
        and #4
        beq scan_not_ctrl
        lda scan_control,y
        jmp scan_char
scan_not_ctrl
        lda $028d
        and #2
        beq scan_not_cbm
        lda scan_cbm_table,y
        jmp scan_char
scan_not_cbm
        lda $028d
        and #1
        beq scan_plain_key
        lda scan_shifted,y
        jmp scan_char
scan_plain_key
        lda scan_plain,y

scan_char
        cmp #$ff                ; no character
        beq scan_done
        tax
        lda $cb                 ; step 5
        cmp $c5
        bne scan_new
        lda $028a               ; the same key: $80 repeats every key, $40 none
        bmi scan_may_repeat
        asl a
        bmi scan_done
        txa                     ; 0: space, the cursor keys and INST/DEL
        ldy #6
scan_repeaters_loop
        cmp scan_repeaters,y
        beq scan_may_repeat
        dey
        bpl scan_repeaters_loop
        jmp scan_done
scan_may_repeat
        lda $028c               ; 16 scans, then 4 between repeats
        beq scan_rate
        dec $028c
        bne scan_done
scan_rate
        dec $028b
        bne scan_done
        lda #4
        sta $028b
        txa
        jmp scan_enter
scan_new
        lda #16                 ; a new key goes in at once
        sta $028c
        txa
scan_enter
        ldx $c6                 ; step 6
        cpx $0289
        bcs scan_done           ; the buffer is full
        sta $0277,x
        inc $c6
scan_done
        lda $cb                 ; step 7
        sta $c5
        lda #$7f
        sta $dc00
        clc
        rts

; The characters that repeat with $028A = 0.
scan_repeaters
        .byte $20, $1d, $9d, $11, $91, $14, $94

; The four tables, 65 bytes each, indexed by key number (column * 8 + row); key 64 is the last, $ff. One line per
; column: DEL RETURN CRSR-right F7 F1 F3 F5 CRSR-down / 3 W A 4 Z S E SHIFT / 5 R D 6 C F T X / 7 Y G 8 B H U V /
; 9 I J 0 M K O N / + P L - . : @ , / pound * ; HOME SHIFT = up-arrow / then 1 left-arrow CTRL 2 SPACE C= Q STOP.
scan_plain
        .byte $14, $0d, $1d, $88, $85, $86, $87, $11
        .byte $33, $57, $41, $34, $5a, $53, $45, $ff
        .byte $35, $52, $44, $36, $43, $46, $54, $58
        .byte $37, $59, $47, $38, $42, $48, $55, $56
        .byte $39, $49, $4a, $30, $4d, $4b, $4f, $4e
        .byte $2b, $50, $4c, $2d, $2e, $3a, $40, $2c
        .byte $5c, $2a, $3b, $13, $ff, $3d, $5e, $2f
        .byte $31, $5f, $ff, $32, $20, $ff, $51, $03
        .byte $ff
scan_plain_end
        .cerror scan_plain_end - scan_plain != 65, "the plain key table is not 65 bytes"

scan_shifted
        .byte $94, $8d, $9d, $8c, $89, $8a, $8b, $91
        .byte $23, $d7, $c1, $24, $da, $d3, $c5, $ff
        .byte $25, $d2, $c4, $26, $c3, $c6, $d4, $d8
        .byte $27, $d9, $c7, $28, $c2, $c8, $d5, $d6
        .byte $29, $c9, $ca, $30, $cd, $cb, $cf, $ce
        .byte $db, $d0, $cc, $dd, $3e, $5b, $ba, $3c
        .byte $a9, $c0, $5d, $93, $ff, $3d, $de, $3f
        .byte $21, $5f, $ff, $22, $a0, $ff, $d1, $ff
        .byte $ff
scan_shifted_end
        .cerror scan_shifted_end - scan_shifted != 65, "the shifted key table is not 65 bytes"

scan_cbm_table
        .byte $94, $8d, $9d, $8c, $89, $8a, $8b, $91
        .byte $96, $b3, $b0, $97, $ad, $ae, $b1, $ff
        .byte $98, $b2, $ac, $99, $bc, $bb, $a3, $bd
        .byte $9a, $b7, $a5, $9b, $bf, $b4, $b8, $be
        .byte $29, $a2, $b5, $30, $a7, $a1, $b9, $aa
        .byte $a6, $af, $b6, $dc, $3e, $5b, $a4, $3c
        .byte $a8, $df, $5d, $93, $ff, $3d, $de, $3f
        .byte $81, $5f, $ff, $95, $a0, $ff, $ab, $ff
        .byte $ff
scan_cbm_table_end
        .cerror scan_cbm_table_end - scan_cbm_table != 65, "the C= key table is not 65 bytes"

scan_control
        .byte $ff, $0d, $ff, $ff, $ff, $ff, $ff, $ff
        .byte $1c, $17, $01, $9f, $1a, $13, $05, $ff
        .byte $9c, $12, $04, $1e, $03, $06, $14, $18
        .byte $1f, $19, $07, $9e, $02, $08, $15, $16
        .byte $12, $09, $0a, $92, $0d, $0b, $0f, $0e
        .byte $ff, $10, $0c, $ff, $ff, $ff, $00, $ff
        .byte $1c, $ff, $ff, $ff, $ff, $ff, $1e, $ff
        .byte $90, $1f, $ff, $05, $ff, $ff, $11, $ff
        .byte $ff
scan_control_end
        .cerror scan_control_end - scan_control != 65, "the control key table is not 65 bytes"
