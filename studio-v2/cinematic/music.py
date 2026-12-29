import json,wave,numpy as np,subprocess
c=json.load(open('/tmp/C/cine.json'));S=c['S'];D=c['D'];sr=48000;n=int(D*sr);t=np.arange(n)/sr
def note(f):return 440*2**((f-69)/12)
out=np.zeros(n)
# chord pad: Am - F - C - G cycling every 2.5s, swelling
ch=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]]
seg=2.4
for i in range(int(D/seg)+1):
    a=int(i*seg*sr);b=min(n,int((i+1)*seg*sr+0.6*sr))
    if a>=n:break
    tt=np.arange(b-a)/sr;env=np.minimum(1,tt/0.8)*np.exp(-np.maximum(0,tt-seg)*4)
    for m in ch[i%4]:
        for det in(0,.08):out[a:b]+=0.05*np.sin(2*np.pi*note(m)*(1+det/100)*tt)*env
        out[a:b]+=0.03*np.sin(2*np.pi*note(m-12)*tt)*env
# overall swell: quieter at start, full from line 5
g=np.interp(t,[0,S[5]['a']-1.2,S[5]['a'],D-1.5,D],[.5,.7,1.1,1.1,0]);out*=g
def boom(at,amp=1):
    p=int(at*sr);L_=int(1.2*sr);tt=np.arange(L_)/sr;s=np.sin(2*np.pi*(45+60*np.exp(-tt*8))*tt)*np.exp(-tt*3)*amp
    e=min(n,p+L_);out[p:e]+=s[:e-p]
for li,fr in [(1,0),(1,.25),(1,.45),(2,0),(3,0),(4,0)]:boom(S[li]['a']+fr*S[li]['d'],.7)
# riser before line 5
ra=int((S[5]['a']-1.2)*sr);rb=int(S[5]['a']*sr);rt=np.arange(rb-ra)/sr
out[ra:rb]+=np.random.RandomState(1).randn(rb-ra)*(rt/1.2)**2*0.12
boom(S[5]['a'],1.0)
# soft kick from line 5 at 90bpm
k=S[5]['a']
while k<D-1.5:
    p=int(k*sr);L_=int(.3*sr);tt=np.arange(L_)/sr;s=np.sin(2*np.pi*(50+80*np.exp(-tt*30))*tt)*np.exp(-tt*10)*.5;e=min(n,p+L_);out[p:e]+=s[:e-p];k+=60/90
boom(S[8]['a'],.8)
out=out/np.max(np.abs(out))*.6
w=wave.open('/tmp/C/mus.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((out*32767).astype(np.int16).tobytes());w.close()
cmd=['ffmpeg','-y','-loglevel','error','-i','/tmp/C/mus.wav'];flt=[]
for i,s in enumerate(S):
    cmd+=['-i',f'/tmp/vo/Ct_{i}.wav'];ms=int(s['a']*1000);flt.append(f'[{i+1}:a]adelay={ms}|{ms},aformat=channel_layouts=mono[v{i}]')
vo=''.join(f'[v{i}]' for i in range(len(S)))
f=';'.join(flt)+f';{vo}amix=inputs={len(S)}:normalize=0:duration=longest,acompressor=threshold=-18dB:ratio=3,aecho=0.8:0.5:60:0.15[vo];[0:a]volume=0.5[m];[vo][m]amix=inputs=2:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5,atrim=0:{D}[a]'
subprocess.check_call(cmd+['-filter_complex',f,'-map','[a]','-ar','48000','-c:a','pcm_s16le','/tmp/C/cine.wav'])
