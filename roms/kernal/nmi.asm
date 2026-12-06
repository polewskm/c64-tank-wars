; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The NMI: docs/designs/own-roms/kernal.md, section "Interrupts".

#anchor $fe43
        sei
        jmp ($0318)

#anchor $fe47
        jmp nmi_default

#anchor $fe66
warm_start
        jmp ($a002)

#anchor $febc
        pla
        tay
        pla
        tax
        pla
        rti

nmi_default
        pha
        txa
        pha
        tya
        pha
        jmp $febc
