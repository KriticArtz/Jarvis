# python3 say.py voice speed "text" out.wav
import sys, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("/tmp/tts/kokoro.onnx", "/tmp/tts/voices.bin")
voice, speed, text, out = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4]
s, sr = k.create(text, voice=voice, speed=speed, lang="en-us")
sf.write(out, s, sr)
print(out, round(len(s)/sr, 2))
