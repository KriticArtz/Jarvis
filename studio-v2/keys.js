const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1080/390, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const shot = (n) => p.screenshot({ path: `k_${n}.png` });
  await p.goto("https://www.arovenna.com/demo", { waitUntil: "networkidle", timeout: 60000 });
  await p.getByText("Start the demo").first().click();
  await p.waitForURL(/dashboard/, { timeout: 60000 }); await p.waitForTimeout(3500);
  await shot("home");
  const md = p.getByRole("button", { name: "Mark done" }).first();
  await md.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, 0)); await p.waitForTimeout(800);
  const bb = await md.boundingBox(); console.log("DONE", JSON.stringify(bb));
  await shot("before");
  await md.click(); await p.waitForTimeout(700); await shot("toast1"); await p.waitForTimeout(900); await shot("after");
  const ask = p.getByPlaceholder(/Ask Arovenna anything/).first();
  await ask.click(); const msg = "I'm exhausted, but I still want 3 workouts this week. Help?";
  for (let i = 1; i <= 4; i++) { await ask.fill(msg.slice(0, Math.round(msg.length * i / 4))); await shot("type" + i); }
  const ab = await ask.boundingBox(); console.log("ASK", JSON.stringify(ab));
  await p.keyboard.press("Enter"); await p.waitForTimeout(1500); await shot("think");
  await p.waitForSelector("text=/workouts? this week|recovery|energy/i", { timeout: 30000 }).catch(()=>{});
  await p.waitForTimeout(2500); await shot("answer");
  await b.close();
})();
