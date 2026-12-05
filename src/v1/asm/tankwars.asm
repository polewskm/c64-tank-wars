; C64 Tank Wars: the assembly version, for 64tass.
;
; Iteration 1, the walking skeleton: two players take turns on flat ground, setting the barrel's angle and the shot's
; power with a joystick in either port or the cursor keys, and firing with the fire button, RETURN or SPACE. The shell
; flies under gravity; hitting the other tank wins.
;
; The memory map, physics and controls follow docs/designs/game-design.md.

        .cpu "6502"

; ---------------------------------------------------------------------------------------------------------------------
; Memory map: the VIC-II uses bank 2 ($8000-$BFFF), BASIC's ROM is switched out so the bitmap under it is RAM.

SCREEN      = $8000             ; the bitmap's colours: high nibble for set pixels, low for clear ones
SPRITES     = $8400             ; sprite shapes, 64 bytes each, up to $8FFF
FONT        = $9000             ; screen codes 0-63 from the character ROM (the VIC-II sees ROM here, the CPU RAM)
BITMAP      = $a000             ; 320x200 hi-res bitmap, 8000 bytes
SPRPTR      = SCREEN + $3f8     ; sprite pointers
SPRBASE     = (SPRITES - $8000) / 64

TANK_FRAMES = 37                ; the barrel every 5 degrees, 0-180
FRAME_SHELL = 37
FRAME_BOOM  = 38                ; four explosion frames
BOOM_FRAMES = 4

GROUND_Y    = 184               ; the first row of ground
TANK_TOP    = GROUND_Y - 21     ; a tank sprite's top row: its bottom row sits on the ground
PIVOT_Y     = TANK_TOP + 15     ; where the barrel turns
HIT_TOP     = TANK_TOP + 13     ; a shell this low or lower, and within HIT_HALF columns, hits the tank
HIT_HALF    = 9
GRAVITY     = 12                ; 12/256 pixel per step per step
SELF_SAFE   = 8                 ; steps before a shell can hit its own tank

ACT_LEFT    = $01               ; barrel left: angle up
ACT_RIGHT   = $02               ; barrel right: angle down
ACT_UP      = $04               ; more power
ACT_DOWN    = $08               ; less power
ACT_FIRE    = $10

CIA1_PRA    = $dc00             ; joystick 2, keyboard columns
CIA1_PRB    = $dc01             ; joystick 1, keyboard rows
KEYCOUNT    = $c6               ; characters in the keyboard buffer
GETIN       = $ffe4
STOP        = $ffe1

; ---------------------------------------------------------------------------------------------------------------------
; Zero page, $02-$8F: BASIC's, which the game doesn't use.

        .virtual $02
ptr         .word ?             ; general pointers
ptr2        .word ?
src         .word ?
dst         .word ?
t1          .byte ?             ; scratch
t2          .byte ?
t3          .byte ?
m1          .byte ?             ; mul8x8 operands; m1 also holds the product's low byte
m2          .byte ?
prodhi      .byte ?
px          .byte ?             ; sprite pixel to plot
py          .byte ?
spr_row     .byte ?             ; py * 3
frame       .byte ?
bp          .word ?
cur         .byte ?             ; whose turn: 0 or 1
ang         .fill 2             ; each tank's angle, 0-180
power         .fill 2             ; each tank's power, 0-100
txl         .fill 2             ; each tank's x, 0-319
txh         .fill 2
joy         .byte ?             ; joysticks, active high: up, down, left, right, fire
j1          .byte ?             ; joystick 1, raw
act         .byte ?             ; this frame's actions
hold        .byte ?             ; frames a direction has been held
fireprev    .byte ?             ; fire was down last frame
aq          .byte ?             ; the angle folded into 0-90
neg         .byte ?             ; the shot goes left
sxf         .byte ?             ; shell x: fraction, low, high (signed)
sxl         .byte ?
sxh         .byte ?
syf         .byte ?             ; shell y
syl         .byte ?
syh         .byte ?
vxl         .byte ?             ; shell velocity, 8.8 signed
vxh         .byte ?
vyl         .byte ?
vyh         .byte ?
steps       .word ?
bx          .word ?             ; explosion centre
by          .byte ?
hit         .byte ?             ; the tank a shell hit
winner      .byte ?
        .cerror * > $90, "zero page overflows into the KERNAL's"
        .endv

; ---------------------------------------------------------------------------------------------------------------------
; Text: screen codes, ending with $FF.

        .enc "game"
        .cdef "@Z", 0
        .cdef " ?", 32

; ---------------------------------------------------------------------------------------------------------------------

        * = $0801
        .word (+), 10                           ; 10 SYS start
        .null $9e, format("%d", start)
+       .word 0

start   sei
        lda #$36                                ; BASIC ROM out, KERNAL and I/O in
        sta $01
        lda #<nmi                               ; RUN/STOP-RESTORE puts BASIC back first
        sta $0318
        lda #>nmi
        sta $0319
        cli
        jsr copy_font
        jsr make_sprites
        jsr init_vic

new_game
        jsr draw_field
        lda #<40
        sta txl
        lda #>40
        sta txh
        lda #<280
        sta txl+1
        lda #>280
        sta txh+1
        lda #45
        sta ang
        lda #135
        sta ang+1
        lda #60
        sta power
        sta power+1
        lda #0
        sta cur
        ldx #0
        jsr place_tank
        ldx #1
        jsr place_tank
        lda #%00000011
        sta $d015
        jsr draw_labels

turn    jsr draw_turn
        jsr aim
        jsr fly
        cmp #2
        beq tank_hit
        cmp #1
        bne +
        jsr boom                                ; the ground
+       ldx #30
        jsr wait_frames
        lda cur
        eor #1
        sta cur
        jmp turn

tank_hit
        lda hit                                 ; the player who didn't get hit wins
        eor #1
        sta winner
        ldx hit
        lda txl,x
        sta bx
        lda txh,x
        sta bx+1
        lda #PIVOT_Y
        sta by
        jsr boom
        ldx hit                                 ; the hit tank is gone
        lda tankbit,x
        eor #$ff
        and $d015
        sta $d015
        jsr boom
        ldx winner
        lda pcol,x
        asl a
        asl a
        asl a
        asl a
        ldy #1
        jsr colour_row
        lda #<msg_wins
        ldx #>msg_wins
        ldy #1
        jsr print_line
        lda winner
        clc
        adc #"1"
        ldx #7
        ldy #1
        jsr print_char
        jsr wait_fire
        jmp new_game

; ---------------------------------------------------------------------------------------------------------------------
; RUN/STOP-RESTORE: switch BASIC back in, then the KERNAL's warm start. RESTORE alone does nothing.

nmi     pha
        txa
        pha
        tya
        pha
        lda #$7f
        sta $dd0d
        ldy $dd0d
        jsr $f6bc                               ; read the STOP key
        jsr STOP
        bne +
        lda #$37
        sta $01
        jmp $fe66                               ; the KERNAL's BRK/NMI warm start
+       pla
        tay
        pla
        tax
        pla
        rti

; ---------------------------------------------------------------------------------------------------------------------
; Set-up.

; Copies screen codes 0-63 of the character ROM to FONT.
copy_font
        sei
        lda #$33                                ; character ROM in at $D000
        sta $01
        ldx #0
-       lda $d000,x
        sta FONT,x
        lda $d100,x
        sta FONT+$100,x
        inx
        bne -
        lda #$36
        sta $01
        cli
        rts

; Draws every sprite shape: the tank with its barrel at each angle, the shell, the explosion.
make_sprites
        lda #<SPRITES
        sta ptr
        lda #>SPRITES
        sta ptr+1
        ldx #12                                 ; $8400-$8FFF
        lda #0
        tay
-       sta (ptr),y
        iny
        bne -
        inc ptr+1
        dex
        bne -

        lda #<barrel
        sta bp
        lda #>barrel
        sta bp+1
        lda #0
        sta frame
_tank   lda frame
        jsr frame_ptr
        ldx #body_end-body-1                    ; the hull in the bottom rows
        ldy #63-1
-       lda body,x
        sta (ptr),y
        dey
        dex
        bpl -
        ldy #0                                  ; the barrel: eight (dx, dy) pairs from the pivot
-       lda (bp),y
        clc
        adc #12
        sta px
        iny
        lda #15
        sec
        sbc (bp),y
        sta py
        iny
        sty t3
        jsr spr_plot
        ldy t3
        cpy #16
        bne -
        lda bp
        clc
        adc #16
        sta bp
        bcc +
        inc bp+1
+       inc frame
        lda frame
        cmp #TANK_FRAMES
        bne _tank

        lda #FRAME_SHELL                        ; a small cross in the top-left corner
        jsr frame_ptr
        ldy #0                                  ; rows 0 and 2: the middle pixel
        lda #$40
        sta (ptr),y
        ldy #6
        sta (ptr),y
        ldy #3
        lda #$e0
        sta (ptr),y

        lda #0                                  ; filled circles of growing radius around (12, 10)
        sta frame
_boom   lda frame
        clc
        adc #FRAME_BOOM
        jsr frame_ptr
        lda #0
        sta py
_row    lda py                                  ; t1 = |row - 10|
        sec
        sbc #10
        bcs +
        eor #$ff
        adc #1
+       sta t1
        lda frame                               ; halfwidth[frame * 11 + t1]
        asl a
        asl a
        asl a
        clc
        adc frame
        adc frame
        adc frame
        adc t1
        tax
        lda halfwidth,x
        bmi _nextrow
        sta t1
        lda #12
        sec
        sbc t1
        sta px
        lda t1                                  ; 2 * half + 1 pixels
        asl a
        sta t2
        inc t2
-       jsr spr_plot
        inc px
        dec t2
        bne -
_nextrow
        inc py
        lda py
        cmp #21
        bne _row
        inc frame
        lda frame
        cmp #BOOM_FRAMES
        bne _boom
        rts

; ptr = the shape of sprite frame A.
frame_ptr
        pha
        lsr a
        lsr a
        clc
        adc #>SPRITES
        sta ptr+1
        pla
        and #3
        tax
        lda quarter,x
        sta ptr
        rts

; Sets pixel (px, py) of the sprite shape at ptr. Uses A, X and Y.
spr_plot
        lda py
        asl a
        adc py
        sta spr_row
        lda px
        lsr a
        lsr a
        lsr a
        clc
        adc spr_row
        tay
        lda px
        and #7
        tax
        lda (ptr),y
        ora bitmask,x
        sta (ptr),y
        rts

init_vic
        lda $dd00                               ; VIC-II bank 2
        and #%11111100
        ora #%00000001
        sta $dd00
        lda #$08                                ; colours at +$0000, bitmap at +$2000
        sta $d018
        lda #$3b                                ; bitmap mode, screen on, 25 rows
        sta $d011
        lda #$c8                                ; hi-res, 40 columns
        sta $d016
        lda #250                                ; wait_frame watches for raster line 250
        sta $d012
        lda #0
        sta $d020
        sta $d01b                               ; sprites in front
        sta $d01c                               ; hi-res sprites
        sta $d015
        lda #%00001000                          ; the explosion is double size
        sta $d017
        sta $d01d
        lda pcol
        sta $d027
        lda pcol+1
        sta $d028
        lda #0                                  ; black shell
        sta $d029
        lda #SPRBASE+FRAME_SHELL
        sta SPRPTR+2
        rts

; Clears the bitmap, colours it, and draws the ground.
draw_field
        lda #0
        sta $d015
        lda #<BITMAP
        sta ptr
        lda #>BITMAP
        sta ptr+1
        ldx #>8192
        lda #0
        tay
-       sta (ptr),y
        iny
        bne -
        inc ptr+1
        dex
        bne -
        lda #$ff                                ; rows 23 and 24 are ground
        ldx #0
-       sta BITMAP+23*320,x
        sta BITMAP+23*320+256,x
        inx
        bne -
        ldx #127
-       sta BITMAP+23*320+512,x
        dex
        bpl -
        ldy #24
-       lda rowcolour,y
        jsr colour_row
        dey
        bpl -
        rts

; Fills character row Y's colours with A. Keeps X and Y.
colour_row
        pha
        lda scrlo,y
        sta ptr
        lda scrhi,y
        sta ptr+1
        pla
        sty t3
        ldy #39
-       sta (ptr),y
        dey
        bpl -
        ldy t3
        rts

; Puts tank X's sprite where it stands, its barrel at its angle. Keeps X.
place_tank
        txa
        asl a
        tay
        lda txl,x
        clc
        adc #12                                 ; the sprite's left edge is 12 pixels left of the tank's x
        sta $d000,y
        lda txh,x
        adc #0
        beq +
        lda $d010
        ora tankbit,x
        bne ++
+       lda tankbit,x
        eor #$ff
        and $d010
+       sta $d010
        lda #TANK_TOP+50
        sta $d001,y
        ldy ang,x
        lda div5,y
        clc
        adc #SPRBASE
        sta SPRPTR,x
        rts

; ---------------------------------------------------------------------------------------------------------------------
; The status line.

draw_labels
        lda #<msg_status
        ldx #>msg_status
        ldy #0
        jsr print_line
        lda #<msg_help
        ldx #>msg_help
        ldy #1
        jsr print_line
        lda #$f0
        ldy #1
        jmp colour_row

; Shows whose turn it is, in their colour, with their angle and power.
draw_turn
        ldx cur
        lda pcol,x
        asl a
        asl a
        asl a
        asl a
        ldy #0
        jsr colour_row
        lda cur
        clc
        adc #"1"
        ldx #7
        ldy #0
        jsr print_char
draw_values
        ldx cur
        lda ang,x
        ldx #18
        ldy #0
        jsr print_num
        ldx cur
        lda power,x
        ldx #30
        ldy #0
        jmp print_num

; Prints the 40-character line at A (low), X (high) on row Y.
print_line
        sta ptr2
        stx ptr2+1
        ldx #0
        jmp print_at

; Prints the screen code A at column X, row Y.
print_char
        sta charbuf
        lda #<charbuf
        sta ptr2
        lda #>charbuf
        sta ptr2+1
        jmp print_at

; Prints A as three digits at column X, row Y.
print_num
        stx t1
        sty t2
        ldy #"0"
-       cmp #100
        bcc +
        sbc #100
        iny
        bne -
+       sty numbuf
        ldy #"0"
-       cmp #10
        bcc +
        sbc #10
        iny
        bne -
+       sty numbuf+1
        ora #"0"
        sta numbuf+2
        lda #<numbuf
        sta ptr2
        lda #>numbuf
        sta ptr2+1
        ldx t1
        ldy t2
        ; falls through

; Prints the text at ptr2 at column X, row Y of the bitmap, from the copied character set.
print_at
        lda col8lo,x
        clc
        adc rowlo,y
        sta dst
        lda col8hi,x
        adc rowhi,y
        sta dst+1
        ldx #0
_char   txa
        tay
        lda (ptr2),y
        cmp #$ff
        beq _done
        pha
        asl a
        asl a
        asl a
        sta src
        pla
        lsr a
        lsr a
        lsr a
        lsr a
        lsr a
        clc
        adc #>FONT
        sta src+1
        ldy #7
-       lda (src),y
        sta (dst),y
        dey
        bpl -
        lda dst
        clc
        adc #8
        sta dst
        bcc +
        inc dst+1
+       inx
        bne _char
_done   rts

; ---------------------------------------------------------------------------------------------------------------------
; Controls.

; Lets the current player aim until they fire.
aim     lda #1                                  ; a fire button still held from before doesn't count
        sta fireprev
        lda #0
        sta hold
        sta KEYCOUNT
_loop   jsr wait_frame
        jsr controls
        ldx cur
        lda act
        and #ACT_FIRE
        bne _done
        lda act
        and #ACT_LEFT
        beq +
        lda ang,x
        cmp #180
        bcs +
        inc ang,x
+       lda act
        and #ACT_RIGHT
        beq +
        lda ang,x
        beq +
        dec ang,x
+       lda act
        and #ACT_UP
        beq +
        lda power,x
        cmp #100
        bcs +
        inc power,x
+       lda act
        and #ACT_DOWN
        beq +
        lda power,x
        beq +
        dec power,x
+       lda act
        beq _loop
        jsr place_tank
        jsr draw_values
        jmp _loop
_done   rts

; Waits for fire (either joystick, RETURN or SPACE), released first.
wait_fire
        lda #1
        sta fireprev
        lda #0
        sta KEYCOUNT
-       jsr wait_frame
        jsr controls
        and #ACT_FIRE
        beq -
        rts

; Reads both joysticks and the keyboard into act: a joystick direction on its first frame, then repeating, faster
; the longer it is held; fire once per press.
controls
        sei
        lda #$ff                                ; no keyboard column, so port 1 reads the joystick alone
        sta CIA1_PRA
        lda CIA1_PRB
        and #$1f
        sta j1
        lda CIA1_PRA
        cli
        and #$1f
        and j1
        eor #$1f
        sta joy
        lda j1                                  ; port 1 shares the keyboard's wires: while it's pushed,
        cmp #$1f                                ; drop the phantom keys it types
        beq +
        lda #0
        sta KEYCOUNT
+       lda #0
        sta act
        lda joy
        and #$10
        beq _nofire
        lda fireprev
        bne +
        lda #ACT_FIRE
        sta act
+       lda #1
        sta fireprev
        bne _dirs
_nofire sta fireprev
_dirs   lda joy
        and #$0f
        beq _nodir
        ldx hold
        inx
        bne +
        dex
+       stx hold
        cpx #1
        beq _act
        cpx #16
        bcc _keys
        cpx #48
        bcs _act
        txa
        and #1
        bne _keys
_act    lda joy
        and #$0f
        tax
        lda joymap,x
        ora act
        sta act
        jmp _keys
_nodir  sta hold
_keys   jsr GETIN
        cmp #0
        beq _out
        ldx #size(keycodes)-1
-       cmp keycodes,x
        beq +
        dex
        bpl -
        bmi _out
+       lda keyacts,x
        ora act
        sta act
_out    lda act
        rts

; Waits for raster line 250, once a frame, on PAL and NTSC alike: the VIC-II latches the line even while the
; KERNAL's interrupt runs.
wait_frame
-       lda $d019
        and #1
        beq -
        sta $d019
        rts

; Waits X frames. Keeps Y.
wait_frames
-       jsr wait_frame
        dex
        bne -
        rts

; ---------------------------------------------------------------------------------------------------------------------
; The shell.

; Flies the current player's shell; returns A = 1 ground, 2 a tank (in hit), 3 off the side.
fly     jsr shell_init
        lda #0
        sta steps
        sta steps+1
        jsr shell_sprite
        lda $d015
        ora #%00000100
        sta $d015
_loop   jsr wait_frame
        jsr shell_step
        inc steps
        bne +
        inc steps+1
+       jsr shell_check
        bne _end
        jsr shell_sprite
        jmp _loop
_end    pha
        stx hit
        lda sxl
        sta bx
        lda sxh
        sta bx+1
        lda syl
        sta by
        lda $d015
        and #%11111011
        sta $d015
        pla
        rts

; Starts the shell at the muzzle with the speed of the current angle and power.
shell_init
        ldx cur
        lda ang,x
        cmp #91
        bcc +
        lda #180                                ; pointing left: mirror into 0-90
        sec
        sbc ang,x
        ldy #1
        bne ++
+       ldy #0
+       sta aq
        sty neg
        tay                                     ; vx = power * 176 cos / 16
        lda cos176,y
        sta m2
        lda power,x
        sta m1
        jsr mul8x8
        jsr shr4
        lda m1
        sta vxl
        lda prodhi
        sta vxh
        lda #90                                 ; vy = -(power * 176 sin / 16)
        sec
        sbc aq
        tay
        lda cos176,y
        sta m2
        ldx cur
        lda power,x
        sta m1
        jsr mul8x8
        jsr shr4
        sec
        lda #0
        sbc m1
        sta vyl
        lda #0
        sbc prodhi
        sta vyh
        lda neg
        beq +
        sec
        lda #0
        sbc vxl
        sta vxl
        lda #0
        sbc vxh
        sta vxh
+       ldx cur                                 ; x = the tank's x + 8 cos, signed
        ldy aq
        lda muzzle,y
        ldy neg
        beq +
        eor #$ff
        clc
        adc #1
+       sta t1
        ldy #0
        ora #0
        bpl +
        dey
+       clc
        lda t1
        adc txl,x
        sta sxl
        tya
        adc txh,x
        sta sxh
        lda #$80
        sta sxf
        sta syf
        lda #90                                 ; y = the pivot - 8 sin
        sec
        sbc aq
        tay
        lda #PIVOT_Y
        sec
        sbc muzzle,y
        sta syl
        lda #0
        sta syh
        rts

; (prodhi, m1) >>= 4
shr4    ldx #4
-       lsr prodhi
        ror m1
        dex
        bne -
        rts

; One step: position += velocity, then gravity.
shell_step
        ldx #0
        lda vxh
        bpl +
        dex
+       clc
        lda sxf
        adc vxl
        sta sxf
        lda sxl
        adc vxh
        sta sxl
        txa
        adc sxh
        sta sxh
        ldx #0
        lda vyh
        bpl +
        dex
+       clc
        lda syf
        adc vyl
        sta syf
        lda syl
        adc vyh
        sta syl
        txa
        adc syh
        sta syh
        clc
        lda vyl
        adc #GRAVITY
        sta vyl
        bcc +
        inc vyh
+       rts

; Where is the shell? A = 0 flying, 1 ground, 2 a tank (X), 3 off the side.
shell_check
        lda sxh
        bmi _off
        cmp #2
        bcs _off
        cmp #1
        bne +
        lda sxl
        cmp #<320
        bcs _off
+       lda syh
        bmi _fly                                ; above the top of the screen
        bne _ground
        ldx #1
_tank   cpx cur
        bne +
        lda steps+1
        bne +
        lda steps
        cmp #SELF_SAFE
        bcc _next
+       lda syl
        cmp #HIT_TOP
        bcc _next
        cmp #GROUND_Y
        bcs _next
        lda sxl                                 ; |x - tank x| <= HIT_HALF
        sec
        sbc txl,x
        sta t1
        lda sxh
        sbc txh,x
        sta t2
        lda t1
        clc
        adc #HIT_HALF
        sta t1
        lda t2
        adc #0
        bne _next
        lda t1
        cmp #2*HIT_HALF+1
        bcs _next
        lda #2
        rts
_next   dex
        bpl _tank
        lda syl
        cmp #GROUND_Y
        bcs _ground
_fly    lda #0
        rts
_ground lda #1
        rts
_off    lda #3
        rts

; Moves the shell's sprite to the shell: its centre pixel is (1, 1).
shell_sprite
        lda sxl
        clc
        adc #24-1
        sta $d004
        lda sxh
        adc #0
        beq +
        lda $d010
        ora #%00000100
        bne ++
+       lda $d010
        and #%11111011
+       sta $d010
        lda syl                                 ; above the screen, park it in the border
        clc
        adc #50-1
        tax
        lda syh
        adc #0
        beq +
        ldx #0
+       stx $d005
        rts

; Shows an explosion centred on (bx, by).
boom    lda bx
        sta $d006
        lda bx+1
        beq +
        lda $d010
        ora #%00001000
        bne ++
+       lda $d010
        and #%11110111
+       sta $d010
        lda by
        clc
        adc #30
        sta $d007
        lda $d015
        ora #%00001000
        sta $d015
        ldy #0
-       tya
        clc
        adc #SPRBASE+FRAME_BOOM
        sta SPRPTR+3
        lda boomcolour,y
        sta $d02a
        ldx #5
        jsr wait_frames
        iny
        cpy #BOOM_FRAMES
        bne -
        lda $d015
        and #%11110111
        sta $d015
        rts

; m1 * m2 -> prodhi (high), m1 (low). Uses A and X.
mul8x8  lda #0
        ldx #8
        lsr m1
-       bcc +
        clc
        adc m2
+       ror a
        ror m1
        dex
        bne -
        sta prodhi
        rts

; ---------------------------------------------------------------------------------------------------------------------
; Tables, computed by 64tass.

cos176      .byte round(176 * cos(rad(range(91))))     ; launch speed per power: power * this / 16, in 1/256 px
muzzle      .byte round(8 * cos(rad(range(91))))       ; the muzzle's distance from the pivot
div5        .byte (range(181) + 2) / 5                 ; the barrel's frame for an angle
barrel      .for f := 0, f < TANK_FRAMES, f += 1       ; (dx, dy) of the barrel's 8 pixels at each 5 degrees
              .for i := 1, i <= 8, i += 1
                .char round(i * cos(rad(5 * f))), round(i * sin(rad(5 * f)))
              .next
            .next
radii       = [3, 5, 7, 9]
halfwidth   .for k := 0, k < BOOM_FRAMES, k += 1       ; each explosion frame's half-width at each distance from row 10
              .for d := 0, d <= 10, d += 1
                .char d <= radii[k] ? round(sqrt(radii[k] ** 2 - d ** 2)) : -1
              .next
            .next
rowlo       .byte <(BITMAP + range(25) * 320)
rowhi       .byte >(BITMAP + range(25) * 320)
col8lo      .byte <(range(40) * 8)
col8hi      .byte >(range(40) * 8)
scrlo       .byte <(SCREEN + range(25) * 40)
scrhi       .byte >(SCREEN + range(25) * 40)
quarter     .byte 0, 64, 128, 192
bitmask     .byte $80, $40, $20, $10, $08, $04, $02, $01
tankbit     .byte %00000001, %00000010
pcol        .byte 3, 7                                  ; player 1 cyan, player 2 yellow
boomcolour  .byte 1, 7, 8, 2
; Rows 0-1 the status line, 2-9 blue sky, 10-22 light blue sky, 23 grass, 24 earth.
rowcolour   .byte $10, $f0
            .fill 8, $06
            .fill 13, $0e
            .byte $5e, $9e
; joystick bits (up, down, left, right) -> actions
joymap      .byte ((range(16) & 3) << 2) | (range(16) >> 2)
keycodes    .byte $9d, $1d, $91, $11, $0d, $20         ; cursor left, right, up, down, RETURN, SPACE
keyacts     .byte ACT_LEFT, ACT_RIGHT, ACT_UP, ACT_DOWN, ACT_FIRE, ACT_FIRE
; The hull: rows 15-20 of the tank sprite, three bytes a row.
body        .byte $00, $3e, $00                         ; ..........#####.........
            .byte $00, $7f, $00                         ; .........#######........
            .byte $0f, $ff, $f8                         ; ....#################...
            .byte $1f, $ff, $fc                         ; ...###################..
            .byte $0d, $b6, $d8                         ; ....##.##.##.##.##.##...
            .byte $07, $ff, $f0                         ; .....###############....
body_end

msg_status  .text "PLAYER 1    ANGLE 000   POWER 000       ", $ff
msg_help    .text "STICK/CRSR: ANGLE, POWER  FIRE/RETURN   ", $ff
msg_wins    .text "PLAYER 1 WINS!  PRESS FIRE TO PLAY AGAIN", $ff
numbuf      .text "000", $ff
charbuf     .text "0", $ff

        .cerror * > SCREEN, "the program runs into the VIC-II's bank at $8000"
