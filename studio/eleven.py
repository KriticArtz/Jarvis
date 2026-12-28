# ElevenLabs synth helper. The real API key is added by the network proxy (network secret for api.elevenlabs.io);
# we send a dummy key in the header. Returns float32 mono samples at 24 kHz.
import io, json, os, subprocess, urllib.request
import numpy as np

VOICE_ID = os.environ.get("EL_VOICE", "eGSd0uV8dNQnZuEEX9lu")  # Adam - Dominant, Firm (legacy pNInz6obpgDQGcFmaJgB)
MODEL = os.environ.get("EL_MODEL", "eleven_multilingual_v2")

def synth(text, stability=0.45, similarity=0.8, style=0.25):
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}?output_format=mp3_44100_128",
        data=json.dumps({"text": text, "model_id": MODEL,
                         "voice_settings": {"stability": stability, "similarity_boost": similarity, "style": style, "use_speaker_boost": True}}).encode(),
        headers={"xi-api-key": "sk_placeholder", "Content-Type": "application/json", "Accept": "audio/mpeg"})
    mp3 = urllib.request.urlopen(req, timeout=120).read()
    pcm = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", "24000", "pipe:1"],
                         input=mp3, capture_output=True, check=True).stdout
    return np.frombuffer(pcm, np.float32).copy(), 24000
