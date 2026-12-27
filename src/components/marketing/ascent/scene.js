// Arovenna landing page: the 3D environment: a real alpine environment behind the whole page.
// Terrain is built from public elevation data (an alpine massif and the ranges around it), lit by a shadow-casting
// moon or sun with physically based materials. Scroll gives a story position t (0..1); everything is a pure function
// of t, the theme blend and a slow clock for drifting cloud, so scrolling back up replays the journey in reverse.
import * as THREE from "three";

export async function startScene(canvas, assets) {

const PHONE = matchMedia("(max-width: 700px)").matches;
// The landscape sits behind softened, veiled interface, so it is drawn at a modest resolution: at most 1.5x on
// desktop and 1.25x on phones, and lower still (down to 0.75x) on a device that can't keep up, measured live.
// High-density screens skip multisampling, which costs the most there and shows the least.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !PHONE && devicePixelRatio < 1.5, powerPreference: "high-performance" });
const MAX_PR = window.__REC ? 1 : Math.min(devicePixelRatio, PHONE ? 1.25 : 1.5), MIN_PR = Math.min(MAX_PR, .75);
let pr = MAX_PR; renderer.setPixelRatio(pr);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(PHONE ? 54 : 38, 1, 4, 60000);

// ---------------------------------------------------------------- elevation (1 world unit = 2 m; y = (metres - 1500) / 2)
async function loadDEM(url) {
  const img = new Image(); img.src = url; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, img.width, img.height).data, N = img.width, H = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) H[i] = ((d[i * 4] << 8) | d[i * 4 + 1]) / 10;
  return { H, N };
}
const [NEAR, FAR] = await Promise.all([loadDEM(assets + "dem-near.png"), loadDEM(assets + "dem-far.png")]);
NEAR.half = 512 * 13.27 / 2; FAR.half = 384 * 53.08 / 2;   // half extents in world units
function grid(G, x, z) {
  const u = (x / G.half * .5 + .5) * (G.N - 1), v = (z / G.half * .5 + .5) * (G.N - 1);
  const i = Math.min(G.N - 2, Math.max(0, Math.floor(u))), j = Math.min(G.N - 2, Math.max(0, Math.floor(v)));
  const fu = Math.min(1, Math.max(0, u - i)), fv = Math.min(1, Math.max(0, v - j)), H = G.H, N = G.N;
  const a = H[j * N + i], b = H[j * N + i + 1], c = H[(j + 1) * N + i], d = H[(j + 1) * N + i + 1];
  return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
}
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function ridged(x, y, o) { let s = 0, a = .5, f = 1, n = 0; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(vnoise(x * f + i * 17, y * f - i * 9) * 2 - 1); s += v * v * a; n += a; a *= .5; f *= 2.1; } return s / n; }
function metres(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z)), edge = NEAR.half - 350;
  const far = grid(FAR, x, z);
  if (e >= NEAR.half) return far;
  const near = grid(NEAR, x, z), k = Math.min(1, Math.max(0, (e - edge) / 350));
  return near + (far - near) * k;
}
const EX = 1.25;   // a little vertical drama, as a long lens gives
function height(x, z) {
  const m = metres(x, z), y = (m - 1500) / 2 * EX;
  // sub-grid detail on the steep ground: crags, buttresses and gullies that the survey grid is too coarse to hold
  const d = 14, gx = metres(x + d, z) - metres(x - d, z), gz = metres(x, z + d) - metres(x, z - d);
  const steep = Math.min(1, Math.max(0, (Math.hypot(gx, gz) / (4 * d) - .35) / .6));
  const hi = Math.min(1, Math.max(0, (y - 200) / 600));
  return y + (26 * (ridged(x / 110, z / 110, 4) - .42) + 12 * (ridged(x / 38, z / 38, 3) - .42)) * steep * hi + 4 * (ridged(x / 70, z / 70, 2) - .45) * hi;
}
const SUMMIT_Y = height(0, 0);

const U = {
  uMoonDir: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uDawn: { value: 0 }, uTheme: { value: 0 }, uTime: { value: 0 },
  uLamp: { value: new THREE.Vector3() }, uLampOn: { value: 1 }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
  uVeil: { value: 0 }, uLightDir: { value: new THREE.Vector3() }, uMoonTex: { value: null },
};
const GLSL_COMMON = /* glsl */`
uniform vec3 uMoonDir; uniform vec3 uCam; uniform float uDawn; uniform float uTheme; uniform float uTime; uniform vec3 uLightDir;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=vn(p)*a; p=p*2.03+vec2(17.3,-9.1); a*=.5; } return s; }
// The two skies. Night: deep emerald, lifted enough that the range stays readable. Day: warm ivory to pale gold.
vec3 skyCol(vec3 d){
  float e = clamp(d.y, -0.1, 1.0);
  vec3 nTop = mix(vec3(.035,.085,.068), vec3(.16,.27,.25), uDawn), nMid = mix(vec3(.075,.165,.13), vec3(.42,.47,.40), uDawn), nLow = mix(vec3(.15,.26,.2), vec3(.86,.72,.52), uDawn);
  vec3 dTop = mix(vec3(.58,.66,.67), vec3(.64,.66,.62), uDawn), dMid = mix(vec3(.82,.81,.72), vec3(.86,.78,.64), uDawn), dLow = mix(vec3(.93,.88,.74), vec3(.96,.82,.60), uDawn);
  vec3 top = mix(nTop, dTop, uTheme), mid = mix(nMid, dMid, uTheme), low = mix(nLow, dLow, uTheme);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.18, e)); c = mix(c, top, smoothstep(0.18, 0.8, e));
  float m = max(dot(normalize(d), uMoonDir), 0.);
  c += mix(vec3(.62,.66,.55) * (pow(m, 120.) * .3 + pow(m, 16.) * .07 + pow(m, 4.) * .03) * (1. - .5*uDawn), vec3(1.,.88,.66) * (pow(m, 8.) * .04 + pow(m, 2.) * .03), uTheme);
  return c;
}
float grain(){ return (h21(gl_FragCoord.xy + fract(uTime*.37)) - .5) * 2.4/255.; }
`;

// ---------------------------------------------------------------- lights
const key = new THREE.DirectionalLight(0xffffff, 2); key.castShadow = true;
key.shadow.mapSize.set(PHONE ? 1536 : 2048, PHONE ? 1536 : 2048);
Object.assign(key.shadow.camera, { left: -2300, right: 2300, top: 2300, bottom: -2300, near: 100, far: 9000 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 3;
const LIGHT_DIR = new THREE.Vector3(Math.cos(-1.5) * .85, 0.4, Math.sin(-1.5) * .85).normalize();
key.position.copy(LIGHT_DIR).multiplyScalar(4500).add(new THREE.Vector3(0, SUMMIT_Y * .5, 0)); key.target.position.set(0, SUMMIT_Y * .4, 0);
scene.add(key, key.target);
const hemi = new THREE.HemisphereLight(0x1d3b30, 0x050a08, 1); scene.add(hemi);

// ---------------------------------------------------------------- terrain material (physically based, with procedural rock, scree, snow, forest)
// photo-scanned surface detail (Poly Haven, CC0): cliff strata, cracked rock, snow, alpine meadow with stones
const TL = new THREE.TextureLoader();
async function tex(url, srgb) { const t = await TL.loadAsync(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }
const TEX = Object.fromEntries(await Promise.all([
  ["tLum", "tex-lum.jpg"], ["tCliffN", "tex-cliff-n.jpg"], ["tRockN", "tex-rock-n.jpg"], ["tMeadow", "tex-meadow.jpg", true],
].map(async ([k, f, s]) => [k, await tex(assets + f, s)])));
for (const [k, t] of Object.entries(TEX)) U[k] = { value: t };

// terrain material: physically based, triplanar-mapped scans blended by altitude, slope and exposure
function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = "attribute float aAO; varying float vAO; varying vec3 vW; varying vec3 vNw;\n" + sh.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n vW = (modelMatrix * vec4(transformed,1.)).xyz; vNw = normalize(mat3(modelMatrix) * objectNormal); vAO = aAO;");
    sh.fragmentShader = GLSL_COMMON + `
      uniform sampler2D tLum, tCliffN, tRockN, tMeadow; uniform vec3 uLamp; uniform float uLampOn;
      varying float vAO; varying vec3 vW; varying vec3 vNw;
      vec3 TW; float camD;
      // triplanar sample; strata run horizontally on both vertical projections
      vec4 tri(sampler2D t, float s){ return texture2D(t, vW.zy/s)*TW.x + texture2D(t, vW.xz/s)*TW.y + texture2D(t, vW.xy/s)*TW.z; }
      vec4 tri2(sampler2D t, float s){ return mix(tri(t, s), tri(t, s*4.3), .45); }   // two scales break up tiling
      vec3 triN(sampler2D t, float s){
        vec3 a = texture2D(t, vW.zy/s).xyz*2.-1., b = texture2D(t, vW.xz/s).xyz*2.-1., c = texture2D(t, vW.xy/s).xyz*2.-1.;
        return vec3(0., a.y, a.x)*TW.x + vec3(b.x, 0., b.y)*TW.y + vec3(c.x, c.y, 0.)*TW.z;
      }
    ` + sh.fragmentShader
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
        vec3 Nw = normalize(vNw); float slope = 1. - Nw.y; camD = length(uCam - vW);
        TW = pow(abs(Nw), vec3(5.)); TW /= TW.x + TW.y + TW.z;
        float hm = vW.y*2./1.25 + 1500.;                                     // metres above sea level
        float n1 = fbm(vW.xz/140.), n2 = fbm(vW.xz/37. + 4.);
        float lodFar = smoothstep(2500., 7000., camD);
        vec4 L1 = tri2(tLum, 70.), L2 = tri(tLum, 18.);
        float cl = mix(L1.r, .5, lodFar*.5), rk = mix(L2.g*.6 + L1.g*.4, .5, lodFar*.5);
        // rock: grey gneiss and darker amphibolite bands, warm oxidised patches; the scan gives the strata and cracks
        vec3 rockA = mix(vec3(.36,.35,.33), vec3(.46,.43,.39), n2), rockB = vec3(.25,.25,.24);
        vec3 rock = mix(rockA, rockB, smoothstep(.5, .75, n1 + (L1.r-.5)*.3));
        rock = mix(rock, vec3(.46,.37,.28), smoothstep(.62, .8, fbm(vW.xz/60. + 9.))*.35);
        float cliff = smoothstep(.38, .62, slope + (cl-.5)*.15);
        vec3 alb = rock * mix(.55 + .95*rk, .5 + 1.0*cl, cliff);
        // scree fans and talus below the cliffs
        float scree = (1.-cliff) * smoothstep(.18, .32, slope) * smoothstep(.45, .6, n2 + .1);
        alb = mix(alb, vec3(.47,.45,.42) * (.7 + .6*rk), scree*.6);
        // alpine meadow and forest low down, from a scanned meadow, thinning with height
        vec3 meadow = texture2D(tMeadow, vW.xz/90.).rgb * .55 + texture2D(tMeadow, vW.xz/23.).rgb * .45;
        meadow = mix(meadow, vec3(dot(meadow, vec3(.33))), .25) * .85;
        float veg = (1. - smoothstep(2100., 2650., hm + n1*300.)) * (1. - cliff*.9);
        float trees = (1. - smoothstep(1650., 2150., hm + n1*250.)) * smoothstep(.35, .6, n2 + .1) * (1.-cliff);
        alb = mix(alb, mix(meadow, vec3(.06,.11,.08) * (.7 + .6*rk), trees), veg);
        // snow: holds on gentle slopes and in hollows, wind-scoured on ridges, thin on steep faces, with a soft edge
        float hollow = clamp((vAO - .5) * 2., -1., 1.);
        float snowLine = 3050. + (n1 - .5)*500. - hollow*220.;
        float gully = fbm(vec2(vW.x/17. + vW.z/23., vW.y/55.))*.5 + fbm(vec2(vW.z/17. - vW.x/23., vW.y/55. + 5.))*.5;              // couloirs and ribs run downslope
        float snow = smoothstep(snowLine, snowLine + 350., hm) * smoothstep(.36, .2, slope + (gully-.5)*.22 + (rk-.5)*.08 - hollow*.12);
        snow = max(snow, smoothstep(3900., 4250., hm) * smoothstep(.5, .32, slope + (gully-.5)*.25 + (cl-.5)*.15) * .9);
        snow = max(snow, smoothstep(2900., 3300., hm) * smoothstep(.58, .66, gully - hollow*.2) * smoothstep(.75, .45, slope) * .85);   // snow-filled couloirs on steeper faces
        snow *= smoothstep(.0, .25, snow + (L2.b - .5) * .4);                    // broken edge where rock pokes through
        alb = mix(alb, vec3(.92,.93,.95) * (.94 + .1*(L2.b-.5)), snow);
        diffuseColor.rgb = pow(clamp(alb, 0., 1.), vec3(2.2));
        float vSnow = snow, vCliff = cliff;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(.92, .55, vSnow);`)
      .replace("#include <normal_fragment_maps>", /* glsl */`#include <normal_fragment_maps>
        { float near = 1. - smoothstep(1200., 6000., camD);
          vec3 pn = triN(tCliffN, 70.) * vCliff + triN(tRockN, 18.) * (1. - vCliff) * .8;
          pn += vec3(.5 - fbm(vW.xz/26.), 0., .5 - fbm(vW.zx/24.)) * .5;              // larger undulations the grid misses
          pn *= mix(1., .25, vSnow) * (.35 + .65*near) * 1.1;
          normal = normalize(normal + (viewMatrix * vec4(pn, 0.)).xyz); }`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        { float ao = clamp(.35 + .9*vAO, 0., 1.); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .45); }`)
      .replace("#include <fog_fragment>", /* glsl */`
        { vec3 dir = normalize(vW - uCam); float dist = camD;
          float lamp = length(vW - uLamp); gl_FragColor.rgb += vec3(1.,.83,.55) * exp(-lamp*lamp/(30.*30.)) * .45 * uLampOn * (1.-uTheme*.7);
          // aerial perspective: distance and height dependent, tinted by the sky toward the light
          float hF = exp(-max(vW.y + 200., 0.) / 1400.);
          float fog = 1. - exp(-pow(dist / mix(9000., 12500., uTheme), 1.3) * (.6 + .55*hF));
          fog = max(fog, (1. - smoothstep(-80., 260., vW.y)) * .3 * (1. - exp(-dist/1800.)));   // valley haze
          vec3 fc = skyCol(dir) * mix(1.0, .97, uTheme);
          fc += mix(vec3(.25,.26,.2), vec3(.35,.26,.12), uTheme) * pow(max(dot(dir, normalize(uLightDir)), 0.), 6.) * .25;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, fog); gl_FragColor.rgb += grain(); }`);
  };
  return m;
}
// ambient occlusion baked per vertex from the elevation: hollows and gullies darker, crests open to the sky
function bakeAO(g) {
  const p = g.attributes.position, ao = new Float32Array(p.count);
  const R1 = 40, R2 = 160, dirs = 8;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i); let occ = 0;
    for (let k = 0; k < dirs; k++) {
      const a = k / dirs * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const h1 = (metres(x + c * R1, z + s * R1) - 1500) / 2 * EX, h2 = (metres(x + c * R2, z + s * R2) - 1500) / 2 * EX;
      occ += Math.max(0, Math.atan2(h1 - y, R1)) * .6 + Math.max(0, Math.atan2(h2 - y, R2)) * .4;
    }
    ao[i] = Math.max(0, 1 - occ / dirs * 1.6);
  }
  g.setAttribute("aAO", new THREE.BufferAttribute(ao, 1));
}
function terrainMesh(half, res, drop, mask) {
  const g = new THREE.PlaneGeometry(half * 2, half * 2, res, res); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); let y = height(x, z);
    if (mask && Math.max(Math.abs(x), Math.abs(z)) < NEAR.half - 60) y -= drop; p.setY(i, y); }
  g.computeVertexNormals(); bakeAO(g); return new THREE.Mesh(g, terrainMaterial());
}
const nearMesh = terrainMesh(NEAR.half, PHONE ? 320 : 480, 0, false); nearMesh.castShadow = nearMesh.receiveShadow = true; scene.add(nearMesh);
const farMesh = terrainMesh(FAR.half, PHONE ? 160 : 220, 30, true); scene.add(farMesh);

// a horizon of further ranges, so the land never simply ends
function ring(radius, amp, base, seed, fogK) {
  const n = 900, g = new THREE.BufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    const h = base + amp * Math.pow(ridged(Math.cos(a) * 7 + seed, Math.sin(a) * 7 - seed, 7), 1.4);
    pos.push(x, -900, z, x, h, z); if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uFog: { value: fogK } }, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: GLSL_COMMON + `varying vec3 vW; uniform float uFog; void main(){
      vec3 d = normalize(vW-uCam); vec3 base = mix(vec3(.06,.12,.1), vec3(.62,.64,.62), uTheme);
      vec3 c = mix(base, skyCol(d), uFog); c = mix(c, skyCol(d)*1.03, (1.-smoothstep(-200., 500., vW.y))*.6); gl_FragColor=vec4(c+grain(),1.); }` }));
}
scene.add(ring(13000, 900, -100, 3.1, .62), ring(17000, 1200, -300, 7.7, .76));

// ---------------------------------------------------------------- sky: gradient, stars, a real lunar surface or the sun, cloud passing in front
const moonTex = await new THREE.TextureLoader().loadAsync(assets + "moon.jpg"); moonTex.colorSpace = THREE.NoColorSpace; U.uMoonTex.value = moonTex;
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: U, depthWrite: false, depthTest: false,
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy, 1., 1.); }`,
  fragmentShader: GLSL_COMMON + /* glsl */`
  varying vec2 vUv; uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform float uVeil; uniform sampler2D uMoonTex;
  // domain-warped cloud density on a high layer: rounded cumulus heaps with wispy edges, not stripes
  float cden(vec2 p){
    vec2 w = vec2(fbm(p*.6 + vec2(3.1, 7.7)), fbm(p*.6 + vec2(-5.2, 1.3))) - .5;
    p += w * 1.6;
    float n = fbm(p) * .65 + fbm(p*2.7 + 11.) * .25 + fbm(p*7.3 - 4.) * .1;
    return n;
  }
  void main(){
    vec4 v = uInvProj * vec4(vUv*2.-1., 1., 1.); v /= v.w;
    vec3 d = normalize((uCamWorld * vec4(v.xyz, 0.)).xyz);
    vec3 c = skyCol(d);
    // stars, night only
    vec3 sc = floor(d*260.); vec2 sp = sc.xy + sc.z*7.13;
    c += vec3(.94,.92,.84) * step(.993, h21(sp)) * smoothstep(.17, .04, length(fract(d*260.)-.5)) * smoothstep(.0, .25, d.y) * (1.-uDawn) * (1.-uTheme) * (.25 + .6*h21(sp+3.));

    // ---- the celestial body, fixed to the frame
    vec3 right = normalize(cross(uMoonDir, vec3(0,1,0))), up = cross(right, uMoonDir);
    float R = .038; vec2 q = vec2(dot(d, right), dot(d, up)) / R; float rr = length(q);
    float ang = acos(clamp(dot(d, uMoonDir), -1., 1.)), outA = max(ang - R, 0.);
    float mu = sqrt(max(1. - rr*rr, 0.));
    // moon: the lunar surface on a sphere, lit a little from the side, with a restrained halo
    vec3 n = vec3(q, mu);
    vec2 muv = vec2(.5 + atan(n.x, n.z) / 6.2832, .5 + asin(clamp(n.y, -1., 1.)) / 3.1416);
    float alb = texture2D(uMoonTex, muv).r;
    float lit = max(dot(n, normalize(vec3(-.35, .18, .92))), 0.);
    vec3 moon = mix(vec3(.84,.85,.84), vec3(1.,.96,.87), smoothstep(.3,.75,alb)) * (.62 + .55*alb) * (.3 + .85*pow(lit, .6));
    float mDisc = smoothstep(1., .985, rr);
    float halo = exp(-outA/.01) * .1 + exp(-outA/.05) * .03;
    vec3 night = c + vec3(.8,.82,.74) * halo * (1.-.7*uDawn);
    night = mix(night, moon, mDisc * (1. - .85*smoothstep(.4, .75, uDawn)));
    // sun: a clean disc with limb darkening and faint surface mottling, a tight aureole and soft forward scattering
    float sDisc = smoothstep(1., .975, rr);
    float limb = pow(mu, .45);
    float gran = (fbm(q*7.5 + 3.) - .5) * .06 + (fbm(q*19.) - .5) * .03;
    vec3 sun = mix(vec3(.98,.80,.52), vec3(1.,.985,.95), limb) * (.97 + gran * mu);
    vec3 day = c + vec3(1.,.86,.62) * (exp(-outA/.005) * .07 + exp(-outA/.035) * .05 + exp(-outA/.25) * .05);
    day = mix(day, sun, sDisc);
    c = mix(night, day, uTheme);

    // ---- clouds: a layer of heaped cloud over the range, lit from the moon or sun, thinning toward the horizon
    float drift = uTime * .004;
    if (d.y > -.02) {
      float el = max(d.y, .02);
      vec2 p = d.xz / (el + .12) * 1.7 + vec2(drift * 6., drift * 2.5);
      float cov = .57;                                                                       // fewer, softer clouds: open sky
      float den = cden(p);
      float a = smoothstep(cov, cov + .3, den);
      // light: denser toward the body means a darker base; edges facing it glow
      vec2 toL = normalize(uMoonDir.xz + 1e-4) * .18;
      float shadowed = smoothstep(cov, cov + .35, cden(p + toL));
      float sunSide = pow(max(dot(d, uMoonDir), 0.), 6.);
      vec3 cTop = mix(mix(vec3(.30,.40,.36), vec3(.92,.80,.64), uDawn), mix(vec3(1.,.98,.94), vec3(1.,.9,.76), uDawn), uTheme);
      vec3 cBase = mix(mix(vec3(.07,.13,.11), vec3(.42,.36,.32), uDawn), mix(vec3(.70,.70,.68), vec3(.72,.62,.54), uDawn), uTheme);
      vec3 cc = mix(cTop, cBase, shadowed * .85);
      cc += mix(vec3(.55,.56,.48), vec3(1.,.86,.62), uTheme) * (1. - a) * sunSide * .7;    // silver lining on thin edges near the light
      float far = smoothstep(.0, .22, d.y);
      cc = mix(skyCol(d) * 1.02, cc, far * .8 + .2);                                        // aerial perspective
      a *= smoothstep(-.02, .06, d.y) * (1. - smoothstep(.55, .95, d.y)) * .55;
      a *= mix(1., .3, smoothstep(1.4, .9, rr));                                           // thin cloud over the body lets it shine through
      cc = mix(cc, mix(vec3(.78,.8,.72), vec3(1.,.95,.84), uTheme), exp(-outA/.07) * .85);  // forward scattering: cloud near the light glows                                                      // keep the body itself mostly clear
      c = mix(c, cc, a);
    }
    // a faint veil of high cirrus that slides across the body as the page begins
    float streak = smoothstep(.55, .85, fbm(vec2(q.x*.25 + drift*28., q.y*1.3))) * exp(-pow(rr/2.6, 2.)) * uVeil * .25;
    c = mix(c, mix(vec3(.6,.64,.58), vec3(1.,.97,.9), uTheme), streak);
    gl_FragColor = vec4(c + grain(), 1.);
  }`,
}));
sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

// cloud decks: valley fog, a broken mid deck the camera rises through, the sea of cloud at the summit
const decks = []; // a deck with no cloud showing is not drawn at all
function deck(y, scale, cov, key) {
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uA: { value: 0 }, uCov: { value: cov }, uSc: { value: scale } }, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: GLSL_COMMON + `varying vec3 vW; uniform float uA; uniform float uCov; uniform float uSc; void main(){
      vec2 p = vW.xz/uSc + vec2(uTime*.004, uTime*.002);
      float n = fbm(p) * .62 + fbm(p*3.1 + 7.) * .26 + fbm(p*9.) * .12;
      float a = smoothstep(uCov, uCov + .28, n) * uA;
      float dist = length(vW-uCam); a *= (1. - smoothstep(12000., 19000., dist)) * smoothstep(30., 300., abs(uCam.y - vW.y) + dist*.04);
      vec3 d = normalize(vW-uCam);
      float lit = .65 + .55*smoothstep(.3,.9,n);
      vec3 c = mix(mix(vec3(.12,.21,.17), vec3(.82,.76,.66), uDawn), mix(vec3(.93,.92,.88), vec3(1.,.9,.78), uDawn), uTheme) * lit;
      c += mix(vec3(.4,.4,.3), vec3(.3,.22,.1), uTheme) * pow(max(dot(normalize(vec3(d.x,0.,d.z)), normalize(vec3(uMoonDir.x,0.,uMoonDir.z))),0.), 5.) * .25;
      c = mix(c, skyCol(d), 1.-exp(-dist/12000.));
      gl_FragColor = vec4(c + grain(), a); }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000, 1, 1).rotateX(-Math.PI / 2), m); mesh.position.y = y; scene.add(mesh);
  U[key] = m.uniforms.uA; decks.push([mesh, m.uniforms.uA]);
}
deck(120, 600, .47, "uMistA");
deck(820, 1300, .52, "uMidA");
deck(1180, 1100, .36, "uSeaA2");

// ---------------------------------------------------------------- the trail, cut into the slope
const TURNS = 1.4, TH0 = 0.45;
function trailPoint(s) {
  const th = TH0 + s * Math.PI * 2 * TURNS, r = 1450 * Math.pow(1 - s, 0.9) + 15;
  const x = Math.cos(th) * r, z = Math.sin(th) * r; return new THREE.Vector3(x, height(x, z), z);
}
const TN = 1200, tPts = []; for (let i = 0; i <= TN; i++) tPts.push(trailPoint(i / TN));
function ribbon(W, lift, frag) {
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= TN; i++) {
    const p = tPts[i], q = tPts[Math.min(i + 1, TN)], dir = new THREE.Vector3().subVectors(q, p).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const k of [-1, 1]) { const x = p.x + side.x * W * k, z = p.z + side.z * W * k; pos.push(x, Math.max(height(x, z), p.y - 2) + lift, z); uvs.push(i / TN, k * .5 + .5); }
    if (i < TN) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uProg: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: GLSL_COMMON + frag });
  scene.add(new THREE.Mesh(g, m)); return m.uniforms.uProg;
}
ribbon(5, 1, `varying vec2 vUv; varying vec3 vW; uniform float uProg; void main(){
  float e = vUv.y*2.-1., dist = length(vW-uCam);
  float a = smoothstep(1., .5, abs(e)) * .25 * smoothstep(40., 260., dist) * exp(-dist/5500.);
  vec3 c = mix(vec3(.0,.02,.015), vec3(.25,.22,.18), uTheme) + mix(vec3(.45,.43,.36), vec3(.4,.34,.24), uTheme) * smoothstep(.55,.85,e) * smoothstep(1.,.85,e);
  gl_FragColor = vec4(c, a); }`);
const trailProg = ribbon(1.6, 2.2, `varying vec2 vUv; varying vec3 vW; uniform float uProg; void main(){
  float edge = 1. - abs(vUv.y*2.-1.), walked = step(vUv.x, uProg);
  float ahead = (1.-walked) * step(.7, fract(vUv.x*${(TN / 1.1).toFixed(1)})) * .3;
  vec3 c = mix(vec3(.96,.86,.64), vec3(.62,.47,.2), uTheme);
  float dist = length(vW-uCam), a = (walked*.95 + ahead) * smoothstep(0., .45, edge) * exp(-dist/7000.) * smoothstep(50., 380., dist);
  gl_FragColor = vec4(c, a); }`);

// ---------------------------------------------------------------- camera: one path through the whole page
const SUM = new THREE.Vector3(0, SUMMIT_Y, 0), radial = p => new THREE.Vector3(p.x, 0, p.z).normalize();
function aim(pos, point, ndcX, ndcY = 0) {
  const d = new THREE.Vector3().subVectors(point, pos), dist = d.length(); d.normalize();
  const right = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, d).normalize();
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), th = tv * (innerWidth / innerHeight);
  return new THREE.Vector3().copy(point).addScaledVector(right, -th * ndcX * dist).addScaledVector(up, -tv * ndcY * dist);
}
const clear = (p, m = 90) => { p.y = Math.max(p.y, height(p.x, p.z) + m); return p; };
function stage(s, dist, lift, ndcX, ndcY, side = 0) {
  const P = trailPoint(s), back = trailPoint(Math.max(0, s - 0.05));
  const out = radial(P), tang = new THREE.Vector3().subVectors(P, back).setY(0).normalize();
  const pos = clear(new THREE.Vector3().copy(back).addScaledVector(out, dist).addScaledVector(tang, side).add(new THREE.Vector3(0, P.y + lift - back.y, 0)).setY(P.y + lift), 140);
  const target = new THREE.Vector3().copy(trailPoint(Math.min(1, s + 0.04))).lerp(SUM, 0.15 + 0.25 * s);
  return [pos, aim(pos, target, ndcX, ndcY)];
}
let posCurve, lookCurve, kt, MOON_NDC;
function buildPath() {
  const phone = innerWidth < 700;
  MOON_NDC = phone ? new THREE.Vector2(0.1, 0.64) : new THREE.Vector2(0.62, 0.58);
  const sideX = phone ? 0 : 0.5, ny = phone ? 0.2 : -0.28;
  const keys = [], ang0 = TH0 - 0.25;
  const p0 = clear(new THREE.Vector3(Math.cos(ang0) * 3250, SUMMIT_Y * .6, Math.sin(ang0) * 3250), 320);
  keys.push([0.0, p0, aim(p0, SUM, MOON_NDC.x, MOON_NDC.y - (phone ? .22 : .34))]);
  const p1 = clear(new THREE.Vector3(Math.cos(ang0 + .12) * 2500, SUMMIT_Y * .55, Math.sin(ang0 + .12) * 2500), 240);
  keys.push([0.05, p1, aim(p1, SUM, MOON_NDC.x * .85, MOON_NDC.y - .42)]);
  const st = [ // [t, s, dist, lift, ndcX, ndcY, side]: each product section is another stage of the climb
    [0.12, 0.05, 700, 260, sideX, ny, 0], [0.2, 0.15, 820, 320, sideX * .9, ny, 140],
    [0.28, 0.26, 950, 420, -sideX * .15, ny + .06, -240], [0.36, 0.37, 760, 300, sideX, ny, 0],
    [0.45, 0.48, 1000, 480, -sideX * .1, ny + .1, -280], [0.54, 0.58, 720, 280, sideX, ny, 0],
    [0.62, 0.68, 820, 340, sideX * .9, ny, 150], [0.7, 0.78, 700, 300, sideX, ny + .05, 0],
  ];
  for (const [t, s, d, l, x, y, sd] of st) { const [p, lk] = stage(s, d * (phone ? 1.15 : 1), l, x, y, sd); keys.push([t, p, lk]); }
  const Pend = trailPoint(0.97), outE = radial(Pend);
  const p8 = clear(new THREE.Vector3().copy(Pend).addScaledVector(outE, 1900).setY(SUMMIT_Y + 120), 200);
  keys.push([0.79, p8, aim(p8, SUM, phone ? 0 : sideX * .9, phone ? -.3 : -.12)]);
  keys.push([0.88, new THREE.Vector3().copy(Pend).addScaledVector(outE, 800).setY(SUMMIT_Y + 380), SUM.clone().add(new THREE.Vector3(0, 220, 0))]);
  keys.push([0.94, new THREE.Vector3().copy(outE).multiplyScalar(-180).setY(SUMMIT_Y + 420), new THREE.Vector3().copy(outE).multiplyScalar(-4000).setY(SUMMIT_Y + 500)]);
  keys.push([1.0, new THREE.Vector3().copy(outE).multiplyScalar(-560).setY(SUMMIT_Y + 480), new THREE.Vector3().copy(outE).multiplyScalar(-4400).setY(SUMMIT_Y + 120)]);
  posCurve = new THREE.CatmullRomCurve3(keys.map(k => k[1]), false, "centripetal");
  lookCurve = new THREE.CatmullRomCurve3(keys.map(k => k[2]), false, "centripetal");
  kt = keys.map(k => k[0]);
}
function curveU(t) { let i = 0; while (i < kt.length - 2 && t > kt[i + 1]) i++; const f = (t - kt[i]) / (kt[i + 1] - kt[i]); return (i + Math.min(Math.max(f, 0), 1)) / (kt.length - 1); }
function trailProgress(t) { return t < 0.12 ? 0.05 * t / 0.12 : t < 0.7 ? 0.05 + (t - 0.12) / 0.58 * 0.75 : Math.min(1, 0.8 + (t - 0.7) / 0.12 * 0.2); }
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

const tmp = new THREE.Vector3(); let lastTheme = -1;
function place(t, th) {
  const u = curveU(t);
  camera.position.copy(posCurve.getPoint(u)); clear(camera.position, 70);
  camera.lookAt(lookCurve.getPoint(u)); camera.updateMatrixWorld();
  tmp.set(MOON_NDC.x, MOON_NDC.y, 1).unproject(camera).sub(camera.position).normalize(); U.uMoonDir.value.copy(tmp);
  U.uCam.value.copy(camera.position); U.uInvProj.value.copy(camera.projectionMatrixInverse); U.uCamWorld.value.copy(camera.matrixWorld);
  const tp = trailProgress(t); trailProg.value = tp; U.uLamp.value.copy(trailPoint(tp)); U.uLampOn.value = 1 - smooth(0.8, 0.86, t);
  const dawn = smooth(0.52, 1.0, t) * 0.8; U.uDawn.value = dawn; U.uTheme.value = th;
  U.uVeil.value = 0.5 * (1 - smooth(0.0, 0.35, t));
  U.uMistA.value = 0.3 * (1 - smooth(0.6, 0.8, t)); U.uMidA.value = 0.3 * smooth(0.28, 0.42, t) * (1 - smooth(0.68, 0.78, t)); U.uSeaA2.value = 0.75 * smooth(0.74, 0.9, t);
  // lighting: a cool moon over emerald shadow at night; a warm sun and bright sky by day; first light warms both
  const kc = lerp3(lerp3([.74, .82, .86], [1, .8, .6], dawn), lerp3([1, .92, .78], [1, .84, .64], dawn), th);
  key.color.setRGB(...kc); key.intensity = (3.0 + 1.0 * dawn) * (1 - th) + 3.3 * th;
  hemi.color.setRGB(...lerp3(lerp3([.2, .4, .32], [.55, .6, .55], dawn), [.86, .85, .8], th)); hemi.groundColor.setRGB(...lerp3([.06, .11, .08], [.3, .26, .2], th));
  hemi.intensity = (1.3 + .3 * dawn) * (1 - th) + .78 * th;
  const ld = new THREE.Vector3().copy(LIGHT_DIR).lerp(new THREE.Vector3(Math.cos(-1.3) * .7, 0.62, Math.sin(-1.3) * .7).normalize(), th).normalize();
  key.position.copy(ld).multiplyScalar(4500).add(new THREE.Vector3(0, SUMMIT_Y * .5, 0)); U.uLightDir.value.copy(ld);
  if (Math.abs(th - lastTheme) > 0.004 || lastTheme < 0) { renderer.shadowMap.needsUpdate = true; lastTheme = th; }
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); buildPath(); }
window.addEventListener("resize", resize); resize();
renderer.shadowMap.needsUpdate = true;
// frame-time governor: while frames come back to back, a slow average steps the resolution down; a long run of
// fast frames lets it climb back, at most once every few seconds
let avg = 16, lastAt = 0, fastSince = 0, lastChange = 0;
function govern() {
  if (window.__REC) return;
  const t = performance.now(), dt = t - lastAt; lastAt = t;
  if (dt > 100) return; // first frame after a pause
  avg += (dt - avg) * .08;
  if (avg > 24 && pr > MIN_PR && t - lastChange > 700) { pr = Math.max(MIN_PR, pr - .15); renderer.setPixelRatio(pr); resize(); lastChange = t; avg = 16; fastSince = t; }
  else if (avg < 15 && pr < MAX_PR) { if (t - fastSince > 4000 && t - lastChange > 4000) { pr = Math.min(MAX_PR, pr + .1); renderer.setPixelRatio(pr); resize(); lastChange = t; fastSince = t; } }
  else fastSince = t;
}
window.SCENE = { render(t, theme, timeMs) {
  U.uTime.value = timeMs / 1000; place(t, theme);
  for (const [mesh, a] of decks) mesh.visible = a.value > .004;
  renderer.render(scene, camera); govern();
}, height, SUMMIT_Y, camera };
return () => {
  window.removeEventListener("resize", resize); window.SCENE = null;
  scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  for (const t of [moonTex, ...Object.values(TEX)]) t.dispose();
  renderer.dispose();
};
}
