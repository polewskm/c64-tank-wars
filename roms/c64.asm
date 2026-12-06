; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; BASIC and the KERNAL as one program, from $A000 to $FFFF: docs/designs/own-roms/kernal.md, section "Layout".

        .cpu "6502"

anchor  .macro
        .cerror * > \1, "the code before ", \1, " runs past it"
        .fill \1 - *, $ff
        .endm

        .include "basic/basic.asm"
        .cerror * > $c000, "BASIC passes $C000"
        .fill $c000 - *, $aa

        * = $e000
        .include "kernal/head.asm"
        .include "basic/tail.asm"
        .include "kernal/basic_init.asm"
