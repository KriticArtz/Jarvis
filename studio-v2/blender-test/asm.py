from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, subprocess, glob
F = ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf', 96)
LINES = [(0.0, 0.5, ['Wait.'], set()), (0.55, 1.19, ['Your', '2027', 'goal?'], {1, 2}), (1.93, 0.92, ["It's", 'already', 'DEAD.'], {2}), (3.07, 1.35, ['Unless', 'you', 'do', 'THIS!'], {3})]
os.makedirs('/tmp/BL/out', exist_ok=True)
frames = sorted(glob.glob('/tmp/BL/fr/*.jpg'))
for i, fp in enumerate(frames):
    t = i / 30; im = Image.open(fp).convert('RGB').resize((1080, 1920), Image.LANCZOS)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    dr = ImageDraw.Draw(im)
    for (a, d, ws, keys) in LINES:
        if a <= t < a + d + 0.15:
            per = d / len(ws); idx = min(len(ws) - 1, int((t - a) / per)); c0 = 0
            show = ws[:idx + 1]
            txt = ' '.join(show); w = dr.textlength(txt, font=F); x = (1080 - w) / 2; y = 1420
            for j, wd in enumerate(show):
                k = (c0 + j) in keys; col = (255, 207, 74) if k else (255, 255, 255)
                dr.text((x, y), wd, font=F, fill=col, stroke_width=9, stroke_fill=(0, 0, 0)); x += dr.textlength(wd + ' ', font=F)
    im.save(f'/tmp/BL/out/{i:04d}.jpg', quality=93)
subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '30', '-i', '/tmp/BL/out/%04d.jpg', '-i', '/tmp/BL/mix.wav', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '/tmp/BL/test.mp4'])
