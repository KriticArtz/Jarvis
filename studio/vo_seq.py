# python3 vo_seq.py lines.json out.wav out.js
# lines.json: {"speed":1.1, "gap":0.35, "lead":0.2, "tail":3.0, "lines":[[voice, text], ...]}
# Places lines one after another; writes window.T (start of each line), window.TOTAL to out.js.
import json, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("/tmp/tts/kokoro.onnx", "/tmp/tts/voices.bin")
DEEP = np.load("/tmp/ttsw/deep.npy")
import sys as _s; _s.path.insert(0, "/tmp/ttsw"); import eleven, kvoice
cfg = json.load(open(sys.argv[1]))
clips = []
for voice, text in cfg["lines"]:
    s, sr = eleven.synth(text) if voice == "adam" else kvoice.say(text, voice, cfg.get("speed", 1.1))
    a = np.abs(s) > 0.01
    i0 = max(0, np.argmax(a) - int(0.03 * sr)); i1 = len(s) - np.argmax(a[::-1]) + int(0.08 * sr)
    clips.append(s[i0:i1])
t = cfg.get("lead", 0.2); T = []
for s in clips:
    T.append(round(t, 3)); t += len(s) / sr + cfg.get("gap", 0.35)
total = t + cfg.get("tail", 3.0)
buf = np.zeros(int(total * sr) + sr, np.float32)
for s, st in zip(clips, T):
    i = int(st * sr); buf[i:i + len(s)] += s
sf.write(sys.argv[2], buf[: int(total * sr)], sr)
open(sys.argv[3], "w").write(f"window.T={json.dumps(T + [round(T[-1] + len(clips[-1]) / sr + cfg.get('gap', .35), 3)])};window.TOTAL={total:.3f};")
print(len(T), round(total, 2))
