# Kokoro wrapper: says the brand name as "uh-ROW-vin-uh" (phonemes), tighter pauses for Reels pacing.
import numpy as np
from kokoro_onnx import Kokoro
k = Kokoro("/tmp/tts/kokoro.onnx", "/tmp/tts/voices.bin")
DEEP = np.load("/tmp/ttsw/deep.npy")
NAME = "əɹˈoʊvɪnə"
def say(text, voice="deep", speed=1.25):
    v = DEEP if voice == "deep" else voice
    ph = k.tokenizer.phonemize(text.replace("Uh-row-vin-uh", "Arovenna"), "en-us")
    ph = ph.replace("ˈæɹoʊvˌɛnə", NAME).replace("ˈæɹoʊvɛnə", NAME)
    return k.create(ph, voice=v, speed=speed, lang="en-us", is_phonemes=True, sentence_pause=0.12, clause_pause=0.05)
