; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; Reset and initialisation: docs/designs/own-roms/kernal.md, section "Reset".

#anchor $fce2
        jmp reset

reset
        jmp reset

ioinit
set_timer
ramtas
restor
vector
cint
        clc
        rts
