import json,numpy as np,subprocess,sys
from PIL import Image,ImageDraw,ImageFont,ImageFilter
c=json.load(open('/tmp/C/cine.json'));S=c['S'];D=c['D'];FPS=30
L=lambda i:S[i]['a']; Le=lambda i:S[i]['a']+S[i]['d']
W,H=1080,1920;BW,BH=1080,486;BY=600
PAN={}
def pano(n):
    if n not in PAN: PAN[n]=np.asarray(Image.open(f'/tmp/PH/{n}.jpg').convert('RGB'))
    return PAN[n]
def view(n,yaw,pitch,hfov):
    P=pano(n);ph,pw,_=P.shape
    f=(BW/2)/np.tan(np.radians(hfov)/2)
    xs=np.arange(BW)-BW/2+.5;ys=np.arange(BH)-BH/2+.5
    X,Y=np.meshgrid(xs,ys);Z=np.full_like(X,f)
    p=np.radians(pitch);Y2=Y*np.cos(p)-Z*np.sin(p);Z2=Y*np.sin(p)+Z*np.cos(p)
    lon=np.arctan2(X,Z2)+np.radians(yaw);lat=np.arctan2(-Y2,np.hypot(X,Z2))
    u=(lon/(2*np.pi)%1)*pw;v=(.5-lat/np.pi)*ph
    u0=np.floor(u).astype(int);v0=np.clip(np.floor(v).astype(int),0,ph-2);du=(u-u0)[...,None];dv=(v-v0)[...,None];u0%=pw;u1=(u0+1)%pw
    a=P[v0,u0]*(1-du)+P[v0,u1]*du;b=P[v0+1,u0]*(1-du)+P[v0+1,u1]*du
    return (a*(1-dv)+b*dv)
# scenes: start(line or frac), pano, x-fraction center, pitch, fov0, fov1, yaw drift deg, grade
def at(x): i=int(x);return L(i)+(x-i)*S[i]['d']
PLAN=[(0,'kiara_2_sunrise',.633,4,75,62,6,'warm'),(1,None),(1.55,'kiara_8_sunset',.617,3,60,52,-3,'warm'),(2,'lago_disola',.86,2,70,60,4,'cold'),(3,'fouriesburg_mountain_lookout',.35,0,70,60,-4,'grey'),(4,None),
      (5,'toposcope_sunset',.37,2,55,38,0,'warm'),(6,'rolling_hills',.625,-8,80,50,0,'warm'),(7,'sunny_vondelpark',.59,10,75,62,3,'warm')]
starts=[at(p[0]) for p in PLAN]+[L(8)]
def grade(img,g):
    x=img/255.
    if g=='warm': x=x*np.array([1.08,1.0,.86]);x=np.clip(x,0,1)**np.array([.92,.97,1.08])
    if g=='cold': x=x*np.array([.85,.95,1.1])
    if g=='grey': m=x.mean(2,keepdims=True);x=(x*.35+m*.65)*.8
    x=np.clip(((x-.5)*1.1+.5)*1.08,0,1)  # contrast
    yy,xx=np.mgrid[0:BH,0:BW];vg=1-.22*(((xx-BW/2)/(BW/2))**2+((yy-BH/2)/(BH/1.4))**2);x*=np.clip(vg,0,1)[...,None]
    return (x*255).astype(np.uint8)
FB=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',230)
FB2=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',200)
FS=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',44)
BIG={1:[('is the',0),('same',.25),('place',.45)],2:[('SAME',0),('goals.',.45)],3:[('SAME',0),('excuses.',.45)],4:[('SAME',0),('January.',.4)]}
LINES=[l['w'] for l in c['LINES']]
grain=np.random.RandomState(1).randint(-14,15,(H+64,W+64,1)).astype(np.int16)
logo=Image.open('/tmp/C/logo.png').convert('RGBA').resize((240,240))
end=Image.new('RGB',(W,H),(0,0,0));d=ImageDraw.Draw(end);end.paste(logo,(420,560),logo)
F1=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',100);F2=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',54);F3=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',46)
for txt,f,y,col in [('AROVENNA',F1,860,(230,194,122)),('Your goal, as a mountain',F2,1010,(246,239,221)),('you can actually climb.',F2,1080,(246,239,221)),('Early access · link in bio',F3,1600,(230,194,122))]:
    w=d.textlength(txt,font=f);d.text(((W-w)/2,y),txt,font=f,fill=col)
endA=np.asarray(end)
cache={}
def scene_frame(t):
    i=max(j for j in range(len(PLAN)) if t>=starts[j] or j==0)
    pl=PLAN[i];
    if pl[1] is None: return None
    p=min(1,max(0,(t-starts[i])/(starts[i+1]-starts[i])))
    n,cx,pit,f0,f1,dr,g=pl[1:]
    e=p*p*(3-2*p)*.0+p  # linear push
    img=view(n,cx*360+dr*e,pit,f0+(f1-f0)*e)
    return grade(img,g)
out=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','18','-preset','medium','-pix_fmt','yuv420p','/tmp/C/real-v.mp4'],stdin=subprocess.PIPE)
N=int(D*FPS)
only=[float(x) for x in sys.argv[1].split(',')] if len(sys.argv)>1 else None
times=only if only else [k/FPS for k in range(N)]
for fi,t in enumerate(times):
    fr=np.zeros((H,W,3),np.uint8)
    sf=scene_frame(t)
    if sf is not None: fr[BY:BY+BH]=sf
    im=Image.fromarray(fr);d=ImageDraw.Draw(im)
    li=max([i for i in range(len(S)) if t>=S[i]['a']],default=-1)
    if li in BIG:
        y=BY+BH/2-((len(BIG[li]))*200)/2
        shown=[w for w,f in BIG[li] if t>=L(li)+f*S[li]['d']]
        fnt=FB if li==1 else FB2;lh=210 if li==1 else 190
        y=BY+BH/2-len(shown)*lh/2-20
        for w in shown:
            tw=d.textlength(w,font=fnt);d.text(((W-tw)/2,y),w,font=fnt,fill=(255,255,255));y+=lh
    elif 0<=li<8 and t<Le(li)+.3:
        ws=LINES[li];per=S[li]['d']/len(ws);idx=min(len(ws)-1,int((t-L(li))/per));txt=' '.join(ws[:idx+1])
        tw=d.textlength(txt,font=FS);x0=(W-tw)/2;y0=BY+BH-110
        d.rectangle([x0-14,y0-6,x0+tw+14,y0+56],fill=(0,0,0));d.text((x0,y0),txt,font=FS,fill=(255,255,255))
    a=np.asarray(im).astype(np.int16)
    if t>=L(8):
        q=min(1,(t-L(8))/.6);a=(a*(1-q)+endA*q).astype(np.int16)
    # flash on cuts
    for s0 in starts[1:-1]:
        if s0<=t<s0+.07:a=a+int(120*(1-(t-s0)/.07))
    ox,oy=np.random.RandomState(int(t*30)).randint(0,64,2);a=a+grain[oy:oy+H,ox:ox+W]
    a=np.clip(a,0,255).astype(np.uint8)
    if only: Image.fromarray(a).resize((270,480)).save(f'/tmp/C/rt_{t}.png')
    else: out.stdin.write(a.tobytes())
out.stdin.close();out.wait()
