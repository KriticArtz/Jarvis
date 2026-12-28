import sys, time, torch, torchaudio as ta
from chatterbox.tts import ChatterboxTTS
torch.set_num_threads(4)
m = ChatterboxTTS.from_pretrained(device="cpu")
lines = [l for l in open(sys.argv[1]).read().split("\n") if l.strip()]
ref = sys.argv[3] if len(sys.argv) > 3 else None
for i, l in enumerate(lines):
    t = time.time()
    w = m.generate(l, audio_prompt_path=ref, exaggeration=0.6, cfg_weight=0.4)
    ta.save(f"{sys.argv[2]}_{i:02d}.wav", w, m.sr)
    print(i, round(time.time() - t, 1), "s", l, flush=True)
