// Colony Crawl: an ant-themed dungeon crawler proof of concept.
// three.js, an isometric orthographic camera, procedural textures and models, Web Audio sound.
const $ = (id) => document.getElementById(id);
const loadMsg = $('load-msg');
let THREE, PP;
try {
  THREE = await import('three');
  PP = await Promise.all(['EffectComposer', 'RenderPass', 'UnrealBloomPass', 'OutputPass', 'ShaderPass', 'FXAAPass']
    .map((n) => import(`three/addons/postprocessing/${n}.js`)));
} catch (err) {
  loadMsg.textContent = 'Could not load three.js. Check your connection and reload.';
  throw err;
}
const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { ShaderPass }, { FXAAPass }] = PP;

// ---------------------------------------------------------------- helpers
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (k, dt) => 1 - Math.exp(-k * dt);
let seed = 20261210;
const srand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const srange = (a, b) => a + srand() * (b - a);
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
let REDUCED = reduceMQ.matches;
reduceMQ.addEventListener?.('change', (e) => { REDUCED = e.matches; });
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hdr = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

// ---------------------------------------------------------------- level
// # wall  ! wall with torch  D locked door  . floor  , bones  o pillar  % barrels
// K key  $ treasure  C chest  F roast  H honeydew  P potion  X exit  @ hero line-up  L weapon  A armour (loot)
// T termite mound  W wasp nest  B beetle burrow (generators)  t termite  w wasp  b stag beetle  s bombardier beetle
const MAP = [
  '##!####!#####!####!#####!####!##',
  '#$.......%#.C.......P#.........#',
  '#.......K.#..W..b....#.C...b.X.#',
  '#..T..#...#...o......#....s....#',
  '#.....#...!.....$....#.........#',
  '#.t...#.t.#H........,#...o....$#',
  '#...t..t..#...o..o...#.$....#..#',
  '#.,.....$.#.wA.......#.....##..#',
  '#.........#$...w...K.#...o.....#',
  '####..#####..........#..W....F.#',
  '####..############..##....w....#',
  '####..############..##........P#',
  '####..############..##,........#',
  '##!#..##!#######!#DD#!#####DD#!#',
  '#..........####t.......###.....#',
  '#.........,####.......$###.t...#',
  '#.....L....####.b....b........s#',
  '!...@......#!##................#',
  '#...................t..###s....#',
  '#.................#....###.....#',
  '#..$.......####...#....##!....$#',
  '#..........####.$.#....###..T..#',
  '!..........###!.....B..###....P#',
  '#.F......$.####..,....%###...,.#',
  '#%.........####H.....%%###H...%#',
  '################################',
];
const MW = MAP[0].length, MH = MAP.length, T = 2, WALL_H = 2.7;
const ti = (c, r) => r * MW + c;
const toTile = (v) => Math.round(v / T);
// 0 floor, 1 wall, 2 closed door, 3 prop, 4 nest
const solid = new Uint8Array(MW * MH);
const half = new Float32Array(MW * MH);
const wallTiles = [], torchTiles = [], doorTiles = [], propTiles = [], bonesTiles = [], spawnList = [];
let exitTile = null;
for (let r = 0; r < MH; r++) for (let c = 0; c < MW; c++) {
  const ch = MAP[r][c], i = ti(c, r);
  if (ch === '#' || ch === '!') { solid[i] = 1; half[i] = 1; wallTiles.push([c, r]); if (ch === '!') torchTiles.push([c, r]); }
  else if (ch === 'D') { solid[i] = 2; half[i] = 1; doorTiles.push([c, r]); }
  else if (ch === 'o') { solid[i] = 3; half[i] = 0.6; propTiles.push([c, r, ch]); }
  else if (ch === '%') { solid[i] = 3; half[i] = 0.78; propTiles.push([c, r, ch]); }
  else if ('TWB'.includes(ch)) { solid[i] = 4; half[i] = 0.82; spawnList.push([c, r, ch]); }
  else if (ch === ',') bonesTiles.push([c, r]);
  else if (ch === 'X') exitTile = [c, r];
  else if (ch !== '.' && ch !== '@') spawnList.push([c, r, ch]);
}
const isWall = (c, r) => c < 0 || r < 0 || c >= MW || r >= MH || solid[ti(c, r)] === 1;
const blocksShot = (c, r) => { if (c < 0 || r < 0 || c >= MW || r >= MH) return true; const s = solid[ti(c, r)]; return s === 1 || s === 2 || s === 3; };
const LINEUP = { x: 4.1, z: 30.1 };

// ---------------------------------------------------------------- renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050407);
const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 220);
const CAM_DIR = V3(1, 1.22, 1).normalize(); // from the look-at point towards the camera
const SCREEN_RIGHT = V3(1, 0, -1).normalize();
const SCREEN_UP = V3(-1, 0, -1).normalize();

{ // warm, dim reflections so metal and shells pick up torchlight
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  es.background = new THREE.Color(0x0d0907);
  const warm = new THREE.MeshBasicMaterial({ color: hdr(0xff9a4a, 2.2) });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.7), warm);
    const a = (i / 6) * TAU; b.position.set(Math.cos(a) * 6, 0.6 + (i % 2) * 0.8, Math.sin(a) * 6); es.add(b);
  }
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: hdr(0x6a80b0, 0.5), side: THREE.DoubleSide }));
  sky.rotation.x = Math.PI / 2; sky.position.y = 7; es.add(sky);
  scene.environment = pm.fromScene(es, 0.03).texture;
  scene.environmentIntensity = 0.5;
  pm.dispose();
}

// Multisampled HDR targets are not supported everywhere (software renderers, some mobiles), so
// check one renders before relying on it; otherwise render without MSAA and smooth edges with FXAA.
function msaaWorks() {
  try {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const s = new THREE.Scene(); s.background = new THREE.Color(1, 0.5, 0.25);
    renderer.setRenderTarget(rt); renderer.render(s, new THREE.OrthographicCamera()); renderer.setRenderTarget(null);
    const px = new Uint16Array(4); renderer.readRenderTargetPixels(rt, 1, 1, 1, 1, px); rt.dispose();
    return px[0] !== 0;
  } catch { return false; }
}
const MSAA = msaaWorks();
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MSAA ? (IS_TOUCH ? 2 : 4) : 0 }));
composer.addPass(new RenderPass(scene, camera));
// tame specular fireflies before bloom: a half-float overflow would otherwise smear across the frame
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);if(any(isnan(c.rgb)))c.rgb=vec3(0.);gl_FragColor=vec4(min(c.rgb,vec3(12.)),c.a);}',
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 1.35);
composer.addPass(bloom);
composer.addPass(new OutputPass());
if (!MSAA) composer.addPass(new FXAAPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.5 }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float uVig;uniform vec4 uFlash;varying vec2 vUv;
  void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.2126,.7152,.0722));
  c.rgb=mix(vec3(l),c.rgb,1.08);c.rgb*=mix(vec3(.92,.96,1.06),vec3(1.04,1.,.94),smoothstep(.05,.7,l));
  vec2 d=(vUv-.5)*vec2(1.,.85);c.rgb*=1.-uVig*smoothstep(.25,.8,length(d)*1.25);
  c.rgb=mix(c.rgb,uFlash.rgb,uFlash.a);gl_FragColor=c;}`,
});
composer.addPass(grade);

// ---------------------------------------------------------------- lights
const hemi = new THREE.HemisphereLight(0x8b98c4, 0x3a2a1a, 1.45);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xc3cffb, 1.25);
moon.castShadow = true;
moon.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.035; moon.shadow.radius = 3;
const MOON_OFF = V3(-11, 24, 7);
scene.add(moon, moon.target);
const torchLights = [];
for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 15, 1.7); scene.add(l); torchLights.push(l); }
const heroLight = new THREE.PointLight(0xffe2b8, 11, 12, 1.6); scene.add(heroLight);
const exitLight = new THREE.PointLight(0x5cffc6, 26, 11, 1.7); scene.add(exitLight);
const selLight = new THREE.PointLight(0xffd690, 0, 7, 1.4); scene.add(selLight);
const blastLight = new THREE.PointLight(0x9fd8ff, 0, 26, 1.2); scene.add(blastLight);

// ---------------------------------------------------------------- textures
function makeNoise(period) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = srand();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function texPair(S, col, hgt, strength) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cc = mk(), nc = mk();
  const cx = cc.getContext('2d'), nx = nc.getContext('2d');
  const ci = cx.createImageData(S, S), ni = nx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4;
    ci.data[o] = col[i * 3] * 255; ci.data[o + 1] = col[i * 3 + 1] * 255; ci.data[o + 2] = col[i * 3 + 2] * 255; ci.data[o + 3] = 255;
    const hl = hgt[y * S + ((x + S - 1) % S)], hr = hgt[y * S + ((x + 1) % S)];
    const hu = hgt[((y + S - 1) % S) * S + x], hd = hgt[((y + 1) % S) * S + x];
    const gx = (hl - hr) * strength, gy = (hd - hu) * strength, l = Math.hypot(gx, gy, 1);
    ni.data[o] = (gx / l * 0.5 + 0.5) * 255; ni.data[o + 1] = (gy / l * 0.5 + 0.5) * 255; ni.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[o + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); nx.putImageData(ni, 0, 0);
  const map = new THREE.CanvasTexture(cc), nrm = new THREE.CanvasTexture(nc);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, nrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; }
  return { map, nrm };
}
function brickTextures() {
  const S = 512, rows = 6, rh = S / rows;
  const col = new Float32Array(S * S * 3), hgt = new Float32Array(S * S);
  const n1 = makeNoise(16), n2 = makeNoise(64), n3 = makeNoise(8);
  const R = [];
  for (let r = 0; r < rows; r++) {
    const start = srange(0, 90), br = [start];
    for (let x = start; ;) { x += srange(88, 150); if (x > start + S - 70) break; br.push(x); }
    br.push(start + S);
    R.push({ start, br, tone: br.map(() => srand()), warm: br.map(() => srand()) });
  }
  for (let py = 0; py < S; py++) {
    const r = Math.min(rows - 1, (py / rh) | 0), row = R[r], fy = py - r * rh, ey = Math.min(fy, rh - fy);
    for (let px = 0; px < S; px++) {
      const p = px < row.start ? px + S : px;
      let k = 0; while (row.br[k + 1] <= p) k++;
      const ex = Math.min(p - row.br[k], row.br[k + 1] - p);
      const u = px / S, v = py / S;
      const mid = n1(u * 16 + r * 5.3, v * 16), fine = n2(u * 64, v * 64), big = n3(u * 8, v * 8);
      const e = Math.min(ex, ey) + (mid - 0.5) * 9;
      const face = smooth(2.5, 11, e);
      const i = py * S + px;
      hgt[i] = face * (0.7 + 0.18 * mid + 0.12 * fine) + (1 - face) * 0.05 * fine;
      const tone = row.tone[k], warm = row.warm[k];
      const sh = (0.7 + 0.42 * fine) * (0.84 + 0.2 * big) * (0.62 + 0.38 * smooth(0, 18, e));
      const cr = (0.47 + tone * 0.13 + warm * 0.05) * sh, cg = (0.42 + tone * 0.11) * sh, cb = (0.35 + tone * 0.08 - warm * 0.03) * sh;
      col[i * 3] = lerp(0.12, cr, face); col[i * 3 + 1] = lerp(0.1, cg, face); col[i * 3 + 2] = lerp(0.085, cb, face);
    }
  }
  return texPair(S, col, hgt, 5);
}
function flagTextures() {
  const S = 512, G = 6;
  const pts = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) pts.push([i + srange(0.2, 0.8), j + srange(0.2, 0.8), srand(), srand()]);
  const col = new Float32Array(S * S * 3), hgt = new Float32Array(S * S);
  const n1 = makeNoise(16), n2 = makeNoise(64), n3 = makeNoise(8), n4 = makeNoise(32);
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px / S, v = py / S;
    const fx = u * G + (n1(u * 16, v * 16) - 0.5) * 0.18, fy = v * G + (n1(u * 16 + 7, v * 16 + 3) - 0.5) * 0.18;
    const ci = Math.floor(fx), cj = Math.floor(fy);
    let d1 = 9, d2 = 9, id = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj, wi = ((ii % G) + G) % G, wj = ((jj % G) + G) % G;
      const pt = pts[wj * G + wi];
      const d = Math.hypot(fx - (pt[0] + ii - wi), fy - (pt[1] + jj - wj));
      if (d < d1) { d2 = d1; d1 = d; id = wj * G + wi; } else if (d < d2) d2 = d;
    }
    const edge = (d2 - d1) * (S / G) * 0.5;
    const face = smooth(0.8, 4.5, edge);
    const fine = n2(u * 64, v * 64), big = n3(u * 8, v * 8), mid = n4(u * 32, v * 32);
    const i = py * S + px;
    hgt[i] = face * (0.62 + 0.25 * smooth(0, 12, edge) + 0.08 * mid + 0.05 * fine);
    const tone = pts[id][2], warm = pts[id][3];
    const sh = (0.84 + 0.22 * fine) * (0.86 + 0.2 * big) * (0.8 + 0.12 * mid) * (0.74 + 0.26 * smooth(0, 10, edge));
    const cr = (0.4 + tone * 0.16 + warm * 0.04) * sh, cg = (0.37 + tone * 0.15) * sh, cb = (0.33 + tone * 0.13 - warm * 0.03) * sh;
    col[i * 3] = lerp(0.13, cr, face); col[i * 3 + 1] = lerp(0.115, cg, face); col[i * 3 + 2] = lerp(0.1, cb, face);
  }
  return texPair(S, col, hgt, 3);
}
function aoTexture() { // darkens the floor under and along the walls
  const S = 12, w = MW * S, h = MH * S;
  let a = new Float32Array(w * h).fill(1);
  for (const [c, r] of wallTiles) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[(r * S + y) * w + c * S + x] = 0;
  for (const [c, r] of propTiles) for (let y = 3; y < S - 3; y++) for (let x = 3; x < S - 3; x++) a[(r * S + y) * w + c * S + x] = 0.4;
  const blur = (src, horiz, rad) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let k = -rad; k <= rad; k++) {
        const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        s += src[yy * w + xx]; n++;
      }
      out[y * w + x] = s / n;
    }
    return out;
  };
  let b = a;
  for (let p = 0; p < 2; p++) b = blur(blur(b, true, 5), false, 5);
  const n = makeNoise(16);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d'), img = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let v = a[i] === 0 ? 0.03 : 0.3 + 0.7 * Math.pow(b[i], 0.85);
    v *= 0.86 + 0.18 * n((x / w) * 16, (y / h) * 16);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = clamp(v, 0, 1) * 255; img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.NoColorSpace;
  return t;
}
function robeTexture() { // purple robe with gold hem, front trim, stars and runes
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#6a38a4'); grad.addColorStop(1, '#4a2580');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${srand() < 0.5 ? '20,0,40' : '160,120,220'},${srange(0.03, 0.08)})`; g.fillRect(srange(0, W), srange(0, H), srange(1, 4), srange(4, 14)); }
  const star = (x, y, r) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  g.fillStyle = '#e8c26a';
  for (let i = 0; i < 40; i++) star(srange(20, W - 20), srange(30, H - 60), srange(3, 7));
  g.fillStyle = '#d4a84e'; g.fillRect(0, H - 34, W, 22); // hem band (bottom of the robe)
  g.fillStyle = '#3a1a62'; g.fillRect(0, H - 30, W, 14);
  g.strokeStyle = '#e8c26a'; g.lineWidth = 2;
  for (let x = 8; x < W; x += 22) { g.beginPath(); g.moveTo(x, H - 26); g.lineTo(x + 6, H - 18); g.lineTo(x + 12, H - 26); g.moveTo(x + 4, H - 20); g.lineTo(x + 10, H - 20); g.stroke(); }
  g.fillStyle = '#d4a84e'; g.fillRect(0, 0, W, 10); // neckline
  g.fillRect(0, 0, 9, H); g.fillRect(W - 9, 0, 9, H); // front opening trim
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  return t;
}
const BRICK = brickTextures(), FLAG = flagTextures(), AO = aoTexture();

// ---------------------------------------------------------------- see-through walls
// Walls between the camera and the hero are cut away (with a dithered edge) down to a low stub,
// so the hero never disappears behind a wall. The floor under walls is baked dark, so cut walls read as solid.
const cutU = { uCutPos: { value: V3() }, uCutDir: { value: CAM_DIR.clone() }, uCutR: { value: 2.5 }, uCutOn: { value: 0 } };
function seeThrough(mat, { shade = true } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, cutU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 cw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        cw = instanceMatrix * cw;
      #endif
        vCutW = (modelMatrix * cw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCutW;uniform vec3 uCutPos;uniform vec3 uCutDir;uniform float uCutR;uniform float uCutOn;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uCutOn > 0.5 && vCutW.y > 0.3) {
        vec3 d = vCutW - uCutPos; float along = dot(d, uCutDir);
        if (along > 0.35) {
          float perp = length(d - along * uCutDir);
          float k = smoothstep(uCutR - 1.0, uCutR, perp);
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (k < ign) discard;
        }
      }`)
      .replace('#include <map_fragment>', shade ? '#include <map_fragment>\ndiffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.0, 1.3, vCutW.y));' : '#include <map_fragment>');
  };
  mat.customProgramCacheKey = () => 'cut' + (shade ? 1 : 0);
  return mat;
}
const cutHidden = (p) => { // CPU version of the same test, for billboards
  if (!cutU.uCutOn.value || p.y < 0.3) return false;
  const d = _v1.copy(p).sub(cutU.uCutPos.value), along = d.dot(CAM_DIR);
  if (along <= 0.35) return false;
  return d.addScaledVector(CAM_DIR, -along).length() < cutU.uCutR.value - 0.4;
};
const _v1 = V3(), _v2 = V3(), _v3 = V3();

// ---------------------------------------------------------------- static dungeon
const wallSide = seeThrough(new THREE.MeshStandardMaterial({ map: BRICK.map, normalMap: BRICK.nrm, roughness: 0.92 }));
const capMap = FLAG.map.clone(); capMap.repeat.set(0.5, 0.5); capMap.needsUpdate = true;
const wallTop = seeThrough(new THREE.MeshStandardMaterial({ map: capMap, color: 0x6e604f, roughness: 0.95 }), { shade: false });
{
  const geo = new THREE.BoxGeometry(T, WALL_H, T);
  const walls = new THREE.InstancedMesh(geo, [wallSide, wallSide, wallTop, wallSide, wallSide, wallSide], wallTiles.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  wallTiles.forEach(([c, r], i) => {
    m.makeTranslation(c * T, WALL_H / 2, r * T); walls.setMatrixAt(i, m);
    const k = 0.86 + srand() * 0.22; walls.setColorAt(i, col.setRGB(k, k * (0.97 + srand() * 0.04), k * 0.96));
  });
  walls.castShadow = walls.receiveShadow = true;
  scene.add(walls);
  // floor: a single plane with tiled flagstones and baked darkness along the walls
  const fmap = FLAG.map.clone(), fn = FLAG.nrm.clone();
  for (const t of [fmap, fn]) { t.repeat.set(MW / 2, MH / 2); t.needsUpdate = true; }
  const floorMat = new THREE.MeshStandardMaterial({ map: fmap, normalMap: fn, roughness: 0.86 });
  floorMat.onBeforeCompile = (sh) => {
    sh.uniforms.uAO = { value: AO }; sh.uniforms.uAOBox = { value: new THREE.Vector4(-T / 2, -T / 2, MW * T, MH * T) };
    sh.uniforms.uHole = { value: new THREE.Vector3(exitTile[0] * T, exitTile[1] * T, 0.74) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAOw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAOw = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAOw;uniform sampler2D uAO;uniform vec4 uAOBox;uniform vec3 uHole;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (distance(vAOw, uHole.xy) < uHole.z) discard;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(uAO, (vAOw - uAOBox.xy) / uAOBox.zw).r;');
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(MW * T, MH * T), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set((MW - 1) * T / 2, 0, (MH - 1) * T / 2);
  floor.receiveShadow = true;
  scene.add(floor);
}

// ---------------------------------------------------------------- model kit
// Parts are baked into one vertex-coloured mesh per surface finish, which keeps draw calls low.
const FIN = {
  chitin: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.32 }),
  gloss: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.14 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.36 }),
  iron: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.44 }),
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
  leather: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
  fur: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  irid: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.16, iridescence: 1, iridescenceIOR: 1.45 }),
  wing: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
};
const FLASH = new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 1.6) });
const HURT = new THREE.MeshBasicMaterial({ color: hdr(0xff6a48, 0.85) }); // the hero flashes red, softer so bloom does not white it out
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V3(), _c = new THREE.Color();
const P = (fin, geo, color, p = [0, 0, 0], r = [0, 0, 0], s = 1) => ({ fin, geo, color, p, r, s });
function kit(parent, parts, castShadow = true) {
  const groups = new Map();
  for (const pt of parts) { if (!groups.has(pt.fin)) groups.set(pt.fin, []); groups.get(pt.fin).push(pt); }
  const meshes = [];
  for (const [fin, list] of groups) {
    const geos = []; let total = 0;
    for (const pt of list) {
      const g = pt.geo.index ? pt.geo.toNonIndexed() : pt.geo.clone();
      _e.set(pt.r[0], pt.r[1], pt.r[2]); _q.setFromEuler(_e);
      if (typeof pt.s === 'number') _s.setScalar(pt.s); else _s.set(pt.s[0], pt.s[1], pt.s[2]);
      _m4.compose(_v1.set(pt.p[0], pt.p[1], pt.p[2]), _q, _s);
      g.applyMatrix4(_m4);
      geos.push([g, pt.color]); total += g.attributes.position.count;
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    for (const [g, color] of geos) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      _c.set(color);
      for (let i = 0; i < n; i++) { col[(o + i) * 3] = _c.r; col[(o + i) * 3 + 1] = _c.g; col[(o + i) * 3 + 2] = _c.b; }
      o += n; g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, FIN[fin]);
    mesh.castShadow = castShadow && fin !== 'glow' && fin !== 'wing';
    mesh.receiveShadow = fin !== 'glow';
    parent.add(mesh); meshes.push(mesh);
  }
  return meshes;
}
// primitive geometry, unit sized; parts scale them
const SPH = new THREE.SphereGeometry(1, 22, 16);
const SPHlo = new THREE.SphereGeometry(1, 12, 8);
const DOME = new THREE.SphereGeometry(1, 24, 10, 0, TAU, 0, Math.PI / 2);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 18);
const CYLo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
const CONE = new THREE.ConeGeometry(1, 1, 14);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const OCTA = new THREE.OctahedronGeometry(1, 0);
const ICO = new THREE.IcosahedronGeometry(1, 1);
const caps = (r, l) => new THREE.CapsuleGeometry(r, l, 5, 12);
const torus = (R, r, arc = TAU, rs = 8, ts = 24) => new THREE.TorusGeometry(R, r, rs, ts, arc);
const frustum = (rt, rb, h, open = false, seg = 18) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
function tube(points, r0, r1, seg = 14, radial = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => V3(p[0], p[1], p[2])));
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
  const pos = g.attributes.position, v = V3(), c = V3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c); const r = lerp(r0, r1, i / seg);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c); pos.setXYZ(k, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
function shaggy(geo, amt, freq = 11) { // position-hashed jitter: shared seam vertices move together, so no cracks
  const g = geo.clone(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + (hash3(x * freq, y * freq, z * freq) - 0.5) * amt, y + (hash3(y * freq + 3, z * freq, x * freq) - 0.5) * amt, z + (hash3(z * freq + 7, x * freq, y * freq) - 0.5) * amt);
  }
  g.computeVertexNormals();
  return g;
}
function extrude(points, depth, bevel = 0.006) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const mirror = (pts) => pts.map(([x, y, z]) => [-x, y, z]);

// ---------------------------------------------------------------- heroes
function makeRig(o = {}) {
  const thigh = o.thigh ?? 0.37, shin = o.shin ?? 0.36, hipY = thigh + shin + 0.08;
  const g = (parent, x, y, z) => { const n = new THREE.Group(); n.position.set(x, y, z); parent.add(n); return n; };
  const root = new THREE.Group(), body = g(root, 0, 0, 0), hips = g(body, 0, hipY, 0);
  const chest = g(hips, 0, 0.05, 0), head = g(chest, 0, o.neck ?? 0.6, 0.03);
  const sw = o.shoulder ?? 0.27, sy = o.shoulderY ?? 0.42, ua = o.upper ?? 0.28, fa = o.fore ?? 0.27;
  const R = {
    root, body, hips, chest, head, thigh, shin, ua, fa,
    legL: g(hips, 0.12, -0.02, 0), legR: g(hips, -0.12, -0.02, 0),
    armL: g(chest, sw, sy, 0), armR: g(chest, -sw, sy, 0),
    antL: g(head, 0.07, 0.29, 0.07), antR: g(head, -0.07, 0.29, 0.07),
  };
  R.kneeL = g(R.legL, 0, -thigh, 0); R.kneeR = g(R.legR, 0, -thigh, 0);
  R.elbowL = g(R.armL, 0, -ua, 0); R.elbowR = g(R.armR, 0, -ua, 0);
  R.handL = g(R.elbowL, 0, -fa, 0); R.handR = g(R.elbowR, 0, -fa, 0);
  R.weapon = g(R.handR, 0, 0, 0); R.offhand = g(R.handL, 0, 0, 0);
  return R;
}
// shared ant anatomy: limbs, gaster, head, eyes and elbowed antennae
function antLimbs(R, c, o) {
  const lr = o.limb ?? 0.07;
  for (const [leg, knee] of [[R.legL, R.kneeL], [R.legR, R.kneeR]]) {
    kit(leg, [P('chitin', caps(lr * 1.15, R.thigh - lr), c, [0, -R.thigh / 2, 0])]);
    kit(knee, [
      P('chitin', SPHlo, c, [0, 0, 0], [0, 0, 0], lr * 1.1),
      P('chitin', caps(lr * 0.95, R.shin - lr), c, [0, -R.shin / 2, 0]),
      P('chitin', SPH, o.foot ?? c, [0, -R.shin - 0.02, 0.05], [0, 0, 0], [0.085, 0.055, 0.14]),
      P('chitin', CONE, o.claw ?? 0x2a1a10, [0.035, -R.shin - 0.04, 0.18], [Math.PI / 2, 0, 0], [0.022, 0.08, 0.022]),
      P('chitin', CONE, o.claw ?? 0x2a1a10, [-0.035, -R.shin - 0.04, 0.18], [Math.PI / 2, 0, 0], [0.022, 0.08, 0.022]),
    ]);
  }
  const ar = o.arm ?? 0.065;
  for (const [arm, elbow, hand] of [[R.armL, R.elbowL, R.handL], [R.armR, R.elbowR, R.handR]]) {
    kit(arm, [P('chitin', SPHlo, c, [0, 0, 0], [0, 0, 0], ar * 1.3), P('chitin', caps(ar, R.ua - ar), c, [0, -R.ua / 2, 0])]);
    kit(elbow, [P('chitin', SPHlo, c, [0, 0, 0], [0, 0, 0], ar * 0.95), P('chitin', caps(ar * 0.9, R.fa - ar), c, [0, -R.fa / 2, 0])]);
    if (!o.noHands) kit(hand, [P(o.handFin ?? 'chitin', SPH, o.hand ?? c, [0, -0.02, 0.01], [0, 0, 0], [0.075, 0.08, 0.075])]);
  }
}
function antennae(R, c, pts, r0 = 0.017) {
  kit(R.antL, [P('chitin', tube(pts, r0, r0 * 0.55), c), P('chitin', SPHlo, c, pts[pts.length - 1], [0, 0, 0], r0 * 1.4)], false);
  kit(R.antR, [P('chitin', tube(mirror(pts), r0, r0 * 0.55), c), P('chitin', SPHlo, c, mirror(pts)[pts.length - 1], [0, 0, 0], r0 * 1.4)], false);
}
function eyes(list, o) {
  const { x, y, z, r, white = 0xf2ead8, iris = null, pupil = 0x0a0605, look = 0 } = o;
  for (const s of [1, -1]) {
    list.push(P('gloss', SPH, white, [s * x, y, z], [0, 0, 0], r));
    if (iris) list.push(P('gloss', SPH, iris, [s * (x - 0.01) - s * look, y, z + r * 0.62], [0, 0, 0], [r * 0.66, r * 0.7, r * 0.5]));
    list.push(P('gloss', SPH, pupil, [s * (x - 0.012) - s * look, y, z + r * (iris ? 0.82 : 0.66)], [0, 0, 0], [r * 0.38, r * 0.42, r * 0.34]));
    list.push(P('glow', SPHlo, 0xd8d8d8, [s * (x - 0.02) - s * look + 0.012, y + r * 0.35, z + r * 0.92], [0, 0, 0], r * 0.14));
  }
}
const smile = (list, color, y, z, w = 0.05) => list.push(P('matte', torus(w, 0.009, Math.PI, 6, 12), color, [0, y, z], [0, 0, Math.PI], [1, 0.8, 1]));

function buildBarbarian() {
  const R = makeRig({ shoulder: 0.31, upper: 0.27, fore: 0.26, neck: 0.58 });
  const c = 0x9c3d22, dk = 0x6a2412, fur = 0x6e5236, fur2 = 0x4e3824, lea = 0x5c3820, iron = 0x8e8a84, horn = 0xe2d2aa, steel = 0xc4c8ce, wood = 0x5a3a20;
  antLimbs(R, c, { limb: 0.085, arm: 0.082, hand: 0x8a3620, claw: 0x2a140a });
  // leather-strip kilt: a lathe with a stepped hem
  const kilt = lathe([[0.3, -0.31], [0.265, -0.14], [0.232, 0.0], [0.222, 0.06]], 20);
  { const p = kilt.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) + 0.31) < 1e-4 && Math.floor(i / 4) % 2) p.setY(i, -0.22); kilt.computeVertexNormals(); }
  kit(R.hips, [
    P('chitin', SPH, c, [0, 0.02, 0], [0, 0, 0], [0.22, 0.15, 0.17]),
    P('chitin', SPH, 0x8a3418, [0, 0.02, -0.3], [-0.45, 0, 0], [0.22, 0.2, 0.3]),
    P('leather', torus(0.215, 0.04, TAU, 8, 28), lea, [0, 0.09, 0], [Math.PI / 2, 0, 0], [1, 0.85, 1]),
    P('metal', CYL, iron, [0, 0.09, 0.19], [Math.PI / 2, 0, 0], [0.06, 0.02, 0.06]),
    P('leather', kilt, 0x5e3a22),
    P('fur', shaggy(torus(0.232, 0.045, TAU, 6, 22), 0.045), fur, [0, 0.03, 0], [Math.PI / 2, 0, 0]),
    P('leather', BOX, 0x47291a, [0, -0.13, 0.262], [0.2, 0, 0], [0.15, 0.3, 0.02]),
  ]);
  const chest = [
    P('chitin', SPH, c, [0, 0.27, 0], [0, 0, 0], [0.32, 0.3, 0.23]),
    P('chitin', SPH, c, [0.11, 0.35, 0.12], [0, 0, 0], [0.14, 0.11, 0.09]),
    P('chitin', SPH, c, [-0.11, 0.35, 0.12], [0, 0, 0], [0.14, 0.11, 0.09]),
    P('chitin', SPH, dk, [0, 0.12, 0.1], [0, 0, 0], [0.17, 0.13, 0.12]),
    P('chitin', SPH, c, [0, 0.53, 0.02], [0, 0, 0], [0.11, 0.08, 0.11]),
    P('leather', BOX, lea, [0, 0.29, 0.205], [0, 0, 0.7], [0.06, 0.62, 0.03]),
    P('leather', BOX, lea, [0, 0.29, 0.205], [0, 0, -0.7], [0.06, 0.62, 0.03]),
    P('metal', CYL, iron, [0, 0.29, 0.225], [Math.PI / 2, 0, 0], [0.055, 0.02, 0.055]),
    P('fur', shaggy(torus(0.22, 0.09, TAU, 8, 20), 0.07), fur, [0, 0.49, -0.01], [Math.PI / 2, 0, 0], [1.12, 1, 0.9]),
  ];
  kit(R.chest, chest);
  kit(R.armL, [ // spiked pauldron
    P('iron', DOME, iron, [0.02, 0.02, 0], [0, 0, -0.35], [0.15, 0.12, 0.15]),
    P('iron', torus(0.15, 0.015, TAU, 6, 20), 0x5c5650, [0.02, 0.0, 0], [Math.PI / 2, 0.35, 0]),
    P('metal', CONE, 0xcfc8bc, [0.07, 0.12, 0.05], [0, 0, -0.5], [0.025, 0.11, 0.025]),
    P('metal', CONE, 0xcfc8bc, [0.07, 0.12, -0.06], [0, 0, -0.5], [0.025, 0.11, 0.025]),
    P('metal', CONE, 0xcfc8bc, [0.1, 0.06, 0], [0, 0, -0.9], [0.025, 0.1, 0.025]),
  ]);
  for (const el of [R.elbowL, R.elbowR]) kit(el, [
    P('leather', frustum(0.085, 0.075, 0.16, false), lea, [0, -0.15, 0]),
    P('fur', shaggy(torus(0.085, 0.03, TAU, 6, 14), 0.03), fur2, [0, -0.07, 0], [Math.PI / 2, 0, 0]),
  ]);
  for (const kn of [R.kneeL, R.kneeR]) kit(kn, [
    P('iron', SPH, iron, [0, 0.01, 0.06], [0, 0, 0], [0.07, 0.08, 0.05]),
    P('fur', shaggy(torus(0.08, 0.035, TAU, 6, 14), 0.035), fur, [0, -R.shin + 0.08, 0], [Math.PI / 2, 0, 0]),
    P('leather', frustum(0.075, 0.08, 0.12, false), lea, [0, -R.shin + 0.02, 0]),
  ]);
  const head = [
    P('chitin', SPH, c, [0, 0.14, 0.02], [0, 0, 0], [0.24, 0.21, 0.22]),
    P('chitin', SPH, dk, [0, 0.04, 0.16], [0, 0, 0], [0.13, 0.09, 0.09]),
    P('chitin', BOX, 0x3a1208, [0.078, 0.2, 0.222], [0.2, 0, -0.42], [0.11, 0.03, 0.05]),
    P('chitin', BOX, 0x3a1208, [-0.078, 0.2, 0.222], [0.2, 0, 0.42], [0.11, 0.03, 0.05]),
    P('gloss', tube([[0.06, 0.03, 0.17], [0.07, -0.02, 0.24], [0.02, -0.04, 0.28]], 0.028, 0.01, 8, 6), 0x3a160a),
    P('gloss', tube([[-0.06, 0.03, 0.17], [-0.07, -0.02, 0.24], [-0.02, -0.04, 0.28]], 0.028, 0.01, 8, 6), 0x3a160a),
    // horned helmet
    P('iron', DOME, iron, [0, 0.218, 0.0], [-0.08, 0, 0], [0.255, 0.2, 0.25]),
    P('iron', CYLo, 0x6a655e, [0, 0.226, 0.0], [-0.08, 0, 0], [0.262, 0.05, 0.258]),
    P('iron', BOX, 0x6a655e, [0, 0.355, 0.02], [-0.1, 0, 0], [0.04, 0.05, 0.46]),
    P('iron', BOX, iron, [0, 0.165, 0.262], [0.15, 0, 0], [0.034, 0.1, 0.025]),
    P('matte', tube([[0.22, 0.285, 0], [0.33, 0.325, 0.02], [0.41, 0.435, 0.05], [0.39, 0.575, 0.1]], 0.055, 0.008, 14, 9), horn),
    P('matte', tube([[-0.22, 0.285, 0], [-0.33, 0.325, 0.02], [-0.41, 0.435, 0.05], [-0.39, 0.575, 0.1]], 0.055, 0.008, 14, 9), horn),
  ];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; head.push(P('metal', SPHlo, 0xb0aaa0, [Math.sin(a) * 0.262, 0.23, Math.cos(a) * 0.258], [0, 0, 0], 0.016)); }
  eyes(head, { x: 0.088, y: 0.14, z: 0.2, r: 0.053, white: 0xf0e2c4, pupil: 0x140805 });
  kit(R.head, head);
  antennae(R, c, [[0, 0.04, 0], [0.02, 0.16, -0.02], [0.06, 0.3, -0.04], [0.12, 0.4, 0.04], [0.16, 0.45, 0.14]], 0.02);
  // great axe: haft along +y in weapon space
  const blade = [[0.02, 0.07], [0.12, 0.1], [0.24, 0.2], [0.33, 0.25], [0.36, 0.1], [0.37, 0], [0.36, -0.1], [0.33, -0.25], [0.24, -0.2], [0.12, -0.1], [0.02, -0.07]];
  const edge = [[0.33, 0.25], [0.36, 0.1], [0.37, 0], [0.36, -0.1], [0.33, -0.25], [0.305, -0.215], [0.333, -0.09], [0.342, 0], [0.333, 0.09], [0.305, 0.215]];
  const flip = (pts) => pts.map(([x, y]) => [-x * 1.15, y * 1.15]).reverse();
  const wep = [
    P('matte', CYL, wood, [0, -0.13, 0], [0, 0, 0], [0.03, 1.36, 0.03]),
    P('leather', CYL, 0x3a2414, [0, 0.0, 0], [0, 0, 0], [0.036, 0.2, 0.036]),
    P('leather', CYL, 0x3a2414, [0, -0.38, 0], [0, 0, 0], [0.036, 0.22, 0.036]),
    P('iron', SPHlo, iron, [0, -0.82, 0], [0, 0, 0], 0.045),
    P('iron', BOX, iron, [0, 0.4, 0], [0, 0, 0], [0.09, 0.2, 0.06]),
    P('metal', extrude(flip(blade), 0.03), steel, [-0.03, 0.4, 0]),
    P('glow', extrude(flip(edge), 0.036, 0), hdr(0xdfe6ee, 0.95), [-0.03, 0.4, 0]),
    P('iron', CONE, iron, [0.11, 0.4, 0], [0, 0, -Math.PI / 2], [0.035, 0.16, 0.035]),
    P('iron', CONE, iron, [0, 0.57, 0], [0, 0, 0], [0.03, 0.14, 0.03]),
  ];
  kit(R.weapon, wep);
  R.weapon.position.set(0, -0.03, 0.04);
  return R;
}
function wingShape(len, h) {
  return [[0, 0], [len * 0.2, h * 0.35], [len * 0.45, h * 0.75], [len * 0.7, h * 0.98], [len, h * 1.1], [len * 0.86, h * 0.72], [len * 0.95, h * 0.62], [len * 0.72, h * 0.4], [len * 0.82, h * 0.28], [len * 0.55, h * 0.12], [len * 0.6, 0], [len * 0.3, -h * 0.08]];
}
function buildValkyrie() {
  const R = makeRig({ shoulder: 0.26, neck: 0.6 });
  const c = 0x1a1a21, silver = 0xb8bec8, steel = 0x8e95a0, gold = 0xd8a845, blue = 0x2d60b0, lea = 0x4a2e1a;
  antLimbs(R, c, { limb: 0.066, arm: 0.06, hand: silver, handFin: 'metal', foot: silver, claw: steel });
  kit(R.hips, [
    P('chitin', SPH, c, [0, 0.02, 0], [0, 0, 0], [0.2, 0.14, 0.16]),
    P('chitin', SPH, 0x7a3e17, [0, 0.04, -0.2], [-0.45, 0, 0], [0.16, 0.15, 0.2]),
    P('leather', torus(0.2, 0.035, TAU, 8, 28), lea, [0, 0.09, 0], [Math.PI / 2, 0, 0], [1, 0.85, 1]),
    P('metal', BOX, gold, [0, 0.09, 0.185], [0, 0, 0], [0.07, 0.06, 0.03]),
    P('cloth', BOX, blue, [0, -0.17, 0.17], [0.1, 0, 0], [0.2, 0.42, 0.02]),
    P('metal', BOX, gold, [0.105, -0.17, 0.175], [0.1, 0, 0], [0.018, 0.42, 0.022]),
    P('metal', BOX, gold, [-0.105, -0.17, 0.175], [0.1, 0, 0], [0.018, 0.42, 0.022]),
    P('metal', BOX, gold, [0, -0.385, 0.195], [0.1, 0, 0], [0.22, 0.02, 0.022]),
    P('metal', DOME, silver, [0.17, -0.04, 0.02], [0, 0, -0.5], [0.12, 0.1, 0.14]),
    P('metal', DOME, silver, [-0.17, -0.04, 0.02], [0, 0, 0.5], [0.12, 0.1, 0.14]),
  ]);
  kit(R.chest, [
    P('chitin', SPH, c, [0, 0.27, 0], [0, 0, 0], [0.24, 0.27, 0.18]),
    P('metal', SPH, silver, [0, 0.3, 0.035], [0, 0, 0], [0.245, 0.235, 0.19]),
    P('metal', SPH, silver, [0.075, 0.34, 0.13], [0, 0, 0], [0.11, 0.1, 0.08]),
    P('metal', SPH, silver, [-0.075, 0.34, 0.13], [0, 0, 0], [0.11, 0.1, 0.08]),
    P('metal', torus(0.14, 0.018, TAU, 6, 24), gold, [0, 0.47, 0.02], [Math.PI / 2 - 0.25, 0, 0]),
    P('metal', torus(0.19, 0.016, TAU, 6, 24), gold, [0, 0.13, 0.01], [Math.PI / 2, 0, 0]),
    P('glow', OCTA, hdr(0x3a8cff, 2.2), [0, 0.33, 0.235], [0, 0, 0], [0.025, 0.035, 0.015]),
    P('chitin', SPH, c, [0, 0.53, 0.02], [0, 0, 0], [0.09, 0.08, 0.09]),
    P('cloth', torus(0.2, 0.05, TAU, 8, 22), blue, [0, 0.47, -0.02], [Math.PI / 2, 0, 0], [1.05, 1, 0.8]),
  ]);
  // cape, pivoting at the shoulders
  const capeG = new THREE.Group(); capeG.position.set(0, 0.48, -0.06); R.chest.add(capeG); R.cape = capeG;
  kit(capeG, [P('cloth', new THREE.CylinderGeometry(0.24, 0.5, 1.12, 22, 6, true, Math.PI * 0.42, Math.PI * 1.16), blue, [0, -0.56, -0.02])]);
  for (const [arm, s] of [[R.armL, 1], [R.armR, -1]]) kit(arm, [
    P('metal', DOME, silver, [s * 0.02, 0.03, 0], [0, 0, -s * 0.35], [0.13, 0.11, 0.13]),
    P('metal', DOME, silver, [s * 0.04, -0.03, 0], [0, 0, -s * 0.5], [0.12, 0.08, 0.12]),
    P('metal', torus(0.13, 0.012, TAU, 6, 20), gold, [s * 0.02, 0.025, 0], [Math.PI / 2, s * 0.35, 0]),
  ]);
  for (const el of [R.elbowL, R.elbowR]) kit(el, [P('metal', frustum(0.075, 0.065, 0.2, false), silver, [0, -0.15, 0]), P('metal', torus(0.075, 0.012, TAU, 6, 16), gold, [0, -0.05, 0], [Math.PI / 2, 0, 0])]);
  for (const kn of [R.kneeL, R.kneeR]) kit(kn, [
    P('metal', SPH, silver, [0, 0.01, 0.05], [0, 0, 0], [0.07, 0.075, 0.055]),
    P('metal', frustum(0.072, 0.062, 0.26, false), silver, [0, -0.19, 0.005]),
    P('metal', torus(0.072, 0.01, TAU, 6, 16), gold, [0, -0.07, 0.005], [Math.PI / 2, 0, 0]),
  ]);
  const wing = wingShape(0.26, 0.17);
  const head = [
    P('chitin', SPH, c, [0, 0.14, 0.02], [0, 0, 0], [0.21, 0.2, 0.2]),
    P('chitin', SPH, c, [0, 0.05, 0.12], [0, 0, 0], [0.12, 0.09, 0.1]),
    P('metal', DOME, silver, [0, 0.205, -0.01], [-0.1, 0, 0], [0.228, 0.2, 0.228]),
    P('metal', CYLo, steel, [0, 0.212, -0.01], [-0.1, 0, 0], [0.232, 0.045, 0.232]),
    P('metal', BOX, silver, [0, 0.3, 0.18], [0.5, 0, 0], [0.045, 0.1, 0.03]),
    P('glow', OCTA, hdr(0x4aa0ff, 2.6), [0, 0.292, 0.215], [0, 0, 0], [0.028, 0.04, 0.02]),
    P('metal', BOX, silver, [0.17, 0.1, 0.1], [0, -0.5, 0], [0.04, 0.13, 0.08]),
    P('metal', BOX, silver, [-0.17, 0.1, 0.1], [0, 0.5, 0], [0.04, 0.13, 0.08]),
    P('metal', extrude(wing, 0.02), silver, [0.21, 0.25, -0.04], [0.15, -Math.PI / 2 + 0.25, 0.35]),
    P('metal', extrude(wing.map(([x, y]) => [-x, y]).reverse(), 0.02), silver, [-0.21, 0.25, -0.04], [0.15, Math.PI / 2 - 0.25, -0.35]),
  ];
  eyes(head, { x: 0.086, y: 0.13, z: 0.165, r: 0.064, white: 0xf0e8dc, iris: 0x6a3416, pupil: 0x080403 });
  smile(head, 0x7a3a28, 0.045, 0.215, 0.045);
  kit(R.head, head);
  antennae(R, c, [[0, 0.05, -0.02], [0.01, 0.2, -0.05], [0.04, 0.34, -0.06], [0.1, 0.45, 0.03], [0.13, 0.5, 0.14]], 0.016);
  // sword (blade along +y in weapon space)
  kit(R.weapon, [
    P('metal', extrude([[0, 0], [0.04, 0.02], [0.038, 0.62], [0, 0.74], [-0.038, 0.62], [-0.04, 0.02]], 0.016), 0xe4e8ee, [0, 0.07, 0]),
    P('metal', BOX, gold, [0, 0.06, 0], [0, 0, 0], [0.22, 0.03, 0.04]),
    P('metal', SPHlo, gold, [0.11, 0.06, 0], [0, 0, 0], 0.025), P('metal', SPHlo, gold, [-0.11, 0.06, 0], [0, 0, 0], 0.025),
    P('leather', CYL, lea, [0, -0.02, 0], [0, 0, 0], [0.022, 0.15, 0.022]),
    P('metal', SPHlo, gold, [0, -0.11, 0], [0, 0, 0], 0.03),
  ]);
  R.weapon.position.set(0, -0.03, 0.03);
  // round shield on the left forearm
  const sh = new THREE.Group(); sh.position.set(0.1, -0.15, 0.05); sh.rotation.set(0, 0.55, 0); R.elbowL.add(sh); R.shield = sh;
  const shield = [
    P('metal', CYL, silver, [0, 0, 0], [Math.PI / 2, 0, 0], [0.31, 0.04, 0.31]),
    P('metal', torus(0.31, 0.024, TAU, 8, 36), steel, [0, 0, 0.012]),
    P('metal', torus(0.21, 0.01, TAU, 6, 32), steel, [0, 0, 0.022]),
    P('metal', SPH, silver, [0, 0, 0.03], [0, 0, 0], [0.07, 0.07, 0.04]),
    P('metal', extrude(wingShape(0.16, 0.1), 0.012), 0xe8ecf2, [0.02, -0.03, 0.028], [0, 0, 0.2]),
    P('metal', extrude(wingShape(0.16, 0.1).map(([x, y]) => [-x, y]).reverse(), 0.012), 0xe8ecf2, [-0.02, -0.03, 0.028], [0, 0, -0.2]),
  ];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; shield.push(P('metal', SPHlo, 0xe0e4ea, [Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.028], [0, 0, 0], 0.014)); }
  kit(sh, shield);
  return R;
}
const ROBE_MAT = new THREE.MeshStandardMaterial({ map: robeTexture(), roughness: 0.88, side: THREE.DoubleSide });
function buildWizard() {
  const R = makeRig({ shoulder: 0.25, neck: 0.58 });
  const c = 0xb98858, dk = 0x8a5c34, purple = 0x5a2f90, purple2 = 0x43216e, gold = 0xd8b35a, beard = 0xe8e2d4, wood = 0x5e3d22;
  antLimbs(R, c, { limb: 0.06, arm: 0.055, claw: 0x4a2a14 });
  kit(R.hips, [P('chitin', SPH, 0x9a6a3c, [0, 0.0, -0.32], [-0.4, 0, 0], [0.2, 0.18, 0.28])]);
  // robe: a lathe from hem to neck, hung from the hips so the legs move underneath
  const robe = new THREE.Mesh(lathe([[0.4, -0.82], [0.37, -0.66], [0.32, -0.42], [0.27, -0.18], [0.245, 0.02], [0.25, 0.16], [0.27, 0.3], [0.255, 0.45], [0.2, 0.56], [0.12, 0.62]], 30), ROBE_MAT);
  robe.castShadow = robe.receiveShadow = true; R.hips.add(robe); R.robe = robe;
  kit(R.hips, [
    P('leather', torus(0.252, 0.03, TAU, 8, 30), 0x5a3418, [0, 0.07, 0], [Math.PI / 2, 0, 0]),
    P('metal', BOX, gold, [0, 0.07, 0.25], [0, 0, 0], [0.06, 0.055, 0.02]),
    P('leather', BOX, 0x6a4220, [0.2, -0.02, 0.15], [0, 0.6, 0], [0.09, 0.11, 0.05]),
    P('glow', SPH, hdr(0x3aa8ff, 1.4), [-0.13, -0.06, 0.22], [0, 0, 0], 0.055),
    P('glow', SPH, hdr(0x5ab8ff, 1.4), [-0.2, -0.04, 0.16], [0, 0, 0], 0.048),
    P('gloss', CYL, 0xcfe6ff, [-0.13, 0.0, 0.22], [0, 0, 0], [0.016, 0.05, 0.016]),
    P('gloss', CYL, 0xcfe6ff, [-0.2, 0.02, 0.16], [0, 0, 0], [0.014, 0.045, 0.014]),
  ]);
  kit(R.chest, [P('cloth', shaggy(torus(0.17, 0.065, TAU, 8, 24), 0.015), purple2, [0, 0.5, -0.02], [Math.PI / 2 - 0.2, 0, 0]), P('metal', torus(0.17, 0.012, TAU, 6, 24), gold, [0, 0.53, 0.0], [Math.PI / 2 - 0.2, 0, 0], [1.2, 1.2, 1]), P('metal', SPHlo, gold, [0, 0.47, 0.2], [0, 0, 0], 0.03)]);
  for (const [arm, el] of [[R.armL, R.elbowL], [R.armR, R.elbowR]]) {
    kit(arm, [P('cloth', frustum(0.08, 0.1, 0.32, true), purple, [0, -0.13, 0]), P('cloth', SPH, purple, [0, 0, 0], [0, 0, 0], 0.1)]);
    kit(el, [P('cloth', frustum(0.09, 0.16, 0.3, true), purple, [0, -0.14, 0]), P('metal', torus(0.16, 0.014, TAU, 6, 22), gold, [0, -0.29, 0], [Math.PI / 2, 0, 0])]);
  }
  for (const h of [R.handL, R.handR]) kit(h, [0, 1, 2].map((i) => P('chitin', caps(0.018, 0.08), c, [(i - 1) * 0.035, -0.08, 0.02], [0.2, 0, (i - 1) * 0.25])));
  const head = [
    P('chitin', SPH, c, [0, 0.13, 0.0], [0, 0, 0], [0.2, 0.19, 0.2]),
    P('chitin', SPH, c, [0, 0.07, 0.15], [0.3, 0, 0], [0.105, 0.1, 0.14]),
    P('chitin', SPH, dk, [0, 0.03, 0.27], [0, 0, 0], [0.04, 0.03, 0.03]),
    P('chitin', DOME, c, [0.078, 0.175, 0.155], [-0.25, 0, 0], [0.05, 0.05, 0.05]),
    P('chitin', DOME, c, [-0.078, 0.175, 0.155], [-0.25, 0, 0], [0.05, 0.05, 0.05]),
    P('fur', shaggy(SPHlo, 0.25, 5), beard, [0.085, 0.225, 0.16], [0, 0, -0.3], [0.06, 0.025, 0.03]),
    P('fur', shaggy(SPHlo, 0.25, 5), beard, [-0.085, 0.225, 0.16], [0, 0, 0.3], [0.06, 0.025, 0.03]),
    P('matte', tube([[0.04, 0.06, 0.25], [0.12, 0.04, 0.26], [0.2, -0.04, 0.22], [0.23, -0.2, 0.2], [0.21, -0.32, 0.18]], 0.016, 0.004, 16, 6), beard),
    P('matte', tube([[-0.04, 0.06, 0.25], [-0.12, 0.04, 0.26], [-0.2, -0.04, 0.22], [-0.23, -0.2, 0.2], [-0.21, -0.32, 0.18]], 0.016, 0.004, 16, 6), beard),
    P('fur', shaggy(SPHlo, 0.2, 6), beard, [0, -0.02, 0.17], [0, 0, 0], [0.06, 0.08, 0.04]),
  ];
  eyes(head, { x: 0.078, y: 0.165, z: 0.155, r: 0.04, white: 0xe8dcc0, iris: 0x5a3214, pupil: 0x0a0503 });
  // pointed hat with a drooping tip
  const cone = new THREE.ConeGeometry(0.21, 0.66, 26, 12, true);
  { const p = cone.attributes.position; for (let i = 0; i < p.count; i++) { const t = clamp((p.getY(i) + 0.33) / 0.66, 0, 1); p.setZ(i, p.getZ(i) - 0.26 * Math.pow(t, 2.4)); p.setY(i, p.getY(i) - 0.06 * Math.pow(t, 3)); } cone.computeVertexNormals(); }
  kit(R.head, head);
  const hatG = new THREE.Group(); hatG.position.set(0, 0.29, -0.02); hatG.rotation.x = -0.34; R.head.add(hatG);
  const hat = [
    P('cloth', CYL, purple, [0, 0, 0], [0, 0, 0], [0.36, 0.02, 0.36]),
    P('cloth', cone, purple, [0, 0.33, -0.03]),
    P('leather', CYLo, 0x5a3418, [0, 0.045, -0.005], [0, 0, 0], [0.205, 0.06, 0.205]),
    P('metal', SPHlo, gold, [0, 0.045, 0.205], [0, 0, 0], [0.03, 0.03, 0.012]),
  ];
  for (let i = 0; i < 7; i++) { // stars on the cone's surface
    const t = (0.1 + i * 0.065) / 0.66, r = 0.21 * (1 - t) + 0.006, a = Math.sin(i * 2.1) * 1.1;
    hat.push(P('glow', OCTA, hdr(0xffd77a, 1.3), [Math.sin(a) * r, t * 0.66 - 0.06 * t ** 3, -0.03 + Math.cos(a) * r - 0.26 * t ** 2.4], [0, i, 0], 0.016));
  }
  kit(hatG, hat);
  R.antL.position.set(0.12, 0.36, 0.08); R.antR.position.set(-0.12, 0.36, 0.08);
  antennae(R, c, [[0, 0, 0], [0.04, 0.1, 0.0], [0.1, 0.22, 0.0], [0.18, 0.3, 0.06], [0.24, 0.34, 0.15]], 0.014);
  // staff: gnarled, with a glowing crystal (along +y in weapon space)
  const staffPts = [[0, -0.95, 0], [0.02, -0.5, 0.01], [-0.015, 0, 0], [0.02, 0.4, -0.01], [-0.01, 0.75, 0.01], [0.015, 0.95, 0]];
  kit(R.weapon, [
    P('matte', tube(staffPts, 0.036, 0.026, 24, 8), wood),
    P('matte', tube([[0.015, 0.92, 0], [0.07, 1.0, 0.02], [0.05, 1.1, 0.0], [0.0, 1.16, 0]], 0.016, 0.006, 8, 5), wood),
    P('matte', tube([[0.0, 0.92, 0.01], [-0.06, 1.0, 0.04], [-0.05, 1.1, 0.02], [0.0, 1.17, 0.01]], 0.016, 0.006, 8, 5), wood),
    P('matte', tube([[0.005, 0.92, -0.01], [0.0, 1.0, -0.07], [0.0, 1.1, -0.05], [0.0, 1.18, 0.0]], 0.016, 0.006, 8, 5), wood),
    P('glow', OCTA, hdr(0x78e6ff, 3.2), [0, 1.08, 0], [0, 0.4, 0], [0.065, 0.15, 0.065]),
  ]);
  R.crystalTip = V3(0, 1.08, 0);
  R.weapon.position.set(0, -0.06, 0.05);
  return R;
}
function buildArcher() {
  const R = makeRig({ thigh: 0.4, shin: 0.4, shoulder: 0.24, neck: 0.58 });
  const c = 0x86b83c, dk = 0x5a8a24, belly = 0xbad66a, tunic = 0x4f8a2c, tunic2 = 0x3c6c20, lea = 0x6b4426, lea2 = 0x4a2c16;
  antLimbs(R, c, { limb: 0.055, arm: 0.05, hand: lea, handFin: 'leather', claw: dk });
  kit(R.hips, [P('chitin', SPH, c, [0, 0.0, -0.34], [-0.35, 0, 0], [0.18, 0.17, 0.34]), P('chitin', SPH, belly, [0, -0.06, -0.3], [-0.35, 0, 0], [0.15, 0.12, 0.28])]);
  // tunic with a zig-zag hem
  const tun = lathe([[0.27, -0.26], [0.25, -0.12], [0.225, 0.04], [0.235, 0.2], [0.24, 0.34], [0.2, 0.47], [0.12, 0.54]], 24);
  { const p = tun.attributes.position; for (let i = 0; i < p.count; i++) { if (Math.abs(p.getY(i) + 0.26) < 1e-4 && (Math.floor(i / 7) % 2)) p.setY(i, -0.17); } tun.computeVertexNormals(); }
  const chest = [
    P('chitin', SPH, c, [0, 0.27, 0], [0, 0, 0], [0.21, 0.25, 0.17]),
    P('cloth', tun, tunic, [0, 0, 0]),
    P('leather', torus(0.235, 0.03, TAU, 8, 28), lea, [0, 0.06, 0], [Math.PI / 2, 0, 0]),
    P('metal', BOX, 0xc8a050, [0, 0.06, 0.235], [0, 0, 0], [0.05, 0.045, 0.02]),
    P('leather', BOX, lea2, [0, 0.27, 0.03], [0, 0, 0.72], [0.045, 0.72, 0.42]),
    P('chitin', SPH, c, [0, 0.53, 0.02], [0, 0, 0], [0.08, 0.07, 0.08]),
  ];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; chest.push(P('cloth', CONE, tunic2, [Math.sin(a) * 0.15, 0.47, Math.cos(a) * 0.13], [Math.cos(a) * 1.9, 0, -Math.sin(a) * 1.9], [0.05, 0.12, 0.02])); }
  // quiver with arrows
  chest.push(P('leather', CYL, lea, [0.08, 0.32, -0.22], [0.25, 0, -0.35], [0.075, 0.5, 0.075]), P('leather', torus(0.075, 0.012, TAU, 6, 14), lea2, [0.155, 0.55, -0.16], [Math.PI / 2 + 0.25, 0, -0.35]));
  for (let i = 0; i < 4; i++) {
    const ox = 0.15 + (i % 2) * 0.03, oz = -0.17 + (i > 1 ? 0.03 : -0.02);
    chest.push(P('matte', CYL, 0xd8c8a0, [ox + 0.04, 0.68, oz], [0.25, 0, -0.35], [0.008, 0.3, 0.008]), P('matte', CONE, 0xf4f0e6, [ox + 0.08, 0.78, oz + 0.03], [0.25, 0, -0.35], [0.035, 0.09, 0.008]));
  }
  kit(R.chest, chest);
  for (const el of [R.elbowL, R.elbowR]) kit(el, [P('leather', frustum(0.06, 0.055, 0.16, false), lea, [0, -0.17, 0])]);
  for (const arm of [R.armL, R.armR]) kit(arm, [P('cloth', frustum(0.065, 0.085, 0.16, true), tunic, [0, -0.06, 0])]);
  const head = [
    P('chitin', SPH, c, [0, 0.14, 0.02], [0, 0, 0], [0.21, 0.2, 0.21]),
    P('chitin', SPH, c, [0, 0.07, 0.14], [0, 0, 0], [0.13, 0.1, 0.11]),
  ];
  eyes(head, { x: 0.095, y: 0.165, z: 0.15, r: 0.07, white: 0xf6f4ea, iris: 0x5a9a2c, pupil: 0x060805 });
  smile(head, 0x3a5a18, 0.06, 0.245, 0.05);
  head.push( // feathered cap
    P('cloth', DOME, 0x5f9a34, [0, 0.25, -0.02], [-0.2, 0, 0], [0.235, 0.17, 0.27]),
    P('cloth', CONE, 0x5f9a34, [0, 0.33, -0.28], [-1.85, 0, 0], [0.12, 0.3, 0.09]),
    P('cloth', torus(0.235, 0.035, TAU, 8, 28), 0x4f8a2c, [0, 0.26, -0.02], [Math.PI / 2 - 0.2, 0, 0], [1, 1.12, 1]),
    P('matte', extrude([[0, 0], [0.04, 0.05], [0.06, 0.18], [0.04, 0.32], [0, 0.38], [-0.02, 0.2]], 0.012), 0xf0ece0, [-0.16, 0.3, -0.06], [-0.9, 0.3, 0.55]),
    P('matte', extrude([[0, 0], [0.03, 0.04], [0.035, 0.09], [0, 0.11], [-0.015, 0.05]], 0.014), 0xc23a2a, [-0.25, 0.47, -0.25], [-0.9, 0.3, 0.55]),
  );
  kit(R.head, head);
  R.antL.position.set(0.06, 0.36, 0.0); R.antR.position.set(-0.06, 0.36, 0.0);
  antennae(R, c, [[0, 0, 0], [0.02, 0.18, -0.04], [0.06, 0.36, -0.06], [0.14, 0.5, 0.02], [0.2, 0.58, 0.12]], 0.015);
  // bow in the left hand (along +y, bending forward to +z)
  const bowPts = [[0, -0.6, 0.06], [0, -0.48, 0.0], [0, -0.25, 0.1], [0, 0, 0.14], [0, 0.25, 0.1], [0, 0.48, 0.0], [0, 0.6, 0.06]];
  kit(R.offhand, [
    P('matte', tube(bowPts, 0.024, 0.024, 30, 7), 0x6a3e1c),
    P('leather', CYL, lea2, [0, 0, 0.14], [0, 0, 0], [0.03, 0.12, 0.03]),
    P('matte', CYL, 0xece2c8, [0, 0, 0.0], [0, 0, 0], [0.004, 1.06, 0.004]),
  ], false);
  R.offhand.position.set(0, -0.04, 0.03);
  return R;
}
const HERO_BUILD = { barbarian: buildBarbarian, valkyrie: buildValkyrie, wizard: buildWizard, archer: buildArcher };
const HEROES = {
  barbarian: { name: 'Barbarian', img: 'hero-barbarian.jpg', speed: 5.0, armor: 0.2, shot: null, rate: 0.5, reach: 1.75, melee: 48, swing: 'axe', special: { name: 'Whirlwind', cd: 8 }, magic: 0.55, pose: { armR: [-0.55, 0, 0.35], elbowR: [-1.25, 0, 0], weapon: [1.921, -0.053, 0.39], armL: [-0.15, 0.7, -0.85], elbowL: [-0.05, 0, 0] },
    blurb: 'Barbarian: a red ant from the deep tunnels. Fights up close with a great axe that hits hardest of all. Special: Whirlwind, a spinning strike on every insect around.' },
  valkyrie: { name: 'Valkyrie', img: 'hero-valkyrie.jpg', speed: 5.4, armor: 0.45, shot: null, rate: 0.36, reach: 1.6, melee: 34, swing: 'sword', special: { name: 'Shield charge', cd: 7 }, magic: 0.6, pose: { armR: [-0.3, 0, -0.22], elbowR: [-0.45, 0, 0], weapon: [0.9, 0, 0], armL: [-0.45, 0, 0.25], elbowL: [-1.1, 0, 0] },
    blurb: 'Valkyrie: a black ant in silver armour. The best protection of the four, with a fast, sure sword. Special: Shield charge, a dash that bowls insects aside.' },
  wizard: { name: 'Wizard', img: 'hero-wizard.jpg', speed: 5.0, armor: 0, shot: { kind: 'bolt', dmg: 20, speed: 16, rate: 0.36, r: 0.32, pierce: 2 }, melee: 14, special: { name: 'Chain lightning', cd: 9 }, magic: 1, pose: { armR: [-0.35, 0, -0.12], elbowR: [-0.75, 0, 0], weapon: [0.85, 0, 0.05], armL: [-0.7, 0, 0.55], elbowL: [-1.25, 0, 0] },
    blurb: 'Wizard: an old ant sage. Magic bolts pass through foes and potions are strongest. Fragile, so keep your distance. Special: Chain lightning.' },
  archer: { name: 'Archer', img: 'hero-archer.jpg', speed: 6.6, armor: 0.1, shot: { kind: 'arrow', dmg: 14, speed: 22, rate: 0.19, r: 0.28 }, melee: 12, special: { name: 'Arrow volley', cd: 6 }, magic: 0.75, pose: { armR: [-0.1, 0, -0.12], elbowR: [-0.3, 0, 0], weapon: [0, 0, 0], armL: [-0.35, 0, 0.2], elbowL: [-0.7, 0, 0], offhand: [0.75, 1.05, 0] },
    blurb: 'Archer: a nimble green ant from the garden edge. The quickest feet and the fastest bow, but light on armour. Special: Arrow volley, a wide fan of arrows.' },
};
const HERO_KEYS = Object.keys(HEROES);
const heroes = {};
for (const k of HERO_KEYS) {
  const R = HERO_BUILD[k]();
  R.key = k; R.phase = 0; R.atk = 0; R.move = 0; R.flourish = 0;
  R.meshes = []; R.root.traverse((o) => { if (o.isMesh) { R.meshes.push(o); o.userData.mat = o.material; o.userData.hero = k; } });
  R.root.scale.setScalar(1.05);
  scene.add(R.root);
  heroes[k] = R;
}
const setRot = (o, v) => { if (v) o.rotation.set(v[0], v[1], v[2]); };
function animateHero(R, dt, t) {
  const pose = HEROES[R.key].pose, s = R.move;
  R.phase += dt * (3 + s * 7.5) * (s > 0.05 ? 1 : 0);
  const ph = R.phase, legA = (R.key === 'wizard' ? 0.42 : 0.68) * s;
  R.legL.rotation.x = -Math.sin(ph) * legA; R.legR.rotation.x = Math.sin(ph) * legA;
  R.kneeL.rotation.x = (0.12 + Math.max(0, Math.cos(ph)) * 0.85) * s;
  R.kneeR.rotation.x = (0.12 + Math.max(0, -Math.cos(ph)) * 0.85) * s;
  R.body.position.y = Math.abs(Math.sin(ph)) * 0.05 * s;
  R.hips.rotation.y = Math.sin(ph) * 0.08 * s;
  R.chest.rotation.set((R.key === 'wizard' ? 0.1 : 0.04) + s * 0.1, -Math.sin(ph) * 0.12 * s, 0);
  const breathe = REDUCED ? 0 : Math.sin(t * 2.1 + R.key.length);
  R.chest.position.y = 0.05 + breathe * 0.006;
  setRot(R.armL, pose.armL); setRot(R.armR, pose.armR); setRot(R.elbowL, pose.elbowL); setRot(R.elbowR, pose.elbowR);
  setRot(R.weapon, pose.weapon); setRot(R.offhand, pose.offhand);
  const swing = R.key === 'barbarian' ? 0.15 : 1; // two hands on the axe haft
  R.armL.rotation.x += Math.sin(ph) * 0.5 * s * swing + breathe * 0.02; R.armR.rotation.x -= Math.sin(ph) * 0.4 * s * swing - breathe * 0.02;
  if (!REDUCED) {
    R.antL.rotation.set(Math.sin(t * 1.7) * 0.1, 0, Math.sin(t * 2.3) * 0.1 - s * 0.1);
    R.antR.rotation.set(Math.sin(t * 1.9 + 1) * 0.1, 0, -Math.sin(t * 2.1 + 1) * 0.1 + s * 0.1);
  }
  if (R.cape) R.cape.rotation.x = -0.12 - s * 0.35 + (REDUCED ? 0 : Math.sin(t * 2.4) * 0.04) + Math.sin(ph * 2) * 0.05 * s;
  if (R.robe) R.robe.rotation.y = Math.sin(ph) * 0.05 * s;
  // attack: 1 -> 0 over the swing
  const a = R.atk > 0 ? 1 - R.atk : -1;
  if (a >= 0) {
    const k = Math.sin(a * Math.PI); // 0 -> 1 -> 0
    if (R.key === 'barbarian') { R.armR.rotation.x = lerp(-2.7, 0.2, smooth(0, 0.6, a)); R.elbowR.rotation.x = lerp(-0.4, -0.6, a); R.chest.rotation.x += k * 0.25; }
    else if (R.key === 'valkyrie' && player.dash > 0) { R.armL.rotation.x = -1.3; R.elbowL.rotation.x = -0.6; }
    else if (R.key === 'valkyrie') { R.armR.rotation.x = -0.3 - k * 1.25; R.elbowR.rotation.x = -0.45 + k * 0.4; R.chest.rotation.y -= k * 0.35; }
    else if (R.key === 'wizard') { R.armR.rotation.x = -0.35 - k * 1.0; R.elbowR.rotation.x = -0.75 + k * 0.5; R.armL.rotation.x = -0.7 - k * 0.6; }
    else { R.armL.rotation.x = -0.35 - k * 1.15; R.elbowL.rotation.x = -0.7 + k * 0.65; R.armR.rotation.x = -0.1 - k * 1.2; R.elbowR.rotation.x = -0.3 - k * 1.4; R.offhand.rotation.x = 0.75 - k * 0.75; R.offhand.rotation.y = 1.05 * (1 - k); }
  }
  R.atk = Math.max(0, R.atk - dt * 3.4);
}

// ---------------------------------------------------------------- insects
function buildTermite() {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.2; g.add(body);
  const pale = 0xeadcbc, head = 0xc06a24, jaw = 0x2a1206;
  const parts = [
    P('chitin', SPH, head, [0, 0.03, 0.28], [0, 0, 0], [0.13, 0.11, 0.15]),
    P('gloss', tube([[0.05, 0.0, 0.4], [0.07, 0.0, 0.5], [0.02, -0.01, 0.58]], 0.025, 0.008, 8, 6), jaw),
    P('gloss', tube([[-0.05, 0.0, 0.4], [-0.07, 0.0, 0.5], [-0.02, -0.01, 0.58]], 0.025, 0.008, 8, 6), jaw),
    P('chitin', SPH, pale, [0, 0.03, 0.1], [0, 0, 0], [0.11, 0.08, 0.12]),
    P('chitin', SPH, pale, [0, 0.06, -0.19], [0, 0, 0], [0.15, 0.12, 0.24]),
    P('chitin', torus(0.14, 0.012, TAU, 6, 20), 0xd6c49c, [0, 0.06, -0.12], [0, 0, 0], [1, 0.85, 1]),
    P('chitin', torus(0.13, 0.012, TAU, 6, 20), 0xd6c49c, [0, 0.06, -0.24], [0, 0, 0], [1, 0.85, 1]),
    P('chitin', tube([[0.04, 0.08, 0.38], [0.1, 0.16, 0.45], [0.16, 0.18, 0.54]], 0.012, 0.007, 8, 5), head),
    P('chitin', tube([[-0.04, 0.08, 0.38], [-0.1, 0.16, 0.45], [-0.16, 0.18, 0.54]], 0.012, 0.007, 8, 5), head),
  ];
  kit(body, parts);
  const legs = [];
  [0.18, 0.08, -0.02].forEach((z, i) => [1, -1].forEach((s) => {
    const lg = new THREE.Group(); lg.position.set(s * 0.07, 0.0, z); body.add(lg);
    kit(lg, [P('chitin', tube([[0, 0, 0], [s * 0.14, 0.09, (1 - i) * 0.03], [s * 0.26, -0.19, (1 - i) * 0.08]], 0.022, 0.012, 8, 5), pale)], false);
    lg.userData.side = s; lg.userData.ph = i * 2.1 + (s > 0 ? 0 : Math.PI); legs.push(lg);
  }));
  g.anim = { body, legs };
  return g;
}
function buildWasp() {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 1.0; g.add(body);
  const y = 0xf2c12e, k = 0x17140f;
  kit(body, [
    P('chitin', SPH, k, [0, 0, 0.05], [0, 0, 0], [0.15, 0.14, 0.17]),
    P('chitin', SPH, y, [0, 0.02, 0.27], [0, 0, 0], [0.13, 0.12, 0.11]),
    P('gloss', SPH, 0x6a0e0a, [0.085, 0.05, 0.3], [0, 0, 0], [0.055, 0.08, 0.06]),
    P('gloss', SPH, 0x6a0e0a, [-0.085, 0.05, 0.3], [0, 0, 0], [0.055, 0.08, 0.06]),
    P('chitin', tube([[0.03, 0.1, 0.34], [0.08, 0.2, 0.4], [0.14, 0.22, 0.5]], 0.012, 0.007, 8, 5), k),
    P('chitin', tube([[-0.03, 0.1, 0.34], [-0.08, 0.2, 0.4], [-0.14, 0.22, 0.5]], 0.012, 0.007, 8, 5), k),
    P('chitin', SPH, k, [0, -0.02, -0.1], [0, 0, 0], 0.05),
  ]);
  const abd = new THREE.Group(); abd.position.set(0, -0.02, -0.12); abd.rotation.x = 0.38; body.add(abd);
  kit(abd, [
    P('chitin', SPH, y, [0, 0, -0.13], [0, 0, 0], [0.155, 0.145, 0.14]),
    P('chitin', SPH, k, [0, 0, -0.25], [0, 0, 0], [0.15, 0.14, 0.12]),
    P('chitin', SPH, y, [0, 0, -0.35], [0, 0, 0], [0.135, 0.125, 0.11]),
    P('chitin', SPH, k, [0, 0, -0.45], [0, 0, 0], [0.105, 0.095, 0.09]),
    P('chitin', CONE, k, [0, 0, -0.57], [-Math.PI / 2, 0, 0], [0.03, 0.12, 0.03]),
  ]);
  const wings = [];
  for (const s of [1, -1]) {
    const w = new THREE.Group(); w.position.set(s * 0.06, 0.12, 0.08); body.add(w);
    kit(w, [P('wing', SPH, 0xd8ecff, [s * 0.3, 0, -0.04], [0, s * 0.25, 0], [0.32, 0.008, 0.1]), P('wing', SPH, 0xd8ecff, [s * 0.2, -0.01, -0.13], [0, s * 0.5, 0], [0.2, 0.008, 0.07])], false);
    w.userData.side = s; wings.push(w);
  }
  const legs = [];
  [0.1, 0.03, -0.04].forEach((z, i) => [1, -1].forEach((s) => {
    const lg = new THREE.Group(); lg.position.set(s * 0.06, -0.08, z); body.add(lg);
    kit(lg, [P('chitin', tube([[0, 0, 0], [s * 0.1, -0.08, 0.02], [s * 0.12, -0.26, -0.05 * i]], 0.014, 0.008, 6, 5), i === 1 ? y : k)], false);
    legs.push(lg);
  }));
  g.anim = { body, legs, wings, abd };
  return g;
}
function buildBeetle() {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.36; g.add(body);
  const shell = 0x1e3a2a, jaw = 0x6a2c16;
  kit(body, [
    P('irid', SPH, shell, [0.15, 0.08, -0.16], [0, -0.05, 0], [0.3, 0.24, 0.54]),
    P('irid', SPH, shell, [-0.15, 0.08, -0.16], [0, 0.05, 0], [0.3, 0.24, 0.54]),
    P('irid', SPH, 0x173024, [0, 0.07, 0.33], [0, 0, 0], [0.34, 0.18, 0.24]),
    P('chitin', SPH, 0x2a1a12, [0, 0.03, 0.56], [0, 0, 0], [0.26, 0.13, 0.18]),
    P('glow', SPHlo, hdr(0xff3a1a, 2.2), [0.2, 0.08, 0.64], [0, 0, 0], 0.03),
    P('glow', SPHlo, hdr(0xff3a1a, 2.2), [-0.2, 0.08, 0.64], [0, 0, 0], 0.03),
    P('gloss', tube([[0.12, 0.05, 0.66], [0.3, 0.12, 0.88], [0.24, 0.15, 1.1], [0.08, 0.12, 1.2]], 0.06, 0.016, 14, 7), jaw),
    P('gloss', tube([[-0.12, 0.05, 0.66], [-0.3, 0.12, 0.88], [-0.24, 0.15, 1.1], [-0.08, 0.12, 1.2]], 0.06, 0.016, 14, 7), jaw),
    P('gloss', CONE, jaw, [0.26, 0.2, 0.92], [0.3, 0, -0.8], [0.03, 0.12, 0.03]),
    P('gloss', CONE, jaw, [-0.26, 0.2, 0.92], [0.3, 0, 0.8], [0.03, 0.12, 0.03]),
    P('chitin', tube([[0.12, 0.08, 0.66], [0.22, 0.16, 0.72], [0.3, 0.2, 0.78]], 0.014, 0.02, 6, 5), 0x2a1a12),
    P('chitin', tube([[-0.12, 0.08, 0.66], [-0.22, 0.16, 0.72], [-0.3, 0.2, 0.78]], 0.014, 0.02, 6, 5), 0x2a1a12),
  ]);
  const legs = [];
  [0.34, 0.1, -0.16].forEach((z, i) => [1, -1].forEach((s) => {
    const lg = new THREE.Group(); lg.position.set(s * 0.22, -0.04, z); body.add(lg);
    kit(lg, [P('chitin', tube([[0, 0, 0], [s * 0.22, 0.12, (1 - i) * 0.08], [s * 0.42, -0.32, (1 - i) * 0.16]], 0.04, 0.018, 8, 6), 0x1a120c)], false);
    lg.userData.side = s; lg.userData.ph = i * 2.1 + (s > 0 ? 0 : Math.PI); legs.push(lg);
  }));
  g.anim = { body, legs };
  return g;
}
function buildSpitter() {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.26; g.add(body);
  const orange = 0xd8701e, blue = 0x1b2a58;
  kit(body, [
    P('chitin', SPH, blue, [0, 0.07, -0.14], [0, 0, 0], [0.24, 0.17, 0.35]),
    P('chitin', SPH, orange, [0.1, 0.19, -0.1], [0, 0, 0], [0.06, 0.03, 0.08]),
    P('chitin', SPH, orange, [-0.1, 0.19, -0.1], [0, 0, 0], [0.06, 0.03, 0.08]),
    P('chitin', SPH, orange, [0, 0.06, 0.21], [0, 0, 0], [0.16, 0.12, 0.13]),
    P('chitin', SPH, orange, [0, 0.05, 0.36], [0, 0, 0], [0.12, 0.1, 0.1]),
    P('gloss', SPH, 0x0a0605, [0.085, 0.08, 0.4], [0, 0, 0], 0.035),
    P('gloss', SPH, 0x0a0605, [-0.085, 0.08, 0.4], [0, 0, 0], 0.035),
    P('chitin', tube([[0.05, 0.09, 0.44], [0.16, 0.2, 0.52], [0.26, 0.22, 0.66]], 0.013, 0.008, 8, 5), orange),
    P('chitin', tube([[-0.05, 0.09, 0.44], [-0.16, 0.2, 0.52], [-0.26, 0.22, 0.66]], 0.013, 0.008, 8, 5), orange),
  ]);
  const tip = new THREE.Group(); tip.position.set(0, 0.04, -0.48); body.add(tip);
  kit(tip, [P('glow', SPHlo, hdr(0xd6ff4a, 2.2), [0, 0, 0], [0, 0, 0], 0.06)], false);
  const legs = [];
  [0.22, 0.06, -0.1].forEach((z, i) => [1, -1].forEach((s) => {
    const lg = new THREE.Group(); lg.position.set(s * 0.12, -0.02, z); body.add(lg);
    kit(lg, [P('chitin', tube([[0, 0, 0], [s * 0.16, 0.08, (1 - i) * 0.04], [s * 0.3, -0.24, (1 - i) * 0.1]], 0.022, 0.012, 8, 5), orange)], false);
    lg.userData.side = s; lg.userData.ph = i * 2.1 + (s > 0 ? 0 : Math.PI); legs.push(lg);
  }));
  g.anim = { body, legs, tip };
  return g;
}
const FOES = {
  termite: { name: 'Termite', hp: 10, speed: 3.3, r: 0.36, dmg: 6, cd: 0.7, score: 10, build: buildTermite },
  wasp: { name: 'Wasp', hp: 16, speed: 4.5, r: 0.38, dmg: 8, cd: 0.8, score: 20, fly: true, build: buildWasp },
  beetle: { name: 'Stag beetle', hp: 70, speed: 2.2, r: 0.6, dmg: 16, cd: 1.0, score: 40, build: buildBeetle },
  spitter: { name: 'Bombardier beetle', hp: 28, speed: 2.7, r: 0.45, dmg: 12, cd: 2.3, score: 30, ranged: true, build: buildSpitter },
};
for (const k in FOES) FOES[k].tpl = FOES[k].build();
function cloneFoe(type) {
  const src = FOES[type].tpl, obj = src.clone(true);
  // re-map the animated groups onto the clone by walking both trees in step
  const map = new Map(), a = [], b = [];
  src.traverse((o) => a.push(o)); obj.traverse((o) => b.push(o));
  a.forEach((o, i) => map.set(o, b[i]));
  const u = src.anim;
  obj.anim = { body: map.get(u.body), legs: u.legs.map((l) => map.get(l)), wings: u.wings?.map((w) => map.get(w)), abd: u.abd && map.get(u.abd), tip: u.tip && map.get(u.tip) };
  obj.anim.legs.forEach((l, i) => { l.userData = { ...u.legs[i].userData, rest: l.rotation.clone() }; });
  obj.anim.wings?.forEach((w, i) => { w.userData = { ...u.wings[i].userData }; });
  const meshes = []; obj.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; meshes.push(o); } });
  return { obj, meshes };
}

// ---------------------------------------------------------------- nests, pickups, props
const NESTS = {
  T: { kind: 'termite', every: 1.9, name: 'Termite mound', score: 150 },
  W: { kind: 'wasp', every: 3.1, name: 'Wasp nest', score: 200 },
  B: { kind: 'beetle', every: 5.5, name: 'Beetle burrow', score: 250 },
};
function buildMound() {
  const g = new THREE.Group(), top = new THREE.Group(); g.add(top);
  const prof = []; for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push([Math.max(0.05, 0.95 * Math.pow(1 - t, 0.75) + 0.06 * Math.sin(t * 13)), t * 2.3]); }
  const geo = shaggy(lathe(prof, 22), 0.12, 4);
  const parts = [P('matte', geo, 0x9a6a3a)];
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.5, h = 0.5 + i * 0.38, rr = 0.95 * Math.pow(1 - h / 2.3, 0.75) + 0.02; parts.push(P('glow', SPHlo, 0x050302, [Math.sin(a) * rr, h, Math.cos(a) * rr], [0, a, 0], [0.11, 0.13, 0.06])); }
  for (let i = 0; i < 5; i++) { const a = i * 1.3; parts.push(P('matte', shaggy(ICO, 0.3, 3), 0x8a5c30, [Math.sin(a) * 1.0, 0.12, Math.cos(a) * 1.0], [a, a, 0], [0.25, 0.18, 0.22])); }
  kit(top, parts);
  g.userData = { top };
  return g;
}
function buildWaspNest() {
  const g = new THREE.Group(), top = new THREE.Group(); g.add(top);
  const geo = new THREE.SphereGeometry(1, 36, 28);
  geo.scale(0.82, 1.05, 0.82);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c1 = new THREE.Color(0xc4b597), c2 = new THREE.Color(0x857760), cc = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const band = 0.5 + 0.5 * Math.sin(y * 26 + Math.sin(Math.atan2(z, x) * 3) * 1.6);
    cc.copy(c1).lerp(c2, band * 0.8); cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b;
    const bulge = 1 + Math.sin(y * 26 + Math.sin(Math.atan2(z, x) * 3) * 1.6) * 0.015; pos.setXYZ(i, x * bulge, y, z * bulge);
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const nest = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  nest.position.y = 1.0; nest.castShadow = nest.receiveShadow = true; top.add(nest);
  kit(top, [
    P('glow', CYL, 0x040302, [0, 0.42, 0.62], [1.05, 0, 0], [0.17, 0.02, 0.14]),
    P('matte', shaggy(ICO, 0.3, 3), 0x5a5048, [0.7, 0.12, 0.3], [0, 0, 0], [0.3, 0.2, 0.25]),
    P('matte', shaggy(ICO, 0.3, 3), 0x5a5048, [-0.6, 0.12, -0.4], [1, 0, 0], [0.32, 0.22, 0.28]),
    P('matte', shaggy(ICO, 0.3, 3), 0x4a4038, [-0.3, 0.1, 0.65], [2, 0, 0], [0.22, 0.16, 0.2]),
  ]);
  g.userData = { top };
  return g;
}
function buildBurrow() {
  const g = new THREE.Group(), top = new THREE.Group(); g.add(top);
  const parts = [
    P('matte', shaggy(torus(0.66, 0.32, TAU, 12, 28), 0.14, 4), 0x4e3622, [0, 0.06, 0], [Math.PI / 2, 0, 0], [1, 1, 0.55]),
    P('glow', CYL, 0x020101, [0, 0.07, 0], [0, 0, 0], [0.56, 0.02, 0.56]),
  ];
  for (let i = 0; i < 7; i++) { const a = i * 0.9; parts.push(P('matte', shaggy(ICO, 0.35, 3), 0x5e5248, [Math.sin(a) * 1.05, 0.08, Math.cos(a) * 1.05], [a, i, 0], [0.16, 0.12, 0.14])); }
  kit(top, parts);
  const eyesG = new THREE.Group(); eyesG.position.y = 0.12; top.add(eyesG);
  kit(eyesG, [P('glow', SPHlo, hdr(0xff2a10, 3), [0.12, 0, 0.1], [0, 0, 0], 0.04), P('glow', SPHlo, hdr(0xff2a10, 3), [-0.12, 0, 0.1], [0, 0, 0], 0.04)], false);
  g.userData = { top, eyes: eyesG };
  return g;
}
const NEST_BUILD = { T: buildMound, W: buildWaspNest, B: buildBurrow };

function coinsParts(n, spread = 0.28) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = srand() * TAU, r = srand() * spread, stack = i < n / 2 ? 0 : (i - n / 2) * 0.03;
    parts.push(P('metal', CYL, 0xffc23c, [Math.cos(a) * r, 0.02 + stack + srand() * 0.01, Math.sin(a) * r], [srange(-0.15, 0.15), 0, srange(-0.15, 0.15)], [0.11, 0.025, 0.11]));
  }
  return parts;
}
function buildItem(ch) {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
  if (ch === '$') {
    kit(spin, [...coinsParts(9), P('glow', OCTA, hdr(0xff3a6a, 1.6), [0.05, 0.12, 0.02], [0.3, 0.5, 0], [0.06, 0.08, 0.06]), P('glow', OCTA, hdr(0x3affb0, 1.5), [-0.12, 0.08, -0.08], [0, 0.9, 0.2], [0.05, 0.07, 0.05])]);
  } else if (ch === 'C') {
    const lid = new THREE.Group(); lid.position.set(0, 0.42, -0.24);
    kit(spin, [
      P('matte', BOX, 0x6b4423, [0, 0.22, 0], [0, 0, 0], [0.8, 0.42, 0.5]),
      P('metal', BOX, 0xd8a645, [0.3, 0.22, 0], [0, 0, 0], [0.06, 0.44, 0.52]),
      P('metal', BOX, 0xd8a645, [-0.3, 0.22, 0], [0, 0, 0], [0.06, 0.44, 0.52]),
      P('metal', BOX, 0xd8a645, [0, 0.3, 0.255], [0, 0, 0], [0.12, 0.14, 0.03]),
      P('glow', BOX, 0x000000, [0, 0.27, 0.27], [0, 0, 0], [0.025, 0.05, 0.01]),
    ]);
    kit(lid, [
      P('matte', new THREE.CylinderGeometry(0.25, 0.25, 0.8, 16, 1, false, 0, Math.PI), 0x7a4e28, [0, 0, 0.24], [0, 0, Math.PI / 2]),
      P('metal', new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16, 1, false, 0, Math.PI), 0xd8a645, [0.3, 0, 0.24], [0, 0, Math.PI / 2]),
      P('metal', new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16, 1, false, 0, Math.PI), 0xd8a645, [-0.3, 0, 0.24], [0, 0, Math.PI / 2]),
    ]);
    spin.add(lid); g.userData.lid = lid;
  } else if (ch === 'K') {
    kit(spin, [
      P('metal', torus(0.11, 0.03, TAU, 8, 20), 0xffcf4a, [0, 0.2, 0]),
      P('metal', CYL, 0xffcf4a, [0, -0.06, 0], [0, 0, 0], [0.028, 0.42, 0.028]),
      P('metal', BOX, 0xffcf4a, [0.05, -0.2, 0], [0, 0, 0], [0.08, 0.04, 0.03]),
      P('metal', BOX, 0xffcf4a, [0.04, -0.12, 0], [0, 0, 0], [0.06, 0.035, 0.03]),
      P('glow', SPHlo, hdr(0xffd26a, 1.2), [0, 0.2, 0], [0, 0, 0], [0.05, 0.05, 0.02]),
    ]);
    spin.position.y = 0.75; g.userData.float = true;
  } else if (ch === 'F') {
    kit(spin, [
      P('gloss', CYL, 0xd8d0c2, [0, 0.025, 0], [0, 0, 0], [0.42, 0.04, 0.42]),
      P('gloss', SPH, 0x7c3814, [0, 0.2, 0], [0, 0.4, 0.2], [0.3, 0.19, 0.23]),
      P('gloss', SPH, 0xa8582a, [0.05, 0.28, 0.03], [0, 0.4, 0.2], [0.2, 0.1, 0.15]),
      P('gloss', SPH, 0xe7d3c2, [-0.24, 0.22, -0.08], [0, 0.4, 0], [0.09, 0.08, 0.08]),
      P('matte', CYL, 0xf0e8d8, [-0.34, 0.24, -0.13], [0, 0.4, Math.PI / 2 - 0.2], [0.03, 0.2, 0.03]),
      P('matte', SPHlo, 0xf0e8d8, [-0.45, 0.26, -0.17], [0, 0, 0], 0.045),
      P('matte', SPHlo, 0xf0e8d8, [-0.45, 0.22, -0.13], [0, 0, 0], 0.045),
      P('matte', SPHlo, 0x4a8a2a, [0.28, 0.08, 0.16], [0, 0, 0], [0.08, 0.04, 0.06]),
      P('matte', SPHlo, 0xc23a2a, [0.3, 0.08, -0.12], [0, 0, 0], 0.05),
    ]);
  } else if (ch === 'H') {
    kit(spin, [
      P('gloss', frustum(0.19, 0.17, 0.36, false, 20), 0xe69a1e, [0, 0.18, 0]),
      P('glow', SPHlo, hdr(0xffb030, 1.15), [0, 0.2, 0], [0, 0, 0], [0.12, 0.13, 0.12]),
      P('matte', SPH, 0xe8dcc0, [0, 0.38, 0], [0, 0, 0], [0.21, 0.05, 0.21]),
      P('matte', torus(0.17, 0.012, TAU, 6, 18), 0x7a4a20, [0, 0.35, 0], [Math.PI / 2, 0, 0]),
    ]);
  } else if (ch === 'P') {
    kit(spin, [
      P('glow', SPH, hdr(0x3a9cff, 1.5), [0, 0.18, 0], [0, 0, 0], 0.16),
      P('gloss', CYL, 0xcfe6ff, [0, 0.38, 0], [0, 0, 0], [0.05, 0.12, 0.05]),
      P('matte', CYL, 0x8a5a30, [0, 0.46, 0], [0, 0, 0], [0.055, 0.06, 0.055]),
      P('gloss', torus(0.06, 0.012, TAU, 6, 14), 0xcfe6ff, [0, 0.33, 0], [Math.PI / 2, 0, 0]),
    ]);
    spin.position.y = 0.25; g.userData.float = true;
  }
  return { obj: g, spin };
}
// torches
const fireMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vUv;varying float vPh;void main(){vUv=uv;vPh=dot(modelMatrix[3].xz,vec2(1.7,2.3));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uTime;varying vec2 vUv;varying float vPh;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec2 uv=vUv;float t=uTime*1.0+vPh;
    float nz=n(vec2(uv.x*5.,uv.y*4.-t*3.5))*.6+n(vec2(uv.x*10.,uv.y*8.-t*6.))*.3;
    float x=(uv.x-.5)*2.;x+=(nz-.45)*.5*uv.y;
    float w=mix(.8,.05,pow(uv.y,.8));
    float shape=1.-smoothstep(w*.55,w,abs(x));shape*=smoothstep(0.,.18,uv.y)*(1.-smoothstep(.55,1.,uv.y+nz*.25));
    vec3 col=mix(vec3(1.,.22,.02),vec3(1.,.66,.18),shape);col=mix(col,vec3(1.,.95,.75),smoothstep(.75,1.,shape)*(1.-uv.y));
    gl_FragColor=vec4(col*3.,shape);}`,
});
const torches = [];
{
  const ironMat = seeThrough(new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.5 }), { shade: false });
  const woodMat = seeThrough(new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.8 }), { shade: false });
  const flameGeo = new THREE.PlaneGeometry(0.62, 0.95); flameGeo.translate(0, 0.38, 0);
  const qCam = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(CAM_DIR, V3(), V3(0, 1, 0)));
  for (const [c, r] of torchTiles) {
    let nx = 0, nz = 0;
    if (r + 1 < MH && !solid[ti(c, r + 1)]) nz = 1; else if (c + 1 < MW && !solid[ti(c + 1, r)]) nx = 1; else if (c > 0 && !solid[ti(c - 1, r)]) nx = -1; else nz = -1;
    const g = new THREE.Group();
    g.position.set(c * T + nx * (T / 2), 0, r * T + nz * (T / 2));
    g.rotation.y = Math.atan2(nx, nz);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.04), ironMat); plate.position.set(0, 1.55, 0.02);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.32), ironMat); arm.position.set(0, 1.5, 0.17); arm.rotation.x = -0.35;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.14, 10, 1, true), ironMat); cup.position.set(0, 1.86, 0.33);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 8), woodMat); stick.position.set(0, 1.66, 0.31); stick.rotation.x = 0.28;
    for (const m of [plate, arm, cup, stick]) { m.castShadow = true; g.add(m); }
    scene.add(g);
    const flame = new THREE.Mesh(flameGeo, fireMat);
    flame.position.set(g.position.x + nx * 0.33, 1.84, g.position.z + nz * 0.33);
    flame.quaternion.copy(qCam);
    flame.renderOrder = 2;
    scene.add(flame);
    torches.push({ pos: V3(g.position.x + nx * 0.6, 2.15, g.position.z + nz * 0.6), flame, ph: srand() * 10, ember: srand() });
  }
}
// props: pillars, barrels, bones, rubble
{
  const pillarMat = wallSide;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6a4424, roughness: 0.8 });
  for (const [c, r, ch] of propTiles) {
    const x = c * T, z = r * T;
    if (ch === 'o') {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, WALL_H, 16), pillarMat); shaft.position.y = WALL_H / 2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.2), pillarMat); base.position.y = 0.15;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 1.15), pillarMat); cap.position.y = WALL_H - 0.13;
      for (const m of [shaft, base, cap]) { m.castShadow = m.receiveShadow = true; g.add(m); }
      scene.add(g);
    } else {
      const g = new THREE.Group(); g.position.set(x, 0, z);
      const parts = [];
      const barrel = (bx, bz, s) => {
        parts.push(P('matte', lathe([[0.3, 0], [0.36, 0.2], [0.38, 0.45], [0.36, 0.7], [0.3, 0.9]], 18), 0x7a4e2a, [bx, 0, bz], [0, srand() * 3, 0], s));
        parts.push(P('glow', CYL, 0x1a0e06, [bx, 0.9 * s, bz], [0, 0, 0], [0.29 * s, 0.01, 0.29 * s]));
        for (const hy of [0.15, 0.45, 0.75]) parts.push(P('metal', torus(0.37, 0.018, TAU, 6, 24), 0x3a3430, [bx, hy * s, bz], [Math.PI / 2, 0, 0], [s * (hy === 0.45 ? 1.03 : 0.96), s * (hy === 0.45 ? 1.03 : 0.96), 1]));
      };
      barrel(-0.32, 0.1, 1); barrel(0.38, -0.2, 0.92);
      parts.push(P('matte', BOX, 0x5a3a1e, [0.1, 0.27, 0.55], [0, 0.3, 0], [0.62, 0.54, 0.5]));
      kit(g, parts);
      scene.add(g);
    }
  }
  const rubble = [];
  for (const [c, r] of bonesTiles) {
    const g = new THREE.Group(); g.position.set(c * T, 0, r * T);
    const bone = 0xe0d6c0;
    kit(g, [
      P('matte', CYL, bone, [0.1, 0.05, 0], [Math.PI / 2, 0.6, Math.PI / 2], [0.035, 0.45, 0.035]),
      P('matte', SPHlo, bone, [0.28, 0.05, -0.12], [0, 0, 0], 0.06), P('matte', SPHlo, bone, [-0.08, 0.05, 0.12], [0, 0, 0], 0.06),
      P('chitin', DOME, 0x30221a, [-0.3, 0, -0.25], [0, 0.5, 0], [0.2, 0.08, 0.28]), // an old beetle husk
      P('matte', CYL, bone, [-0.1, 0.04, -0.35], [Math.PI / 2, -0.4, Math.PI / 2], [0.025, 0.3, 0.025]),
    ]);
    scene.add(g);
  }
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let r = 1; r < MH - 1; r++) for (let c = 1; c < MW - 1; c++) {
    if (solid[ti(c, r)] || MAP[r][c] !== '.') continue;
    const nearWall = isWall(c - 1, r) || isWall(c + 1, r) || isWall(c, r - 1) || isWall(c, r + 1);
    if (!nearWall || srand() > 0.45) continue;
    const n = 1 + (srand() * 3) | 0;
    for (let k = 0; k < n; k++) {
      let ox = srange(-0.9, 0.9), oz = srange(-0.9, 0.9);
      if (isWall(c - 1, r)) ox = srange(-0.95, -0.55); else if (isWall(c + 1, r)) ox = srange(0.55, 0.95);
      if (isWall(c, r - 1)) oz = srange(-0.95, -0.55); else if (isWall(c, r + 1)) oz = srange(0.55, 0.95);
      const s = srange(0.05, 0.16);
      rubble.push(P('matte', rockGeo, srand() < 0.5 ? 0x5a5046 : 0x4a4038, [c * T + ox, s * 0.5, r * T + oz], [srand() * 3, srand() * 3, 0], [s, s * 0.7, s]));
    }
  }
  const rg = new THREE.Group(); kit(rg, rubble); scene.add(rg);
}
// exit: a tunnel down, lit from within
const exitObj = new THREE.Group();
{
  const [c, r] = exitTile; exitObj.position.set(c * T, 0, r * T);
  const parts = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; parts.push(P('matte', shaggy(ICO, 0.3, 3), i % 2 ? 0x5a4a3a : 0x4a3c2e, [Math.cos(a) * 0.86, 0.06, Math.sin(a) * 0.86], [a, i, 0], [0.2, 0.13, 0.17])); }
  kit(exitObj, parts);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.5, 1.6, 28, 1, true), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying float vY;varying vec2 vUv;void main(){vY=position.y;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uTime;varying float vY;varying vec2 vUv;void main(){float d=smoothstep(.8,-.8,vY);float rings=.5+.5*sin(vUv.y*28.+uTime*4.);vec3 c=mix(vec3(.03,.02,.02),vec3(.2,1.6,1.1),d*d)*(.75+.25*rings);gl_FragColor=vec4(c,1.);}',
  }));
  well.position.y = -0.8; exitObj.add(well); exitObj.userData.well = well;
  scene.add(exitObj);
  exitLight.position.set(c * T, 1.2, r * T);
}
// a ring under the hero, to find them in a crowd
const heroRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.6, 40), new THREE.MeshBasicMaterial({ color: hdr(0xffd36a, 1.2), transparent: true, opacity: 0.55, depthWrite: false }));
heroRing.rotation.x = -Math.PI / 2; heroRing.position.y = 0.03; heroRing.visible = false; scene.add(heroRing);
const blastRing = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.ShaderMaterial({
  uniforms: { uR: { value: 0 }, uA: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 14.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uR, uA; varying vec2 vP;
    void main() {
      float d = length(vP), x = (d - uR) * 18.0;
      float a = (exp(-x * x) + smoothstep(uR - 0.35, uR, d) * step(d, uR) * 0.22) * uA * step(d, 1.0);
      gl_FragColor = vec4(vec3(0.6, 0.85, 1.0) * 2.2 * a, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
}));
blastRing.rotation.x = -Math.PI / 2; blastRing.position.y = 0.25; blastRing.visible = false; blastRing.renderOrder = 2; scene.add(blastRing);

// ---------------------------------------------------------------- particles
class Particles {
  constructor(max, blending) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.c = new Float32Array(max * 4);
    this.sz = new Float32Array(max); this.base = new Float32Array(max * 4); this.life = new Float32Array(max); this.max0 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.s0 = new Float32Array(max); this.grow = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.ap = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    this.ac = new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage);
    this.as = new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.ap); g.setAttribute('aColor', this.ac); g.setAttribute('aSize', this.as);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 40 } }, transparent: true, depthWrite: false, blending,
      vertexShader: 'attribute vec4 aColor;attribute float aSize;uniform float uScale;varying vec4 vC;void main(){vC=aColor;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*uScale;}',
      fragmentShader: 'varying vec4 vC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=1.-smoothstep(.2,1.,r);gl_FragColor=vec4(vC.rgb,vC.a*a);}',
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 3;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size, color, alpha = 1, grav = 0, drag = 0, grow = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3);
    const col = color.isColor ? color : _c.set(color);
    this.base.set([col.r, col.g, col.b, alpha], i * 4);
    this.life[i] = this.max0[i] = life; this.s0[i] = size; this.grav[i] = grav; this.drag[i] = drag; this.grow[i] = grow;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.n--; this.copy(this.n, i); continue; }
      const k = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= k; this.v[i * 3 + 1] = this.v[i * 3 + 1] * k - this.grav[i] * dt; this.v[i * 3 + 2] *= k;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      if (this.p[i * 3 + 1] < 0.02) { this.p[i * 3 + 1] = 0.02; this.v[i * 3 + 1] *= -0.3; }
      const t = this.life[i] / this.max0[i];
      this.c[i * 4] = this.base[i * 4]; this.c[i * 4 + 1] = this.base[i * 4 + 1]; this.c[i * 4 + 2] = this.base[i * 4 + 2];
      this.c[i * 4 + 3] = this.base[i * 4 + 3] * Math.min(1, t * 3) * Math.min(1, (1 - t) * 12 + 0.2);
      this.sz[i] = this.s0[i] * (1 + this.grow[i] * (1 - t));
      i++;
    }
    this.points.geometry.setDrawRange(0, this.n);
    this.ap.needsUpdate = this.ac.needsUpdate = this.as.needsUpdate = true;
  }
  copy(from, to) {
    this.p.copyWithin(to * 3, from * 3, from * 3 + 3); this.v.copyWithin(to * 3, from * 3, from * 3 + 3);
    this.base.copyWithin(to * 4, from * 4, from * 4 + 4); this.c.copyWithin(to * 4, from * 4, from * 4 + 4);
    for (const a of [this.life, this.max0, this.sz, this.grav, this.drag, this.s0, this.grow]) a[to] = a[from];
  }
  clear() { this.n = 0; }
}
const glowFX = new Particles(1400, THREE.AdditiveBlending);
const dustFX = new Particles(900, THREE.NormalBlending);
function burst(x, y, z, n, color, { speed = 3, life = 0.6, size = 0.18, up = 1.5, grav = 6, drag = 2, glow = true, grow = 0, alpha = 1 } = {}) {
  const sys = glow ? glowFX : dustFX;
  if (REDUCED) n = Math.ceil(n * 0.5);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.7);
    sys.emit(x, y, z, Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6), color, alpha, grav, drag, grow);
  }
}

// ---------------------------------------------------------------- audio
let actx = null, master = null, noiseBuf = null, muted = false, buzz = null;
function initAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  actx = new AC();
  const comp = actx.createDynamicsCompressor(); comp.connect(actx.destination);
  master = actx.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(comp);
  noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // low tunnel wind
  const wind = actx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
  const wg = actx.createGain(); wg.gain.value = 0.05;
  const lfo = actx.createOscillator(), lg = actx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg).connect(lp.frequency); lfo.start();
  wind.connect(lp).connect(wg).connect(master); wind.start();
  // wasp buzz, faded in when wasps are close
  const bo = actx.createOscillator(); bo.type = 'sawtooth'; bo.frequency.value = 190;
  const bo2 = actx.createOscillator(); bo2.type = 'sawtooth'; bo2.frequency.value = 197;
  const bf = actx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 900; bf.Q.value = 2;
  const bg = actx.createGain(); bg.gain.value = 0;
  bo.connect(bf); bo2.connect(bf); bf.connect(bg).connect(master); bo.start(); bo2.start();
  buzz = bg;
}
function env(g, t0, a, d, v) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); }
function tone(type, f0, f1, dur, vol, delay = 0) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  env(g, t0, 0.006, dur, vol); o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function hiss(dur, vol, f0, f1 = f0, q = 1, type = 'bandpass', delay = 0) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + delay, s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  env(g, t0, 0.005, dur, vol); s.connect(f).connect(g).connect(master); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05);
}
const SFX = {
  axe() { hiss(0.2, 0.3, 1100, 300, 1.4); tone('triangle', 200, 110, 0.14, 0.1); },
  sword() { hiss(0.16, 0.28, 3200, 1000, 2.5); tone('sine', 1400, 900, 0.1, 0.04); },
  bolt() { tone('sine', 700, 1500, 0.2, 0.14); tone('triangle', 350, 1050, 0.22, 0.07, 0.01); hiss(0.2, 0.08, 4000, 2000, 4); },
  arrow() { tone('triangle', 520, 160, 0.1, 0.16); hiss(0.07, 0.14, 3200, 1500, 3); },
  whirl() { hiss(0.5, 0.4, 600, 2400, 1.2); tone('sawtooth', 90, 180, 0.4, 0.06); tone('square', 120, 60, 0.2, 0.06, 0.3); },
  charge() { hiss(0.4, 0.35, 300, 1200, 0.8); tone('sawtooth', 70, 140, 0.35, 0.08); },
  zap() { for (let i = 0; i < 4; i++) hiss(0.08, 0.3, 5000, 1500, 3, 'bandpass', i * 0.06); tone('sawtooth', 1200, 200, 0.3, 0.07); },
  volley() { for (let i = 0; i < 5; i++) tone('triangle', 560 - i * 30, 160, 0.1, 0.1, i * 0.025); hiss(0.2, 0.2, 3200, 1500, 3); },
  loot() { tone('triangle', 520, 780, 0.12, 0.08); tone('triangle', 780, 1040, 0.16, 0.06, 0.08); },
  rare() { [784, 988, 1319].forEach((f, i) => tone('sine', f, f, 0.3, 0.05, i * 0.08)); },
  equip() { tone('square', 300, 300, 0.05, 0.05); hiss(0.08, 0.2, 2500, 1500, 3, 'bandpass', 0.04); },
  ready() { tone('sine', 880, 1320, 0.15, 0.05); },
  melee() { hiss(0.14, 0.35, 900, 250, 1); tone('square', 110, 70, 0.1, 0.06); },
  hit() { hiss(0.07, 0.25, 1600, 500, 1.5); },
  clank() { tone('square', 1400, 900, 0.06, 0.05); hiss(0.05, 0.12, 5000, 3000, 6); },
  squish() { hiss(0.2, 0.3, 800, 140, 1.2); tone('sine', 260, 70, 0.16, 0.12); },
  coin() { tone('square', 988, 988, 0.07, 0.06); tone('square', 1319, 1319, 0.22, 0.06, 0.07); },
  key() { [659, 880, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.18, 0.12, i * 0.07)); },
  food() { for (let i = 0; i < 3; i++) hiss(0.07, 0.28, 600, 300, 2, 'bandpass', i * 0.11); tone('sine', 330, 560, 0.28, 0.07, 0.34); },
  door() { hiss(1.0, 0.4, 220, 70, 0.7, 'lowpass'); tone('sawtooth', 58, 44, 0.9, 0.05); },
  locked() { tone('square', 150, 130, 0.1, 0.06); tone('square', 110, 100, 0.14, 0.06, 0.12); },
  potion() { hiss(1.2, 0.55, 2400, 60, 0.8, 'lowpass'); tone('sine', 90, 30, 1.0, 0.35); [523, 659, 784, 1047].forEach((f, i) => tone('sine', f, f, 0.5, 0.05, 0.1 + i * 0.06)); },
  hurt() { tone('sawtooth', 170, 70, 0.16, 0.09); hiss(0.1, 0.16, 700, 200, 1); },
  nest() { hiss(0.9, 0.45, 900, 70, 0.6, 'lowpass'); tone('triangle', 120, 40, 0.7, 0.18); },
  crack() { hiss(0.25, 0.3, 1500, 300, 1, 'lowpass'); },
  spit() { hiss(0.28, 0.22, 1400, 400, 3); tone('sine', 300, 900, 0.14, 0.06); },
  chest() { tone('triangle', 392, 392, 0.1, 0.09); tone('triangle', 523, 523, 0.1, 0.09, 0.1); tone('triangle', 784, 784, 0.36, 0.1, 0.2); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.42, 0.12, i * 0.12)); },
  die() { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.98, 0.36, 0.13, i * 0.22)); },
  select() { tone('triangle', 660, 990, 0.12, 0.08); },
  low() { tone('sine', 440, 440, 0.12, 0.08); tone('sine', 440, 440, 0.12, 0.08, 0.25); },
  drip() { tone('sine', 1900 + Math.random() * 600, 900, 0.09, 0.025); },
};
function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.6;
  const b = $('mute-btn');
  b.setAttribute('aria-pressed', String(m)); b.setAttribute('aria-label', m ? 'Turn sound on' : 'Turn sound off');
  b.querySelector('.wave').style.display = m ? 'none' : ''; b.querySelector('.cross').style.display = m ? '' : 'none';
  $('pause-mute').textContent = m ? 'Sound on' : 'Sound off';
}

// ---------------------------------------------------------------- UI helpers
const ui = {
  hud: $('hud'), hp: $('hud-hp-num'), hpBar: $('hud-hp-bar'), score: $('hud-score'), keys: $('hud-keys'), potions: $('hud-potions'),
  bag: $('bag-btn'), bagBadge: $('bag-badge'), inv: $('inv'), special: $('special-btn'), specialName: $('special-name'), specialTime: $('special-time'), tSpecial: $('t-special'), name: $('hud-name'), portrait: $('hud-portrait'), msg: $('msg'), popups: $('popups'), lowhp: $('lowhp'), hint: $('controls-hint'),
  select: $('select'), pause: $('pause'), over: $('over'), win: $('win'), touch: $('touch'), loading: $('loading'),
};
const KEY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="12" r="4.2" fill="none" stroke="#ffcf4a" stroke-width="2.6"/><path d="M11 12h11M18 12v4M21 12v3" stroke="#ffcf4a" stroke-width="2.6" fill="none" stroke-linecap="round"/></svg>';
const POTION_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 3h5M10.5 3v5.2a7 7 0 1 0 3 0V3" fill="#3a9cff" stroke="#cfe6ff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
let msgTimer = 0;
function say(text, ms = 2600) {
  ui.msg.textContent = text; ui.msg.classList.add('on');
  clearTimeout(msgTimer); msgTimer = setTimeout(() => ui.msg.classList.remove('on'), ms);
}
const pops = [];
function popup(text, x, y, z, cls = '') {
  if (pops.length > 24) pops.shift().el.remove();
  const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text; ui.popups.appendChild(el);
  pops.push({ el, p: V3(x, y, z), t: 0 });
}
function updatePops(dt) {
  const w = innerWidth, h = innerHeight;
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    if (p.t > 1.1) { p.el.remove(); pops.splice(i, 1); continue; }
    _v1.copy(p.p); _v1.y += p.t * 1.4; _v1.project(camera);
    p.el.style.left = ((_v1.x * 0.5 + 0.5) * w) + 'px'; p.el.style.top = ((-_v1.y * 0.5 + 0.5) * h) + 'px';
    p.el.style.opacity = String(Math.min(1, (1.1 - p.t) * 3));
  }
}
const STATS = { barbarian: [5, 2, 1, 2], valkyrie: [3, 5, 2, 3], wizard: [2, 1, 5, 2], archer: [2, 2, 3, 5] };
function showStats(k) {
  $('hero-stats').innerHTML = ['Power', 'Armour', 'Magic', 'Speed'].map((n, i) => `<span class="stat">${n}<span class="pips">${[1, 2, 3, 4, 5].map((v) => `<i class="${v <= STATS[k][i] ? 'on' : ''}"></i>`).join('')}</span></span>`).join('');
}
const hintHTML = IS_TOUCH
  ? 'Drag the stick to move &middot; <b>Attack</b> to strike &middot; <b>Special</b> for your hero&rsquo;s power move &middot; <b>Potion</b> blasts every insect nearby &middot; the bag opens your pack'
  : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to move &middot; <kbd>Space</kbd> or click to attack &middot; <kbd>R</kbd> or <kbd>Shift</kbd> special &middot; <kbd>E</kbd> potion &middot; <kbd>I</kbd> pack &middot; <kbd>Esc</kbd> pause';
$('select-hint').innerHTML = hintHTML;

// ---------------------------------------------------------------- game state
const state = { mode: 'loading', hero: 'barbarian', time: 0 };
const player = { spCd: 0, invuln: 0, dash: 0, spin: 0, x: 0, z: 0, face: Math.PI / 4, r: 0.42, hp: 800, score: 0, keys: 0, potions: 0, cd: 0, hurtCd: 0, kills: 0, nests: 0, treasure: 0, aimX: 0, aimZ: 0, lowWarned: false, tile: -1 };
let enemies = [], nests = [], items = [], shots = [], doors = [];
const flow = new Int16Array(MW * MH);
const dynRoot = new THREE.Group(); scene.add(dynRoot);
// doors (built once, reset per run)
{
  const seen = new Set();
  const doorMat = seeThrough(new THREE.MeshStandardMaterial({ color: 0x6a4222, roughness: 0.75 }), { shade: false });
  const ironMat = seeThrough(new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.75, roughness: 0.45 }), { shade: false });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.3 });
  for (const [c, r] of doorTiles) {
    const i0 = ti(c, r); if (seen.has(i0)) continue;
    const tiles = [], stack = [[c, r]];
    while (stack.length) {
      const [x, y] = stack.pop(), i = ti(x, y);
      if (seen.has(i) || MAP[y][x] !== 'D') continue;
      seen.add(i); tiles.push([x, y]);
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    const meshes = [];
    for (const [x, y] of tiles) {
      const alongX = MAP[y][x - 1] === 'D' || MAP[y][x + 1] === 'D' || isWall(x - 1, y);
      const g = new THREE.Group(); g.position.set(x * T, 0, y * T); if (!alongX) g.rotation.y = Math.PI / 2;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(T, 2.45, 0.34), doorMat); slab.position.y = 1.225;
      g.add(slab);
      for (const by of [0.45, 1.25, 2.05]) { const b = new THREE.Mesh(new THREE.BoxGeometry(T + 0.02, 0.12, 0.38), ironMat); b.position.y = by; g.add(b); }
      for (const bx of [-0.62, 0, 0.62]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.3, 0.36), ironMat); b.position.set(bx + 0.33, 1.2, 0); g.add(b); }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.42), goldMat); lock.position.set(0, 1.15, 0); g.add(lock);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      scene.add(g); meshes.push(g);
    }
    doors.push({ tiles, meshes, open: false, t: 0 });
  }
}
function resetDoors() {
  for (const d of doors) {
    d.open = false; d.t = 0;
    for (const [x, y] of d.tiles) solid[ti(x, y)] = 2;
    for (const g of d.meshes) { g.position.y = 0; g.visible = true; }
  }
}
function buildLevel() {
  for (const o of [...dynRoot.children]) dynRoot.remove(o);
  enemies = []; nests = []; items = []; shots = []; loot = [];
  glowFX.clear(); dustFX.clear();
  resetDoors();
  for (const [c, r, ch] of spawnList) {
    const x = c * T, z = r * T;
    if (NESTS[ch]) {
      solid[ti(c, r)] = 4;
      const obj = NEST_BUILD[ch](); obj.position.set(x, 0, z); obj.rotation.y = srand() * TAU; dynRoot.add(obj);
      const meshes = []; obj.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; meshes.push(o); } });
      nests.push({ ch, def: NESTS[ch], obj, meshes, c, r, x, z, hp: 90, level: 3, timer: rand(0.5, NESTS[ch].every), flash: 0, alive: true });
    } else if (ch === 'L' || ch === 'A') {
      dropLoot(x, z, 'floor', ch === 'L' ? 'weapon' : 'armour');
    } else if ('twbs'.includes(ch)) {
      spawnEnemy({ t: 'termite', w: 'wasp', b: 'beetle', s: 'spitter' }[ch], x, z);
    } else {
      const { obj, spin } = buildItem(ch); obj.position.set(x, 0, z); obj.rotation.y = srand() * TAU; dynRoot.add(obj);
      items.push({ ch, obj, spin, x, z, taken: false, t: srand() * 6 });
    }
  }
}
function spawnEnemy(type, x, z) {
  const def = FOES[type], { obj, meshes } = cloneFoe(type);
  obj.position.set(x, 0, z); dynRoot.add(obj);
  const e = { type, def, obj, meshes, x, z, vx: 0, vz: 0, r: def.r, hp: def.hp, face: rand(0, TAU), cd: rand(0.2, 1), ph: rand(0, 10), flash: 0, alive: true, spawnT: 0, charge: 0, wobble: rand(0, TAU) };
  obj.rotation.y = e.face;
  enemies.push(e);
  return e;
}

// ---------------------------------------------------------------- physics and pathing
function collideCircle(o, r) {
  for (let it = 0; it < 2; it++) {
    const c0 = toTile(o.x), r0 = toTile(o.z);
    for (let rr = r0 - 1; rr <= r0 + 1; rr++) for (let cc = c0 - 1; cc <= c0 + 1; cc++) {
      if (cc < 0 || rr < 0 || cc >= MW || rr >= MH) continue;
      const i = ti(cc, rr); if (!solid[i]) continue;
      const hs = half[i], bx = cc * T, bz = rr * T;
      const px = clamp(o.x, bx - hs, bx + hs), pz = clamp(o.z, bz - hs, bz + hs);
      let dx = o.x - px, dz = o.z - pz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 < 1e-8) { // centre inside the box: push out along the shallowest axis
        const ox = hs + r - Math.abs(o.x - bx), oz = hs + r - Math.abs(o.z - bz);
        if (ox < oz) o.x += Math.sign(o.x - bx || 1) * ox; else o.z += Math.sign(o.z - bz || 1) * oz;
        continue;
      }
      const d = Math.sqrt(d2), push = r - d; o.x += (dx / d) * push; o.z += (dz / d) * push;
    }
  }
}
function lineOfSight(x0, z0, x1, z1) {
  const dx = x1 - x0, dz = z1 - z0, dist = Math.hypot(dx, dz), steps = Math.ceil(dist / 0.5);
  for (let i = 1; i < steps; i++) {
    const t = i / steps, c = toTile(x0 + dx * t), r = toTile(z0 + dz * t);
    const s = solid[ti(c, r)]; if (s === 1 || s === 2) return false;
  }
  return true;
}
function computeFlow() {
  flow.fill(-1);
  const pc = toTile(player.x), pr = toTile(player.z), q = new Int32Array(MW * MH);
  let h = 0, t = 0; const s = ti(pc, pr); flow[s] = 0; q[t++] = s;
  while (h < t) {
    const i = q[h++], c = i % MW, r = (i / MW) | 0, d = flow[i] + 1;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dc && !dr) continue;
      const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= MW || nr >= MH) continue;
      const ni = ti(nc, nr); if (solid[ni] || flow[ni] >= 0) continue;
      if (dc && dr && (solid[ti(c + dc, r)] || solid[ti(c, r + dr)])) continue;
      flow[ni] = d; q[t++] = ni;
    }
  }
}
function flowStep(e) {
  const c = toTile(e.x), r = toTile(e.z), here = flow[ti(c, r)];
  if (here < 0) return null;
  let best = here, bc = c, br = r;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dc && !dr) continue;
    const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= MW || nr >= MH) continue;
    const v = flow[ti(nc, nr)];
    if (v < 0 || v >= best) continue;
    if (dc && dr && (solid[ti(c + dc, r)] || solid[ti(c, r + dr)])) continue;
    best = v; bc = nc; br = nr;
  }
  return [bc * T, br * T];
}

// ---------------------------------------------------------------- input
const keys = new Set();
const input = { special: false, mx: 0, mz: 0, fire: false, mouseFire: false, touchFire: false, padFire: false, aimMouse: false };
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const dialogOpen = () => !!document.querySelector('dialog[open]');
addEventListener('keydown', (e) => {
  if (dialogOpen()) return;
  if (state.mode === 'play') {
    if (MOVE_KEYS[e.code] || e.code === 'Space') e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pauseGame(); return; }
    if ((e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'KeyK') && !e.repeat) usePotion();
    if ((e.code === 'KeyI' || e.code === 'KeyB') && !e.repeat) { e.preventDefault(); openInv(); return; }
    if ((e.code === 'KeyR' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') && !e.repeat) { e.preventDefault(); player.spQueued = true; }
    if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomBy(-1.5);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomBy(1.5);
  } else if (state.mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resumeGame(); return; }
  else if (state.mode === 'inv' && (e.code === 'Escape' || e.code === 'KeyI' || e.code === 'KeyB') && !e.repeat) { e.preventDefault(); closeInv(); return; }
  if (e.code === 'KeyM' && !e.repeat && state.mode !== 'select') setMuted(!muted);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); input.mouseFire = false; if (state.mode === 'play') pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'play') pauseGame(); });
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), aimPlane = new THREE.Plane(V3(0, 1, 0), -0.9);
function pointerToWorld(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.intersectPlane(aimPlane, _v2) ? _v2 : null;
}
canvas.addEventListener('pointerdown', (ev) => {
  if (ev.pointerType === 'touch') return;
  if (state.mode === 'select') { pickHero(ev); return; }
  if (state.mode !== 'play' || ev.button !== 0) return;
  initAudio();
  const p = pointerToWorld(ev); if (p) { input.aimMouse = true; player.aimX = p.x; player.aimZ = p.z; }
  input.mouseFire = true; canvas.setPointerCapture?.(ev.pointerId);
});
canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch') return;
  if (state.mode === 'select') { canvas.style.cursor = heroAt(ev) ? 'pointer' : ''; return; }
  if (!input.mouseFire) return;
  const p = pointerToWorld(ev); if (p) { player.aimX = p.x; player.aimZ = p.z; }
});
const endMouse = () => { input.mouseFire = false; input.aimMouse = false; };
canvas.addEventListener('pointerup', endMouse); canvas.addEventListener('pointercancel', endMouse);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { if (state.mode === 'play') { e.preventDefault(); zoomBy(Math.sign(e.deltaY) * 1.2); } }, { passive: false });
// touch stick and buttons
const stick = { id: null, x: 0, y: 0 };
{
  const el = $('stick'), knob = $('knob');
  const move = (ev) => {
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = ev.clientX - cx, dy = ev.clientY - cy; const max = r.width / 2 - 10, d = Math.hypot(dx, dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    stick.x = dx / max; stick.y = -dy / max;
  };
  el.addEventListener('pointerdown', (ev) => { initAudio(); stick.id = ev.pointerId; el.setPointerCapture(ev.pointerId); move(ev); });
  el.addEventListener('pointermove', (ev) => { if (ev.pointerId === stick.id) move(ev); });
  const end = (ev) => { if (ev.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  const fire = $('t-fire');
  fire.addEventListener('pointerdown', (ev) => { initAudio(); input.touchFire = true; fire.classList.add('held'); fire.setPointerCapture(ev.pointerId); });
  const fEnd = () => { input.touchFire = false; fire.classList.remove('held'); };
  fire.addEventListener('pointerup', fEnd); fire.addEventListener('pointercancel', fEnd);
  $('t-potion').addEventListener('pointerdown', () => { initAudio(); usePotion(); });
  $('t-special').addEventListener('pointerdown', () => { initAudio(); player.spQueued = true; });
}
let padPause = false;
function readInput() {
  let x = 0, y = 0;
  for (const k of keys) { const m = MOVE_KEYS[k]; if (m) { x += m[0]; y += m[1]; } }
  x += stick.x; y += stick.y;
  input.padFire = false;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    if (Math.hypot(ax, ay) > 0.2) { x += ax; y -= ay; }
    if (p.buttons[12]?.pressed) y += 1; if (p.buttons[13]?.pressed) y -= 1; if (p.buttons[14]?.pressed) x -= 1; if (p.buttons[15]?.pressed) x += 1;
    if (p.buttons[0]?.pressed || p.buttons[7]?.pressed) input.padFire = true;
    if (p.buttons[8]?.pressed) { if (!p._inv) { if (state.mode === 'play') openInv(); else if (state.mode === 'inv') closeInv(); } p._inv = true; } else p._inv = false;
    if (p.buttons[3]?.pressed || p.buttons[6]?.pressed) { if (!p._special) player.spQueued = true; p._special = true; } else p._special = false;
    if (p.buttons[1]?.pressed || p.buttons[2]?.pressed) { if (!p._potion) usePotion(); p._potion = true; } else p._potion = false;
    const st = p.buttons[9]?.pressed; if (st && !padPause) { if (state.mode === 'play') pauseGame(); else if (state.mode === 'paused') resumeGame(); } padPause = st;
  }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  input.mx = (x - y) * Math.SQRT1_2; input.mz = (-x - y) * Math.SQRT1_2;
  input.fire = keys.has('Space') || keys.has('KeyJ') || input.mouseFire || input.touchFire || input.padFire;
}

// ---------------------------------------------------------------- camera
const view = { h: 6, shift: 0.36, minHalfW: 3.3, target: V3(LINEUP.x, 0.9, LINEUP.z), goal: { h: 6, shift: 0.36, minHalfW: 3.3, target: V3(LINEUP.x, 0.9, LINEUP.z) }, zoom: IS_TOUCH ? 13 : 14, shake: 0 };
function zoomBy(d) { view.zoom = clamp(view.zoom + d, 11, 26); view.goal.h = view.zoom; }
function applyFrustum() {
  const a = innerWidth / innerHeight;
  let halfH = view.h / 2, halfW = halfH * a;
  if (halfW < view.minHalfW) { halfW = view.minHalfW; halfH = halfW / a; }
  camera.left = -halfW; camera.right = halfW; camera.top = halfH * (1 - view.shift); camera.bottom = -halfH * (1 + view.shift);
  camera.updateProjectionMatrix();
  const px = renderer.domElement.height / (camera.top - camera.bottom);
  glowFX.mat.uniforms.uScale.value = dustFX.mat.uniforms.uScale.value = px;
}
function updateCamera(dt, instant = false) {
  const k = instant ? 1 : damp(4.5, dt), g = view.goal;
  view.h = lerp(view.h, g.h, k); view.shift = lerp(view.shift, g.shift, k); view.minHalfW = lerp(view.minHalfW, g.minHalfW, k);
  view.target.lerp(g.target, instant ? 1 : damp(state.mode === 'play' ? 7 : 3.5, dt));
  _v3.copy(view.target);
  if (view.shake > 0 && !REDUCED) { _v3.x += (Math.random() - 0.5) * view.shake; _v3.z += (Math.random() - 0.5) * view.shake; }
  view.shake = Math.max(0, view.shake - dt * 2.5);
  camera.position.copy(_v3).addScaledVector(CAM_DIR, 70);
  camera.lookAt(_v3);
  applyFrustum();
  const q = (v) => Math.round(v * 4) / 4;
  moon.target.position.set(q(_v3.x), 0, q(_v3.z)); moon.position.copy(moon.target.position).add(MOON_OFF);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  if (state.mode === 'select') setSelectView();
  applyFrustum();
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- hero selection
const lineupPos = (i) => ({ x: LINEUP.x + SCREEN_RIGHT.x * (i - 1.5) * 1.6, z: LINEUP.z + SCREEN_RIGHT.z * (i - 1.5) * 1.6 });
const FACE_CAM = Math.atan2(CAM_DIR.x, CAM_DIR.z);
function setSelectView() { // fit the line-up into the gap between the title and the hero cards
  const H = innerHeight, a = innerWidth / H;
  const top = document.querySelector('.title-block').getBoundingClientRect().bottom;
  const bottom = $('select-form').getBoundingClientRect().top;
  const band = Math.max(H * 0.22, bottom - top - 12);
  const h = Math.max(1.55 / (band * 0.82 / H), 7.0 / a, 3.8);
  const mid = (top + Math.max(top + band, bottom)) / 2 / H;
  view.goal.h = h; view.goal.minHalfW = 0; view.goal.shift = clamp(1 - 2 * mid, -0.6, 0.8) + 0.05;
  view.goal.target.set(LINEUP.x, 0.85, LINEUP.z);
}
function showSelect() {
  state.mode = 'select';
  HERO_KEYS.forEach((k, i) => {
    const R = heroes[k], p = lineupPos(i);
    R.root.visible = true; R.root.position.set(p.x, 0, p.z); R.root.rotation.y = FACE_CAM; R.move = 0; R.atk = 0;
    R.meshes.forEach((m) => { m.material = m.userData.mat; });
  });
  heroRing.visible = false; cutU.uCutOn.value = 0;
  for (const el of [ui.hud, ui.pause, ui.over, ui.win, ui.touch, ui.hint]) el.hidden = true;
  ui.lowhp.classList.remove('on');
  ui.select.hidden = false;
  const checked = document.querySelector('input[name=hero]:checked');
  chooseHero(checked.value, false);
  checked.focus({ preventScroll: true });
}
function chooseHero(k, sound = true) {
  state.hero = k;
  const radio = document.querySelector(`input[name=hero][value=${k}]`); if (!radio.checked) radio.checked = true;
  $('hero-blurb').textContent = HEROES[k].blurb; showStats(k);
  heroes[k].flourish = 1; heroes[k].atk = 1;
  if (state.mode === 'select' && !ui.select.hidden) setSelectView();
  if (sound) { initAudio(); SFX.select(); }
}
document.querySelectorAll('input[name=hero]').forEach((r) => r.addEventListener('change', () => chooseHero(r.value)));
$('select-form').addEventListener('submit', (e) => { e.preventDefault(); initAudio(); startGame(true); });
$('select-form').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'hero') { e.preventDefault(); $('select-form').requestSubmit(); } });
function heroAt(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(HERO_KEYS.map((k) => heroes[k].root), true)[0];
  return hit ? hit.object.userData.hero || null : null;
}
function pickHero(ev) {
  const k = heroAt(ev);
  if (k) { chooseHero(k); document.querySelector(`input[name=hero][value=${k}]`).focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- game flow
function startGame(fromSelect) {
  const k = state.hero, def = HEROES[k], idx = HERO_KEYS.indexOf(k);
  buildLevel();
  const p = fromSelect ? lineupPos(idx) : { x: LINEUP.x, z: LINEUP.z };
  Object.assign(player, { x: p.x, z: p.z, face: FACE_CAM, hp: 800, score: 0, keys: 0, potions: 0, cd: 0.3, hurtCd: 0, kills: 0, nests: 0, treasure: 0, lowWarned: false, tile: -1, slowMsg: 0, lockMsg: 0, dmgPop: 0, popT: 0, spCd: 0, spMax: 1, spQueued: false, invuln: 0, dash: 0, dashHit: null, spin: 0, fullMsg: 0, lootFound: 0 });
  gear.equip = { weapon: null, armour: null, charm: null }; gear.bag = []; recalcGear();
  HERO_KEYS.forEach((h, i) => {
    const R = heroes[h];
    if (h === k) { R.root.visible = true; R.root.position.set(player.x, 0, player.z); R.root.rotation.y = player.face; R.atk = 0; }
    else if (R.root.visible) {
      R.root.visible = false;
      if (fromSelect) { const q = lineupPos(i); burst(q.x, 0.7, q.z, 18, 0xb8a890, { glow: false, speed: 1.6, up: 1, grav: 0.5, size: 0.32, life: 0.8, alpha: 0.35, grow: 1.2 }); }
    }
  });
  state.time = 0; state.mode = 'play';
  view.goal.h = view.zoom; view.goal.shift = 0; view.goal.minHalfW = IS_TOUCH ? 5.6 : 7; view.goal.target.set(player.x, 0.9, player.z);
  if (!fromSelect) updateCamera(0, true);
  heroRing.visible = true; cutU.uCutOn.value = 1;
  for (const el of [ui.select, ui.pause, ui.over, ui.win]) el.hidden = true;
  ui.hud.hidden = false; ui.touch.hidden = !IS_TOUCH;
  ui.portrait.src = def.img; ui.name.textContent = def.name;
  ui.hint.innerHTML = hintHTML; ui.hint.hidden = false; ui.hint.classList.remove('fade');
  setTimeout(() => ui.hint.classList.add('fade'), 9000);
  computeFlow(); refreshHud(true);
  canvas.focus({ preventScroll: true });
  say('Find the keys, open the doors and reach the exit!', 3600);
}
function pauseGame() {
  if (state.mode !== 'play') return;
  state.mode = 'paused'; ui.pause.hidden = false; keys.clear(); input.mouseFire = false;
  ui.pause.querySelector('[data-act=resume]').focus();
}
function resumeGame() {
  if (state.mode !== 'paused') return;
  state.mode = 'play'; ui.pause.hidden = true; canvas.focus({ preventScroll: true });
}
function tally(el) {
  const t = Math.round(state.time), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
  el.innerHTML = [['Score', player.score], ['Treasure', player.treasure], ['Insects defeated', player.kills], ['Loot found', player.lootFound], ['Nests destroyed', `${player.nests} of ${nests.length}`], ['Time', `${mm}:${ss}`]]
    .map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
function endGame(won) {
  state.mode = won ? 'won' : 'dead';
  ui.touch.hidden = true; ui.lowhp.classList.remove('on'); input.mouseFire = false; keys.clear();
  if (won) { player.score += Math.ceil(player.hp); SFX.win(); }
  else { SFX.die(); burst(player.x, 0.8, player.z, 40, 0xffd27a, { speed: 3, size: 0.2 }); heroes[state.hero].root.visible = false; }
  setTimeout(() => {
    const el = won ? ui.win : ui.over;
    tally($(won ? 'win-tally' : 'over-tally'));
    if (won) $('win-text').textContent = `${HEROES[state.hero].name} found the way out of the nest, with ${Math.ceil(player.hp)} health to spare (added to your score).`;
    el.hidden = false; el.querySelector('.btn--primary').focus();
  }, won ? 900 : 1400);
}
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
  initAudio();
  const act = b.dataset.act;
  if (act === 'resume') resumeGame();
  else if (act === 'restart') startGame(false);
  else if (act === 'heroes') { buildLevel(); showSelect(); }
}));
$('pause-btn').addEventListener('click', () => pauseGame());
$('bag-btn').addEventListener('click', () => { initAudio(); openInv(); });
$('special-btn').addEventListener('click', () => { initAudio(); player.spQueued = true; canvas.focus({ preventScroll: true }); });
$('mute-btn').addEventListener('click', () => { initAudio(); setMuted(!muted); });
$('pause-mute').addEventListener('click', () => { initAudio(); setMuted(!muted); });

// ---------------------------------------------------------------- HUD
const hudLast = {};
function refreshHud(force = false) {
  const hp = Math.max(0, Math.ceil(player.hp));
  if (force || hudLast.hp !== hp) { ui.hp.textContent = hp; ui.hpBar.style.transform = `scaleX(${clamp(hp / 800, 0, 1)})`; hudLast.hp = hp; }
  if (force || hudLast.score !== player.score) { ui.score.textContent = player.score; hudLast.score = player.score; }
  if (force || hudLast.keys !== player.keys) { ui.keys.innerHTML = KEY_SVG.repeat(player.keys) || '<span style="color:#7a6a50">&ndash;</span>'; ui.keys.setAttribute('aria-label', `Keys: ${player.keys}`); hudLast.keys = player.keys; }
  if (force || hudLast.potions !== player.potions) { ui.potions.innerHTML = POTION_SVG.repeat(player.potions) || '<span style="color:#7a6a50">&ndash;</span>'; ui.potions.setAttribute('aria-label', `Potions: ${player.potions}`); hudLast.potions = player.potions; }
  const sp = HEROES[state.hero].special, f = player.spCd / (player.spMax || sp.cd), ready = f <= 0;
  if (force || hudLast.sp !== Math.ceil(player.spCd * 10)) {
    hudLast.sp = Math.ceil(player.spCd * 10);
    for (const el of [ui.special, ui.tSpecial]) { el.style.setProperty('--cd', f.toFixed(3)); el.classList.toggle('ready', ready); }
    ui.specialTime.textContent = ready ? '' : Math.ceil(player.spCd);
    if (force || hudLast.spReady !== ready) { ui.special.setAttribute('aria-label', `${sp.name}: ${ready ? 'ready' : 'recharging'}`); hudLast.spReady = ready; }
  }
  if (force) { ui.specialName.textContent = sp.name; ui.special.title = `${sp.name} (${IS_TOUCH ? 'Special' : 'R or Shift'})`; }
  const up = hasUpgrade(); if (force || hudLast.up !== up) { ui.bagBadge.hidden = !up; ui.bag.setAttribute('aria-label', up ? 'Open pack: an upgrade is waiting' : 'Open pack'); hudLast.up = up; }
  const low = hp < 200;
  ui.hud.classList.toggle('low', low); ui.lowhp.classList.toggle('on', low && state.mode === 'play');
}

// ---------------------------------------------------------------- combat
function hurtPlayer(dmg, src) {
  if (player.invuln > 0) return;
  const real = dmg * (1 - G.armor(HEROES[state.hero].armor));
  player.hp -= real;
  flashMeshes(heroes[state.hero].meshes, 0.07, HURT);
  if (player.hurtCd <= 0) { SFX.hurt(); player.hurtCd = 0.25; }
  flash.set(0.7, 0.05, 0.02, REDUCED ? 0.06 : 0.16);
  view.shake = Math.max(view.shake, 0.12);
  player.dmgPop += real; // shown in batches so a swarm does not stack dozens of numbers
  if (src) burst(player.x, 1, player.z, 4, 0xff6040, { speed: 2, size: 0.12, life: 0.3 });
}
const flash = new THREE.Vector4(0, 0, 0, 0);
const flashing = new Set();
function flashMeshes(meshes, t, mat = FLASH) { for (const m of meshes) { m.material = mat; m.userData.flashT = t; flashing.add(m); } }
function updateFlashes(dt) { for (const m of flashing) { m.userData.flashT -= dt; if (m.userData.flashT <= 0) { m.material = m.userData.mat; flashing.delete(m); } } }
function damageEnemy(e, dmg, kx = 0, kz = 0) {
  if (!e.alive) return;
  e.hp -= dmg; e.x += kx * 0.25; e.z += kz * 0.25;
  flashMeshes(e.meshes, 0.07);
  const y = e.def.fly ? 1 : 0.4;
  burst(e.x, y, e.z, 6, e.type === 'beetle' ? 0x9ad8a0 : 0xd8ff6a, { speed: 2.4, size: 0.12, life: 0.35 });
  if (e.hp <= 0) killEnemy(e); else SFX.hit();
}
function killEnemy(e) {
  e.alive = false; dynRoot.remove(e.obj);
  for (const m of e.meshes) flashing.delete(m);
  const y = e.def.fly ? 1 : 0.3;
  burst(e.x, y, e.z, 14, e.type === 'wasp' ? 0xffd040 : 0xb8e060, { glow: false, speed: 2.6, size: 0.22, life: 0.7, grav: 7, alpha: 0.9 });
  burst(e.x, y, e.z, 8, 0xfff0b0, { speed: 3, size: 0.1, life: 0.3 });
  SFX.squish();
  player.score += e.def.score; player.kills++;
  popup(`+${e.def.score}`, e.x, 1.6, e.z);
  if (Math.random() < DROP[e.type]) dropLoot(e.x, e.z, 'foe');
}
function damageNest(n, dmg) {
  if (!n.alive) return;
  n.hp -= dmg; n.flash = 0.08; flashMeshes(n.meshes, 0.07);
  burst(n.x, 1, n.z, 8, 0xc8a070, { glow: false, speed: 2.5, size: 0.22, life: 0.6, grav: 6, alpha: 0.8 });
  const lvl = Math.ceil(n.hp / 30);
  if (lvl < n.level && n.hp > 0) { n.level = lvl; SFX.crack(); }
  else SFX.hit();
  if (n.hp <= 0) {
    n.alive = false; dynRoot.remove(n.obj); solid[ti(n.c, n.r)] = 0;
    for (const m of n.meshes) flashing.delete(m);
    burst(n.x, 0.8, n.z, 40, 0xb08a60, { glow: false, speed: 4, size: 0.45, life: 1.1, grav: 5, alpha: 0.8, grow: 1 });
    burst(n.x, 0.8, n.z, 20, 0xffd890, { speed: 4, size: 0.15, life: 0.5 });
    SFX.nest(); view.shake = 0.3;
    dropLoot(n.x, n.z, 'nest');
    player.score += n.def.score; player.nests++;
    popup(`+${n.def.score}`, n.x, 2.2, n.z);
    say(`${n.def.name} destroyed!`);
    computeFlow();
  }
}
const SHOT_LOOK = {};
{
  const mk = (fn) => { const g = new THREE.Group(); fn(g); return g; };
  SHOT_LOOK.bolt = mk((g) => kit(g, [P('glow', SPH, hdr(0x8ae8ff, 3.5), [0, 0, 0], [0, 0, 0], 0.16), P('glow', SPHlo, hdr(0xffffff, 3), [0, 0, 0], [0, 0, 0], 0.08)], false));
  SHOT_LOOK.arrow = mk((g) => kit(g, [P('matte', CYL, 0xd8c8a0, [0, 0, 0], [Math.PI / 2, 0, 0], [0.014, 0.7, 0.014]), P('metal', CONE, 0xb8bcc4, [0, 0, 0.38], [Math.PI / 2, 0, 0], [0.035, 0.1, 0.035]), P('matte', BOX, 0xf0ece0, [0, 0.03, -0.3], [0, 0, 0], [0.01, 0.06, 0.14]), P('matte', BOX, 0xc23a2a, [0, -0.03, -0.3], [0, 0, 0], [0.01, 0.06, 0.14])], false));
  SHOT_LOOK.acid = mk((g) => kit(g, [P('glow', SPH, hdr(0xcaff3a, 2.6), [0, 0, 0], [0, 0, 0], 0.17)], false));
}
function fireShot(dirX, dirZ) {
  const def = HEROES[state.hero], s = def.shot, R = heroes[state.hero];
  R.atk = 1;
  // melee: a sweeping arc in front (wider and longer for the fighters)
  const reach = def.reach || 1.25, arc = s ? 0.35 : 0.15, hits = [];
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
    if (d < reach + e.r && (dx * dirX + dz * dirZ) / (d || 1) > arc) hits.push(e);
  }
  for (const n of nests) {
    if (!n.alive) continue;
    const dx = n.x - player.x, dz = n.z - player.z, d = Math.hypot(dx, dz);
    if (d < reach + 0.9 && (dx * dirX + dz * dirZ) / (d || 1) > arc) hits.push(n);
  }
  if (hits.length) {
    SFX.melee();
    const md = def.melee * G.dmg();
    for (const h of hits) { if (h.def.every) damageNest(h, md * 0.8); else damageEnemy(h, md, dirX, dirZ); }
    burst(player.x + dirX * 0.9, 0.9, player.z + dirZ * 0.9, 8, 0xfff0c0, { speed: 2.5, size: 0.12, life: 0.25 });
    return;
  }
  if (!s) { // a swing at the air
    SFX[def.swing]();
    if (!REDUCED) for (let i = 0; i < 6; i++) { const a = Math.atan2(dirX, dirZ) + (i / 5 - 0.5) * 1.6; glowFX.emit(player.x + Math.sin(a) * reach * 0.8, 0.9, player.z + Math.cos(a) * reach * 0.8, 0, 0.2, 0, 0.18, 0.1, 0xfff0c0, 0.7); }
    return;
  }
  const obj = SHOT_LOOK[s.kind].clone(); dynRoot.add(obj);
  const sx = player.x + dirX * 0.6, sz = player.z + dirZ * 0.6;
  obj.position.set(sx, 0.95, sz); obj.rotation.y = Math.atan2(dirX, dirZ);
  shots.push({ obj, x: sx, z: sz, y: 0.95, vx: dirX * s.speed, vz: dirZ * s.speed, life: 1.6, dmg: s.dmg * G.dmg(), r: s.r, pierce: s.pierce || 1, kind: s.kind, hit: new Set(), foe: false });
  SFX[s.kind]();
}
// ---------------------------------------------------------------- special attacks (one per hero, on a cooldown)
const boltLines = [];
function lightning(x0, y0, z0, x1, y1, z1) {
  const pts = [], n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n, j = i === 0 || i === n ? 0 : 0.35;
    pts.push(V3(lerp(x0, x1, t) + rand(-j, j), lerp(y0, y1, t) + rand(-j, j) * 0.6, lerp(z0, z1, t) + rand(-j, j)));
  }
  const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 36, 0.035, 5), new THREE.MeshBasicMaterial({ color: hdr(0xb8ecff, 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  dynRoot.add(line); boltLines.push({ line, t: 0.32 });
  for (const p of pts) glowFX.emit(p.x, p.y, p.z, rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3), 0.3, 0.16, 0x8ae8ff, 1);
}
function useSpecial() {
  if (state.mode !== 'play') return;
  const k = state.hero, def = HEROES[k], R = heroes[k];
  player.spCd = player.spMax = def.special.cd * G.cdr();
  const dm = G.dmg();
  const fx = Math.sin(player.face), fz = Math.cos(player.face);
  if (k === 'barbarian') { // Whirlwind: hits everything around
    player.spin = 0.5; R.atk = 1; SFX.whirl(); view.shake = Math.max(view.shake, 0.25);
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz) || 1;
      if (d < 2.9 + e.r) damageEnemy(e, 75 * dm, (dx / d) * 4, (dz / d) * 4);
    }
    for (const n of nests) if (n.alive && Math.hypot(n.x - player.x, n.z - player.z) < 3.4) damageNest(n, 45 * dm);
    for (let i = 0; i < (REDUCED ? 12 : 28); i++) { const a = (i / 28) * TAU * (REDUCED ? 28 / 12 : 1); glowFX.emit(player.x + Math.sin(a) * 1.4, 0.8, player.z + Math.cos(a) * 1.4, Math.sin(a + 1.4) * 6, 0.4, Math.cos(a + 1.4) * 6, 0.35, 0.16, 0xffe0a0, 0.9, 0, 3); }
  } else if (k === 'valkyrie') { // Shield charge: a dash that bowls insects aside, unhurt
    player.dash = 0.34; player.dashX = fx; player.dashZ = fz; player.dashHit = new Set(); player.invuln = 0.5; SFX.charge();
  } else if (k === 'wizard') { // Chain lightning: jumps between up to six insects or nests
    SFX.zap(); flash.set(0.6, 0.85, 1, REDUCED ? 0.08 : 0.22);
    let fromX = player.x, fromZ = player.z, fromY = 1.6; const done = new Set();
    for (let hop = 0; hop < 6; hop++) {
      let best = null, bd = 1e9;
      const cand = (o, isNest) => {
        if (!o.alive || done.has(o)) return;
        const d = Math.hypot(o.x - fromX, o.z - fromZ);
        if (d < (hop ? 6 : 10) && d < bd && lineOfSight(fromX, fromZ, o.x, o.z)) { bd = d; best = [o, isNest]; }
      };
      for (const e of enemies) cand(e, false);
      for (const n of nests) cand(n, true);
      if (!best) break;
      const [o, isNest] = best, y = isNest ? 1 : o.def.fly ? 1 : 0.4;
      done.add(o); lightning(fromX, fromY, fromZ, o.x, y, o.z);
      if (isNest) damageNest(o, 45 * dm); else damageEnemy(o, 85 * dm);
      fromX = o.x; fromZ = o.z; fromY = y;
    }
    if (!done.size) { lightning(player.x, 1.6, player.z, player.x + fx * 4, 0.3, player.z + fz * 4); say('No insects in reach of the lightning.', 1500); }
    R.atk = 1;
  } else { // Arrow volley: a wide fan
    R.atk = 1; SFX.volley();
    const s = def.shot, base = Math.atan2(fx, fz);
    for (let i = 0; i < 11; i++) {
      const a = base + (i / 10 - 0.5) * 1.25, dx = Math.sin(a), dz = Math.cos(a);
      const obj = SHOT_LOOK.arrow.clone(); dynRoot.add(obj);
      const sx = player.x + dx * 0.6, sz = player.z + dz * 0.6;
      obj.position.set(sx, 0.95, sz); obj.rotation.y = a;
      shots.push({ obj, x: sx, z: sz, y: 0.95, vx: dx * s.speed, vz: dz * s.speed, life: 1.2, dmg: 18 * dm, r: s.r, pierce: 2, kind: 'arrow', hit: new Set(), foe: false });
    }
  }
  refreshHud();
}
function updateSpecial(dt) {
  player.spin = Math.max(0, player.spin - dt);
  if (player.dash > 0) {
    player.dash -= dt;
    player.x += player.dashX * 16 * dt; player.z += player.dashZ * 16 * dt;
    collideCircle(player, player.r);
    if (!REDUCED) dustFX.emit(player.x + rand(-0.3, 0.3), 0.15, player.z + rand(-0.3, 0.3), 0, 0.5, 0, 0.5, 0.35, 0xb8a890, 0.45, 0, 2, 1.5);
    for (const e of enemies) {
      if (!e.alive || player.dashHit.has(e)) continue;
      const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
      if (d < player.r + e.r + 0.5) { // shove to the side of the charge
        player.dashHit.add(e);
        const side = (dx * player.dashZ - dz * player.dashX) >= 0 ? 1 : -1;
        damageEnemy(e, 65 * G.dmg(), (player.dashX * 0.5 + player.dashZ * side) * 7, (player.dashZ * 0.5 - player.dashX * side) * 7);
      }
    }
    for (const n of nests) {
      if (n.alive && !player.dashHit.has(n) && Math.hypot(n.x - player.x, n.z - player.z) < 1.5) { player.dashHit.add(n); damageNest(n, 40 * G.dmg()); player.dash = 0; view.shake = 0.3; }
    }
  }
  for (let i = boltLines.length - 1; i >= 0; i--) {
    const b = boltLines[i]; b.t -= dt; b.line.material.opacity = Math.max(0, b.t / 0.32);
    if (b.t <= 0) { dynRoot.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose(); boltLines.splice(i, 1); }
  }
}
function aimAssist(fx, fz, range = 10) { // nudge toward the best target within about 25 degrees of facing (wider for melee)
  let best = null, bestScore = range < 5 ? 0.55 : 0.9;
  const consider = (x, z) => {
    const ax = x - player.x, az = z - player.z, d = Math.hypot(ax, az);
    if (d < 0.05 || d > range) return;
    const c = (ax * fx + az * fz) / d, score = c - d * 0.006;
    if (score > bestScore && (d < 2 || lineOfSight(player.x, player.z, x, z))) { bestScore = score; best = [ax / d, az / d]; }
  };
  for (const e of enemies) if (e.alive) consider(e.x, e.z);
  for (const n of nests) if (n.alive) consider(n.x, n.z);
  return best || [fx, fz];
}
function spit(e) {
  const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz) || 1, sp = 8.5;
  const lead = d / sp * 0.4;
  const tx = player.x + (player.vx || 0) * lead, tz = player.z + (player.vz || 0) * lead;
  const ax = tx - e.x, az = tz - e.z, ad = Math.hypot(ax, az) || 1;
  const obj = SHOT_LOOK.acid.clone(); dynRoot.add(obj);
  const sx = e.x - Math.sin(e.face) * 0.5, sz = e.z - Math.cos(e.face) * 0.5;
  obj.position.set(sx, 0.4, sz);
  shots.push({ obj, x: sx, z: sz, y: 0.4, vx: (ax / ad) * sp, vz: (az / ad) * sp, life: 2, dmg: e.def.dmg, r: 0.25, pierce: 1, kind: 'acid', hit: new Set(), foe: true });
  SFX.spit();
}
function usePotion() {
  if (state.mode !== 'play') return;
  if (player.potions <= 0) { say('No potions. Find a blue flask first.', 1800); return; }
  player.potions--;
  const pow = HEROES[state.hero].magic * G.potion(), R = 14;
  SFX.potion(); view.shake = 0.5;
  flash.set(0.75, 0.9, 1, REDUCED ? 0.15 : 0.55);
  blastRing.visible = true; blastRing.position.set(player.x, 0.3, player.z); blastRing.userData.t = 0;
  blastLight.position.set(player.x, 3, player.z); blastLight.intensity = 400;
  burst(player.x, 1, player.z, 60, 0x9fdcff, { speed: 9, size: 0.25, life: 0.8, up: 2, grav: 1 });
  for (const e of enemies) if (e.alive && Math.hypot(e.x - player.x, e.z - player.z) < R) damageEnemy(e, 110 * pow);
  for (const n of nests) if (n.alive && Math.hypot(n.x - player.x, n.z - player.z) < R) damageNest(n, 50 * pow);
  refreshHud();
}

// ---------------------------------------------------------------- loot and inventory
const RARITY = [
  { name: 'Common', css: '#d8cfbd', hex: 0xd8cfbd, k: 1, aff: 0, prefix: ['Worn', 'Plain', 'Old'], scrap: 20 },
  { name: 'Fine', css: '#86e070', hex: 0x6fdc5a, k: 1.6, aff: 1, prefix: ['Sturdy', 'Keen', 'Fine'], scrap: 50 },
  { name: 'Rare', css: '#6ab8ff', hex: 0x4aa8ff, k: 2.3, aff: 1, prefix: ['Glinting', 'Dewforged', 'Honed'], scrap: 120 },
  { name: 'Epic', css: '#d494ff', hex: 0xc070ff, k: 3.1, aff: 2, prefix: ['Royal', 'Ancient', 'Queensguard'], scrap: 250 },
];
const SLOTS = ['weapon', 'armour', 'charm'];
const SLOT_NAME = { weapon: 'Weapon', armour: 'Armour', charm: 'Charm' };
const WEAPON_BASE = { barbarian: ['Axe', 'Cleaver', 'Greataxe'], valkyrie: ['Sword', 'Blade', 'Sabre'], wizard: ['Staff', 'Wand', 'Rod'], archer: ['Bow', 'Longbow', 'Recurve Bow'] };
const ARMOUR_BASE = ['Chitin Vest', 'Beetle-shell Mail', 'Silk Jerkin', 'Bark Plate'];
const CHARM_BASE = ['Amber Charm', 'Dewdrop Ring', 'Pollen Pendant', 'Resin Sigil'];
const STAT = { // label, roll range per rarity step (percent), name suffix
  dmg: ['damage', [6, 10], 'Ferocity'],
  armor: ['armour', [3, 5], 'the Shell'],
  speed: ['move speed', [3, 5], 'Swiftness'],
  haste: ['attack speed', [4, 7], 'Haste'],
  cdr: ['special cooldown', [5, 8], 'Focus'],
  potion: ['potion power', [8, 12], 'Brewing'],
};
const STAT_KEYS = Object.keys(STAT);
const MAIN = { weapon: 'dmg', armour: 'armor', charm: 'speed' };
const AFFIX = { weapon: ['haste', 'cdr', 'speed'], armour: ['speed', 'potion', 'dmg'], charm: ['cdr', 'potion', 'haste', 'dmg', 'armor'] };
const DROP = { termite: 0.05, wasp: 0.07, beetle: 0.14, spitter: 0.14 };
const BAG_SIZE = 8;
const gear = { equip: { weapon: null, armour: null, charm: null }, bag: [], total: {} };
let loot = [], itemId = 0;
const pick = (a) => a[(Math.random() * a.length) | 0];
function rollRarity(src) {
  const w = { foe: [62, 29, 8, 1], nest: [0, 50, 38, 12], chest: [0, 0, 62, 38], floor: [0, 75, 25, 0] }[src];
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 4; i++) { r -= w[i]; if (r < 0) return i; }
  return 0;
}
function makeItem(src, slot = pick(SLOTS)) {
  const rar = rollRarity(src), R = RARITY[rar], stats = {};
  const roll = (key, scale = 1) => { const [lo, hi] = STAT[key][1]; stats[key] = (stats[key] || 0) + Math.max(1, Math.round(rand(lo, hi) * R.k * scale)); };
  roll(MAIN[slot]);
  const aff = [...AFFIX[slot]].sort(() => Math.random() - 0.5).slice(0, R.aff);
  for (const a of aff) roll(a, 0.7);
  const base = slot === 'weapon' ? pick(WEAPON_BASE[state.hero]) : slot === 'armour' ? pick(ARMOUR_BASE) : pick(CHARM_BASE);
  return { id: ++itemId, slot, rar, stats, name: `${pick(R.prefix)} ${base}${aff.length ? ' of ' + STAT[aff[0]][2] : ''}` };
}
const itemScore = (it) => (it ? Object.entries(it.stats).reduce((a, [k, v]) => a + v * (k === 'armor' ? 1.6 : k === 'potion' ? 0.4 : 1), 0) : 0);
const fmtStat = (k, v) => `${k === 'cdr' ? (v >= 0 ? '−' : '+') : v >= 0 ? '+' : '−'}${Math.abs(v)}% ${STAT[k][0]}`;
const statLines = (it) => Object.entries(it.stats).map(([k, v]) => fmtStat(k, v));
const hasUpgrade = () => gear.bag.some((it) => itemScore(it) > itemScore(gear.equip[it.slot]));
function recalcGear() {
  const t = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  for (const sl of SLOTS) { const it = gear.equip[sl]; if (it) for (const [k, v] of Object.entries(it.stats)) t[k] += v; }
  gear.total = t;
}
recalcGear();
const G = { // what the equipped gear does to the hero
  dmg: () => 1 + gear.total.dmg / 100,
  armor: (base) => Math.min(0.8, base + gear.total.armor / 100),
  speed: () => 1 + gear.total.speed / 100,
  haste: () => Math.max(0.5, 1 - gear.total.haste / 100),
  cdr: () => Math.max(0.4, 1 - gear.total.cdr / 100),
  potion: () => 1 + gear.total.potion / 100,
};
// loot on the floor: a small model of the item in a beam of its rarity colour
const lootLook = {};
function lootModel(slot, rar) {
  const key = slot + rar;
  if (!lootLook[key]) {
    const g = new THREE.Group(), c = RARITY[rar].hex;
    if (slot === 'weapon') kit(g, [P('metal', extrude([[0, 0], [0.05, 0.03], [0.045, 0.5], [0, 0.6], [-0.045, 0.5], [-0.05, 0.03]], 0.02), 0xdfe4ea, [0, 0.08, 0]), P('metal', BOX, c, [0, 0.07, 0], [0, 0, 0], [0.24, 0.04, 0.05]), P('leather', CYL, 0x4a2e1a, [0, -0.02, 0], [0, 0, 0], [0.025, 0.16, 0.025]), P('glow', SPHlo, hdr(c, 1.6), [0, -0.12, 0], [0, 0, 0], 0.04)], false);
    else if (slot === 'armour') kit(g, [P('metal', SPH, 0xb8bec8, [0, 0.1, 0], [0, 0, 0], [0.22, 0.25, 0.15]), P('metal', torus(0.2, 0.025, TAU, 6, 24), c, [0, -0.02, 0], [Math.PI / 2, 0, 0], [1, 0.75, 1]), P('metal', torus(0.075, 0.02, TAU, 6, 16), c, [0.2, 0.22, 0], [0, Math.PI / 2, 0]), P('metal', torus(0.075, 0.02, TAU, 6, 16), c, [-0.2, 0.22, 0], [0, Math.PI / 2, 0]), P('glow', OCTA, hdr(c, 1.8), [0, 0.16, 0.15], [0, 0, 0], [0.04, 0.06, 0.03])], false);
    else kit(g, [P('metal', torus(0.12, 0.025, TAU, 8, 24), 0xd8b35a, [0, 0, 0]), P('glow', OCTA, hdr(c, 2.2), [0, 0.13, 0], [0, 0, 0], [0.07, 0.1, 0.07])], false);
    lootLook[key] = g;
  }
  return lootLook[key].clone();
}
const BEAM_GEO = new THREE.CylinderGeometry(0.14, 0.32, 3.2, 14, 1, true);
BEAM_GEO.translate(0, 1.6, 0);
{ const p = BEAM_GEO.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = p.getY(i) > 1 ? 0 : 1; col.set([v, v, v], i * 3); } BEAM_GEO.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
const beamMat = RARITY.map((r) => new THREE.MeshBasicMaterial({ color: hdr(r.hex, 0.55), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
function dropLoot(x, z, src, slot) {
  const item = makeItem(src, slot), obj = new THREE.Group(), model = lootModel(item.slot, item.rar);
  const beam = new THREE.Mesh(BEAM_GEO, beamMat[item.rar]); beam.renderOrder = 2;
  obj.add(model, beam); obj.position.set(x, 0, z); dynRoot.add(obj);
  loot.push({ item, obj, model, x, z, t: rand(0, 6), taken: false, wait: src === 'floor' ? 0 : 0.5 });
  if (state.mode === 'play') {
    burst(x, 0.6, z, 14, RARITY[item.rar].hex, { speed: 2, size: 0.14, life: 0.7, up: 2.5 });
    popup(RARITY[item.rar].name + ' ' + SLOT_NAME[item.slot].toLowerCase(), x, 1.8, z, 'loot r' + item.rar);
    if (item.rar >= 2) SFX.rare();
  }
}
function updateLoot(dt) {
  player.fullMsg -= dt;
  for (const L of loot) {
    if (L.taken) continue;
    L.t += dt; L.wait -= dt;
    L.model.position.y = 0.55 + (REDUCED ? 0 : Math.sin(L.t * 2.4) * 0.08); L.model.rotation.y = L.t * 1.6;
    if (L.wait > 0 || Math.hypot(L.x - player.x, L.z - player.z) > 1) continue;
    if (takeItem(L.item)) { L.taken = true; dynRoot.remove(L.obj); }
    else if (player.fullMsg <= 0) { player.fullMsg = 3; say(`Your pack is full. ${IS_TOUCH ? 'Tap the bag' : 'Press I'} to scrap something.`, 2400); }
  }
  if (loot.length > 30) loot = loot.filter((L) => !L.taken);
}
function takeItem(it) {
  const cur = gear.equip[it.slot];
  let how = 'bag';
  if (!cur) { gear.equip[it.slot] = it; recalcGear(); how = 'equipped'; }
  else { if (gear.bag.length >= BAG_SIZE) return false; gear.bag.push(it); if (itemScore(it) > itemScore(cur)) how = 'better'; }
  player.lootFound++; SFX.loot();
  popup(it.name, player.x, 2.4, player.z, 'loot r' + it.rar);
  const lines = statLines(it).join(', ');
  if (how === 'equipped') say(`Equipped ${it.name}: ${lines}.`, 3200);
  else if (how === 'better') say(`${it.name} (${lines}) beats your ${SLOT_NAME[it.slot].toLowerCase()}. ${IS_TOUCH ? 'Tap the bag' : 'Press I'} to equip it.`, 3800);
  else say(`${it.name} went in your pack.`, 2200);
  refreshHud();
  return true;
}
// the pack screen
const ICON = {
  weapon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4 9.5 14.5M20 4h-4.5M20 4v4.5M6.5 12.5l5 5M4 20l4-4"/></svg>',
  armour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/><path d="M12 7v10"/></svg>',
  charm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l3-5h6l3 5-6 11zM6 9h12M9.5 9 12 20l2.5-11"/></svg>',
};
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let invSel = null;
const findItem = (id) => SLOTS.map((sl) => gear.equip[sl]).find((it) => it && it.id === id) || gear.bag.find((it) => it.id === id) || null;
function openInv() {
  if (state.mode !== 'play') return;
  state.mode = 'inv'; keys.clear(); input.mouseFire = false;
  const up = gear.bag.find((it) => itemScore(it) > itemScore(gear.equip[it.slot]));
  invSel = (up || gear.bag[0] || SLOTS.map((sl) => gear.equip[sl]).find(Boolean) || {}).id ?? null;
  ui.inv.hidden = false; renderInv();
  (ui.inv.querySelector('.inv-item.sel') || $('inv-close')).focus();
}
function closeInv() {
  if (state.mode !== 'inv') return;
  state.mode = 'play'; ui.inv.hidden = true; refreshHud(true); canvas.focus({ preventScroll: true });
}
function renderInv() {
  const def = HEROES[state.hero];
  const btn = (it, wide) => {
    const better = !wide && itemScore(it) > itemScore(gear.equip[it.slot]);
    const label = `${it.name}, ${RARITY[it.rar].name.toLowerCase()} ${SLOT_NAME[it.slot].toLowerCase()}${better ? ', an upgrade' : ''}`;
    return `<button type="button" class="inv-item${invSel === it.id ? ' sel' : ''}" data-id="${it.id}" aria-label="${esc(label)}" aria-pressed="${invSel === it.id}" style="--rc:${RARITY[it.rar].css}">${ICON[it.slot]}${wide ? `<span class="nm">${esc(it.name)}<small>${SLOT_NAME[it.slot]}</small></span>` : ''}${better ? '<span class="up" aria-hidden="true">▲</span>' : ''}</button>`;
  };
  $('inv-equip').innerHTML = SLOTS.map((sl) => gear.equip[sl] ? btn(gear.equip[sl], true) : `<div class="inv-item empty">${ICON[sl]}<span class="nm">No ${SLOT_NAME[sl].toLowerCase()}<small>${SLOT_NAME[sl]}</small></span></div>`).join('');
  $('inv-bag').innerHTML = Array.from({ length: BAG_SIZE }, (_, i) => gear.bag[i] ? btn(gear.bag[i], false) : '<div class="inv-item empty" aria-hidden="true"></div>').join('');
  $('inv-count').textContent = `${gear.bag.length} of ${BAG_SIZE}`;
  const t = gear.total;
  $('inv-totals').innerHTML = [
    ['Damage', `+${t.dmg}%`], ['Armour', `${Math.round(G.armor(def.armor) * 100)}% less harm`], ['Move speed', `+${t.speed}%`],
    ['Attack speed', `+${t.haste}%`], ['Special cooldown', `${Math.round(def.special.cd * G.cdr())} s`], ['Potion power', `+${t.potion}%`],
  ].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  const it = findItem(invSel), d = $('inv-detail');
  if (!it) { d.innerHTML = `<p class="meta">${gear.bag.length || SLOTS.some((sl) => gear.equip[sl]) ? 'Choose an item to see it.' : 'Your pack is empty. Insects, nests and chests drop weapons, armour and charms.'}</p>`; return; }
  const worn = gear.equip[it.slot] === it, cur = gear.equip[it.slot];
  let cmp = '';
  if (!worn && cur) {
    const keys2 = STAT_KEYS.filter((k) => (it.stats[k] || 0) !== (cur.stats[k] || 0));
    cmp = `<p class="meta">Compared with your ${esc(cur.name)}:</p><ul class="cmp">${keys2.map((k) => { const dv = (it.stats[k] || 0) - (cur.stats[k] || 0); return `<li class="${dv > 0 ? 'pos' : 'neg'}">${fmtStat(k, dv)}</li>`; }).join('') || '<li>No difference</li>'}</ul>`;
  }
  const canUnequip = worn && gear.bag.length < BAG_SIZE;
  d.innerHTML = `<h4 style="color:${RARITY[it.rar].css}">${esc(it.name)}</h4><p class="meta">${RARITY[it.rar].name} ${SLOT_NAME[it.slot].toLowerCase()}${worn ? ' &middot; equipped' : ''}</p>
    <ul>${statLines(it).map((l) => `<li>${l}</li>`).join('')}</ul>${cmp}
    <div class="actions">${worn ? (canUnequip ? '<button type="button" class="btn" data-inv="unequip">Take off</button>' : '') : `<button type="button" class="btn btn--primary" data-inv="equip">${cur ? 'Swap and equip' : 'Equip'}</button>`}
    <button type="button" class="btn" data-inv="scrap">Scrap for ${RARITY[it.rar].scrap} gold</button></div>`;
}
$('inv').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'inv-close') { closeInv(); return; }
  if (b.dataset.id) { invSel = +b.dataset.id; renderInv(); ui.inv.querySelector(`[data-id="${invSel}"]`)?.focus(); return; }
  const it = findItem(invSel); if (!it) return;
  const act = b.dataset.inv, bi = gear.bag.indexOf(it);
  if (act === 'equip' && bi >= 0) { const cur = gear.equip[it.slot]; gear.equip[it.slot] = it; if (cur) gear.bag[bi] = cur; else gear.bag.splice(bi, 1); SFX.equip(); }
  else if (act === 'unequip' && gear.equip[it.slot] === it && gear.bag.length < BAG_SIZE) { gear.equip[it.slot] = null; gear.bag.push(it); SFX.equip(); }
  else if (act === 'scrap') {
    if (bi >= 0) gear.bag.splice(bi, 1); else if (gear.equip[it.slot] === it) gear.equip[it.slot] = null;
    const g = RARITY[it.rar].scrap; player.score += g; player.treasure += g; SFX.coin(); invSel = null;
  }
  recalcGear(); renderInv();
  (ui.inv.querySelector(`[data-id="${invSel}"]`) || ui.inv.querySelector('.inv-item[data-id]') || $('inv-close')).focus();
});

// ---------------------------------------------------------------- update
let dripT = 3;
function update(dt) {
  state.time += dt;
  readInput();
  const def = HEROES[state.hero], R = heroes[state.hero];
  // movement
  const mv = Math.hypot(input.mx, input.mz);
  const sp = def.speed * G.speed();
  const ox = player.x, oz = player.z;
  player.x += input.mx * sp * dt; player.z += input.mz * sp * dt;
  // ground insects block the hero, who can nudge them a little
  for (const e of enemies) {
    if (!e.alive || e.def.fly) continue;
    const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz), min = player.r + e.r;
    if (d < min && d > 1e-4) { const push = min - d; player.x += (dx / d) * push * 0.7; player.z += (dz / d) * push * 0.7; e.x -= (dx / d) * push * 0.3; e.z -= (dz / d) * push * 0.3; }
  }
  collideCircle(player, player.r);
  player.vx = (player.x - ox) / Math.max(dt, 1e-4); player.vz = (player.z - oz) / Math.max(dt, 1e-4);
  if (input.aimMouse && input.mouseFire) {
    const ax = player.aimX - player.x, az = player.aimZ - player.z;
    if (Math.hypot(ax, az) > 0.3) player.face = Math.atan2(ax, az);
  } else if (mv > 0.15) player.face = Math.atan2(input.mx, input.mz);
  let df = player.face - R.root.rotation.y; df = Math.atan2(Math.sin(df), Math.cos(df));
  R.root.rotation.y += df * damp(16, dt);
  if (player.spin > 0) R.root.rotation.y = player.face + (1 - player.spin / 0.5) * TAU * 2;
  R.root.position.set(player.x, 0, player.z);
  R.move = lerp(R.move, Math.min(1, Math.hypot(player.vx, player.vz) / sp), damp(12, dt));
  // attack
  player.cd -= dt; player.hurtCd -= dt;
  if (input.fire && player.cd <= 0) {
    player.cd = (def.shot ? def.shot.rate : def.rate) * G.haste();
    let fx = Math.sin(player.face), fz = Math.cos(player.face);
    if (!input.aimMouse) { [fx, fz] = aimAssist(fx, fz, def.shot ? 10 : (def.reach || 1.5) + 1.2); player.face = Math.atan2(fx, fz); }
    fireShot(fx, fz);
  }
  // special attack
  const wasCooling = player.spCd > 0;
  player.spCd = Math.max(0, player.spCd - dt); player.invuln -= dt;
  if (wasCooling && player.spCd === 0) { SFX.ready(); }
  if ((input.special || player.spQueued) && player.spCd <= 0 && player.dash <= 0) useSpecial();
  player.spQueued = false;
  updateSpecial(dt);
  updateLoot(dt);
  // health drains slowly, as in the classic arcade crawlers
  player.hp -= dt;
  player.popT -= dt;
  if (player.dmgPop >= 1 && player.popT <= 0) { popup(`-${Math.round(player.dmgPop)}`, player.x, 2, player.z, 'bad'); player.dmgPop = 0; player.popT = 0.45; }
  if (player.hp < 200 && !player.lowWarned) { player.lowWarned = true; say('Your health is running low. Find food!', 3200); SFX.low(); }
  if (player.hp >= 260) player.lowWarned = false;
  // tile changes: pathing, doors, pickups
  const tile = ti(toTile(player.x), toTile(player.z));
  if (tile !== player.tile) { player.tile = tile; computeFlow(); }
  player.lockMsg -= dt;
  for (const d of doors) {
    if (d.open) continue;
    const near = d.tiles.some(([c, r]) => Math.abs(player.x - c * T) < T / 2 + player.r + 0.12 && Math.abs(player.z - r * T) < T / 2 + player.r + 0.12);
    if (!near) continue;
    if (player.keys > 0) {
      player.keys--; d.open = true; SFX.door(); say('The door grinds open.');
      for (const [c, r] of d.tiles) { solid[ti(c, r)] = 0; burst(c * T, 0.3, r * T, 16, 0x9a8a70, { glow: false, speed: 2, size: 0.4, life: 1.2, grav: 0.4, up: 0.8, alpha: 0.5, grow: 1.5 }); }
      computeFlow();
    } else if (player.lockMsg <= 0) { player.lockMsg = 3; say('Locked. You need a key.', 1800); SFX.locked(); }
  }
  for (const it of items) {
    if (it.taken) continue;
    if (Math.hypot(it.x - player.x, it.z - player.z) > 0.95) continue;
    pickUp(it);
  }
  const [ec, er] = exitTile;
  if (Math.hypot(player.x - ec * T, player.z - er * T) < 0.75) { endGame(true); return; }
  updateNests(dt);
  updateEnemies(dt);
  updateShots(dt);
  if (player.hp <= 0) { player.hp = 0; refreshHud(); endGame(false); return; }
  // ambience
  dripT -= dt; if (dripT < 0) { dripT = rand(2.5, 7); SFX.drip(); }
  if (buzz) {
    let near = 99; for (const e of enemies) if (e.alive && e.type === 'wasp') near = Math.min(near, Math.hypot(e.x - player.x, e.z - player.z));
    buzz.gain.setTargetAtTime(muted ? 0 : clamp(1 - near / 12, 0, 1) * 0.035, actx.currentTime, 0.1);
  }
  refreshHud();
}
function pickUp(it) {
  const ch = it.ch;
  if (ch === 'C') {
    if (it.opened) return;
    it.opened = true; it.taken = true; SFX.chest();
    player.score += 150; player.treasure += 150;
    burst(it.x, 0.8, it.z, 24, 0xffd04a, { speed: 3, size: 0.16, life: 0.8, up: 4 });
    popup('+150', it.x, 1.6, it.z);
    dropLoot(it.x, it.z, 'chest');
    return;
  }
  it.taken = true; dynRoot.remove(it.obj);
  const y = it.obj.userData.float ? 1 : 0.4;
  if (ch === '$') { player.score += 50; player.treasure += 50; SFX.coin(); popup('+50', it.x, 1.4, it.z); burst(it.x, y, it.z, 14, 0xffd04a, { speed: 2.5, size: 0.14, life: 0.6, up: 3 }); }
  else if (ch === 'K') { player.keys++; SFX.key(); popup('Key', it.x, 1.6, it.z, 'key'); say(player.keys > 1 ? 'Another key.' : 'You found a key. Keys open locked doors.'); burst(it.x, y, it.z, 18, 0xffe08a, { speed: 2.5, size: 0.14, life: 0.7, up: 2 }); }
  else if (ch === 'F') { player.hp += 150; SFX.food(); popup('+150 health', it.x, 1.4, it.z, 'hp'); say('A roast feast!'); burst(it.x, y, it.z, 14, 0xa8ff8a, { speed: 2, size: 0.14, life: 0.7, up: 2 }); }
  else if (ch === 'H') { player.hp += 75; SFX.food(); popup('+75 health', it.x, 1.4, it.z, 'hp'); say('Sweet honeydew.'); burst(it.x, y, it.z, 12, 0xffc040, { speed: 2, size: 0.14, life: 0.7, up: 2 }); }
  else if (ch === 'P') {
    player.potions++; SFX.key(); popup('Potion', it.x, 1.4, it.z, 'key');
    say(IS_TOUCH ? 'A potion! Tap Potion to blast every insect nearby.' : 'A potion! Press E to blast every insect nearby.', 3200);
    burst(it.x, y, it.z, 16, 0x6ab8ff, { speed: 2.5, size: 0.14, life: 0.7, up: 2 });
  }
}
function updateNests(dt) {
  let alive = 0; for (const e of enemies) if (e.alive) alive++;
  for (const n of nests) {
    if (!n.alive) continue;
    const top = n.obj.userData.top, s = 0.55 + 0.15 * n.level;
    top.scale.set(lerp(top.scale.x, 0.85 + n.level * 0.05, damp(8, dt)), lerp(top.scale.y, s, damp(8, dt)), lerp(top.scale.z, 0.85 + n.level * 0.05, damp(8, dt)));
    if (n.obj.userData.eyes) n.obj.userData.eyes.visible = (state.time * 0.7 + n.x) % 3 > 0.4;
    const d = Math.hypot(n.x - player.x, n.z - player.z);
    if (d > 15 || alive >= 34) continue;
    n.timer -= dt;
    if (n.timer > 0) continue;
    n.timer = n.def.every * rand(0.8, 1.25);
    const opts = [];
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const c = n.c + dc, r = n.r + dr; if (c > 0 && r > 0 && c < MW && r < MH && !solid[ti(c, r)]) opts.push([c, r]); }
    if (!opts.length) continue;
    const [c, r] = opts[(Math.random() * opts.length) | 0];
    const e = spawnEnemy(n.def.kind, lerp(n.x, c * T, 0.55), lerp(n.z, r * T, 0.55)); e.spawnT = 0.35; alive++;
    burst(e.x, 0.3, e.z, 8, 0x9a7a50, { glow: false, speed: 1.5, size: 0.3, life: 0.6, grav: 2, alpha: 0.6 });
  }
}
function updateEnemies(dt) {
  const t = state.time;
  for (const e of enemies) {
    if (!e.alive) continue;
    const def = e.def, ud = e.obj.anim;
    e.cd -= dt; e.ph += dt;
    const dx = player.x - e.x, dz = player.z - e.z, dist = Math.hypot(dx, dz);
    let tx = null, tz = null, want = 1;
    if (dist < 20) {
      const los = dist < 9 && lineOfSight(e.x, e.z, player.x, player.z);
      if (def.ranged && los) {
        if (dist < 3.5) { tx = e.x - dx; tz = e.z - dz; }
        else if (dist > 7.5) { tx = player.x; tz = player.z; }
        else want = 0;
        if (e.cd <= 0 && dist < 9.5) { e.charge += dt; if (e.charge > 0.45) { spit(e); e.cd = def.cd * rand(0.85, 1.2); e.charge = 0; } }
      } else if (los && dist < 3.2) { tx = player.x; tz = player.z; }
      else { const s = flowStep(e); if (s) { tx = s[0]; tz = s[1]; } }
    }
    let mx = 0, mz = 0;
    if (tx !== null && want) { const ax = tx - e.x, az = tz - e.z, l = Math.hypot(ax, az); if (l > 0.05) { mx = ax / l; mz = az / l; } }
    if (def.fly) { const w = Math.sin(t * 3 + e.wobble) * 0.6; const px = -mz, pz = mx; mx += px * w; mz += pz * w; }
    // separation
    for (const o of enemies) {
      if (o === e || !o.alive) continue;
      const sx = e.x - o.x, sz = e.z - o.z, d2 = sx * sx + sz * sz, min = e.r + o.r;
      if (d2 < min * min && d2 > 1e-6) { const d = Math.sqrt(d2), k = (min - d) / min; mx += (sx / d) * k * 1.6; mz += (sz / d) * k * 1.6; }
    }
    const sp = def.speed * (e.spawnT > 0 ? 0.3 : 1);
    e.spawnT -= dt;
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    e.vx = lerp(e.vx, mx * sp, damp(8, dt)); e.vz = lerp(e.vz, mz * sp, damp(8, dt));
    e.x += e.vx * dt; e.z += e.vz * dt;
    if (!def.fly) { // stop at the hero instead of pushing them along
      const ox = e.x - player.x, oz = e.z - player.z, od = Math.hypot(ox, oz), min = e.r + player.r;
      if (od < min && od > 1e-4) { e.x = player.x + (ox / od) * min; e.z = player.z + (oz / od) * min; }
    }
    collideCircle(e, e.r);
    // facing: spitters turn their rear to the player when charging
    let faceTo = Math.hypot(e.vx, e.vz) > 0.2 ? Math.atan2(e.vx, e.vz) : e.face;
    if (def.ranged && e.charge > 0) faceTo = Math.atan2(-dx, -dz);
    else if (dist < 3) faceTo = Math.atan2(dx, dz);
    let df = faceTo - e.face; df = Math.atan2(Math.sin(df), Math.cos(df)); e.face += df * damp(10, dt);
    e.obj.position.set(e.x, 0, e.z); e.obj.rotation.y = e.face;
    // melee bites
    if (!def.ranged && dist < e.r + player.r + 0.25 && e.cd <= 0) { e.cd = def.cd * rand(0.85, 1.15); hurtPlayer(def.dmg, e); e.lunge = 1; }
    if (def.ranged && dist < e.r + player.r + 0.2 && e.cd <= 0) { e.cd = def.cd; hurtPlayer(def.dmg * 0.5, e); }
    // animation
    const spd = Math.hypot(e.vx, e.vz);
    const gait = e.ph * (6 + spd * 3);
    for (const lg of ud.legs) {
      const p = lg.userData.ph ?? 0;
      lg.rotation.y = (lg.userData.rest?.y ?? 0) + Math.sin(gait + p) * 0.45 * Math.min(1, spd + 0.15);
      lg.rotation.z = Math.max(0, Math.cos(gait + p)) * 0.3 * (lg.userData.side ?? 1) * Math.min(1, spd);
    }
    if (def.fly) {
      ud.body.position.y = 1.0 + Math.sin(t * 5 + e.wobble) * 0.12;
      for (const w of ud.wings) w.rotation.z = (REDUCED ? 0.2 : Math.sin(t * 55 + e.wobble) * 0.7) * w.userData.side;
      if (ud.abd) ud.abd.rotation.x = 0.38 + Math.sin(t * 4 + e.wobble) * 0.12;
    } else {
      ud.body.position.y = (e.type === 'beetle' ? 0.36 : e.type === 'termite' ? 0.2 : 0.26) + Math.abs(Math.sin(gait)) * 0.02;
    }
    if (e.lunge) { e.lunge = Math.max(0, e.lunge - dt * 5); ud.body.position.z = Math.sin(e.lunge * Math.PI) * 0.2; }
    if (ud.tip) { const s = 1 + e.charge * 4; ud.tip.scale.setScalar(s); }
    if (e.spawnT > 0) e.obj.scale.setScalar(clamp(1 - e.spawnT * 2, 0.3, 1)); else e.obj.scale.setScalar(1);
  }
  if (enemies.length > 60) enemies = enemies.filter((e) => e.alive);
}
function updateShots(dt) {
  for (const s of shots) {
    if (!s.obj.parent) continue;
    s.life -= dt;
    const steps = 3;
    for (let k = 0; k < steps && s.obj.parent; k++) {
      s.x += (s.vx * dt) / steps; s.z += (s.vz * dt) / steps;
      if (blocksShot(toTile(s.x), toTile(s.z)) || s.life <= 0) {
        if (s.life > 0) { burst(s.x, s.y, s.z, s.kind === 'bolt' || s.kind === 'acid' ? 12 : 7, s.kind === 'bolt' ? 0x9ae8ff : s.kind === 'acid' ? 0xcaff3a : 0xffe0a0, { speed: 2.5, size: 0.12, life: 0.35 }); if (s.kind !== 'acid') SFX.clank(); }
        dynRoot.remove(s.obj); break;
      }
      if (s.foe) {
        if (Math.hypot(player.x - s.x, player.z - s.z) < player.r + s.r) { hurtPlayer(s.dmg, true); burst(s.x, s.y, s.z, 12, 0xcaff3a, { speed: 3, size: 0.14, life: 0.4 }); dynRoot.remove(s.obj); break; }
        continue;
      }
      for (const e of enemies) {
        if (!e.alive || s.hit.has(e)) continue;
        if (Math.hypot(e.x - s.x, e.z - s.z) < e.r + s.r) {
          s.hit.add(e); damageEnemy(e, s.dmg, s.vx / 20, s.vz / 20);
          if (--s.pierce <= 0) { dynRoot.remove(s.obj); break; }
        }
      }
      if (!s.obj.parent) break;
      for (const n of nests) {
        if (!n.alive) continue;
        if (Math.hypot(n.x - s.x, n.z - s.z) < 0.85 + s.r) { damageNest(n, s.dmg); dynRoot.remove(s.obj); break; }
      }
    }
    if (!s.obj.parent) continue;
    s.obj.position.set(s.x, s.y, s.z);
    if (s.kind === 'bolt') { glowFX.emit(s.x, s.y, s.z, rand(-0.4, 0.4), rand(-0.2, 0.4), rand(-0.4, 0.4), 0.35, 0.22, 0x6ad8ff, 0.8); }
    if (s.kind === 'acid') { glowFX.emit(s.x, s.y, s.z, rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3), 0.3, 0.16, 0xb8ff3a, 0.7); s.y = 0.4 + Math.sin((2 - s.life) * 6) * 0.08; }
  }
  if (shots.length > 40) shots = shots.filter((s) => s.obj.parent);
}

// ---------------------------------------------------------------- ambient animation (runs in every mode)
const torchDist = torches.map(() => 0), torchOrder = torches.map((_, i) => i);
function animateWorld(dt, t) {
  fireMat.uniforms.uTime.value = t;
  exitObj.userData.well.material.uniforms.uTime.value = t;
  // nearest torches get real lights
  torches.forEach((tc, i) => { torchDist[i] = (tc.pos.x - view.target.x) ** 2 + (tc.pos.z - view.target.z) ** 2; tc.flame.visible = !cutHidden(tc.flame.position); });
  torchOrder.sort((a, b) => torchDist[a] - torchDist[b]);
  torchLights.forEach((l, k) => {
    const tc = torches[torchOrder[k]];
    if (!tc) { l.intensity = 0; return; }
    l.position.copy(tc.pos);
    const fl = REDUCED ? 1 : 0.85 + 0.1 * Math.sin(t * 9 + tc.ph) + 0.06 * Math.sin(t * 23 + tc.ph * 2);
    l.intensity = 24 * fl * (tc.flame.visible ? 1 : 0.6);
    if (!REDUCED && Math.random() < dt * 2.5) glowFX.emit(tc.flame.position.x, tc.flame.position.y + 0.5, tc.flame.position.z, rand(-0.2, 0.2), rand(0.6, 1.2), rand(-0.2, 0.2), rand(0.6, 1.2), 0.07, 0xffa040, 1, -0.3, 0.5);
  });
  exitLight.intensity = 22 + (REDUCED ? 0 : Math.sin(t * 2.5) * 6);
  if (!REDUCED && Math.random() < dt * 6) { const [c, r] = exitTile; const a = rand(0, TAU), rr = rand(0, 0.6); glowFX.emit(c * T + Math.cos(a) * rr, 0.1, r * T + Math.sin(a) * rr, 0, rand(0.8, 1.6), 0, rand(0.8, 1.4), 0.12, 0x6affc8, 0.9, -0.2, 0.3); }
  for (const it of items) {
    if (it.taken && !it.opened) continue;
    it.t += dt;
    if (it.ch === 'K' || it.ch === 'P') { it.spin.rotation.y = it.t * 1.8; it.spin.position.y = (it.ch === 'K' ? 0.75 : 0.25) + Math.sin(it.t * 2.4) * 0.08; }
    if (it.ch === '$' && !REDUCED && Math.random() < dt * 1.2) glowFX.emit(it.x + rand(-0.3, 0.3), rand(0.05, 0.3), it.z + rand(-0.3, 0.3), 0, 0.3, 0, 0.5, 0.14, 0xffe7a0, 1);
    if (it.ch === 'K' && !REDUCED && Math.random() < dt * 3) glowFX.emit(it.x + rand(-0.2, 0.2), 0.75 + rand(-0.2, 0.2), it.z + rand(-0.2, 0.2), 0, 0.4, 0, 0.6, 0.1, 0xffd060, 1);
    if (it.ch === 'C' && it.opened) { const lid = it.obj.userData.lid; lid.rotation.x = lerp(lid.rotation.x, -1.9, damp(6, dt)); }
  }
  if (blastRing.visible) {
    const u = (blastRing.userData.t += dt), k = u / 0.6;
    blastRing.material.uniforms.uR.value = 1 - (1 - Math.min(k, 1)) ** 2; blastRing.material.uniforms.uA.value = Math.max(0, 1 - k);
    blastLight.intensity = Math.max(0, 400 * (1 - k * 1.4));
    if (k >= 1) { blastRing.visible = false; blastLight.intensity = 0; }
  }
  flash.w = Math.max(0, flash.w - dt * 2.2);
  grade.uniforms.uFlash.value.copy(flash);
}
function animateHeroes(dt, t) {
  if (state.mode === 'select') {
    HERO_KEYS.forEach((k, i) => {
      const R = heroes[k], p = lineupPos(i), sel = k === state.hero;
      const fwd = sel ? 0.45 : 0;
      R.root.position.x = lerp(R.root.position.x, p.x + CAM_DIR.x * fwd, damp(6, dt));
      R.root.position.z = lerp(R.root.position.z, p.z + CAM_DIR.z * fwd, damp(6, dt));
      R.root.rotation.y = FACE_CAM + (sel ? Math.sin(t * 0.8) * 0.12 : 0);
      R.move = 0;
      animateHero(R, dt, t);
    });
    const sp = heroes[state.hero].root.position;
    selLight.position.set(sp.x + CAM_DIR.x * 1.2, 2.6, sp.z + CAM_DIR.z * 1.2);
    selLight.intensity = lerp(selLight.intensity, 7, damp(4, dt));
    heroLight.position.set(LINEUP.x + CAM_DIR.x * 2.2, 3.2, LINEUP.z + CAM_DIR.z * 2.2);
  } else {
    selLight.intensity = lerp(selLight.intensity, 0, damp(4, dt));
    const R = heroes[state.hero];
    if (state.mode === 'play') animateHero(R, dt, t);
    heroLight.position.set(player.x + 0.6, 3.1, player.z + 0.6);
    heroRing.position.set(player.x, 0.03, player.z);
    cutU.uCutPos.value.set(player.x, 0.9, player.z);
    if (heroes.wizard === R && R.root.visible && !REDUCED && Math.random() < dt * 8) {
      R.weapon.localToWorld(_v1.copy(R.crystalTip));
      glowFX.emit(_v1.x, _v1.y, _v1.z, rand(-0.2, 0.2), rand(0.2, 0.5), rand(-0.2, 0.2), 0.7, 0.08, 0x8aeeff, 1);
    }
  }
}

// ---------------------------------------------------------------- main loop
let last = performance.now(), firstFrame = true;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = Math.max(last, now); // rAF can hand back a stamp from before a long main-thread task
  const t = now / 1000;
  if (state.mode === 'play') {
    update(dt);
    view.goal.target.set(player.x, 0.9, player.z);
  }
  if (state.mode === 'play' || state.mode === 'select' || state.mode === 'won' || state.mode === 'dead') {
    animateHeroes(dt, t);
    glowFX.update(dt); dustFX.update(dt);
    updateFlashes(dt); updatePops(dt);
  }
  animateWorld(dt, t);
  updateCamera(dt, firstFrame);
  composer.render();
  if (firstFrame) {
    firstFrame = false;
    ui.loading.hidden = true;
    showSelect();
  }
}
setMuted(false);
buildLevel();
state.mode = 'select';
setSelectView();
resize();
requestAnimationFrame(frame);
