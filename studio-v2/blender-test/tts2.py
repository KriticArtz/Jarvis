import sys, time, torch, torchaudio as ta
from chatterbox.tts import ChatterboxTTS
torch.set_num_threads(4)
m = ChatterboxTTS.from_pretrained(device="cpu")
rows=[l.split('|') for l in open(sys.argv[1]).read().split("\n") if l.strip()]
takes=int(sys.argv[4]) if len(sys.argv)>4 else 2
for i,(ex,cfg,txt) in enumerate(rows):
  for k in range(takes):
    torch.manual_seed(100+k*7+i)
    t=time.time(); w=m.generate(txt, audio_prompt_path=sys.argv[3], exaggeration=float(ex), cfg_weight=float(cfg))
    ta.save(f"{sys.argv[2]}_{i:02d}_{k}.wav", w, m.sr); print(i,k,round(time.time()-t,1),txt,flush=True)
