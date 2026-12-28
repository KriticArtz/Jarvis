# Studio v2 (trend-format videos, Chatterbox voice)

- Voice: Chatterbox TTS (MIT). venv with torch 2.6 from PyPI, `chatterbox-tts` 0.1.7, `setuptools<81`.
  Needs huggingface.co, cas-server.xethub.hf.co, us.aws.cdn.hf.co (allowed in the env); run with HF_HUB_DISABLE_XET=1.
  `tts.py lines.txt out ref_deep.wav` — ref_deep.wav is made by `ref.py` from our own Kokoro deep blend (studio/deep.npy), so the timbre is ours.
  ~20 s per line on 4 CPUs. Speed up 1.12x with atempo in the mix.
- Screens: `keys.js` takes crisp keyframes of the live demo (www.arovenna.com/demo; the apex host fails through the proxy).
  Screen recording in headless Chromium was choppy or low-res, so videos animate keyframes instead (zoom, whip, tap ripple).
- Sample 1: ov.py + render.py (demo walkthrough, red arrows). Sample 2: B.py (Goals Wrapped). Sample 3: C.py (wish for 2027). lib.py has helpers and a 120 BPM beat.
