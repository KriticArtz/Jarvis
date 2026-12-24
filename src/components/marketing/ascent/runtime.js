// Arovenna landing page runtime. Scroll drives one story position for the 3D scene; each section's product demo
// runs on a timeline started when the section arrives. Everything is drawn from (time, scroll), so the same code
// runs live and in the review recorder (?rec steps a virtual clock).
// startAscent(root, { openEarlyAccess, assets }) wires the page inside `root` and returns a cleanup function.
export function startAscent(root, opts) {
const offs = [];
function on(t, ev, fn, o) { t.addEventListener(ev, fn, o); offs.push(() => t.removeEventListener(ev, fn, o)); }
const IMG = opts.assets + "img/";
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
let stopped = false;
const REC = new URLSearchParams(location.search).has("ascent-rec");
if (REC) window.__REC = 1;
const PHONE = matchMedia("(max-width: 700px)").matches;
let VNOW = 0;
const now = () => (REC ? VNOW : performance.now());
// Demo clock: runs a little faster than real time, and faster still while the visitor scrolls, so a quick scroll
// plays each demo through as it passes instead of making anyone wait. Scrolling back never rewinds a finished demo.
let VT = 0, lastT = null, lastY = null;
const vnow = () => VT;
function tickVT(t, y) {
  if (lastT == null) { lastT = t; lastY = y; }
  const dt = REC ? Math.max(0, t - lastT) : Math.min(100, Math.max(0, t - lastT)), dy = Math.abs(y - lastY) / innerHeight;
  VT += dt * 1.35 + Math.min(dy, .6) * 4200 + (RM ? 60000 : 0); lastT = t; lastY = y;
}
const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const ez = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
function show(el, k, dy = 10) { if (!el) return; el.style.opacity = k; el.style.transform = k >= 1 ? "" : `translateY(${(1 - k) * dy}px)`; }
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const ICON = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  goal: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',
  energy: '<rect x="3" y="8" width="16" height="9" rx="2"/><path d="M21 11v3M6 11h6"/>',
  health: '<path d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z"/>',
  habit: '<path d="M4 12a8 8 0 0114-5M20 12a8 8 0 01-14 5M18 3v4h-4M6 21v-4h4"/>',
};
const ic = k => `<span class="ic"><svg viewBox="0 0 24 24">${ICON[k]}</svg></span>`;

// ------------------------------------------------------------------ appearance (dark / light), smoothly blended
const PAL = { // name: [dark, light]; 3 numbers = rgb triplet var, 4 = rgba color
  scrim: [[3, 9, 7], [245, 237, 219]], navbg: [[3, 9, 7], [245, 237, 219]], lineRGB: [[236, 230, 214], [19, 36, 27]],
  goldRGB: [[216, 190, 128], [184, 148, 72]], gold: [[216, 190, 128, 1], [208, 178, 112, 1]], goldInk: [[224, 201, 145, 1], [138, 106, 40, 1]],
  ink: [[236, 230, 214, 1], [19, 36, 27, 1]], head: [[243, 237, 224, 1], [19, 36, 27, 1]], muted: [[236, 230, 214, .7], [19, 36, 27, .68]],
  chipRGB: [[5, 12, 9], [255, 250, 240]], onBg: [[246, 236, 211, 1], [19, 36, 27, 1]], onInk: [[19, 36, 27, 1], [246, 241, 230, 1]],
  panelRGB: [[15, 33, 26], [252, 248, 239]], pInk: [[236, 230, 214, 1], [19, 36, 27, 1]], pMuted: [[236, 230, 214, .62], [19, 36, 27, .6]],
  pLine: [[236, 230, 214], [19, 36, 27]], cardRGB: [[21, 39, 31], [255, 253, 247]], meBg: [[216, 190, 128, 1], [19, 36, 27, 1]], meInk: [[11, 21, 17, 1], [246, 241, 230, 1]],
  footBg: [[5, 11, 8, 1], [238, 228, 206, 1]], sumInk: [[255, 250, 240], [19, 36, 27]], sumHead: [[255, 250, 240, 1], [19, 36, 27, 1]], sumShadow: [[30, 40, 30], [255, 250, 240]], sumEm: [[246, 222, 165, 1], [138, 106, 40, 1]],
};
let theme = (() => { try { return localStorage.getItem("arovenna-appearance") === "light" ? 1 : 0; } catch { return 0; } })(), themeFrom = theme, themeTo = theme, themeT0 = -1e9;
function themeValue(t) { return RM ? themeTo : themeFrom + (themeTo - themeFrom) * ez((t - themeT0) / 900); }
function applyTheme(k) {
  const r = root.style;
  for (const [n, [a, b]] of Object.entries(PAL)) {
    const v = a.map((x, i) => x + (b[i] - x) * k);
    r.setProperty("--" + n, v.length === 3 ? v.map(Math.round).join(" ") : `rgba(${v.slice(0, 3).map(Math.round).join(",")},${v[3].toFixed(3)})`);
  }
  r.setProperty("--th", k.toFixed(3));
  root.style.background = k > .5 ? "#f6f1e6" : "#030806"; root.classList.toggle("light", k > .5); root.dataset.tone = k > .5 ? "light" : "dark";
}
$("#theme").addEventListener("click", () => {
  themeFrom = themeValue(now()); themeTo = themeTo > .5 ? 0 : 1; themeT0 = now();
  try { localStorage.setItem("arovenna-appearance", themeTo ? "light" : "dark"); } catch {}
  $("#theme").setAttribute("aria-label", themeTo ? "Switch to dark appearance" : "Switch to light appearance");
});

// ------------------------------------------------------------------ sections and scroll
const secs = $$(".sec").map(el => ({ el, h: +el.dataset.h, T: el.dataset.t.split(",").map(Number), id: el.id, started: false, t0: 0 }));
function layout() {
  const vh = innerHeight; let y = 0;
  for (const s of secs) { s.el.style.height = (s.h * vh / 100) + "px"; s.top = y; s.H = s.h * vh / 100; y += s.H; }
}
layout(); on(window, "resize", () => { layout(); });
function storyT(y) {
  for (const s of secs) if (y < s.top + s.H) { const p = clamp((y - s.top) / s.H); return s.T[0] + p * (s.T[1] - s.T[0]); }
  return 1;
}
const S = id => secs.find(s => s.id === id);

// ------------------------------------------------------------------ 1 hero chips
const SCRIPTS = [
  { chip: "Get back into shape", message: "I want to get back into shape.",
    ctx: [["calendar", "c-work", "Work", "9:00 – 5:30"], ["calendar", "c-free", "Free", "5:45 – 10:00 PM"], ["goal", "g-fit", "Work out 3×/week", "1 of 3", .33], ["goal", "g-garage", "Clear out the garage", "20%", .2], ["goal", "g-save", "Save $2,000 by June", "45%", .45], ["task", "t-1", "Grocery run", "Today"], ["energy", "e-sleep", "Slept 7h 30m", "Good energy"]],
    steps: [["g-fit", "Checking your goals"], ["c-free", "Finding time that fits"], ["t-1", "Working around your to-dos"], ["e-sleep", "Checking your energy"]],
    reply: "Let's keep it realistic. You're free after work, so a 45-minute workout at 6 — that's #2 of the 3 you wanted this week. Dinner after, and the rest of the night is yours.",
    plan: [["6:00 PM", "Workout — 45 min", "Workout #2 of 3 this week"], ["7:15 PM", "Dinner + grocery run", "On your list for today"], ["8:00 PM", "Free time", "Rest counts too"]],
    foot: "I'll check in at 5:45 to make sure it's still on." },
  { chip: "Busy day tomorrow", message: "I've got a busy day tomorrow. Help me figure it out.",
    ctx: [["calendar", "c-work", "Meetings", "9:00 – 2:00"], ["calendar", "c-free", "Open", "2:30 – 5:00"], ["goal", "g-fit", "Work out 3×/week", "1 of 3", .33], ["goal", "g-garage", "Clear out the garage", "20%", .2], ["goal", "g-save", "Save $2,000 by June", "45%", .45], ["task", "t-1", "Send the proposal", "Due tomorrow"], ["energy", "e-sleep", "Slept 6h 05m", "A bit short"]],
    steps: [["c-work", "Checking tomorrow's calendar"], ["t-1", "Looking at what's due"], ["c-free", "Finding focus time"], ["e-sleep", "Factoring in your sleep"]],
    reply: "Your morning is back-to-back until 2. I'd send the proposal in the 2:30 gap while it's quiet, leave by 5:15 for pickup, and keep tonight light — you're running short on sleep.",
    plan: [["2:30 PM", "Finish + send the proposal", "Due tomorrow"], ["5:15 PM", "Leave for school pickup", "Pickup at 5:30"], ["10:00 PM", "Lights out", "Only 6 hours last night"]],
    foot: "Your workout moves to Thursday — you're still on track for the week." },
  { chip: "Putting something off", message: "I've been putting this project off all week.",
    ctx: [["calendar", "c-work", "Tonight", "Free after 7:00"], ["calendar", "c-free", "Saturday", "Open until 1:00"], ["goal", "g-fit", "Work out 3×/week", "2 of 3", .67], ["goal", "g-garage", "Clear out the garage", "20%", .2], ["goal", "g-save", "Save $2,000 by June", "45%", .45], ["task", "t-1", "Donation drop-off", "Sunday"], ["energy", "e-sleep", "Slept 7h 10m", "Okay energy"]],
    steps: [["g-garage", "Looking at the project"], ["c-work", "Checking tonight"], ["c-free", "Checking the weekend"], ["t-1", "Finding a finish line"]],
    reply: "No judgment — big projects are easy to avoid. Let's make it small: 30 minutes tonight, just the shelves by the door. Saturday morning takes the rest, and Sunday's drop-off is the finish line.",
    plan: [["7:30 PM", "Garage: just the shelves — 30 min", "Start small"], ["Sat 10:00 AM", "Garage: the rest — 2 hrs", "You're free all morning"], ["Sunday", "Donation drop-off", "The finish line"]],
    foot: "I'll check in tomorrow — not to nag, just to see how it went." },
];
const chipHTML = (s, i) => `<button class="chip" data-i="${i}" aria-pressed="false">${s.chip}</button>`;
$("#hchips").innerHTML = SCRIPTS.map(chipHTML).join("");
$("#chips2").innerHTML = SCRIPTS.map(chipHTML).join("");

// ------------------------------------------------------------------ 2 intention to action
const D2 = { i: 0, t0: null };
function build2() {
  const sc = SCRIPTS[D2.i];
  $$("#chips2 .chip,#hchips .chip").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.i === D2.i)));
  $("#p2me").textContent = sc.message;
  const used = new Set(sc.steps.map(s => s[0]));
  const grp = (k, name) => `<div class="g"><span class="lbl gl">${name}</span>${sc.ctx.filter(c => c[0] === k).map(c =>
    `<div class="ci${PHONE && !used.has(c[1]) ? " hide-m" : ""}" data-id="${c[1]}"><b>${c[2]}</b><span>${c[3]}</span>${c[4] != null ? `<div class="pb"><i style="width:${c[4] * 100}%"></i></div>` : ""}</div>`).join("")}</div>`;
  $("#p2ctx").innerHTML = grp("calendar", "Calendar") + grp("goal", "Goals") + grp("task", "Tasks") + grp("energy", "Energy");
  $("#p2plan").innerHTML = sc.plan.map(p => `<div class="pi"><span class="t">${p[0]}</span><span class="w">${p[1]}</span><span class="y">${p[2]}</span></div>`).join("");
  $("#p2foot").textContent = sc.foot;
}
function pick2(i) { D2.i = i; D2.t0 = vnow(); build2(); }
$("#chips2").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) pick2(+b.dataset.i); });
$("#hchips").addEventListener("click", e => { const b = e.target.closest(".chip"); if (!b) return; pick2(+b.dataset.i); S("s2").started = true;
  if (!REC) scrollTo({ top: S("s2").top + innerHeight * .05, behavior: "smooth" }); });
function render2(t) {
  const sc = SCRIPTS[D2.i], e = D2.t0 == null ? -1 : t - D2.t0;
  show($("#p2me"), ez(e / 350));
  const stepAt = i => 700 + i * 700, nS = sc.steps.length, done = stepAt(nS);
  const st = $("#p2st"); show(st, ez((e - 600) / 300));
  let cur = -1; for (let i = 0; i < nS; i++) if (e >= stepAt(i)) cur = i;
  st.querySelector("span").textContent = e >= done ? `Plan ready · read ${nS} of your sources` : cur >= 0 ? `${sc.steps[cur][1]} · ${cur + 1} of ${nS}` : "Reading your context";
  $$("#p2ctx .ci").forEach(el => { const k = sc.steps.findIndex(s => s[0] === el.dataset.id);
    el.classList.toggle("scan", k >= 0 && k === cur && e < done); el.classList.toggle("done", k >= 0 && (k < cur || e >= done)); });
  const rStart = done + 200, typing = e >= rStart && e < rStart + 600, chars = Math.floor((e - rStart - 600) / 16);
  const rep = $("#p2reply"); show(rep, ez((e - rStart) / 300));
  rep.innerHTML = e < rStart ? "" : typing ? '<span class="dots"><i></i><i></i><i></i></span>' : esc(sc.reply.slice(0, Math.max(0, chars)));
  const rEnd = rStart + 600 + sc.reply.length * 16;
  $("#p2plan").style.setProperty("--ln", ez((e - rEnd) / 900));
  $$("#p2plan .pi").forEach((p, i) => show(p, ez((e - rEnd - 150 - i * 300) / 400)));
  show($("#p2foot"), ez((e - rEnd - 1200) / 400));
}

// ------------------------------------------------------------------ 3 understands your life
const SRC = [["calendar", "Calendar", "3 meetings tomorrow, first at 8:30"], ["goal", "Goals", "Work out 3×/week · 1 of 3 so far"], ["task", "Tasks", "Send the proposal by Friday"], ["health", "Health", "Slept 5h 40m · 4,100 steps"], ["habit", "Habits", "Usually works out after work"]];
$("#p3src").innerHTML = SRC.map(s => `<div class="src">${ic(s[0])}<span><b>${s[1]}</b>${s[2]}</span></div>`).join("");
$("#p3items").innerHTML = [["7:45 AM", "Finish the proposal"], ["5:45 PM", "Workout — 45 min"], ["10:30 PM", "Lights out"]].map(p => `<div class="pi"><span class="t">${p[0]}</span><span class="w">${p[1]}</span></div>`).join("");
const HUBS = ["Reading your calendar", "Checking your goals", "Looking at what's due", "Factoring in your sleep", "Noticing your routines", "Plan ready"];
function wires3() {
  const svg = $("#p3wires"), box = $("#p3").getBoundingClientRect(), hub = $("#p3hub .av").getBoundingClientRect(), pl = $("#p3plan").getBoundingClientRect();
  if (!box.width) return;
  svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  const hx = hub.left - box.left + hub.width / 2, hy = hub.top - box.top + hub.height / 2;
  let d = "";
  $$("#p3src .src").forEach((s, i) => { const r = s.getBoundingClientRect(); const x = PHONE ? r.left - box.left + 14 + i * 0 : r.right - box.left, y = PHONE ? r.bottom - box.top : r.top - box.top + r.height / 2;
    d += PHONE ? "" : `<path data-k="${i}" d="M${x},${y} C${x + 40},${y} ${hx - 50},${hy} ${hx - hub.width / 2},${hy}"/>`; });
  const px = pl.left - box.left, py = pl.top - box.top + pl.height / 2;
  d += PHONE ? `<path data-k="9" d="M${box.width / 2},${hy + 26} L${box.width / 2},${pl.top - box.top}"/>` : `<path data-k="9" d="M${hx + hub.width / 2},${hy} L${px},${py}"/>`;
  svg.innerHTML = d; $$("#p3wires path").forEach(p => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.dataset.L = L; });
}
function render3(t) {
  const s = S("s3"), e = s.started ? t - s.t0 : -1;
  $$("#p3src .src").forEach((el, i) => show(el, ez((e - i * 260) / 400), 14));
  $$("#p3wires path").forEach(p => { const k = +p.dataset.k, at = k === 9 ? 3600 : 1300 + k * 180; p.style.strokeDashoffset = p.dataset.L * (1 - ez((e - at) / 700)); });
  show($("#p3hub"), ez((e - 1500) / 400), 0);
  const hi = clamp(Math.floor((e - 1700) / 380), 0, HUBS.length - 1); $("#p3hubs").textContent = HUBS[hi];
  $("#p3hub").style.setProperty("--pulse", e > 1700 && e < 4000 ? (Math.sin((e - 1700) / 180) * .5 + .5).toFixed(2) : 0);
  show($("#p3plan"), ez((e - 3900) / 500), 12);
  $("#p3items").style.setProperty("--ln", ez((e - 4300) / 800));
  $$("#p3items .pi").forEach((p, i) => show(p, ez((e - 4400 - i * 300) / 400)));
  show($("#p3say"), ez((e - 4200) / 500));
}

// ------------------------------------------------------------------ 4 plans that adapt
const REC4 = [
  { q: "Didn't get my workout in today.", a: "That's okay. You've still got 40 minutes tonight. Want to move it there, or leave today and adjust the rest of the week?", ch: ["Move it to tonight", "Adjust the week"] },
  { q: "I didn't finish the project.", a: "No problem. You have 45 minutes free tomorrow morning. Want me to build that into your plan?", ch: ["Build it into my plan", "Not now"] },
];
const LOOP = ["Tell it what matters", "Remembers context", "Plans", "Acts", "Checks in", "Adapts"];
$("#chips4").innerHTML = REC4.map((r, i) => `<button class="chip" data-i="${i}" aria-pressed="false">${r.q}</button>`).join("");
$("#p4loop").innerHTML = LOOP.map(l => `<span>${l}</span>`).join("");
const D4 = { i: 0, t0: null, choice: -1, tc: 0 };
function sched4() {
  const r = D4.i, c = D4.choice;
  if (r === 0) {
    if (c === 1) return `<div class="lbl">This week · Work out 3×/week</div><div class="week">${["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((d, i) => `<div>${d}<i class="${i === 0 ? "d" : i === 2 ? "x" : i === 3 ? "n" : ""}"></i></div>`).join("")}</div>
      <div class="srow new" style="margin-top:8px"><span class="t">Thursday</span><span class="w">Workout moves here</span><span class="st">Updated</span></div><p class="fine" style="margin-top:6px">Still on track for the week.</p>`;
    return `<div class="lbl">Today</div><div class="srow ${c >= 0 ? "miss" : ""}"><span class="t">6:00 PM</span><span class="w">Workout — 45 min</span><span class="st">${c >= 0 ? "Missed" : "Planned"}</span></div>
      ${c === 0 ? `<div class="srow new"><span class="t">Tonight</span><span class="w">Workout — 40 min</span><span class="st">Moved</span></div>` : `<div class="srow"><span class="t">7:15 PM</span><span class="w">Dinner + grocery run</span><span class="st">Planned</span></div>`}`;
  }
  return `<div class="lbl">Tomorrow</div>${c === 0 ? `<div class="srow new"><span class="t">Morning</span><span class="w">Project — 45 min</span><span class="st">Added</span></div>` : ""}
    <div class="srow"><span class="t">Later</span><span class="w">The rest of tomorrow's plan</span><span class="st">Planned</span></div>${c === 1 ? `<p class="fine" style="margin-top:6px">Okay. It stays on your list.</p>` : ""}`;
}
function pick4(i) { D4.i = i; D4.t0 = vnow(); D4.choice = -1; build4(); S("s4").started = true; }
function build4() {
  $$("#chips4 .chip").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.i === D4.i)));
  $("#p4me").textContent = REC4[D4.i].q;
  $("#p4ch").innerHTML = REC4[D4.i].ch.map((c, k) => `<button class="${k ? "b-line" : "b-dark"}${D4.choice === k ? " sel" : ""}" data-k="${k}">${c}</button>`).join("");
  $("#p4sched").innerHTML = sched4();
}
$("#chips4").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) pick4(+b.dataset.i); });
$("#p4ch").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; D4.choice = +b.dataset.k; D4.tc = vnow(); build4(); });
function render4(t) {
  const e = D4.t0 == null ? -1 : t - D4.t0, r = REC4[D4.i];
  show($("#p4me"), ez(e / 350));
  const rs = 700, typing = e >= rs && e < rs + 700, chars = Math.floor((e - rs - 700) / 16);
  const rep = $("#p4reply"); show(rep, ez((e - rs) / 300));
  rep.innerHTML = e < rs ? "" : typing ? '<span class="dots"><i></i><i></i><i></i></span>' : esc(r.a.slice(0, Math.max(0, chars)));
  const rEnd = rs + 700 + r.a.length * 16;
  show($("#p4ch"), ez((e - rEnd - 100) / 350));
  show($("#p4sched"), ez((e - 200) / 400));
  const newRow = $("#p4sched .srow.new"); if (newRow) show(newRow, ez((t - D4.tc) / 450), 8);
  $$("#p4loop span").forEach((s, i) => s.classList.toggle("on", e > 0 && Math.floor(((t / 900) % 6)) === i));
}

// ------------------------------------------------------------------ 5 it acts
const D5 = { phase: "proposed", tp: 0 };
(() => {
  const g = $("#p5grid"), H = ["5 PM", "6 PM", "7 PM", "8 PM", "9 PM", "10 PM"], R = PHONE ? 25 : 50;
  g.style.height = (R * (H.length - 1)) + "px";
  g.innerHTML = H.map((h, i) => `<div class="h" style="top:${i * R}px">${h}</div><div class="l" style="top:${i * R}px"></div>`).join("") +
    `<div class="vl" style="left:calc(40px + (100% - 40px)/2)"></div><div class="slot" id="p5slot">Open</div><div class="ev" id="p5ev"><b>Study session</b><span id="p5evt">8 – 9 PM</span></div>`;
  D5.R = R;
})();
$("#p5yes").addEventListener("click", () => { if (D5.phase !== "proposed") return; D5.phase = "confirmed"; D5.tp = vnow(); });
$("#p5no").addEventListener("click", () => { if (D5.phase !== "proposed") return; D5.phase = "cancelled"; D5.tp = vnow(); });
function render5(t) {
  const s = S("s5"), e = s.started ? t - s.t0 : -1, R = D5.R;
  show($("#p5me"), ez(e / 350)); show($("#p5reply"), ez((e - 900) / 350)); show($("#p5ok"), ez((e - 1700) / 400));
  const g = $("#p5grid"), w = g.clientWidth - 40, col = w / 2;
  const k = D5.phase === "confirmed" ? ez((t - D5.tp) / 900) : 0;
  const ev = $("#p5ev"), x0 = 40 + 3, x1 = 40 + col + 3, y0 = 3 * R + 2, y1 = 2 * R + 2;
  ev.style.left = (x0 + (x1 - x0) * k) + "px"; ev.style.top = (y0 + (y1 - y0) * k) + "px"; ev.style.width = (col - 6) + "px"; ev.style.height = (R - 4) + "px";
  ev.style.boxShadow = k > 0 && k < 1 ? "inset 3px 0 0 var(--gold),0 12px 24px -10px rgba(0,0,0,.5)" : "";
  $("#p5evt").textContent = k > .5 ? "7 – 8 PM" : "8 – 9 PM";
  const sl = $("#p5slot"); sl.style.left = x1 + "px"; sl.style.top = (2 * R + 2) + "px"; sl.style.width = (col - 6) + "px"; sl.style.height = (R - 4) + "px";
  sl.style.opacity = (e > 1700 ? .5 + .5 * Math.sin(t / 300) ** 2 : 0) * (1 - k);
  const res = $("#p5res");
  if (D5.phase === "proposed") show(res, 0); else {
    res.innerHTML = D5.phase === "confirmed" ? "&#10003;&nbsp; Moved &ldquo;Study session&rdquo; to Tomorrow, 7:00 PM&ndash;8:00 PM." : "&#10005;&nbsp; Okay &mdash; I won&rsquo;t make that change.";
    show(res, ez((t - D5.tp - (D5.phase === "confirmed" ? 700 : 100)) / 400));
  }
  $("#p5ok").style.filter = D5.phase === "proposed" ? "" : "saturate(.4)"; $$("#p5ok button").forEach(b => b.disabled = D5.phase !== "proposed");
}

// ------------------------------------------------------------------ 6 check-ins, then styles
const THREAD = [["ai", "You said you'd go for a run at 6. Still happening?", 900], ["me", "Not tonight. I'm exhausted.", 2300], ["ai", "Fair. Want to move it to tomorrow morning instead?", 3700], ["me", "Yes.", 4900], ["ai", "Done. I'll check in at 6:15. Get some sleep.", 6000]];
$("#p6thread").innerHTML = `<span class="ts">Today 5:46 PM</span>` + THREAD.map(m => `<div class="bub ${m[0]}">${esc(m[1])}</div>`).join("");
$("#p6upd").innerHTML = "<b>Run</b> moved to tomorrow, 6:30 AM";
const STYLES = [["Supportive", "Encouraging, patient, and positive.", "“Nice work yesterday. Want to start with a quick 20 minutes on your course?”"], ["Direct", "Clear, concise, and straightforward.", "“Workout's at 6:30. Still happening?”"], ["Motivational", "High-energy and encouraging.", "“Three workouts down — let's make it four today!”"], ["Tough Love", "Calls out excuses while remaining respectful.", "“That's two skipped study sessions. When exactly are you doing it today?”"], ["Professional", "Calm, structured, and businesslike.", "“Today: two priorities, one open block at 7:00 PM. I'd put the report there.”"]];
$("#chips6").innerHTML = STYLES.map((s, i) => `<button class="chip" role="radio" aria-checked="${i === 0}" tabindex="${i ? -1 : 0}" data-i="${i}">${s[0]}</button>`).join("");
const D6 = { i: 0, ti: 0, manual: false, bT0: null };
function pick6(i, manual) { D6.i = i; D6.ti = vnow(); if (manual) D6.manual = true; $$("#chips6 .chip").forEach(b => { const on = +b.dataset.i === i; b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; }); }
$("#chips6").addEventListener("click", e => { const b = e.target.closest(".chip"); if (b) pick6(+b.dataset.i, true); });
$("#chips6").addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (D6.i + d + 5) % 5; pick6(i, true); $$("#chips6 .chip")[i].focus(); });
function render6(t, p) {
  const s = S("s6"), e = s.started ? t - s.t0 : -1;
  const a = 1 - sm(.4, .5, p), b = sm(.47, .57, p);
  $("#b6a").style.opacity = a; $("#b6a").style.visibility = a < .01 ? "hidden" : ""; $("#b6b").style.opacity = b; $("#b6b").style.visibility = b < .01 ? "hidden" : "";
  $("#b6a").style.transform = `translateY(${-(1 - a) * 30}px)`; $("#b6b").style.transform = `translateY(${(1 - b) * 30}px)`;
  show($(".thread .ts"), ez((e - 300) / 400));
  $$("#p6thread .bub").forEach((el, i) => show(el, ez((e - THREAD[i][2]) / 350), 8));
  show($("#p6upd"), ez((e - 7000) / 450), 8);
  if (b > .5 && D6.bT0 == null) { D6.bT0 = t; pick6(0); }
  if (D6.bT0 != null && !D6.manual) { const i = Math.floor((t - D6.bT0) / 3600) % 5; if (i !== D6.i) pick6(i); }
  const st = STYLES[D6.i], k = t - D6.ti, n = Math.floor((k - 250) / 22);
  $("#p6style").textContent = st[0] + " style";
  $("#p6q").innerHTML = esc(st[2].slice(0, clamp(n, 0, st[2].length))) + (n < st[2].length ? '<span class="cursorword"></span>' : "");
  $("#p6body").textContent = st[1];
}

// ------------------------------------------------------------------ 7 bigger picture
function render7(t) {
  const s = S("s7"), e = s.started ? t - s.t0 : -1;
  $$("#p7 .in").forEach((el, i) => show(el, ez((e - i * 300) / 450), 12));
  $("#p7arr").style.setProperty("--a", ez((e - 1200) / 500));
  show($("#p7sug"), ez((e - 1600) / 500), 12);
}

// ------------------------------------------------------------------ 8 experience
const SCREENS = [["Today", "dashboard"], ["Plan", "plan"], ["Goals", "goals"], ["Progress", "progress"]];
$("#p8tabs").innerHTML = SCREENS.map((s, i) => `<button data-i="${i}" class="${i ? "" : "on"}">${s[0]}</button>`).join("");
SCREENS.forEach(s => { new Image().src = `${IMG}${s[1]}-d.jpg`; new Image().src = `${IMG}${s[1]}-p.jpg`; });
const D8 = { i: -1, manual: false, ti: 0 };
$("#p8tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; D8.manual = true; set8(+b.dataset.i); });
function set8(i) { if (i === D8.i) return; D8.i = i; D8.ti = vnow(); $("#p8d").src = `${IMG}${SCREENS[i][1]}-d.jpg`; $("#p8m").src = `${IMG}${SCREENS[i][1]}-p.jpg`; $$("#p8tabs button").forEach((b, k) => b.classList.toggle("on", k === i)); }
set8(0);
function render8(t) {
  const s = S("s8"), e = s.started ? t - s.t0 : -1;
  if (!D8.manual && e > 0) set8(Math.floor(e / 3400) % 4);
  const f = ez((t - D8.ti) / 450); $("#p8d").style.opacity = f; $("#p8m").style.opacity = f;
}
// ------------------------------------------------------------------ early access: the real form lives in a React dialog
on(root, "click", e => { const b = e.target.closest("[data-ea]"); if (b) { e.preventDefault(); opts.openEarlyAccess(b.dataset.ea); } });

// ------------------------------------------------------------------ frame
let camT = 0, lastRender = -1, lastKey = "";
function frame(t, exact) {
  const y = scrollY, vh = innerHeight;
  const th = themeValue(t); applyTheme(th);
  tickVT(t, y); const rt = t; t = VT;
  // sections: reveal, demo start
  for (const s of secs) {
    const enter = sm(s.top - vh * .8, s.top - vh * .1, y), exit = 1 - sm(s.top + s.H - vh * 1.02, s.top + s.H - vh * .55, y);
    const k = Math.min(enter, exit);
    $$(".r", s.el).forEach((el, i) => { const kk = s.id === "s1" ? exit : clamp(k * 1.25 - i * .08); el.style.opacity = kk; el.style.transform = kk >= 1 ? "" : `translateY(${(1 - kk) * 24}px)`; });
    const active = y >= s.top - vh * .45 && y < s.top + s.H - vh * .5;
    if (active && !s.started) { s.started = true; s.t0 = t; if (s.id === "s2" && D2.t0 == null) pick2(D2.i); if (s.id === "s4" && D4.t0 == null) pick4(0); }
  }
  const s6 = S("s6"), p6 = clamp((y - s6.top) / (s6.H - vh));
  render2(t); render3(t); render4(t); render5(t); render6(t, p6); render7(t); render8(t);
  // the hero's phone scrim reads bottom-up; the rest top-down
  $("#scrim").classList.toggle("hero-m", PHONE && y < vh * .6);
  const s9 = S("s9"), k9 = sm(s9.top - vh * .7, s9.top - vh * .1, y);
  $("#scrim").style.opacity = 1 - k9; $("#glow").style.opacity = k9;
  // while a product is on stage the landscape steps back, so the interface carries the section
  const s2 = S("s2"), kP = sm(s2.top - vh * .9, s2.top - vh * .2, y) * (1 - k9);
  $("#veil").style.opacity = kP;
  // 3D
  const target = storyT(y);
  camT = exact || RM ? target : camT + (target - camT) * .2; if (Math.abs(target - camT) < 1e-4) camT = target;
  const key = camT.toFixed(5) + "|" + th.toFixed(3);
  if (window.SCENE && (exact || key !== lastKey || rt - lastRender > 90)) { window.SCENE.render(camT, th, RM ? 0 : rt); lastRender = rt; lastKey = key; }
}
setTimeout(wires3, 300); on(window, "resize", () => setTimeout(wires3, 50));
if (document.fonts) document.fonts.ready.then(wires3);
applyTheme(theme);
if (REC) {
  window.__frame = (t, y) => { VNOW = t; scrollTo(0, y); frame(t, true); };
  window.__layout = () => secs.map(s => ({ id: s.id, top: s.top, H: s.H }));
  window.__wires = wires3;
} else {
  const loop = () => { if (stopped) return; frame(now(), false); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
return () => { stopped = true; offs.forEach(f => f()); };
}
