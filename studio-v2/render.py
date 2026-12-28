import subprocess, numpy as np
from PIL import Image
W,H,FPS=1080,1920,30
K=lambda n: Image.open(f"/tmp/rec/k_{n}.png").convert("RGB")
def layer(img, ov=None):
    img=img.copy()
    if ov: img.paste(ov,(0,0),ov)
    return img
R1=Image.open("R1.png"); R2=Image.open("R2.png")
A2=Image.open("a2.png")
home=K("home"); homeR=layer(home,R1)
before=K("before"); beforeR=layer(before,R2)
caps={n:Image.open(f"{n}.png") for n in ["c1","c2","c3","c4"]}
end=Image.open("end.png").convert("RGB")
def view(img, off, z=1.0, cx=0.5, cy=0.5):
    # crop 1080x1920 window at vertical offset off, then zoom z around (cx,cy)
    w=img.crop((0,off,W,off+H))
    if z!=1.0:
        cw,ch=W/z,H/z; x0=(W-cw)*cx; y0=(H-ch)*cy
        w=w.resize((W,H),Image.BICUBIC,box=(x0,y0,x0+cw,y0+ch))
    return w
segs=[]  # (start,end,fn(t_local,dur)->Image, caption list)
def E(p): return 1-(1-p)**3
def seg1(t,d): return view(homeR if t>1.4 else home,0,1+0.12*E(t/d),0.15,0.75)
def seg2(t,d):
    if t<1.0:
        f=view(beforeR,417,1+0.05*t,0.2,0.4); 
        if t<0.95: f.paste(A2,(0,-417+417),A2) if False else None
        return f
    if t<1.5: return view(K_t1,417,1.05,0.2,0.4)
    return view(K_af,417,1.05+0.06*E((t-1.5)/(d-1.5)),0.4,0.9)
K_t1=K("toast1"); K_af=K("after")
types=[K(f"type{i}") for i in range(1,5)]
def seg3(t,d): return view(types[min(3,int(t/ (d/4)))],417,1.08,0.4,0.6)
think=K("think"); ans=K("answer")
def seg4(t,d): return view(think,0) if t<0.8 else view(ans,0,1+0.08*E((t-0.8)/(d-0.8)),0.3,0.25)
def seg5(t,d): return end.resize((W,H)) if t<0 else view(end.copy().resize((W,2337)) if False else end,0,1+0.03*t/d)
plan=[(0,4.0,seg1),(4.0,8.4,seg2),(8.4,10.2,seg3),(10.2,13.6,seg4),(13.6,17.2,seg5)]
capplan=[("c1",0,4.0),("c2",4.2,8.4),("c3",8.4,10.2),("c4",11.0,13.6)]
p=subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p","vid.mp4"],stdin=subprocess.PIPE)
N=int(17.2*FPS)
for i in range(N):
    t=i/FPS
    for a,b,fn in plan:
        if a<=t<b: f=fn(t-a,b-a); break
    # whip-in transition: first 5 frames of each segment slide from right
    for a,b,fn in plan[1:]:
        if a<=t<a+5/FPS:
            q=(t-a)/(5/FPS); sh=int((1-E(q))*W*0.6)
            g=Image.new("RGB",(W,H)); g.paste(f,(sh,0)); f=g
    if 4.0<=t<4.95: f.paste(A2,(0,0),A2)
    for n,a,b in capplan:
        if a<=t<b: f.paste(caps[n],(0,0),caps[n])
    # tap ripple at 4.95
    if 4.9<=t<5.25:
        from PIL import ImageDraw
        d=ImageDraw.Draw(f); r=int(30+120*(t-4.9)/0.35); cx,cy=291,1169-417
        d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=(255,255,255),width=8)
    p.stdin.write(np.asarray(f,dtype=np.uint8).tobytes())
p.stdin.close(); p.wait(); print("done")
