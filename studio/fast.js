// Fast-cut toolkit for short-form video. Load after common.js.
// BPM grid: 120 bpm => a beat every 0.5s. Cuts land on beats.
const BEAT = 0.5;
window.SFX = [];          // [time, type] — type: whoosh | hit | tick | pop | riser | boom
window.BEATS = null;      // [start, end] for the kick pattern
const sfx = (t, type) => window.SFX.push([t, type]);

// Scene visibility with an entry and exit transition.
// opts.in / opts.out: punch | whipL | whipR | up | zoom | flip | none
function scene(el, t, a, b, opts = {}) {
  if (typeof el === "string") el = $(el);
  const din = opts.din ?? 0.2, dout = opts.dout ?? 0.16;
  if (t < a || t >= b + dout) { el.style.display = "none"; return; }
  el.style.display = "block";
  let tf = "", op = 1, blur = 0;
  if (t < a + din) {
    const p = E.out((t - a) / din);
    switch (opts.in || "punch") {
      case "punch": tf = `scale(${1.35 - 0.35 * p})`; blur = 14 * (1 - p); op = Math.min(1, p * 2); break;
      case "whipL": tf = `translateX(${(1 - p) * 110}%) skewX(${-(1 - p) * 8}deg)`; blur = 22 * (1 - p); break;
      case "whipR": tf = `translateX(${-(1 - p) * 110}%) skewX(${(1 - p) * 8}deg)`; blur = 22 * (1 - p); break;
      case "up": tf = `translateY(${(1 - p) * 100}%)`; blur = 18 * (1 - p); break;
      case "zoom": tf = `scale(${0.6 + 0.4 * E.back(p)})`; op = p; break;
      case "flip": tf = `perspective(1600px) rotateY(${(1 - p) * -90}deg)`; break;
      case "none": break;
    }
  } else if (t >= b) {
    const p = E.inOut((t - b) / dout);
    switch (opts.out || "whipL") {
      case "whipL": tf = `translateX(${-p * 110}%) skewX(${p * 8}deg)`; blur = 22 * p; break;
      case "whipR": tf = `translateX(${p * 110}%) skewX(${-p * 8}deg)`; blur = 22 * p; break;
      case "up": tf = `translateY(${-p * 100}%)`; blur = 18 * p; break;
      case "zoom": tf = `scale(${1 + p * 0.8})`; op = 1 - p; blur = 10 * p; break;
      case "flip": tf = `perspective(1600px) rotateY(${p * 90}deg)`; break;
      case "fade": op = 1 - p; break;
      case "none": op = t < b ? 1 : 0; break;
    }
  } else if (opts.drift) {
    // slow push while on screen, keeps every frame moving
    const p = (t - a) / (b - a);
    tf = `scale(${1 + opts.drift * p})`;
  }
  el.style.transform = tf; el.style.opacity = op; el.style.filter = blur ? `blur(${blur.toFixed(1)}px)` : "none";
}

// Pop-in words: el contains <span class="wd"> children; times = start time for each.
function words(el, t, times) {
  if (typeof el === "string") el = $(el);
  [...el.querySelectorAll(".wd")].forEach((w, i) => {
    const a = times[i] ?? 99;
    const p = clamp((t - a) / 0.16);
    w.style.opacity = p > 0 ? 1 : 0;
    w.style.transform = `scale(${1.5 - 0.5 * E.back(p)}) translateY(${(1 - p) * 20}px)`;
  });
}

// Camera shake after hits (stage-level), and a flash overlay.
function fx(t, hits = [], flashes = []) {
  let sx = 0, sy = 0;
  for (const h of hits) { const d = t - h; if (d >= 0 && d < 0.22) { const a = (1 - d / 0.22) * 16; sx += Math.sin(d * 120) * a; sy += Math.cos(d * 97) * a * 0.7; } }
  $("#stage").style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
  let f = 0;
  for (const h of flashes) { const d = t - h; if (d >= 0 && d < 0.2) f = Math.max(f, 1 - d / 0.2); }
  $("#flash").style.opacity = f * 0.85;
}
