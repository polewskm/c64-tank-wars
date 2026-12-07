; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The drive's side of the serial bus: docs/designs/own-roms/iec.md (all sections) and
; docs/designs/own-roms/dos1541.md, sections "The Main Loop", "Receiving a byte" and "Sending a byte". VIA 1 port B
; ($1800): bit 0 reads 1 while DATA is low, bit 2 while CLK is low and bit 7 while ATN is low; bit 1 pulls DATA,
; bit 3 pulls CLK and bit 4 is ATNA. An output bit reads back as it was written, so a bit changes with a read, a
; mask and a write.

; An interrupt that never comes: the ROM polls.
dos_rti
        rti

; A the port's value once two reads agree, with its flags.
bus_read
        lda $1800
        cmp $1800
        bne bus_read
        ora #0
        rts

; A times 5 cycles plus 12; A is not 0.
bus_delay
        sec
bus_delay_loop
        sbc #1
        bne bus_delay_loop
        rts

; Receives a byte: carry clear and the byte in A, or carry set when it gave up. Under ATN it gives up when ATN goes
; high, otherwise when it goes low.
bus_receive
bus_rx_wait
        jsr bus_read
        eor under_atn
        bmi bus_rx_giveup
        and #$04
        bne bus_rx_wait
        lda $1800
        and #$fd
        sta $1800
        ldy #9
bus_rx_look
        jsr bus_read
        and #$04
        bne bus_rx_bits
        dey
        bne bus_rx_look
        lda under_atn
        bne bus_rx_clk_low
        lda $1800
        ora #$02
        sta $1800
        lda #10
        jsr bus_delay
        lda $1800
        and #$fd
        sta $1800
bus_rx_clk_low
        jsr bus_read
        and #$04
        beq bus_rx_clk_low
bus_rx_bits
        ldx #8
bus_rx_bit
        jsr bus_read
        tay
        and #$04
        bne bus_rx_bit
        tya
        eor #$01
        lsr a
        ror bus_byte
bus_rx_low
        jsr bus_read
        and #$04
        beq bus_rx_low
        dex
        bne bus_rx_bit
        lda $1800
        ora #$02
        sta $1800
        lda bus_byte
        clc
        rts
bus_rx_giveup
        sec
        rts

; Sends bus_byte, as the last one when `last` isn't 0: carry clear when the listener took it, carry set when ATN
; went low or nobody took it.
bus_send
        lda $1800
        and #$f7
        sta $1800
bus_tx_ready
        jsr bus_read
        bmi bus_tx_fail
        and #$01
        bne bus_tx_ready
        lda last
        beq bus_tx_more
bus_tx_eoi_low
        jsr bus_read
        bmi bus_tx_fail
        and #$01
        beq bus_tx_eoi_low
bus_tx_eoi_high
        jsr bus_read
        bmi bus_tx_fail
        and #$01
        bne bus_tx_eoi_high
        lda #6
        bne bus_tx_pause
bus_tx_more
        lda #10
bus_tx_pause
        jsr bus_delay
        lda $1800
        ora #$08
        sta $1800
        ldx #8
bus_tx_bit
        lda $1800
        and #$fd
        lsr bus_byte
        bcs bus_tx_one
        ora #$02
bus_tx_one
        sta $1800
        lda #12
        jsr bus_delay
        lda $1800
        and #$f7
        sta $1800
        lda #14
        jsr bus_delay
        lda $1800
        ora #$08
        and #$fd
        sta $1800
        dex
        bne bus_tx_bit
        ldy #40
bus_tx_taken
        jsr bus_read
        bmi bus_tx_fail
        and #$01
        bne bus_tx_done
        dey
        bne bus_tx_taken
bus_tx_fail
        sec
        rts
bus_tx_done
        lda #18
        jsr bus_delay
        clc
        rts

; The status text, sent while the C64 reads channel 15: made first when none is left, then one byte at a time until
; the C64 stops taking them.
send_status
        lda text_at
        cmp text_len
        bne send_next
        jsr make_text
send_next
        ldx text_at
        cpx text_len
        bcs send_end
        lda text_buf,x
        sta bus_byte
        lda #0
        sta last
        inx
        cpx text_len
        bne send_byte
        inc last
send_byte
        jsr bus_send
        bcs send_end
        inc text_at
        jmp send_next
send_end
        rts

; ATN is low: release CLK, pull DATA, set ATNA, and take the command bytes. Then, with ATN high, what the role asks.
serve_atn
        lda #$12
        sta $1800
        lda #$80
        sta under_atn
        lda #0
        sta run
serve_next
        jsr bus_receive
        bcs serve_end
        jsr serve_byte
        jmp serve_next
serve_end
        lda #0
        sta under_atn
        lda role
        cmp #1
        beq serve_listen
        cmp #2
        beq serve_talk
        lda #0
        sta $1800
        lda run
        beq serve_done
        lda channel
        cmp #15
        bne serve_other
        jsr command
        jmp serve_clear
serve_other
        lda opening
        beq serve_clear
        lda #70
        jsr set_error
serve_clear
        lda #0
        sta cmd_len
        sta opening
serve_done
        rts

; Listening: DATA held, ATNA clear, and the bytes are a name or a command until ATN goes low.
serve_listen
        lda #$02
        sta $1800
serve_get
        jsr bus_receive
        bcs serve_done
        ldx channel
        cpx #15
        beq serve_store
        ldx opening
        bne serve_store
        lda #26
        jsr set_error
        jmp serve_get
serve_store
        ldx cmd_len
        cpx #41
        bcs serve_count
        sta cmd_buf,x
serve_count
        cpx #42
        bcs serve_get
        inc cmd_len
        jmp serve_get

; About to talk: CLK held for 200 us, then the channel's bytes.
serve_talk
        lda #$08
        sta $1800
        lda #38
        jsr bus_delay
        lda channel
        cmp #15
        beq serve_status
        cmp #$ff
        beq serve_talk_end
        lda #70
        jsr set_error
serve_talk_end
        lda #0
        sta $1800
        rts
serve_status
        jsr send_status
        jmp serve_talk_end

; A the command byte received under ATN.
serve_byte
        cmp #$3f
        bne serve_not_unlisten
        lda role
        cmp #1
        bne serve_ret
        lda #0
        sta role
        lda #1
        sta run
serve_ret
        rts
serve_not_unlisten
        cmp #$5f
        bne serve_not_untalk
        lda #0
        sta role
        rts
serve_not_untalk
        cmp #$60
        bcs serve_secondary
        pha
        and #$1f
        cmp device
        bne serve_not_us
        lda #$ff
        sta channel
        lda #0
        sta opening
        pla
        and #$40
        beq serve_is_listen
        lda #2
        bne serve_set_role
serve_is_listen
        lda #1
serve_set_role
        sta role
        rts
serve_not_us
        pla
        lda #0
        sta role
        rts
serve_secondary
        ldx role
        beq serve_ret
        pha
        and #$0f
        sta channel
        pla
        cpx #1
        bne serve_ret
        cmp #$f0
        bcs serve_open
        cmp #$e0
        bcc serve_ret
        lda channel
        cmp #15
        beq serve_ret
        lda #70
        jmp set_error
serve_open
        lda #1
        sta opening
        lda #0
        sta cmd_len
        rts
