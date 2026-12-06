; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; BASIC's I/O statements: docs/designs/own-roms/kernal.md, section "Layout", and docs/designs/own-roms/basic.md,
; section "I/O Statements".

; BASIC's call of CHKIN: X comes back as it went in, because BASIC stores it in CHANNL after the call.
basic_chkin
        txa
        pha
        jsr $ffc6
        jmp basic_chk

; BASIC's call of CHKOUT, which goes on into basic_chk.
basic_chkout
        txa
        pha
        jsr $ffc9

; The carry of CHKIN or CHKOUT: clear returns with X as it came, set is an error.
basic_chk
        bcs basic_chk_error
        pla
        tax
        rts

; An error of CHKIN or CHKOUT: drop the saved X, keep the error number.
basic_chk_error
        tax
        pla
        txa
        jmp basic_io_error

; BASIC's call of CHRIN.
basic_chrin
        jsr $ffcf
        bcs basic_io_error
        rts

; BASIC's call of CHROUT.
basic_chrout
        jsr $ffd2
        bcs basic_io_error
        rts

; BASIC's call of GETIN.
basic_getin
        jsr $ffe4
        bcs basic_io_error
        rts

; A KERNAL error: A not 0 is ERROR with X = A, A 0 is the STOP key.
basic_io_error
        tax
        beq basic_io_stop
        jmp ERROR

; The STOP key: STOP with the carry set.
basic_io_stop
        sec
        jmp STOP

; SYS: call the address with A, X, Y and the status from $030C-$030F and store all four back.
basic_sys
        jsr FRMNUM
        jsr GETADR
        lda #>(sys_back - 1)
        pha
        lda #<(sys_back - 1)
        pha
        lda $030f
        pha
        lda $030c
        ldx $030d
        ldy $030e
        plp
        jmp (LINNUM)

; Where the called routine returns to: store the registers and the status.
sys_back
        php
        sta $030c
        stx $030d
        sty $030e
        pla
        sta $030f
        rts

; Turns the KERNAL's messages off when a program runs the statement.
basic_quiet
        ldx CURLIN+1
        inx
        beq basic_quiet_end
        lda #0
        sta $9d
basic_quiet_end
        rts

; The name, device and secondary address of LOAD, SAVE and VERIFY, handed to the KERNAL as each is read.
basic_params
        lda #0
        jsr $ffbd
        lda #0
        ldx #1
        ldy #0
        jsr $ffba
        jsr CHRGOT
        beq params_done
        jsr FRMEVL
        jsr FRESTR
        ldx INDEX
        ldy INDEX+1
        jsr $ffbd
        jsr CHRGOT
        beq params_done
        jsr CHKCOM
        jsr GETBYT
        txa
        pha
        lda #0
        tay
        jsr $ffba
        jsr CHRGOT
        beq params_pull
        jsr CHKCOM
        jsr GETBYT
        txa
        tay
        pla
        tax
        lda #0
        jmp $ffba
params_pull
        pla
params_done
        rts

; SAVE: the program from TXTTAB to VARTAB.
basic_save
        jsr basic_quiet
        jsr basic_params
        lda #TXTTAB
        ldx VARTAB
        ldy VARTAB+1
        jsr $ffd8
        bcs load_error
        rts
load_error
        jmp basic_io_error

; VERIFY and LOAD: VERCK is 1 or 0.
basic_verify
        lda #1
        bne load_go
basic_load
        lda #0
load_go
        sta VERCK
        jsr basic_quiet
        jsr basic_params
        lda VERCK
        ldx TXTTAB
        ldy TXTTAB+1
        jsr $ffd5
        bcs load_error
        lda VERCK
        beq load_done
        lda CQSTAT
        and #$10
        beq verify_ok
        ldx #28
        jmp ERROR
verify_ok
        jsr CRDO
        lda #"O"
        jsr OUTDO
        lda #"K"
        jsr OUTDO
        jmp CRDO
load_done
        lda CQSTAT
        and #$bf
        beq load_good
        ldx #29
        jmp ERROR
load_good
        lda CURLIN+1
        cmp #$ff
        bne load_run
        stx VARTAB
        sty VARTAB+1
        lda #<REDDY
        ldy #>REDDY
        jsr STROUT
        jmp FINI
load_run
        jsr STXTPT
        jsr LNKPRG
        jsr RESTOR
        jsr STKINI
        jmp NEWSTT

; OPEN: the file number, then device, secondary address and name, each handed over as it is read.
basic_open
        lda #0
        jsr $ffbd
        jsr GETBYT
        txa
        pha
        ldx #1
        ldy #0
        jsr $ffba
        jsr CHRGOT
        beq open_pull1
        jsr CHKCOM
        jsr GETBYT
        pla
        pha
        tay
        txa
        pha
        tya
        ldy #0
        jsr $ffba
        jsr CHRGOT
        beq open_pull2
        jsr CHKCOM
        jsr GETBYT
        txa
        tay
        pla
        tax
        pla
        jsr $ffba
        jsr CHRGOT
        beq open_go
        jsr CHKCOM
        jsr FRMEVL
        jsr FRESTR
        ldx INDEX
        ldy INDEX+1
        jsr $ffbd
        jmp open_go
open_pull2
        pla
open_pull1
        pla
open_go
        jsr $ffc0
        bcs open_error
        rts
open_error
        jmp basic_io_error

; CLOSE: the file number.
basic_close
        jsr GETBYT
        txa
        jsr $ffc3
        bcs open_error
        rts
