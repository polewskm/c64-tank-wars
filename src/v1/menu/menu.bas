10 rem c64 tank wars v1 - the disk's menu: pick a version, it loads and runs
20 dc=56320:m=0:n=2:pf=1:pd=3:poke 657,128:rem shift and c= can't switch case
30 poke 53280,0:poke 53281,6:print "{swuc}{clr}{wht}{down}{down}  c64 tank wars v1":print
40 print "  pick a version with a joystick in"
50 print "  either port or the cursor keys,"
60 print "  then press fire, return or space.":print
70 print "    6502 assembly":print "    basic v2"
100 rem the marker shows the pick
110 for i=0 to n-1:poke 1026+40*(8+i),32-30*(i=m):next
120 get k$:poke dc,255:j1=peek(dc+1)and 31:j=31-(peek(dc)and j1)
130 if j1<31 then k$="":poke 198,0
140 fb=-((j and 16)>0):d=j and 3
150 if k$=chr$(13) or k$=" " or (fb and pf=0) then 200
160 o=m:if k$="{up}" or (d=1 and pd=0) then m=m+(m>0)
170 if k$="{down}" or (d=2 and pd=0) then m=m-(m<n-1)
180 pf=fb:pd=d:if m=o then 120
190 goto 110
200 rem let go of both joysticks, then load and run the pick
210 poke dc,255:if (peek(dc)and peek(dc+1)and 31)<31 then 210
220 n$="tank wars":if m=1 then n$="tank wars basic"
230 print "{clr}{down}{down}load"chr$(34)n$chr$(34)",8"
240 print "{down}{down}{down}{down}run{home}";
250 poke 198,0:poke 631,13:poke 632,13:poke 198,2:end
