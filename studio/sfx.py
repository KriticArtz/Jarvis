# Synthesize a sound-effects bed: python3 sfx.py events.json out.wav
# events.json: {"D": seconds, "sfx": [[t, type], ...], "beats": [a, b] or null}
import json, sys, wave
import numpy as np

SR = 48000
cfg = json.load(open(sys.argv[1]))
D = cfg["D"]
n = int(D * SR) + SR
L = np.zeros(n, np.float32); R = np.zeros(n, np.float32)
rng = np.random.default_rng(7)

def env(m, a, d):
    t = np.arange(m) / SR
    return np.minimum(t / max(a, 1e-4), 1) * np.exp(-t / d)

def lowpass(x, alpha):
    y = np.empty_like(x); acc = 0.0
    for i in range(len(x)):
        acc += alpha[i] * (x[i] - acc); y[i] = acc
    return y

def whoosh(dur=0.32):
    m = int(dur * SR); t = np.arange(m) / m
    noise = rng.standard_normal(m).astype(np.float32)
    a = 0.02 + 0.25 * np.sin(np.pi * t) ** 2          # filter opens and closes
    x = lowpass(noise, a) - lowpass(noise, a * 0.15)
    e = np.sin(np.pi * t) ** 1.5
    pan = t                                            # sweeps left to right
    return x * e * 1.4, pan

def kick(level=1.0):
    m = int(0.35 * SR); t = np.arange(m) / SR
    f = 45 + 95 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9) * level

def hit():
    k = kick(1.0)
    m = len(k); t = np.arange(m) / SR
    nz = rng.standard_normal(m) * np.exp(-t * 30) * 0.25
    return k + nz

def boom():
    m = int(1.2 * SR); t = np.arange(m) / SR
    f = 38 + 60 * np.exp(-t * 6)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.6)
    shimmer = sum(np.sin(2 * np.pi * fr * t) for fr in (880, 1320, 1760)) * np.exp(-t * 3) * 0.05
    return s + shimmer

def tick():
    m = int(0.06 * SR); t = np.arange(m) / SR
    return (np.sin(2 * np.pi * 2400 * t) * 0.5 + rng.standard_normal(m) * 0.3) * np.exp(-t * 90) * 0.6

def pop():
    m = int(0.12 * SR); t = np.arange(m) / SR
    f = 500 + 700 * np.exp(-t * 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 30) * 0.55

def riser(dur=0.5):
    m = int(dur * SR); t = np.arange(m) / m
    noise = rng.standard_normal(m).astype(np.float32)
    x = noise - lowpass(noise, 0.05 + 0.4 * t)
    return x * t ** 2 * 0.5

def add(sig, at, gain=1.0, pan=0.5):
    i = int(at * SR)
    sig = np.asarray(sig, np.float32)[: n - i]
    p = np.broadcast_to(pan, sig.shape) if np.ndim(pan) else np.full(sig.shape, pan)
    L[i:i + len(sig)] += sig * gain * np.cos(p * np.pi / 2) * 1.41
    R[i:i + len(sig)] += sig * gain * np.sin(p * np.pi / 2) * 1.41

for t0, typ in cfg["sfx"]:
    if typ == "whoosh":
        s, p = whoosh(); add(s, max(0, t0 - 0.16), 0.55, p)
    elif typ == "hit": add(hit(), t0, 0.8)
    elif typ == "boom": add(boom(), t0, 0.9)
    elif typ == "tick": add(tick(), t0, 0.7)
    elif typ == "pop": add(pop(), t0, 0.6)
    elif typ == "riser": add(riser(), t0, 0.6)

if cfg.get("beats"):
    a, b = cfg["beats"]; t0 = a
    while t0 < b - 0.01:
        add(kick(0.55), t0, 0.7)
        # soft off-beat hat
        m = int(0.05 * SR); tt = np.arange(m) / SR
        add(rng.standard_normal(m) * np.exp(-tt * 120) * 0.12, t0 + 0.25, 1.0, 0.65)
        t0 += 0.5

out = np.stack([L, R], 1)[: int(D * SR)]
peak = np.abs(out).max() or 1
out = out / peak * 0.7  # leave headroom so a trending sound can sit on top
fade = int(0.3 * SR); out[-fade:] *= np.linspace(1, 0, fade)[:, None]
pcm = (out * 32767).astype(np.int16)
with wave.open(sys.argv[2], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
