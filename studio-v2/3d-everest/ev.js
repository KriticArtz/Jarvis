import * as THREE from 'three';
const W = 1080, H = 1920, RS = H / 1920;
const canvas = document.getElementById('gl');
const R = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
R.setPixelRatio(1); R.setSize(W, H, false);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(40, W / H, 0.3, 3000);

// ---------- noise ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v) + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v; };
const fbm = (x, y, o = 5) => { let a = 0, f = 1, s = 0.5; for (let i = 0; i < o; i++) { a += s * vn(x * f, y * f); f *= 2.03; s *= 0.5; } return a; };
const ridged = (x, y) => { let a = 0, f = 1, s = 0.5; for (let i = 0; i < 4; i++) { a += s * (1 - Math.abs(vn(x * f, y * f) * 2 - 1)); f *= 2.1; s *= 0.5; } return a; };
// ---------- terrain height ----------
const PEAK = 240;
function hraw(x, z) {
  const r = Math.hypot(x, z), th = Math.atan2(z, x);
  const rid = 0.78 + 0.22 * Math.cos(3 * th + 0.6);
  let h = PEAK * Math.pow(Math.max(0, 1 - r / (300 * rid)), 1.55);
  const r2 = Math.hypot(x - 95, z + 70); h = Math.max(h, 175 * Math.pow(Math.max(0, 1 - r2 / 170), 1.7));
  const r3 = Math.hypot(x + 150, z + 120); h = Math.max(h, 130 * Math.pow(Math.max(0, 1 - r3 / 160), 1.6));
  const r4 = Math.hypot(x - 230, z - 160); h = Math.max(h, 110 * Math.pow(Math.max(0, 1 - r4 / 170), 1.5));
  h += (ridged(x * 0.012, z * 0.012) - 0.5) * 34 * Math.min(1, h / 60 + 0.15) + fbm(x * 0.05, z * 0.05, 3) * 3;
  const hc = PEAK - 10; if (h > hc) h = hc + (h - hc) * 0.3;
  return h;
}
const TOPXZ = (() => { let b = [0, 0, -1e9]; for (let x = -30; x <= 30; x += 0.5) for (let z = -30; z <= 30; z += 0.5) { const h = hraw(x, z); if (h > b[2]) b = [x, z, h]; } return b; })();
function hgt(x, z) { const h = hraw(x, z); const d = Math.hypot(x - TOPXZ[0], z - TOPXZ[1]); return Math.min(h, TOPXZ[2] - 1.2 + Math.max(0, d - 9) * 0.55); }
// ---------- toon material ----------
const LIGHT = { sun: new THREE.Vector3(), lit: new THREE.Color(), shade: new THREE.Color(), lift: new THREE.Color(), fog: new THREE.Color(), fogNear: 60, fogFar: 900 };
const toonU = { uSun: { value: LIGHT.sun }, uLit: { value: LIGHT.lit }, uShade: { value: LIGHT.shade }, uLift: { value: LIGHT.lift }, uFog: { value: LIGHT.fog }, uFogN: { value: 60 }, uFogF: { value: 900 }, uSat: { value: 1.08 } };
function toonMat(color, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...toonU, uCol: { value: new THREE.Color(color) }, uEm: { value: opts.em || 0 } }, vertexColors: !!opts.vc,
    vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal);
      #ifdef USE_COLOR
      vC=color;
      #else
      vC=vec3(1.);
      #endif
      gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uSun,uLit,uShade,uLift,uFog,uCol; uniform float uFogN,uFogF,uSat,uEm; varying vec3 vN; varying vec3 vW; varying vec3 vC;
      void main(){ vec3 a=uCol*vC; float d=dot(normalize(vN),normalize(uSun)); float t=smoothstep(.05,.16,d); float t2=smoothstep(.2,.9,d);
        vec3 c=mix(a*uShade+uLift, a*uLit*(.8+.2*t2), t); c=mix(c,a*1.4,uEm);
        float g=dot(c,vec3(.299,.587,.114)); c=mix(vec3(g),c,uSat);
        float dist=length(vW-cameraPosition); float f=smoothstep(uFogN,uFogF,dist); c=mix(c,uFog,f*.92);
        gl_FragColor=vec4(c,1.); }`
  });
}
// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunAmt: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU,
  vertexShader: `varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top,hor,sunDir,sunCol; uniform float sunAmt; varying vec3 vD; void main(){ float y=clamp(vD.y,0.,1.); vec3 c=mix(hor,top,pow(y,.55));
    float s=max(dot(normalize(vD),normalize(sunDir)),0.); c+=sunCol*(pow(s,600.)*3.+pow(s,12.)*.35)*sunAmt; gl_FragColor=vec4(c,1.); }` }));
sky.userData.sky = true; scene.add(sky);
// ---------- terrain ----------
{
  const N = 300, S = 1400; const g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const r = Math.hypot(x, z); p.setY(i, r < 680 ? hgt(x, z) : hgt(x, z) - (r - 680) * 0.3); }
  g.computeVertexNormals(); const n = g.attributes.normal; const col = new Float32Array(p.count * 3); const c = new THREE.Color();
  const snow = new THREE.Color('#e2e5ea'), rock = new THREE.Color('#8a7f72'), rock2 = new THREE.Color('#6f6559'), mor = new THREE.Color('#a8998a');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), ny = n.getY(i), x = p.getX(i), z = p.getZ(i); const nz = fbm(x * .03, z * .03, 3);
    const steep = 1 - ny; let s = (ny > 0.62 - nz * .14) ? 1 : 0;
    c.copy(nz > .5 ? rock : rock2); c.lerp(snow, s); c.multiplyScalar(1 - steep * .35); if (y < 6) c.lerp(new THREE.Color('#dfe7ee'), .6); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, toonMat('#ffffff', { vc: true })); scene.add(m);
}
// ---------- route + camps ----------
const ROUTE = [[-250, 250], [-190, 205], [-140, 175], [-120, 130], [-75, 120], [-60, 80], [-25, 70], [-20, 40], [5, 28], [2, 10], [TOPXZ[0], TOPXZ[1]]];
const routeCurve = new THREE.CatmullRomCurve3(ROUTE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const onT = (x, z, up = 0) => new THREE.Vector3(x, hgt(x, z) + up, z);
const routeAt = (u, up = 0) => { const q = routeCurve.getPointAt(Math.min(1, Math.max(0, u))); return onT(q.x, q.z, up); };
// trail markers (small dark posts with flags look busy: use a dotted path of flat stones)
{
  const pts = []; for (let i = 0; i <= 600; i++) pts.push(routeAt(i / 600, 0.5));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1400, 0.13, 4, false), toonMat('#b08a5a')); scene.add(tube); window.TUBE = tube;
  const pts2 = []; for (let i = 0; i <= 600; i++) pts2.push(routeAt(i / 600, 1.2)); const thick = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 900, 1.3, 5, false), toonMat('#c9a24a')); thick.visible = false; scene.add(thick); window.THICK = thick;
}
const tentGeo = (() => { const s = new THREE.Shape(); s.moveTo(-1.3, 0); s.lineTo(1.3, 0); s.lineTo(0, 1.6); s.lineTo(-1.3, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false }); g.translate(0, 0, -1.3); return g; })();
const CAMP_U = [0.0, 0.1, 0.2, 0.31, 0.42, 0.53, 0.63, 0.73, 0.83, 0.93];
const camps = CAMP_U.map((u, i) => {
  const grp = new THREE.Group(); const base = routeAt(u); grp.position.copy(base);
  const cols = ['#e8783a', '#f2b33d', '#d9503a'];
  const nT = i === 0 ? 6 : 2;
  for (let j = 0; j < nT; j++) { const t = new THREE.Mesh(tentGeo, toonMat(cols[(i + j) % 3])); const a = j * 1.3 + i; const rr = i === 0 ? 5 + j * 1.5 : 2.2 * j;
    t.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); t.position.y = hgt(base.x + t.position.x, base.z + t.position.z) - base.y - 0.2; t.rotation.y = a; t.scale.setScalar(i === 0 ? 1.3 : 1); grp.add(t); }
  // pole + flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 4.5, 5), toonMat('#3a2a20')); pole.position.set(2.5, 2.2, -1.5); grp.add(pole);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), toonMat(['#2f6fd0', '#e8c341', '#c0392b'][i % 3])); fl.material.side = THREE.DoubleSide; fl.position.set(3.3, 4, -1.5); grp.add(fl); grp.userData.flag = fl;
  // glow beacon (emissive orb used in the finale)
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 8), toonMat('#ffd36b', { em: 1 })); orb.position.set(0, 6, 0); orb.visible = false; grp.add(orb); grp.userData.orb = orb;
  scene.add(grp); return grp;
});
// scattered rocks near the route
{
  const rg = new THREE.IcosahedronGeometry(1, 0); const rm = toonMat('#8a7f72');
  for (let i = 0; i < 160; i++) { const u = hash(i, 3) * .88, sd = hash(i, 7) - .5, side = Math.sign(sd) * (5 + Math.abs(sd) * 26); const p = routeAt(u); const t = routeCurve.getTangentAt(u);
    const x = p.x + -t.z * side, z = p.z + t.x * side; const r = new THREE.Mesh(rg, rm); const s = 0.3 + hash(i, 9) * 1.1; r.scale.set(s, s * .7, s * 1.1); r.position.set(x, hgt(x, z) + s * .2, z); r.rotation.set(i, i * 2, 0); scene.add(r); }
}
// ---------- characters (2D cards) ----------
const INK = '#241726';
function bean(c, cx, cy, w, h) { c.beginPath(); c.moveTo(cx, cy - h / 2); c.bezierCurveTo(cx + w * .62, cy - h / 2, cx + w * .55, cy + h * .45, cx, cy + h / 2); c.bezierCurveTo(cx - w * .55, cy + h * .45, cx - w * .62, cy - h / 2, cx, cy - h / 2); c.closePath(); }
function stroke(c, w) { c.lineWidth = w; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
function limb(c, x1, y1, x2, y2, x3, y3, w = 13) { c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(x2, y2, x3, y3); stroke(c, w); c.beginPath(); c.arc(x3, y3, w * .95, 0, 7); c.fillStyle = INK; c.fill(); }
// opts: parka, hood, skin, pack ('pack'|'load'|null), back(bool), face('n','happy','det','tired','wow'), arms('down','up','point','axe','wave'), walk phase, blink, modern
function drawChar(c, o) {
  c.clearRect(0, 0, 600, 1000);
  const hw = 230, hh = 216, cx = 300; const ph = o.walk ?? null; const bob = ph === null ? 0 : Math.abs(Math.sin(ph)) * -22;
  const hipY = 640 + bob, shY = 440 + bob, headY = 300 + bob;
  // legs
  const lsw = ph === null ? 0 : Math.sin(ph) * 46;
  c.fillStyle = INK;
  limb(c, cx - 38, hipY, cx - 42 + lsw * .4, 810, cx - 46 + lsw, 960, 15); limb(c, cx + 38, hipY, cx + 42 - lsw * .4, 810, cx + 46 - lsw, 960, 15);
  // boots
  [[cx - 50 + lsw, 962], [cx + 50 - lsw, 962]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 34, 17, 0, 0, 7); c.fillStyle = o.boot || '#5a3424'; c.fill(); stroke(c, 7); });
  // pack behind
  if (o.pack === 'load' && !o.back) { c.beginPath(); c.roundRect(cx - 120, shY - 260, 240, 330, 30); c.fillStyle = '#b48a52'; c.fill(); stroke(c, 9); c.beginPath(); c.moveTo(cx - 110, shY - 150); c.lineTo(cx + 110, shY - 170); stroke(c, 6); }
  if (o.pack === 'pack' && !o.back) { c.beginPath(); c.roundRect(cx - 105, shY - 70, 210, 260, 34); c.fillStyle = o.packC || '#3f5f3a'; c.fill(); stroke(c, 9); }
  // body (parka)
  c.beginPath(); c.moveTo(cx - 95, shY); c.quadraticCurveTo(cx - 125, hipY - 40, cx - 110, hipY + 20); c.lineTo(cx + 110, hipY + 20); c.quadraticCurveTo(cx + 125, hipY - 40, cx + 95, shY); c.quadraticCurveTo(cx, shY - 40, cx - 95, shY); c.closePath();
  c.fillStyle = o.parka; c.fill(); c.save(); c.clip(); c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(cx + 30, shY - 50, 120, 400); if (!o.back && !o.modern) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(cx - 4, shY, 8, 300); } c.restore(); stroke(c, 10);
  if (o.back && o.pack) { c.beginPath(); c.roundRect(cx - 105, shY - 10 - (o.pack === 'load' ? 150 : 0), 210, o.pack === 'load' ? 360 : 240, 34); c.fillStyle = o.pack === 'load' ? '#b48a52' : (o.packC || '#3f5f3a'); c.fill(); stroke(c, 9); }
  // arms
  const a = o.arms || 'down'; const sw = ph === null ? 0 : Math.sin(ph) * 30;
  const L = [cx - 92, shY + 25], Rr = [cx + 92, shY + 25];
  if (a === 'down') { limb(c, ...L, cx - 140, shY + 130, cx - 128 - sw * .4, shY + 230 + sw); limb(c, ...Rr, cx + 140, shY + 130, cx + 128 + sw * .4, shY + 230 - sw); }
  if (a === 'up') { limb(c, ...L, cx - 190, shY - 60, cx - 200, shY - 210); limb(c, ...Rr, cx + 190, shY - 60, cx + 200, shY - 210); }
  if (a === 'point') { limb(c, ...L, cx - 140, shY + 130, cx - 128, shY + 230); limb(c, ...Rr, cx + 200, shY - 20, cx + 270, shY - 150); }
  if (a === 'axe' || a === 'axeup') { limb(c, ...L, cx - 140, shY + 130, cx - 128 - sw * .4, shY + 230 + sw); const up = a === 'axeup';
    const hx = up ? cx + 205 : cx + 150, hy = up ? shY - 200 : shY + 200; limb(c, ...Rr, up ? cx + 190 : cx + 160, up ? shY - 50 : shY + 100, hx, hy);
    c.save(); c.translate(hx, hy); c.rotate(up ? -0.15 : 0.25); c.beginPath(); c.moveTo(0, up ? 60 : -40); c.lineTo(0, up ? -230 : 200); c.lineWidth = 16; c.strokeStyle = '#6b4a2a'; c.stroke(); stroke(c, 0.1);
    c.beginPath(); const yy = up ? -230 : -40; c.moveTo(-70, yy + 10); c.quadraticCurveTo(0, yy - 30, 80, yy + 20); c.lineTo(0, yy + 5); c.closePath(); c.fillStyle = '#9aa3ad'; c.fill(); stroke(c, 6); c.restore(); }
  if (a === 'wave') { limb(c, ...L, cx - 140, shY + 130, cx - 128, shY + 230); limb(c, ...Rr, cx + 190, shY - 30, cx + 220 + Math.sin(o.t * 12) * 30, shY - 190); }
  if (a === 'phone') { limb(c, ...L, cx - 120, shY + 120, cx - 30, shY + 110); limb(c, ...Rr, cx + 120, shY + 120, cx + 30, shY + 110); c.beginPath(); c.roundRect(cx - 45, shY + 20, 90, 150, 14); c.fillStyle = '#15281f'; c.fill(); stroke(c, 6); c.fillStyle = '#e8d3a2'; c.fillRect(cx - 30, shY + 40, 60, 100); }
  // head
  const hy = headY + (o.nod || 0);
  if (!o.modern) { bean(c, cx, hy, hw + 70, hh + 60); c.fillStyle = o.hood; c.fill(); stroke(c, 10); }
  bean(c, cx, hy + 6, hw, hh); c.fillStyle = o.back ? o.hood : o.skin; c.fill(); stroke(c, 11);
  if (o.modern && !o.back) { c.save(); bean(c, cx, hy + 6, hw, hh); c.clip(); c.beginPath(); c.ellipse(cx, hy - 95, 150, 70, 0, 0, 7); c.fillStyle = '#2a1a14'; c.fill(); c.restore(); }
  if (o.back) { if (!o.modern) { c.beginPath(); c.arc(cx, hy + 20, 60, 0, 7); c.fillStyle = 'rgba(0,0,0,.12)'; c.fill(); } else { bean(c, cx, hy + 6, hw, hh); c.fillStyle = '#2a1a14'; c.fill(); stroke(c, 11); } }
  if (!o.back) {
    // goggles strap on hood
    if (!o.modern && o.goggles !== false) { c.beginPath(); c.roundRect(cx - 95, hy - 92, 190, 40, 20); c.fillStyle = '#2b3a4a'; c.fill(); stroke(c, 6); c.beginPath(); c.ellipse(cx - 40, hy - 72, 26, 14, 0, 0, 7); c.ellipse(cx + 40, hy - 72, 26, 14, 0, 0, 7); c.fillStyle = '#ffcf6a'; c.fill(); }
    const ex = hw * .26 / 2 * 2, ey = hy + 10, f = o.face || 'n';
    if (o.blink) { c.beginPath(); c.moveTo(cx - ex / 2 - 18, ey); c.lineTo(cx - ex / 2 + 18, ey); c.moveTo(cx + ex / 2 - 18, ey); c.lineTo(cx + ex / 2 + 18, ey); stroke(c, 8); }
    else { const er = f === 'wow' ? 17 : 13; [cx - ex / 2, cx + ex / 2].forEach(x => { c.beginPath(); c.ellipse(x, ey, er * .8, er * 1.15, 0, 0, 7); c.fillStyle = INK; c.fill(); }); }
    if (f === 'det' || f === 'tired') { c.beginPath(); c.moveTo(cx - ex / 2 - 26, ey - 32 + (f === 'tired' ? -6 : 0)); c.lineTo(cx - ex / 2 + 18, ey - (f === 'tired' ? 34 : 22)); c.moveTo(cx + ex / 2 + 26, ey - 32 + (f === 'tired' ? -6 : 0)); c.lineTo(cx + ex / 2 - 18, ey - (f === 'tired' ? 34 : 22)); stroke(c, 8); }
    c.beginPath(); const my = hy + 62;
    if (f === 'happy') { c.moveTo(cx - 40, my - 8); c.quadraticCurveTo(cx, my + 40, cx + 40, my - 8); c.closePath(); c.fillStyle = INK; c.fill(); }
    else if (f === 'wow') { c.ellipse(cx, my + 4, 16, 22, 0, 0, 7); c.fillStyle = INK; c.fill(); }
    else if (f === 'tired') { c.moveTo(cx - 30, my + 8); c.quadraticCurveTo(cx, my - 10, cx + 30, my + 8); stroke(c, 8); }
    else if (f === 'det') { c.moveTo(cx - 28, my); c.lineTo(cx + 28, my); stroke(c, 8); }
    else { c.moveTo(cx - 26, my - 2); c.quadraticCurveTo(cx, my + 14, cx + 26, my - 2); stroke(c, 8); }
  }
}
const cardMats = [];
const cardU = { uTint: { value: new THREE.Color(1, 1, 1) }, uFog: toonU.uFog, uFogN: toonU.uFogN, uFogF: toonU.uFogF };
function makeCard(o, h = 2.3) {
  const cv = document.createElement('canvas'); cv.width = 600; cv.height = 1000; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4;
  const m = new THREE.ShaderMaterial({ uniforms: { ...cardU, map: { value: tex } }, transparent: false,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uTint,uFog; uniform float uFogN,uFogF; varying vec2 vUv; varying vec3 vW; void main(){ vec4 c=texture2D(map,vUv); if(c.a<.5) discard;
      vec3 col=c.rgb*uTint; float f=smoothstep(uFogN,uFogF,length(vW-cameraPosition)); col=mix(col,uFog,f*.9); gl_FragColor=vec4(col,1.); }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(h * .6, h), m); mesh.geometry.translate(0, h / 2 - h * 0.025, 0);
  mesh.userData = { card: true, cv, tex, o: { ...o }, key: '' };
  // contact shadow
  const sh = new THREE.Mesh(new THREE.CircleGeometry(h * .22, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .28, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.y = .45; sh.userData.shadow = true; mesh.userData.sh = sh; scene.add(sh);
  scene.add(mesh); cardMats.push(m); return mesh;
}
function setCard(m, o, pos) {
  const st = { ...m.userData.o, ...o }; const key = JSON.stringify(st);
  if (key !== m.userData.key) { drawChar(m.userData.cv.getContext('2d'), st); m.userData.tex.needsUpdate = true; m.userData.key = key; }
  m.visible = true; m.userData.sh.visible = true; m.position.copy(pos); m.userData.sh.position.set(pos.x, pos.y + 0.06, pos.z);
  const d = new THREE.Vector3().subVectors(cam.position, pos); m.rotation.set(0, Math.atan2(d.x, d.z), 0); m.rotation.z = (o.lean || 0);
}
// effect cards (text/clock)
function fxCard(draw, w = 3, h = 3) {
  const cv = document.createElement('canvas'); cv.width = 800; cv.height = Math.round(800 * h / w); const tex = new THREE.CanvasTexture(cv);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { map: { value: tex } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ vec4 c=texture2D(map,vUv); if(c.a<.5) discard; gl_FragColor=vec4(c.rgb,1.); }` }));
  m.userData = { card: true, cv, tex, draw, last: null }; scene.add(m); return m;
}
function paintFx(m, arg) { if (m.userData.last === arg) return; const c = m.userData.cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); m.userData.draw(c, arg); m.userData.tex.needsUpdate = true; m.userData.last = arg; }

// ---------- cast ----------
const SK = ['#c98d6b', '#8d5a3c', '#e0b08a', '#a8724e'];
const team = [
  makeCard({ parka: '#d9503a', hood: '#b8402e', skin: SK[0], pack: 'pack', packC: '#3f5f3a' }),
  makeCard({ parka: '#2f6fd0', hood: '#2558a8', skin: SK[1], pack: 'pack', packC: '#7a5a3a' }),
  makeCard({ parka: '#f2b33d', hood: '#d39a2a', skin: SK[2], pack: 'pack', packC: '#3f5f3a' }),
  makeCard({ parka: '#3f8f6a', hood: '#2f7356', skin: SK[3], pack: 'pack', packC: '#7a5a3a' }),
];
const porters = [...Array(9)].map((_, i) => makeCard({ parka: ['#7a5a8a', '#8a4a3a', '#4a6a8a', '#6a7a3a'][i % 4], hood: ['#5e456b', '#6e3a2e', '#3a546e', '#55622e'][i % 4], skin: SK[(i + 1) % 4], pack: 'load', goggles: false }, 2.2));
const hero = makeCard({ parka: '#2a6fd6', hood: '#2a6fd6', skin: '#c98d6b', modern: true, pack: null }, 2.2);
const ALL = [...team, ...porters, hero];
const fxYear = fxCard((c) => { c.font = '900 330px X, sans-serif'; c.textAlign = 'center'; c.lineWidth = 34; c.strokeStyle = INK; c.lineJoin = 'round'; c.strokeText('1953', 400, 520); c.fillStyle = '#ffcf6a'; c.fillText('1953', 400, 520); }, 8, 8);
const fxClock = fxCard((c, a) => { const [h, m] = a.split(':').map(Number); c.translate(400, 400); c.beginPath(); c.arc(0, 0, 330, 0, 7); c.fillStyle = '#fffaf0'; c.fill(); c.lineWidth = 34; c.strokeStyle = INK; c.stroke();
  for (let i = 0; i < 12; i++) { c.save(); c.rotate(i * Math.PI / 6); c.fillStyle = INK; c.fillRect(-8, -300, 16, 50); c.restore(); }
  const a1 = (h % 12 + m / 60) / 12 * Math.PI * 2, a2 = m / 60 * Math.PI * 2; c.lineCap = 'round'; c.lineWidth = 30; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.sin(a1) * 170, -Math.cos(a1) * 170); c.stroke();
  c.lineWidth = 18; c.strokeStyle = '#d9503a'; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.sin(a2) * 260, -Math.cos(a2) * 260); c.stroke(); c.beginPath(); c.arc(0, 0, 26, 0, 7); c.fillStyle = INK; c.fill(); }, 5, 5);
const fxTimer = fxCard((c, v) => { c.translate(400, 400); c.beginPath(); c.arc(0, 0, 330, 0, 7); c.fillStyle = 'rgba(255,250,240,1)'; c.fill(); c.lineWidth = 30; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 290, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v / 60); c.closePath(); c.fillStyle = '#ffcf6a'; c.fill();
  c.font = '900 200px X, sans-serif'; c.textAlign = 'center'; c.fillStyle = INK; c.fillText(Math.round(v) + '', 0, 70); c.font = '900 70px X'; c.fillText('MIN', 0, 170); }, 5, 5);
const fxCheck = fxCard((c) => { c.beginPath(); c.arc(400, 400, 330, 0, 7); c.fillStyle = '#1f9e66'; c.fill(); c.lineWidth = 34; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.moveTo(250, 410); c.lineTo(360, 520); c.lineTo(570, 290); c.lineWidth = 70; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.stroke(); }, 4, 4);
const FX = [fxYear, fxClock, fxTimer, fxCheck];
// blowing snow
const snowPts = (() => { const n = 500, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([hash(i, 1) * 80 - 40, hash(i, 2) * 30, hash(i, 3) * 80 - 40], i * 3); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35 })); p.userData.card = true; scene.add(p); return p; })();

// ---------- light presets ----------
const PRE = {
  day: { az: 235, el: 40, lit: [1.28, 1.25, 1.18], shade: [.5, .52, .64], lift: [.06, .07, .11], top: '#3e7fd2', hor: '#b8d0ec', fogN: 120, fogF: 1300, tint: [1, 1, 1], sun: 0 },
  golden: { az: 200, el: 9, lit: [1.75, 1.25, .85], shade: [.36, .36, .62], lift: [.06, .05, .12], top: '#7d8fc4', hor: '#ffc68a', fogN: 90, fogF: 1100, tint: [1.08, .98, .9], sun: 1, sunCol: '#ffcf9e' },
  dusk: { az: 300, el: 6, lit: [1.3, 1.0, 1.0], shade: [.30, .32, .58], lift: [.05, .05, .14], top: '#1f2f6a', hor: '#c58aa0', fogN: 90, fogF: 1000, tint: [.9, .88, 1], sun: .6, sunCol: '#ffb08a' },
  storm: { az: 235, el: 30, lit: [1.12, 1.14, 1.2], shade: [.6, .62, .72], lift: [.07, .08, .1], top: '#5a6a80', hor: '#c3ccd6', fogN: 150, fogF: 1000, tint: [.92, .94, 1], sun: 0 },
};
function setLight(name) {
  const p = PRE[name]; const az = p.az * Math.PI / 180, el = p.el * Math.PI / 180;
  LIGHT.sun.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)); LIGHT.lit.setRGB(...p.lit); LIGHT.shade.setRGB(...p.shade); LIGHT.lift.setRGB(...p.lift);
  skyU.top.value.set(p.top); skyU.hor.value.set(p.hor); LIGHT.fog.set(p.hor); toonU.uFogN.value = p.fogN; toonU.uFogF.value = p.fogF; cardU.uTint.value.setRGB(...p.tint);
  skyU.sunDir.value.copy(LIGHT.sun); skyU.sunAmt.value = p.sun; skyU.sunCol.value.set(p.sunCol || '#fff'); R.setClearColor(p.hor);
}
// ---------- post: normals/depth pass, ink, dof, grade ----------
const rtC = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
const rtN = new THREE.WebGLRenderTarget(W, H); rtN.depthTexture = new THREE.DepthTexture(W, H); rtN.depthTexture.type = THREE.UnsignedIntType;
const rtI = new THREE.WebGLRenderTarget(W, H);
const nMat = new THREE.ShaderMaterial({ vertexShader: `varying vec3 vN; void main(){ vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec3 vN; void main(){ gl_FragColor=vec4(normalize(vN)*.5+.5,1.); }` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const linD = `float lin(float d){ float z=d*2.-1.; return (2.*cn*cf)/(cf+cn-z*(cf-cn)); }`;
const inkMat = new THREE.ShaderMaterial({ uniforms: { tC: { value: rtC.texture }, tN: { value: rtN.texture }, tD: { value: rtN.depthTexture }, cn: { value: .3 }, cf: { value: 3000 }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, rs: { value: RS }, ink: { value: new THREE.Color('#0b0a0c') }, fogN: toonU.uFogN, fogF: toonU.uFogF },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D tC,tN,tD; uniform float cn,cf,rs,fogN,fogF; uniform vec2 px; uniform vec3 ink; varying vec2 vUv; ${linD}
    void main(){ vec3 col=texture2D(tC,vUv).rgb; vec4 n0=texture2D(tN,vUv); float d0=lin(texture2D(tD,vUv).r);
      if(n0.a<.5 || d0>2500.){ gl_FragColor=vec4(col,1.); return; }
      float w=mix(2.6,1.6,smoothstep(6.,90.,d0))*rs; float e=0.;
      for(int i=0;i<8;i++){ float a=float(i)*0.785398; vec2 o=vec2(cos(a),sin(a))*w*px; vec4 n1=texture2D(tN,vUv+o); float d1=lin(texture2D(tD,vUv+o).r);
        if(n1.a<.5 && d1<d0) continue; // card in front: no world ink
        float dj=(d1-d0)/d0; if(dj>0.012*(1.+d0/400.)) e=max(e,smoothstep(.012,.03,dj));
        if(n1.a>.5){ float nd=dot(n0.xyz*2.-1.,n1.xyz*2.-1.); e=max(e,smoothstep(.82,.7,nd)*.85); } }
      float f=smoothstep(fogN,fogF,d0); e*=1.-f*.75; gl_FragColor=vec4(mix(col,ink,e),1.); }` });
const dofMat = new THREE.ShaderMaterial({ uniforms: { tC: { value: rtI.texture }, tD: { value: rtN.depthTexture }, cn: { value: .3 }, cf: { value: 3000 }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, focus: { value: 10 }, cInf: { value: 0 }, rs: { value: RS }, sat: { value: 1.04 }, vig: { value: .2 }, flash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D tC,tD; uniform float cn,cf,focus,cInf,rs,sat,vig,flash; uniform vec2 px; varying vec2 vUv; ${linD}
    float coc(vec2 uv){ float d=lin(texture2D(tD,uv).r); return cInf*rs*clamp(abs(d-focus)/d,0.,1.); }
    void main(){ vec3 c=texture2D(tC,vUv).rgb; float r=coc(vUv);
      if(r>.6){ vec3 acc=c; float wsum=1.; for(int i=0;i<24;i++){ float fi=float(i); float a=fi*2.39996; float rr=sqrt((fi+.5)/24.)*r; vec2 uv=vUv+vec2(cos(a),sin(a))*rr*px;
          float rs2=coc(uv); float w=smoothstep(rr-1.,rr+1.,rs2+ .5); acc+=texture2D(tC,uv).rgb*w; wsum+=w; } c=acc/wsum; }
      float g=dot(c,vec3(.299,.587,.114)); c=mix(vec3(g),c,sat); c=(c-.5)*1.04+.5;
      vec2 q=vUv-.5; c*=1.-vig*dot(q,q)*1.6; c=mix(c,vec3(1.),flash); gl_FragColor=vec4(clamp(c,0.,1.),1.); }` });
function renderFrame() {
  // color
  R.setRenderTarget(rtC); R.render(scene, cam);
  // normals (cards get alpha 0 via their own flag material)
  const saved = [];
  scene.traverse(o => { if (!o.isMesh && !o.isPoints) return; if (o.userData.sky || o.userData.shadow || o.isPoints) { saved.push([o, o.visible]); o.visible = false; return; }
    saved.push([o, o.material]); if (o.userData.card) { o.material = o.userData.flagMat || (o.userData.flagMat = new THREE.ShaderMaterial({ uniforms: { map: o.material.uniforms.map },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `uniform sampler2D map; varying vec2 vUv; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.); }` })); }
    else o.material = nMat; });
  R.setClearColor(0x000000, 0); R.setRenderTarget(rtN); R.clear(); R.render(scene, cam);
  saved.forEach(([o, v]) => { if (typeof v === 'boolean') o.visible = v; else o.material = v; });
  R.setClearColor(LIGHT.fog, 1);
  quad.material = inkMat; R.setRenderTarget(rtI); R.render(qs, qc);
  quad.material = dofMat; R.setRenderTarget(null); R.render(qs, qc);
}

// ---------- timeline helpers ----------
const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
const lp = (a, b, u) => a + (b - a) * u;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LS = i => S[i].a, LE = i => S[i].a + S[i].d;
const lineAt = t => { let j = 0; S.forEach((s, i) => { if (t >= s.a - 0.05) j = i; }); return j; };
const camAt = (pos, look, fov = 40, roll = 0) => ({ pos, look, fov, roll });
const lerpV = (a, b, u) => a.clone().lerp(b, u);
const near = (u, side = 0, up = 0, back = 0) => { const p = routeAt(u); const t = routeCurve.getTangentAt(Math.min(.999, u)); const x = p.x - t.z * side - t.x * back, z = p.z + t.x * side - t.z * back; return V(x, Math.max(hgt(x, z) + 1.5, p.y) + up, z); };
// shot table: [fromLine, light, fn(t,u,i) -> cam]; actors are posed inside
let kick = 0; const KICK_T = [];
function hideAll() { ALL.forEach(m => { m.visible = false; m.userData.sh.visible = false; }); FX.forEach(f => f.visible = false); snowPts.visible = false; camps.forEach((c, i) => { c.visible = true; c.userData.orb.visible = false; }); }
function placeFx(m, pos, s) { m.visible = s > 0.01; m.position.copy(pos); m.scale.setScalar(Math.max(.001, s)); m.quaternion.copy(cam.quaternion); }
function walkTeam(list, u0, du, t, spacing = .006, side = 0) { list.forEach((m, j) => { const u = u0 + du - j * spacing; const p = near(u, side + (j % 2 ? .6 : -.6)); const ph = t * 7 + j * 1.7; setCard(m, { walk: ph, blink: blinkAt(t, j), face: 'det', arms: j === 0 ? 'axe' : 'down', back: false, t }, V(p.x, hgt(p.x, p.z), p.z)); }); }
const blinkAt = (t, j) => ((t * 30 + j * 37) % 70) < 4;
function shot(t) {
  const i = lineAt(t); const u = Math.max(0, Math.min(1, (t - LS(i)) / S[i].d)); hideAll(); let c; let L = 'day'; let dof = [0, 10]; let campShow = 10;
  if (i === 0) { // hook: aerial orbit, camps pop
    const a = lp(-2.2, -1.5, ss(t / LE(0))); const r = lp(560, 470, ss(t / LE(0))); c = camAt(V(Math.cos(a) * r, lp(260, 230, u), Math.sin(a) * r + 60), V(-40, 95, 60), 42, 0);
    const tn = LS(0) + S[0].d * .55; campShow = t < tn ? 0 : Math.min(10, Math.floor((t - tn) / (S[0].d * .045)) + 1);
    camps.forEach((cp, k) => { cp.userData.orb.visible = k < campShow && k > 0; cp.userData.orb.scale.setScalar(2.4); }); campShow = 10;
  }
  else if (i === 1) { // 1953 storm on the peak, team at base looking up
    L = 'storm'; const b = camps[0].position; const cp0 = V(b.x - 12, 0, b.z + 18).lerp(V(b.x - 10, 0, b.z + 15), ss(u)); cp0.y = hgt(cp0.x, cp0.z) + 1.7; c = camAt(cp0, V(b.x + 60, b.y + 32, b.z - 60), 48, 0.07 * ss(u));
    team.forEach((m, j) => { const p = V(b.x - 7 + j * 1.8, 0, b.z + 9 - j * .9); p.y = hgt(p.x, p.z); setCard(m, { back: true, walk: null, arms: 'down' }, p); });
    placeFx(fxYear, V(b.x + 4, b.y + 9, b.z - 2), ss(Math.min(1, (t - LS(1)) / .35)) * (u < .62 ? 1 : 1 - ss((u - .62) * 4)));
    snowPts.visible = true; snowPts.position.set(0, PEAK - 25, 0); snowPts.rotation.y = t * .8; dof = [9, 9];
  }
  else if (i === 2) { // stopped staring at the top: tilt from peak down to boots
    L = 'storm'; const b = camps[0].position; const ld = team[0]; const p = V(b.x - 3, 0, b.z + 4); p.y = hgt(p.x, p.z);
    const look = lerpV(V(b.x + 60, b.y + 40, b.z - 60), V(p.x, p.y + 0.6, p.z), ss(u * 1.15)); const cp2 = V(p.x - 3, 0, p.z + 5); cp2.y = hgt(cp2.x, cp2.z) + 1.9; c = camAt(cp2, look, 44, -.05 + .05 * ss(u));
    setCard(ld, { back: u < .55, walk: null, face: 'det', blink: blinkAt(t, 0), arms: 'axe' }, p); dof = [12, 6.5];
  }
  else if (i === 3) { // camps one two three pop with kicks, camera rising along the route
    const cp = [camps[1], camps[2], camps[3]]; const k3 = Math.min(2, Math.floor(u * 3)); campShow = 2 + k3;
    const ck = camps[1 + k3]; const uu = u * 3 - k3; const cpos = ck.position.clone().add(V(-11 + uu * 1.5, 0, 4 - uu)); cpos.y = Math.max(hgt(cpos.x, cpos.z) + 2.5, ck.position.y + 2.5); c = camAt(cpos, ck.position.clone().add(V(0, 1.2, 0)), 42, k3 === 1 ? .07 : -.05);
    walkTeam([team[0], team[1]], CAMP_U[1 + k3] - .012, 0, t);
  }
  else if (i === 4) { // one hard day: team walking between camps, side tracking
    campShow = 4; const u0 = .33; walkTeam(team, u0, u * .025, t); const lead = near(u0 + u * .025); c = camAt(near(u0 + u * .025 - .006, 9, 2.5), lead.clone().add(V(0, 1.2, 0)), 38, 0); dof = [10, lead.distanceTo(cam.position) || 9];
  }
  else if (i === 5) { // porters line up the ridge
    campShow = 6; const u0 = .44 + u * .03; porters.forEach((m, j) => { const uu = u0 - j * .007; const p = near(uu, j % 2 ? .5 : -.5); setCard(m, { walk: t * 6.5 + j * 1.3, blink: blinkAt(t, j + 4), face: j % 3 ? 'det' : 'tired', t }, V(p.x, hgt(p.x, p.z), p.z)); });
    const lead = near(u0 - .02); c = camAt(near(u0 + .01, -8, 4), lead.clone().add(V(0, 1, 0)), 44, -.06);
  }
  else if (i === 6) { // camp nine near the summit, dusk wide
    L = 'dusk'; campShow = 10; const c9 = camps[9].position; c = camAt(lerpV(V(c9.x - 30, c9.y + 5, c9.z + 24), V(c9.x - 24, c9.y + 6, c9.z + 19), ss(u)), V(c9.x + 3, c9.y + 6, c9.z - 4), 40, .04);
    camps[9].userData.orb.visible = true; camps[9].userData.orb.scale.setScalar(.6);
  }
  else if (i === 7) { // first pair push, stop near the top
    L = 'storm'; snowPts.visible = true; snowPts.position.copy(routeAt(.97)); snowPts.rotation.y = t; const st = .955 + Math.min(u, .7) * .03; const pr = [team[2], team[3]];
    pr.forEach((m, j) => { const p = near(st - j * .004, j ? .5 : -.5); setCard(m, { walk: u < .7 ? t * 5 + j : null, face: u < .7 ? 'det' : 'tired', blink: blinkAt(t, j), arms: 'axe' }, V(p.x, hgt(p.x, p.z), p.z)); });
    const lead = near(st); c = camAt(near(st - .012, 7, 3), lead.clone().add(V(0, 1.4, 0)), 40, .05); dof = [10, lead.distanceTo(c.pos)];
  }
  else if (i === 8) { // luckily / unluckily: they walk down, camera cranes up to the untouched summit
    L = 'storm'; const pr = [team[2], team[3]]; const st = .975 - u * .02; pr.forEach((m, j) => { const p = near(st + j * .004, j ? .5 : -.5); setCard(m, { walk: t * 5 + j, back: false, face: u < .5 ? 'happy' : 'tired', blink: blinkAt(t, j) }, V(p.x, hgt(p.x, p.z), p.z)); });
    const lead = near(st); const top = V(TOPXZ[0], TOPXZ[2] + .8, TOPXZ[1]); c = camAt(near(.95, 10, 4).lerp(near(.95, 14, 10), ss(u)), lerpV(lead.clone().add(V(0, 1.3, 0)), top, ss((u - .45) * 2.2)), 40, 0);
    dof = u < .5 ? [10, lead.distanceTo(c.pos)] : [0, 10];
  }
  else if (i === 9) { // dawn: Hillary and Tenzing leave camp nine
    L = 'golden'; const c9 = camps[9].position; const pr = [team[0], team[1]]; pr.forEach((m, j) => { const p = near(.925 + u * .006 - j * .003, j ? .6 : -.6); p.y = hgt(p.x, p.z); setCard(m, { walk: u > .25 ? t * 5 + j * 2 : null, face: 'det', blink: blinkAt(t, j), arms: 'axe' }, p); });
    const tl = near(.925 + u * .006); c = camAt(near(.915 + u * .004, 6, 2.2), tl.clone().add(V(0, 1.3, 0)), 42, -.04); dof = [11, 12];
  }
  else if (i === 10) { // summit
    L = 'golden'; const top = V(TOPXZ[0], TOPXZ[2] - 1.2, TOPXZ[1]); const pr = [team[0], team[1]]; const up = u > .55; pr.forEach((m, j) => { const p = top.clone().add(V(-.9 + j * 1.8, 0, .3)); p.y = hgt(p.x, p.z); setCard(m, { walk: null, arms: up ? (j ? 'axeup' : 'up') : 'axe', face: up ? 'happy' : 'det', blink: blinkAt(t, j) }, p); });
    c = camAt(V(top.x - 3.5, top.y + 3.2, top.z + 8).lerp(V(top.x - 2.8, top.y + 2.8, top.z + 6.8), ss(u)), top.clone().add(V(0, 1.2, 0)), 44, up ? .07 : 0);
    placeFx(fxClock, top.clone().add(V(3.5, 4.6, -4)), ss((u - .2) * 4) * .55); paintFx(fxClock, '11:30'); dof = [8, 10];
    if (up) KICK_T.includes(LS(10)) || 0;
  }
  else if (i === 11) { // fifteen minutes: orbit around the summit
    L = 'golden'; const top = V(TOPXZ[0], TOPXZ[2] - 1.2, TOPXZ[1]); const pr = [team[0], team[1]]; pr.forEach((m, j) => { const p = top.clone().add(V(-.9 + j * 1.8, 0, .3)); p.y = hgt(p.x, p.z); setCard(m, { walk: null, arms: j ? 'axeup' : 'wave', face: 'happy', blink: blinkAt(t, j), t }, p); });
    const a = lp(1.9, 1.1, ss(u)); c = camAt(V(top.x + Math.cos(a) * 14, top.y + 4, top.z + Math.sin(a) * 14), top.clone().add(V(0, 1, 0)), 40, 0);
    placeFx(fxTimer, top.clone().add(V(0, 4.2, 0)), ss(u * 5) * .5); paintFx(fxTimer, Math.round(lp(0, 15, ss(u))));
  }
  else if (i === 12) { // nobody climbs in one go: big pull back, camps glow one by one
    L = 'golden'; const a = lp(-1.3, -1.9, ss(u)); const r = lp(120, 600, ss(Math.min(1, u * 1.3))); c = camAt(V(Math.cos(a) * r - 40, lp(150, 300, ss(u)), Math.sin(a) * r + 80), V(-60, lp(200, 90, ss(u)), 70), 42, 0);
    const n = Math.floor(u * 12); camps.forEach((cp, k) => { cp.userData.orb.visible = k <= n && k > 0; cp.userData.orb.scale.setScalar(lp(1, 3, ss(u))); });
  }
  else if (i === 13) { // your goal: modern hero at base camp, phone
    L = 'golden'; const b = camps[0].position; const p = V(b.x - 8, 0, b.z + 11); p.y = hgt(p.x, p.z);
    setCard(hero, { walk: null, arms: u < .5 ? 'phone' : 'point', face: u < .5 ? 'n' : 'happy', blink: blinkAt(t, 3) }, p);
    c = camAt(V(p.x - 4, p.y + 1.6, p.z + 6).lerp(V(p.x - 3.4, p.y + 1.5, p.z + 5), ss(u)), p.clone().add(V(4, 1.6 + u * 2, -4)), 42, 0); dof = [10, 7.5];
    camps.forEach((cp, k) => { cp.userData.orb.visible = k > 1; cp.userData.orb.scale.setScalar(3); });
  }
  else { L = 'golden'; c = camAt(V(-500, 230, 300), V(0, 100, 0), 40, 0); }
  camps.forEach((cp, k) => { cp.visible = (k < campShow || k === 0) && !(k === 9 && (i === 10 || i === 11)); if (k > 0 && i === 3) { const pop = Math.max(0, Math.min(1, (u * 3 - (k - 1)) * 4)); if (k <= 3) cp.scale.setScalar(Math.max(.001, ss(pop))); } else cp.scale.setScalar(1); });
  camps.forEach((cp, k) => { const f = cp.userData.flag; f.rotation.y = Math.sin(t * 6 + k) * .25; });
  setLight(L);
  // kicks on Camp One/Two/Three words and summit
  let kk = 0; const kt = [LS(3), LS(3) + S[3].d / 3, LS(3) + 2 * S[3].d / 3, LS(10) + S[10].d * .55]; kt.forEach(x => { const f = (t - x) * 30; if (f >= 0 && f < 7) kk = (f % 2 ? -1 : 1) * (1 - f / 7); });
  { const gy = hgt(c.pos.x, c.pos.z) + 1.3; if (c.pos.y < gy) c.pos.y = gy; }
  window.THICK.visible = (i === 0 || i === 12); window.TUBE.visible = !(i === 8 || i === 10 || i === 11);
  cam.position.copy(c.pos); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.lookAt(c.look); cam.rotateZ(c.roll + kk * .02); cam.translateY(kk * .08);
  // creep push-in (FOV) so holds never freeze
  cam.fov = c.fov * (1 - 0.06 * u); cam.updateProjectionMatrix();
  // re-face cards after the final camera move
  ALL.forEach(m => { if (m.visible) { const d = new THREE.Vector3().subVectors(cam.position, m.position); m.rotation.y = Math.atan2(d.x, d.z); } });
  FX.forEach(f => f.visible && f.quaternion.copy(cam.quaternion));
  dofMat.uniforms.cInf.value = dof[0]; dofMat.uniforms.focus.value = dof[1];
  const fl = (t - LE(0)) * 30; dofMat.uniforms.flash.value = fl > -2 && fl < 5 ? (1 - Math.abs(fl) / 5) * .8 : 0;
}
window.render = t => { shot(t); renderFrame(); if (window.caption) { caption(t); endcard(t, 14); } };
await document.fonts.load('900 100px X'); window.__ready = true;
