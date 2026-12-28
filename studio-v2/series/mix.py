import json,sys,wave,subprocess,numpy as np
sys.path.insert(0,'/tmp/B'); from lib import beat_track
js,off,out=sys.argv[1],int(sys.argv[2]),sys.argv[3]
c=json.load(open(js)); D=c['D']; S=c['S']; sr=48000
beat_track('/tmp/D/beat.wav',D,bpm=120,start=0.0)
n=int(D*sr); fx=np.zeros(n); R=np.random.RandomState(5)
def add(s,t,g=1):
    p=int(t*sr); e=min(n,p+len(s)); fx[p:e]+=s[:e-p]*g
tt=lambda d:np.arange(int(d*sr))/sr
w=tt(.25); whoosh=R.randn(len(w))*np.sin(np.pi*w/.25)**2*.35
pop=np.sin(2*np.pi*(900-600*tt(.08)/.08)*tt(.08))*np.exp(-tt(.08)*40)*.5
ding=sum(np.sin(2*np.pi*f*tt(1.2))*np.exp(-tt(1.2)*3) for f in (1318,1760,2637))*.18
thud=np.sin(2*np.pi*(60+40*np.exp(-tt(.4)*20))*tt(.4))*np.exp(-tt(.4)*8)*.8
for s in S: add(whoosh,max(0,s['a']-.12))
for i in range(12): add(pop,S[1]['a']+i*(S[1]['d']*.85/12),.7)
add(thud,S[2]['a']+.1); add(thud,S[4]['a']+.2,.9)
for i in range(3): add(pop,S[5]['a']+i*S[5]['d']/3.5,.9)
add(ding,S[7]['a']+.4); add(ding,S[8]['a']+.1,.7)
fx=fx/np.max(np.abs(fx))*.6
wv=wave.open('/tmp/D/fx.wav','wb'); wv.setnchannels(1); wv.setsampwidth(2); wv.setframerate(sr); wv.writeframes((fx*32767).astype(np.int16).tobytes()); wv.close()
cmd=['ffmpeg','-y','-loglevel','error','-i','/tmp/D/beat.wav','-i','/tmp/D/fx.wav']; flt=[]
for i,s in enumerate(S):
    cmd+=['-i',f'/tmp/vo/Et_{off+i}.wav']; ms=int(s['a']*1000); flt.append(f'[{i+2}:a]adelay={ms}|{ms},aformat=channel_layouts=mono[v{i}]')
vo=''.join(f'[v{i}]' for i in range(9))
f=';'.join(flt)+f';{vo}amix=inputs=9:normalize=0:duration=longest,acompressor=threshold=-18dB:ratio=3[vo];[0:a]volume=0.22[b];[1:a]volume=0.55[x];[vo][b][x]amix=inputs=3:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5,atrim=0:{D}[a]'
subprocess.check_call(cmd+['-filter_complex',f,'-map','[a]','-ar','48000','-c:a','pcm_s16le',out])
