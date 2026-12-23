// Arovenna landing page: the 3D environment: a real alpine environment behind the whole page.
// Terrain is built from public elevation data (an alpine massif and the ranges around it), lit by a shadow-casting
// moon or sun with physically based materials. Scroll gives a story position t (0..1); everything is a pure function
// of t, the theme blend and a slow clock for drifting cloud, so scrolling back up replays the journey in reverse.
import * as THREE from "three";

export async function startScene(canvas, assets) {

const PHONE = matchMedia("(max-width: 700px)").matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !PHONE, powerPreference: "high-performance" });
renderer.setPixelRatio(window.__REC ? 1 : Math.min(devicePixelRatio, PHONE ? 1.5 : 1.75));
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
function height(x, z, fine) {
  const m = metres(x, z), y = (m - 1500) / 2 * EX;
  // sub-grid detail on the steep ground: crags, buttresses and gullies that the survey grid is too coarse to hold
  const d = 14, gx = metres(x + d, z) - metres(x - d, z), gz = metres(x, z + d) - metres(x, z - d);
  const steep = Math.min(1, Math.max(0, (Math.hypot(gx, gz) / (4 * d) - .35) / .6));
  const hi = Math.min(1, Math.max(0, (y - 200) / 600));
  let h = y + (26 * (ridged(x / 110, z / 110, 4) - .42) + 12 * (ridged(x / 38, z / 38, 3) - .42)) * steep * hi + 4 * (ridged(x / 70, z / 70, 2) - .45) * hi;
  if (fine) {
    // close to the climb: fractures, ledges where the strata outcrop, and sharper crests
    const f = ridged(x / 13, z / 13, 2), band = h / 7 + vnoise(x / 40, z / 40) * 2.2, ledge = band - Math.floor(band);
    h += (3.2 * (f - .45) + 2.6 * (ledge * ledge - .33)) * steep * hi + 1.4 * (ridged(x / 22, z / 22, 2) - .45) * hi;
  }
  return h;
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
// Photo-scanned surfaces (Poly Haven, CC0), triplanar-mapped so steep faces never stretch:
//   cliff strata + cracked granite (luminance and normals, tinted to alpine gneiss), grey scree, wind-packed snow,
//   alpine grass, a meadow-with-stones aerial scan for distance, and lichen/moss for sparse high vegetation.
// The same geography wears two seasons: winter (dark appearance) and summer (light appearance), blended by uTheme.
const TL = new THREE.TextureLoader();
async function tex(url, srgb) { const t = await TL.loadAsync(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }
const TEX = Object.fromEntries(await Promise.all([
  ["tLum", "tex-lum.jpg"], ["tCliffN", "tex-cliff-n.jpg"], ["tRockN", "tex-rock-n.jpg"], ["tScree", "tex-scree.jpg", 1], ["tScreeN", "tex-scree-n.jpg"],
  ["tSnowN", "tex-snow-n.jpg"], ["tGrass", "tex-grass.jpg", 1], ["tGrassN", "tex-grass-n.jpg"], ["tMeadow", "tex-meadow.jpg", 1], ["tMoss", "tex-moss.jpg", 1],
].map(async ([k, f, s]) => [k, await tex(assets + f, s)])));
for (const [k, t] of Object.entries(TEX)) U[k] = { value: t };

const TERRAIN_GLSL = /* glsl */`
  uniform sampler2D tLum, tCliffN, tRockN, tScree, tScreeN, tSnowN, tGrass, tGrassN, tMeadow, tMoss; uniform vec3 uLamp; uniform float uLampOn;
  varying float vAO; varying vec3 vW; varying vec3 vNw;
  vec3 TW; float camD;
  vec4 tri(sampler2D t, float s){ return texture2D(t, vW.zy/s)*TW.x + texture2D(t, vW.xz/s)*TW.y + texture2D(t, vW.xy/s)*TW.z; }
  vec4 triMix(sampler2D t, float s){ return mix(tri(t, s), tri(t, s*4.7), .4); }          // two scales: no visible tiling
  vec3 triN(sampler2D t, float s){
    vec3 a = texture2D(t, vW.zy/s).xyz*2.-1., b = texture2D(t, vW.xz/s).xyz*2.-1., c = texture2D(t, vW.xy/s).xyz*2.-1.;
    return vec3(0., a.y, a.x)*TW.x + vec3(b.x, 0., b.y)*TW.y + vec3(c.x, c.y, 0.)*TW.z;
  }
  float cloudShadow(vec3 p){                                                                 // moving shadows of the cloud layer
    vec2 q = p.xz / 2600. + uLightDir.xz * .25 + vec2(uTime * .0035, uTime * .0015);
    vec2 w = vec2(fbm(q*.7 + 3.1), fbm(q*.7 - 5.2)) - .5; q += w * 1.3;
    return smoothstep(.5, .72, fbm(q) * .7 + fbm(q*2.6 + 11.) * .3);
  }
`;
function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = "uniform float uTheme; attribute float aAO; varying float vAO; varying vec3 vW; varying vec3 vNw;\n" + sh.vertexShader.replace("#include <project_vertex>",
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        transformed.y -= (1. - uTheme) * .5;                      // in winter the boulders are half buried in snow
        mvPosition = modelViewMatrix * instanceMatrix * vec4(transformed, 1.); gl_Position = projectionMatrix * mvPosition;
        vW = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz; vNw = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
      #else
        vW = (modelMatrix * vec4(transformed,1.)).xyz; vNw = normalize(mat3(modelMatrix) * objectNormal);
      #endif
      vAO = aAO;`);
    sh.fragmentShader = GLSL_COMMON + TERRAIN_GLSL + sh.fragmentShader
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
        vec3 Nw = normalize(vNw); float slope = 1. - Nw.y; camD = length(uCam - vW);
        TW = pow(abs(Nw), vec3(5.)); TW /= TW.x + TW.y + TW.z;
        float hm = vW.y*2./1.25 + 1500.;                                     // metres above sea level
        float n1 = fbm(vW.xz/150.), n2 = fbm(vW.xz/41. + 4.), n3 = fbm(vW.xz/9. - 2.);
        float far = smoothstep(2500., 8000., camD);
        float hollow = clamp((vAO - .5) * 2., -1., 1.);                       // + open crest, - sheltered hollow
        vec4 L1 = triMix(tLum, 68.), L2 = tri(tLum, 17.);
        float cl = mix(L1.r, .5, far*.5), rk = mix(L2.g*.6 + L1.g*.4, .5, far*.5);
        float gully = fbm(vec2(vW.x/17. + vW.z/23., vW.y/55.))*.5 + fbm(vec2(vW.z/17. - vW.x/23., vW.y/55. + 5.))*.5;
        // rock: grey gneiss and dark amphibolite bands, a little oxidised; strata and cracks come from the scans
        vec3 rockA = mix(vec3(.37,.36,.34), vec3(.48,.45,.41), n2), rockB = vec3(.22,.22,.22);
        vec3 rock = mix(rockA, rockB, smoothstep(.48, .74, n1 + (L1.r-.5)*.35));
        rock = mix(rock, vec3(.47,.37,.28), smoothstep(.62, .8, fbm(vW.xz/60. + 9.))*.3);
        rock = mix(rock * vec3(.95,.97,1.), rock * vec3(.8,.85,.9), 1. - uTheme);                 // winter granite reads darker and colder
        float cliff = smoothstep(.36, .6, slope + (cl-.5)*.16);
        vec3 alb = rock * mix(.55 + .95*rk, .48 + 1.05*cl, cliff);
        // scree fans and talus below cliffs
        float scree = (1.-cliff) * smoothstep(.17, .3, slope) * smoothstep(.42, .62, n2 + (1.-vAO)*.25);
        vec3 screeC = triMix(tScree, 26.).rgb * vec3(.92,.94,.97);
        alb = mix(alb, screeC, scree * .85);

        // ---- summer: grass on the gentle lower ground, meadow-with-stones further away, lichen and moss higher up
        float gentle = 1. - smoothstep(.36, .58, slope + (n3-.5)*.16 + (rk-.5)*.1);
        float grassLine = 3350. + (n1-.5)*450. - hollow*150.;
        float grassK = gentle * (1. - smoothstep(grassLine - 150., grassLine + 200., hm)) * (1.-scree*.7);
        vec3 grassNear = mix(tri(tGrass, 11.).rgb, tri(tGrass, 47.).rgb, .45);
        vec3 grassFar = mix(tri(tMeadow, 170.).rgb, tri(tMeadow, 731.).rgb, .5);
        vec3 grass = mix(grassNear, grassFar, smoothstep(600., 3500., camD));
        { // the scans carry the structure (blades, clumps, stones); an alpine summer palette carries the colour,
          // since the only CC0 grass scans are late-season and dry. Lush in hollows and low down, drier on crests.
          float gl = clamp(dot(grass, vec3(.3,.59,.11)) / .13, 0., 2.2);   // scan luminance around 1 (textures arrive linear)
          gl = mix(gl, .95 + .25*(n2-.5), smoothstep(1500., 7000., camD) * .75);   // far away the scan's pattern would tile: let it settle
          float lush = clamp(.55 + hollow*.6 - (hm - 2200.)/2600. + (n2-.5)*.5, 0., 1.);
          vec3 pal = mix(vec3(.46,.46,.22), vec3(.29,.41,.13), lush) * mix(.9, 1.06, n3);
          grass = mix(grass, pal * gl, .85); }
        grass *= mix(.85, 1.12, n2) * mix(1., .8, smoothstep(.6, .8, n1));    // drier and lusher patches
        float trees = (1. - smoothstep(1650., 2100., hm + n1*250.)) * smoothstep(.36, .6, n2 + .1) * gentle;
        grass = mix(grass, vec3(.05,.1,.065) * (.7 + .6*rk), trees * .9);
        float mossK = (1.-grassK) * (1. - cliff*.7) * smoothstep(.15, .5, 1. - slope) * (1. - smoothstep(2700., 3400., hm + n1*300.)) * smoothstep(.45, .65, n3 + hollow*.2);
        vec3 summer = mix(alb, tri(tMoss, 9.).rgb * .85, mossK * .55);
        summer = mix(summer, grass, grassK);
        float glacier = smoothstep(3650., 3950., hm + (n1-.5)*300.) * smoothstep(.36, .2, slope + (gully-.5)*.2) * smoothstep(-.1, .4, -hollow + .3);
        float sSnow = glacier * .9;                                            // only the highest sheltered ice survives summer

        // ---- winter: snow settles on ledges, gentle ground, gullies and everything high; wind scours ridges and steep faces
        float snowLine = 1700. + (n1 - .5)*400.;
        float hold = smoothstep(.52, .34, slope + (gully-.5)*.55 + (rk-.5)*.05 - hollow*.1 - smoothstep(2600., 4000., hm)*.08);
        float wSnow = smoothstep(snowLine, snowLine + 300., hm) * hold;
        wSnow = max(wSnow, smoothstep(.58, .68, gully - hollow*.25) * smoothstep(.85, .5, slope) * smoothstep(2200., 2600., hm) * .9);  // couloirs
        wSnow *= 1. - smoothstep(.15, .45, hollow) * smoothstep(.22, .42, slope) * .85;                 // scoured crests
        float edge = L2.b;                                                                          // scan of snow breaking over rock
        wSnow = smoothstep(.25, .5, wSnow + (edge - .5) * .16 + (n3 - .5) * .1);
        float trW = trees * (1. - smoothstep(.15, .5, slope));
        vec3 snowC = mix(vec3(.84,.88,.95), vec3(.95,.97,1.), smoothstep(.4, .7, n3)) * (.92 + .14*(edge-.5));
        snowC = mix(snowC, snowC * vec3(.8,.85,.93), smoothstep(.0, .6, -hollow) * .5 * (1.-uTheme));          // wind-packed, bluer snow in the hollows
        vec3 winter = mix(alb, snowC, wSnow);
        winter = mix(winter, vec3(.05,.09,.07), trW * (1. - wSnow*.6) * .85);                      // dark conifers poke through

        float snow = mix(wSnow, sSnow, uTheme);
        vec3 col = mix(winter, mix(summer, snowC, sSnow), uTheme);
        diffuseColor.rgb = pow(clamp(col, 0., 1.), vec3(2.2));
        float vSnow = snow, vCliff = cliff, vGrass = grassK * uTheme, vScree = scree;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(.9, .82, vGrass), .42 + .25*fbm(vW.xz/3.), vSnow);`)
      .replace("#include <normal_fragment_maps>", /* glsl */`#include <normal_fragment_maps>
        { float near = 1. - smoothstep(900., 6000., camD);
          vec3 pn = triN(tCliffN, 68.) * vCliff + triN(tRockN, 17.) * (1. - vCliff) * .8;
          pn = mix(pn, triN(tScreeN, 26.), vScree * .8);
          pn = mix(pn, triN(tGrassN, 11.) * .6, vGrass);
          pn = mix(pn, triN(tSnowN, 14.) * .45, vSnow);
          { float sw = vW.x*.62 + vW.z*.78 + fbm(vW.xz/7.)*6.;               // sastrugi: wind-carved ripples, one prevailing wind
            pn += vec3(.62, 0., .78) * sin(sw*1.3) * .09 * smoothstep(.4, .7, fbm(vW.xz/19.)) * vSnow * (1.-uTheme) * near; }
          pn += vec3(.5 - fbm(vW.xz/26.), 0., .5 - fbm(vW.zx/24.)) * .45 * (1. - vSnow*.5);
          pn *= (.35 + .65*near) * 1.15;
          normal = normalize(normal + (viewMatrix * vec4(pn, 0.)).xyz); }`)
      .replace("#include <lights_fragment_end>", /* glsl */`#include <lights_fragment_end>
        { float cs = cloudShadow(vW) * mix(.5, .42, uTheme);
          reflectedLight.directDiffuse *= 1. - cs; reflectedLight.directSpecular *= 1. - cs; }`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
        { float ao = clamp(.32 + .95*vAO, 0., 1.); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., ao, .4); }`)
      .replace("#include <fog_fragment>", /* glsl */`
        { vec3 dir = normalize(vW - uCam); float dist = camD;
          // moonlit snow glints: tiny ice facets catching the light, only close by
          float gl = step(.9965, h21(floor(vW.xz*2.3) + floor(vW.y*2.3)*7.)) * vSnow * (1.-uTheme) * (1. - smoothstep(200., 1400., dist));
          gl *= max(dot(normalize(vNw), uLightDir), 0.);
          gl_FragColor.rgb += vec3(.85,.9,1.) * gl * .5;
          float lamp = length(vW - uLamp); gl_FragColor.rgb += vec3(1.,.83,.55) * exp(-lamp*lamp/(30.*30.)) * .45 * uLampOn * (1.-uTheme*.7);
          // aerial perspective: thicker low down and with distance, tinted toward the light
          float hF = exp(-max(vW.y + 200., 0.) / 1400.);
          float fog = 1. - exp(-pow(dist / mix(8200., 16000., uTheme), 1.3) * (.65 + .7*hF));
          fog = max(fog, (1. - smoothstep(-80., 260., vW.y)) * .5 * (1. - exp(-dist/1800.)));
          vec3 fc = mix(skyCol(dir), mix(skyCol(dir), vec3(.74,.79,.8), .45 * (1. - hF*.5)), uTheme);   // summer air: pale cool haze in the valleys
          fc += mix(vec3(.22,.24,.2), vec3(.35,.26,.12), uTheme) * pow(max(dot(dir, normalize(uLightDir)), 0.), 6.) * .25;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, fog); gl_FragColor.rgb += grain(); }`);
  };
  return m;
}
// ambient occlusion baked per vertex from the elevation: hollows and gullies darker, crests open to the sky
function bakeAO(g) {
  const p = g.attributes.position, ao = new Float32Array(p.count);
  const R1 = 40, R2 = 160, dirs = 8, C = [], S = [];
  for (let k = 0; k < dirs; k++) { C.push(Math.cos(k / dirs * Math.PI * 2)); S.push(Math.sin(k / dirs * Math.PI * 2)); }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i); let occ = 0;
    for (let k = 0; k < dirs; k++) {
      const h1 = (metres(x + C[k] * R1, z + S[k] * R1) - 1500) / 2 * EX, h2 = (metres(x + C[k] * R2, z + S[k] * R2) - 1500) / 2 * EX;
      occ += Math.max(0, Math.atan2(h1 - y, R1)) * .6 + Math.max(0, Math.atan2(h2 - y, R2)) * .4;
    }
    ao[i] = Math.max(0, 1 - occ / dirs * 1.6);
  }
  g.setAttribute("aAO", new THREE.BufferAttribute(ao, 1));
}
// three nested levels of detail: a fine mesh around the mountain the camera climbs, the surveyed massif, the far ranges
const DETAIL_HALF = 1750;
function terrainMesh(half, res, drop, inner) {
  const g = new THREE.PlaneGeometry(half * 2, half * 2, res, res); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); let y = height(x, z, half === DETAIL_HALF);
    if (inner && Math.max(Math.abs(x), Math.abs(z)) < inner - 40) y -= drop; p.setY(i, y); }
  g.computeVertexNormals(); bakeAO(g);
  if (inner) {   // the finer mesh covers the middle: drop the hidden triangles instead of drawing them twice
    const I = g.index.array, keep = [], inside = (v) => Math.max(Math.abs(p.getX(v)), Math.abs(p.getZ(v))) < inner - 80;
    for (let t = 0; t < I.length; t += 3) if (!(inside(I[t]) && inside(I[t + 1]) && inside(I[t + 2]))) keep.push(I[t], I[t + 1], I[t + 2]);
    g.setIndex(keep);
  }
  return new THREE.Mesh(g, terrainMaterial());
}
const detailMesh = terrainMesh(DETAIL_HALF, PHONE ? 340 : 600, 0, 0); detailMesh.castShadow = detailMesh.receiveShadow = true; scene.add(detailMesh);
const nearMesh = terrainMesh(NEAR.half, PHONE ? 320 : 440, 14, DETAIL_HALF); nearMesh.castShadow = nearMesh.receiveShadow = true; scene.add(nearMesh);
const farMesh = terrainMesh(FAR.half, PHONE ? 220 : 300, 30, NEAR.half); scene.add(farMesh);

// instanced boulders on the scree and talus near the climb: lit, shadowed, wearing the same rock and snow
(() => {
  const geo = new THREE.IcosahedronGeometry(1, 1), pp = geo.attributes.position;
  for (let i = 0; i < pp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pp, i); const k = .75 + .5 * vnoise(v.x * 2.1 + 3, v.y * 2.3 + v.z * 1.7); v.multiplyScalar(k).multiply(new THREE.Vector3(1, .62, .9)); pp.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); geo.setAttribute("aAO", new THREE.BufferAttribute(new Float32Array(pp.count).fill(.85), 1));
  const N = PHONE ? 500 : 1100, mesh = new THREE.InstancedMesh(geo, terrainMaterial(), N), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let n = 0, tries = 0;
  while (n < N && tries < N * 40) {
    tries++;
    const a = Math.random() * Math.PI * 2, r = 120 + Math.sqrt(Math.random()) * 1500, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const y = height(x, z, true), sx = height(x + 6, z, true) - height(x - 6, z, true), sz = height(x, z + 6, true) - height(x, z - 6, true);
    const sl = Math.hypot(sx, sz) / 12;
    if (sl < .4 || sl > 1.0 || vnoise(x / 82, z / 82) < .5) continue;
    const s = 2.2 + Math.pow(Math.random(), 2.4) * 9;
    e.set(Math.random() * .6, Math.random() * 6.3, Math.random() * .6); q.setFromEuler(e);
    M.compose(new THREE.Vector3(x, y + s * .25, z), q, new THREE.Vector3(s, s, s)); mesh.setMatrixAt(n++, M);
  }
  mesh.count = n; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh;
})();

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
      float cov = mix(.5, .53, uTheme);
      float den = cden(p);
      float a = smoothstep(cov, cov + .26, den);
      // light: denser toward the body means a darker base; edges facing it glow
      vec2 toL = normalize(uMoonDir.xz + 1e-4) * .18;
      float shadowed = smoothstep(cov, cov + .35, cden(p + toL));
      float sunSide = pow(max(dot(d, uMoonDir), 0.), 6.);
      vec3 cTop = mix(mix(vec3(.30,.40,.36), vec3(.92,.80,.64), uDawn), mix(vec3(1.,.98,.94), vec3(1.,.9,.76), uDawn), uTheme);
      vec3 cBase = mix(mix(vec3(.07,.13,.11), vec3(.42,.36,.32), uDawn), mix(vec3(.70,.70,.68), vec3(.72,.62,.54), uDawn), uTheme);
      vec3 cc = mix(cTop, cBase, clamp(shadowed * .85 + (den - cov) * .6, 0., 1.));   // deeper cloud is darker: volume
      cc += mix(vec3(.55,.56,.48), vec3(1.,.86,.62), uTheme) * (1. - a) * sunSide * 1.2;    // silver lining on thin edges near the light
      float far = smoothstep(.0, .22, d.y);
      cc = mix(skyCol(d) * 1.02, cc, far * .8 + .2);                                        // aerial perspective
      a *= smoothstep(-.02, .06, d.y) * (1. - smoothstep(.55, .95, d.y)) * mix(.75, .7, uTheme);
      a *= mix(1., .3, smoothstep(1.4, .9, rr));                                           // thin cloud over the body lets it shine through
      cc = mix(cc, mix(vec3(.78,.8,.72), vec3(1.,.95,.84), uTheme), exp(-outA/.07) * .85);  // forward scattering: cloud near the light glows                                                      // keep the body itself mostly clear
      c = mix(c, cc, a);

      // heaped cumulus low over the far ranges: billowed bodies with lit crowns and shaded, flatter bases
      float hz = smoothstep(.0, .03, d.y) * (1. - smoothstep(.09, .2, d.y));
      if (hz > 0.) {
        vec2 pc = d.xz / (max(d.y, .0) + .05) * .55 + vec2(drift * 3., 0.) + 40.;   // a cloud field far out, seen in perspective
        float body = fbm(pc) * .7 + (1. - abs(fbm(pc * 2.4 + 7.) * 2. - 1.)) * .3;   // billows
        body -= smoothstep(.03, .17, d.y) * .35;                                                   // rounded tops
        float ca = smoothstep(.52, .66, body) * hz;
        float crown = smoothstep(.0, .12, fbm(pc * 2.4 + vec2(0., -.35)) - fbm(pc * 2.4 + 7.) + .05); // light from above
        vec3 base = mix(mix(vec3(.06,.12,.1), vec3(.4,.34,.3), uDawn), mix(vec3(.74,.72,.68), vec3(.72,.6,.52), uDawn), uTheme);
        vec3 top = mix(mix(vec3(.24,.33,.3), vec3(.9,.78,.62), uDawn), mix(vec3(1.,.98,.93), vec3(1.,.9,.76), uDawn), uTheme);
        vec3 cu = mix(base, top, clamp(crown*.7 + smoothstep(.02, .12, d.y)*.4, 0., 1.));
        cu = mix(skyCol(d), cu, .7);                                                              // distance haze
        c = mix(c, cu, ca * mix(.7, .6, uTheme));
      }
    }
    // a faint veil of high cirrus that slides across the body as the page begins
    float streak = smoothstep(.55, .85, fbm(vec2(q.x*.25 + drift*28., q.y*1.3))) * exp(-pow(rr/2.6, 2.)) * uVeil * .4;
    c = mix(c, mix(vec3(.6,.64,.58), vec3(1.,.97,.9), uTheme), streak);
    gl_FragColor = vec4(c + grain(), 1.);
  }`,
}));
sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

// cloud decks: valley fog, a broken mid deck the camera rises through, the sea of cloud at the summit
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
  U[key] = m.uniforms.uA;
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
  U.uMistA.value = 0.55 * (1 - smooth(0.6, 0.8, t)); U.uMidA.value = 0.6 * smooth(0.28, 0.42, t) * (1 - smooth(0.68, 0.78, t)); U.uSeaA2.value = smooth(0.74, 0.9, t);
  // lighting: a cool moon over emerald shadow at night; a warm sun and bright sky by day; first light warms both
  const kc = lerp3(lerp3([.72, .8, .86], [1, .8, .58], dawn), lerp3([1, .95, .84], [1, .84, .62], dawn), th);
  key.color.setRGB(...kc); key.intensity = (3.7 + 1.0 * dawn) * (1 - th) + 3.4 * th;
  hemi.color.setRGB(...lerp3(lerp3([.2, .4, .32], [.55, .6, .55], dawn), [.74, .82, .9], th)); hemi.groundColor.setRGB(...lerp3([.05, .09, .07], [.3, .27, .22], th));
  hemi.intensity = (.8 + .45 * dawn) * (1 - th) + .85 * th;
  const ld = new THREE.Vector3().copy(LIGHT_DIR).lerp(new THREE.Vector3(Math.cos(-1.3) * .7, 0.62, Math.sin(-1.3) * .7).normalize(), th).normalize();
  key.position.copy(ld).multiplyScalar(4500).add(new THREE.Vector3(0, SUMMIT_Y * .5, 0)); U.uLightDir.value.copy(ld);
  if (Math.abs(th - lastTheme) > 0.004 || lastTheme < 0) { renderer.shadowMap.needsUpdate = true; lastTheme = th; }
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); buildPath(); }
window.addEventListener("resize", resize); resize();
renderer.shadowMap.needsUpdate = true;
window.SCENE = { render(t, theme, timeMs) { U.uTime.value = timeMs / 1000; place(t, theme); renderer.render(scene, camera); }, height, SUMMIT_Y, camera };
return () => {
  window.removeEventListener("resize", resize); window.SCENE = null;
  scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  for (const t of [moonTex, ...Object.values(TEX)]) t.dispose();
  renderer.dispose();
};
}
