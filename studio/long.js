// Scene library for minute-long reels. Each scene i plays from T[i] to T[i+1] (voice-over line starts).
// A scene: {type, ...props, tr:'whipL'|'up'|'zoom'|'punch'|'flip'}. Element timings inside are fractions of the scene.
const LS = { scenes: [], built: [] };
function wordsHTML(text, hl = []) {
  return text.split(" ").map((w) => (w === "<br>" ? "<br>" : `<span class="wd${hl.some((h) => w.replace(/[.,!?:]/g, "") === h) ? " hl" : ""}">${w}</span>`)).join("");
}
const TICK = '<svg width="70" height="70" viewBox="0 0 24 24" fill="none" stroke="#10201a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
function buildScene(s, i) {
  const el = document.createElement("div"); el.className = "sc" + (s.light ? " ivory" : ""); el.id = "L" + i;
  const top = s.title ? `<div class="ttl">${s.title}</div>` : "";
  let h = "";
  switch (s.type) {
    case "cap": h = `<div class="ctr"><div class="cap kw" style="font-size:${s.size || 130}px">${wordsHTML(s.text, s.hl)}</div>${s.sub ? `<div class="sub ksub">${s.sub}</div>` : ""}</div>`; break;
    case "serif": h = `<div class="ctr"><div class="serif kser" style="font-size:${s.size || 120}px;line-height:1.04;text-align:center">${s.text}</div>${s.sub ? `<div class="sub ksub" style="margin-top:20px">${s.sub}</div>` : ""}</div>`; break;
    case "cal": h = `${top}<div class="ctr"><div class="calc"><div class="top">${s.mon}</div><div class="num">${s.day}</div><div class="lab">${s.label}</div></div>${s.sub ? `<div class="sub" style="font-size:32px">${s.sub}</div>` : ""}</div>`; break;
    case "chips": h = `${top}<div class="ctr" style="padding-top:140px;gap:34px">${s.items.map((x) => `<div class="chip kitem">${x}</div>`).join("")}</div>`; break;
    case "strike": h = `${top}<div class="ctr" style="padding-top:120px;gap:60px"><div class="bigx"><span>${s.from}</span><i></i></div><div class="bigok kok">${s.to}</div></div>`; break;
    case "task": h = `${top}<div class="ctr" style="padding-top:150px"><div class="task"><div class="box"><i class="kchk">${TICK}</i></div><div><div class="tl">${s.label || "TODAY"}</div><div class="tt">${s.text}</div></div></div></div>`; break;
    case "chat": h = `${top}<div class="ctr" style="padding-top:150px;gap:30px">${s.me ? `<div class="me kme">${s.me}</div>` : ""}<div class="ai kai"><div class="who"><span class="tl1"></span>Arovenna</div>${s.text}${s.opts ? `<div class="opt">${s.opts.map((o, j) => `<span class="${j ? "g" : ""}">${o}</span>`).join("")}</div>` : ""}</div></div>`; break;
    case "mountain": h = `${top}<div class="mwrap"></div>${s.month ? `<div class="month kmon">${s.month}</div>` : ""}${s.storm ? `<div class="storm"></div>` : ""}`; break;
    case "month": h = `<div class="ctr"><div class="month2 kmon">${s.month}</div><div class="cap kw" style="font-size:${s.size || 96}px">${wordsHTML(s.text, s.hl)}</div></div>${s.storm ? `<div class="storm"></div>` : ""}`; break;
    case "counter": h = `${top}<div class="ctr"><div class="dl">DAY</div><div class="day kday">1</div><div class="bar"><i class="kbar"></i></div></div>`; break;
    case "apps": h = `${top}<div class="apps">${s.apps.map((a, j) => `<div class="app kapp" style="left:${a[2]}px;top:${a[3]}px"><span>${a[0]}</span>${a[1]}</div>`).join("")}</div>`; break;
    case "phones": h = `${top}<div class="phones"><div class="ph p1" style="left:330px;z-index:2"><div style="background-image:url(dashboard-p.jpg)"></div></div>
      <div class="ph p2" style="left:-40px;top:120px;transform:scale(.86) rotate(-6deg)"><div style="background-image:url(plan-p.jpg)"></div></div>
      <div class="ph p3" style="left:700px;top:120px;transform:scale(.86) rotate(6deg)"><div style="background-image:url(progress-p.jpg)"></div></div></div><div class="prev">Early preview · sample data</div>`; break;
    case "end": h = endCardHTML(s.end || {}); break;
  }
  el.innerHTML = h; $("#scenes").appendChild(el);
  if (s.type === "mountain") {
    const w = el.querySelector(".mwrap"); w.innerHTML = mountainSVG({ w: 1080, h: 972, id: "m" + i });
    s._climb = mountainClimb(w, s.fracs || [0, 0.3, 0.62, 1], s.labels || ["", "Camp 1", "Camp 2", "Summit"]);
  }
  el.querySelectorAll(".tl1").forEach((e) => (e.innerHTML = tile(52)));
  return el;
}
function setupLong(scenes) {
  LS.scenes = scenes; LS.built = scenes.map(buildScene);
  window.DURATION = window.TOTAL;
  scenes.forEach((s, i) => { if (i) sfx(T[i] - 0.05, "whoosh"); if (s.hit) sfx(T[i], "hit"); });
  sfx(0, "hit");
  scenes.forEach((s, i) => { (s.pops || []).forEach((f) => sfx(T[i] + f * (T[i + 1] - T[i]), "pop")); if (s.boom != null) sfx(T[i] + s.boom * (T[i + 1] - T[i]), "boom"); });
}
function renderLong(t) {
  const n = LS.scenes.length; const hits = [0], flashes = [];
  LS.scenes.forEach((s, i) => {
    const a = T[i], b = i + 1 < n ? T[i + 1] : 999, el = LS.built[i], d = (i + 1 < n ? T[i + 1] : T[i] + 3) - a;
    const tr = s.tr || ["whipL", "up", "whipL", "zoom"][i % 4];
    scene(el, t, i ? a : 0, b, { in: i ? tr : "none", out: LS.scenes[i + 1]?.tr === "zoom" ? "zoom" : (LS.scenes[i + 1]?.tr === "up" ? "up" : "whipL") });
    if (t < a - 0.3 || t > b + 0.3) return;
    const f = (x) => a + x * d; // fraction -> time
    const kw = el.querySelector(".kw");
    if (kw) { const ws = [...kw.querySelectorAll(".wd")]; words(kw, t, ws.map((_, j) => f(0.02 + 0.5 * j / Math.max(ws.length, 1)))); }
    el.querySelectorAll(".ksub,.kser").forEach((e) => show(e, k(t, f(0.05), f(0.05) + 0.4), 30));
    el.querySelectorAll(".kitem").forEach((e, j) => show(e, k(t, f(0.2 + j * 0.22), f(0.2 + j * 0.22) + 0.2, E.back), 40, 0.85));
    el.querySelectorAll(".kok").forEach((e) => show(e, k(t, f(0.55), f(0.55) + 0.2, E.back), 30, 0.8));
    el.querySelectorAll(".bigx i").forEach((e) => (e.style.width = `calc(${100 * k(t, f(0.35), f(0.35) + 0.2)}% + 16px)`));
    el.querySelectorAll(".kchk").forEach((e) => { const c = k(t, f(s.tickAt ?? 0.7), f(s.tickAt ?? 0.7) + 0.15, E.back); e.style.opacity = c > 0 ? 1 : 0; e.style.transform = `scale(${0.4 + 0.6 * c})`; });
    el.querySelectorAll(".kme").forEach((e) => show(e, k(t, f(0.05), f(0.05) + 0.2, E.back), 30, 0.85));
    el.querySelectorAll(".kai").forEach((e) => show(e, k(t, f(s.me ? 0.3 : 0.08), f(s.me ? 0.3 : 0.08) + 0.2, E.back), 40, 0.9));
    el.querySelectorAll(".kmon").forEach((e) => show(e, k(t, f(0), f(0) + 0.25, E.back), 30, 1.3));
    el.querySelectorAll(".kapp").forEach((e, j) => { show(e, k(t, f(0.1 + j * 0.12), f(0.1 + j * 0.12) + 0.2, E.back), 40, 0.7); e.style.marginLeft = Math.sin(t * 2 + j) * 8 + "px"; });
    const cal = el.querySelector(".calc"); if (cal) cal.style.transform = `rotate(${-4 + 4 * k(t, f(0.4), f(0.4) + 0.3, E.back)}deg) scale(${0.8 + 0.2 * k(t, f(0.4), f(0.4) + 0.3, E.back)})`, cal.style.opacity = k(t, f(0.4), f(0.4) + 0.1);
    if (s.type === "counter") { const r = Math.pow(k(t, f(0.05), f(0.85), E.lin), 2); el.querySelector(".kday").textContent = Math.max(1, Math.round(1 + 364 * r)); el.querySelector(".kbar").style.width = 100 * r + "%"; }
    if (s.type === "phones") { show(el.querySelector(".p1"), k(t, f(0.05), f(0.05) + 0.3, E.back), 120, 0.9); el.querySelector(".p2").style.opacity = el.querySelector(".p3").style.opacity = k(t, f(0.15), f(0.15) + 0.3); el.querySelector(".p1").style.marginTop = -60 * k(t, a, a + d, E.lin) + "px"; }
    if (s.type === "mountain") {
      const camps = [...el.querySelectorAll(".camp")]; camps.forEach((c, j) => (c.style.opacity = j < (s.showCamps ?? 4) || (s.campAt && t >= f(s.campAt[j] ?? 9)) ? 1 : 0));
      if (s.campAt) camps.forEach((c, j) => (c.style.opacity = j === 0 || t >= f(s.campAt[j] ?? 9) ? 1 : 0));
      const [p0, p1, ca, cb] = s.climb || [0, 0, 0, 1]; s._climb(p0 + (p1 - p0) * k(t, f(ca), f(cb), E.inOut));
      el.querySelector("#flag").setAttribute("opacity", s.flag ? (t >= f(s.flagAt ?? 0) ? 1 : 0) : 0);
      el.querySelector(".sglow").setAttribute("opacity", s.glow ? k(t, f(s.glowAt ?? 0), f(s.glowAt ?? 0) + 0.4) : 0);
      el.querySelector("#climber").style.opacity = s.noClimber ? 0 : 1;
      el.querySelector(".mwrap").style.transform = `scale(${1 + 0.08 * k(t, a, a + d, E.lin)})`;
    }
    if (s.type === "end") { el.querySelector(".endcard").style.background = "rgba(11,25,19,.6)"; endCard(t, a); }
    if (s.hit) hits.push(a);
    if (s.boom != null) { hits.push(f(s.boom)); flashes.push(f(s.boom)); }
  });
  fx(t, hits, flashes);
  $("#bg").style.transform = `scale(${1.35 - 0.25 * k(t, 0, window.TOTAL, E.lin)})`;
}
