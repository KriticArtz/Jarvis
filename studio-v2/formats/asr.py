import sys,torchaudio as ta
from faster_whisper import WhisperModel
m=WhisperModel("small.en",device="cpu",compute_type="int8")
for f in sys.argv[1:]:
    w,sr=ta.load(f); w=ta.functional.resample(w.mean(0),sr,16000).numpy()
    segs,_=m.transcribe(w,beam_size=5)
    print(f, "|", " ".join(s.text for s in segs))
