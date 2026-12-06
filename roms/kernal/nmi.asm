; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The NMI: docs/designs/own-roms/kernal.md, section "Interrupts".

#anchor $fe43
        sei
        jmp ($0318)

#anchor $fe47
        jmp nmi_default

; The BRK vector and the RESTORE key's way out: the vectors, the chips and the screen start again, then BASIC's warm
; start.
#anchor $fe66
warm_start
        jsr restor
        jsr ioinit
        jsr screen_init
        cli
        jmp ($a002)

#anchor $febc
        pla
        tay
        pla
        tax
        pla
        rti

; Reads $DD0D, hands over to a cartridge that signs $8004, and otherwise starts again when STOP is down.
nmi_default
        pha
        txa
        pha
        tya
        pha
        lda $dd0d
        ldx #4
nmi_cart
        lda $8004,x
        cmp cart_signature,x
        bne nmi_stop
        dex
        bpl nmi_cart
        jmp ($8002)
nmi_stop
        jsr read_stop_row
        jsr $ffe1
        beq nmi_restart
        jmp $febc
nmi_restart
        jmp warm_start
