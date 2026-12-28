import sys, json; sys.path.insert(0,"/tmp/B")
from lib import *
T=json.load(open("Btimes.json"))  # slide boundaries
home=Image.open("/tmp/rec/k_home.png").convert("RGB"); card=home.crop((0,990,1080,2190))
end=Image.open("/tmp/A/end.png").convert("RGB")
bgs=[grad((255,64,129),(122,40,200)), grad((20,160,90),(8,90,60)), grad((230,50,50),(140,20,40)), grad((255,214,10),(255,150,0)), grad((242,236,222),(225,215,190))]
s1=text_img(["YOUR 2026","GOALS","WRAPPED"],150)
s2a=text_img(["goals set"],80); s2b=text_img(["12"],420)
s3a=text_img(["goals finished"],80); s3b=text_img(["0"],420)
s4a=text_img(["top excuse"],80,color=(30,20,0)); s4b=text_img(['"I\'ll start','Monday"'],140,color=(30,20,0))
s5a=text_img(["2027:","ONE mountain."],110,color=(20,40,30),hl=[1],hlc=(30,90,60))
s5b=text_img(["one step a day."],70,color=(60,70,60))
def blobs(f,t,seed):
    d=ImageDraw.Draw(f,"RGBA"); import math
    for k in range(5):
        a=seed*1.7+k*1.3+t*0.8; x=W/2+math.cos(a)*420; y=H/2+math.sin(a*1.3)*700; r=160+60*math.sin(a*2)
        d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,28))
def view(img,z,cx,cy,w=W,h=H):
    cw,ch=img.width/z,img.height/z; x0=(img.width-cw)*cx; y0=(img.height-ch)*cy
    return img.resize((w,h),Image.BICUBIC,box=(x0,y0,x0+cw,y0+ch))
b=T["b"]; D=T["D"]
p=writer("Bv.mp4")
for i in range(int(D*FPS)):
    t=i/FPS
    if t<b[1]:
        f=bgs[0].copy(); blobs(f,t,1); punch(f,s1,t,620)
    elif t<b[2]:
        f=bgs[1].copy(); blobs(f,t,2); u=t-b[1]; punch(f,s2a,u,560); punch(f,s2b,u-0.12,700)
    elif t<b[3]:
        f=bgs[2].copy(); blobs(f,t,3); u=t-b[2]; punch(f,s3a,u,560); punch(f,s3b,u-0.12,700)
    elif t<b[4]:
        f=bgs[3].copy(); blobs(f,t,4); u=t-b[3]; punch(f,s4a,u,560); punch(f,s4b,u-0.15,700)
    elif t<b[5]:
        f=bgs[4].copy(); u=t-b[4]; punch(f,s5a,u,170)
        c=view(card,1+0.05*u,0.3,0.6,1080,1200); y=int(470+(1-E(u/0.35))*900); f.paste(c,(0,y))
        if u>0.8: punch(f,s5b,u-0.8,1720)
    else:
        f=view(end,1+0.02*(t-b[5]),0.5,0.5)
    for c in b[1:]:
        if c<=t<c+0.08: f=Image.blend(f,Image.new("RGB",(W,H),(255,255,255)),0.5*(1-(t-c)/0.08))
    p.stdin.write(np.asarray(f,dtype=np.uint8).tobytes())
p.stdin.close(); p.wait()
beat_track("Bbeat.wav",D)
