; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; BASIC's start-up and its two entry points: docs/designs/own-roms/kernal.md, section "Layout", and
; docs/designs/own-roms/basic.md, section "Start-up".

#anchor $e37b
        jmp basic_warm

#anchor $e394
        jmp basic_cold

basic_cold
basic_warm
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
