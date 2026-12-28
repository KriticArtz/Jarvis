import numpy as np, subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS=1080,1920,30
XB="/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
SERIF="/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
def E(p): p=max(0,min(1,p)); return 1-(1-p)**3
def grad(c1,c2):
    a=np.linspace(0,1,H)[:,None,None]; g=(np.array(c1)*(1-a)+np.array(c2)*a).astype(np.uint8)
    return Image.fromarray(np.repeat(g,W,axis=1))
def text_img(lines, size, color=(255,255,255), font=XB, spacing=1.08, hl=None, hlc=(255,214,10)):
    f=ImageFont.truetype(font,size); lh=int(size*spacing)
    im=Image.new("RGBA",(W,lh*len(lines)+40),(0,0,0,0)); d=ImageDraw.Draw(im)
    for i,l in enumerate(lines):
        tw=d.textlength(l,font=f); d.text(((W-tw)/2,i*lh),l,font=f,fill=hlc if hl and i in hl else color)
    return im
def bubble(lines,size=64):
    f=ImageFont.truetype(XB,size); lh=int(size*1.25)
    im=Image.new("RGBA",(W,lh*len(lines)+60),(0,0,0,0)); d=ImageDraw.Draw(im)
    for i,l in enumerate(lines):
        tw=d.textlength(l,font=f); x=(W-tw)/2; y=i*lh+10
        d.rounded_rectangle((x-30,y-12,x+tw+30,y+size*1.15),radius=24,fill=(255,255,255))
        d.text((x,y),l,font=f,fill=(12,12,12))
    return im
def punch(base, overlay, t, y, dur=0.2):
    p=E(t/dur); s=1.35-0.35*p
    o=overlay.resize((max(1,int(overlay.width*s)),max(1,int(overlay.height*s))),Image.BICUBIC)
    if p<1:
        a=np.array(o); a[...,3]=(a[...,3]*min(1,p*2)).astype(np.uint8); o=Image.fromarray(a)
    base.paste(o,(int((W-o.width)/2),int(y-(o.height-overlay.height)/2)),o)
def writer(path):
    return subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p",path],stdin=subprocess.PIPE)
def beat_track(path, dur, bpm=120, start=0.0, drop=None):
    sr=48000; n=int(dur*sr); out=np.zeros(n)
    t=np.arange(int(0.25*sr))/sr
    kick=np.sin(2*np.pi*(50+90*np.exp(-t*30))*t)*np.exp(-t*9)
    hat=np.random.RandomState(1).randn(int(0.05*sr))*np.exp(-np.arange(int(0.05*sr))/sr*80)*0.25
    clap=np.random.RandomState(2).randn(int(0.12*sr))*np.exp(-np.arange(int(0.12*sr))/sr*30)*0.45
    sb=60/bpm; k=start
    i=0
    while k<dur:
        pos=int(k*sr)
        def add(s,p):
            e=min(n,p+len(s)); out[p:e]+=s[:e-p]
        if drop is None or k>=drop:
            add(kick,pos)
            if i%2==1: add(clap,pos)
        h=int((k+sb/2)*sr)
        if h<n: add(hat,h)
        k+=sb; i+=1
    out=out/np.max(np.abs(out))*0.5
    import wave
    w=wave.open(path,"wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out*32767).astype(np.int16).tobytes()); w.close()
