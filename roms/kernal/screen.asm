; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The screen: docs/designs/own-roms/kernal.md, section "The Screen".

#anchor $e544
        jmp clear_screen

print_screen
clear_screen
plot
screen
screen_init
        clc
        rts
