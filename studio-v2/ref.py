import sys; sys.path.insert(0,"/home/user/social/studio")
import soundfile as sf
from kvoice import say
a,sr = say("Here's the thing nobody tells you about big goals. You don't need more motivation. You need one clear mountain, a few camps along the way, and a step small enough to take today. That's it. That's the whole secret.", speed=1.0)
sf.write("ref_deep.wav", a, sr); print(len(a)/sr)
