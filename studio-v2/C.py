import sys; sys.path.insert(0,"/tmp/B")
from lib import *
import random
home=Image.open("/tmp/rec/k_home.png").convert("RGB"); card=home.crop((0,990,1080,2337))
after=Image.open("/tmp/rec/k_after.png").convert("RGB")
end=Image.open("/tmp/A/end.png").convert("RGB")
sky=grad((6,10,28),(28,40,72)); d=ImageDraw.Draw(sky); rnd=random.Random(3)
for _ in range(160):
    x,y=rnd.randrange(W),rnd.randrange(H); r=rnd.choice([1,1,2,3]); d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,240))
gold=grad((214,178,106),(120,84,30))
b1=bubble(["what's your","wish for 2027?"],84)
t2=text_img(["to finally","finish","ONE goal."],150,color=(20,20,20),hl=[2],hlc=(255,255,255))
b3=bubble(["so I made it a mountain"],62)
b4=bubble(["every step = a camp"],62)
b5=bubble(["and now I actually show up"],60)
endc=text_img(["your wish.","your mountain."],96)
def view(img,z,cx,cy,w=W,h=H):
    cw,ch=img.width/z,img.height/z; x0=(img.width-cw)*cx; y0=(img.height-ch)*cy
    return img.resize((w,h),Image.BICUBIC,box=(x0,y0,x0+cw,y0+ch))
p=writer("Cv.mp4"); D=11.0
for i in range(int(D*FPS)):
    t=i/FPS
    if t<2.0:
        f=view(sky,1+0.04*t,0.5,0.5); punch(f,b1,t,820)
    elif t<3.0:
        f=gold.copy(); punch(f,t2,t-2.0,620,0.15)
    elif t<5.5:
        f=Image.new("RGB",(W,H),(242,236,222)); c=view(card,1+0.08*E((t-3)/2.5),0.3,0.7,1080,1347); f.paste(c,(0,420)); punch(f,b3,t-3.0,230)
    elif t<7.0:
        f=Image.new("RGB",(W,H),(242,236,222)); c=view(card,1.7+0.15*(t-5.5),0.75,0.9,1080,1347); f.paste(c,(0,420)); punch(f,b4,t-5.5,230)
    elif t<8.5:
        f=view(after.crop((0,417,1080,2337)),1.15+0.05*(t-7),0.4,0.95); punch(f,b5,t-7.0,640)
    else:
        f=view(end,1+0.02*(t-8.5),0.5,0.5); 
        if t<8.9: pass
    # white flash on the drop and cuts
    for c in (2.0,3.0,5.5,7.0,8.5):
        if c<=t<c+0.1:
            a=1-(t-c)/0.1; f=Image.blend(f,Image.new("RGB",(W,H),(255,255,255)),0.8*a if c==2.0 else 0.35*a)
    p.stdin.write(np.asarray(f,dtype=np.uint8).tobytes())
p.stdin.close(); p.wait()
beat_track("Cbeat.wav",D,drop=2.0)
