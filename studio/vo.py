# python3 vo.py cues.json out.wav -> prints "scale total_seconds"
# cues.json: {"D": video seconds, "speed": 1.1, "cues": [[t, voice, text], ...]}
# Lines are placed at t*scale; scale grows (>=1) so no line overlaps the next one.
import json, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

k = Kokoro("/tmp/tts/kokoro.onnx", "/tmp/tts/voices.bin")
cfg = json.load(open(sys.argv[1])); out = sys.argv[2]
speed = cfg.get("speed", 1.1)
clips = []
DEEP = np.load("/tmp/ttsw/deep.npy")
import sys as _s; _s.path.insert(0, "/tmp/ttsw"); import eleven, kvoice
for t, voice, text in cfg["cues"]:
    s, sr = eleven.synth(text) if voice == "adam" else kvoice.say(text, voice, speed)
    # trim leading/trailing silence
    a = np.abs(s) > 0.01
    if a.any():
        i0 = max(0, np.argmax(a) - int(0.03 * sr)); i1 = len(s) - np.argmax(a[::-1]) + int(0.08 * sr)
        s = s[i0:i1]
    clips.append((t, s, sr))
SR = clips[0][2]
# piecewise time map: each cue's span stretches only if its line needs more room
knots = [[0.0, 0.0]]
for i in range(len(clips)):
    t, s, _ = clips[i]
    t_next = clips[i + 1][0] if i + 1 < len(clips) else cfg["D"]
    if i == 0 and t > 0: knots.append([t, t])
    span = t_next - t
    out_span = max(span, len(s) / SR + 0.12) if i + 1 < len(clips) else span
    knots.append([t_next, knots[-1][1] + out_span])
def fwd(x):
    for (a0, b0), (a1, b1) in zip(knots, knots[1:]):
        if x <= a1: return b0 + (x - a0) * (b1 - b0) / max(a1 - a0, 1e-9)
    return knots[-1][1] + (x - knots[-1][0])
end = max(fwd(t) + len(s) / SR for t, s, _ in clips)
total = max(knots[-1][1], end + 0.6)
buf = np.zeros(int(total * SR) + SR, np.float32)
for t, s, _ in clips:
    i = int(fwd(t) * SR); buf[i:i + len(s)] += s
buf = buf[: int(total * SR)]
sf.write(out, buf, SR)
json.dump({"knots": knots, "total": total}, open(out + ".map.json", "w"))
print(f"{knots[-1][1]/cfg['D']:.3f} {total:.2f}")
