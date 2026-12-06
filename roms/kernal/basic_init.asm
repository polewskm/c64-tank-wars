; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; BASIC's start-up and its two entry points: docs/designs/own-roms/kernal.md, section "Layout", and
; docs/designs/own-roms/basic.md, section "Start-up".

#anchor $e37b
        jmp basic_warm

#anchor $e394
        jmp basic_cold

; BASIC V2 begins here: the stack goes below STKEND, the vectors and BASIC's memory are set, the banner prints and
; the first READY follows.
basic_cold
        ldx #$fa
        txs
        jsr basic_vectors
        jsr basic_ram
        jsr basic_banner
        jsr SCRTCH
        jmp READY

; The six addresses of BASIC's routines go to $0300.
basic_vectors
        ldx #basic_vectors_end - basic_vector_table - 1
vectors_copy
        lda basic_vector_table,x
        sta $0300,x
        dex
        bpl vectors_copy
        rts

basic_vector_table
        .word IERROR, IMAIN, ICRNCH, IQPLOP, IGONE, IEVAL
basic_vectors_end

; What Microsoft's INIT did to RAM.
basic_ram
        lda #$4c
        sta JMPER
        sta USRPOK
        lda #<FCERR
        sta USRPOK+1
        lda #>FCERR
        sta USRPOK+2
        lda #<AYINT
        sta ADRAY1
        lda #>AYINT
        sta ADRAY1+1
        lda #<GIVAYF
        sta ADRAY2
        lda #>GIVAYF
        sta ADRAY2+1
; The loop below is Microsoft's, moved unchanged from its INIT in m6502.asm, Microsoft BASIC for 6502
; Microprocessor, Version 1.1 (MIT License, Copyright (c) Microsoft Corporation).
        ldx #RNDX+4-CHRGET
MOVCHG lda INITAT-1,x
        sta CHRGET-1,x
        dex
        bne MOVCHG
        lda #STRSIZ
        sta FOUR6
        lda #0
        sta BITS
        sta CHANNL
        sta LASTPT+1
        sta STKEND
        lda #1
        sta BUF-3
        sta BUF-4
        lda #TEMPST
        sta TEMPPT
        lda #$80
        sta $9d
        sec
        jsr $ff9c               ; MEMBOT
        stx TXTTAB
        sty TXTTAB+1
        lda #0
        tay
        sta (TXTTAB),y
        inc TXTTAB
        bne ram_top
        inc TXTTAB+1
ram_top sec
        jsr $ff99               ; MEMTOP
        stx MEMSIZ
        sty MEMSIZ+1
        stx FRETOP
        sty FRETOP+1
        rts

; The banner: the memory BASIC has is MEMSIZ minus TXTTAB.
basic_banner
        #LDWDI banner_head
        jsr STROUT
        sec
        lda MEMSIZ
        sbc TXTTAB
        tax
        lda MEMSIZ+1
        sbc TXTTAB+1
        jsr LINPRT
        #LDWDI banner_tail
        jmp STROUT

banner_head
        .byte 13
        .text "      **** TANK WARS BASIC V2 ****"
        .byte 13, 13
        .text " 64K RAM SYSTEM  "
        .byte 0
; The memory line is 39 characters: its 13 ends the row, and READY's own 13 leaves the next row blank.
banner_tail
        .text " BASIC BYTES FREE"
        .byte 13, 0

; The warm start: the channels go back to the screen and the keyboard, and BASIC is ready again.
basic_warm
        jsr $ffcc               ; CLRCHN
        lda #0
        sta CHANNL
        jsr STKINI
        cli
        jmp READY

; The lines below are Microsoft's, moved unchanged from roms/basic/basic.asm: they come from INIT in m6502.asm,
; Microsoft BASIC for 6502 Microprocessor, Version 1.1 (MIT License, Copyright (c) Microsoft Corporation).
INITAT  inc CHRGET+7 ;INCREMENT THE WHOLE TXTPTR.
        bne CHZGOT
        inc CHRGET+8
CHZGOT  lda 60000 ;A LOAD WITH AN EXT ADDR.
        #CMPI 58 ;IS IT A ":"?
        bcs CHZRTS ;IT IS .GE. ":"
        #CMPI 32 ;SKIP SPACES.
        beq INITAT
        sec
        #SBCI 48 ;ALL CHARS .GT. "9" HAVE RET'D SO
        sec
        #SBCI 256-48 ;SEE IF NUMERIC.
				;TURN CARRY ON IF NUMERIC.
				;ALSO, SETZ IF NULL.
CHZRTS  rts ;RETURN TO CALLER.

        .byte 128 ;LOADED OR FROM ROM.
        .byte 79 ;THE INITIAL RANDOM NUMBER.
        .byte 199
        .byte 82
        .byte 88
