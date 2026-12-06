; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The interrupt handler: docs/designs/own-roms/kernal.md, section "Interrupts".

; The handler: the clock, the cursor, the keyboard, then the release of the CIA's interrupt. It uses neither $AC/$AD
; nor $AE/$AF, and calls nothing below $E000. The cursor blinks while $CC is 0: every 20 interrupts it flips the
; character at the cursor and its colour, keeping the original in $CE and, for the colour, in $0287.
#anchor $ea31
        jsr udtim
        lda $cc
        bne irq_keys
        dec $cd
        bne irq_keys
        lda #20
        sta $cd
        ldy $d3
        lda $cf
        bne irq_cursor_back
        lda ($d1),y             ; the reversed phase begins
        sta $ce
        eor #$80
        sta ($d1),y
        lda ($f3),y
        sta $0287
        lda $0286
        sta ($f3),y
        lda #1
        sta $cf
        bne irq_keys
irq_cursor_back
        lda $ce                 ; the reversed phase ends
        sta ($d1),y
        lda $0287
        sta ($f3),y
        lda #0
        sta $cf
irq_keys
        jsr scan_keyboard
        lda $dc0d
        jmp $ea81

#anchor $ea81
        pla
        tay
        pla
        tax
        pla
        rti
