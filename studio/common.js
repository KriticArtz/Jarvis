// Shared helpers for Arovenna social posts. Each page sets window.DURATION and window.render(t).
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const E = {
  out: (x) => 1 - Math.pow(1 - x, 3),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  lin: (x) => x,
};
// progress of t within [a,b], eased
const k = (t, a, b, e = E.out) => e(clamp((t - a) / (b - a)));
// fade in at a..a+d, fade out at b..b+d
const win = (t, a, b, d = 0.45) => Math.min(k(t, a, a + d), 1 - k(t, b, b + d, E.inOut));
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

function emblemSVG(cls = "") {
  return `<svg class="${cls}" viewBox="0 0 100 100" fill="currentColor"><path fill-rule="evenodd" d="${window.EMBLEM}"/></svg>`;
}
function wordmarkSVG(h = 30, cls = "") {
  return `<svg class="${cls}" viewBox="196 850 862 86" style="height:${h}px;width:auto" fill="currentColor"><path d="${window.WORDMARK}"/></svg>`;
}
function tile(size) {
  return `<span class="tile" style="width:${size}px;height:${size}px">${emblemSVG()}</span>`;
}
// apply opacity + translateY (px) + scale
function show(el, p, dy = 40, s0 = 1) {
  if (typeof el === "string") el = $(el);
  if (!el) return;
  el.style.opacity = p;
  const s = s0 + (1 - s0) * p;
  el.style.transform = `translateY(${(1 - p) * dy}px) scale(${s})`;
}

// Stylized goal mountain (the in-app "one mountain = your main goal" picture).
// Returns svg markup; route path id = "route", camps are drawn by caller.
function mountainSVG({ w = 1000, h = 900, light = false, id = "m" } = {}) {
  const far = light ? "#dfd3b8" : "#173126";
  const mid = light ? "#cdbf9f" : "#1d3a2d";
  const main = light ? "#b9a986" : "#24493a";
  const shade = light ? "#a8987a" : "#17342a";
  const snow = light ? "#fffaf0" : "#e9dfc8";
  return `<svg id="${id}" viewBox="0 0 1000 900" width="${w}" height="${h}" style="overflow:visible">
    <defs>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${main}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
      <radialGradient id="${id}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#eed49c" stop-opacity=".55"/><stop offset="1" stop-color="#eed49c" stop-opacity="0"/></radialGradient>
    </defs>
    <circle class="sglow" cx="560" cy="150" r="260" fill="url(#${id}glow)" opacity="0"/>
    <path d="M0 640 L140 470 L250 560 L370 420 L470 520 L560 470 L700 560 L820 430 L1000 600 L1000 900 L0 900Z" fill="${far}"/>
    <path d="M0 720 L180 560 L300 640 L560 150 L760 560 L860 500 L1000 640 L1000 900 L0 900Z" fill="url(#${id}g)"/>
    <path d="M560 150 L760 560 L860 500 L1000 640 L1000 900 L640 900 L600 560 L620 380Z" fill="${shade}" opacity=".55"/>
    <path d="M560 150 L612 256 L586 246 L566 282 L540 240 L512 262 Z" fill="${snow}" opacity=".9"/>
    <path d="M0 800 L240 700 L420 760 L640 690 L1000 790 L1000 900 L0 900Z" fill="${mid}"/>
    <path id="route" d="M210 820 C300 780 330 740 380 700 S470 650 440 600 S420 520 500 470 S560 400 520 340 S540 230 560 150"
      fill="none" stroke="${light ? "#8a6a2c" : "#d6b87a"}" stroke-width="5" stroke-dasharray="2 16" stroke-linecap="round" opacity=".9"/>
    <path id="routeDone" d="M210 820 C300 780 330 740 380 700 S470 650 440 600 S420 520 500 470 S560 400 520 340 S540 230 560 150"
      fill="none" stroke="${light ? "#8a6a2c" : "#eed49c"}" stroke-width="7" stroke-linecap="round"/>
    <g id="camps"></g>
    <g id="climber"><circle r="26" fill="#eed49c" opacity=".25"/><circle r="13" fill="#eed49c" stroke="${light ? "#14281f" : "#0b1913"}" stroke-width="4"/></g>
    <g id="flag" transform="translate(560 150)" opacity="0"><line x1="0" y1="0" x2="0" y2="-70" stroke="${light ? "#14281f" : "#efe6d2"}" stroke-width="5"/><path d="M0 -70 L50 -56 L0 -42Z" fill="#d6b87a"/></g>
  </svg>`;
}
// set up a mountain with camps at given fractions; returns updater(progress 0..1)
function mountainClimb(root, fracs = [0, 0.3, 0.6, 1], labels = []) {
  const route = root.querySelector("#route");
  const done = root.querySelector("#routeDone");
  const L = route.getTotalLength();
  done.style.strokeDasharray = `${L} ${L}`;
  const camps = root.querySelector("#camps");
  const pts = fracs.map((f) => route.getPointAtLength(f * L));
  camps.innerHTML = pts.map((p, i) => `<g class="camp" transform="translate(${p.x} ${p.y})"><circle r="20" fill="#0b1913" stroke="#d6b87a" stroke-width="5"/><circle class="campfill" r="10" fill="#d6b87a" opacity="0"/>
     ${labels[i] ? `<text x="${i % 2 ? -40 : 40}" y="10" text-anchor="${i % 2 ? "end" : "start"}" font-family="Geist, sans-serif" font-size="34" font-weight="500" fill="#efe6d2" class="clabel">${labels[i]}</text>` : ""}</g>`).join("");
  const climber = root.querySelector("#climber");
  return (p) => {
    const q = clamp(p);
    done.style.strokeDashoffset = L * (1 - q);
    const pt = route.getPointAtLength(q * L);
    climber.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
    root.querySelectorAll(".campfill").forEach((c, i) => c.setAttribute("opacity", q >= fracs[i] - 0.001 ? 1 : 0));
  };
}

// Standard closing card for 9:16 videos and stills.
function endCardHTML({ light = false, line2 = "Join the early access list", url = "arovenna.com" } = {}) {
  return `<div class="layer center endcard ${light ? "light" : ""}" style="gap:0">
    <div class="ec-tile">${tile(220)}</div>
    <div class="ec-word emblem" style="margin-top:64px">${wordmarkSVG(40)}</div>
    <div class="ec-line serif" style="font-size:92px;line-height:1.05;margin-top:70px">Your Life.<br><span class="it">In Alignment.</span></div>
    <div class="ec-cta" style="margin-top:90px"><span class="pill">${line2} &nbsp;→</span></div>
    <div class="ec-url muted" style="margin-top:34px;font-size:34px;letter-spacing:.06em">${url}</div>
  </div>`;
}
function endCard(t, a) {
  show(".ec-tile", k(t, a, a + 0.8, E.back), 30, 0.85);
  show(".ec-word", k(t, a + 0.3, a + 1.1), 20);
  show(".ec-line", k(t, a + 0.5, a + 1.3), 40);
  show(".ec-cta", k(t, a + 0.9, a + 1.6, E.back), 30, 0.9);
  show(".ec-url", k(t, a + 1.1, a + 1.8), 20);
}

window.__ready = (async () => { await document.fonts.ready; })();
