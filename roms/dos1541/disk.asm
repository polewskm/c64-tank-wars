; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; Reading a sector of the disk: docs/designs/own-roms/dos1541.md, sections "Hardware", "The Disk" and "Reading a
; sector". VIA 2 port B ($1C00) holds the stepper's phase (bits 0-1), the motor (bit 2), the LED (bit 3) and the bit
; rate (bits 5-6), and reads 0 in bit 7 while a sync mark passes; port A ($1C01) holds the byte the head just read,
; and with $1C0C = $EE each byte as it arrives sets the overflow flag. An output bit reads back as it was written, so
; a bit changes with a read, a mask and a write.

; The raw header block (10 bytes) and the raw data block (325 bytes, at $0300).
hdr_raw = $0450
raw_buf = $0300

; A the delta of the stepper's phase, 1 to move the head half a track inwards and 3 outwards; then waits 4 ms.
step_head
        sta seek_tmp
        lda $1c00
        clc
        adc seek_tmp
        and #$03
        sta seek_tmp
        lda $1c00
        and #$fc
        ora seek_tmp
        sta $1c00
        ldx #4

; X milliseconds, about; X is not 0.
delay_ms
        ldy #199
delay_ms_loop
        dey
        bne delay_ms_loop
        dex
        bne delay_ms
        rts

; Waits up to 200 ms for a sync mark: carry clear with the overflow flag clear once one passes, carry set when none
; comes. The first byte after the mark is the next one to set the flag.
wait_sync
        ldy #71
wait_sync_outer
        ldx #0
wait_sync_inner
        lda $1c00
        bpl wait_sync_found
        dex
        bne wait_sync_inner
        dey
        bne wait_sync_outer
        sec
        rts
wait_sync_found
        clv
        lda #1
        sta seen_sync
        clc
        rts

; Decodes `groups` groups of 5 bytes at src into 4 bytes each at dst, which may lie in the same buffer, as dst never
; passes src. Carry clear when every code was in the table, set when one was not.
decode
decode_group
        ldy #4
decode_copy
        lda (src),y
        sta raw,y
        dey
        bpl decode_copy
; The eight five-bit codes of the group's forty bits, high bit first.
        lda raw
        lsr a
        lsr a
        lsr a
        sta codes
        lda raw
        and #$07
        asl a
        asl a
        sta codes+1
        lda raw+1
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        ora codes+1
        sta codes+1
        lda raw+1
        lsr a
        and #$1f
        sta codes+2
        lda raw+1
        and #$01
        asl a
        asl a
        asl a
        asl a
        sta codes+3
        lda raw+2
        lsr a
        lsr a
        lsr a
        lsr a
        ora codes+3
        sta codes+3
        lda raw+2
        and #$0f
        asl a
        sta codes+4
        lda raw+3
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        ora codes+4
        sta codes+4
        lda raw+3
        lsr a
        lsr a
        and #$1f
        sta codes+5
        lda raw+3
        and #$03
        asl a
        asl a
        asl a
        sta codes+6
        lda raw+4
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        ora codes+6
        sta codes+6
        lda raw+4
        and #$1f
        sta codes+7
; Each code to its nybble.
        ldx #7
decode_nybble
        ldy codes,x
        lda gcr_decode,y
        bmi decode_bad
        sta codes,x
        dex
        bpl decode_nybble
; Two nybbles to a byte, four bytes.
        ldx #0
        ldy #0
decode_pack
        lda codes,x
        asl a
        asl a
        asl a
        asl a
        ora codes+1,x
        sta (dst),y
        inx
        inx
        iny
        cpy #4
        bne decode_pack
        clc
        lda src
        adc #5
        sta src
        bcc decode_src_done
        inc src+1
decode_src_done
        clc
        lda dst
        adc #4
        sta dst
        bcc decode_dst_done
        inc dst+1
decode_dst_done
        dec groups
        beq decode_done
        jmp decode_group
decode_done
        clc
        rts
decode_bad
        sec
        rts

; The group code: the five-bit code of each nybble, and the nybble of each five-bit code with $FF for a code that
; has none.
gcr_code
        .byte $0a, $0b, $12, $13, $0e, $0f, $16, $17
        .byte $09, $19, $1a, $1b, $0d, $1d, $1e, $15
gcr_decode
        .byte $ff, $ff, $ff, $ff, $ff, $ff, $ff, $ff
        .byte $ff, $08, $00, $01, $ff, $0c, $04, $05
        .byte $ff, $ff, $02, $03, $ff, $0f, $06, $07
        .byte $ff, $09, $0a, $0b, $ff, $0d, $0e, $ff

; The bit rate of track A in bits 5 and 6 of port B: 3 for tracks 1-17, 2 for 18-24, 1 for 25-30, 0 for 31-35.
set_rate
        ldx #3
        lda head_track
        cmp #18
        bcc set_rate_bits
        dex
        cmp #25
        bcc set_rate_bits
        dex
        cmp #31
        bcc set_rate_bits
        dex
set_rate_bits
        txa
        asl a
        asl a
        asl a
        asl a
        asl a
        sta seek_tmp
        lda $1c00
        and #$9f
        ora seek_tmp
        sta $1c00
        rts

; Reads sector job_sector of track job_track into the 256 bytes job_buffer points at: carry clear when it is there,
; carry set with the error in the status. A track outside 1 to 35 is error 20.
read_sector
        lda job_track
        beq read_bad_track
        cmp #36
        bcc read_track_ok
read_bad_track
        jmp read_no_sector
read_track_ok
        lda #0
        sta seen_sync
        sta bad_headers
        lda #5
        sta tries
; The motor, with 300 ms for the disk to come up to speed when it was off, and the LED.
        lda $1c00
        and #$04
        bne read_spinning
        lda $1c00
        ora #$04
        sta $1c00
        ldx #150
        jsr delay_ms
        ldx #150
        jsr delay_ms
read_spinning
        lda $1c00
        ora #$08
        sta $1c00
; The raw bytes of the wanted sector's header that tell it apart: the low nybble of byte 2 and the top six bits of
; byte 3 hold the two nybbles of the sector number as group codes. The rest of the header is checked once the data
; block has passed, because the gap between the two is too short to decode it.
        lda job_sector
        lsr a
        lsr a
        lsr a
        lsr a
        tax
        lda gcr_code,x
        lsr a
        sta want_2
        lda #0
        ror a
        sta want_3
        lda job_sector
        and #$0f
        tax
        lda gcr_code,x
        asl a
        asl a
        ora want_3
        sta want_3
; The head: out to track 1 when its place is unknown, then to the track, two half tracks for each.
read_position
        lda head_track
        bne read_seek
        lda #90
        sta count
read_home
        lda #3
        jsr step_head
        dec count
        bne read_home
        lda #1
        sta head_track
read_seek
        lda head_track
        cmp job_track
        beq read_rate
        bcc read_inward
        lda #3
        jsr step_head
        lda #3
        jsr step_head
        dec head_track
        jmp read_seek
read_inward
        lda #1
        jsr step_head
        lda #1
        jsr step_head
        inc head_track
        jmp read_seek
read_rate
        jsr set_rate
; Up to 90 syncs: a header block that is the sector's, then the data block that follows it.
read_attempt
        lda #90
        sta attempts
read_find
        lda attempts
        bne read_try
        jmp read_no_sector
read_try
        dec attempts
        jsr wait_sync
        bcc read_first
        jmp read_timeout
read_first
        bvc read_first
        clv
        lda $1c01
        sta hdr_raw
        cmp #$52
        bne read_find
        ldy #1
read_header
        bvc read_header
        clv
        lda $1c01
        sta hdr_raw,y
        iny
        cpy #10
        bne read_header
        lda hdr_raw+2
        and #$0f
        cmp want_2
        bne read_other
        lda hdr_raw+3
        and #$fc
        cmp want_3
        beq read_match
read_other
        jmp read_find
read_match
        jsr wait_sync
        bcc read_block
        jmp read_timeout
read_block
        ldy #0
read_raw_low
        bvc read_raw_low
        clv
        lda $1c01
        sta raw_buf,y
        iny
        bne read_raw_low
read_raw_high
        bvc read_raw_high
        clv
        lda $1c01
        sta raw_buf+256,y
        iny
        cpy #69
        bne read_raw_high
; The header: decoded, its checksum, its sector and its track.
        lda #<hdr_raw
        sta src
        sta dst
        lda #>hdr_raw
        sta src+1
        sta dst+1
        lda #2
        sta groups
        jsr decode
        bcs read_bad_header
        lda hdr_raw
        cmp #$08
        bne read_bad_header
        lda hdr_raw+2
        eor hdr_raw+3
        eor hdr_raw+4
        eor hdr_raw+5
        cmp hdr_raw+1
        bne read_bad_header
        lda hdr_raw+2
        cmp job_sector
        bne read_bad_header
        lda hdr_raw+3
        cmp head_track
        beq read_data
        cmp #1
        bcc read_bad_header
        cmp #36
        bcs read_bad_header
        sta head_track
        jmp read_position
read_bad_header
        inc bad_headers
        lda bad_headers
        cmp #5
        bcc read_again
        jmp read_bad_headers
read_again
        jmp read_find
; The data block: decoded, its first byte, its checksum.
read_data
        lda #<raw_buf
        sta src
        sta dst
        lda #>raw_buf
        sta src+1
        sta dst+1
        lda #65
        sta groups
        jsr decode
        bcs read_err_23
        lda raw_buf
        cmp #$07
        bne read_err_22
        lda #0
        ldy #0
read_sum
        eor raw_buf+1,y
        iny
        bne read_sum
        cmp raw_buf+257
        bne read_err_23
read_copy
        lda raw_buf+1,y
        sta (job_buffer),y
        iny
        bne read_copy
        clc
        rts
read_err_22
        lda #22
        bne read_retry
read_err_23
        lda #23
; The error stands after 5 tries.
read_retry
        dec tries
        beq read_fail
        jmp read_attempt
read_timeout
        lda seen_sync
        beq read_not_ready
        lda #21
        bne read_fail
read_not_ready
        lda #74
        bne read_fail
read_bad_headers
        lda #27
        bne read_fail
read_no_sector
        lda #20
read_fail
        jsr set_error
        lda job_track
        sta status_track
        lda job_sector
        sta status_sector
        sec
        rts
