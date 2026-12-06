; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The interrupt entry, the jump table and the vectors: docs/designs/own-roms/kernal.md, sections "Interrupts" and
; "The Jump Table".

#anchor $ff48
irq_entry
        pha
        txa
        pha
        tya
        pha
        tsx
        lda $0104,x
        and #$10
        beq irq_hard
        jmp ($0316)
irq_hard
        jmp ($0314)

#anchor $ff5b
        jmp cint

#anchor $ff80
        .byte $03

jump_table
        jmp cint
        jmp ioinit
        jmp ramtas
        jmp restor
        jmp vector
        jmp setmsg
        jmp second
        jmp tksa
        jmp memtop
        jmp membot
        jmp scan_keyboard
        jmp settmo
        jmp acptr
        jmp ciout
        jmp untlk
        jmp unlsn
        jmp listen
        jmp talk
        jmp readst
        jmp setlfs
        jmp setnam
        jmp ($031a)
        jmp ($031c)
        jmp ($031e)
        jmp ($0320)
        jmp ($0322)
        jmp ($0324)
        jmp ($0326)
        jmp load_entry
        jmp save_entry
        jmp settim
        jmp rdtim
        jmp ($0328)
        jmp ($032a)
        jmp ($032c)
        jmp udtim
        jmp screen
        jmp plot
        jmp iobase

        .byte $ff, $ff, $ff, $ff
        .word $fe43, $fce2, $ff48
