10 rem c64 tank wars - basic v2 - iteration 1: a duel on flat ground
20 poke 55,0:poke 56,48:clr:rem basic ends at $3000, sprites live above
30 vb=53248:dc=56320:sb=12288:g=12/256:dim tx(1),a(1),p(1),bt(7),bd(17),ec(2)
40 g9=9*g:bt(7)=1:for i=6 to 0 step-1:bt(i)=bt(i+1)*2:next
50 for i=0 to 17:read bd(i):next:for i=0 to 2:read ec(i):next
60 poke 53280,0:poke 53281,6:print "{clr}{wht}{down}{down}  c64 tank wars - basic v2":print
70 print "  drawing the tanks, please wait..."
100 rem the tank sprite with its barrel every 15 degrees: frames 0-12
110 for f=0 to 12:b=sb+f*64:for i=0 to 62:poke b+i,0:next
120 for i=0 to 17:poke b+45+i,bd(i):next
130 c=cos(f*15*{pi}/180):s=sin(f*15*{pi}/180)
140 for i=1 to 8:x=12+int(i*c+.5):y=15-int(i*s+.5):o=b+y*3+int(x/8)
150 poke o,peek(o)or bt(x and 7):next i,f
160 rem the shell: frame 13
170 b=sb+13*64:for i=0 to 63:poke b+i,0:next:poke b,64:poke b+3,224:poke b+6,64
180 rem the explosion: circles in frames 14-16
190 for f=0 to 2:b=sb+(14+f)*64:r=int(4+f*2.5):for i=0 to 63:poke b+i,0:next
200 for y=0 to 20:d=abs(y-10):if d>r then 230
210 h=int(sqr(r*r-d*d)+.5)
220 for x=12-h to 12+h:o=b+y*3+int(x/8):poke o,peek(o)or bt(x and 7):next
230 next y,f
300 rem a new game
310 print "{clr}":for i=1944 to 2023:poke i,160:next
320 for i=0 to 39:poke 56216+i,5:poke 56256+i,9:next
330 tx(0)=40:tx(1)=280:a(0)=45:a(1)=135:p(0)=60:p(1)=60:cu=0
340 poke vb+39,3:poke vb+40,7:poke vb+41,1:poke vb+23,8:poke vb+29,8
350 poke vb+27,0:poke vb+28,0:poke 2042,205
360 poke vb,52:poke vb+2,36:poke vb+16,2:poke vb+1,213:poke vb+3,213
370 poke 2040,192+int((a(0)+7)/15):poke 2041,192+int((a(1)+7)/15):poke vb+21,3
380 print "{home}{down}{gry3}stick/crsr: angle, power  fire/return"
400 rem a turn: aim until fire
410 gosub 500:h=0:pf=1:poke 198,0
420 poke dc,255:j1=peek(dc+1)and 31:j=31-(peek(dc)and j1)
425 if j1<31 then poke 198,0
430 get k$:fb=-((j and 16)>0):if k$=chr$(13) or k$=" " or (fb and pf=0) then 600
440 pf=fb:d=j and 15:if d=0 then h=0
450 if d then h=h+1:if h>1 and h<6 then d=0
460 if k$="{left}" then d=d or 4
470 if k$="{rght}" then d=d or 8
480 if k$="{up}" then d=d or 1
490 if k$="{down}" then d=d or 2
492 if d=0 then 420
494 c=a(cu)-((d and 4)>0)+((d and 8)>0):if c>=0 and c<=180 then a(cu)=c
496 c=p(cu)-((d and 1)>0)+((d and 2)>0):if c>=0 and c<=100 then p(cu)=c
498 poke 2040+cu,192+int((a(cu)+7)/15):gosub 500:goto 420
500 rem the status line
510 a$=right$(str$(1000+a(cu)),3):b$=right$(str$(1000+p(cu)),3)
520 print "{home}"mid$("{cyn}{yel}",cu+1,1)"player"str$(cu+1)"    angle "a$"   power "b$
530 return
600 rem the shell flies: each loop takes three of the assembly version's steps
610 an=a(cu)*{pi}/180:s=p(cu)*.12890625:u=s*cos(an):w=3*g-s*sin(an):n=0:ot=1-cu
620 x=tx(cu)+8*cos(an):y=178-8*sin(an):poke vb+21,7
630 x=x+u:y=y+w:w=w+g9:n=n+1:if x<0 or x>=320 then 700
640 if y>=176 then gosub 800:if hi>=0 then 750
650 if y>=184 then 720
660 xs=x+23:poke vb+4,xs and 255:poke vb+16,2-4*(xs>255):ys=y+49
670 if ys<0 then ys=0
680 poke vb+5,ys:goto 630
700 poke vb+21,3:goto 730
720 poke vb+21,3:bx=x:by=y:gosub 900
730 for i=1 to 300:next:cu=1-cu:goto 410
750 poke vb+21,3:bx=tx(hi):by=178:gosub 900:poke vb+21,2+(hi=1):gosub 900
760 wn=1-hi:print "{home}{down}"mid$("{cyn}{yel}",wn+1,1);
770 print "player"str$(wn+1)" wins! press fire to play again"
780 gosub 950:goto 300
800 rem has the shell hit a tank? hi is the tank, or -1
810 hi=-1:if abs(x-tx(ot))<=9 then hi=ot:return
820 if n>2 and abs(x-tx(cu))<=9 then hi=cu
830 return
900 rem an explosion centred on bx, by
910 poke vb+6,bx and 255:poke vb+16,2-8*(bx>255):poke vb+7,by+30
920 poke vb+21,peek(vb+21)or 8
930 for f=0 to 2:poke 2043,206+f:poke vb+42,ec(f):for i=1 to 100:next i,f
940 poke vb+21,peek(vb+21)and 247:return
950 rem wait for fire, return or space, released first
960 poke 198,0:fb=1
970 poke dc,255:j=peek(dc)and peek(dc+1)and 16:get k$
980 if k$=chr$(13) or k$=" " or (j=0 and fb=0) then return
990 fb=-(j=0):goto 970
2000 rem the hull: rows 15-20 of the tank sprite
2010 data 0,62,0,0,127,0,15,255,248,31,255,252,13,182,216,7,255,240
2020 rem explosion colours
2030 data 1,7,2
