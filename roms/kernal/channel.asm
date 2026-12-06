; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The channels: docs/designs/own-roms/kernal.md, section "Channels".

; Looks for the logical number in A among the open files: carry clear and X the file's place, or carry set.
find_file
        ldx $98
find_next
        dex
        bmi find_none
        cmp $0259,x
        bne find_next
        clc
        rts
find_none
        sec
        rts

; Ends the channels with the error number in A: when bit 6 of $9D is set it prints $0D, I/O ERROR # and the digit
; first. Returns with carry set and the number in A.
io_error
        pha
        lda $9d
        and #$40
        beq io_error_end
        lda #$0d
        jsr print_screen
        ldx #0
io_error_text
        lda io_error_words,x
        jsr print_screen
        inx
        cpx #io_error_words_end - io_error_words
        bne io_error_text
        pla
        pha
        clc
        adc #$30
        jsr print_screen
io_error_end
        jsr clrchn
        pla
        sec
        rts

io_error_words
        .text "I/O ERROR #"
io_error_words_end

; The logical file, device and secondary address in $B8, $BA and $B9, with the file name in $B7 and $BB/$BC.
open
        lda #0
        sta $90
        lda $b8
        beq open_not_input
        jsr find_file
        bcc open_is_open
        lda $98
        cmp #10
        bcs open_too_many
        lda $ba
        cmp #1
        beq open_absent
        cmp #2
        beq open_absent
        ldx $98
        lda $b8
        sta $0259,x
        lda $ba
        sta $0263,x
        lda $b9
        ora #$60
        sta $026d,x
        inc $98
        lda $ba
        cmp #4
        bcc open_done
        lda $b7
        beq open_done
        lda $ba
        jsr listen
        lda $90
        bmi open_absent
        lda $b9
        and #$0f
        ora #$f0
        jsr second
        ldy #0
open_name
        tya
        pha
        lda ($bb),y
        jsr ciout
        pla
        tay
        iny
        cpy $b7
        bne open_name
        jsr unlsn
open_done
        clc
        rts
open_not_input
        lda #6
        jmp io_error
open_is_open
        lda #2
        jmp io_error
open_too_many
        lda #1
        jmp io_error
open_absent
        lda #5
        jmp io_error

; A the logical number: a number that isn't open is no error. The last file moves into the closed one's place.
close
        jsr find_file
        bcs close_missing
        lda $0263,x
        cmp #4
        bcc close_remove
        txa
        pha
        lda $0263,x
        jsr listen
        pla
        pha
        tax
        lda $026d,x
        and #$0f
        ora #$e0
        jsr second
        jsr unlsn
        pla
        tax
close_remove
        ldy $98
        dey
        lda $0259,y
        sta $0259,x
        lda $0263,y
        sta $0263,x
        lda $026d,y
        sta $026d,x
        dec $98
close_missing
        clc
        rts

; X the logical number: the keyboard and the screen become the input device, a serial device is told to talk.
chkin
        txa
        jsr find_file
        bcs chk_not_open
        lda $0263,x
        beq chkin_local
        cmp #3
        beq chkin_local
        pha
        lda $026d,x
        pha
        lda $0263,x
        jsr talk
        pla
        jsr tksa
        lda $90
        bmi chk_absent_pop
        pla
        sta $99
        clc
        rts
chkin_local
        sta $99
        clc
        rts

; X the logical number: the screen becomes the output device, a serial device is told to listen, the keyboard is an
; error.
chkout
        txa
        jsr find_file
        bcs chk_not_open
        lda $0263,x
        beq chkout_keyboard
        cmp #3
        beq chkout_screen
        pha
        lda $026d,x
        pha
        lda $0263,x
        jsr listen
        pla
        jsr second
        lda $90
        bmi chk_absent_pop
        pla
        sta $9a
        clc
        rts
chkout_screen
        sta $9a
        clc
        rts
chkout_keyboard
        lda #7
        jmp io_error
chk_absent_pop
        pla
        lda #5
        jmp io_error
chk_not_open
        lda #3
        jmp io_error

; Back to the keyboard and the screen, after telling the serial bus's devices to stop.
clrchn
        lda $9a
        cmp #4
        bcc clrchn_input
        jsr unlsn
clrchn_input
        lda $99
        cmp #4
        bcc clrchn_end
        jsr untlk
clrchn_end
        lda #3
        sta $9a
        lda #0
        sta $99
        clc
        rts

; One character from the input device; X and Y are kept.
chrin
        txa
        pha
        tya
        pha
        lda $99
        beq chrin_keyboard
        cmp #3
        beq chrin_screen
        lda $90
        beq chrin_bus
        lda #$0d
        bne chrin_done
chrin_bus
        jsr acptr
        jmp chrin_done
chrin_keyboard
        jsr line_input
        jmp chrin_done
chrin_screen
        jsr screen_input
chrin_done
        sta $ac
        pla
        tay
        pla
        tax
        lda $ac
        clc
        rts

; The keyboard buffer's first character for device 0, otherwise as chrin.
getin
        lda $99
        bne getin_other
        jsr key_get
        clc
        rts
getin_other
        jmp chrin

; The character in A to the output device; A, X and Y are kept.
chrout
        pha
        lda $9a
        cmp #3
        bne chrout_bus
        pla
        jmp print_screen
chrout_bus
        txa
        pha
        tya
        pha
        tsx
        lda $0103,x
        jsr ciout
        pla
        tay
        pla
        tax
        pla
        clc
        rts

clall
        lda #0
        sta $98
        jmp clrchn
