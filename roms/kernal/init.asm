; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; Reset and initialisation: docs/designs/own-roms/kernal.md, sections "Reset" and "Vectors".

#anchor $fce2
        jmp reset

; Disables interrupts, looks for a cartridge's signature at $8004, and otherwise starts BASIC.
reset
        sei
        cld
        ldx #$ff
        txs
        ldx #4
reset_cart
        lda $8004,x
        cmp cart_signature,x
        bne reset_start
        dex
        bpl reset_cart
        jmp ($8000)
reset_start
        jsr ioinit
        jsr ramtas
        jsr restor
        jsr cint
        cli
        jmp ($a000)

cart_signature
        .byte $c3, $c2, $cd, $38, $30

; Both CIAs, the CPU port and the sound chip's volume, then the timer.
ioinit
        lda #$7f
        sta $dc0d
        sta $dd0d
        lda #0
        sta $dc0e
        sta $dc0f
        sta $dd0e
        sta $dd0f
        lda #$ff
        sta $dc02
        lda #$00
        sta $dc03
        lda #$7f
        sta $dc00
        lda #$3f
        sta $dd02
        lda #$00
        sta $dd03
        lda #$07
        sta $dd00
        lda #$e7
        sta $01
        lda #$2f
        sta $00
        lda #0
        sta $d418
        jmp set_timer

; CIA 1's timer A makes 60 interrupts a second: its latch depends on $02a6, 1 for PAL.
set_timer
        lda $02a6
        beq set_timer_ntsc
        lda #$25
        ldx #$40
        bne set_timer_go
set_timer_ntsc
        lda #$95
        ldx #$42
set_timer_go
        sta $dc04
        stx $dc05
        lda #$81
        sta $dc0d
        lda #$11
        sta $dc0e
        rts

; Clears the zero page (but for the CPU port), the stack's first bytes and $0200-$03ff, keeps $02a6, finds the top
; of memory from $0400 on, and sets the bottom, the screen's page and the cassette buffer's address.
ramtas
        ldy $02a6
        lda #0
        tax
ramtas_clear
        sta $0200,x
        sta $0300,x
        inx
        bne ramtas_clear
        ldx #2
ramtas_zero
        sta $00,x
        inx
        bne ramtas_zero
        sta $0100
        sta $0101
        sty $02a6
        sta $c3
        lda #4
        sta $c4
ramtas_probe
        ldy #0
        lda ($c3),y
        tax
        lda #$55
        sta ($c3),y
        cmp ($c3),y
        bne ramtas_end
        lda #$aa
        sta ($c3),y
        cmp ($c3),y
        bne ramtas_end
        txa
        sta ($c3),y
        inc $c4
        bne ramtas_probe
ramtas_end
        txa
        sta ($c3),y
        lda $c4
        sta $0284
        lda #0
        sta $0283
        sta $c3
        sta $c4
        sta $0281
        lda #8
        sta $0282
        lda #4
        sta $0288
        lda #$3c
        sta $b2
        lda #3
        sta $b3
        rts

; Copies the 32 default vectors to $0314.
restor
        ldy #31
restor_copy
        lda vector_defaults,y
        sta $0314,y
        dey
        bpl restor_copy
        rts

; With carry set copies $0314-$0333 to the address in X (low) and Y (high); with carry clear copies from there.
vector
        stx $c3
        sty $c4
        ldy #31
        bcc vector_in
vector_out
        lda $0314,y
        sta ($c3),y
        dey
        bpl vector_out
        rts
vector_in
        lda ($c3),y
        sta $0314,y
        dey
        bpl vector_in
        rts

vector_defaults
        .word $ea31, $fe66, $fe47
        .word open, close, chkin, chkout, clrchn, chrin, chrout
        .word $f6ed
        .word getin, clall
        .word $fe66
        .word load, save

; Sets up the screen, finds out whether the machine is PAL or NTSC from the raster lines, and sets the timer.
cint
        jsr screen_init
cint_wait
        lda $d011
        bpl cint_wait
cint_watch
        lda $d012
        cmp #$20
        bcs cint_pal
        lda $d011
        bmi cint_watch
        lda #0
        beq cint_set
cint_pal
        lda #1
cint_set
        sta $02a6
        jmp set_timer
