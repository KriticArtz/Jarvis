import numpy as np,wave,subprocess
sr=48000;D=5.0;n=int(D*sr);T=np.arange(n)/sr;R=np.random.RandomState(2)
tt=lambda d:np.arange(int(d*sr))/sr
def add(a,s,t,g=1):
    p=int(t*sr);e=min(n,p+len(s))
    if e>p:a[p:e]+=s[:e-p]*g
def lpf(x,a):
    y=np.empty_like(x);s=0.
    for i in range(len(x)):s+=a*(x[i]-s);y[i]=s
    return y
def wr(p,x):
    x=x/max(1e-9,np.abs(x).max())*.8;w=wave.open(p,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((x*32767).astype(np.int16).tobytes());w.close()
note=lambda m:440*2**((m-69)/12)
mus=np.zeros(n)
# A: playful pluck arpeggio 140 bpm
b=60/140/2;seq=[72,76,79,76,74,77,81,77]
for i in range(int(1.9/b)):
    d=tt(.3);add(mus,np.sin(2*np.pi*note(seq[i%8])*d)*np.exp(-d*12)*.4+np.sin(2*np.pi*note(seq[i%8]-12)*d)*np.exp(-d*8)*.2,i*b)
for i in range(4):d=tt(.25);add(mus,np.sin(2*np.pi*(55+40*np.exp(-d*30))*d)*np.exp(-d*10)*.8,i*b*2)
# B: tape-stop down sweep + low drone
d=tt(.5);f=np.linspace(600,40,len(d));add(mus,np.sin(2*np.pi*np.cumsum(f)/sr)*np.exp(-d*3)*.5,1.9)
d=tt(1.1);add(mus,np.sin(2*np.pi*41*d)*np.minimum(1,d/.2)*np.exp(-d*1.5)*.35,1.95)
# C: riser then big hit + bright chord
d=tt(.35);add(mus,R.randn(len(d))*(d/.35)**2*.3,2.75)
d=tt(2);add(mus,np.sin(2*np.pi*(45+70*np.exp(-d*7))*d)*np.exp(-d*2.2)*1.2,3.07)
for m in [60,64,67,72,76]:
    d=tt(1.9);add(mus,sum(np.sin(2*np.pi*note(m)*h*d)/h**1.5 for h in (1,2,3))*np.minimum(1,d/.05)*np.exp(-d*1.1)*.12,3.07)
b2=60/140/2
for i in range(int(1.9/b2)):
    d=tt(.25);add(mus,np.sin(2*np.pi*note([84,88,91,96][i%4])*d)*np.exp(-d*14)*.18,3.1+i*b2)
fx=np.zeros(n)
fx+=lpf(R.randn(n),.03)*3*(0.5+0.3*np.sin(T*1.3))
d=tt(.4);add(fx,np.sin(2*np.pi*(80+40*np.exp(-d*30))*d)*np.exp(-d*12)*1.5+lpf(R.randn(len(d)),.2)*np.exp(-d*25)*2,72/30)
d=tt(.3);add(fx,R.randn(len(d))*np.sin(np.pi*d/.3)**2*.8,1.85);add(fx,R.randn(len(d))*np.sin(np.pi*d/.3)**2*1.0,2.95)
for i in range(9):
    d=tt(.5);add(fx,np.sin(2*np.pi*(1400+i*120)*d)*np.exp(-d*9)*.35,(100+i*3)/30)
wr('/tmp/BL/mus.wav',mus);wr('/tmp/BL/fx.wav',fx)
f=('[2:a]adelay=0|0[a];[3:a]adelay=1930|1930[b];[4:a]adelay=3070|3070[c];[a][b][c]amix=inputs=3:normalize=0,acompressor=threshold=-20dB:ratio=3,asplit[vo][sc];'
   '[0:a]volume=0.5[m0];[m0][sc]sidechaincompress=threshold=0.05:ratio=3:attack=10:release=250[m];[1:a]volume=0.3[x];[vo][m][x]amix=inputs=3:normalize=0:duration=longest,loudnorm=I=-14:TP=-1.5,atrim=0:5[o]')
subprocess.check_call(['ffmpeg','-y','-loglevel','error','-i','/tmp/BL/mus.wav','-i','/tmp/BL/fx.wav','-i','/tmp/BL/v_a.wav','-i','/tmp/BL/v_b.wav','-i','/tmp/BL/v_c.wav','-filter_complex',f,'-map','[o]','-ar','48000','/tmp/BL/mix.wav'])
