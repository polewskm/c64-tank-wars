; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; LOAD and SAVE: docs/designs/own-roms/kernal.md, section "LOAD and SAVE". The commands on the bus are the annex's
; own: $F0, $60 and $E0 for LOAD, $F1, $61 and $E1 for SAVE. $93 is 0 for a load and 1 for a verify.

; $FFD5: A 0 to load or 1 to verify, X and Y the address to load to when the secondary address is 0.
load_entry
        sta $93
        stx $c3
        sty $c4
        jmp ($0330)

; $FFD8: A the zero-page address of the start pointer, X and Y the address after the last byte.
save_entry
        stx $ae
        sty $af
        tax
        lda $00,x
        sta $c1
        lda $01,x
        sta $c2
        jmp ($0332)

; The device and the file name: carry clear when both will do, else carry set and the error number in A.
ls_check
        lda $ba
        beq ls_illegal
        cmp #3
        beq ls_illegal
        cmp #1
        beq ls_absent
        cmp #2
        beq ls_absent
        lda $b7
        beq ls_missing
        clc
        rts
ls_illegal
        lda #9
        sec
        rts
ls_absent
        lda #5
        sec
        rts
ls_missing
        lda #8
        sec
        rts

; X the offset of a message in ls_words: prints $0D and its words, when bit 7 of $9D is set.
ls_message
        bit $9d
        bpl ls_message_end
        lda #$0d
        jsr print_screen
ls_message_next
        lda ls_words,x
        beq ls_message_end
        jsr print_screen
        inx
        bne ls_message_next
ls_message_end
        rts

; Prints the file name, when bit 7 of $9D is set.
ls_print_name
        bit $9d
        bpl ls_print_name_end
        ldy #0
ls_print_name_next
        cpy $b7
        beq ls_print_name_end
        lda ($bb),y
        jsr print_screen
        iny
        bne ls_print_name_next
ls_print_name_end
        rts

; Sends the file name with CIOUT.
ls_send_name
        ldy #0
ls_send_name_next
        tya
        pha
        lda ($bb),y
        jsr ciout
        pla
        tay
        iny
        cpy $b7
        bne ls_send_name_next
        rts

; A the command, $E0 or $E1: the device is told to close its channel.
ls_close
        pha
        lda $ba
        jsr listen
        pla
        jsr second
        jmp unlsn

; The device stops talking and closes its channel.
ls_load_end
        jsr untlk
        lda #$e0
        jmp ls_close

; The load: vector $0330, with $93 and $C3/$C4 set by load_entry.
load
        jsr ls_check
        bcc ls_load_ok
        jmp io_error
ls_load_ok
        lda #0
        sta $90
        ldx #ls_searching - ls_words
        jsr ls_message
        jsr ls_print_name
        lda $ba
        jsr listen
        lda $90
        bpl ls_load_listened
ls_load_absent
        lda #5
        jmp io_error
ls_load_listened
        lda #$f0
        jsr second
        jsr ls_send_name
        jsr unlsn
        lda $ba
        jsr talk
        lda #$60
        jsr tksa
        lda $90
        bmi ls_load_absent
        jsr acptr
        sta $ae
        lda $90
        and #$02
        bne ls_load_missing
        jsr acptr
        sta $af
        lda $90
        and #$02
        bne ls_load_missing
        lda $b9
        beq ls_load_target
        lda $ae
        sta $c3
        lda $af
        sta $c4
ls_load_target
        lda $c3
        sta $ae
        lda $c4
        sta $af
        ldx #ls_loading - ls_words
        lda $93
        beq ls_load_say
        ldx #ls_verifying - ls_words
ls_load_say
        jsr ls_message
ls_load_byte
        jsr $ffe1
        beq ls_load_stopped
        jsr acptr
        ldy #0
        ldx $93
        bne ls_load_compare
        sta ($ae),y
        jmp ls_load_next
ls_load_compare
        cmp ($ae),y
        beq ls_load_next
        lda $90
        ora #$10
        sta $90
ls_load_next
        inc $ae
        bne ls_load_status
        inc $af
ls_load_status
        lda $90
        and #$40
        beq ls_load_byte
        jsr ls_load_end
        clc
        ldx $ae
        ldy $af
        rts
ls_load_stopped
        jsr ls_load_end
        lda #0
        jmp io_error
ls_load_missing
        jsr ls_load_end
        lda #4
        jmp io_error

; The save: vector $0332, with the start address in $C1/$C2 and the end in $AE/$AF set by save_entry.
save
        jsr ls_check
        bcc ls_save_ok
        jmp io_error
ls_save_ok
        lda #0
        sta $90
        ldx #ls_saving - ls_words
        jsr ls_message
        jsr ls_print_name
        lda $ba
        jsr listen
        lda $90
        bmi ls_save_absent
        lda #$f1
        jsr second
        jsr ls_send_name
        jsr unlsn
        lda $ba
        jsr listen
        lda #$61
        jsr second
        lda $c1
        jsr ciout
        lda $c2
        jsr ciout
ls_save_byte
        lda $c1
        cmp $ae
        bne ls_save_more
        lda $c2
        cmp $af
        beq ls_save_done
ls_save_more
        jsr $ffe1
        beq ls_save_stopped
        ldy #0
        lda ($c1),y
        jsr ciout
        inc $c1
        bne ls_save_byte
        inc $c2
        jmp ls_save_byte
ls_save_done
        jsr unlsn
        lda #$e1
        jsr ls_close
        clc
        rts
ls_save_stopped
        jsr unlsn
        lda #$e1
        jsr ls_close
        lda #0
        jmp io_error
ls_save_absent
        lda #5
        jmp io_error

ls_words
ls_searching
        .text "SEARCHING FOR "
        .byte 0
ls_loading
        .text "LOADING"
        .byte 0
ls_verifying
        .text "VERIFYING"
        .byte 0
ls_saving
        .text "SAVING "
        .byte 0
