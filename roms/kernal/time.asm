; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The clock and the STOP key: docs/designs/own-roms/kernal.md, section "The Clock and the STOP Key".

; Reads CIA 1's port B until two reads agree and keeps it in $91. It changes A only.
#anchor $f6bc
read_stop_row
        lda $dc01
        cmp $dc01
        bne read_stop_row
        sta $91
        rts

#anchor $f6ed
        jmp stop_default

; With the STOP key down: closes the channels, empties the keyboard buffer and returns with the zero flag and the
; carry set. Otherwise returns with the zero flag clear.
stop_default
        lda $91
        cmp #$7f
        bne stop_done
        jsr clrchn
        lda #0
        sta $c6
        lda $91
        cmp #$7f
stop_done
        rts

; Adds 1 to the clock, which is 0 again at 24 hours ($4F1A00 jiffies), and reads the STOP row.
udtim
        inc $a2
        bne udtim_wrap
        inc $a1
        bne udtim_wrap
        inc $a0
udtim_wrap
        lda $a0
        cmp #$4f
        bne udtim_stop
        lda $a1
        cmp #$1a
        bne udtim_stop
        lda $a2
        bne udtim_stop
        sta $a0
        sta $a1
udtim_stop
        jmp read_stop_row

; The clock into A (low), X and Y (high), and back.
rdtim
        sei
        lda $a2
        ldx $a1
        ldy $a0
        cli
        rts

settim
        sei
        sta $a2
        stx $a1
        sty $a0
        cli
        rts
