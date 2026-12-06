; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The clock and the STOP key: docs/designs/own-roms/kernal.md, section "The Clock and the STOP Key".

#anchor $f6bc
read_stop_row
        clc
        rts

#anchor $f6ed
        jmp stop_default

stop_default
        lda #$ff
        clc
        rts

udtim
rdtim
settim
        clc
        rts
