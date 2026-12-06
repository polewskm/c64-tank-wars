; The macros of Microsoft BASIC for the 6502 (m6502.asm, page "SWITCHES,MACROS"; MIT License, Copyright (c) Microsoft
; Corporation), written for 64tass. tools/basic-port.mjs turns each use of one of that source's DEFINEs into a call of
; the macro of the same name here. An operand is taken as written: 64tass gives "<" and ">" the lowest precedence, so
; "#<\1" takes the low byte of the whole operand.

LDAI    .macro
        lda #<\1
        .endm
LDXI    .macro
        ldx #<\1
        .endm
LDYI    .macro
        ldy #<\1
        .endm
CMPI    .macro
        cmp #<\1
        .endm
CPXI    .macro
        cpx #<\1
        .endm
CPYI    .macro
        cpy #<\1
        .endm
ADCI    .macro
        adc #<\1
        .endm
SBCI    .macro
        sbc #<\1
        .endm
ANDI    .macro
        and #<\1
        .endm
ORAI    .macro
        ora #<\1
        .endm
EORI    .macro
        eor #<\1
        .endm
LDADY   .macro
        lda (\1),y
        .endm
STADY   .macro
        sta (\1),y
        .endm
ADCDY   .macro
        adc (\1),y
        .endm
SBCDY   .macro
        sbc (\1),y
        .endm
CMPDY   .macro
        cmp (\1),y
        .endm
ORADY   .macro
        ora (\1),y
        .endm
EORDY   .macro
        eor (\1),y
        .endm
ANDDY   .macro
        and (\1),y
        .endm
JMPD    .macro
        jmp (\1)
        .endm
LDWD    .macro
        lda \1
        ldy 1+(\1)
        .endm
STWD    .macro
        sta \1
        sty 1+(\1)
        .endm
LDWDI   .macro
        lda #<\1
        ldy #>\1
        .endm
LDWX    .macro
        lda \1
        ldx 1+(\1)
        .endm
STWX    .macro
        sta \1
        stx 1+(\1)
        .endm
LDWXI   .macro
        lda #<\1
        ldx #>\1
        .endm
LDXY    .macro
        ldx \1
        ldy 1+(\1)
        .endm
STXY    .macro
        stx \1
        sty 1+(\1)
        .endm
LDXYI   .macro
        ldx #<\1
        ldy #>\1
        .endm
PSHWD   .macro
        lda 1+(\1)
        pha
        lda \1
        pha
        .endm
PULWD   .macro
        pla
        sta \1
        pla
        sta 1+(\1)
        .endm
CLR     .macro
        lda #0
        sta \1
        .endm
COM     .macro
        lda \1
        eor #255
        sta \1
        .endm
INCW    .macro
        inc \1
        bne +
        inc 1+(\1)
+
        .endm
JEQ     .macro
        bne +
        jmp \1
+
        .endm
JNE     .macro
        beq +
        jmp \1
+
        .endm
BCCA    .macro
        bcc \1
        .endm
BCSA    .macro
        bcs \1
        .endm
BEQA    .macro
        beq \1
        .endm
BNEA    .macro
        bne \1
        .endm
BMIA    .macro
        bmi \1
        .endm
BPLA    .macro
        bpl \1
        .endm
BVCA    .macro
        bvc \1
        .endm
BVSA    .macro
        bvs \1
        .endm
SKIP1   .macro
        .byte $24
        .endm
SKIP2   .macro
        .byte $2c
        .endm
ADR     .macro
        .word \1
        .endm
DT      .macro
        .text \1
        .endm
DC      .macro
        .shift \1
        .endm
DCI     .segment
Q       := Q+1
        .shift \1
        .endm
DCE     .segment
Q       := Q+2
        .shift \1
        .endm
ACRLF   .macro
        .byte 13, 10
        .endm
SYNCHK  .macro
        lda #\1
        jsr SYNCHR
        .endm
; The source counts its reserved words in Q: DCI and DCE raise it as the token list is assembled. They are
; segments, not macros: a macro has a scope of its own, and the Q they raise is their caller's.
Q       := 0
