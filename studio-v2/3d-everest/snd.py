import json,wave,subprocess,numpy as np
c=json.load(open('/tmp/T/ev.json'));S=c['S'];D=c['D'];sr=48000;n=int(D*sr);T=np.arange(n)/sr;R=np.random.RandomState(3)
LS=lambda i:S[i]['a'];LE=lambda i:S[i]['a']+S[i]['d']
def note(m):return 440*2**((m-69)/12)
def wr(p,x):
    x=x/max(1e-9,np.max(np.abs(x)))*.7;w=wave.open(p,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((x*32767).astype(np.int16).tobytes());w.close()
def lpf(x,a):
    y=np.zeros_like(x);s=0.
    for i in range(0,len(x)):s+=a*(x[i]-s);y[i]=s
    return y
mus=np.zeros(n)
bpm=104;beat=60/bpm
# brass-ish chords (saw with few harmonics), march progression
prog=[[50,57,62,66],[47,54,59,62],[43,50,55,59],[45,52,57,61]]
bar=beat*4
for b in range(int(D/bar)+1):
    a=int(b*bar*sr);e=min(n,int((b+1)*bar*sr+.3*sr))
    if a>=n:break
    tt=np.arange(e-a)/sr;env=np.minimum(1,tt/.25)*np.exp(-np.maximum(0,tt-bar)*6)*(.8+.2*np.cos(2*np.pi*tt/beat))
    for m in prog[b%4]:
        f=note(m);mus[a:e]+=sum(np.sin(2*np.pi*f*h*tt)/h**1.6 for h in (1,2,3,4))*.05*env
# snare + timpani pulse
snare=lambda L:R.randn(int(L*sr))*np.exp(-np.arange(int(L*sr))/sr*28)*.25
def add(arr,s,t,g=1):
    p=int(t*sr);e=min(n,p+len(s))
    if p<n and e>p: arr[p:e]+=s[:e-p]*g
k=0.;i=0
while k<D-2:
    tt=np.arange(int(.35*sr))/sr
    if i%4 in(0,2):add(mus,np.sin(2*np.pi*(70+30*np.exp(-tt*25))*tt)*np.exp(-tt*9)*.5,k)
    add(mus,snare(.12),k+beat/2,.6 if i%2 else .35)
    if i%4==3:add(mus,snare(.08),k+beat*.75,.3)
    k+=beat;i+=1
g=np.interp(T,[0,LS(1),LS(3),LS(7),LS(8),LS(9),LS(10),LE(11),LS(12),D-2,D],[.55,.45,.8,.6,.5,.75,1,1,.9,.9,0]);mus*=g
# sfx
fx=np.zeros(n);tt=lambda d:np.arange(int(d*sr))/sr
wh=R.randn(int(.3*sr))*np.sin(np.pi*tt(.3)/.3)**2*.3
for s in S[1:]:add(fx,wh,s['a']-.15,.7)
wind=lpf(R.randn(n),.02)*6
wm=np.zeros(n)
for a,b in [(1,2),(7,8)]:
    wm+=np.clip((T-LS(a)+.3)/.5,0,1)*np.clip((LE(b)+.3-T)/.5,0,1)
fx+=wind*wm*.5*(1+.4*np.sin(T*1.7))
thud=np.sin(2*np.pi*(55+50*np.exp(-tt(.5)*18))*tt(.5))*np.exp(-tt(.5)*7)
for j in range(3):add(fx,thud,LS(3)+j*S[3]['d']/3,1)
crunch=lambda:lpf(R.randn(int(.12*sr)),.3)*np.exp(-tt(.12)*30)
for li,rate in [(4,7),(5,6.5),(9,5)]:
    x=LS(li)+.1
    while x<LE(li):add(fx,crunch(),x,.5);x+=np.pi/rate
boom=np.sin(2*np.pi*(40+60*np.exp(-tt(1.5)*6))*tt(1.5))*np.exp(-tt(1.5)*2.5)
add(fx,boom,LS(10)+S[10]['d']*.55,1.4);add(fx,boom,LE(0)+.05,1.0);add(fx,boom,LS(14),1.0)
ding=sum(np.sin(2*np.pi*f*tt(1.6))*np.exp(-tt(1.6)*2.5) for f in (1318,1760,2637))*.25
add(fx,ding,LS(10)+S[10]['d']*.58);add(fx,ding,LS(12)+S[12]['d']*.5,.6)
tick=lambda:np.sin(2*np.pi*2400*tt(.02))*np.exp(-tt(.02)*200)*.5
x=LS(11)
while x<LE(11):add(fx,tick(),x);x+=.25
for j in range(9):add(fx,np.sin(2*np.pi*(700+j*90)*tt(.1))*np.exp(-tt(.1)*30)*.3,LS(0)+S[0]['d']*.55+j*S[0]['d']*.045)
wr('/tmp/T/mus.wav',mus);wr('/tmp/T/fx.wav',fx)
cmd=['ffmpeg','-y','-loglevel','error','-i','/tmp/T/mus.wav','-i','/tmp/T/fx.wav'];flt=[]
for i,s in enumerate(S):
    cmd+=['-i',f'/tmp/vo/Et_{i}.wav'];ms=int(s['a']*1000);flt.append(f'[{i+2}:a]adelay={ms}|{ms},aformat=channel_layouts=mono[v{i}]')
vo=''.join(f'[v{i}]' for i in range(len(S)))
f=';'.join(flt)+f';{vo}amix=inputs={len(S)}:normalize=0:duration=longest,acompressor=threshold=-18dB:ratio=3,asplit[vo][sc];[0:a]volume=0.42[m0];[m0][sc]sidechaincompress=threshold=0.05:ratio=4:attack=20:release=300[m];[1:a]volume=0.32[x];[vo][m][x]amix=inputs=3:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5,atrim=0:{D}[a]'
subprocess.check_call(cmd+['-filter_complex',f,'-map','[a]','-ar','48000','-c:a','pcm_s16le','/tmp/T/ev.wav'])
