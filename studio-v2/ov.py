from PIL import Image, ImageDraw, ImageFont
W,H=1080,1920
F="/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
def cap(name, lines, y, size=78, hl=None):
    im=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(im); f=ImageFont.truetype(F,size)
    for i,l in enumerate(lines):
        tw=d.textlength(l,font=f); x=(W-tw)/2; yy=y+i*int(size*1.18)
        bg=(255,214,10) if hl and i in hl else (255,255,255)
        d.rounded_rectangle((x-28,yy-10,x+tw+28,yy+size*1.12),radius=22,fill=bg)
        d.text((x,yy),l,font=f,fill=(10,10,10))
    im.save(name)
def ring(name, box, pad=18):
    im=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    x0,y0,x1,y1=box; d.rounded_rectangle((x0-pad,y0-pad,x1+pad,y1+pad),radius=40,outline=(235,30,30),width=12); im.save(name)
def arrow(name, tip, frm):
    import math
    im=Image.new("RGBA",(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.line([frm,tip],fill=(235,30,30),width=18)
    a=math.atan2(tip[1]-frm[1],tip[0]-frm[0]); L=60
    for s in (-0.5,0.5):
        d.line([tip,(tip[0]-L*math.cos(a+s),tip[1]-L*math.sin(a+s))],fill=(235,30,30),width=18)
    im.save(name)
cap("c1.png",["this app turns your goal","into a MOUNTAIN 🏔"[:-2]],520,size=70,hl=[1])
ring("r1.png",(48,585,330,665))
cap("c2.png",["finish a task.","you move UP."],1250,size=70,hl=[1])
arrow("a2.png",(505,760),(770,990))
ring("r2.png",(100,914,482,1036))
cap("c3.png",["tell it anything"],980,size=70)
cap("c4.png",["real AI.","knows your whole week."],1300,size=70,hl=[0])
