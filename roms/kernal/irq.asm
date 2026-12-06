; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The interrupt handler: docs/designs/own-roms/kernal.md, section "Interrupts".

#anchor $ea31
        lda $dc0d
        jmp $ea81

#anchor $ea81
        pla
        tay
        pla
        tax
        pla
        rti
