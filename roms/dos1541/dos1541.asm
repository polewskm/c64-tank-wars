; Copyright © Marcin Polewski
; SPDX-License-Identifier: MIT
; The 1541's DOS, written from the annexes alone: docs/designs/own-roms/dos1541.md, sections "Hardware", "The ROM's
; Start", "The command channel" and "The Main Loop", and docs/designs/own-roms/iec.md. Reset, the main loop, the
; command channel and the status text are here; everything that touches the serial bus after reset is in bus.asm and
; the reading of a sector in disk.asm, and the directory, files and channels in files.asm.

        .cpu "6502"

; The variables, one byte each, in the zero page.
        .virtual $0000
status          .byte ?
status_track    .byte ?
status_sector   .byte ?
device          .byte ?
role            .byte ?
channel         .byte ?
opening         .byte ?
run             .byte ?
under_atn       .byte ?
last            .byte ?
bus_byte        .byte ?
cmd_len         .byte ?
text_at         .byte ?
text_len        .byte ?
blink           .byte ?, ?
; Reading a sector (disk.asm): the job, the head's track (0 while unknown) and the working variables.
job_track       .byte ?
job_sector      .byte ?
job_buffer      .word ?
head_track      .byte ?
seen_sync       .byte ?
bad_headers     .byte ?
tries           .byte ?
attempts        .byte ?
count           .byte ?
seek_tmp        .byte ?
want_2          .byte ?
want_3          .byte ?
groups          .byte ?
src             .word ?
dst             .word ?
raw             .fill 5
codes           .fill 8
; The directory, files and channels (files.asm): the slot at work and its buffer, then one byte for each of the
; three slots, then the opening's working variables and two words.
slot            .byte ?
buf             .word ?
slot_state      .fill 3
slot_channel    .fill 3
slot_at         .fill 3
slot_last       .fill 3
slot_more       .fill 3
slot_empty      .fill 3
slot_track      .fill 3
slot_sector     .fill 3
pat_at          .byte ?
pat_end         .byte ?
want_type       .byte ?
mode            .byte ?
entry           .byte ?
out             .byte ?
free            .word ?
spin            .word ?
        .endv

; The command's bytes (41 at most) and the status text (31 at most).
cmd_buf = $0200
text_buf = $0240

        * = $c000
        .byte $97, $aa, $aa

; Reset: the ports as the annex's "The ROM's Start" says, the variables cleared, the status 73.
dos_reset
        sei
        cld
        ldx #$ff
        txs
        inx
        txa
dos_clear
        sta $00,x
        inx
        bne dos_clear
        lda #$1a
        sta $1802
        lda #0
        sta $1800
        sta $1c03
        sta $1c00
        lda #$6f
        sta $1c02
        lda #$ee
        sta $1c0c
        lda #$01
        sta $1c0b
        lda #$7f
        sta $180e
        sta $1c0e
        lda $1800
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        and #3
        clc
        adc #8
        sta device
        lda #$ff
        sta channel
        lda #73
        sta status

; The main loop: serve ATN when it is low. Otherwise count the polls; every 256th, about 4 ms, turn the motor off two
; seconds after the last sector was read, and set the LED: blinking while the status is an error, else on while a
; channel is open, else off.
main
        lda $1800
        bpl main_idle
        jsr serve_atn
        jmp main
main_idle
        inc blink
        bne main
        inc blink+1
        lda $1c00
        and #$04
        beq main_led
        inc spin
        bne main_led
        inc spin+1
        lda spin+1
        cmp #2
        bcc main_led
        lda $1c00
        and #$fb
        sta $1c00
main_led
        lda status
        cmp #20
        bcc main_steady
        cmp #73
        bne main_blink
main_steady
        lda slot_state
        ora slot_state+1
        ora slot_state+2
        bne main_led_on
main_led_off
        lda $1c00
        and #$f7
        sta $1c00
        jmp main
main_blink
        lda blink+1
        and #$40
        beq main_led_off
main_led_on
        lda $1c00
        ora #$08
        sta $1c00
        jmp main

; A the number: the status, with no track and no sector.
set_error
        sta status
        lda #0
        sta status_track
        sta status_sector
        rts

; The command in cmd_buf, cmd_len bytes of it.
command
        ldx cmd_len
        beq command_none
        cpx #42
        bne command_check
        lda #32
        jmp set_error
command_none
        rts
command_check
        lda cmd_buf
        cmp #$49
        bne command_not_i
        lda #0
        sta head_track
        lda #18
        sta job_track
        lda #0
        sta job_sector
        jsr read_dir
        bcs command_none
        lda #0
        jmp set_error
command_not_i
        cpx #1
        beq command_syntax
        cmp #$55
        bne command_write
        lda cmd_buf+1
        cmp #$49
        beq command_reset
        cmp #$4a
        beq command_reset
        cmp #$3a
        beq command_reset
command_syntax
        lda #31
        jmp set_error
command_reset
        jmp dos_reset
command_write
        ldy #4
command_loop
        cmp write_commands,y
        beq command_protect
        dey
        bpl command_loop
        bmi command_syntax
command_protect
        lda #26
        jmp set_error

; The letters of the commands that write: N, S, R, C and V.
write_commands
        .text "NSRCV"

; Makes the status text at text_buf: two digits, a comma, the message, a comma, the track, a comma, the sector and
; a 13. The status is then 0.
make_text
        ldx #0
        lda status
        jsr put_two
        lda #$2c
        sta text_buf,x
        inx
        ldy #0
msg_find
        lda msg_map,y
        cmp #$ff
        beq msg_syntax
        cmp status
        beq msg_known
        iny
        iny
        bne msg_find
msg_syntax
        ldy #msg_syntax_text - messages
        bne msg_copy
msg_known
        lda msg_map+1,y
        tay
msg_copy
        lda messages,y
        beq msg_done
        sta text_buf,x
        inx
        iny
        bne msg_copy
msg_done
        lda #$2c
        sta text_buf,x
        inx
        lda status_track
        jsr put_two
        lda #$2c
        sta text_buf,x
        inx
        lda status_sector
        jsr put_two
        lda #13
        sta text_buf,x
        inx
        stx text_len
        lda #0
        sta text_at
        jmp set_error

; A under 100 as two digits at text_buf,x; X moves past them.
put_two
        ldy #$30
put_tens
        cmp #10
        bcc put_units
        sbc #10
        iny
        bcs put_tens
put_units
        pha
        tya
        sta text_buf,x
        inx
        pla
        clc
        adc #$30
        sta text_buf,x
        inx
        rts

; Each status number and the offset of its message in `messages`; a number that isn't here has the syntax error's.
msg_map
        .byte 0, msg_ok - messages
        .byte 20, msg_read - messages
        .byte 21, msg_read - messages
        .byte 22, msg_read - messages
        .byte 23, msg_read - messages
        .byte 24, msg_read - messages
        .byte 27, msg_read - messages
        .byte 26, msg_protect - messages
        .byte 61, msg_not_open - messages
        .byte 62, msg_not_found - messages
        .byte 64, msg_mismatch - messages
        .byte 70, msg_no_channel - messages
        .byte 73, msg_version - messages
        .byte 74, msg_not_ready - messages
        .byte $ff

; The messages, each ended by a 0.
messages
msg_ok
        .text " OK"
        .byte 0
msg_read
        .text " READ ERROR"
        .byte 0
msg_protect
        .text " WRITE PROTECT ON"
        .byte 0
msg_syntax_text
        .text " SYNTAX ERROR"
        .byte 0
msg_not_open
        .text " FILE NOT OPEN"
        .byte 0
msg_not_found
        .text " FILE NOT FOUND"
        .byte 0
msg_mismatch
        .text " FILE TYPE MISMATCH"
        .byte 0
msg_no_channel
        .text " NO CHANNEL"
        .byte 0
msg_version
        .text "TANK WARS DOS V1 1541"
        .byte 0
msg_not_ready
        .text " DRIVE NOT READY"
        .byte 0
messages_end

        .include "bus.asm"
        .include "disk.asm"
        .include "files.asm"

        .cerror * > $eaa0, "the DOS runs past its start at $EAA0"
        .fill $eaa0 - *, $ff

; The start, at $EAA0: the reset vector names it, and vc64web starts the drive's CPU there whatever the vector holds.
dos_start
        jmp dos_reset

        .cerror * > $fffa, "the DOS runs past its vectors"
        .fill $fffa - *, $ff
        .word dos_rti, dos_start, dos_rti
