; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The routine at $E000 that clears the screen and that nothing calls: docs/designs/own-roms/kernal.md, section
; "Layout".

        lda #$93
        jsr $ffd2
        rts
