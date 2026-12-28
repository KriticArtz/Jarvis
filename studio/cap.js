// node cap.js page.html outBase  -> video if window.DURATION, stills at window.STILLS times
const { chromium } = require("playwright");
const fs = require("fs");
const { execFileSync } = require("child_process");
(async () => {
  const [page_, out] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  p.on("pageerror", (e) => console.error("ERR", e.message));
  await p.goto("file://" + require("path").resolve(page_));
  await p.evaluate(() => window.__ready);
  const info = await p.evaluate(() => ({ w: window.W || 1080, h: window.H || 1920, D: window.DURATION || 0, S: window.STILLS || [] }));
  if (process.env.TEST) { info.S = process.env.TEST.split(',').map(Number); info.D = 0; }
  await p.setViewportSize({ width: info.w, height: info.h });
  await p.evaluate(() => window.setup && window.setup());
  for (let i = 0; i < info.S.length; i++) {
    await p.evaluate((t) => window.render(t), info.S[i]);
    await p.waitForTimeout(50);
    const f = info.S.length > 1 ? `${out}-${i + 1}.png` : `${out}.png`;
    await p.screenshot({ path: f });
    console.log(f);
  }
  if (info.D) {
    const dir = `/tmp/mk/frames/${require("path").basename(out)}`;
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const M = process.env.MAP ? JSON.parse(fs.readFileSync(process.env.MAP)) : { knots: [[0, 0], [info.D, info.D]], total: info.D };
    const K = M.knots;
    const fwd = (x) => { for (let j = 1; j < K.length; j++) if (x <= K[j][0]) return K[j-1][1] + (x - K[j-1][0]) * (K[j][1] - K[j-1][1]) / Math.max(K[j][0] - K[j-1][0], 1e-9); return K[K.length-1][1] + x - K[K.length-1][0]; };
    const inv = (y) => { for (let j = 1; j < K.length; j++) if (y <= K[j][1]) return K[j-1][0] + (y - K[j-1][1]) * (K[j][0] - K[j-1][0]) / Math.max(K[j][1] - K[j-1][1], 1e-9); return info.D; };
    const fps = 30, n = Math.round(M.total * fps);
    for (let i = 0; i < n; i++) {
      await p.evaluate((t) => window.render(t), Math.min(inv(i / fps), info.D - 0.001));
      await p.screenshot({ path: `${dir}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 92 });
    }
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", `${dir}/%05d.jpg`,
      "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", `${out}.mp4`]);
    const ev = await p.evaluate(() => ({ sfx: window.SFX || [], beats: window.BEATS || null }));
    ev.sfx = ev.sfx.map(([t, ty]) => [fwd(t), ty]); if (ev.beats) ev.beats = ev.beats.map(fwd);
    if (ev.sfx.length) {
      fs.writeFileSync(`${dir}.json`, JSON.stringify({ D: n / fps, ...ev }));
      execFileSync("python3", ["/tmp/mk/sfx.py", `${dir}.json`, `${dir}.wav`]);
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${out}.mp4`, "-i", `${dir}.wav`, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", `${out}-sfx.mp4`]);
      fs.renameSync(`${out}-sfx.mp4`, `${out}.mp4`);
      if (process.env.VO) {
        execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${out}.mp4`, "-i", process.env.VO, "-filter_complex",
          "[0:a]volume=0.5[s];[1:a]aresample=48000,pan=stereo|c0=c0|c1=c0,volume=1.0,asplit[v][vk];[s][vk]sidechaincompress=threshold=0.02:ratio=5:attack=8:release=220[sd];[sd][v]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]",
          "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", `${out}-vo.mp4`]);
        fs.renameSync(`${out}-vo.mp4`, `${out}.mp4`);
      }
    }
    console.log(`${out}.mp4`, n, "frames");
  }
  await b.close();
})();
