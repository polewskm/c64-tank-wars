; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The serial bus: docs/designs/own-roms/iec.md (all sections) and docs/designs/own-roms/kernal.md, sections "Layout"
; and "Channels". CIA 2 port A ($DD00): bit 3 pulls ATN, bit 4 CLK, bit 5 DATA; bit 6 reads 1 while CLK is high and
; bit 7 while DATA is high. $94 bit 7 and $95 hold a byte CIOUT keeps back; $A3 is the byte on its way, $A4 the byte
; being received, $A5 the last-byte flag. Every wait is a counted loop, so the screen's stolen cycles only lengthen
; it. Every routine keeps X and Y.

; A the device: LISTEN. The command byte goes out under ATN, which stays low for SECOND.
listen
        ora #$20
        bne iec_command
; A the device: TALK.
talk
        ora #$40
iec_command
        pha
        bit $94
        bpl iec_command_free
        lda $95
        clc
        jsr iec_send
        lda #0
        sta $94
iec_command_free
        lda $90
        and #$7c
        sta $90
        jsr iec_clk_pull
        jsr iec_atn_pull
        jsr iec_data_rel
        lda #225
        jsr iec_delay
        jsr iec_bus_read
        bpl iec_present
        pla
        lda $90
        ora #$80
        sta $90
        jsr iec_atn_rel
        jmp iec_clk_rel
iec_present
        pla
        clc
        jsr iec_send
        rts

; A the whole byte to send to the listener, with ATN low: the secondary address. ATN is released after it.
second
        clc
        jsr iec_send
        jmp iec_atn_rel

; A the whole byte to send to the talker: the secondary address, then the turnaround with interrupts off.
; Status bit 7 when no device pulls CLK: nobody took the talker's role.
tksa
        clc
        jsr iec_send
        sei
        tya
        pha
        jsr iec_data_pull
        jsr iec_atn_rel
        jsr iec_clk_rel
        ldy #255
        jsr iec_clk_low_wait
        bcc iec_turned
        lda $90
        ora #$80
        sta $90
        jsr iec_data_rel
iec_turned
        pla
        tay
        cli
        rts

; A a data byte: it is held back until the next one comes, or UNLSN sends it as the last.
ciout
        pha
        bit $94
        bpl iec_hold
        lda $95
        clc
        jsr iec_send
iec_hold
        lda #$80
        sta $94
        pla
        sta $95
        rts

; The held byte goes out with EOI, then UNLISTEN.
unlsn
        bit $94
        bpl iec_unlsn_bare
        lda $95
        sec
        jsr iec_send
        lda #0
        sta $94
iec_unlsn_bare
        lda #$3f
        bne iec_release

; UNTALK.
untlk
        lda #$5f
; A the command: CLK, then ATN, the byte, ATN released, and after 100 us CLK and DATA released.
iec_release
        pha
        jsr iec_clk_pull
        jsr iec_atn_pull
        jsr iec_data_rel
        pla
        clc
        jsr iec_send
        jsr iec_atn_rel
        lda #22
        jsr iec_delay
        jsr iec_clk_rel
        jmp iec_data_rel

; Reads a byte from the talker: A is the byte. Status bit 6 marks the last one; bit 1 is a read time-out, which
; returns 13.
acptr
        sei
        txa
        pha
        tya
        pha
iec_wait_ready
        jsr iec_bus_read
        and #$40
        bne iec_ready
        cli
        nop
        sei
        jmp iec_wait_ready
iec_ready
        jsr iec_data_rel
        ldy #10
        jsr iec_clk_low_wait
        bcc iec_bits
        jsr iec_data_pull
        lda #13
        jsr iec_delay
        jsr iec_data_rel
        lda $90
        ora #$40
        sta $90
        ldy #10
        jsr iec_clk_low_wait
        bcc iec_bits
        lda $90
        ora #$02
        sta $90
        jsr iec_data_pull
        lda #13
        sta $a4
        bne iec_got
iec_bits
        ldx #8
iec_bit_high
        jsr iec_bus_read
        asl a
        bpl iec_bit_high
        ror $a4
iec_bit_low
        jsr iec_bus_read
        and #$40
        bne iec_bit_low
        dex
        bne iec_bit_high
        jsr iec_data_pull
iec_got
        pla
        tay
        pla
        tax
        cli
        lda $a4
        rts

; A the byte, carry set to send it as the last one. Waits for the listener without limit and serves no interrupt:
; one between CLK going high and the wait below would hide the listener's answer to EOI.
iec_send
        sta $a3
        lda #0
        rol a
        sta $a5
        txa
        pha
        tya
        pha
        sei
        jsr iec_clk_rel
iec_send_ready
        jsr iec_bus_read
        bpl iec_send_ready
        lda $a5
        bne iec_send_eoi
        lda #11
        jsr iec_delay
        jmp iec_send_bits
iec_send_eoi
        ldy #0
; DATA alone, in one read: a look every 11 cycles sees an answer of 60 cycles past a bad line.
iec_send_ack
        lda $dd00
        bpl iec_send_acked
        dey
        bne iec_send_ack
        lda $90
        ora #$01
        sta $90
        jmp iec_send_end
iec_send_acked
        jsr iec_bus_read
        bpl iec_send_acked
        lda #9
        jsr iec_delay
iec_send_bits
        jsr iec_clk_pull
        ldx #8
iec_send_bit
        lsr $a3
        bcc iec_send_zero
        jsr iec_data_rel
        jmp iec_send_set
iec_send_zero
        jsr iec_data_pull
iec_send_set
        lda #15
        jsr iec_delay
        jsr iec_clk_rel
        lda #18
        jsr iec_delay
        jsr iec_clk_pull
        jsr iec_data_rel
        dex
        bne iec_send_bit
        ldy #40
iec_send_taken
        jsr iec_bus_read
        bpl iec_send_end
        dey
        bne iec_send_taken
        lda $90
        ora #$01
        sta $90
iec_send_end
        lda #22
        jsr iec_delay
        pla
        tay
        pla
        tax
        cli
        rts

; Y iterations at most: carry clear when CLK went low.
iec_clk_low_wait
        jsr iec_bus_read
        and #$40
        beq iec_clk_low_seen
        dey
        bne iec_clk_low_wait
        sec
        rts
iec_clk_low_seen
        clc
        rts

; A the port's value, read until two reads agree.
iec_bus_read
        lda $dd00
        cmp $dd00
        bne iec_bus_read
        ora #0
        rts

; A times 5 cycles plus 12; A is not 0.
iec_delay
        sec
iec_delay_loop
        sbc #1
        bne iec_delay_loop
        rts

iec_atn_pull
        lda $dd00
        ora #$08
        sta $dd00
        rts

iec_atn_rel
        lda $dd00
        and #$f7
        sta $dd00
        rts

iec_clk_pull
        lda $dd00
        ora #$10
        sta $dd00
        rts

iec_clk_rel
        lda $dd00
        and #$ef
        sta $dd00
        rts

iec_data_pull
        lda $dd00
        ora #$20
        sta $dd00
        rts

iec_data_rel
        lda $dd00
        and #$df
        sta $dd00
        rts
