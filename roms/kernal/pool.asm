; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The small routines: docs/designs/own-roms/kernal.md, section "Channels" (its first bullet) and section "The
; Screen" (its last line).

setlfs
        sta $b8
        stx $ba
        sty $b9
        rts

setnam
        sta $b7
        stx $bb
        sty $bc
        rts

readst
        lda $90
        rts

setmsg
        sta $9d
        rts

settmo
        sta $0285
        rts

memtop
        bcc memtop_set
        ldx $0283
        ldy $0284
        rts
memtop_set
        stx $0283
        sty $0284
        rts

membot
        bcc membot_set
        ldx $0281
        ldy $0282
        rts
membot_set
        stx $0281
        sty $0282
        rts

iobase
        ldx #$00
        ldy #$dc
        rts
