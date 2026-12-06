; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The keyboard: docs/designs/own-roms/kernal.md, section "The Keyboard".

#anchor $ea87
        jmp scan_keyboard

scan_keyboard
        clc
        rts
