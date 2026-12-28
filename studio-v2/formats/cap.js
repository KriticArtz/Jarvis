const { chromium } = require("playwright"); const fs=require("fs"); const { execFileSync } = require("child_process");
(async () => {
  const cfg = JSON.parse(fs.readFileSync(process.argv[2])); const out=process.argv[3]; const only=process.env.TEST?process.env.TEST.split(",").map(Number):null;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  p.on("pageerror", e => console.error("ERR", e.message));
  await p.addInitScript(c => { window.S = c.S; window.LINES = c.LINES; window.CFG = c; }, cfg);
  await p.goto("file:///tmp/U/"+(process.env.PAGE||"maya.html")+""); await p.waitForFunction(() => window.__ready); await p.waitForTimeout(400);
  if (only) { for (const t of only) { await p.evaluate(t => window.render(t), t); await p.screenshot({ path: `${out}_${t}.png` }); } await b.close(); return; }
  fs.rmSync("fr",{recursive:true,force:true}); fs.mkdirSync("fr");
  const n = Math.round(cfg.D * 30);
  for (let i = 0; i < n; i++) { await p.evaluate(t => window.render(t), i / 30); await p.screenshot({ path: `fr/${String(i).padStart(5,"0")}.jpg`, type: "jpeg", quality: 90 }); }
  await b.close();
  execFileSync("ffmpeg", ["-y","-loglevel","error","-framerate","30","-i","fr/%05d.jpg","-c:v","libx264","-crf","17","-preset","medium","-pix_fmt","yuv420p",out]);
})();
