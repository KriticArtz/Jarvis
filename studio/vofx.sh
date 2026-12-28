#!/bin/bash
# Reels narrator polish: slightly deeper, close and punchy, consistent loudness. Keeps exact length.
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1")
ffmpeg -y -loglevel error -i "$1" -af "aresample=48000,rubberband=pitch=0.955,highpass=f=70,equalizer=f=110:t=q:w=1:g=3,equalizer=f=320:t=q:w=1.2:g=-2.5,equalizer=f=3200:t=q:w=1:g=3,equalizer=f=9000:t=q:w=1:g=1.5,deesser=i=0.4,acompressor=threshold=-22dB:ratio=4:attack=4:release=90:makeup=5dB,alimiter=limit=0.89,apad,atrim=end=$D" -ar 48000 "$2"
