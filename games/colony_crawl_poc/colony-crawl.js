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
// Four dungeons take turns in rows 0-25 (the one you climb down to is loaded there), and below them,
// across a band of solid rock, is the anthill you start in (rows 35-44).
// # wall  ! wall with torch  D locked door  . floor  , bones  o pillar  % clutter (barrels, toadstools, sugar or paper cells)
// K key  $ treasure  C chest  F roast  H honeydew  P potion  X exit  @ where a run starts
// T termite mound  W wasp nest  B beetle burrow  E spider egg sac  M stagnant puddle  G damp stone (generators)
// t termite  w wasp  b stag beetle  s bombardier beetle  l woodlouse  x wolf spider  q mosquito  k blister tick  a antlion
// Y the dungeon's guardian (its boss), who keeps the exit sealed until beaten
// anthill: (space) solid rock  = earth wall  ? earth wall with torch  1-4 shafts down to the four dungeons  h hero line-up
// m merchant  S shop counter  Q quest giver  R records  Z bed  u glowing mushrooms  f seed store
const GARDEN_MAP = [
  '##!####!#####!####!#####!####!##',
  '#$.....l.%#.C.......P#.........#',
  '#.......K.#..W..b....#.C.....X.#',
  '#..T..#...#...o......#.........#',
  '#.....#...!.....$....#....Y....#',
  '#.t...#.t.#H.....G..,#...o....$#',
  '#...t..t..#...o..o...#.$....#..#',
  '#.,.....$.#.w........#.....##..#',
  '#.....k...#$...w...K.#...o.....#',
  '####..#####..........#.......F.#',
  '####..############..##.........#',
  '####..############..##........P#',
  '####..############..##,........#',
  '##!#..##!#######!#DD#!#####DD#!#',
  '#....l.....####t.......###.....#',
  '#.........,####...l...$###.t.k.#',
  '#..........####.b....b........s#',
  '!...@......#!##................#',
  '#...................t..###s....#',
  '#..............a..#....###.....#',
  '#..$.......####...#....##!....$#',
  '#..........####.$.#....###..T..#',
  '!..........###!.....B..###....P#',
  '#.F......$.####..,.k..%###...,.#',
  '#%.........####H.....%%###H...%#',
  '################################',
];
const LOG_MAP = [
  '##!####!#######!#####!######!###',
  '#$....,..#.....t......#....%..$#',
  '#...T....#..o.....o...#..T.....#',
  '#........#.......t..x.#........#',
  '#..t.....#..$.........#...t..K.#',
  '#.....t..#..o...E.o...#.....,l.#',
  '#..%.....#.....%......#..H.....#',
  '####..#######..##########..#####',
  '#.....,..........t..l......b...#',
  '#..o......o.......o.......o....#',
  '#....b.......T.........t.......#',
  '#.......l............G......C..#',
  '#.....w........................#',
  '##!#..##########!########!######',
  '#..........#....x......#.......#',
  '#.F.k.t....#...$..w....#......P#',
  '#..........#...........D.......#',
  '#....T.....D...b.......D.......#',
  '!..........D.......K...#.......#',
  '#..........#...........#..o..o.#',
  '#..o...,x..#..o.a..o...#...Y...#',
  '#..........#.......k...#.....$.#',
  '#.@........#..H....T...#.......#',
  '#..........#.....%.....#....X..#',
  '#%.......$.#.%.......%.#%......#',
  '################################',
];
const PANTRY_MAP = [
  '###!#######!#######!#######!####',
  '#.@...#.....%...#....s....#..K.#',
  '#.....#..b....q.#..o...o..#....#',
  '#.......k..H.........B.........#',
  '#..o..#.....$...#....M..%.#..s.#',
  '#%....#...s.....#..o...o..#..$.#',
  '#####!######!#######!######DD###',
  '#....s....#........#.....b.....#',
  '#.o....o..#..H..B..#..o...o....#',
  '#.....q........a........s....k.#',
  '#..K......#..o..o..#.......%...#',
  '#....$....#...b....#..F...T..o.#',
  '#DD####!#####!########!#######!#',
  '#.......#........#........#..x.#',
  '#..s.o..#..o..B..#..o..sq.#.o..#',
  '#..............................#',
  '#.%...Hx#...b....#...K....#..s.#',
  '#....T..#..o..$..#..o..o..#..%.#',
  '#!#####!######!########!#####DD#',
  '#.....$...#...q...#.......#....#',
  '#..o...o..#.ks.o..#..B....#.o..#',
  '#.X..Y.........................#',
  '#..%...o..#..o..H.#..o.b..#..s.#',
  '#....C....#.....$.#....F..#..P.#',
  '#....%....#..%....#.M..%..#....#',
  '################################',
];
const WASP_MAP = [
  '###!#######!#######!#######!####',
  '#.@....#.......#.......#.....w.#',
  '#......#...wx..D...W...#....M..#',
  '#..%...........D...............#',
  '#......#..W....#...w.k.#..s.$..#',
  '#..w...#....%..#.......#.......#',
  '#!#..###!###..##!###..##!##..#!#',
  '#...q..#.......#..x....#.......#',
  '#..s.....w.....#...K...#...W...#',
  '#..W...#....q..#....s..#.......#',
  '#......#...K...#..w.E..#.....H.#',
  '#.%..$.#.......#.......#.w.....#',
  '#!######!#######!#######!##DD#!#',
  '#......#.......#.......#.......#',
  '#...........Y..#...W.......w...#',
  '#..........C...#..K..q...k.....#',
  '#......#.......#....s..#...W...#',
  '#.F....#.X.....#.......#..%..H.#',
  '#!#..###!#######!#######!##..#!#',
  '#......#.......#.......#....x..#',
  '#..s.E.#...W...........#..w..s.#',
  '#............q.#.......D.......#',
  '#..W...........#...w...D...$...#',
  '#....$.#..H....#.......#...P...#',
  '#%.....#.....%.#.%.....#%......#',
  '################################',
];
const DUN_ROWS = 26;
const MAP = [...GARDEN_MAP, // rows 0-25 are swapped for the dungeon being visited
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '                                ',
  '  ==?====?===?===?===?===?===?= ',
  '  =%..m....Q...1...2...3...4..= ',
  '  =..SSS.....................u= ',
  '  =...........................= ',
  '  =R..........................= ',
  '  =...........h..............f= ',
  '  ?...........................= ',
  '  =ZZ.........................= ',
  '  =...f..u..........u........u= ',
  '  ============================= ',
];
const MW = MAP[0].length, MH = MAP.length, T = 2, WALL_H = 2.7;
const ti = (c, r) => r * MW + c;
const toTile = (v) => Math.round(v / T);
// 0 floor, 1 wall, 2 closed door, 3 prop, 4 nest
const solid = new Uint8Array(MW * MH);
const half = new Float32Array(MW * MH);
const wallTiles = [], earthTiles = [], rockTiles = [], torchTiles = [], homeTorchTiles = [], doorTiles = [], propTiles = [], homePropTiles = [], homeProps = {}, bonesTiles = [], spawnList = [], portalTiles = [];
let exitTile = null, runStart = null, lineupTile = null;
const HOME_ROW = 26; // rows from here down belong to the anthill
const HOME_HALF = { m: 0.5, S: 0.95, R: 0.8, Z: 0.85, u: 0.45, f: 0.7, Q: 0.5 };
const NEST_CHARS = 'TWBEMG';
function parseRows(r0, r1) {
  const home = r0 >= HOME_ROW;
  for (let r = r0; r < r1; r++) for (let c = 0; c < MW; c++) {
    const ch = MAP[r][c], i = ti(c, r);
    solid[i] = 0; half[i] = 0;
    if (ch === '#' || ch === '!') { solid[i] = 1; half[i] = 1; wallTiles.push([c, r]); if (ch === '!') torchTiles.push([c, r]); }
    else if (ch === '=' || ch === '?') { solid[i] = 1; half[i] = 1; earthTiles.push([c, r]); if (ch === '?') homeTorchTiles.push([c, r]); }
    else if (ch === ' ') { solid[i] = 1; half[i] = 1; rockTiles.push([c, r]); }
    else if (ch === 'D') { solid[i] = 2; half[i] = 1; doorTiles.push([c, r]); }
    else if (ch === 'o') { solid[i] = 3; half[i] = 0.6; propTiles.push([c, r, ch]); }
    else if (ch === '%') { solid[i] = 3; half[i] = 0.78; (home ? homePropTiles : propTiles).push([c, r, ch]); }
    else if (home && HOME_HALF[ch]) { solid[i] = 3; half[i] = HOME_HALF[ch]; (homeProps[ch] ||= []).push([c, r]); }
    else if (home && '1234'.includes(ch)) { solid[i] = 3; half[i] = 0.62; portalTiles[ch - 1] = [c, r]; }
    else if (NEST_CHARS.includes(ch)) { solid[i] = 4; half[i] = 0.82; spawnList.push([c, r, ch]); }
    else if (ch === ',') bonesTiles.push([c, r]);
    else if (ch === 'X') exitTile = [c, r];
    else if (ch === '@') runStart = { x: c * T, z: r * T };
    else if (ch === 'h') lineupTile = [c, r];
    else if (ch !== '.') spawnList.push([c, r, ch]);
  }
}
function parseDungeon() { // after MAP rows 0-25 have been swapped for another dungeon
  for (const a of [wallTiles, torchTiles, doorTiles, propTiles, bonesTiles, spawnList]) a.length = 0;
  exitTile = runStart = null;
  parseRows(0, DUN_ROWS);
}
parseRows(HOME_ROW, MH);
parseDungeon();
const isWall = (c, r) => c < 0 || r < 0 || c >= MW || r >= MH || solid[ti(c, r)] === 1;
const blocksShot = (c, r) => { if (c < 0 || r < 0 || c >= MW || r >= MH) return true; const s = solid[ti(c, r)]; return s === 1 || s === 2 || s === 3; };
const LINEUP = { x: lineupTile[0] * T, z: lineupTile[1] * T };

// ---------------------------------------------------------------- renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false; // redrawn every frame or every other one, by quality level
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
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 })); // samples follow the quality level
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
const fxaa = new FXAAPass(); composer.addPass(fxaa); // smooths edges when the level or the device has no MSAA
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
moon.shadow.mapSize.set(1024, 1024); // the quality level sets the size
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

// ---------------------------------------------------------------- graphics quality
// Three levels. Auto starts from a guess based on the device, then watches the frame rate and steps
// down when frames run slow, or back up after a smooth spell. A level can also be picked in the pause menu.
// Resolution, glow size and how often shadows redraw change at once. Changes that make three.js rebuild
// shaders (lights, materials, edge smoothing) wait for a pause, a fade or a dungeon load, so play never freezes.
const QUALITY = [
  { name: 'Low', ratio: 1, bloom: 0.35, shadow: 1024, shadowEvery: 2, samples: 0, torches: 3, coat: false, normals: false },
  { name: 'Medium', ratio: 1.5, bloom: 0.5, shadow: 1024, shadowEvery: 1, samples: 2, torches: 6, coat: true, normals: true },
  { name: 'High', ratio: 2, bloom: 1, shadow: 2048, shadowEvery: 1, samples: 4, torches: 6, coat: true, normals: true },
];
const GFX_KEY = 'colony-crawl-graphics';
const gfx = {
  pref: 'auto', level: 1, heavy: -1, frame: 0, ceiling: 2, upAt: -Infinity, smooth: 0, times: [], ms: 0,
  quiet: 3000, // ms of play still to skip after a load or rebuild, while three.js builds shaders for what comes into view
  probeFrom: -1, // the level a steady 30 fps was first seen at, while stepping down to see whether it is a cap
  capped: false, // a steady 30 fps that no level changed: battery saver or a 30 Hz screen, not a slow device
  pending: null, timer: 0, // a choice from the pause menu, applied once the player settles on it
};
function gpuName() {
  try {
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch { return ''; }
}
function guessLevel() { // a first guess only: the frame-rate watch below corrects it
  const gpu = gpuName().toLowerCase(), mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu)) return 0;
  if (!IS_TOUCH) return mem && mem <= 2 ? 1 : 2;
  if ((mem && mem <= 2) || cores <= 4) return 0;
  if (/adreno[^0-9]*(7[3-9]\d|8\d\d)\b|immortalis|xclipse 9\d\d|mali-g7[1-9]\d/.test(gpu)) return 2;
  return 1;
}
function readGfx() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(GFX_KEY) || 'null'); } catch { /* storage blocked: use the guess */ }
  gfx.pref = ['auto', 'low', 'medium', 'high'].includes(s?.pref) ? s.pref : 'auto';
  const fixed = ['low', 'medium', 'high'].indexOf(gfx.pref);
  gfx.level = fixed >= 0 ? fixed : Number.isInteger(s?.auto) ? clamp(s.auto, 0, 2) : guessLevel(); // auto resumes where it settled last time
}
function writeGfx() {
  try { localStorage.setItem(GFX_KEY, JSON.stringify({ pref: gfx.pref, auto: gfx.pref === 'auto' ? gfx.level : undefined })); } catch { /* play on */ }
}
function sizeComposer() { // the composer sizes every pass to the screen; the glow then gets its own, smaller size
  const q = QUALITY[gfx.level], pr = Math.min(devicePixelRatio, q.ratio);
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  composer.setSize(innerWidth, innerHeight);
  bloom.setSize(Math.max(1, Math.round(innerWidth * pr * q.bloom)), Math.max(1, Math.round(innerHeight * pr * q.bloom)));
}
function applyLive() { // safe mid-play: no shader rebuilds
  const q = QUALITY[gfx.level];
  sizeComposer();
  if (moon.shadow.mapSize.x !== q.shadow) {
    moon.shadow.mapSize.set(q.shadow, q.shadow);
    if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
  }
  renderer.shadowMap.needsUpdate = true;
}
const COAT = new Map(); // the clearcoat and iridescence each shiny finish had to begin with
function applyHeavy() { // rebuilds shaders, so only behind a pause, a fade or a load
  const q = QUALITY[gfx.level], first = gfx.heavy < 0;
  gfx.quiet = 3000; gfx.times.length = 0; gfx.ms = 0;
  if (!first && gfx.heavy === gfx.level) { stripNormals(q.normals); precompile(); return; } // a new dungeon still needs its materials set
  gfx.heavy = gfx.level;
  const samples = MSAA ? q.samples : 0;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
  fxaa.enabled = samples === 0;
  torchLights.forEach((l, k) => { l.visible = k < q.torches; });
  for (const m of [FIN.chitin, FIN.gloss, FIN.irid]) {
    if (!COAT.has(m)) COAT.set(m, [m.clearcoat, m.iridescence]);
    const [c, ir] = COAT.get(m);
    m.clearcoat = q.coat ? c : 0; m.iridescence = q.coat ? ir : 0;
  }
  stripNormals(q.normals);
  precompile();
}
function precompile() { // build shaders now, behind the fade or the pause panel, rather than on the first frames of play
  try { renderer.compile(scene, camera); } catch { /* they build on first use instead */ }
}
function stripNormals(on) { // bumpy walls and floors; the plain textures stay
  scene.traverse((n) => {
    if (!n.isMesh) return;
    for (const m of [n.material].flat()) {
      if (!m) continue;
      if (!on && m.normalMap) { m.userData.nrm = m.normalMap; m.normalMap = null; m.needsUpdate = true; }
      else if (on && !m.normalMap && m.userData.nrm) { m.normalMap = m.userData.nrm; m.userData.nrm = null; m.needsUpdate = true; }
    }
  });
}
function setGfxLevel(level, now = false) {
  gfx.level = level; gfx.times.length = 0; gfx.ms = gfx.smooth = 0; gfx.quiet = Math.max(gfx.quiet, 1000);
  applyLive();
  if (now) applyHeavy();
  writeGfx(); gfxLabel();
}
function setGfxPref(pref) { // the pause menu: wait until the player stops arrowing through the list
  gfx.pending = pref; clearTimeout(gfx.timer); gfx.timer = setTimeout(flushGfx, 400);
}
function flushGfx() { // also runs as the pause menu closes, so the change lands before play resumes
  clearTimeout(gfx.timer);
  if (gfx.pending === null) return;
  const pref = gfx.pending, fixed = ['low', 'medium', 'high'].indexOf(pref);
  gfx.pending = null;
  if (pref === gfx.pref && (fixed < 0 || fixed === gfx.level)) return;
  gfx.pref = pref; gfx.ceiling = 2; gfx.probeFrom = -1; gfx.capped = false;
  setGfxLevel(fixed >= 0 ? fixed : gfx.level, true);
}
function watchFrames(ms, now) { // auto only: step down on slow frames, try a step up after a smooth spell
  if (gfx.pref !== 'auto') return;
  const m = state.mode;
  if (ms <= 0 || document.hidden || (m !== 'play' && m !== 'home' && m !== 'select')) return; // menus and pauses do not count
  ms = Math.min(ms, 1000);
  if (gfx.quiet > 0) { gfx.quiet -= ms; return; }
  gfx.times.push(ms); gfx.ms += ms;
  if (gfx.ms < 3000) return;
  const t = gfx.times.sort((a, b) => a - b), at = (f) => t[Math.floor(t.length * f)];
  const fps = 1000 / at(0.5); // the median shrugs off a one-off hitch
  const steady30 = at(0.25) > 28 && at(0.75) < 40 && at(0.5) > 30 && at(0.5) < 37; // frames locked near 33 ms
  gfx.times.length = 0; gfx.ms = 0;
  // A steady 30 fps may be a cap (battery saver, a 30 Hz screen) rather than a slow device. Step down to see:
  // a slow device speeds up at a lower level, a capped one stays at 30 whatever the level, so it gets its level back.
  if (steady30) {
    if (gfx.capped) return;
    if (gfx.level > 0) { if (gfx.probeFrom < 0) gfx.probeFrom = gfx.level; setGfxLevel(gfx.level - 1); return; }
    if (gfx.probeFrom > 0) { gfx.capped = true; const back = gfx.probeFrom; gfx.probeFrom = -1; setGfxLevel(back); }
    return;
  }
  gfx.capped = false; gfx.probeFrom = -1;
  if (fps < 45 && gfx.level > 0) {
    if (now - gfx.upAt < 30000) gfx.ceiling = gfx.level - 1; // a step up that did not hold: stay below it for this visit
    setGfxLevel(gfx.level - 1);
  } else if (fps >= 57 && gfx.level < gfx.ceiling) {
    if (++gfx.smooth >= 5) { gfx.upAt = now; setGfxLevel(gfx.level + 1); }
  } else gfx.smooth = 0;
}
function gfxLabel() {
  const sel = document.getElementById('gfx-select');
  if (!sel) return;
  sel.value = gfx.pref;
  sel.querySelector('option[value=auto]').textContent = `Auto (now ${QUALITY[gfx.level].name})`;
}
readGfx();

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
function soilTextures(wall) { // packed earth for the anthill floor; layered soil with stones for its walls
  const S = 512;
  const col = new Float32Array(S * S * 3), hgt = new Float32Array(S * S);
  const n1 = makeNoise(8), n2 = makeNoise(32), n3 = makeNoise(64), n4 = makeNoise(16);
  const pebH = new Float32Array(S * S), pebT = new Float32Array(S * S);
  for (let k = 0; k < (wall ? 60 : 140); k++) { // stones, wrapped so the texture tiles
    const px = srand() * S, py = srand() * S, rx = srange(3, wall ? 15 : 8), ry = rx * srange(0.6, 0.9), tone = srand();
    for (let y = -ry - 1; y <= ry + 1; y++) for (let x = -rx - 1; x <= rx + 1; x++) {
      const d = Math.hypot(x / rx, y / ry); if (d > 1) continue;
      const i = (((Math.floor(py + y) % S) + S) % S) * S + (((Math.floor(px + x) % S) + S) % S), h = Math.sqrt(1 - d * d);
      if (h > pebH[i]) { pebH[i] = h; pebT[i] = tone; }
    }
  }
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const u = px / S, v = py / S, i = py * S + px;
    const big = n1(u * 8, v * 8), mid = n4(u * 16, v * 16), fine = n2(u * 32, v * 32), grain = n3(u * 64, v * 64);
    let r, g, b, h;
    if (wall) { // horizontal strata, warped
      const band = 0.5 + 0.5 * Math.sin(v * TAU * 6 + (big - 0.5) * 5 + (mid - 0.5) * 2);
      const layer = Math.floor((v * 6 + (big - 0.5) * 0.8) % 6 + 6) % 6;
      const lt = [0.95, 0.78, 1.08, 0.86, 1.0, 0.72][layer];
      const sh = lt * (0.78 + 0.3 * fine) * (0.86 + 0.16 * grain) * (0.85 + 0.15 * band);
      r = 0.4 * sh; g = 0.27 * sh; b = 0.17 * sh;
      h = 0.35 + 0.25 * band + 0.2 * fine + 0.1 * grain;
    } else {
      const sh = (0.8 + 0.22 * big) * (0.86 + 0.18 * mid) * (0.9 + 0.14 * grain);
      r = 0.42 * sh; g = 0.31 * sh; b = 0.2 * sh;
      h = 0.25 * big + 0.25 * fine + 0.12 * grain;
    }
    const p = pebH[i];
    if (p > 0) {
      const t = pebT[i], k = smooth(0, 0.35, p), ps = 0.75 + 0.35 * p;
      r = lerp(r * 0.55, (0.38 + t * 0.16) * ps, k); g = lerp(g * 0.55, (0.34 + t * 0.13) * ps, k); b = lerp(b * 0.55, (0.3 + t * 0.1) * ps, k);
      h = Math.max(h, 0.55 + p * 0.45);
    }
    col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; hgt[i] = h;
  }
  return texPair(S, col, hgt, wall ? 5 : 4);
}
const AO_S = 12, aoCanvas = document.createElement('canvas');
aoCanvas.width = MW * AO_S; aoCanvas.height = MH * AO_S;
const AO = new THREE.CanvasTexture(aoCanvas); AO.flipY = false; AO.colorSpace = THREE.NoColorSpace;
function drawAO() { // darkens the floor under and along the walls; redrawn when another dungeon is loaded
  const S = AO_S, w = MW * S, h = MH * S;
  let a = new Float32Array(w * h).fill(1);
  for (const [c, r] of [...wallTiles, ...earthTiles, ...rockTiles]) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[(r * S + y) * w + c * S + x] = 0;
  for (const [c, r] of [...propTiles, ...homePropTiles, ...Object.values(homeProps).flat()]) for (let y = 3; y < S - 3; y++) for (let x = 3; x < S - 3; x++) a[(r * S + y) * w + c * S + x] = 0.4;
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
  const cx = aoCanvas.getContext('2d'), img = cx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let v = a[i] === 0 ? 0.03 : 0.3 + 0.7 * Math.pow(b[i], 0.85);
    v *= 0.86 + 0.18 * n((x / w) * 16, (y / h) * 16);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = clamp(v, 0, 1) * 255; img.data[i * 4 + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  AO.needsUpdate = true;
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
const BRICK = brickTextures(), FLAG = flagTextures(), SOIL = soilTextures(false), STRATA = soilTextures(true);
// each dungeon's own walls and floor, painted the first time it is visited (every one tiles seamlessly)
function procTex(strength, fn, S = 512) {
  const col = new Float32Array(S * S * 3), hgt = new Float32Array(S * S), o = [0, 0, 0, 0];
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    fn(px / S, py / S, o, px, py); const i = py * S + px;
    col[i * 3] = o[0]; col[i * 3 + 1] = o[1]; col[i * 3 + 2] = o[2]; hgt[i] = o[3];
  }
  return texPair(S, col, hgt, strength);
}
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function woodWall() { // the inside of a rotting log: warped growth rings, fibres and soft rotten patches
  const n1 = makeNoise(4), n2 = makeNoise(16), n3 = makeNoise(64), n4 = makeNoise(8);
  return procTex(4, (u, v, o) => {
    const warp = (n1(u * 4, v * 4) - 0.5) * 1.2 + (n2(u * 16, v * 16) - 0.5) * 0.35;
    const ring = v * 9 + warp, f = ring - Math.floor(ring), late = smooth(0.72, 0.95, f) * (1 - smooth(0.95, 1, f));
    const fine = n3(u * 64, v * 64), rot = smooth(0.58, 0.75, n4(u * 8, v * 8));
    let c = mixC([0.6, 0.42, 0.25], [0.33, 0.2, 0.11], late * 0.85);
    c = mixC(c, [0.3, 0.27, 0.18], rot * 0.65);
    const sh = 0.82 + 0.3 * fine;
    o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh; o[3] = 0.55 - late * 0.3 + fine * 0.2 - rot * 0.25;
  });
}
function mossFloor() { // soft rotted wood with mats of moss
  const n1 = makeNoise(8), n2 = makeNoise(32), n3 = makeNoise(64), n4 = makeNoise(4);
  return procTex(4, (u, v, o) => {
    const grain = 0.5 + 0.5 * Math.sin((u * 6 + (n4(u * 4, v * 4) - 0.5) * 2.5) * TAU);
    const fine = n3(u * 64, v * 64), m = smooth(0.48, 0.62, n1(u * 8, v * 8) * 0.7 + n2(u * 32, v * 32) * 0.3);
    let c = mixC([0.36, 0.25, 0.15], [0.28, 0.18, 0.1], grain * 0.6);
    c = mixC(c, [0.24 + fine * 0.1, 0.36 + fine * 0.12, 0.12], m);
    const sh = 0.8 + 0.3 * fine;
    o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh; o[3] = 0.3 + grain * 0.15 + m * (0.35 + fine * 0.3);
  });
}
function tileWall() { // glazed kitchen tiles with a blue band, set in grubby grout
  const n1 = makeNoise(8), n2 = makeNoise(64), G = 4;
  return procTex(3, (u, v, o) => {
    const gx = u * G, gy = v * G, fx = gx - Math.floor(gx), fy = gy - Math.floor(gy), row = Math.floor(gy), colI = Math.floor(gx);
    const e = Math.min(fx, 1 - fx, fy, 1 - fy) * 128, face = smooth(1.5, 4, e), tone = hash3(colI, row, 3);
    const fine = n2(u * 64, v * 64), dirt = n1(u * 8, v * 8);
    const glaze = row === 1 ? [0.36, 0.55, 0.68] : [0.85, 0.8, 0.68];
    const c = mixC([0.3, 0.27, 0.22], mixC(glaze, [0.7, 0.66, 0.55], tone * 0.25 + dirt * 0.15), face);
    const sh = 0.92 + 0.1 * fine;
    o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh; o[3] = face * (0.8 + 0.08 * Math.min(1, e / 14)) + 0.05 * fine;
  });
}
function checkerFloor() { // worn chequered lino with crumbs
  const n1 = makeNoise(8), n2 = makeNoise(64), G = 4;
  return procTex(2.5, (u, v, o, px, py) => {
    const gx = u * G, gy = v * G, fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
    const dark = (Math.floor(gx) + Math.floor(gy)) % 2, e = Math.min(fx, 1 - fx, fy, 1 - fy) * 128, face = smooth(0.4, 1.6, e);
    const fine = n2(u * 64, v * 64), scuff = n1(u * 8, v * 8);
    let c = dark ? [0.42, 0.17, 0.11] : [0.8, 0.73, 0.58];
    c = mixC([0.2, 0.17, 0.13], mixC(c, [0.5, 0.44, 0.36], scuff * 0.3), face);
    let h = face * 0.6 + fine * 0.05;
    if (hash3(px, py, 9) > 0.9975) { c = [0.9, 0.76, 0.45]; h = 1; } // crumbs
    const sh = 0.9 + 0.14 * fine;
    o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh; o[3] = h;
  });
}
function paperWall() { // wasp paper: curved shell-like bands of chewed wood in greys and tans
  const n1 = makeNoise(4), n2 = makeNoise(16), n3 = makeNoise(64);
  const pal = [[0.62, 0.6, 0.55], [0.48, 0.45, 0.4], [0.7, 0.62, 0.48], [0.4, 0.38, 0.36], [0.58, 0.5, 0.4], [0.66, 0.64, 0.6]];
  return procTex(5, (u, v, o) => {
    const b = v * 10 + Math.sin(u * TAU * 3) * 0.45 + (n1(u * 4, v * 4) - 0.5) * 1.4 + (n2(u * 16, v * 16) - 0.5) * 0.3;
    const k = ((Math.floor(b) % 6) + 6) % 6, f = b - Math.floor(b), fine = n3(u * 64, v * 64);
    const c = pal[k], edge = smooth(0, 0.12, f) * smooth(1, 0.85, f), sh = (0.78 + 0.28 * fine) * (0.8 + 0.2 * edge);
    o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh; o[3] = 0.3 + 0.45 * edge + 0.15 * fine;
  });
}
function combFloor() { // honeycomb cells, some capped and some holding a pale grub
  const n3 = makeNoise(64), CX = 6, CY = 8, ky = (1 / CX * 0.866) / (1 / CY);
  return procTex(4, (u, v, o) => {
    let d1 = 9, d2 = 9, id = 0;
    const j0 = Math.round(v * CY);
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const off = (((j % 2) + 2) % 2) * 0.5, i0 = Math.round(u * CX - off);
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const dx = (u - (i + off) / CX) * CX, dy = (v - j / CY) * CY * ky, d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; id = ((((j % CY) + CY) % CY) * CX) + (((i % CX) + CX) % CX); } else if (d < d2) d2 = d;
      }
    }
    const edge = d2 - d1, wall = 1 - smooth(0.06, 0.16, edge), fine = n3(u * 64, v * 64), kind = hash3(id, 1, 5);
    const inside = kind < 0.25 ? [0.78, 0.68, 0.48] : kind < 0.4 ? mixC([0.9, 0.86, 0.76], [0.5, 0.36, 0.2], smooth(0.1, 0.45, d1)) : [0.32, 0.2, 0.09];
    const c = mixC(inside, [0.72, 0.6, 0.38], wall), sh = 0.85 + 0.2 * fine;
    o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh; o[3] = wall * 0.9 + (kind < 0.25 ? 0.5 : kind < 0.4 ? 0.35 * (1 - d1) : 0.05) * (1 - wall);
  });
}
// how each dungeon looks: wall and floor textures, light colours, rubble and the clutter its % tiles become
const THEMES = {
  garden: { tex: () => ({ wall: BRICK, floor: FLAG }), wallRough: 0.92, floorRough: 0.86, cap: 0x6e604f, tint: [0.97, 0.96], hemi: [0x8b98c4, 0x3a2a1a, 1.45], moon: [0xc3cffb, 1.25], torch: 0xff8a3a, rubble: [0x5a5046, 0x4a4038], stones: [0x5a4a3a, 0x4a3c2e], clutter: 'barrels', well: [0.2, 1.6, 1.1] },
  log: { tex: () => ({ wall: woodWall(), floor: mossFloor() }), wallRough: 0.95, floorRough: 0.98, cap: 0x8a6a48, tint: [0.95, 0.9], hemi: [0x9ab88a, 0x3a2a14, 1.35], moon: [0xd8f0c0, 1.05], torch: 0xffa04a, rubble: [0x6a4a2a, 0x8a6a3a], stones: [0x6a4a2a, 0x4e3420], clutter: 'toadstools', well: [0.7, 1.6, 0.35] },
  pantry: { tex: () => ({ wall: tileWall(), floor: checkerFloor() }), wallRough: 0.38, floorRough: 0.6, cap: 0x6a5c4c, tint: [0.99, 0.98], hemi: [0xb8c4d8, 0x4a3a2a, 1.55], moon: [0xe8eeff, 1.3], torch: 0xffb060, rubble: [0xe8d8b0, 0xc8a870], stones: [0xb8b0a0, 0x8a8478], clutter: 'sugar', well: [0.5, 1.1, 1.9] },
  wasp: { tex: () => ({ wall: paperWall(), floor: combFloor() }), wallRough: 0.97, floorRough: 0.8, cap: 0x7a7468, tint: [0.97, 0.95], hemi: [0xc8a070, 0x3a2410, 1.3], moon: [0xffd8a0, 1.1], torch: 0xff7a2a, rubble: [0x8a8478, 0x6a645a], stones: [0x7a7468, 0x5a554c], clutter: 'cells', well: [1.9, 0.9, 0.2] },
};
const themeTex = (th) => (th.t ||= th.tex());
// the four dungeons, in the order their shafts open; each starts at one star (see unlocks under "the shafts down")
const DUNGEONS = [
  { key: 'garden', name: 'The Garden Wall', short: 'Garden Wall', map: GARDEN_MAP, boss: 'stagking', where: 'Old brick footings under the garden wall, where the colony first dug down. The Stag King guards the way out.' },
  { key: 'log', name: 'The Rotting Log', short: 'Rotting Log', map: LOG_MAP, boss: 'termqueen', where: 'Soft, mossy galleries inside a fallen log, riddled with termites. Their queen broods by the way out.' },
  { key: 'pantry', name: 'The Pantry', short: 'Pantry', map: PANTRY_MAP, boss: 'matriarch', where: 'Behind the skirting board and along the kitchen shelves: sugar, honey and a lot of beetles, ruled by the Bombardier Matriarch.' },
  { key: 'wasp', name: 'The Wasp Nest', short: 'Wasp Nest', map: WASP_MAP, boss: 'waspqueen', where: 'A paper fortress in the shed roof, cell after cell of angry wasps, and their queen above them all.' },
];
const FOE_CHARS = { termite: 'tT', wasp: 'wW', beetle: 'bB', spitter: 's', woodlouse: 'lG', spider: 'xE', mosquito: 'qM', tick: 'k', antlion: 'a' }; // map letters for each insect and its nest
const FOE_AT = { t: 'termite', w: 'wasp', b: 'beetle', s: 'spitter', l: 'woodlouse', x: 'spider', q: 'mosquito', k: 'tick', a: 'antlion' };
for (const D of DUNGEONS) { // which insects live there, worked out from the map
  const all = D.map.join('');
  D.foes = Object.entries(FOE_CHARS).filter(([, chs]) => [...chs].some((c) => all.includes(c))).map(([k]) => k);
  D.nests = [...all].filter((c) => NEST_CHARS.includes(c)).length;
}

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

// ---------------------------------------------------------------- walls and floors
// The anthill's are built once. The dungeon's go in dunRoot, which is cleared and rebuilt in the
// loaded dungeon's theme whenever you climb down to a different one (see loadDungeon).
const dunRoot = new THREE.Group(); scene.add(dunRoot);
const WALL_GEO = new THREE.BoxGeometry(T, WALL_H, T); WALL_GEO.userData.keep = true;
function themeMats(th) { // wall faces and wall tops, made once per theme
  if (!th.mats) {
    const tex = themeTex(th), cap = tex.floor.map.clone(); cap.repeat.set(0.5, 0.5); cap.needsUpdate = true;
    th.mats = {
      side: seeThrough(new THREE.MeshStandardMaterial({ map: tex.wall.map, normalMap: tex.wall.nrm, roughness: th.wallRough })),
      top: seeThrough(new THREE.MeshStandardMaterial({ map: cap, color: th.cap, roughness: 0.95 }), { shade: false }),
    };
  }
  return th.mats;
}
// a floor plane with baked darkness along the walls and round holes cut for shafts
function floorMat(tex, rows, holes, roughness) {
  const map = tex.map.clone(), nrm = tex.nrm.clone();
  for (const t of [map, nrm]) { t.repeat.set(MW / 2, rows / 2); t.needsUpdate = true; }
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness });
  const hv = [0, 1, 2, 3].map((k) => (holes[k] ? new THREE.Vector3(holes[k][0] * T, holes[k][1] * T, 0.74) : new THREE.Vector3()));
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uAO = { value: AO }; sh.uniforms.uAOBox = { value: new THREE.Vector4(-T / 2, -T / 2, MW * T, MH * T) };
    sh.uniforms.uHoles = { value: hv };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAOw;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAOw = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAOw;uniform sampler2D uAO;uniform vec4 uAOBox;uniform vec3 uHoles[4];')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int k = 0; k < 4; k++) if (distance(vAOw, uHoles[k].xy) < uHoles[k].z) discard;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(uAO, (vAOw - uAOBox.xy) / uAOBox.zw).r;');
  };
  mat.customProgramCacheKey = () => 'floor';
  mat.userData.own = true; // disposed with its textures when the dungeon is rebuilt
  return mat;
}
function addFloor(parent, r0, r1, tex, holes, roughness) {
  const rows = r1 - r0;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(MW * T, rows * T), floorMat(tex, rows, holes, roughness));
  floor.rotation.x = -Math.PI / 2; floor.position.set((MW - 1) * T / 2, 0, (r0 + rows / 2 - 0.5) * T);
  floor.receiveShadow = true;
  parent.add(floor);
}
function buildWalls(th) {
  const { side, top } = themeMats(th);
  const walls = new THREE.InstancedMesh(WALL_GEO, [side, side, top, side, side, side], wallTiles.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  wallTiles.forEach(([c, r], i) => {
    m.makeTranslation(c * T, WALL_H / 2, r * T); walls.setMatrixAt(i, m);
    const k = 0.86 + srand() * 0.22; walls.setColorAt(i, col.setRGB(k, k * (th.tint[0] + srand() * 0.04), k * th.tint[1]));
  });
  walls.castShadow = walls.receiveShadow = true;
  dunRoot.add(walls);
  addFloor(dunRoot, 0, HOME_ROW, themeTex(th).floor, [exitTile], th.floorRough);
}
{ // the anthill's walls are dug from layered earth
  const m = new THREE.Matrix4(), col = new THREE.Color();
  const smap = STRATA.map.clone(), snrm = STRATA.nrm.clone();
  for (const t of [smap, snrm]) { t.repeat.set(1, 1.35); t.needsUpdate = true; }
  const earthSide = seeThrough(new THREE.MeshStandardMaterial({ map: smap, normalMap: snrm, roughness: 0.97 }));
  const earthTop = seeThrough(new THREE.MeshStandardMaterial({ map: SOIL.map, color: 0x5a4636, roughness: 1 }), { shade: false });
  const earth = new THREE.InstancedMesh(WALL_GEO, [earthSide, earthSide, earthTop, earthSide, earthSide, earthSide], earthTiles.length);
  earthTiles.forEach(([c, r], i) => {
    m.makeTranslation(c * T, WALL_H / 2, r * T); earth.setMatrixAt(i, m);
    const k = 0.88 + srand() * 0.2; earth.setColorAt(i, col.setRGB(k, k * (0.96 + srand() * 0.05), k * 0.95));
  });
  earth.castShadow = earth.receiveShadow = true;
  scene.add(earth);
  addFloor(scene, HOME_ROW, MH, SOIL, portalTiles, 0.95);
}
function disposeTree(o) { // free what a rebuilt dungeon no longer needs; shared geometry and materials stay
  o.traverse((n) => {
    if (!n.isMesh && !n.isInstancedMesh) return;
    if (n.geometry && !n.geometry.userData.keep) n.geometry.dispose();
    for (const mt of [n.material].flat()) if (mt?.userData.own) { mt.map?.dispose(); mt.normalMap?.dispose(); mt.userData.nrm?.dispose(); mt.dispose(); }
  });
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
  // round shield gripped in the left fist. The forearm points forward (-y in elbow space), so the
  // shield is tipped up a quarter turn to face along it, then turned a little out to her left
  const sh = new THREE.Group(); sh.position.set(0.06, -0.3, 0); sh.rotation.set(Math.PI / 2, 0.35, 0); R.elbowL.add(sh); R.shield = sh;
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
// two-bone reach: turn arm and elbow so the hand lands on target (world), the elbow bending towards pole
// (a world direction); w blends from the pose already set to the reach
const DOWN = V3(0, -1, 0), UP = V3(0, 1, 0), _rS = V3(), _rD = V3(), _rP = V3(), _rE = V3(), _rH = V3(), _rQ = new THREE.Quaternion(), _rQ2 = new THREE.Quaternion();
function reachTo(arm, elbow, hand, target, pole, w) {
  const S = arm.getWorldPosition(_rS), ua = S.distanceTo(elbow.getWorldPosition(_rE)), fa = _rE.distanceTo(hand.getWorldPosition(_rH));
  const d = _rD.subVectors(target, S), L = clamp(d.length(), Math.abs(ua - fa) + 1e-3, ua + fa - 1e-3); d.normalize();
  const a = (ua * ua - fa * fa + L * L) / (2 * L), h = Math.sqrt(Math.max(0, ua * ua - a * a));
  const p = _rP.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  const E = _rE.copy(S).addScaledVector(d, a).addScaledVector(p, h), H = _rH.copy(S).addScaledVector(d, L);
  arm.parent.getWorldQuaternion(_rQ).invert();
  arm.quaternion.slerp(_rQ2.setFromUnitVectors(DOWN, _rP.subVectors(E, S).normalize().applyQuaternion(_rQ)), w);
  arm.getWorldQuaternion(_rQ).invert();
  elbow.quaternion.slerp(_rQ2.setFromUnitVectors(DOWN, _rP.subVectors(H, elbow.getWorldPosition(_rS)).normalize().applyQuaternion(_rQ)), w);
}
// the archer's bow: string from tip to tip through the nock point (bow space)
const BOW_TIP = 0.6, BOW_BRACE = -0.08;
function setBowString(R, nock) {
  [BOW_TIP, -BOW_TIP].forEach((y, i) => {
    const g = R.bowString[i], d = _rD.set(nock.x, nock.y - y, nock.z - BOW_BRACE), len = d.length();
    g.position.set(0, y, BOW_BRACE); g.quaternion.setFromUnitVectors(UP, d.divideScalar(len)); g.scale.set(1, len, 1);
  });
}
// a shot: the arrow looses at full draw, the hand follows through, reaches back to the string and draws
// again to the chin, holding there while the shots keep coming; then lets down and lowers the bow
const _aL = V3(), _aA = V3(), _aG = V3(), _aT = V3(), _aN = V3(), _aRest = V3(), _aPole = V3(), _aQ = new THREE.Quaternion();
const CANT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.15));
function archerDraw(R, a, dt) {
  R.aimW = lerp(R.aimW || 0, a >= 0 ? 1 - smooth(0.72, 1, a) : 0, damp(22, dt));
  const w = R.aimW;
  if (w < 0.01) { R.nocked.visible = false; R.nockAt = null; setBowString(R, _aN.set(0, 0, BOW_BRACE)); return; }
  R.chest.rotation.y -= 0.45 * w; R.head.rotation.y = 0.4 * w; // side-on to the shot, eyes still on it
  R.root.updateWorldMatrix(true, true);
  const sy = R.root.worldToLocal(R.armL.getWorldPosition(_aL)).y;
  const A = R.root.localToWorld(_aA.set(0.03, sy + 0.14, 0.16)), G = R.root.localToWorld(_aG.set(0.13, sy + 0.12, 0.62)); // anchor at the chin, grip at arm's length
  const side = (x, y, z) => _aPole.set(x, y, z).applyQuaternion(R.root.getWorldQuaternion(_aQ)).normalize();
  reachTo(R.armL, R.elbowL, R.handL, G, side(1, -0.4, 0), w);
  // the bow stands upright, canted a touch, its belly towards the target
  R.root.getWorldQuaternion(_aQ).multiply(CANT);
  R.offhand.quaternion.slerp(R.handL.getWorldQuaternion(_rQ2).invert().multiply(_aQ), w);
  R.offhand.updateWorldMatrix(true, false);
  const rest = R.offhand.localToWorld(_aRest.set(0, 0, BOW_BRACE));
  // where the drawing hand goes
  const T = _aT;
  if (a < 0 || a >= 0.6) T.copy(A).lerp(rest, a < 0 ? 0 : smooth(0.72, 0.95, a));
  else if (a < 0.12) T.copy(A).addScaledVector(side(-0.35, 0.15, -1), 0.1 * smooth(0, 0.08, a)); // follow-through
  else if (a < 0.3) T.copy(A).addScaledVector(side(-0.35, 0.15, -1), 0.1).lerp(rest, smooth(0.12, 0.3, a));
  else T.copy(rest).lerp(A, smooth(0.3, 0.6, a));
  reachTo(R.armR, R.elbowR, R.handR, T, side(-1, 0.35, -0.6), w);
  // the string sits on the drawing hand once it has hold of it, and snaps back on the loose
  const held = a >= 0.3;
  const want = held ? R.offhand.worldToLocal(R.handR.getWorldPosition(_aN)) : _aN.set(0, 0, BOW_BRACE);
  want.x = 0; // the string stays in the bow's plane
  R.nockAt = held && R.nockAt ? R.nockAt.lerp(want, damp(40, dt)) : (R.nockAt || V3()).copy(want);
  setBowString(R, R.nockAt);
  R.nocked.visible = held && w > 0.6;
  if (R.nocked.visible) { R.nocked.position.copy(R.nockAt); R.nocked.quaternion.setFromUnitVectors(UP, _aN.copy(R.nockAt).negate().setX(0).normalize()); }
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
  // bow held at its grip in the left hand (along +y, bending forward to +z); the string is drawn live
  const bowPts = [[0, -0.6, BOW_BRACE], [0, -0.48, -0.14], [0, -0.25, -0.04], [0, 0, 0], [0, 0.25, -0.04], [0, 0.48, -0.14], [0, 0.6, BOW_BRACE]];
  kit(R.offhand, [
    P('matte', tube(bowPts, 0.024, 0.024, 30, 7), 0x6a3e1c),
    P('leather', CYL, lea2, [0, 0, 0], [0, 0, 0], [0.03, 0.12, 0.03]),
  ], false);
  R.offhand.position.set(0, -0.03, 0.01);
  R.bowString = [0, 1].map(() => { const g = new THREE.Group(); R.offhand.add(g); kit(g, [P('matte', CYL, 0xece2c8, [0, 0.5, 0], [0, 0, 0], [0.005, 1, 0.005])], false); return g; });
  R.nocked = new THREE.Group(); R.offhand.add(R.nocked); R.nocked.visible = false; // the arrow on the string while drawing
  kit(R.nocked, [
    P('matte', CYL, 0xd8c8a0, [0, 0.31, 0], [0, 0, 0], [0.009, 0.62, 0.009]),
    P('metal', CONE, 0xb8bcc4, [0, 0.66, 0], [0, 0, 0], [0.022, 0.08, 0.022]),
    P('matte', BOX, 0xc23a2a, [0, 0.08, 0], [0, 0, 0], [0.004, 0.1, 0.045]),
    P('matte', BOX, 0xf0ece0, [0, 0.08, 0], [0, Math.PI / 2, 0], [0.004, 0.1, 0.045]),
  ], false);
  setBowString(R, _v1.set(0, 0, BOW_BRACE));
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
    if (R.key === 'barbarian') swingStroke(R, a);
    else if (R.key === 'valkyrie' && player.dash > 0) { R.armL.rotation.x = -1.3; R.elbowL.rotation.x = -0.6; }
    else if (R.key === 'valkyrie') swingStroke(R, a);
    else if (R.key === 'wizard') { R.armR.rotation.x = -0.35 - k * 1.0; R.elbowR.rotation.x = -0.75 + k * 0.5; R.armL.rotation.x = -0.7 - k * 0.6; }
  }
  if (R.key === 'archer') archerDraw(R, a, dt);
  R.atk = Math.max(0, R.atk - dt * (R.key === 'barbarian' ? 2.7 : 3.4)); // the great axe swings a little slower
}

// fighters' swings: wind up high to the right, cut down and across the body, follow through, recover.
// Each key lists the channels in ch, then the chest twist; blades sit in line with the arm so the stroke
// reads from the camera, and tip is where the trail comes off the weapon (in weapon space).
const SWINGS = {
  valkyrie: {
    ch: ['armR.x', 'armR.y', 'armR.z', 'elbowR.x', 'weapon.x'], tip: [0, 0.78, 0], size: 0.09, lean: 0.15,
    keys: {
      rest: [-0.3, 0, -0.22, -0.45, 0.9, 0],
      up: [-0.5, 0, -2.3, -0.5, 3.4, -0.4], // raised high to her right
      strike: [-1.5, 0, -0.5, -0.2, 3.0, 0.05], // out in front of her mid-cut
      through: [-1.1, 0, 0.85, -0.25, 3.0, 0.45], // swept down and across to her left
    },
  },
  barbarian: { // two hands on the haft, the edge leading the chop
    ch: ['armR.x', 'armR.y', 'armR.z', 'elbowR.x', 'weapon.x', 'weapon.y', 'weapon.z', 'armL.x', 'armL.y', 'armL.z', 'elbowL.x'], tip: [-0.45, 0.4, 0], size: 0.13, lean: 0.3,
    keys: {
      rest: [-0.55, 0, 0.35, -1.25, 1.921, -0.053, 0.39, -0.15, 0.7, -0.85, -0.05, 0],
      up: [-0.4, 0, -2.5, -0.35, 3.4, 0, 0, -1.4, 0, -1.3, -0.7, -0.55], // hauled up over his right shoulder
      strike: [-1.45, 0, -0.45, -0.15, 3.05, 0, 0, -1.35, 0, -0.35, -0.35, 0.05], // both arms driving it down in front
      through: [-0.85, 0, 0.95, -0.2, 2.9, 0, 0, -0.55, 0, 0.55, -0.45, 0.6], // buried low to his left
    },
  },
};
const _tip = V3(0, 0, 0);
function swingStroke(R, a) {
  const S = SWINGS[R.key], K = S.keys, n = S.ch.length;
  const up = smooth(0, 0.22, a), cut1 = smooth(0.22, 0.4, a), cut2 = smooth(0.4, 0.58, a), back = smooth(0.64, 1, a), cut = (cut1 + cut2) / 2;
  const v = K.rest.map((r, i) => lerp(lerp(lerp(lerp(r, K.up[i], up), K.strike[i], cut1), K.through[i], cut2), r, back));
  S.ch.forEach((c, i) => { const [part, axis] = c.split('.'); R[part].rotation[axis] = v[i]; });
  R.chest.rotation.y += v[n]; R.chest.rotation.x += cut * (1 - back) * S.lean;
  // a bright trail behind the blade while it cuts
  if (REDUCED || !R.root.visible || a < 0.18 || a > 0.66) { R.tip = null; return; }
  R.root.updateWorldMatrix(true, true);
  R.weapon.localToWorld(_tip.set(S.tip[0], S.tip[1], S.tip[2]));
  if (R.tip) for (let i = 1; i <= 4; i++) {
    const f = i / 4, x = lerp(R.tip.x, _tip.x, f), y = lerp(R.tip.y, _tip.y, f), z = lerp(R.tip.z, _tip.z, f);
    glowFX.emit(x, y, z, 0, 0, 0, 0.15, S.size, 0xfff2d0, 0.7);
  }
  R.tip = (R.tip || V3(0, 0, 0)).copy(_tip);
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
function buildBeetle(shell = 0x1e3a2a, jaw = 0x6a2c16, pron = 0x173024) {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.36; g.add(body);
  kit(body, [
    P('irid', SPH, shell, [0.15, 0.08, -0.16], [0, -0.05, 0], [0.3, 0.24, 0.54]),
    P('irid', SPH, shell, [-0.15, 0.08, -0.16], [0, 0.05, 0], [0.3, 0.24, 0.54]),
    P('irid', SPH, pron, [0, 0.07, 0.33], [0, 0, 0], [0.34, 0.18, 0.24]),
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
// legs that walk: pairs of tubes from a hip on each side, phased so the gait alternates
function walkLegs(body, zs, hipX, path, color, r0 = 0.022, r1 = 0.012) {
  const legs = [];
  zs.forEach((z, i) => [1, -1].forEach((s) => {
    const lg = new THREE.Group(); lg.position.set(s * hipX, -0.02, z); body.add(lg);
    kit(lg, [P('chitin', tube(path(s, i), r0, r1, 8, 5), typeof color === 'function' ? color(i) : color)], false);
    lg.userData.side = s; lg.userData.ph = i * 2.1 + (s > 0 ? 0 : Math.PI); legs.push(lg);
  }));
  return legs;
}
function buildWoodlouse() { // grey overlapping plates; curls into a ball to roll
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.2; g.add(body);
  const grey = 0x767880, dk = 0x55575e, edge = 0x9a968e, parts = [];
  for (let i = 0; i < 7; i++) {
    const z = 0.28 - i * 0.095, w = 0.3 - Math.abs(i - 2) * 0.022 - Math.max(0, i - 4) * 0.035;
    parts.push(P('chitin', SPH, i % 2 ? grey : dk, [0, 0.05, z], [0.14, 0, 0], [w, 0.14, 0.08]));
    for (const s of [1, -1]) parts.push(P('chitin', SPH, edge, [s * w * 0.88, 0.0, z], [0, 0, 0], [0.05, 0.035, 0.065]));
  }
  parts.push(
    P('chitin', SPH, dk, [0, 0.03, 0.4], [0, 0, 0], [0.14, 0.08, 0.08]),
    P('gloss', SPH, 0x101010, [0.09, 0.05, 0.43], [0, 0, 0], 0.025), P('gloss', SPH, 0x101010, [-0.09, 0.05, 0.43], [0, 0, 0], 0.025),
    P('chitin', tube([[0.06, 0.04, 0.44], [0.2, 0.1, 0.54], [0.3, 0.06, 0.66]], 0.014, 0.008, 8, 5), dk),
    P('chitin', tube([[-0.06, 0.04, 0.44], [-0.2, 0.1, 0.54], [-0.3, 0.06, 0.66]], 0.014, 0.008, 8, 5), dk),
    P('chitin', CONE, edge, [0.08, 0.0, -0.36], [-Math.PI / 2, 0, 0], [0.025, 0.1, 0.025]), P('chitin', CONE, edge, [-0.08, 0.0, -0.36], [-Math.PI / 2, 0, 0], [0.025, 0.1, 0.025]),
  );
  kit(body, parts);
  const legs = walkLegs(body, [0.26, 0.16, 0.06, -0.04, -0.14, -0.22], 0.16, (s, i) => [[0, 0, 0], [s * 0.1, 0.04, 0.02], [s * 0.18, -0.17, 0.03 - i * 0.01]], 0xb8b0a4, 0.016, 0.01);
  const ball = new THREE.Group(); ball.position.y = 0.3; ball.visible = false; g.add(ball);
  const bp = [P('chitin', SPH, dk, [0, 0, 0], [0, 0, 0], 0.3)];
  for (let i = -3; i <= 3; i++) { const x = i * 0.075, R = Math.sqrt(0.3 * 0.3 - x * x) + 0.008; bp.push(P('chitin', torus(R, 0.022, TAU, 6, 28), i % 2 ? grey : edge, [x, 0, 0], [0, Math.PI / 2, 0])); }
  kit(ball, bp);
  g.anim = { body, legs, ball };
  return g;
}
function buildSpider() { // a wolf spider: hairy, banded legs and a row of glinting eyes
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.42; g.add(body);
  const brown = 0x4a3422, dk = 0x24180e, band = 0x9a7a52;
  kit(body, [
    P('fur', shaggy(SPH, 0.06, 9), brown, [0, 0.06, -0.36], [0, 0, 0], [0.3, 0.25, 0.37]),
    P('fur', SPH, band, [0, 0.24, -0.33], [0, 0, 0], [0.07, 0.05, 0.25]),
    P('chitin', SPH, dk, [0, 0.02, 0.1], [0, 0, 0], [0.22, 0.15, 0.26]),
    P('chitin', SPH, band, [0, 0.14, 0.08], [0, 0, 0], [0.06, 0.04, 0.21]),
    P('glow', SPHlo, hdr(0xff8a3a, 2), [0.06, 0.12, 0.33], [0, 0, 0], 0.04), P('glow', SPHlo, hdr(0xff8a3a, 2), [-0.06, 0.12, 0.33], [0, 0, 0], 0.04),
    P('glow', SPHlo, hdr(0xff8a3a, 1.4), [0.11, 0.09, 0.3], [0, 0, 0], 0.022), P('glow', SPHlo, hdr(0xff8a3a, 1.4), [-0.11, 0.09, 0.3], [0, 0, 0], 0.022),
    P('glow', SPHlo, hdr(0xff8a3a, 1.4), [0.05, 0.17, 0.25], [0, 0, 0], 0.026), P('glow', SPHlo, hdr(0xff8a3a, 1.4), [-0.05, 0.17, 0.25], [0, 0, 0], 0.026),
    P('gloss', CONE, 0x140a04, [0.05, -0.07, 0.35], [Math.PI * 0.85, 0, 0], [0.03, 0.11, 0.03]), P('gloss', CONE, 0x140a04, [-0.05, -0.07, 0.35], [Math.PI * 0.85, 0, 0], [0.03, 0.11, 0.03]),
    P('chitin', tube([[0.07, -0.02, 0.32], [0.13, 0.04, 0.42], [0.1, -0.06, 0.5]], 0.022, 0.014, 8, 5), brown),
    P('chitin', tube([[-0.07, -0.02, 0.32], [-0.13, 0.04, 0.42], [-0.1, -0.06, 0.5]], 0.022, 0.014, 8, 5), brown),
  ]);
  const reach = [0.55, 0.22, -0.12, -0.46];
  const legs = walkLegs(body, [0.18, 0.1, 0.02, -0.06], 0.12, (s, i) => [[0, 0, 0], [s * 0.26, 0.26, reach[i] * 0.45], [s * 0.48, 0.1, reach[i] * 0.8], [s * 0.6, -0.42, reach[i]]], (i) => (i % 2 ? brown : band), 0.03, 0.014);
  g.anim = { body, legs };
  return g;
}
function buildMosquito() { // thin and long-legged, with a needle and a belly that swells red as it drinks
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 1.15; g.add(body);
  const brn = 0x5a4a3a, dk = 0x2e241a;
  kit(body, [
    P('chitin', SPH, brn, [0, 0.04, 0.02], [0, 0, 0], [0.09, 0.1, 0.12]),
    P('chitin', SPH, 0xd8d0c0, [0, 0.12, 0.02], [0, 0, 0], [0.03, 0.02, 0.08]),
    P('chitin', SPH, dk, [0, 0.0, 0.16], [0, 0, 0], 0.06),
    P('gloss', SPH, 0x2a0808, [0.04, 0.02, 0.18], [0, 0, 0], 0.035), P('gloss', SPH, 0x2a0808, [-0.04, 0.02, 0.18], [0, 0, 0], 0.035),
    P('chitin', tube([[0, -0.01, 0.2], [0, -0.07, 0.34], [0, -0.16, 0.48]], 0.009, 0.004, 8, 4), 0x1a120c),
    P('fur', tube([[0.02, 0.03, 0.21], [0.08, 0.1, 0.28], [0.12, 0.12, 0.36]], 0.014, 0.006, 6, 4), dk),
    P('fur', tube([[-0.02, 0.03, 0.21], [-0.08, 0.1, 0.28], [-0.12, 0.12, 0.36]], 0.014, 0.006, 6, 4), dk),
  ]);
  const abd = new THREE.Group(); abd.position.set(0, 0.0, -0.08); abd.rotation.x = 0.25; body.add(abd);
  kit(abd, [
    P('gloss', SPH, 0x8a1a14, [0, -0.01, -0.2], [0, 0, 0], [0.055, 0.055, 0.2]),
    P('chitin', SPH, brn, [0, 0.015, -0.2], [0, 0, 0], [0.05, 0.05, 0.21]),
    ...[-0.1, -0.18, -0.26].map((z) => P('chitin', torus(0.052, 0.008, TAU, 5, 16), 0xd8d0c0, [0, 0.01, z], [0, 0, 0], [1, 1, 1])),
  ]);
  const wings = [];
  for (const s of [1, -1]) {
    const w = new THREE.Group(); w.position.set(s * 0.05, 0.1, 0.02); body.add(w);
    kit(w, [P('wing', SPH, 0xe8f0ff, [s * 0.2, 0, -0.1], [0, s * 0.4, 0], [0.22, 0.006, 0.05])], false);
    w.userData.side = s; wings.push(w);
  }
  const legs = walkLegs(body, [0.08, 0.02, -0.04], 0.04, (s, i) => [[0, -0.04, 0], [s * 0.22, 0.04, (1 - i) * 0.12], [s * 0.36, -0.62, (1 - i) * 0.26]], dk, 0.008, 0.004);
  g.anim = { body, legs, wings, abd };
  return g;
}
function buildTick() { // a blister tick: a tight, shiny sac on short legs that swells before it bursts
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.24; g.add(body);
  kit(body, [
    P('chitin', SPH, 0x4a2418, [0, -0.02, 0.27], [0, 0, 0], [0.1, 0.07, 0.1]),
    P('gloss', CONE, 0x2a120a, [0, -0.04, 0.4], [Math.PI / 2, 0, 0], [0.035, 0.1, 0.035]),
    P('chitin', SPH, 0x5a2a1a, [0, 0.08, 0.14], [0, 0, 0], [0.17, 0.07, 0.13]),
  ]);
  const sac = new THREE.Group(); sac.position.set(0, 0.06, -0.1); body.add(sac);
  kit(sac, [
    P('gloss', SPH, 0x8a6a8e, [0, 0, 0], [0, 0, 0], [0.27, 0.21, 0.3]),
    P('glow', SPHlo, hdr(0xffa03a, 1.3), [0, 0.15, -0.03], [0, 0, 0], [0.11, 0.05, 0.14]),
    P('gloss', torus(0.25, 0.012, TAU, 5, 24), 0x6a4a6e, [0, 0, 0.05], [0, 0, 0], [1, 0.8, 1]),
    P('gloss', torus(0.22, 0.012, TAU, 5, 24), 0x6a4a6e, [0, 0, -0.14], [0, 0, 0], [1, 0.8, 1]),
  ]);
  const legs = walkLegs(body, [0.22, 0.14, 0.06, -0.02], 0.12, (s, i) => [[0, 0, 0], [s * 0.18, 0.08, (1.5 - i) * 0.06], [s * 0.3, -0.22, (1.5 - i) * 0.12]], 0x3a1a10, 0.02, 0.01);
  g.anim = { body, legs, sac };
  return g;
}
function buildAntlion() { // a pit-digger: fat, bristly and mostly jaws; under the floor it is only a ripple of sand
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = 0.24; g.add(body);
  const tan = 0x8a7458, dk = 0x4e3c2a, jaw = 0x3a2412;
  kit(body, [
    P('fur', shaggy(SPH, 0.09, 8), tan, [0, 0.04, -0.2], [0, 0, 0], [0.3, 0.2, 0.36]),
    P('fur', SPH, dk, [0.12, 0.17, -0.22], [0, 0, 0], [0.07, 0.04, 0.09]), P('fur', SPH, dk, [-0.12, 0.17, -0.22], [0, 0, 0], [0.07, 0.04, 0.09]),
    P('fur', SPH, dk, [0, 0.2, -0.36], [0, 0, 0], [0.08, 0.04, 0.07]),
    P('chitin', SPH, dk, [0, 0.03, 0.14], [0, 0, 0], [0.16, 0.1, 0.12]),
    P('chitin', SPH, 0x6a5038, [0, 0.03, 0.3], [0, 0, 0], [0.13, 0.06, 0.1]),
    P('glow', SPHlo, hdr(0xffd060, 1.6), [0.08, 0.08, 0.34], [0, 0, 0], 0.02), P('glow', SPHlo, hdr(0xffd060, 1.6), [-0.08, 0.08, 0.34], [0, 0, 0], 0.02),
    P('gloss', tube([[0.06, 0.03, 0.36], [0.22, 0.04, 0.54], [0.17, 0.05, 0.74], [0.04, 0.05, 0.82]], 0.032, 0.01, 14, 6), jaw),
    P('gloss', tube([[-0.06, 0.03, 0.36], [-0.22, 0.04, 0.54], [-0.17, 0.05, 0.74], [-0.04, 0.05, 0.82]], 0.032, 0.01, 14, 6), jaw),
    ...[0.48, 0.6].flatMap((z) => [1, -1].map((s) => P('gloss', CONE, jaw, [s * 0.17, 0.04, z], [0, 0, -s * Math.PI / 2], [0.016, 0.07, 0.016]))),
  ]);
  const legs = walkLegs(body, [0.18, 0.1, 0.02], 0.12, (s, i) => [[0, 0, 0], [s * 0.15, 0.06, (1 - i) * 0.04], [s * 0.26, -0.2, (1 - i) * 0.08]], dk);
  const mound = new THREE.Group(); mound.visible = false; g.add(mound);
  const mp = [P('matte', shaggy(DOME, 0.12, 5), 0x9a8a6a, [0, 0, 0], [0, 0, 0], [0.62, 0.26, 0.62])];
  for (let i = 0; i < 6; i++) { const a = i * 1.1; mp.push(P('matte', shaggy(ICO, 0.3, 3), 0x7a6a50, [Math.sin(a) * 0.55, 0.04, Math.cos(a) * 0.55], [a, i, 0], [0.09, 0.06, 0.08])); }
  kit(mound, mp);
  g.anim = { body, legs, mound };
  return g;
}
// the four guardians: one of the insects grown huge and crowned, each with its own fight (see AI below)
function crown(y, z, r, gem = 0xff3a5a) {
  const parts = [P('metal', torus(r, r * 0.16, TAU, 6, 24), 0xe8b84a, [0, y, z], [Math.PI / 2, 0, 0])];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; parts.push(P('metal', CONE, 0xe8b84a, [Math.cos(a) * r, y + r * 0.45, z + Math.sin(a) * r], [0, 0, 0], [r * 0.22, r * 0.8, r * 0.22])); }
  parts.push(P('glow', OCTA, hdr(gem, 2.2), [0, y + r * 0.25, z + r], [0, 0, 0], r * 0.22));
  return parts;
}
function grand(build, k, extra) {
  const g = new THREE.Group(), inner = build(); inner.scale.setScalar(k); g.add(inner);
  extra(inner.anim);
  g.anim = inner.anim;
  return g;
}
const buildStagKing = () => grand(() => buildBeetle(0x5a3612, 0xa04a18, 0x4a2c10), 2.1, (a) => kit(a.body, crown(0.2, 0.5, 0.16)));
const buildTermiteQueen = () => grand(buildTermite, 2.3, (a) => {
  const abd = new THREE.Group(); abd.position.set(0, 0.1, -0.78); a.body.add(abd); a.abd = abd;
  const parts = [P('chitin', SPH, 0xf4ead2, [0, 0, 0], [0, 0, 0], [0.36, 0.3, 0.62])];
  for (let i = 0; i < 7; i++) { const z = 0.42 - i * 0.14, k = Math.sqrt(Math.max(0.05, 1 - (z / 0.62) ** 2)); parts.push(P('chitin', torus(0.36 * k, 0.02, TAU, 6, 28), 0xc8a878, [0, 0, z], [0, 0, 0], [1, 0.84, 1])); }
  parts.push(P('glow', SPHlo, hdr(0xffe0a0, 0.5), [0, 0.18, -0.1], [0, 0, 0], [0.18, 0.06, 0.4]));
  kit(abd, parts);
  kit(a.body, crown(0.15, 0.27, 0.1));
});
const buildMatriarch = () => grand(buildSpitter, 2.3, (a) => kit(a.body, [...crown(0.15, 0.34, 0.1, 0x6affc8), P('chitin', SPH, 0xffa040, [0, 0.21, -0.14], [0, 0, 0], [0.08, 0.04, 0.24])]));
const buildWaspQueen = () => grand(buildWasp, 2.0, (a) => kit(a.body, crown(0.14, 0.27, 0.1, 0xff8a2a)));
const FOES = {
  termite: { name: 'Termite', hp: 10, speed: 3.3, r: 0.36, dmg: 6, cd: 0.7, score: 10, moves: 'Crawls in swarms', build: buildTermite },
  wasp: { name: 'Wasp', hp: 16, speed: 4.5, r: 0.38, dmg: 8, cd: 0.8, score: 20, fly: true, moves: 'Flies', build: buildWasp },
  beetle: { name: 'Stag beetle', hp: 70, speed: 2.2, r: 0.6, dmg: 16, cd: 1.0, score: 40, moves: 'Crawls', build: buildBeetle },
  spitter: { name: 'Bombardier beetle', hp: 28, speed: 2.7, r: 0.45, dmg: 12, cd: 2.3, score: 30, ranged: true, moves: 'Spits from range', build: buildSpitter },
  woodlouse: { name: 'Woodlouse', hp: 36, speed: 2.4, r: 0.46, dmg: 12, cd: 1.0, score: 25, ai: 'roller', moves: 'Curls up and rolls at you', build: buildWoodlouse },
  spider: { name: 'Wolf spider', hp: 32, speed: 3.7, r: 0.5, dmg: 14, cd: 1.0, score: 35, ai: 'pounce', moves: 'Pounces, leaving sticky webs', build: buildSpider },
  mosquito: { name: 'Mosquito', hp: 12, speed: 5.2, r: 0.32, dmg: 7, cd: 0.9, score: 20, fly: true, ai: 'drinker', moves: 'Drinks your health and darts off', build: buildMosquito },
  tick: { name: 'Blister tick', hp: 16, speed: 3.1, r: 0.38, dmg: 36, cd: 1, score: 20, ai: 'bomber', moves: 'Swells up and bursts', build: buildTick },
  antlion: { name: 'Antlion', hp: 46, speed: 2.7, r: 0.5, dmg: 18, cd: 1.2, score: 45, ai: 'burrower', moves: 'Tunnels under the floor', build: buildAntlion },
  stagking: { name: 'The Stag King', hp: 950, speed: 2.5, r: 1.25, dmg: 28, cd: 1.1, score: 500, boss: true, ai: 'stagking', moves: 'Charges, then reels', build: buildStagKing },
  termqueen: { name: 'The Termite Queen', hp: 1100, speed: 0.9, r: 1.45, dmg: 26, cd: 1.3, score: 600, boss: true, ai: 'termqueen', moves: 'Broods soldiers and spits mud', build: buildTermiteQueen },
  matriarch: { name: 'The Bombardier Matriarch', hp: 1000, speed: 2.1, r: 1.1, dmg: 16, cd: 1.6, score: 700, boss: true, ai: 'matriarch', moves: 'Burning acid and boiling blasts', build: buildMatriarch },
  waspqueen: { name: 'The Wasp Queen', hp: 950, speed: 4.4, r: 1.0, dmg: 22, cd: 1.0, score: 800, boss: true, fly: true, ai: 'waspqueen', moves: 'Dives and showers stings', build: buildWaspQueen },
};
for (const k in FOES) FOES[k].tpl = FOES[k].build();
function cloneFoe(type) {
  const src = FOES[type].tpl, obj = src.clone(true);
  // re-map the animated groups onto the clone by walking both trees in step
  const map = new Map(), a = [], b = [];
  src.traverse((o) => a.push(o)); obj.traverse((o) => b.push(o));
  a.forEach((o, i) => map.set(o, b[i]));
  const u = src.anim;
  obj.anim = Object.fromEntries(Object.entries(u).map(([k, v]) => [k, Array.isArray(v) ? v.map((o) => map.get(o)) : v?.isObject3D ? map.get(v) : v]));
  obj.anim.baseY = u.body.position.y;
  obj.anim.legs.forEach((l, i) => { l.userData = { ...u.legs[i].userData, rest: l.rotation.clone() }; });
  obj.anim.wings?.forEach((w, i) => { w.userData = { ...u.wings[i].userData }; });
  const meshes = []; obj.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; meshes.push(o); } });
  return { obj, meshes };
}

// ---------------------------------------------------------------- nests, pickups, props
// crack: an insect bursts out at each crack  hatch: that many come out at once when it falls
// regen: health a second it mends while left alone  hpMul: how tough it is  pair: sends insects out two at a time
const NESTS = {
  T: { kind: 'termite', every: 1.9, name: 'Termite mound', score: 150, trait: 'A steady stream of termites' },
  W: { kind: 'wasp', every: 3.1, name: 'Wasp nest', score: 200, crack: true, trait: 'An angry wasp bursts out at every crack' },
  B: { kind: 'beetle', every: 5.5, name: 'Beetle burrow', score: 250, trait: 'Slow to stir; what comes out is tough' },
  E: { kind: 'spider', every: 4.6, name: 'Spider egg sac', score: 220, hatch: 3, trait: 'Hatches a whole clutch when it bursts' },
  M: { kind: 'mosquito', every: 2.6, name: 'Stagnant puddle', score: 180, regen: 8, trait: 'Fills back up if left alone' },
  G: { kind: 'woodlouse', every: 6.5, name: 'Damp stone', score: 260, hpMul: 1.8, pair: true, trait: 'Very tough; woodlice come out in pairs' },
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
function buildEggSac() { // a silk bundle of eggs, tied down to the floor with strands
  const g = new THREE.Group(), top = new THREE.Group(); g.add(top);
  const parts = [P('matte', CYL, 0xd8d2c4, [0, 0.02, 0], [0, 0, 0], [0.75, 0.03, 0.75])];
  for (let i = 0; i < 11; i++) { const a = i * 2.4, rr = 0.18 + (i % 3) * 0.1, y = 0.45 + (i % 4) * 0.2; parts.push(P('gloss', SPHlo, i % 3 ? 0xf0e2b8 : 0xe0cc98, [Math.sin(a) * rr, y, Math.cos(a) * rr], [0, 0, 0], 0.16)); }
  parts.push(P('wing', SPH, 0xffffff, [0, 0.8, 0], [0, 0, 0], [0.56, 0.62, 0.56]));
  parts.push(P('matte', shaggy(CONE, 0.06, 6), 0xeeeae0, [0, 1.5, 0], [0, 0, 0], [0.22, 0.45, 0.22]));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, c = Math.cos(a), s = Math.sin(a); parts.push(P('matte', tube([[c * 0.4, 1.0, s * 0.4], [c * 0.8, 0.55, s * 0.8], [c * 1.05, 0.03, s * 1.05]], 0.014, 0.008, 8, 4), 0xeeeae0)); }
  kit(top, parts);
  g.userData = { top };
  return g;
}
function buildPuddle() { // stale water skinned with scum and rafts of eggs, ringed with reeds
  const g = new THREE.Group(), top = new THREE.Group(); g.add(top);
  const parts = [P('gloss', CYL, 0x14241e, [0, 0.03, 0], [0, 0, 0], [0.92, 0.04, 0.84]), P('matte', CYL, 0x4a5a2a, [0.3, 0.055, -0.2], [0, 0.4, 0], [0.32, 0.012, 0.2]), P('matte', CYL, 0x3e4e24, [-0.35, 0.055, 0.25], [0, 1, 0], [0.22, 0.012, 0.16])];
  for (let i = 0; i < 6; i++) { const a = i * 1.7; parts.push(P('gloss', SPHlo, 0x221a12, [Math.sin(a) * 0.35, 0.06, Math.cos(a) * 0.3], [0, a, 0], [0.11, 0.02, 0.05])); }
  for (let i = 0; i < 4; i++) { const a = i * 1.9 + 0.4; parts.push(P('glow', SPHlo, hdr(0x8ae8b0, 0.9), [Math.sin(a) * 0.5, 0.07, Math.cos(a) * 0.45], [0, a, 0], [0.06, 0.015, 0.02])); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; parts.push(P('matte', shaggy(ICO, 0.3, 3), i % 2 ? 0x4e463a : 0x5e5448, [Math.cos(a) * 0.98, 0.07, Math.sin(a) * 0.9], [a, i, 0], [0.18, 0.1, 0.15])); }
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, h = 0.9 + (i % 3) * 0.35; parts.push(P('matte', CONE, i % 2 ? 0x5a6a2a : 0x6e7a34, [Math.cos(a) * 0.95, h / 2, Math.sin(a) * 0.88], [Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12], [0.035, h, 0.035])); }
  kit(top, parts);
  g.userData = { top };
  return g;
}
function buildStone() { // a damp, mossy stone propped over a dark hollow
  const g = new THREE.Group(), top = new THREE.Group(); g.add(top);
  const parts = [
    P('glow', CYL, 0x020202, [0, 0.03, 0], [0, 0, 0], [0.85, 0.02, 0.75]),
    P('matte', shaggy(ICO, 0.22, 2), 0x6a6862, [0, 0.6, 0], [0.25, 0.4, 0.12], [1.0, 0.55, 0.85]),
    P('fur', shaggy(ICO, 0.3, 4), 0x4a6a2a, [0.18, 1.0, 0.1], [0.3, 0, 0.2], [0.6, 0.18, 0.5]),
    P('fur', shaggy(ICO, 0.3, 4), 0x3a5a22, [-0.45, 0.78, -0.2], [0, 1, 0.4], [0.35, 0.15, 0.3]),
    P('glow', SPHlo, hdr(0xb8b0a4, 1.2), [0.25, 0.1, 0.62], [0, 0, 0], 0.025), P('glow', SPHlo, hdr(0xb8b0a4, 1.2), [0.1, 0.1, 0.66], [0, 0, 0], 0.025),
  ];
  for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.5; parts.push(P('matte', shaggy(ICO, 0.35, 3), 0x5a5650, [Math.sin(a) * 0.95, 0.08, Math.cos(a) * 0.9], [a, i, 0], [0.16, 0.11, 0.14])); }
  kit(top, parts);
  g.userData = { top };
  return g;
}
const NEST_BUILD = { T: buildMound, W: buildWaspNest, B: buildBurrow, E: buildEggSac, M: buildPuddle, G: buildStone };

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
  } else if (ch === 'L') { // a lost larva: a plump, curled, faintly glowing grub on a leaf
    const parts = [P('cloth', SPH, 0x5a8a2a, [0, 0.02, 0], [0, 0.4, 0], [0.5, 0.03, 0.3])];
    for (let k = 0; k < 7; k++) { const a = -0.4 + k * 0.62, rr = 0.2; parts.push(P('gloss', SPH, k === 6 ? 0xf0e0c0 : 0xfaf4e6, [Math.cos(a) * rr, 0.15, Math.sin(a) * rr], [0, -a, 0], [0.13 - k * 0.008, 0.12 - k * 0.006, 0.11])); }
    parts.push(P('matte', SPHlo, 0x8a5a2a, [Math.cos(3.32) * 0.2 + 0.05, 0.2, Math.sin(3.32) * 0.2], [0, 0, 0], 0.045), P('glow', SPHlo, hdr(0xfff0c8, 0.5), [0, 0.15, 0], [0, 0, 0], 0.12));
    kit(spin, parts);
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
const homeTorches = [], dunTorches = [];
let torches = [];
const torchIron = seeThrough(new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.5 }), { shade: false });
const torchWood = seeThrough(new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.8 }), { shade: false });
const flameGeo = new THREE.PlaneGeometry(0.62, 0.95); flameGeo.translate(0, 0.38, 0); flameGeo.userData.keep = true;
const qCam = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(CAM_DIR, V3(), V3(0, 1, 0)));
function buildTorches(tiles, parent, list) {
  for (const [c, r] of tiles) {
    let nx = 0, nz = 0;
    if (r + 1 < MH && !solid[ti(c, r + 1)]) nz = 1; else if (c + 1 < MW && !solid[ti(c + 1, r)]) nx = 1; else if (c > 0 && !solid[ti(c - 1, r)]) nx = -1; else nz = -1;
    const g = new THREE.Group();
    g.position.set(c * T + nx * (T / 2), 0, r * T + nz * (T / 2));
    g.rotation.y = Math.atan2(nx, nz);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.04), torchIron); plate.position.set(0, 1.55, 0.02);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.32), torchIron); arm.position.set(0, 1.5, 0.17); arm.rotation.x = -0.35;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.14, 10, 1, true), torchIron); cup.position.set(0, 1.86, 0.33);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.5, 8), torchWood); stick.position.set(0, 1.66, 0.31); stick.rotation.x = 0.28;
    for (const m of [plate, arm, cup, stick]) { m.castShadow = true; g.add(m); }
    parent.add(g);
    const flame = new THREE.Mesh(flameGeo, fireMat);
    flame.position.set(g.position.x + nx * 0.33, 1.84, g.position.z + nz * 0.33);
    flame.quaternion.copy(qCam);
    flame.renderOrder = 2;
    parent.add(flame);
    list.push({ pos: V3(g.position.x + nx * 0.6, 2.15, g.position.z + nz * 0.6), flame, ph: srand() * 10, ember: srand() });
  }
}
buildTorches(homeTorchTiles, scene, homeTorches);
// props: pillars, clutter, bones and rubble
const HEX_GEO = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
const CLUTTER = { // what a % tile becomes in each dungeon
  barrels() {
    const parts = [];
    const barrel = (bx, bz, s) => {
      parts.push(P('matte', lathe([[0.3, 0], [0.36, 0.2], [0.38, 0.45], [0.36, 0.7], [0.3, 0.9]], 18), 0x7a4e2a, [bx, 0, bz], [0, srand() * 3, 0], s));
      parts.push(P('glow', CYL, 0x1a0e06, [bx, 0.9 * s, bz], [0, 0, 0], [0.29 * s, 0.01, 0.29 * s]));
      for (const hy of [0.15, 0.45, 0.75]) parts.push(P('metal', torus(0.37, 0.018, TAU, 6, 24), 0x3a3430, [bx, hy * s, bz], [Math.PI / 2, 0, 0], [s * (hy === 0.45 ? 1.03 : 0.96), s * (hy === 0.45 ? 1.03 : 0.96), 1]));
    };
    barrel(-0.32, 0.1, 1); barrel(0.38, -0.2, 0.92);
    parts.push(P('matte', BOX, 0x5a3a1e, [0.1, 0.27, 0.55], [0, 0.3, 0], [0.62, 0.54, 0.5]));
    return parts;
  },
  toadstools() { // a clump of red-capped toadstools, one small and glowing
    const parts = [];
    [[-0.25, -0.1, 1.05, 0xb8321e], [0.35, 0.2, 0.75, 0xc8502a], [0.05, 0.45, 0.5, 0xd8682a]].forEach(([x, z, h, cap], i) => {
      parts.push(P('matte', frustum(0.08 * h, 0.12 * h, h, false, 12), 0xeadfc8, [x, h / 2, z]));
      parts.push(P('gloss', DOME, cap, [x, h - 0.02, z], [0, 0, (i - 1) * 0.12], [0.42 * h, 0.3 * h, 0.42 * h]));
      parts.push(P('matte', CYL, 0xe8dcc0, [x, h - 0.03, z], [0, 0, 0], [0.38 * h, 0.02, 0.38 * h]));
      for (let k = 0; k < 5; k++) { const a = k * 1.3 + i, rr = 0.24 * h; parts.push(P('matte', SPHlo, 0xf4eee0, [x + Math.cos(a) * rr, h + 0.12 * h * (1 - k / 6), z + Math.sin(a) * rr], [0, 0, 0], 0.035 * h + 0.02)); }
    });
    parts.push(P('glow', DOME, hdr(0x8affc0, 1.1), [-0.4, 0.22, 0.42], [0, 0, 0], [0.12, 0.08, 0.12]), P('matte', CYL, 0xd8e8d0, [-0.4, 0.11, 0.42], [0, 0, 0], [0.025, 0.22, 0.025]));
    return parts;
  },
  sugar() { // sugar lumps, stacked and spilled
    const parts = [];
    [[-0.2, 0, -0.1, 0.2], [0.3, 0, 0.1, -0.3], [0.02, 0.44, 0, 0.6], [-0.35, 0, 0.45, 0.9]].forEach(([x, y, z, ry]) => parts.push(P('gloss', BOX, 0xf6f2ea, [x, y + 0.22, z], [0, ry, 0], [0.44, 0.44, 0.44])));
    for (let i = 0; i < 12; i++) parts.push(P('gloss', BOX, 0xfffcf4, [srange(-0.7, 0.7), 0.03, srange(-0.7, 0.7)], [srand(), srand() * 3, srand()], 0.06));
    return parts;
  },
  cells() { // a cluster of papery brood cells, one with a grub peeking out
    const parts = [], hex = HEX_GEO;
    [[0, 0, 1.0], [0.42, 0.24, 0.8], [-0.42, 0.24, 0.85], [0, 0.48, 0.65], [0.42, -0.24, 0.7], [-0.42, -0.24, 0.6]].forEach(([x, z, h], i) => {
      parts.push(P('cloth', hex, i % 2 ? 0x9a9284 : 0x8a8274, [x, h / 2, z], [0, Math.PI / 6, 0], [0.25, h, 0.25]));
      parts.push(P('matte', CYL, 0x3a2a18, [x, h - 0.12, z], [0, 0, 0], [0.22, 0.02, 0.22]));
    });
    parts.push(P('gloss', SPH, 0xf0ead8, [0, 0.98, 0], [0, 0, 0], [0.17, 0.13, 0.17]), P('matte', SPHlo, 0x8a5a2a, [0.06, 1.06, 0.1], [0, 0, 0], 0.035));
    return parts;
  },
};
function buildProps(th) {
  const pillarMat = themeMats(th).side;
  for (const [c, r, ch] of propTiles) {
    const g = new THREE.Group(); g.position.set(c * T, 0, r * T);
    if (ch === 'o') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, WALL_H, 16), pillarMat); shaft.position.y = WALL_H / 2;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.2), pillarMat); base.position.y = 0.15;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 1.15), pillarMat); cap.position.y = WALL_H - 0.13;
      for (const m of [shaft, base, cap]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    } else { g.rotation.y = srand() * TAU; kit(g, CLUTTER[th.clutter]()); }
    dunRoot.add(g);
  }
  for (const [c, r] of bonesTiles) {
    const g = new THREE.Group(); g.position.set(c * T, 0, r * T);
    const bone = 0xe0d6c0;
    kit(g, [
      P('matte', CYL, bone, [0.1, 0.05, 0], [Math.PI / 2, 0.6, Math.PI / 2], [0.035, 0.45, 0.035]),
      P('matte', SPHlo, bone, [0.28, 0.05, -0.12], [0, 0, 0], 0.06), P('matte', SPHlo, bone, [-0.08, 0.05, 0.12], [0, 0, 0], 0.06),
      P('chitin', DOME, 0x30221a, [-0.3, 0, -0.25], [0, 0.5, 0], [0.2, 0.08, 0.28]), // an old beetle husk
      P('matte', CYL, bone, [-0.1, 0.04, -0.35], [Math.PI / 2, -0.4, Math.PI / 2], [0.025, 0.3, 0.025]),
    ]);
    dunRoot.add(g);
  }
  rubble(1, HOME_ROW - 1, th.rubble, dunRoot);
}
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
function rubble(r0, r1, cols, parent) { // stones along the foot of the walls
  const parts = [];
  for (let r = r0; r < r1; r++) for (let c = 1; c < MW - 1; c++) {
    if (solid[ti(c, r)] || MAP[r][c] !== '.') continue;
    const nearWall = isWall(c - 1, r) || isWall(c + 1, r) || isWall(c, r - 1) || isWall(c, r + 1);
    if (!nearWall || srand() > 0.45) continue;
    const n = 1 + (srand() * 3) | 0;
    for (let k = 0; k < n; k++) {
      let ox = srange(-0.9, 0.9), oz = srange(-0.9, 0.9);
      if (isWall(c - 1, r)) ox = srange(-0.95, -0.55); else if (isWall(c + 1, r)) ox = srange(0.55, 0.95);
      if (isWall(c, r - 1)) oz = srange(-0.95, -0.55); else if (isWall(c, r + 1)) oz = srange(0.55, 0.95);
      const s = srange(0.05, 0.16);
      parts.push(P('matte', rockGeo, srand() < 0.5 ? cols[0] : cols[1], [c * T + ox, s * 0.5, r * T + oz], [srand() * 3, srand() * 3, 0], [s, s * 0.7, s]));
    }
  }
  const g = new THREE.Group(); kit(g, parts); parent.add(g);
}
{ // the anthill's own clutter and stones
  for (const [c, r] of homePropTiles) { const g = new THREE.Group(); g.position.set(c * T, 0, r * T); kit(g, CLUTTER.barrels()); scene.add(g); }
  rubble(HOME_ROW, MH - 1, [0x6a5038, 0x54402c], scene);
}
// shafts down, lit from within: the dungeon's way out, and the anthill's four ways down
const wellMats = [];
function makeWellMat(rgb) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Vector3(...rgb) } },
    vertexShader: 'varying float vY;varying vec2 vUv;void main(){vY=position.y;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uTime;uniform vec3 uC;varying float vY;varying vec2 vUv;void main(){float d=smoothstep(.8,-.8,vY);float rings=.5+.5*sin(vUv.y*28.+uTime*4.);vec3 c=mix(vec3(.03,.02,.02),uC,d*d)*(.75+.25*rings);gl_FragColor=vec4(c,1.);}',
  });
  wellMats.push(m);
  return m;
}
const wellMat = makeWellMat([0.2, 1.6, 1.1]);
function makeShaft([c, r], stones, parent = scene, mat = wellMat) {
  const g = new THREE.Group(); g.position.set(c * T, 0, r * T);
  const parts = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; parts.push(P('matte', shaggy(ICO, 0.3, 3), i % 2 ? stones[0] : stones[1], [Math.cos(a) * 0.86, 0.06, Math.sin(a) * 0.86], [a, i, 0], [0.2, 0.13, 0.17])); }
  kit(g, parts);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.5, 1.6, 28, 1, true), mat);
  well.position.y = -0.8; g.add(well); g.userData.well = well;
  parent.add(g);
  return g;
}
// ---------------------------------------------------------------- the anthill: shop, records, bed and the shaft down
const centreOf = (tiles) => ({ x: tiles.reduce((a, t) => a + t[0], 0) / tiles.length * T, z: tiles.reduce((a, t) => a + t[1], 0) / tiles.length * T });
const HOME = { box: [Math.min(...earthTiles.map((t) => t[0])) * T + 2, Math.max(...earthTiles.map((t) => t[0])) * T - 2, Math.min(...earthTiles.map((t) => t[1])) * T + 2, Math.max(...earthTiles.map((t) => t[1])) * T - 2], shop: centreOf(homeProps.S), records: centreOf(homeProps.R), bed: centreOf(homeProps.Z), merchant: centreOf(homeProps.m), scout: centreOf(homeProps.Q), portals: portalTiles.map(([c, r]) => ({ x: c * T, z: r * T })) };
const portalObjs = []; // each shaft's glowing well and the boards over it while it is sealed
function buildMerchant() { // a honeypot ant: round amber gaster, apron and spectacles
  const R = makeRig({ thigh: 0.33, shin: 0.33, shoulder: 0.27, neck: 0.56 });
  const c = 0xb06428, dk = 0x7a4018, apron = 0xece0c4, cap = 0x2f6a7a;
  antLimbs(R, c, { limb: 0.06, arm: 0.056, claw: dk });
  kit(R.hips, [
    P('chitin', SPH, c, [0, 0.02, -0.14], [0, 0, 0], [0.15, 0.13, 0.15]),
    P('gloss', SPH, 0xf2a434, [0, 0.1, -0.44], [-0.25, 0, 0], [0.3, 0.28, 0.33]),
    P('chitin', torus(0.25, 0.022, TAU, 6, 28), dk, [0, 0.1, -0.37], [-0.25, 0, 0], [1.08, 1.02, 1]),
    P('chitin', torus(0.25, 0.022, TAU, 6, 28), dk, [0, 0.11, -0.52], [-0.25, 0, 0], [1.02, 0.96, 1]),
  ]);
  const skirt = lathe([[0.25, -0.24], [0.24, -0.1], [0.215, 0.05], [0.22, 0.16]], 22);
  kit(R.chest, [
    P('chitin', SPH, c, [0, 0.27, 0], [0, 0, 0], [0.22, 0.26, 0.18]),
    P('cloth', skirt, apron, [0, 0, 0]),
    P('cloth', BOX, apron, [0, 0.24, 0.175], [0.06, 0, 0], [0.3, 0.36, 0.02]),
    P('cloth', torus(0.12, 0.014, Math.PI, 6, 14), apron, [0, 0.42, 0.06], [0.5, 0, 0], [1.2, 1, 1]),
    P('cloth', BOX, 0xd8c8a4, [0.06, 0.14, 0.19], [0.06, 0, 0], [0.12, 0.09, 0.02]),
    P('leather', torus(0.225, 0.022, TAU, 6, 26), 0x7a4a24, [0, 0.06, 0], [Math.PI / 2, 0, 0]),
    P('chitin', SPH, c, [0, 0.53, 0.02], [0, 0, 0], [0.08, 0.07, 0.08]),
  ]);
  const head = [
    P('chitin', SPH, c, [0, 0.14, 0.02], [0, 0, 0], [0.22, 0.2, 0.21]),
    P('chitin', SPH, c, [0, 0.07, 0.14], [0, 0, 0], [0.13, 0.1, 0.11]),
    P('cloth', SPH, cap, [0, 0.29, -0.02], [-0.25, 0, 0.1], [0.2, 0.07, 0.2]),
    P('cloth', SPHlo, 0x9ad0d8, [0.03, 0.36, -0.02], [0, 0, 0], 0.035),
  ];
  eyes(head, { x: 0.092, y: 0.16, z: 0.155, r: 0.064, white: 0xf6f0e0, iris: 0x8a5a1c, pupil: 0x080503 });
  smile(head, 0x5a2a10, 0.065, 0.245, 0.05);
  for (const s of [1, -1]) head.push(P('metal', torus(0.075, 0.009, TAU, 6, 20), 0xd8b35a, [s * 0.092, 0.16, 0.225]));
  head.push(P('metal', CYL, 0xd8b35a, [0, 0.165, 0.235], [0, 0, Math.PI / 2], [0.008, 0.04, 0.008]));
  kit(R.head, head);
  R.antL.position.set(0.06, 0.33, 0.0); R.antR.position.set(-0.06, 0.33, 0.0);
  antennae(R, c, [[0, 0, 0], [0.02, 0.16, -0.03], [0.06, 0.3, -0.04], [0.14, 0.42, 0.04], [0.2, 0.48, 0.14]], 0.016);
  R.root.scale.setScalar(1.05);
  return R;
}
const merchant = buildMerchant();
merchant.root.position.set(HOME.merchant.x, 0, HOME.merchant.z + 0.5);
merchant.wave = 0; merchant.waveT = 0; merchant.near = false;
scene.add(merchant.root);
function buildScout() { // the quest giver: a grizzled soldier ant with big jaws, a leaf cloak, a map case and a rolled scroll
  const R = makeRig({ thigh: 0.36, shin: 0.36, shoulder: 0.28, neck: 0.6 });
  const c = 0x6a2416, dk = 0x3e140c, leaf = 0x4f7a2a, leaf2 = 0x3c6020, lea = 0x6a4424;
  antLimbs(R, c, { limb: 0.065, arm: 0.06, claw: dk });
  kit(R.hips, [
    P('chitin', SPH, c, [0, 0.02, -0.14], [0, 0, 0], [0.14, 0.12, 0.14]),
    P('chitin', SPH, c, [0, 0.12, -0.42], [-0.35, 0, 0], [0.22, 0.2, 0.28]),
    P('chitin', torus(0.19, 0.018, TAU, 6, 24), dk, [0, 0.12, -0.38], [-0.35, 0, 0], [1.08, 1.02, 1]),
    P('leather', CYL, lea, [0.2, 0.06, 0.05], [0, 0, 0.1], [0.08, 0.24, 0.08]), // a map case on the hip
    P('metal', CYL, 0xc89a3a, [0.2, 0.18, 0.05], [0, 0, 0.1], [0.085, 0.02, 0.085]),
  ]);
  kit(R.chest, [
    P('chitin', SPH, c, [0, 0.26, 0], [0, 0, 0], [0.2, 0.25, 0.17]),
    P('cloth', new THREE.LatheGeometry([[0.27, -0.3], [0.25, -0.05], [0.21, 0.2], [0.16, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), 20, 0, Math.PI), leaf, [0, 0.1, -0.02], [0, Math.PI / 2, 0]), // the cloak hangs behind
    P('cloth', SPH, leaf2, [0, 0.44, -0.04], [0.2, 0, 0], [0.24, 0.07, 0.2]),
    P('leather', torus(0.21, 0.022, TAU, 6, 26), lea, [0, 0.18, 0], [Math.PI / 2 + 0.5, 0.4, 0], [1, 1.1, 1]), // a strap across the chest
    P('metal', SPHlo, 0xd8b35a, [0.1, 0.38, 0.16], [0, 0, 0], 0.035),
    P('chitin', SPH, c, [0, 0.53, 0.02], [0, 0, 0], [0.08, 0.07, 0.08]),
  ]);
  const head = [
    P('chitin', SPH, c, [0, 0.15, 0.03], [0, 0, 0], [0.26, 0.22, 0.24]), // soldiers have big heads
    P('chitin', SPH, c, [0, 0.08, 0.16], [0, 0, 0], [0.15, 0.11, 0.12]),
    P('chitin', DOME, dk, [0, 0.27, 0.0], [-0.2, 0, 0], [0.2, 0.08, 0.2]),
    P('matte', BOX, 0xe8dcc0, [0.09, 0.22, 0.2], [0.3, 0, 0.5], [0.12, 0.025, 0.02]), // an old scar
  ];
  for (const s of [1, -1]) head.push(P('chitin', tube([[s * 0.08, 0.02, 0.22], [s * 0.1, -0.01, 0.34], [s * 0.03, -0.02, 0.42]], 0.035, 0.012), dk)); // jaws
  eyes(head, { x: 0.11, y: 0.17, z: 0.17, r: 0.06, white: 0xf2ead8, iris: 0x3a6a2a, pupil: 0x080503 });
  kit(R.head, head);
  R.antL.position.set(0.07, 0.32, 0.05); R.antR.position.set(-0.07, 0.32, 0.05);
  antennae(R, c, [[0, 0, 0], [0.03, 0.18, -0.02], [0.08, 0.32, -0.02], [0.18, 0.42, 0.08], [0.24, 0.46, 0.2]], 0.017);
  kit(R.handL, [ // a rolled scroll
    P('cloth', CYL, 0xf0e4c8, [0, -0.06, 0.04], [0, 0, Math.PI / 2], [0.05, 0.32, 0.05]),
    P('leather', torus(0.052, 0.01, TAU, 6, 14), 0xb83a2a, [0, -0.06, 0.04], [0, Math.PI / 2, 0]),
  ]);
  R.root.scale.setScalar(1.06);
  return R;
}
const scout = buildScout();
scout.root.position.set(HOME.scout.x, 0, HOME.scout.z + 0.45);
scout.wave = 0; scout.waveT = 0; scout.near = false;
scene.add(scout.root);
const candles = [];
{
  const wood = 0x6e4a2a, wood2 = 0x553620, plank = 0xa27848;
  const add = (x, z, parts, ry = 0, shadow = true) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; kit(g, parts, shadow); scene.add(g); return g; };
  const at = (list, dx, dy, dz) => list.map((pt) => ({ ...pt, p: [pt.p[0] + dx, pt.p[1] + dy, pt.p[2] + dz] }));
  const potion = (x, y, z, col, s = 1) => [
    P('glow', SPH, hdr(col, 1.4), [x, y + 0.16 * s, z], [0, 0, 0], 0.14 * s),
    P('gloss', CYL, 0xcfe6ff, [x, y + 0.34 * s, z], [0, 0, 0], [0.045 * s, 0.1 * s, 0.045 * s]),
    P('matte', CYL, 0x8a5a30, [x, y + 0.41 * s, z], [0, 0, 0], [0.05 * s, 0.05 * s, 0.05 * s]),
  ];
  const jar = (x, y, z, col, h = 0.32) => [
    P('gloss', CYL, col, [x, y + h / 2, z], [0, 0, 0], [0.12, h, 0.12]),
    P('cloth', SPH, 0xd8c8a4, [x, y + h + 0.01, z], [0, 0, 0], [0.135, 0.04, 0.135]),
    P('leather', torus(0.125, 0.012, TAU, 6, 16), 0x7a4a24, [x, y + h - 0.03, z], [Math.PI / 2, 0, 0]),
  ];
  const sack = (x, z, s, col = 0xc8b48a) => [
    P('cloth', shaggy(lathe([[0.01, 0], [0.3, 0.04], [0.38, 0.22], [0.33, 0.45], [0.14, 0.58], [0.09, 0.66], [0.15, 0.78], [0.01, 0.8]], 16), 0.03, 7), col, [x, 0, z], [0, srand() * 3, 0], s),
    P('leather', torus(0.1, 0.02, TAU, 6, 14), 0x6a4424, [x, 0.6 * s, z], [Math.PI / 2, 0, 0], s),
  ];
  const seeds = (x, z, n, spread) => Array.from({ length: n }, (_, i) => P('gloss', SPHlo, i % 3 ? 0xc8984a : 0x8a5a2a, [x + srange(-spread, spread), 0.06 + (i % 4) * 0.03, z + srange(-spread, spread)], [srand() * 3, srand() * 3, 0], [0.11, 0.065, 0.075]));
  // shop: a long counter with goods on top, shelves on the wall behind and a coin sign
  const S = HOME.shop;
  const counter = [
    P('matte', BOX, wood, [0, 0.5, 0], [0, 0, 0], [5.6, 1.0, 1.0]),
    P('matte', BOX, plank, [0, 1.04, 0.04], [0, 0, 0], [5.9, 0.1, 1.2]),
    P('cloth', BOX, 0x4f8a2c, [0, 0.64, 0.515], [0, 0, 0], [2.0, 0.52, 0.02]),
    P('cloth', BOX, 0x3c6c20, [0, 0.38, 0.52], [0, 0, 0], [2.0, 0.05, 0.02]),
    P('metal', CYL, 0xffc23c, [0, 0.66, 0.54], [Math.PI / 2, 0, 0], [0.17, 0.02, 0.17]),
    P('matte', CYL, 0xb88a2a, [0, 0.66, 0.552], [Math.PI / 2, 0, 0], [0.1, 0.012, 0.1]),
    ...potion(-2.3, 1.09, 0.15, 0x3a9cff), ...potion(-1.95, 1.09, -0.1, 0x3a9cff, 0.85), ...potion(-1.65, 1.09, 0.2, 0xff5a8a, 0.8),
    ...at(coinsParts(12, 0.26), 1.95, 1.09, 0.12),
    P('metal', extrude([[0, 0], [0.05, 0.03], [0.045, 0.62], [0, 0.72], [-0.045, 0.62], [-0.05, 0.03]], 0.02), 0xdfe4ea, [0.55, 1.12, 0.1], [-Math.PI / 2, 0, 1.2]),
    P('metal', BOX, 0xc89a3a, [0.55, 1.13, 0.1], [0, -1.2 + Math.PI / 2, 0], [0.26, 0.04, 0.05]),
    P('leather', CYL, 0x4a2e1a, [0.47, 1.13, 0.06], [Math.PI / 2, 0, 1.2 + Math.PI / 2], [0.025, 0.18, 0.025]),
    P('metal', DOME, 0xb8bec8, [-0.75, 1.09, 0.05], [0, 0.5, 0], [0.24, 0.26, 0.26]),
    P('metal', torus(0.25, 0.03, TAU, 6, 24), 0xd8b35a, [-0.75, 1.12, 0.05], [Math.PI / 2, 0, 0]),
    P('glow', SPHlo, hdr(0xffe48a, 2.4), [1.05, 1.32, -0.2], [0, 0, 0], 0.07),
    P('glow', SPHlo, hdr(0xffe48a, 2.4), [1.13, 1.25, -0.16], [0, 0, 0], 0.05),
    P('wing', CYL, 0xe8f4ff, [1.08, 1.3, -0.18], [0, 0, 0], [0.15, 0.4, 0.15]),
    P('iron', CYL, 0x3a3632, [1.08, 1.51, -0.18], [0, 0, 0], [0.16, 0.03, 0.16]),
    P('iron', torus(0.07, 0.012, Math.PI, 6, 12), 0x3a3632, [1.08, 1.53, -0.18]),
  ];
  for (let i = -2; i <= 2; i++) if (i) counter.push(P('matte', BOX, wood2, [i * 1.15, 0.5, 0.505], [0, 0, 0], [0.08, 0.92, 0.03]));
  add(S.x, S.z - 0.2, counter);
  const shelves = [];
  for (const y of [1.2, 1.95]) shelves.push(P('matte', BOX, wood2, [0, y, 0], [0, 0, 0], [5.4, 0.07, 0.5]));
  for (const x of [-2.5, 0, 2.5]) shelves.push(P('matte', BOX, wood, [x, 1.1, -0.1], [0, 0, 0], [0.08, 2.2, 0.3]));
  shelves.push(...jar(-2.1, 1.235, 0, 0xffa020), ...jar(-1.75, 1.235, 0.05, 0xffb83a, 0.26), ...jar(1.4, 1.985, 0, 0xe0702a, 0.28));
  for (const [x, y, col] of [[-2.1, 1.235, 0xffa020], [-1.75, 1.235, 0xffb83a]]) shelves.push(P('glow', SPHlo, hdr(col, 0.9), [x, y + 0.12, 0.09], [0, 0, 0], [0.07, 0.09, 0.04]));
  shelves.push(...potion(-0.4, 1.235, 0.05, 0x3a9cff, 0.8), ...potion(-0.1, 1.235, 0, 0x3a9cff, 0.8), ...potion(2.1, 1.985, 0, 0x9a5aff, 0.75));
  shelves.push(...at(sack(0, 0, 0.55, 0xd8c49a), 0.9, 1.235, 0), ...at(sack(0, 0, 0.5, 0xb8a47a), -1.2, 1.985, 0));
  shelves.push(P('matte', BOX, 0x8a6a3a, [1.8, 1.4, 0], [0, 0.2, 0], [0.5, 0.3, 0.36]), P('matte', BOX, 0x7a5a30, [-2.0, 2.1, 0], [0, -0.1, 0], [0.4, 0.24, 0.3]));
  shelves.push(P('matte', BOX, plank, [0, 2.55, 0.12], [0, 0, 0], [1.5, 0.5, 0.06]), P('metal', CYL, 0xffc23c, [-0.35, 2.55, 0.16], [Math.PI / 2, 0, 0], [0.15, 0.02, 0.15]), P('metal', CYL, 0xffc23c, [-0.05, 2.55, 0.16], [Math.PI / 2, 0, 0], [0.15, 0.02, 0.15]), P('metal', CYL, 0xffc23c, [0.25, 2.55, 0.16], [Math.PI / 2, 0, 0], [0.15, 0.02, 0.15]));
  add(S.x, HOME.merchant.z - 0.75, shelves);
  // records: a carved stone tablet of every insect met, a lectern with the colony ledger and two candles
  const Rc = HOME.records, ink = hdr(0xffb84a, 1.1);
  const tablet = [
    P('matte', BOX, 0x5e5244, [0.15, 0.2, 0], [0, 0, 0], [0.8, 0.4, 1.9]),
    P('matte', BOX, 0x8a7d6a, [-0.05, 1.5, 0], [0, 0, 0.05], [0.28, 2.2, 1.6]),
    P('matte', BOX, 0x6e6252, [0.1, 2.62, 0], [0, 0, 0.05], [0.12, 0.08, 1.7]),
  ];
  const glyph = (y, z, kind) => {
    const x = 0.1 - (y - 1.5) * 0.05, g = [];
    if (kind === 0) g.push(P('glow', SPHlo, ink, [x, y, z - 0.08], [0, 0, 0], [0.01, 0.06, 0.06]), P('glow', SPHlo, ink, [x, y, z + 0.06], [0, 0, 0], [0.01, 0.08, 0.1]));
    else if (kind === 1) g.push(P('glow', SPHlo, ink, [x, y, z], [0, 0, 0], [0.01, 0.06, 0.13]), P('glow', SPHlo, ink, [x, y + 0.08, z - 0.04], [0, 0, 0.4], [0.01, 0.07, 0.04]), P('glow', SPHlo, ink, [x, y + 0.08, z + 0.05], [0, 0, -0.4], [0.01, 0.07, 0.04]));
    else if (kind === 2) g.push(P('glow', SPHlo, ink, [x, y, z], [0, 0, 0], [0.01, 0.1, 0.12]), P('glow', BOX, ink, [x, y + 0.13, z - 0.05], [0.5, 0, 0], [0.01, 0.1, 0.02]), P('glow', BOX, ink, [x, y + 0.13, z + 0.05], [-0.5, 0, 0], [0.01, 0.1, 0.02]));
    else g.push(P('glow', CONE, ink, [x, y, z], [0, 0, 0], [0.01, 0.2, 0.15]), P('glow', BOX, ink, [x, y - 0.12, z], [0, 0, 0], [0.01, 0.03, 0.2]));
    return g;
  };
  for (let i = 0; i < 6; i++) tablet.push(...glyph(2.1 - Math.floor(i / 2) * 0.48, (i % 2 ? 0.32 : -0.32), i % 4));
  tablet.push(P('glow', BOX, ink, [0.1, 1.5, 0], [0, 0, 0.05], [0.01, 1.85, 0.02]));
  tablet.push(P('matte', CYL, wood2, [1.05, 0.5, 0.45], [0, 0, 0], [0.06, 1.0, 0.06]), P('matte', BOX, wood, [1.05, 0.03, 0.45], [0, 0, 0], [0.4, 0.06, 0.4]), P('matte', BOX, wood, [1.05, 1.02, 0.45], [0, 0, 0.5], [0.5, 0.05, 0.42]));
  tablet.push(P('cloth', BOX, 0xf0e4c8, [1.02, 1.07, 0.35], [0, 0.12, 0.5], [0.4, 0.02, 0.2]), P('cloth', BOX, 0xf0e4c8, [1.02, 1.07, 0.56], [0, -0.12, 0.5], [0.4, 0.02, 0.2]), P('leather', BOX, 0x6a2a1a, [1.01, 1.05, 0.45], [0, 0, 0.5], [0.44, 0.02, 0.45]));
  for (const z of [-0.7, 0.7]) tablet.push(P('matte', CYL, 0xf0e8d0, [0.35, 0.52, z], [0, 0, 0], [0.06, 0.24, 0.06]), P('matte', CYL, 0xd8c8a0, [0.35, 0.41, z], [0, 0, 0], [0.09, 0.02, 0.09]));
  add(Rc.x - 0.55, Rc.z, tablet);
  for (const z of [-0.7, 0.7]) {
    const f = new THREE.Mesh(SPHlo, new THREE.MeshBasicMaterial({ color: hdr(0xffb04a, 2.6) }));
    f.position.set(Rc.x - 0.2, 0.71, Rc.z + z); f.scale.set(0.035, 0.07, 0.035); scene.add(f);
    candles.push({ f, ph: srand() * 9 });
  }
  // bed: a woven grass cradle with a moss mattress, a petal blanket and a mushroom lamp
  const B = HOME.bed, bed = [
    P('matte', DOME, 0x9a7a3a, [0, 0.42, 0], [Math.PI, 0, 0], [1.75, 0.42, 0.85]),
    P('matte', shaggy(torus(1, 0.09, TAU, 8, 44), 0.015, 9), 0xb48c4a, [0, 0.42, 0], [Math.PI / 2, 0, 0], [1.75, 0.85, 1]),
    P('fur', shaggy(SPH, 0.06, 6), 0x5a8a3a, [0, 0.34, 0], [0, 0, 0], [1.62, 0.1, 0.76]),
    P('cloth', SPH, 0xf0e4c8, [-1.18, 0.5, 0], [0, 0, 0.15], [0.3, 0.13, 0.5]),
    P('cloth', SPH, 0xd86a8a, [0.35, 0.45, 0], [0, 0, 0.04], [1.15, 0.09, 0.78]),
    P('cloth', SPH, 0xf09ab0, [-0.5, 0.49, 0], [0, 0, 0.1], [0.3, 0.07, 0.8]),
  ];
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI - Math.PI / 2; bed.push(P('matte', torus(0.4, 0.02, Math.PI, 5, 12), 0x8a6a32, [Math.sin(a) * 1.55, 0.2, Math.cos(a) * 0.1], [0, a + Math.PI / 2, 0], [1, 0.55, 1])); }
  const lamp = (x, z, h, col) => [
    P('matte', CYL, 0xe8dcc0, [x, h / 2, z], [0, 0, 0], [0.06, h, 0.06]),
    P('glow', DOME, hdr(col, 0.8), [x, h, z], [0, 0, 0], [0.26, 0.17, 0.26]),
    P('matte', CYL, 0x2a5a52, [x, h - 0.005, z], [0, 0, 0], [0.25, 0.02, 0.25]),
    P('glow', SPHlo, hdr(0xe8fff8, 1.6), [x + 0.1, h + 0.1, z + 0.08], [0, 0, 0], 0.03),
    P('glow', SPHlo, hdr(0xe8fff8, 1.6), [x - 0.08, h + 0.13, z - 0.05], [0, 0, 0], 0.025),
  ];
  bed.push(...lamp(-1.35, -0.95, 0.85, 0x2ae0c8), ...lamp(-1.1, -1.05, 0.5, 0x2ac8e0));
  add(B.x, B.z, bed);
  // glowing mushroom clumps and seed stores
  for (const [c, r] of homeProps.u) {
    const parts = [];
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + srand(), d = i ? 0.42 : 0; parts.push(...lamp(Math.cos(a) * d, Math.sin(a) * d, [1.05, 0.6, 0.42][i], [0x2ae0c8, 0x3ab0ff, 0x7ae0a0][i]).map((pt, k) => (k === 1 ? { ...pt, s: pt.s.map((v) => v * [1.4, 0.95, 0.75][i]) } : pt))); }
    add(c * T, r * T, parts, srand() * TAU, false);
  }
  for (const [c, r] of homeProps.f) add(c * T, r * T, [...sack(-0.25, -0.15, 1), ...sack(0.32, 0.05, 0.8, 0xb8a47a), ...seeds(0.1, 0.45, 16, 0.35)], srand() * TAU);
  // the hero line-up stands on a woven mat
  const rug = [P('cloth', CYL, 0x7a4a22, [0, 0.012, 0], [0, 0, 0], [3.3, 0.02, 3.3])];
  [[3.0, 0xd8a64a], [2.35, 0x5a2a12], [1.7, 0xc8903a], [1.05, 0x8a3a1a], [0.45, 0xe0b860]].forEach(([rad, col]) => rug.push(P('cloth', torus(rad, 0.12, TAU, 6, 64), col, [0, 0.02, 0], [Math.PI / 2, 0, 0], [1, 1, 0.08])));
  add(LINEUP.x, LINEUP.z, rug, 0, false);
  // the ways down: four shafts with wooden headframes, pulleys, ropes and signs glowing in each dungeon's colour.
  // A dungeon not yet reached is boarded over.
  portalTiles.forEach((tile, i) => {
    const th = THEMES[DUNGEONS[i].key], P0 = HOME.portals[i], glowCol = new THREE.Color(...th.well).multiplyScalar(0.85);
    const shaft = makeShaft(tile, [0x6a5038, 0x54402c], scene, makeWellMat(th.well)), frame = [];
    for (const sx of [-1, 1]) frame.push(P('matte', BOX, wood2, [sx * 1.05, 1.25, 0], [0, 0, sx * -0.06], [0.16, 2.5, 0.16]), P('matte', BOX, wood2, [sx * 0.75, 0.9, 0], [0, 0, sx * 0.75], [0.08, 0.7, 0.08]));
    frame.push(P('matte', BOX, wood, [0, 2.48, 0], [0, 0, 0], [2.5, 0.18, 0.2]));
    frame.push(P('metal', torus(0.2, 0.035, TAU, 8, 24), 0x8a7a64, [0, 2.24, 0], [0, 0, 0]), P('metal', CYL, 0x5a4a3a, [0, 2.24, 0], [Math.PI / 2, 0, 0], [0.05, 0.12, 0.05]));
    frame.push(P('matte', CYL, 0xc8b48a, [0.2, 1.4, 0], [0, 0, 0], [0.014, 1.7, 0.014]), P('matte', CYL, 0xc8b48a, [-0.2, 1.85, 0], [0, 0, 0], [0.014, 0.8, 0.014]));
    frame.push(P('matte', frustum(0.13, 0.1, 0.2, false, 12), wood, [-0.2, 1.38, 0]), P('metal', torus(0.12, 0.012, TAU, 6, 16), 0x5a4a3a, [-0.2, 1.46, 0], [Math.PI / 2, 0, 0]));
    frame.push(P('matte', BOX, plank, [0, 2.92, 0.02], [0, 0, 0], [1.1, 0.4, 0.05]), P('leather', CYL, 0x5a3a20, [-0.35, 2.66, 0.02], [0, 0, 0], [0.012, 0.16, 0.012]), P('leather', CYL, 0x5a3a20, [0.35, 2.66, 0.02], [0, 0, 0], [0.012, 0.16, 0.012]));
    for (let k = 0; k <= i; k++) frame.push(P('glow', OCTA, glowCol, [(k - i / 2) * 0.22, 2.92, 0.06], [0, 0, 0], [0.07, 0.09, 0.02])); // the sign's lights show the order the shafts open in
    add(P0.x, P0.z, frame);
    const seal = new THREE.Group(); seal.position.set(P0.x, 0, P0.z);
    kit(seal, [
      P('matte', CYL, 0x120c08, [0, 0.03, 0], [0, 0, 0], [0.86, 0.02, 0.86]),
      ...[-0.5, -0.17, 0.17, 0.5].map((z, k) => P('matte', BOX, k % 2 ? wood : wood2, [0, 0.09 + k * 0.012, z], [0, (k - 1.5) * 0.06, 0], [2.0, 0.08, 0.3])),
      P('matte', BOX, wood2, [0, 0.16, 0], [0, 0.75, 0], [2.1, 0.08, 0.22]),
      P('matte', BOX, wood2, [0, 0.17, 0], [0, -0.75, 0], [2.1, 0.08, 0.22]),
      P('metal', CYL, 0x8a7a64, [0, 0.22, 0], [0, 0, 0], [0.12, 0.04, 0.12]),
    ]);
    scene.add(seal);
    portalObjs.push({ well: shaft.userData.well, seal });
  });
  // the quest board: leaf notes and paper scraps pinned to a frame against the wall behind the scout
  const Q = HOME.scout, notes = [
    P('matte', BOX, wood2, [-1.15, 1.2, 0], [0, 0, 0], [0.12, 2.4, 0.12]), P('matte', BOX, wood2, [1.15, 1.2, 0], [0, 0, 0], [0.12, 2.4, 0.12]),
    P('matte', BOX, wood, [0, 1.75, 0], [0, 0, 0], [2.3, 1.25, 0.06]), P('matte', BOX, wood2, [0, 2.42, 0.02], [0, 0, 0], [2.5, 0.12, 0.12]),
    P('matte', BOX, plank, [0, 2.65, 0.03], [0, 0, 0], [1.2, 0.3, 0.05]),
  ];
  [[-0.7, 1.95, 0.1, 0xf0e4c8], [-0.15, 2.05, -0.08, 0x6a9a3a], [0.45, 1.9, 0.12, 0xe8d8b0], [-0.45, 1.45, -0.1, 0x8aba4a], [0.25, 1.42, 0.06, 0xf0e4c8], [0.8, 1.5, -0.12, 0x5a8a2a]].forEach(([x, y, rz, col]) => {
    const leaf = col !== 0xf0e4c8 && col !== 0xe8d8b0;
    notes.push(leaf ? P('cloth', SPH, col, [x, y, 0.05], [0, 0, rz + 0.6], [0.2, 0.3, 0.015]) : P('cloth', BOX, col, [x, y, 0.045], [0, 0, rz], [0.36, 0.42, 0.01]));
    notes.push(P('metal', SPHlo, 0xc83a2a, [x, y + 0.14, 0.07], [0, 0, 0], 0.03));
  });
  for (const k of [-1, 0, 1]) notes.push(P('glow', OCTA, hdr(0xffd36a, 1.3), [k * 0.2, 2.65, 0.07], [0, 0, 0], [0.06, 0.08, 0.02]));
  add(Q.x, Q.z - 0.85, notes);
}
// stations you can use in the anthill, and floating name labels over them
const STATIONS = [
  { key: 'shop', name: 'Shop', verb: 'Trade', x: HOME.shop.x, z: HOME.shop.z, r: 2.4, label: V3(HOME.shop.x, 3.3, HOME.merchant.z) },
  { key: 'records', name: 'Records', verb: 'Read', x: HOME.records.x, z: HOME.records.z, r: 2.3, label: V3(HOME.records.x - 0.3, 3.2, HOME.records.z) },
  { key: 'bed', name: 'Bed', verb: 'Sleep', x: HOME.bed.x, z: HOME.bed.z, r: 2.6, label: V3(HOME.bed.x, 1.7, HOME.bed.z) },
  { key: 'quests', name: 'Quests', verb: 'Quests', x: HOME.scout.x, z: HOME.scout.z + 0.4, r: 2.3, label: V3(HOME.scout.x, 3.25, HOME.scout.z - 0.6) },
  ...HOME.portals.map((p, i) => ({ key: 'portal', d: i, name: DUNGEONS[i].short, verb: 'Climb down', x: p.x, z: p.z, r: 2.2, label: V3(p.x, 3.55, p.z) })),
];
// a ring under the hero, to find them in a crowd
const heroRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.6, 40), new THREE.MeshBasicMaterial({ color: hdr(0xffd36a, 1.2), transparent: true, opacity: 0.55, depthWrite: false }));
heroRing.rotation.x = -Math.PI / 2; heroRing.position.y = 0.045; heroRing.visible = false; scene.add(heroRing);
const blastRing = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), new THREE.ShaderMaterial({
  uniforms: { uR: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color(0.6, 0.85, 1.0) } },
  vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 14.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uR, uA; uniform vec3 uC; varying vec2 vP;
    void main() {
      float d = length(vP), x = (d - uR) * 18.0;
      float a = (exp(-x * x) + smoothstep(uR - 0.35, uR, d) * step(d, uR) * 0.22) * uA * step(d, 1.0);
      gl_FragColor = vec4(uC * 2.2 * a, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
}));
blastRing.rotation.x = -Math.PI / 2; blastRing.position.y = 0.25; blastRing.visible = false; blastRing.renderOrder = 2; scene.add(blastRing);
// smaller coloured shock rings for the skill-tree abilities
const skillRings = [0, 1, 2].map(() => {
  const m = new THREE.Mesh(blastRing.geometry, blastRing.material.clone());
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; m.userData.t = 1; scene.add(m); return m;
});
function ringFX(x, z, r, color, dur = 0.45) {
  const m = skillRings.find((o) => !o.visible) || skillRings.reduce((o, q) => (q.userData.t > o.userData.t ? q : o));
  m.position.set(x, 0.22, z); m.scale.set(r / 14, r / 14, 1); m.visible = true;
  m.material.uniforms.uC.value.set(color); Object.assign(m.userData, { t: 0, dur });
}
// the Carapace ability: a shimmering shell around the hero
const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 20), new THREE.ShaderMaterial({
  uniforms: { uA: { value: 1 }, uHit: { value: 0 }, uC: { value: new THREE.Color(0x4da6ff) } },
  vertexShader: 'varying vec3 vN; void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uA, uHit; uniform vec3 uC; varying vec3 vN;
    void main() {
      float f = pow(1.0 - abs(normalize(vN).z), 3.0);
      gl_FragColor = vec4(mix(uC, vec3(1.0, 0.95, 0.8), uHit * 0.7) * (0.03 + f * 1.6 + uHit * 0.12) * uA, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
bubble.visible = false; bubble.renderOrder = 3; scene.add(bubble);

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
  sleep() { [659, 523, 440, 392, 330].forEach((f, i) => tone('sine', f, f, 0.6, 0.06, i * 0.28)); },
  buy() { tone('square', 988, 988, 0.06, 0.05); tone('square', 1319, 1319, 0.12, 0.05, 0.06); tone('triangle', 1760, 1760, 0.2, 0.04, 0.14); },
  page() { hiss(0.18, 0.18, 2600, 1200, 1.5); },
  levelup() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone('triangle', f, f, 0.5, 0.09, i * 0.07)); tone('sine', 262, 523, 0.8, 0.08); },
  learn() { tone('sine', 660, 990, 0.2, 0.07); tone('triangle', 990, 1320, 0.3, 0.05, 0.1); },
  tremor() { hiss(0.7, 0.55, 500, 50, 0.6, 'lowpass'); tone('sine', 70, 28, 0.7, 0.4); tone('square', 110, 40, 0.25, 0.06); },
  cry() { tone('sawtooth', 180, 260, 0.45, 0.09); tone('sawtooth', 240, 330, 0.45, 0.07, 0.05); hiss(0.4, 0.2, 900, 1800, 1); },
  shield() { tone('sine', 400, 900, 0.35, 0.08); tone('triangle', 800, 1600, 0.4, 0.04, 0.05); hiss(0.3, 0.1, 5000, 2500, 4); },
  shieldHit() { tone('triangle', 1200, 700, 0.12, 0.06); },
  shieldBreak() { hiss(0.3, 0.3, 4000, 800, 2); tone('triangle', 900, 300, 0.25, 0.07); },
  mend() { [392, 494, 587, 784].forEach((f, i) => tone('sine', f, f * 1.01, 0.6, 0.05, i * 0.09)); },
  scuttle() { hiss(0.18, 0.3, 1800, 600, 1.5); for (let i = 0; i < 4; i++) tone('square', 600, 500, 0.02, 0.025, i * 0.035); },
  lure() { tone('sine', 300, 700, 0.25, 0.08); hiss(0.25, 0.12, 2400, 1200, 3, 'bandpass', 0.05); },
  throwAxe() { hiss(0.35, 0.3, 700, 1800, 1.2); tone('triangle', 220, 140, 0.2, 0.06); },
  bigshot() { tone('triangle', 420, 120, 0.16, 0.2); hiss(0.14, 0.22, 2600, 900, 2.5); },
  jump() { hiss(0.3, 0.25, 400, 1400, 1); tone('sine', 180, 360, 0.25, 0.06); },
  nova() { [1568, 1976, 2349, 3136].forEach((f, i) => tone('sine', f, f * 0.98, 0.5, 0.035, i * 0.04)); hiss(0.5, 0.25, 6000, 3000, 2); },
  meteor() { tone('sine', 1400, 300, 0.8, 0.05); hiss(0.8, 0.15, 3000, 600, 1.5); },
  boom() { hiss(1.0, 0.6, 900, 50, 0.6, 'lowpass'); tone('sine', 80, 25, 0.9, 0.45); tone('sawtooth', 120, 40, 0.4, 0.06); },
  blink() { tone('sine', 1800, 600, 0.18, 0.06); tone('sine', 600, 1800, 0.18, 0.05, 0.12); },
  smoke() { hiss(0.9, 0.4, 1200, 300, 0.7, 'lowpass'); tone('sine', 200, 90, 0.3, 0.05); },
  rage() { tone('sawtooth', 110, 70, 0.55, 0.12); tone('sawtooth', 165, 95, 0.5, 0.07, 0.04); hiss(0.4, 0.25, 600, 300, 1); },
  banner() { tone('triangle', 523, 523, 0.15, 0.07); tone('triangle', 784, 784, 0.3, 0.07, 0.12); hiss(0.2, 0.12, 1200, 600, 2); },
  mirror() { [880, 1109, 1319].forEach((f, i) => tone('sine', f, f * 1.02, 0.4, 0.04, i * 0.05)); },
  pop() { hiss(0.5, 0.45, 1600, 120, 0.8, 'lowpass'); tone('sine', 520, 90, 0.4, 0.14); },
  roar() { tone('sawtooth', 90, 55, 0.9, 0.16); tone('sawtooth', 135, 70, 0.8, 0.08, 0.05); hiss(0.9, 0.35, 500, 200, 0.8, 'lowpass'); },
  thud() { hiss(0.35, 0.45, 400, 60, 0.7, 'lowpass'); tone('sine', 90, 35, 0.3, 0.3); },
  curl() { tone('triangle', 500, 900, 0.1, 0.06); hiss(0.1, 0.15, 3000, 1500, 3); },
  roll() { hiss(0.7, 0.25, 300, 150, 0.8, 'lowpass'); tone('triangle', 120, 90, 0.6, 0.06); },
  pounce() { hiss(0.2, 0.3, 1200, 3000, 1.5); tone('triangle', 300, 600, 0.15, 0.06); },
  drink() { tone('sine', 520, 300, 0.25, 0.06); hiss(0.2, 0.1, 1500, 600, 2); },
  tick() { tone('square', 1500, 1500, 0.03, 0.03); },
  burst() { hiss(0.5, 0.5, 2000, 200, 0.8, 'lowpass'); tone('sine', 320, 60, 0.35, 0.16); },
  dig() { hiss(0.5, 0.3, 700, 200, 0.8, 'lowpass'); },
  erupt() { hiss(0.4, 0.5, 900, 120, 0.7, 'lowpass'); tone('sawtooth', 160, 60, 0.3, 0.08); },
  snort() { hiss(0.4, 0.35, 900, 300, 1); tone('sawtooth', 70, 50, 0.35, 0.08); },
  dive() { tone('sawtooth', 300, 900, 0.4, 0.06); hiss(0.4, 0.2, 2000, 5000, 2); },
  sting() { for (let i = 0; i < 3; i++) tone('triangle', 900, 1600, 0.08, 0.05, i * 0.05); },
  brood() { for (let i = 0; i < 4; i++) hiss(0.12, 0.2, 500, 300, 2, 'bandpass', i * 0.12); tone('sine', 140, 100, 0.6, 0.08); },
  scald() { hiss(1.0, 0.45, 3000, 600, 0.8); tone('sine', 200, 600, 0.8, 0.05); },
  bossDown() { tone('sawtooth', 140, 30, 1.4, 0.14); hiss(1.4, 0.5, 1200, 60, 0.6, 'lowpass'); [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone('triangle', f, f, 0.5, 0.09, 0.6 + i * 0.1)); },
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
  hud: $('hud'), hp: $('hud-hp-num'), hpBar: $('hud-hp-bar'), gold: $('hud-gold'), shop: $('shop'), records: $('records'), use: $('use-btn'), labels: $('labels'), fade: $('fade'), keys: $('hud-keys'), potions: $('hud-potions'),
  menuBtn: $('menu-btn'), menuBadge: $('menu-badge'), menu: $('menu'), inv: $('inv'), special: $('special-btn'), specialName: $('special-name'), specialTime: $('special-time'), tSpecial: $('t-special'), name: $('hud-name'), portrait: $('hud-portrait'), msg: $('msg'), popups: $('popups'), lowhp: $('lowhp'), hint: $('controls-hint'),
  select: $('select'), pause: $('pause'), over: $('over'), win: $('win'), touch: $('touch'), loading: $('loading'),
  skills: $('skills'), portal: $('portal'), quests: $('quests'), quest: $('quest-track'), level: $('hud-level'), xpBar: $('hud-xp-bar'), xp: $('hud-xp'),
  boss: $('boss-bar'), bossName: $('boss-name'), bossHp: $('boss-hp'),
};
const abBtns = [0, 1].map((i) => ({ hud: $(`skill-btn-${i}`), touch: $(`t-skill${i}`), time: $(`skill-btn-${i}`).querySelector('.sk-time') }));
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
  ? 'Drag the stick to move &middot; <b>Attack</b> to strike &middot; <b>Special</b> for your hero&rsquo;s power move &middot; <b>Potion</b> blasts every insect nearby &middot; the small round buttons use your abilities &middot; the menu button opens your pack and skills'
  : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to move &middot; <kbd>Space</kbd> or click to attack &middot; <kbd>R</kbd> or <kbd>Shift</kbd> special &middot; <kbd>1</kbd><kbd>2</kbd> abilities &middot; <kbd>E</kbd> potion &middot; <kbd>I</kbd> pack and skills &middot; <kbd>Esc</kbd> pause';
$('select-hint').innerHTML = hintHTML;

// ---------------------------------------------------------------- game state
const state = { mode: 'loading', where: 'home', hero: 'barbarian', time: 0 };
const player = { spCd: 0, invuln: 0, dash: 0, spin: 0, x: 0, z: 0, face: Math.PI / 4, r: 0.42, hp: 800, score: 0, keys: 0, potions: 0, gold: 0, cd: 0, hurtCd: 0, kills: 0, nests: 0, aimX: 0, aimZ: 0, lowWarned: false, tile: -1 };
let enemies = [], nests = [], items = [], shots = [], doors = [];
const flow = new Int16Array(MW * MH);
const dynRoot = new THREE.Group(); scene.add(dynRoot);
// doors (built with each dungeon, reset per run)
const doorMat = seeThrough(new THREE.MeshStandardMaterial({ color: 0x6a4222, roughness: 0.75 }), { shade: false });
const doorIron = seeThrough(new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.75, roughness: 0.45 }), { shade: false });
const doorGold = new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.3 });
function buildDoors() {
  doors = [];
  const seen = new Set();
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
      for (const by of [0.45, 1.25, 2.05]) { const b = new THREE.Mesh(new THREE.BoxGeometry(T + 0.02, 0.12, 0.38), doorIron); b.position.y = by; g.add(b); }
      for (const bx of [-0.62, 0, 0.62]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.3, 0.36), doorIron); b.position.set(bx + 0.33, 1.2, 0); g.add(b); }
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.42), doorGold); lock.position.set(0, 1.15, 0); g.add(lock);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      dunRoot.add(g); meshes.push(g);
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
// ---- which dungeon is loaded, and how hard this trip is
// A dungeon is loaded into rows 0-25 when you climb down to it, and its walls, props and doors are rebuilt.
let curDun = -1, exitShaft = null, exitSeal = null;
function makeSeal([c, r], parent) { // the guardian's seal over the exit: a lid of resin with a beating red rune
  const g = new THREE.Group(); g.position.set(c * T, 0, r * T);
  kit(g, [P('matte', CYL, 0x3a2418, [0, 0.06, 0], [0, 0, 0], [0.95, 0.1, 0.95]), P('gloss', CYL, 0x6a2a14, [0, 0.12, 0], [0, 0, 0], [0.74, 0.04, 0.74])]);
  const rune = new THREE.Group(); g.add(rune);
  const red = hdr(0xff3a1a, 2.2);
  kit(rune, [P('glow', torus(0.58, 0.035, TAU, 6, 40), red, [0, 0.15, 0], [Math.PI / 2, 0, 0]), P('glow', BOX, red, [0, 0.15, 0], [0, 0.785, 0], [0.7, 0.02, 0.06]), P('glow', BOX, red, [0, 0.15, 0], [0, -0.785, 0], [0.7, 0.02, 0.06]), P('glow', torus(0.2, 0.03, TAU, 6, 24), red, [0, 0.15, 0], [Math.PI / 2, 0, 0])], false);
  g.userData.rune = rune;
  parent.add(g);
  return g;
}
const bossAlive = () => !!(run.boss && run.boss.alive);
function loadDungeon(i) {
  if (i === curDun) return;
  curDun = i;
  const D = DUNGEONS[i], th = THEMES[D.key];
  for (let r = 0; r < DUN_ROWS; r++) MAP[r] = D.map[r];
  parseDungeon();
  for (const o of [...dunRoot.children]) { dunRoot.remove(o); disposeTree(o); }
  const keepSeed = seed; seed = 4242 + i * 977; // the same dressing every visit
  buildWalls(th); buildProps(th); buildDoors();
  dunTorches.length = 0; buildTorches(torchTiles, dunRoot, dunTorches);
  exitShaft = makeShaft(exitTile, th.stones, dunRoot); exitSeal = makeSeal(exitTile, dunRoot);
  seed = keepSeed;
  torches = [...homeTorches, ...dunTorches];
  torchOrder.length = 0; torches.forEach((_, k) => torchOrder.push(k));
  drawAO();
}
// Stars make insects tougher, quicker and harder-hitting, and raise the gold, experience and loot.
const STAR = { hp: [1, 1.4, 1.9, 2.5, 3.2], dmg: [1, 1.25, 1.55, 1.9, 2.3], speed: [1, 1.04, 1.08, 1.12, 1.16], nest: [1, 0.9, 0.8, 0.72, 0.65], reward: [1, 1.3, 1.6, 2, 2.5] };
const MAX_STARS = 5;
const run = { d: 0, stars: 1, reward: 1, foes: FOES, nestHp: 90, nestEvery: 1, qp: 0, qDone: false, larva: false, bonus: 0, news: [] };
function setRun(d, stars) {
  const k = stars - 1;
  Object.assign(run, { d, stars, reward: STAR.reward[k], nestHp: Math.round(90 * STAR.hp[k]), nestEvery: STAR.nest[k], qp: 0, qDone: false, larva: false, bonus: 0, news: [], boss: null });
  run.foes = Object.fromEntries(Object.entries(FOES).map(([t, f]) => [t, { ...f, hp: Math.round(f.hp * STAR.hp[k]), dmg: Math.round(f.dmg * STAR.dmg[k]), speed: f.speed * STAR.speed[k], score: Math.round(f.score * run.reward) }]));
}
const starStr = (n, of = 0) => '★'.repeat(n) + '☆'.repeat(Math.max(0, of - n));
function buildLevel() {
  clearLevel(); resetDoors();
  for (const [c, r, ch] of spawnList) {
    const x = c * T, z = r * T;
    if (NESTS[ch]) {
      solid[ti(c, r)] = 4;
      const obj = NEST_BUILD[ch](); obj.position.set(x, 0, z); obj.rotation.y = srand() * TAU; dynRoot.add(obj);
      const meshes = []; obj.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; meshes.push(o); } });
      const every = NESTS[ch].every * run.nestEvery, hp = Math.round(run.nestHp * (NESTS[ch].hpMul || 1));
      nests.push({ ch, def: NESTS[ch], obj, meshes, c, r, x, z, hp, max: hp, step: hp / 3, every, score: Math.round(NESTS[ch].score * run.reward), level: 3, timer: rand(0.5, every), flash: 0, alive: true, hitT: 0 });
    } else if (FOE_AT[ch]) spawnEnemy(FOE_AT[ch], x, z);
    else if (ch === 'Y') { // the guardian sleeps by the exit until the hero comes close
      const b = spawnEnemy(DUNGEONS[run.d].boss, x, z); b.asleep = true; b.face = Math.atan2(exitTile[0] * T - x, exitTile[1] * T - z) + Math.PI; b.obj.rotation.y = b.face; run.boss = b;
    } else addItem(ch, x, z);
  }
  if (save.quest?.kind === 'rescue') { // a lost larva waits somewhere deep in the dungeon
    const [c, r] = farTile(); addItem('L', c * T, r * T);
  }
}
function addItem(ch, x, z) {
  const { obj, spin } = buildItem(ch); obj.position.set(x, 0, z); obj.rotation.y = srand() * TAU; dynRoot.add(obj);
  items.push({ ch, obj, spin, x, z, taken: false, t: srand() * 6 });
}
function farTile() { // a plain floor tile among the furthest from the start, walking through doors
  const dist = new Int16Array(MW * DUN_ROWS).fill(-1), q = [];
  const s = ti(toTile(runStart.x), toTile(runStart.z)); dist[s] = 0; q.push(s);
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % MW, r = (i / MW) | 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr; if (nc < 1 || nr < 1 || nc >= MW - 1 || nr >= DUN_ROWS - 1) continue;
      const ni = ti(nc, nr), sv = solid[ni]; if (dist[ni] >= 0 || sv === 1 || sv === 3 || sv === 4) continue;
      dist[ni] = dist[i] + 1; q.push(ni);
    }
  }
  const taken = new Set(spawnList.map(([c, r]) => ti(c, r)));
  const opts = q.filter((i) => MAP[(i / MW) | 0][i % MW] === '.' && !taken.has(i) && solid[i] === 0).sort((a, b) => dist[b] - dist[a]);
  const i = opts[(Math.random() * Math.max(1, Math.floor(opts.length * 0.2))) | 0];
  return [i % MW, (i / MW) | 0];
}
function spawnEnemy(type, x, z) {
  const def = run.foes[type], { obj, meshes } = cloneFoe(type);
  obj.position.set(x, 0, z); dynRoot.add(obj);
  const e = { type, def, obj, meshes, x, z, vx: 0, vz: 0, r: def.r, hp: def.hp, maxHp: def.hp, face: rand(0, TAU), cd: rand(0.2, 1), ph: rand(0, 10), flash: 0, alive: true, spawnT: 0, charge: 0, wobble: rand(0, TAU), mode: null, st: 0, dmgMul: 1, hop: 0, bob: 0, lift: 0 };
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
  if (e.target instanceof HTMLSelectElement && e.code !== 'Escape') return; // letters pick options there, not game shortcuts
  const m = state.mode, onButton = e.target instanceof HTMLButtonElement;
  if (m === 'play' || m === 'home') {
    if (MOVE_KEYS[e.code] || (e.code === 'Space' && !onButton)) e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pauseGame(); return; }
    if ((e.code === 'KeyI' || e.code === 'KeyB') && !e.repeat) { e.preventDefault(); openMenu('inv'); return; }
    if (m === 'play') {
      if ((e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'KeyK') && !e.repeat) usePotion();
      if ((e.code === 'KeyR' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') && !e.repeat) { e.preventDefault(); player.spQueued = true; }
      if ((e.code === 'Digit1' || e.code === 'Numpad1') && !e.repeat) useAbility(0);
      if ((e.code === 'Digit2' || e.code === 'Numpad2') && !e.repeat) useAbility(1);
    } else if ((e.code === 'KeyE' || (e.code === 'Enter' && !onButton)) && !e.repeat) player.useQueued = true;
    if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomBy(-1.5);
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomBy(1.5);
  } else if (m === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resumeGame(); return; }
  else if (m === 'menu' && (e.code === 'Escape' || e.code === 'KeyI' || e.code === 'KeyB') && !e.repeat) { e.preventDefault(); closeMenu(); return; }
  else if (m === 'shop' && e.code === 'Escape') { e.preventDefault(); closeShop(); return; }
  else if (m === 'records' && e.code === 'Escape') { e.preventDefault(); closeRecords(); return; }
  else if (m === 'portal' && e.code === 'Escape') { e.preventDefault(); closePortal(); return; }
  else if (m === 'quests' && e.code === 'Escape') { e.preventDefault(); closeQuests(); return; }
  else if (m === 'select' && e.code === 'Escape' && selFocus) { e.preventDefault(); setFocus(false); return; }
  if (e.code === 'KeyM' && !e.repeat && state.mode !== 'select') setMuted(!muted);
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); input.mouseFire = false; if (state.mode === 'play') pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'play') pauseGame(); });
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) pauseGame(); });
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
canvas.addEventListener('wheel', (e) => { if (state.mode === 'play' || state.mode === 'home') { e.preventDefault(); zoomBy(Math.sign(e.deltaY) * 1.2); } }, { passive: false });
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
  for (const i of [0, 1]) $(`t-skill${i}`).addEventListener('pointerdown', () => { initAudio(); useAbility(i); });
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
    if (p.buttons[8]?.pressed) { if (!p._inv) { if (state.mode === 'play' || state.mode === 'home') openMenu('inv'); else if (state.mode === 'menu') closeMenu(); } p._inv = true; } else p._inv = false;
    if (p.buttons[3]?.pressed || p.buttons[6]?.pressed) { if (!p._special) player.spQueued = true; p._special = true; } else p._special = false;
    if (p.buttons[1]?.pressed || p.buttons[2]?.pressed) { if (!p._potion) usePotion(); p._potion = true; } else p._potion = false;
    for (const i of [0, 1]) { if (p.buttons[4 + i]?.pressed) { if (!p['_ab' + i]) { if (state.mode === 'menu') showTab(i ? 'skills' : 'inv', true); else useAbility(i); } p['_ab' + i] = true; } else p['_ab' + i] = false; }
    const st = p.buttons[9]?.pressed; if (st && !padPause) { if (state.mode === 'play' || state.mode === 'home') pauseGame(); else if (state.mode === 'paused') resumeGame(); } padPause = st;
    if (p.buttons[1]?.pressed && ['shop', 'records', 'menu', 'portal', 'quests'].includes(state.mode)) ({ shop: closeShop, menu: closeMenu, records: closeRecords, portal: closePortal, quests: closeQuests })[state.mode]();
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
  view.target.lerp(g.target, instant ? 1 : damp(state.mode === 'play' || state.mode === 'home' ? 7 : 3.5, dt));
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
  sizeComposer();
  if (state.mode === 'select') setSelectView();
  applyFrustum();
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- hero selection
const lineupPos = (i) => ({ x: LINEUP.x + SCREEN_RIGHT.x * (i - 1.5) * 1.6, z: LINEUP.z + SCREEN_RIGHT.z * (i - 1.5) * 1.6 });
const FACE_CAM = Math.atan2(CAM_DIR.x, CAM_DIR.z);
let selFocus = false; // a chosen card zooms the camera onto that hero alone and shows their card large
function setFocus(on) {
  selFocus = on; ui.select.classList.toggle('is-focused', on);
  HERO_KEYS.forEach((k) => { heroes[k].root.visible = !on || k === state.hero; });
  setSelectView();
}
function setSelectView() { // fit the line-up into the gap between the title and the hero cards
  const H = innerHeight, W = innerWidth, a = W / H;
  const bottom = $('select-form').getBoundingClientRect().top;
  if (selFocus) { // frame the chosen hero in the space the large card leaves free
    const top = 64, band = Math.max(H * 0.25, bottom - top - 8);
    const h = Math.max(2.75 / (band / H), 1.8 / a), halfW = h / 2 * a; // the hero stands about 2.35 units tall on screen
    const panel = document.querySelector('.hero-detail'), side = getComputedStyle(panel).position === 'absolute';
    const cx = side ? (panel.getBoundingClientRect().right + W) / 2 / W : 0.5;
    const p = lineupPos(HERO_KEYS.indexOf(state.hero)), off = (cx - 0.5) * 2 * halfW;
    view.goal.h = h; view.goal.minHalfW = 0; view.goal.shift = clamp(1 - 2 * (top + band / 2) / H, -0.6, 0.8);
    view.goal.target.set(p.x + CAM_DIR.x * 0.45 - SCREEN_RIGHT.x * off, 1.0, p.z + CAM_DIR.z * 0.45 - SCREEN_RIGHT.z * off);
    return;
  }
  const top = document.querySelector('.title-block').getBoundingClientRect().bottom;
  const band = Math.max(H * 0.22, bottom - top - 12);
  const h = Math.max(1.55 / (band * 0.82 / H), 7.0 / a, 3.8);
  const mid = (top + Math.max(top + band, bottom)) / 2 / H;
  view.goal.h = h; view.goal.minHalfW = 0; view.goal.shift = clamp(1 - 2 * mid, -0.6, 0.8) + 0.05;
  view.goal.target.set(LINEUP.x, 0.85, LINEUP.z);
}
function showSelect() {
  flushGfx();
  state.mode = 'select'; setWhere('home'); hideNear();
  HERO_KEYS.forEach((k, i) => {
    const R = heroes[k], p = lineupPos(i);
    R.root.visible = true; R.root.position.set(p.x, 0, p.z); R.root.rotation.y = FACE_CAM; R.move = 0; R.atk = 0;
    R.meshes.forEach((m) => { m.material = m.userData.mat; });
  });
  heroRing.visible = false; cutU.uCutOn.value = 0;
  for (const el of [ui.hud, ui.pause, ui.over, ui.win, ui.touch, ui.hint, ui.menu, ui.shop, ui.records, ui.portal, ui.quests]) el.hidden = true;
  document.querySelectorAll('.hero-card').forEach((c) => { // each hero's level on their card
    const k = c.querySelector('input').value, n = c.querySelector('.hero-name');
    let lv = n.querySelector('.hero-lv'); if (!lv) { lv = document.createElement('span'); lv.className = 'hero-lv'; n.append(' ', lv); }
    lv.textContent = `Lv ${levelOf(prog(k).xp).level}`;
  });
  ui.lowhp.classList.remove('on');
  selFocus = false; ui.select.classList.remove('is-focused');
  ui.select.hidden = false; setSelectView();
  const checked = document.querySelector('input[name=hero]:checked');
  chooseHero(checked.value, false);
  checked.focus({ preventScroll: true });
}
function chooseHero(k, sound = true) {
  state.hero = k;
  const radio = document.querySelector(`input[name=hero][value=${k}]`); if (!radio.checked) radio.checked = true;
  $('hero-blurb').textContent = HEROES[k].blurb; showStats(k);
  $('hero-feature-img').src = `hero-${k}-card.jpg`;
  $('hero-feature-name').innerHTML = `${esc(HEROES[k].name)} <span class="hero-lv">Lv ${levelOf(prog(k).xp).level}</span>`;
  $('start-btn').textContent = `Play as ${HEROES[k].name}`;
  heroes[k].flourish = 1; heroes[k].atk = 1;
  if (state.mode === 'select' && !ui.select.hidden) setSelectView();
  if (sound) { initAudio(); SFX.select(); }
}
document.querySelectorAll('input[name=hero]').forEach((r) => {
  r.addEventListener('click', () => { if (r.value === state.hero) setFocus(!selFocus); }); // the chosen card again toggles the close-up
  r.addEventListener('change', () => { chooseHero(r.value); setFocus(true); });
});
$('select-form').addEventListener('submit', (e) => { e.preventDefault(); initAudio(); loadHero(state.hero); writeSave(); enterHome('select'); });
$('select-form').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'hero') { e.preventDefault(); $('select-form').requestSubmit(); } });
function heroAt(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(HERO_KEYS.filter((k) => heroes[k].root.visible).map((k) => heroes[k].root), true)[0];
  return hit ? hit.object.userData.hero || null : null;
}
function pickHero(ev) {
  const k = heroAt(ev);
  if (k) { chooseHero(k); setFocus(true); document.querySelector(`input[name=hero][value=${k}]`).focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- game flow
// The anthill is home: you choose a hero there, shop, sleep and read the records, then climb down
// the shaft to the dungeon. A run ends back in the anthill whether you escape, flee or fall.
function setWhere(w) {
  state.where = w; document.body.dataset.where = w;
  $('t-fire').textContent = w === 'home' ? 'Use' : 'Attack';
  if (w !== 'home') exitLight.position.set(exitTile[0] * T, 1.2, exitTile[1] * T); // at home it follows the nearest open shaft
  exitLight.color.set(0x5cffc6);
  // each dungeon has its own light; the anthill keeps the first one's
  const th = THEMES[w === 'home' ? 'garden' : DUNGEONS[curDun].key];
  hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
  moon.color.set(th.moon[0]); moon.intensity = th.moon[1];
  for (const l of torchLights) l.color.set(th.torch);
}
function heroHud() { const def = HEROES[state.hero]; ui.portrait.src = def.img; ui.name.textContent = def.name; }
function showHint(html) {
  ui.hint.innerHTML = html; ui.hint.hidden = false; ui.hint.classList.remove('fade');
  clearTimeout(showHint.t); showHint.t = setTimeout(() => ui.hint.classList.add('fade'), 9000);
}
function placeIdleHeroes() { // heroes you are not playing wait on the mat in the middle of the anthill
  HERO_KEYS.forEach((h, i) => {
    const R = heroes[h];
    R.root.visible = true; R.atk = 0;
    if (h === state.hero) return;
    const q = lineupPos(i); R.root.position.set(q.x, 0, q.z); R.root.rotation.y = FACE_CAM; R.move = 0;
    R.meshes.forEach((m) => { m.material = m.userData.mat; flashing.delete(m); });
  });
}
function clearLevel() {
  for (const o of [...dynRoot.children]) dynRoot.remove(o);
  for (const b of boltLines) { b.line.geometry.dispose(); b.line.material.dispose(); }
  decoy = null; zones = [];
  for (const h of hazards) h.obj.material.dispose();
  enemies = []; nests = []; items = []; shots = []; loot = []; hazards = []; strikes = []; boltLines.length = 0;
  for (const g of warns) g.visible = false;
  ui.boss.hidden = true; document.body.classList.remove('boss-on');
  glowFX.clear(); dustFX.clear();
}
const homeHint = IS_TOUCH
  ? 'Drag the stick to move &middot; <b>Use</b> at the shop, bed, records, quest board or a shaft &middot; the menu button opens your pack and skills &middot; each shaft leads to a different dungeon'
  : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows to move &middot; <kbd>E</kbd> to use the shop, bed, records, quest board or a shaft &middot; <kbd>I</kbd> pack and skills &middot; each shaft leads to a different dungeon &middot; <kbd>Esc</kbd> pause';
let homeUse = true; // the use button must be let go before it works again
function enterHome(how) { // how: select, won, dead or fled
  const k = state.hero, idx = HERO_KEYS.indexOf(k);
  clearLevel(); setWhere('home'); refreshPortals();
  player.hp = save.hp[k] ?? BED_HP;
  let x, z, face;
  if (how === 'select') { const q = lineupPos(idx); x = q.x + CAM_DIR.x * 0.45; z = q.z + CAM_DIR.z * 0.45; face = FACE_CAM; }
  else if (how === 'dead') { x = HOME.bed.x + 2.5; z = HOME.bed.z + 0.2; face = Math.PI / 2; }
  else { const p = HOME.portals[run.d]; x = p.x + 0.4; z = p.z + 2.2; face = 0.3; } // back up the shaft you went down
  Object.assign(player, { x, z, face, vx: 0, vz: 0, cd: 0, keys: 0, spCd: 0, spMax: 1, spQueued: false, useQueued: false, invuln: 0, dash: 0, spin: 0, dmgPop: 0, lowWarned: false, tile: -1, webbed: 0 });
  placeIdleHeroes(); resetAbilities();
  const R = heroes[k]; R.root.position.set(x, 0, z); R.root.rotation.y = face; R.atk = 0;
  state.mode = 'home'; homeUse = true; near = null;
  view.goal.h = view.zoom; view.goal.shift = 0; view.goal.minHalfW = IS_TOUCH ? 5.6 : 7; view.goal.target.set(x, 0.9, z);
  if (how !== 'select') updateCamera(0, true);
  heroRing.visible = true; cutU.uCutOn.value = 1;
  for (const el of [ui.select, ui.pause, ui.over, ui.win, ui.menu, ui.shop, ui.records, ui.portal, ui.quests]) el.hidden = true;
  ui.hud.hidden = false; ui.touch.hidden = !IS_TOUCH; ui.lowhp.classList.remove('on');
  heroHud(); showHint(homeHint); refreshHud(true);
  canvas.focus({ preventScroll: true });
  const still = save.quest && how !== 'select' && how !== 'won' ? ' Your quest still stands.' : '';
  if (how === 'select') say(save.rec.runs ? `Home again, ${HEROES[k].name}.` : 'Welcome to the anthill. Visit the shop, take a quest from the scout, then climb down the first shaft.', 4600);
  else if (how === 'dead') say(`The colony carried you home. Sleep in your bed to recover.${still}`, 4200);
  else if (how === 'fled') say(`You made it home. The shop has new stock.${still}`, 3600);
  else say('Home with your treasure. The shop and the quest board have something new.', 3400);
}
function enterDungeon(d, stars) {
  const k = state.hero, def = HEROES[k], D = DUNGEONS[d];
  loadDungeon(d); setRun(d, stars); save.dun.last = d;
  buildLevel(); setWhere('dungeon');
  Object.assign(player, { x: runStart.x, z: runStart.z, face: FACE_CAM, vx: 0, vz: 0, score: 0, keys: 0, gold: 0, banked: false, cd: 0.3, hurtCd: 0, kills: 0, nests: 0, lowWarned: false, tile: -1, slowMsg: 0, lockMsg: 0, dmgPop: 0, popT: 0, spCd: 0, spMax: 1, spQueued: false, useQueued: false, invuln: 0, dash: 0, dashHit: null, spin: 0, fullMsg: 0, lootFound: 0, xpRun: 0, webbed: 0, webMsg: 0 });
  HERO_KEYS.forEach((h) => { heroes[h].root.visible = h === k; });
  resetAbilities();
  const R = heroes[k]; R.root.position.set(player.x, 0, player.z); R.root.rotation.y = player.face; R.atk = 0;
  state.time = 0; state.mode = 'play'; save.rec.runs++; writeSave();
  view.goal.target.set(player.x, 0.9, player.z); updateCamera(0, true);
  burst(player.x, 0.4, player.z, 16, 0xb8a890, { glow: false, speed: 1.6, up: 1, grav: 0.5, size: 0.4, life: 0.9, alpha: 0.4, grow: 1.4 });
  heroRing.visible = true; cutU.uCutOn.value = 1;
  ui.hud.hidden = false; ui.touch.hidden = !IS_TOUCH; hideNear();
  showHint(hintHTML); computeFlow(); refreshHud(true);
  canvas.focus({ preventScroll: true });
  say(`${D.name}, ${stars} star${stars > 1 ? 's' : ''}. Find the keys, open the doors and beat ${FOES[D.boss].name} to unseal the exit. ${def.special.name} is ready.`, 4600);
}
function endRun(how) { // bank what the run earned; a fall loses the gold carried
  const k = state.hero, r = save.rec, dn = save.dun, d = run.d, D = DUNGEONS[d];
  r.kills += player.kills; r.nests += player.nests;
  run.news = []; run.bonus = 0;
  if (how === 'won') {
    const met = questMet(); // the gold quest counts what you found, before the escape bonus
    run.bonus = Math.round(ESCAPE_BONUS * run.reward); player.gold += run.bonus; gainXp(Math.round(ESCAPE_XP * run.reward));
    r.clears++; r.fastest = Math.max(1, r.fastest ? Math.min(r.fastest, state.time) : state.time);
    dn.clears[d]++; dn.best[d] = Math.max(dn.best[d], run.stars);
    if (stepOf(d, run.stars) === dn.step - 1 && dn.step < STEPS) { // escaped the newest unlock: open the next
      const nd = dn.step % DUNGEONS.length, ns = Math.floor(dn.step / DUNGEONS.length) + 1;
      dn.step++; syncDun(dn); dn.pick[nd] = ns;
      run.news.push(ns === 1 ? `The shaft down to ${DUNGEONS[nd].name} is open.` : `${DUNGEONS[nd].name} can now be taken on at ${ns} stars.`);
    }
    if (met) {
      const q = save.quest, g = Math.round(q.gold * run.reward), xp = Math.round(q.xp * run.reward);
      save.gold += g; r.gold += g; r.quests++; gainXp(xp); save.quest = null; run.questDone = q;
      run.news.unshift(`Quest complete: ${questTitle(q)}. The scout pays ${g} gold and ${xp} experience.`);
    }
  }
  if (how === 'dead') { r.deaths++; save.hp[k] = WAKE_HP; }
  else { save.gold += player.gold; r.gold += player.gold; save.hp[k] = Math.ceil(player.hp); }
  r.best = Math.max(r.best, player.score);
  save.board = null; // fresh quests after every trip down
  player.banked = true; restock(); writeSave(); refreshHud(true);
}
let fading = false;
function fadeTo(fn, ms = 380) { // a short black fade between places
  if (fading) return;
  flushGfx();
  fading = true; state.mode = 'busy'; keys.clear(); input.mouseFire = false; hideNear();
  ui.fade.classList.add('on');
  setTimeout(() => { fn(); applyHeavy(); ui.fade.classList.remove('on', 'sleep'); fading = false; }, REDUCED ? 0 : ms);
}
let pauseFrom = 'play';
function pauseGame() {
  if (state.mode !== 'play' && state.mode !== 'home') return;
  pauseFrom = state.mode; state.mode = 'paused'; ui.pause.hidden = false; keys.clear(); input.mouseFire = false;
  applyHeavy(); gfxLabel();
  $('pause-text').textContent = pauseFrom === 'play' ? 'Take a breather. The insects will wait.' : 'The colony is quiet. Nothing up here bites.';
  ui.pause.querySelector('[data-act=resume]').focus();
}
function resumeGame() {
  if (state.mode !== 'paused') return;
  flushGfx();
  state.mode = pauseFrom; ui.pause.hidden = true; homeUse = true; canvas.focus({ preventScroll: true });
}
function tally(el) {
  const t = Math.round(state.time), mm = Math.floor(t / 60), ss = String(t % 60).padStart(2, '0');
  el.innerHTML = [['Score', player.score], ['Gold found', player.gold], ['Insects defeated', player.kills], ['Experience', `+${player.xpRun || 0}`], ['Loot found', player.lootFound], ['Nests destroyed', `${player.nests} of ${nests.length}`], ['Guardian', run.boss ? (run.boss.alive ? 'Still standing' : 'Defeated') : '–'], ['Time', `${mm}:${ss}`]]
    .map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
function endGame(won) {
  state.mode = won ? 'won' : 'dead';
  ui.touch.hidden = true; ui.lowhp.classList.remove('on'); input.mouseFire = false; keys.clear(); bubble.visible = false;
  if (won) { player.score += Math.ceil(player.hp); SFX.win(); }
  else { SFX.die(); burst(player.x, 0.8, player.z, 40, 0xffd27a, { speed: 3, size: 0.2 }); heroes[state.hero].root.visible = false; }
  const lost = player.gold;
  endRun(won ? 'won' : 'dead');
  setTimeout(() => {
    const el = won ? ui.win : ui.over;
    tally($(won ? 'win-tally' : 'over-tally'));
    if (won) {
      $('win-title').textContent = `${DUNGEONS[run.d].short} cleared!`;
      $('win-text').textContent = `${HEROES[state.hero].name} beat ${FOES[DUNGEONS[run.d].boss].name} and escaped ${DUNGEONS[run.d].name} at ${run.stars} star${run.stars > 1 ? 's' : ''} with ${Math.ceil(player.hp)} health to spare (added to your score), and ${player.gold} gold for the colony, including a ${run.bonus} gold escape bonus.`;
      const notes = run.news.length ? run.news : ['The shop and the quest board restock after every trip.'];
      $('win-note').innerHTML = notes.map((t) => `<span>${esc(t)}</span>`).join('');
    }
    else $('over-text').textContent = lost ? `You dropped the ${lost} gold you were carrying. The colony will carry you home.` : 'The colony will carry you home.';
    el.hidden = false; el.querySelector('.btn--primary').focus();
  }, won ? 900 : 1400);
}
function fleeRun() {
  ui.pause.hidden = true;
  endRun('fled');
  fadeTo(() => enterHome('fled'));
}
document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
  initAudio();
  const act = b.dataset.act;
  if (act === 'resume') resumeGame();
  else if (act === 'home') { const how = state.mode === 'won' ? 'won' : 'dead'; ui.win.hidden = ui.over.hidden = true; fadeTo(() => enterHome(how)); }
  else if (act === 'flee') fleeRun();
  else if (act === 'heroes') { save.hp[state.hero] = Math.ceil(player.hp); writeSave(); showSelect(); }
}));
$('pause-btn').addEventListener('click', () => pauseGame());
$('menu-btn').addEventListener('click', () => { initAudio(); openMenu('inv'); });
$('special-btn').addEventListener('click', () => { initAudio(); player.spQueued = true; canvas.focus({ preventScroll: true }); });
abBtns.forEach((b, i) => b.hud.addEventListener('click', () => { // an empty slot opens the menu's Skills tab on that slot
  initAudio();
  if (prog().slots[i]) { useAbility(i); canvas.focus({ preventScroll: true }); } else openMenu('skills', { kind: 'slot', id: i });
}));
$('mute-btn').addEventListener('click', () => { initAudio(); setMuted(!muted); });
$('pause-mute').addEventListener('click', () => { initAudio(); setMuted(!muted); });
$('gfx-select').addEventListener('change', (e) => setGfxPref(e.target.value));

// ---------------------------------------------------------------- the anthill: walking about and using things
let near = null;
function hideNear() { near = null; ui.use.hidden = true; }
function updateHome(dt) {
  readInput();
  moveHero(dt, () => { // walk around the heroes waiting on the mat
    for (const k of HERO_KEYS) {
      if (k === state.hero) continue;
      const p = heroes[k].root.position, dx = player.x - p.x, dz = player.z - p.z, d = Math.hypot(dx, dz), min = player.r + 0.4;
      if (d < min && d > 1e-4) { player.x = p.x + (dx / d) * min; player.z = p.z + (dz / d) * min; }
    }
  });
  let best = null, bd = 1e9;
  for (const st of STATIONS) { if (!st.r) continue; const d = Math.hypot(st.x - player.x, st.z - player.z); if (d < st.r && d < bd) { bd = d; best = st; } }
  for (const k of HERO_KEYS) {
    if (k === state.hero) continue;
    const p = heroes[k].root.position, d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d < 1.45 && d < bd) { bd = d; best = HERO_ST[k]; }
  }
  if (best !== near) {
    near = best; ui.use.hidden = !near;
    if (near) ui.use.innerHTML = `${esc(near.key === 'portal' && !portalOpen(near.d) ? 'Look' : near.verb)}${IS_TOUCH ? '' : ' <kbd>E</kbd>'}`;
  }
  const use = input.fire || player.useQueued;
  player.useQueued = false;
  if (use && !homeUse && near) useStation(near);
  homeUse = use;
  refreshHud();
}
const HERO_ST = Object.fromEntries(HERO_KEYS.map((k) => [k, { key: 'hero', hero: k, verb: `Play as ${HEROES[k].name}` }]));
function useStation(st) {
  player.useQueued = false; keys.clear();
  if (st.key === 'shop') openShop();
  else if (st.key === 'records') openRecords();
  else if (st.key === 'bed') sleep();
  else if (st.key === 'hero') swapHero(st.hero);
  else if (st.key === 'quests') openQuests();
  else if (st.key === 'portal') openPortal(st.d);
}
$('use-btn').addEventListener('click', () => { initAudio(); if (state.mode === 'home' && near) useStation(near); });
function swapHero(k) {
  const old = state.hero, R = heroes[k], p = R.root.position.clone();
  save.hp[old] = Math.ceil(player.hp);
  loadHero(k); writeSave();
  player.x = p.x; player.z = p.z; player.face = R.root.rotation.y;
  placeIdleHeroes();
  const q = lineupPos(HERO_KEYS.indexOf(old));
  burst(q.x, 0.6, q.z, 14, 0xb8a890, { glow: false, speed: 1.4, up: 1, grav: 0.5, size: 0.32, life: 0.7, alpha: 0.35, grow: 1.2 });
  R.flourish = 1; R.atk = 1; heroHud(); hideNear(); refreshHud(true);
  SFX.select(); say(`You are now the ${HEROES[k].name}. ${HEROES[k].special.name} is your special.`, 3000);
}
function sleep() {
  state.mode = 'busy'; hideNear(); keys.clear();
  ui.fade.classList.add('on', 'sleep'); SFX.sleep();
  setTimeout(() => {
    player.hp = Math.max(player.hp, BED_HP); save.rec.nights++; save.hp[state.hero] = Math.ceil(player.hp); writeSave();
    player.x = HOME.bed.x + 2.5; player.z = HOME.bed.z + 0.2; player.face = Math.PI / 2;
    const R = heroes[state.hero]; R.root.position.set(player.x, 0, player.z); R.root.rotation.y = player.face;
    ui.fade.classList.remove('on', 'sleep');
    state.mode = 'home'; homeUse = true; refreshHud(true);
    say(`You wake rested. Health restored to ${Math.ceil(player.hp)}.`, 3000);
  }, REDUCED ? 700 : 1900);
}
function updateHomeUI() { // name labels over the stations and the use prompt, placed on screen
  const show = state.where === 'home' && (state.mode === 'home' || state.mode === 'busy');
  ui.labels.hidden = !show;
  if (!show) { ui.use.hidden = true; return; }
  const w = innerWidth, h = innerHeight;
  const put = (el, p, dy = 0) => { _v1.copy(p).project(camera); el.style.left = ((_v1.x * 0.5 + 0.5) * w) + 'px'; el.style.top = ((-_v1.y * 0.5 + 0.5) * h + dy) + 'px'; };
  STATIONS.forEach((st, i) => { const el = ui.labels.children[i]; put(el, st.label); el.classList.toggle('near', near === st); });
  if (near) put(ui.use, _v2.set(player.x, 2.3, player.z), -46);
}

// ---------------------------------------------------------------- HUD
const hudLast = {};
function refreshHud(force = false) {
  const hp = Math.max(0, Math.ceil(player.hp));
  if (force || hudLast.hp !== hp) { ui.hp.textContent = hp; ui.hpBar.style.transform = `scaleX(${clamp(hp / 800, 0, 1)})`; hudLast.hp = hp; }
  const ql = questLine();
  if (force || hudLast.quest !== ql) { ui.quest.hidden = !ql; ui.quest.textContent = ql; ui.quest.classList.toggle('done', state.where === 'dungeon' && run.qDone && questMet()); hudLast.quest = ql; }
  if (state.mode === 'play') checkQuest();
  const gold = save.gold + (state.where === 'dungeon' && !player.banked ? player.gold : 0);
  if (force || hudLast.gold !== gold) { ui.gold.textContent = gold; hudLast.gold = gold; }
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
  const pr = prog();
  for (let i = 0; i < 2; i++) { // the two ability slots
    const id = pr.slots[i], b = abBtns[i], cd = id ? player.abCd?.[id] || 0 : 0, ready = !!id && cd <= 0, key = `${id}|${Math.ceil(cd * 10)}`;
    if (!force && hudLast['ab' + i] === key) continue;
    hudLast['ab' + i] = key;
    if (force || hudLast['abId' + i] !== id) {
      hudLast['abId' + i] = id;
      b.hud.querySelector('.sk-ico').innerHTML = id ? SKILLS[id].icon : PLUS_SVG; b.touch.innerHTML = id ? SKILLS[id].icon : '';
      b.hud.classList.toggle('empty', !id); b.touch.hidden = !id;
      b.hud.title = id ? `${SKILLS[id].name} (${IS_TOUCH ? 'ability' : `key ${i + 1}`})` : 'Empty ability slot: open Skills';
    }
    const f = id ? cd / (player.abMax?.[id] || 1) : 0;
    for (const el of [b.hud, b.touch]) { el.style.setProperty('--cd', f.toFixed(3)); el.classList.toggle('ready', ready); }
    b.time.textContent = cd > 0 ? Math.ceil(cd) : '';
    b.hud.setAttribute('aria-label', id ? `${SKILLS[id].name}: ${ready ? 'ready' : 'recharging'}` : `Ability slot ${i + 1} is empty: open Skills`);
  }
  const L = levelOf(pr.xp), lk = `${L.level}|${L.into}`;
  if (force || hudLast.lv !== lk) {
    hudLast.lv = lk; ui.level.textContent = L.level;
    ui.xpBar.style.transform = `scaleX(${L.need ? L.into / L.need : 1})`;
    ui.xp.title = L.need ? `Level ${L.level}: ${L.into} of ${L.need} experience` : `Level ${L.level}`;
    ui.level.setAttribute('aria-label', `Level ${L.level}`);
  }
  const pts = freePoints(pr);
  const up = hasUpgrade();
  if (force || hudLast.pts !== pts || hudLast.up !== up) { // the menu button's badge: gold for skill points, green for a better item
    hudLast.pts = pts; hudLast.up = up;
    ui.menuBadge.hidden = !pts && !up; ui.menuBadge.classList.toggle('badge--gold', !!pts);
    const why = [pts && `${pts} skill point${pts === 1 ? '' : 's'} to spend`, up && 'an upgrade is waiting'].filter(Boolean).join(', ');
    ui.menuBtn.setAttribute('aria-label', why ? `Open menu: ${why}` : 'Open menu');
  }
  const low = hp < 200;
  ui.hud.classList.toggle('low', low); ui.lowhp.classList.toggle('on', low && state.mode === 'play');
}

// ---------------------------------------------------------------- combat
function hurtPlayer(dmg, src) {
  if (player.invuln > 0) return;
  let real = dmg * (1 - G.armor(HEROES[state.hero].armor)) * (player.rage > 0 ? 0.6 : 1);
  if (player.shield > 0) { // the Carapace soaks up harm first
    const soak = Math.min(player.shield, real);
    player.shield -= soak; real -= soak; bubble.material.uniforms.uHit.value = 1;
    if (player.shield < 0.5) { player.shield = 0; player.shieldT = 0; SFX.shieldBreak(); burst(player.x, 1, player.z, REDUCED ? 8 : 20, 0x8ac8ff, { speed: 4, size: 0.14, life: 0.5 }); say('Your carapace cracked.', 1600); }
    else if (player.hurtCd <= 0) { SFX.shieldHit(); player.hurtCd = 0.2; }
    if (real < 0.01) return;
  }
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
  if (!e.alive || e.buried) return; // nothing reaches an antlion under the floor
  const mul = e.dmgMul ?? 1, kb = e.def.boss || e.mode === 'roll' ? 0.03 : 0.25;
  e.hp -= dmg * mul; e.x += kx * kb; e.z += kz * kb;
  if (state.time > (e.tagT || 0) && (mul < 0.6 || mul > 1.2)) { // say why a hit did little, or a lot
    e.tagT = state.time + 0.7; popup(mul < 0.6 ? 'Blocked' : 'Exposed!', e.x, e.def.boss ? 3 : 1.7, e.z, mul < 0.6 ? '' : 'key');
    if (mul < 0.6) SFX.clank();
  }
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
  player.score += e.def.score; player.kills++; save.seen[e.type] = (save.seen[e.type] || 0) + 1;
  gainXp(e.def.score);
  if (player.rage > 0) { player.hp += 25; glowFX.emit(player.x, 1.2, player.z, 0, 1.5, 0, 0.6, 0.18, 0x9cff8a, 1); }
  popup(`+${e.def.score}`, e.x, 1.6, e.z);
  if (Math.random() < (DROP[e.type] || 0)) dropLoot(e.x, e.z, 'foe');
  if (save.quest?.kind === 'slay' && save.quest.foe === e.type) questStep();
  if (e.def.ai === 'bomber') tickBlast(e); // a tick bursts even when you kill it
  if (e === run.boss) bossDown(e);
}
function nestSpawn(n) { // an insect crawls out onto a free tile beside the nest
  const opts = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const c = n.c + dc, r = n.r + dr; if (c > 0 && r > 0 && c < MW && r < MH && !solid[ti(c, r)]) opts.push([c, r]); }
  if (!opts.length) return null;
  const [c, r] = opts[(Math.random() * opts.length) | 0];
  const e = spawnEnemy(n.def.kind, lerp(n.x, c * T, 0.55), lerp(n.z, r * T, 0.55)); e.spawnT = 0.35;
  burst(e.x, 0.3, e.z, 8, 0x9a7a50, { glow: false, speed: 1.5, size: 0.3, life: 0.6, grav: 2, alpha: 0.6 });
  return e;
}
function damageNest(n, dmg) {
  if (!n.alive) return;
  n.hp -= dmg; n.flash = 0.08; n.hitT = state.time; flashMeshes(n.meshes, 0.07);
  burst(n.x, 1, n.z, 8, 0xc8a070, { glow: false, speed: 2.5, size: 0.22, life: 0.6, grav: 6, alpha: 0.8 });
  const lvl = Math.ceil(n.hp / n.step);
  if (lvl < n.level && n.hp > 0) { n.level = lvl; SFX.crack(); if (n.def.crack) nestSpawn(n); }
  else SFX.hit();
  if (n.hp <= 0) {
    n.alive = false; dynRoot.remove(n.obj); solid[ti(n.c, n.r)] = 0;
    for (const m of n.meshes) flashing.delete(m);
    burst(n.x, 0.8, n.z, 40, 0xb08a60, { glow: false, speed: 4, size: 0.45, life: 1.1, grav: 5, alpha: 0.8, grow: 1 });
    burst(n.x, 0.8, n.z, 20, 0xffd890, { speed: 4, size: 0.15, life: 0.5 });
    SFX.nest(); view.shake = 0.3;
    dropLoot(n.x, n.z, 'nest');
    if (n.def.hatch) { for (let i = 0; i < n.def.hatch; i++) nestSpawn(n); say('The egg sac bursts. Spiders everywhere!', 2200); }
    player.score += n.score; player.nests++; save.seen[n.ch] = (save.seen[n.ch] || 0) + 1;
    gainXp(n.score);
    popup(`+${n.score}`, n.x, 2.2, n.z);
    if (save.quest?.kind === 'nests') questStep();
    if (!n.def.hatch) say(`${n.def.name} destroyed!`);
    computeFlow();
  }
}
const SHOT_LOOK = {};
{
  const mk = (fn) => { const g = new THREE.Group(); fn(g); return g; };
  SHOT_LOOK.bolt = mk((g) => kit(g, [P('glow', SPH, hdr(0x8ae8ff, 3.5), [0, 0, 0], [0, 0, 0], 0.16), P('glow', SPHlo, hdr(0xffffff, 3), [0, 0, 0], [0, 0, 0], 0.08)], false));
  SHOT_LOOK.arrow = mk((g) => kit(g, [P('matte', CYL, 0xd8c8a0, [0, 0, 0], [Math.PI / 2, 0, 0], [0.014, 0.7, 0.014]), P('metal', CONE, 0xb8bcc4, [0, 0, 0.38], [Math.PI / 2, 0, 0], [0.035, 0.1, 0.035]), P('matte', BOX, 0xf0ece0, [0, 0.03, -0.3], [0, 0, 0], [0.01, 0.06, 0.14]), P('matte', BOX, 0xc23a2a, [0, -0.03, -0.3], [0, 0, 0], [0.01, 0.06, 0.14])], false));
  SHOT_LOOK.acid = mk((g) => kit(g, [P('glow', SPH, hdr(0xcaff3a, 2.6), [0, 0, 0], [0, 0, 0], 0.17)], false));
  SHOT_LOOK.sting = mk((g) => kit(g, [P('gloss', CONE, 0x17140f, [0, 0, 0], [Math.PI / 2, 0, 0], [0.06, 0.42, 0.06]), P('glow', SPHlo, hdr(0xffc030, 2.4), [0, 0, -0.16], [0, 0, 0], 0.08)], false));
  SHOT_LOOK.mud = mk((g) => kit(g, [P('matte', shaggy(SPH, 0.2, 5), 0x7a5a3a, [0, 0, 0], [0, 0, 0], 0.2), P('glow', SPHlo, hdr(0xc8a060, 0.8), [0, 0.06, 0], [0, 0, 0], 0.1)], false));
  SHOT_LOOK.rock = mk((g) => kit(g, [P('matte', shaggy(ICO, 0.25, 3), 0x6a645a, [0, 0, 0], [0, 0, 0], 0.32)]));
}
const SHOT_HIT = { bolt: 0x9ae8ff, acid: 0xcaff3a, sting: 0xffd040, mud: 0x9a7a50, arrow: 0xffe0a0, axe: 0xffe0a0, bigarrow: 0xffe0a0 };
function fireShot(dirX, dirZ) {
  const def = HEROES[state.hero], s = def.shot, R = heroes[state.hero];
  R.atk = 1;
  // melee: a sweeping arc in front (wider and longer for the fighters)
  const reach = (def.reach || 1.25) * (1 + skillT.reach / 100), arc = s ? 0.35 : 0.15, hits = [];
  const crit = skillT.crit > 0 && Math.random() < skillT.crit / 100, mult = crit ? 2 : 1;
  for (const e of enemies) {
    if (!e.alive || e.buried) continue;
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
    const md = def.melee * G.dmg() * mult;
    for (const h of hits) { if (h.def.every) damageNest(h, md * 0.8); else damageEnemy(h, md, dirX, dirZ); }
    if (skillT.lifesteal) player.hp += md * hits.length * skillT.lifesteal / 100;
    if (crit) popup('Critical!', hits[0].x, 1.9, hits[0].z, 'key');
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
  shots.push({ obj, x: sx, z: sz, y: 0.95, vx: dirX * s.speed, vz: dirZ * s.speed, life: 1.6, dmg: s.dmg * G.dmg() * mult, r: s.r, pierce: (s.pierce || 1) + skillT.pierce, kind: s.kind, hit: new Set(), foe: false, crit });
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
        if (!o.alive || o.buried || done.has(o)) return;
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
  for (const e of enemies) if (e.alive && !e.buried) consider(e.x, e.z);
  for (const n of nests) if (n.alive) consider(n.x, n.z);
  return best || [fx, fz];
}
function foeShot(x, z, dx, dz, { kind = 'acid', sp = 8.5, dmg, y = 0.4, life = 2, r = 0.25, puddle = 0 }) {
  const l = Math.hypot(dx, dz) || 1, obj = SHOT_LOOK[kind].clone(); dynRoot.add(obj);
  obj.position.set(x, y, z); obj.rotation.y = Math.atan2(dx, dz);
  shots.push({ obj, x, z, y, y0: y, vx: (dx / l) * sp, vz: (dz / l) * sp, life, life0: life, dmg, r, pierce: 1, kind, hit: new Set(), foe: true, puddle });
}
function spit(e) {
  const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz) || 1, sp = 8.5;
  const lead = d / sp * 0.4;
  const tx = player.x + (player.vx || 0) * lead, tz = player.z + (player.vz || 0) * lead;
  foeShot(e.x - Math.sin(e.face) * 0.5, e.z - Math.cos(e.face) * 0.5, tx - e.x, tz - e.z, { sp, dmg: e.def.dmg });
  SFX.spit();
}
// ---------------------------------------------------------------- insects with special moves, and the guardians
// Warnings on the floor: a filling circle where something will land, or a lane along a charge.
const WARN_MAT = new THREE.MeshBasicMaterial({ color: hdr(0xff4a2a, 1.4), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
const WARN_GEO = { ring: new THREE.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2), disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), lane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5) };
const warns = Array.from({ length: 12 }, () => {
  const g = new THREE.Group(), ring = new THREE.Mesh(WARN_GEO.ring, WARN_MAT.clone()), fill = new THREE.Mesh(WARN_GEO.disc, WARN_MAT.clone()), lane = new THREE.Mesh(WARN_GEO.lane, WARN_MAT.clone());
  for (const m of [ring, fill, lane]) { m.renderOrder = 2; g.add(m); }
  g.visible = false; scene.add(g);
  g.userData = { ring, fill, lane, t: 0, dur: 1, r: 1, len: 0, isLane: false };
  return g;
});
function warnFX(x, z, r, dur, dir = null, len = 0) {
  const g = warns.find((o) => !o.visible) || warns.reduce((a, b) => (b.userData.t / b.userData.dur > a.userData.t / a.userData.dur ? b : a));
  const u = g.userData;
  Object.assign(u, { t: 0, dur, r, len, isLane: !!dir });
  g.position.set(x, 0.07, z); g.visible = true;
  u.ring.visible = u.fill.visible = !dir; u.lane.visible = !!dir;
  if (dir) { g.rotation.y = Math.atan2(dir[0], dir[1]); u.lane.scale.set(r * 2, 1, len); }
  else { g.rotation.y = 0; u.ring.scale.setScalar(r); }
}
function updateWarns(dt) {
  for (const g of warns) {
    if (!g.visible) continue;
    const u = g.userData, k = (u.t += dt) / u.dur;
    if (k >= 1) { g.visible = false; continue; }
    const pulse = REDUCED ? 0.55 : 0.45 + 0.2 * Math.sin(u.t * 20);
    if (u.isLane) u.lane.material.opacity = (0.18 + 0.3 * k) * (pulse + 0.45);
    else { u.ring.material.opacity = pulse; u.fill.scale.setScalar(Math.max(0.01, u.r * k)); u.fill.material.opacity = 0.18 + 0.22 * k; }
  }
}
// Hazards left on the floor: sticky webs slow the hero, acid puddles burn
function canvasTex(S, draw) { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const WEB_TEX = canvasTex(256, (g, S) => {
  const c = S / 2; g.strokeStyle = 'rgba(244,242,234,0.95)'; g.lineWidth = 2.4;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * c * 0.97, c + Math.sin(a) * c * 0.97); g.stroke(); }
  g.lineWidth = 1.5;
  for (let r = 12; r < c * 0.94; r += 12) { g.beginPath(); for (let i = 0; i <= 12; i++) { const a = (i / 12) * TAU, rr = r * (0.93 + 0.07 * Math.sin(i * 1.7 + r)); if (i) g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); else g.moveTo(c + rr, c); } g.stroke(); }
});
const ACID_TEX = canvasTex(128, (g, S) => {
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(210,255,110,1)'); gr.addColorStop(0.55, 'rgba(130,230,40,0.75)'); gr.addColorStop(1, 'rgba(60,140,20,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(240,255,200,0.8)'; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 10 + (i * 7) % 36; g.beginPath(); g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 2 + (i % 3), 0, TAU); g.fill(); }
});
const HAZ_GEO = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const HAZ_MAT = { web: new THREE.MeshBasicMaterial({ map: WEB_TEX, transparent: true, depthWrite: false }), acid: new THREE.MeshBasicMaterial({ map: ACID_TEX, color: hdr(0xffffff, 1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) };
let hazards = [], strikes = [];
function addHazard(kind, x, z, r, life, dmg = 0) {
  if (hazards.length >= 16) { const old = hazards.shift(); dynRoot.remove(old.obj); old.obj.material.dispose(); }
  const obj = new THREE.Mesh(HAZ_GEO, HAZ_MAT[kind].clone());
  obj.position.set(x, 0.035 + (hazards.length % 8) * 0.002, z); obj.scale.setScalar(r); obj.rotation.y = rand(0, TAU); obj.renderOrder = 1; dynRoot.add(obj);
  hazards.push({ kind, x, z, r, life, max: life, dmg, obj, tick: 0 });
}
function updateHazards(dt) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i]; h.life -= dt;
    h.obj.material.opacity = (h.kind === 'web' ? 0.85 : 1) * Math.min(1, h.life / 0.8, (h.max - h.life) / 0.2);
    if (h.life <= 0) { dynRoot.remove(h.obj); h.obj.material.dispose(); hazards.splice(i, 1); continue; }
    if (h.kind === 'acid' && !REDUCED && Math.random() < dt * 5) glowFX.emit(h.x + rand(-0.6, 0.6) * h.r, 0.08, h.z + rand(-0.6, 0.6) * h.r, 0, rand(0.4, 0.9), 0, 0.5, 0.1, 0xb8ff3a, 0.8);
    if (player.leap || Math.hypot(player.x - h.x, player.z - h.z) > h.r * 0.8 + player.r * 0.4) continue;
    if (h.kind === 'web') {
      player.webbed = Math.max(player.webbed, 0.3);
      if (player.webMsg <= 0) { player.webMsg = 8; say('Stuck in a web! You wade through it slowly.', 2000); }
    } else if ((h.tick -= dt) <= 0) { h.tick = 0.45; hurtPlayer(h.dmg, true); }
  }
}
// strikes: something lands on a marked spot after a delay (falling stones, a boiling blast)
function addStrike(x, z, r, delay, dmg, fx) { warnFX(x, z, r, delay); strikes.push({ x, z, r, t: delay, dmg, fx, obj: null }); }
function updateStrikes(dt) {
  for (let i = strikes.length - 1; i >= 0; i--) {
    const s = strikes[i]; s.t -= dt;
    if (s.fx === 'rock' && s.t < 0.45 && !s.obj) { s.obj = SHOT_LOOK.rock.clone(); s.obj.rotation.set(rand(0, TAU), rand(0, TAU), 0); dynRoot.add(s.obj); }
    if (s.obj) s.obj.position.set(s.x, 0.3 + Math.max(0, s.t / 0.45) * 8, s.z);
    if (s.t > 0) continue;
    strikes.splice(i, 1);
    if (s.obj) dynRoot.remove(s.obj);
    if (Math.hypot(player.x - s.x, player.z - s.z) < s.r + player.r * 0.5 && !player.leap) hurtPlayer(s.dmg, true);
    if (s.fx === 'rock') {
      SFX.thud(); view.shake = Math.max(view.shake, 0.18);
      burst(s.x, 0.3, s.z, 16, 0x7a7064, { glow: false, speed: 3, size: 0.22, life: 0.7, grav: 8, alpha: 0.9 });
      burst(s.x, 0.2, s.z, 8, 0xb8a890, { glow: false, speed: 1.5, up: 0.6, grav: 0.4, size: 0.5, life: 0.9, alpha: 0.4, grow: 1.4 });
    } else {
      SFX.scald(); ringFX(s.x, s.z, s.r, 0xffa040, 0.5); view.shake = Math.max(view.shake, 0.3);
      burst(s.x, 0.5, s.z, REDUCED ? 16 : 44, 0xffc860, { speed: 7, size: 0.2, life: 0.6, up: 3, grav: 3 });
      burst(s.x, 0.4, s.z, 14, 0xf0f0e8, { glow: false, speed: 2, up: 2, grav: -0.5, size: 0.6, life: 1.1, alpha: 0.35, grow: 1.6 });
    }
  }
}
const TICK_FLASH = new THREE.MeshBasicMaterial({ color: hdr(0xff5a2a, 1.4) });
const setMode = (e, m) => { e.mode = m; e.st = 0; };
const sees = (e, dist, range) => dist < range && !(player.hidden > 0) && lineOfSight(e.x, e.z, player.x, player.z);
function chase(e, dist) { // straight at the hero when in sight, otherwise along the flow field
  if (player.hidden > 0) return { want: 0 };
  if (dist < 10 && lineOfSight(e.x, e.z, player.x, player.z)) return { tx: player.x, tz: player.z };
  const s = flowStep(e); return s ? { tx: s[0], tz: s[1] } : { want: 0 };
}
function dazedStars(e, y) { if (!REDUCED && Math.random() < 0.3) { const a = state.time * 7; glowFX.emit(e.x + Math.sin(a) * e.r * 0.6, y, e.z + Math.cos(a) * e.r * 0.6, 0, 0.1, 0, 0.35, 0.12, 0xfff0a0, 1); } }
function tickBlast(e) { // the sac bursts: everything close is scalded, insects included
  if (e.popped) return;
  e.popped = true;
  if (e.alive) { e.alive = false; dynRoot.remove(e.obj); for (const m of e.meshes) flashing.delete(m); } // bursting by itself earns nothing
  const R = 2.3, x = e.x, z = e.z;
  SFX.burst(); ringFX(x, z, R, 0xffa03a, 0.4); view.shake = Math.max(view.shake, 0.25);
  burst(x, 0.4, z, REDUCED ? 14 : 30, 0xffb04a, { speed: 5, size: 0.16, life: 0.5, up: 2 });
  burst(x, 0.3, z, 12, 0x8a6a8e, { glow: false, speed: 3, size: 0.22, life: 0.7, grav: 7, alpha: 0.9 });
  if (Math.hypot(player.x - x, player.z - z) < R + player.r * 0.5) hurtPlayer(e.def.dmg, e);
  for (const o of enemies) if (o !== e && o.alive && Math.hypot(o.x - x, o.z - z) < R + o.r) damageEnemy(o, e.def.dmg * 1.5);
}
function summon(e, type, n, rad = 2.4) { // a guardian calls insects to its side
  let alive = 0; for (const o of enemies) if (o.alive) alive++;
  for (let i = 0; i < n && alive < 40; i++) {
    let x = e.x, z = e.z;
    for (let k = 0; k < 8; k++) { const a = rand(0, TAU), cx = e.x + Math.sin(a) * rad, cz = e.z + Math.cos(a) * rad; if (!solid[ti(toTile(cx), toTile(cz))]) { x = cx; z = cz; break; } }
    const s = spawnEnemy(type, x, z); s.spawnT = 0.4; alive++;
    burst(x, 0.3, z, 8, 0x9a7a50, { glow: false, speed: 1.5, size: 0.3, life: 0.6, grav: 2, alpha: 0.6 });
  }
}
function wakeBoss(e) {
  e.asleep = false; setMode(e, null);
  SFX.roar(); view.shake = Math.max(view.shake, 0.45); ringFX(e.x, e.z, 5, 0xff5a2a, 0.7);
  ui.bossName.textContent = e.def.name; ui.boss.hidden = false; document.body.classList.add('boss-on'); hudLast.boss = -1;
  say(`${e.def.name} rises to meet you!`, 3000);
}
function bossAwake(e, dist) {
  if (e.asleep && (e.hp < e.maxHp || (dist < 13 && lineOfSight(e.x, e.z, player.x, player.z)))) wakeBoss(e);
  return !e.asleep;
}
function bossPhase(e, line) { // below half health every guardian turns fiercer, once
  if (e.enraged || e.hp > e.maxHp * 0.5) return false;
  e.enraged = true; SFX.roar(); view.shake = Math.max(view.shake, 0.4); flashMeshes(e.meshes, 0.2, TICK_FLASH);
  say(line, 3200);
  return true;
}
function bossDown(e) {
  ui.boss.hidden = true; document.body.classList.remove('boss-on');
  SFX.bossDown(); view.shake = 0.7; flash.set(1, 0.85, 0.5, REDUCED ? 0.1 : 0.35);
  ringFX(e.x, e.z, 7, 0xffd36a, 0.8);
  burst(e.x, 1.2, e.z, REDUCED ? 24 : 60, 0xffd890, { speed: 6, size: 0.2, life: 1, up: 4 });
  const g = Math.round(300 * run.reward); player.gold += g; player.score += g;
  popup(`+${g} gold`, e.x, 3.2, e.z);
  dropLoot(e.x + 0.9, e.z, 'boss'); dropLoot(e.x - 0.9, e.z, 'boss');
  const [c, r] = exitTile; burst(c * T, 0.4, r * T, 30, 0x6affc8, { speed: 3, size: 0.16, life: 0.9, up: 3 });
  say(`${e.def.name} is defeated! The way out is open.`, 3800);
}
function refreshBoss() {
  const b = run.boss; if (!b || b.asleep || !b.alive) return;
  const f = Math.round(clamp(b.hp / b.maxHp, 0, 1) * 200) / 200, guard = b.dmgMul < 0.6;
  if (hudLast.boss !== f) { ui.bossHp.style.transform = `scaleX(${f})`; hudLast.boss = f; }
  if (hudLast.bossGuard !== guard) { ui.boss.classList.toggle('guarded', guard); hudLast.bossGuard = guard; }
}
// Each special insect steers itself while a move is under way: it returns how to move (a target, a speed, a straight
// rush, whether it may bite), or null to fall back on the plain chase. Times count from e.st, reset by setMode.
const AI = {
  roller(e, dt, dx, dz, dist) { // woodlouse: curl up, roll at the hero, lie dazed after hitting a wall
    const a = e.obj.anim, balled = e.mode === 'curl' || e.mode === 'roll';
    a.ball.visible = balled; a.body.visible = !balled;
    if (e.mode === 'curl') {
      e.dmgMul = 0.25; a.ball.scale.setScalar(0.55 + 0.45 * Math.min(1, e.st / 0.45));
      if (e.st > 0.55) { const l = dist || 1; e.dir = [dx / l, dz / l]; setMode(e, 'roll'); e.hitOnce = false; SFX.roll(); }
      return { want: 0, bite: false, faceTo: Math.atan2(dx, dz) };
    }
    if (e.mode === 'roll') {
      e.dmgMul = 0.25; a.ball.rotation.x += dt * 9.5 / 0.3;
      if (!REDUCED && Math.random() < dt * 18) dustFX.emit(e.x, 0.1, e.z, rand(-0.3, 0.3), 0.4, rand(-0.3, 0.3), 0.5, 0.3, 0xb8a890, 0.4, 0, 2, 1.4);
      if (dist < e.r + player.r + 0.2 && !(player.hidden > 0)) { hurtPlayer(e.def.dmg * 1.5, e); setMode(e, null); e.rollCd = rand(3, 4.5); return null; } // it uncurls on the hero, unhurt
      if (e.bonk || e.st > 2.2) {
        setMode(e, 'dazed'); SFX.thud(); view.shake = Math.max(view.shake, 0.1);
        burst(e.x, 0.3, e.z, 10, 0xb8a890, { glow: false, speed: 2, size: 0.3, life: 0.6, grav: 2, alpha: 0.6 });
      }
      return { rush: [e.dir[0] * 9.5, e.dir[1] * 9.5], bite: false, faceTo: Math.atan2(e.dir[0], e.dir[1]) };
    }
    if (e.mode === 'dazed') {
      e.dmgMul = 1.6; a.body.rotation.z = Math.PI * 0.9; e.bob = 0.12; dazedStars(e, 0.8); // on its back, legs waving
      if (e.st > 1.6) { setMode(e, null); a.body.rotation.z = 0; e.rollCd = rand(2.5, 4); }
      return { want: 0, bite: false };
    }
    e.rollCd = (e.rollCd ?? rand(0.3, 1.5)) - dt;
    if (e.rollCd <= 0 && e.spawnT <= 0 && dist > 1.8 && sees(e, dist, 10)) { setMode(e, 'curl'); SFX.curl(); }
    return null;
  },
  pounce(e, dt, dx, dz, dist) { // wolf spider: crouch, leap onto a marked spot, spin a web there
    if (e.mode === 'crouch') {
      e.bob = -0.14 * Math.min(1, e.st / 0.3);
      if (e.st > 0.6) { setMode(e, 'leap'); e.from = [e.x, e.z]; SFX.pounce(); }
      return { want: 0, bite: false, faceTo: Math.atan2(e.to[0] - e.x, e.to[1] - e.z) };
    }
    if (e.mode === 'leap') {
      const k = Math.min(1, e.st / 0.45);
      e.hop = Math.sin(k * Math.PI) * 1.3;
      if (k >= 1) {
        setMode(e, 'recover'); SFX.thud(); addHazard('web', e.x, e.z, 1.5, 7);
        burst(e.x, 0.2, e.z, 10, 0xb8a890, { glow: false, speed: 2, up: 0.5, grav: 1, size: 0.35, life: 0.7, alpha: 0.5, grow: 1 });
        if (Math.hypot(player.x - e.x, player.z - e.z) < 1.6 && !(player.hidden > 0)) hurtPlayer(e.def.dmg * 1.4, e);
        return { want: 0, bite: false };
      }
      return { rush: [(e.to[0] - e.from[0]) / 0.45, (e.to[1] - e.from[1]) / 0.45], bite: false };
    }
    if (e.mode === 'recover') {
      e.dmgMul = 1.3;
      if (e.st > 0.8) { setMode(e, null); e.leapCd = rand(3, 4.5); }
      return { want: 0, bite: false };
    }
    e.leapCd = (e.leapCd ?? rand(0.5, 2)) - dt;
    if (e.leapCd <= 0 && e.spawnT <= 0 && dist > 2.2 && dist < 7.5 && sees(e, dist, 7.5)) {
      e.to = [player.x + (player.vx || 0) * 0.3, player.z + (player.vz || 0) * 0.3];
      setMode(e, 'crouch'); warnFX(e.to[0], e.to[1], 1.5, 1.05);
    }
    return null;
  },
  drinker(e, dt, dx, dz) { // mosquito: after a drink it swells, mends and darts away
    const f = e.full || 0; e.obj.anim.abd.scale.set(1 + f * 0.9, 1 + f * 0.9, 1 + f * 0.35);
    if (e.mode !== 'flee') return null;
    if (e.st > 1.3) setMode(e, null);
    return { tx: e.x - dx, tz: e.z - dz, spMul: 1.15, bite: false };
  },
  bomber(e, dt, dx, dz, dist) { // blister tick: swell, flash faster and faster, burst
    if (e.mode !== 'prime') {
      if (e.spawnT <= 0 && dist < 1.7 && !(player.hidden > 0)) { setMode(e, 'prime'); warnFX(e.x, e.z, 2.3, 0.9); }
      return null;
    }
    const k = e.st / 0.9;
    e.obj.anim.sac.scale.setScalar(1 + k * 0.6);
    e.flashT = (e.flashT || 0) - dt;
    if (e.flashT <= 0) { flashMeshes(e.meshes, 0.06, TICK_FLASH); e.flashT = lerp(0.3, 0.07, k); SFX.tick(); }
    if (k >= 1) tickBlast(e);
    return { want: 0, bite: false };
  },
  burrower(e, dt, dx, dz, dist) { // antlion: a ripple under the floor that erupts beneath the hero
    const a = e.obj.anim;
    if (e.mode === 'fight') {
      if (e.st > 6 && dist > 2.5) { setMode(e, 'dig'); SFX.dig(); }
      return null;
    }
    if (e.mode === 'dig') {
      e.hop = -0.45 * Math.min(1, e.st / 0.7);
      if (!REDUCED && Math.random() < dt * 20) dustFX.emit(e.x + rand(-0.4, 0.4), 0.1, e.z + rand(-0.4, 0.4), rand(-0.5, 0.5), 0.8, rand(-0.5, 0.5), 0.6, 0.3, 0xb8a890, 0.5, 2, 1, 1.2);
      if (e.st > 0.7) setMode(e, null);
      return { want: 0, bite: false };
    }
    if (e.mode === 'rise') {
      e.hop = -0.45 * (1 - Math.min(1, e.st / 0.25));
      if (e.st > 0.4) setMode(e, 'fight');
      return { want: 0, bite: false, faceTo: Math.atan2(dx, dz) };
    }
    if (e.mode === 'surge') { // the ground shakes: one last moment to step away
      a.mound.position.x = REDUCED ? 0 : Math.sin(e.st * 60) * 0.06;
      if (e.st > 0.45) {
        e.buried = false; a.body.visible = true; a.mound.visible = false; a.mound.position.x = 0; setMode(e, 'rise'); SFX.erupt(); view.shake = Math.max(view.shake, 0.15);
        burst(e.x, 0.3, e.z, 18, 0xb8a890, { glow: false, speed: 3.5, up: 4, grav: 9, size: 0.25, life: 0.8, alpha: 0.8 });
        if (Math.hypot(player.x - e.x, player.z - e.z) < 1.9 && !(player.hidden > 0)) hurtPlayer(e.def.dmg * 1.3, e);
      }
      return { want: 0, bite: false };
    }
    e.buried = true; a.body.visible = false; a.mound.visible = true; // lurking
    const moving = Math.hypot(e.vx, e.vz) > 0.3;
    a.mound.scale.y = 1 + (moving && !REDUCED ? Math.sin(state.time * 14) * 0.15 : 0);
    if (moving && !REDUCED && Math.random() < dt * 10) dustFX.emit(e.x + rand(-0.4, 0.4), 0.1, e.z + rand(-0.4, 0.4), 0, 0.3, 0, 0.8, 0.35, 0xa89878, 0.45, 0, 2, 1.3);
    if (dist < 1.5 && e.cd <= 0 && !(player.hidden > 0)) { setMode(e, 'surge'); warnFX(e.x, e.z, 1.9, 0.45); SFX.dig(); return { want: 0, bite: false }; }
    if (dist < 10 && !(player.hidden > 0)) { const s = flowStep(e); if (s) return { tx: s[0], tz: s[1], spMul: 0.85, bite: false }; }
    return { want: 0, bite: false };
  },
  stagking(e, dt, dx, dz, dist) { // charges across the room; a wall stops him dead and leaves him reeling
    if (!bossAwake(e, dist)) return { want: 0, bite: false };
    if (bossPhase(e, 'The Stag King bellows, and the ceiling starts to crumble!')) summon(e, 'woodlouse', 2);
    const l = dist || 1;
    if (e.mode === 'aim') {
      e.bob = -0.06;
      if (!REDUCED && Math.random() < dt * 14) dustFX.emit(e.x - e.dir[0] * 1.3, 0.15, e.z - e.dir[1] * 1.3, -e.dir[0] * 2, 0.5, -e.dir[1] * 2, 0.6, 0.45, 0xb8a890, 0.45, 0, 2, 1.5);
      if (e.st > (e.enraged ? 0.65 : 0.9)) { setMode(e, 'charge'); e.hitOnce = false; SFX.charge(); }
      return { want: 0, bite: false, faceTo: Math.atan2(e.dir[0], e.dir[1]) };
    }
    if (e.mode === 'charge') {
      e.dmgMul = 0.5; // the antlers take the blows
      if (!REDUCED && Math.random() < dt * 30) dustFX.emit(e.x + rand(-0.8, 0.8), 0.12, e.z + rand(-0.8, 0.8), 0, 0.6, 0, 0.7, 0.5, 0xb8a890, 0.45, 0, 2, 1.5);
      if (!e.hitOnce && dist < e.r + player.r + 0.25) { e.hitOnce = true; hurtPlayer(e.def.dmg * 1.6, e); player.x += (dx / l) * 1.2; player.z += (dz / l) * 1.2; collideCircle(player, player.r); }
      if (e.bonk) {
        setMode(e, 'stunned'); SFX.thud(); view.shake = Math.max(view.shake, 0.55);
        burst(e.x + e.dir[0] * e.r, 0.8, e.z + e.dir[1] * e.r, 24, 0x8a7a6a, { glow: false, speed: 4, size: 0.25, life: 0.8, grav: 8, alpha: 0.9 });
        if (!e.told) { e.told = true; say('He has stunned himself on the wall. Strike now!', 2600); }
        if (e.enraged) for (let i = 0; i < 4; i++) { const a = rand(0, TAU), r = rand(0.5, 4); addStrike(player.x + Math.sin(a) * r, player.z + Math.cos(a) * r, 0.9, 1 + i * 0.25, e.def.dmg, 'rock'); }
      } else if (e.st > 1.8) { setMode(e, null); e.tA = rand(2, 3); }
      return { rush: [e.dir[0] * 13, e.dir[1] * 13], bite: false, faceTo: Math.atan2(e.dir[0], e.dir[1]) };
    }
    if (e.mode === 'stunned') {
      e.dmgMul = 1.8; dazedStars(e, 2.2);
      if (e.st > 2.3) { setMode(e, null); e.tA = rand(1.8, 2.8); }
      return { want: 0, bite: false };
    }
    if (e.mode === 'backoff') { // too close to build up speed: he backs away first, then charges
      if (e.st > 0.9) { setMode(e, null); e.tA = 0; }
      else return { tx: e.x - dx, tz: e.z - dz, spMul: 1.1, faceTo: Math.atan2(dx, dz) };
    }
    e.tA = (e.tA ?? 1) - dt;
    if (e.tA <= 0 && !(player.hidden > 0) && lineOfSight(e.x, e.z, player.x, player.z)) {
      if (dist < 3.2) { setMode(e, 'backoff'); return { tx: e.x - dx, tz: e.z - dz, faceTo: Math.atan2(dx, dz) }; }
      e.dir = [dx / l, dz / l]; setMode(e, 'aim'); SFX.snort();
      warnFX(e.x, e.z, e.r * 0.9, e.enraged ? 0.65 : 0.9, e.dir, 24);
      return { want: 0, bite: false };
    }
    return chase(e, dist);
  },
  termqueen(e, dt, dx, dz, dist) { // hardly moves; broods soldiers who shield her, and spits mud
    if (!bossAwake(e, dist)) return { want: 0, bite: false };
    const a = e.obj.anim;
    if (bossPhase(e, 'The Termite Queen shrieks. Her whole brood swarms!')) summon(e, 'termite', 4);
    let guard = 0; for (const o of enemies) if (o.alive && o.type === 'termite' && Math.hypot(o.x - e.x, o.z - e.z) < 6) guard++;
    if (guard >= 3) {
      e.dmgMul = 0.3;
      if (!REDUCED && Math.random() < 0.4) glowFX.emit(e.x + rand(-1.5, 1.5), rand(0.5, 2), e.z + rand(-1.5, 1.5), 0, 0.6, 0, 0.6, 0.14, 0xffd36a, 0.9);
      if (!e.told) { e.told = true; say('Her soldiers shield the queen. Thin them out!', 3200); }
    }
    const pulse = 1 + (REDUCED ? 0 : Math.sin(state.time * 3) * 0.03 + (e.mode === 'brood' ? Math.sin(e.st * 22) * 0.07 : 0));
    a.abd.scale.set(pulse, pulse, 1);
    if (e.mode === 'brood') {
      if (e.st > 1) { summon(e, 'termite', e.enraged ? 4 : 3, 2.6); setMode(e, null); }
      return { want: 0, bite: false };
    }
    if (e.mode === 'spit') {
      if (e.st > 0.6) {
        const hx = e.x + Math.sin(e.face) * 1.2, hz = e.z + Math.cos(e.face) * 1.2, opt = { kind: 'mud', sp: 7.5, dmg: Math.round(e.def.dmg * 0.6), y: 0.9, life: 2.4, r: 0.3 };
        e.ring = e.enraged && !e.ring;
        if (e.ring) for (let i = 0; i < 12; i++) { const ang = (i / 12) * TAU; foeShot(e.x, e.z, Math.sin(ang), Math.cos(ang), opt); }
        else { const base = Math.atan2(dx, dz); for (let i = 0; i < 5; i++) { const ang = base + (i / 4 - 0.5) * 0.7; foeShot(hx, hz, Math.sin(ang), Math.cos(ang), opt); } }
        SFX.spit(); setMode(e, null);
      }
      return { want: 0, bite: false, faceTo: Math.atan2(dx, dz) };
    }
    e.tA = (e.tA ?? 2.5) - dt; e.tB = (e.tB ?? 4) - dt;
    if (e.tA <= 0) { e.tA = e.enraged ? 6 : 8; setMode(e, 'brood'); SFX.brood(); return { want: 0, bite: false }; }
    if (e.tB <= 0 && dist < 15 && !(player.hidden > 0) && lineOfSight(e.x, e.z, player.x, player.z)) { e.tB = e.enraged ? 3.2 : 4.5; setMode(e, 'spit'); return { want: 0, bite: false }; }
    return chase(e, dist);
  },
  matriarch(e, dt, dx, dz, dist) { // lobs burning acid, boils over when crowded, lays blister ticks
    if (!bossAwake(e, dist)) return { want: 0, bite: false };
    if (bossPhase(e, 'The Matriarch boils over, and her ticks come running!')) summon(e, 'tick', 3);
    if (e.mode === 'volley') {
      e.charge = Math.min(1, e.st / 0.75) * 0.5;
      if (e.st > 0.75) {
        const n = e.enraged ? 7 : 5, spread = e.enraged ? 1.1 : 0.8, base = Math.atan2(dx, dz);
        const tx = e.x - Math.sin(e.face) * 1.1, tz = e.z - Math.cos(e.face) * 1.1;
        for (let i = 0; i < n; i++) { const ang = base + (i / (n - 1) - 0.5) * spread; foeShot(tx, tz, Math.sin(ang), Math.cos(ang), { sp: 8, dmg: e.def.dmg, y: 0.8, life: Math.min(1.9, dist / 8 + rand(-0.2, 0.4)), r: 0.3, puddle: 1.1 }); }
        SFX.spit(); e.charge = 0; setMode(e, null);
      }
      return { want: 0, bite: false, faceTo: Math.atan2(-dx, -dz) };
    }
    if (e.mode === 'scald') {
      e.charge = 0.3 + (REDUCED ? 0 : Math.sin(e.st * 30) * 0.1);
      if (!REDUCED && Math.random() < 0.5) dustFX.emit(e.x + rand(-1, 1), 1, e.z + rand(-1, 1), 0, 1.5, 0, 0.8, 0.4, 0xf0f0e8, 0.35, -0.5, 1, 1.5);
      if (e.st > 0.95) { e.charge = 0; setMode(e, null); }
      return { want: 0, bite: false };
    }
    if (e.mode === 'lay') {
      if (e.st > 0.8) { summon(e, 'tick', e.enraged ? 3 : 2, 1.8); setMode(e, null); }
      return { want: 0, bite: false };
    }
    e.tA = (e.tA ?? 1.5) - dt; e.tB = (e.tB ?? 4) - dt; e.tC = (e.tC ?? 8) - dt;
    const los = !(player.hidden > 0) && lineOfSight(e.x, e.z, player.x, player.z);
    if (dist < 4.3 && e.tB <= 0) { e.tB = e.enraged ? 4.5 : 6; setMode(e, 'scald'); addStrike(e.x, e.z, 4, 0.95, Math.round(e.def.dmg * 2.2), 'scald'); return { want: 0, bite: false }; }
    if (e.tA <= 0 && los && dist < 13) { e.tA = e.enraged ? 2.2 : 3; setMode(e, 'volley'); return { want: 0, bite: false }; }
    if (e.tC <= 0) { e.tC = e.enraged ? 8 : 11; setMode(e, 'lay'); return { want: 0, bite: false }; }
    if (los && dist < 5) return { tx: e.x - dx, tz: e.z - dz, spMul: 0.9 };
    if (los && dist < 8) return { want: 0, faceTo: Math.atan2(dx, dz) };
    return chase(e, dist);
  },
  waspqueen(e, dt, dx, dz, dist) { // circles, dives along a marked lane, rests, showers stings
    if (!bossAwake(e, dist)) return { want: 0, bite: false };
    if (bossPhase(e, 'The Wasp Queen calls the swarm!')) summon(e, 'wasp', 4);
    const l = dist || 1;
    if (e.mode === 'aim') {
      e.lift = -0.15 * Math.min(1, e.st / 0.4);
      if (e.st > (e.enraged ? 0.6 : 0.85)) { setMode(e, 'dive'); e.hitOnce = false; SFX.dive(); }
      return { want: 0, bite: false, faceTo: Math.atan2(e.dir[0], e.dir[1]) };
    }
    if (e.mode === 'dive') {
      e.lift = -0.4;
      if (!e.hitOnce && dist < e.r + player.r + 0.3) { e.hitOnce = true; hurtPlayer(e.def.dmg * 1.5, e); }
      if (e.bonk || e.st > 0.9) { setMode(e, 'tired'); if (e.bonk) { SFX.thud(); view.shake = Math.max(view.shake, 0.3); } }
      return { rush: [e.dir[0] * 16, e.dir[1] * 16], bite: false, faceTo: Math.atan2(e.dir[0], e.dir[1]) };
    }
    if (e.mode === 'tired') {
      e.dmgMul = 1.6; e.lift = -0.45; dazedStars(e, 1.8);
      if (e.st > 1.5) setMode(e, null);
      return { want: 0, bite: false };
    }
    if (e.mode === 'sting') {
      if (e.st > 0.5) {
        const opt = { kind: 'sting', sp: 11, dmg: Math.round(e.def.dmg * 0.55), y: 1.3, life: 1.8, r: 0.25 };
        if (e.enraged) for (let i = 0; i < 14; i++) { const ang = (i / 14) * TAU + rand(0, 0.2); foeShot(e.x, e.z, Math.sin(ang), Math.cos(ang), opt); }
        else { const base = Math.atan2(dx, dz); for (let i = 0; i < 3; i++) { const ang = base + (i - 1) * 0.22; foeShot(e.x, e.z, Math.sin(ang), Math.cos(ang), opt); } }
        SFX.sting(); setMode(e, null);
      }
      return { want: 0, bite: false, faceTo: Math.atan2(dx, dz) };
    }
    e.tA = (e.tA ?? 2.5) - dt; e.tB = (e.tB ?? 4.5) - dt; e.tC = (e.tC ?? 9) - dt;
    const los = !(player.hidden > 0) && lineOfSight(e.x, e.z, player.x, player.z);
    if (e.tA <= 0 && los && dist > 2.5 && dist < 14) {
      e.tA = e.enraged ? 2.8 : 3.8; e.dir = [dx / l, dz / l]; setMode(e, 'aim');
      warnFX(e.x, e.z, e.r * 0.9, e.enraged ? 0.6 : 0.85, e.dir, 15);
      return { want: 0, bite: false };
    }
    if (e.tB <= 0 && los) { e.tB = e.enraged ? 3 : 4.2; setMode(e, 'sting'); return { want: 0, bite: false }; }
    if (e.tC <= 0) { e.tC = e.enraged ? 9 : 13; summon(e, 'wasp', 2); SFX.brood(); }
    if (!los) return chase(e, dist);
    const side = Math.sin(state.time * 0.5 + e.wobble) > 0 ? 1 : -1, ux = -dx / l, uz = -dz / l, ca = Math.cos(0.7 * side), sa = Math.sin(0.7 * side);
    return { tx: player.x + (ux * ca - uz * sa) * 5.5, tz: player.z + (ux * sa + uz * ca) * 5.5 };
  },
};
const BITE = { // after an ordinary bite lands
  drinker(e) {
    e.hp = Math.min(e.maxHp * 2.5, e.hp + e.def.dmg * 2.5); e.full = Math.min(1, (e.full || 0) + 0.34);
    glowFX.emit(e.x, 1.1, e.z, 0, 0.8, 0, 0.5, 0.16, 0xff3a2a, 0.9); SFX.drink(); setMode(e, 'flee');
  },
};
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
const DROP = { termite: 0.05, wasp: 0.07, beetle: 0.14, spitter: 0.14, woodlouse: 0.09, spider: 0.1, mosquito: 0.05, tick: 0.04, antlion: 0.13 }; // guardians drop their own (see bossDown)
const BAG_SIZE = 8;
const gear = { equip: { weapon: null, armour: null, charm: null }, bag: [], total: {} };
let loot = [], itemId = 0;
const pick = (a) => a[(Math.random() * a.length) | 0];
function rollRarity(src) {
  const w = { foe: [62, 29, 8, 1], nest: [0, 50, 38, 12], chest: [0, 0, 62, 38], boss: [0, 0, 55, 45], shop: [34, 38, 22, 6] }[src];
  let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0;
  for (; i < 3; i++) { r -= w[i]; if (r < 0) break; }
  if (src !== 'shop' && Math.random() < (run.stars - 1) * 0.08) i = Math.min(3, i + 1); // harder dungeons drop finer things
  return i;
}
function makeItem(src, slot = pick(SLOTS), rar = rollRarity(src)) {
  const R = RARITY[rar], stats = {};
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
const skillT = { dmg: 0, armor: 0, speed: 0, haste: 0, cdr: 0, hearty: 0, potion: 0, lifesteal: 0, reach: 0, thorns: 0, pierce: 0, crit: 0 }; // what the learned skills add (see the skill tree)
const G = { // what the equipped gear, learned skills and a battle cry do to the hero
  dmg: () => (1 + (gear.total.dmg + skillT.dmg) / 100) * (player.fury > 0 ? 1.35 : 1),
  armor: (base) => Math.min(0.8, base + (gear.total.armor + skillT.armor) / 100),
  speed: () => 1 + (gear.total.speed + skillT.speed) / 100,
  haste: () => Math.max(0.5, 1 - (gear.total.haste + skillT.haste) / 100) * (player.fury > 0 ? 0.75 : 1),
  cdr: () => Math.max(0.4, 1 - (gear.total.cdr + skillT.cdr) / 100),
  potion: () => 1 + (gear.total.potion + skillT.potion) / 100,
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
  loot.push({ item, obj, model, x, z, t: rand(0, 6), taken: false, wait: 0.5 });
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
    else if (player.fullMsg <= 0) { player.fullMsg = 3; say(`Your pack is full. ${IS_TOUCH ? 'Open the menu' : 'Press I'} to scrap something.`, 2400); }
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
// ---- the menu: one screen with two tabs, the pack (Inventory) and Skills. The game holds still while it is open.
let menuFrom = 'play', menuTab = 'inv';
const MENU_TABS = ['inv', 'skills'];
function openMenu(tab = 'inv', sel) {
  if (state.mode !== 'play' && state.mode !== 'home') return;
  menuFrom = state.mode; state.mode = 'menu'; keys.clear(); input.mouseFire = false; hideNear();
  $('menu-close').textContent = menuFrom === 'home' ? 'Back to the anthill' : 'Back to the dungeon';
  const up = gear.bag.find((it) => itemScore(it) > itemScore(gear.equip[it.slot]));
  invSel = (up || gear.bag[0] || SLOTS.map((sl) => gear.equip[sl]).find(Boolean) || {}).id ?? null;
  skSel = sel || { kind: 'node', id: treeIds().find((id) => canLearn(id)) || treeIds()[0] };
  resetArm = 0; SFX.page();
  ui.menu.hidden = false; showTab(tab);
  focusTabContent();
}
function closeMenu() {
  if (state.mode !== 'menu') return;
  state.mode = menuFrom; ui.menu.hidden = true; homeUse = true; refreshHud(true); canvas.focus({ preventScroll: true });
}
function showTab(tab, focusTab = false) { // switch tabs; focusTab moves focus onto the tab itself
  if (menuTab !== tab && state.mode === 'menu') SFX.select();
  menuTab = tab;
  for (const t of MENU_TABS) {
    const b = $(`tab-${t}`), on = t === tab;
    b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; ui[t].hidden = !on;
  }
  if (tab === 'inv') renderInv(); else renderSkills();
  renderTabBadges();
  if (focusTab) $(`tab-${tab}`).focus();
}
function focusTabContent() {
  const el = menuTab === 'inv' ? ui.inv.querySelector('.inv-item.sel') : ui.skills.querySelector('.sk-node.sel, .sk-slot.sel');
  (el || $(`tab-${menuTab}`)).focus({ preventScroll: true });
}
function renderTabBadges() {
  const pts = freePoints(), up = hasUpgrade();
  $('tab-pts').hidden = !pts; $('tab-pts').textContent = pts;
  $('tab-skills').setAttribute('aria-label', pts ? `Skills: ${pts} point${pts === 1 ? '' : 's'} to spend` : 'Skills');
  $('tab-inv-dot').hidden = !up;
  $('tab-inv').setAttribute('aria-label', up ? 'Inventory: an upgrade is waiting' : 'Inventory');
}
$('menu-close').addEventListener('click', () => closeMenu());
document.querySelector('#menu [role=tablist]').addEventListener('click', (e) => {
  const b = e.target.closest('[role=tab]'); if (b) showTab(b.id.slice(4), true);
});
document.querySelector('#menu [role=tablist]').addEventListener('keydown', (e) => { // arrow keys move between tabs
  const i = MENU_TABS.indexOf(menuTab), n = MENU_TABS.length;
  const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault(); showTab(MENU_TABS[to], true);
});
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
  const t = Object.fromEntries(STAT_KEYS.map((k) => [k, (gear.total[k] || 0) + (skillT[k] || 0)]));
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
  if (b.dataset.id) { invSel = +b.dataset.id; renderInv(); ui.inv.querySelector(`[data-id="${invSel}"]`)?.focus(); return; }
  const it = findItem(invSel); if (!it) return;
  const act = b.dataset.inv, bi = gear.bag.indexOf(it);
  if (act === 'equip' && bi >= 0) { const cur = gear.equip[it.slot]; gear.equip[it.slot] = it; if (cur) gear.bag[bi] = cur; else gear.bag.splice(bi, 1); SFX.equip(); }
  else if (act === 'unequip' && gear.equip[it.slot] === it && gear.bag.length < BAG_SIZE) { gear.equip[it.slot] = null; gear.bag.push(it); SFX.equip(); }
  else if (act === 'scrap') {
    if (bi >= 0) gear.bag.splice(bi, 1); else if (gear.equip[it.slot] === it) gear.equip[it.slot] = null;
    const g = RARITY[it.rar].scrap; if (state.where === 'dungeon') { player.score += g; player.gold += g; } else save.gold += g; SFX.coin(); invSel = null;
  }
  recalcGear(); renderInv(); renderTabBadges(); if (state.where === 'home') writeSave();
  (ui.inv.querySelector(`[data-id="${invSel}"]`) || ui.inv.querySelector('.inv-item[data-id]') || $('tab-inv')).focus();
});

// ---------------------------------------------------------------- save data (kept in this browser)
const SAVE_KEY = 'colony-crawl-save-1';
const BED_HP = 800, WAKE_HP = 300, ESCAPE_BONUS = 200, MAX_POTIONS = 5, POTION_PRICE = 100;
const PRICE = [60, 180, 420, 850];
const freshRec = () => ({ runs: 0, clears: 0, deaths: 0, best: 0, fastest: 0, kills: 0, nests: 0, gold: 0, nights: 0, quests: 0 });
// Unlocks run in one line through every dungeon at each rating: Garden Wall 1, Rotting Log 1, Pantry 1, Wasp Nest 1,
// Garden Wall 2, Rotting Log 2 and so on. step: how many of those are open; escaping the newest one opens the next.
// open and max (how many shafts are open, each dungeon's top rating) follow from step; pick: the rating last chosen;
// best: highest rating escaped
const STEPS = DUNGEONS.length * MAX_STARS;
const stepOf = (d, s) => (s - 1) * DUNGEONS.length + d;
function syncDun(dn) {
  dn.step = clamp(Math.round(dn.step) || 1, 1, STEPS);
  dn.open = Math.min(DUNGEONS.length, dn.step);
  dn.max = DUNGEONS.map((_, d) => (d < dn.step ? Math.floor((dn.step - 1 - d) / DUNGEONS.length) + 1 : 0));
  return dn;
}
const freshDun = () => syncDun({ step: 1, pick: DUNGEONS.map(() => 1), best: DUNGEONS.map(() => 0), clears: DUNGEONS.map(() => 0), last: 0 });
const save = (() => {
  const base = { gold: 150, potions: 0, hero: 'barbarian', hp: {}, gear: {}, seen: {}, rec: freshRec(), stock: null, prog: {}, dun: freshDun(), quest: null, board: null };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && typeof s === 'object' && s.rec) {
      const dun = { ...freshDun(), ...s.dun };
      if (!s.dun && s.rec.clears) Object.assign(dun, { best: [1, 0, 0, 0], clears: [s.rec.clears, 0, 0, 0] }); // saves from before the four dungeons: their escapes count for the first
      if (!s.dun?.step) dun.step = Math.max(1, ...dun.best.map((b, d) => (b ? stepOf(d, b) + 2 : 0))); // saves from before the single unlock line: open up to just past the hardest escape
      syncDun(dun);
      return { ...base, ...s, rec: { ...freshRec(), ...s.rec }, dun };
    }
  } catch (e) { /* storage blocked or unreadable: start fresh */ }
  return base;
})();
function writeSave() {
  save.potions = player.potions;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage blocked or full: play on without saving */ }
}
{ // carry on numbering items after the saved ones
  const all = [...Object.values(save.gear).flatMap((g) => [...Object.values(g.equip), ...g.bag]), ...(save.stock?.items || [])];
  for (const it of all) if (it) itemId = Math.max(itemId, it.id);
}
if (HEROES[save.hero]) state.hero = save.hero;
player.potions = clamp(save.potions | 0, 0, MAX_POTIONS);
document.querySelector(`input[name=hero][value=${state.hero}]`).checked = true;
function restock() { // fresh goods after every trip down
  const items = [makeItem('shop', 'weapon'), makeItem('shop', 'armour'), makeItem('shop', 'charm'), makeItem('shop')];
  for (const it of items) it.price = Math.round((PRICE[it.rar] + itemScore(it) * 3) / 5) * 5;
  save.stock = { hero: state.hero, items };
}
function loadHero(k) { // each hero keeps their own gear and health
  state.hero = k; save.hero = k;
  if (!save.gear[k]) save.gear[k] = { equip: { weapon: makeItem('shop', 'weapon', 0), armour: makeItem('shop', 'armour', 0), charm: null }, bag: [] };
  gear.equip = save.gear[k].equip; gear.bag = save.gear[k].bag; recalcGear(); recalcSkills();
  player.hp = save.hp[k] ?? BED_HP;
  if (!save.stock || save.stock.hero !== k) restock();
}

// ---------------------------------------------------------------- levels and the skill tree
// Each hero levels up on their own. Experience comes from insects, nests and escapes, and every
// level after the first gives a skill point. Each class has its own tree: three branches of passive
// boosts and six abilities. Learned abilities go in two slots beside the hero's own special.
const MAX_LEVEL = 12, ESCAPE_XP = 300, LEVEL_HP = 150;
const xpNeed = (l) => 200 * l;
function levelOf(xp) {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpNeed(l)) { xp -= xpNeed(l); l++; }
  return { level: l, into: l < MAX_LEVEL ? xp : 0, need: l < MAX_LEVEL ? xpNeed(l) : 0 };
}
const svgI = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PLUS_SVG = svgI('<path d="M12 6v12M6 12h12"/>');
const SPECIAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>';
// what each passive stat does, in words
const STAT_FX = {
  dmg: (v) => `+${v}% damage`,
  armor: (v) => `${v}% less harm`,
  speed: (v) => `+${v}% move speed`,
  haste: (v) => `+${v}% attack speed`,
  cdr: (v) => `specials and abilities recharge ${v}% faster`,
  hearty: (v) => `food heals ${v}% more, health drains ${Math.round(v * 0.8)}% slower`,
  potion: (v) => `potions ${v}% stronger`,
  lifesteal: (v) => `heal ${v}% of the melee damage you deal`,
  reach: (v) => `+${v}% melee reach`,
  thorns: (v) => `biters take ${v}% of their bite back`,
  pierce: (v) => `bolts pass through ${v} more insect${v === 1 ? '' : 's'}`,
  crit: (v) => `${v}% chance of a double-damage hit`,
};
const IC = {
  jaws: '<path d="M5 4c0 7 3 11 7 12M19 4c0 7-3 11-7 12M8 9l2 1.2M16 9l-2 1.2"/>',
  plates: '<path d="M4 7.5 12 4l8 3.5M4 12.5 12 9l8 3.5M4 17.5 12 14l8 3.5"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M12 3.5v17M4.5 11h15"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  mend: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M12 9.5v6M9 12.5h6"/>',
  legs: '<circle cx="12" cy="12" r="2.4"/><path d="M10 10 6 5M14 10l4-5M9.6 12H4M14.4 12H20M10 14l-4 5M14 14l4 5"/>',
  dash: '<path d="M13 5l7 7-7 7M4 8h7M2 12h12M4 16h7"/>',
  hourglass: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/>',
  pod: '<circle cx="12" cy="15.5" r="4"/><path d="M9.5 8c0-2 2-2 2-4M13.5 8.5c0-2 2-2 2-4M5 12c1-1 2-1 3 0M16 12c1-1 2-1 3 0"/>',
  slam: '<path d="M3 20h18M12 3v6M6.5 6l2.5 4M17.5 6 15 10M4 16l3-2.5 2.5 3 2.5-4.5 2.5 4.5 2.5-3 3 2.5"/>',
  cry: '<path d="M4 10v4h3l5 4V6l-5 4z"/><path d="M15.5 9 19 7M15.5 12H20M15.5 15l3.5 2"/>',
  chev: '<path d="M5 6l6 6-6 6M12 6l6 6-6 6"/>',
  drop: '<path d="M12 3c3.5 4.5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.5 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-3.5 3-5.5 3.5-9 2 1.5 3 3.5 3 5.5 1-1 1.5-2.2 1.5-3.5 2.5 2 5 4.5 5 7.5 0 3.4-2.5 5.5-6.5 5.5z"/>',
  reach: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
  axe: '<path d="M5 20 15 9"/><path d="M12.5 6.5c2.5-2.5 6-2.5 7.5-1-.2 3.4-2.4 6-5.5 6.4z"/>',
  arc: '<path d="M4 17a9 9 0 0 1 16 0"/><path d="M12 8V4M6.6 10.3 4.3 8M17.4 10.3 19.7 8"/>',
  leap: '<path d="M3 21h18"/><path d="M4 18c2.5-9 13.5-9 16 0"/><path d="M16.5 15.5 20 18l-3.8 1.2"/>',
  sword: '<path d="M20 4 9 15M20 4h-4.5M20 4v4.5M7 13l4 4M4.5 19.5l3-3"/>',
  flurry: '<path d="M5 19 19 5M4 13l8-8M11 20l8-8"/>',
  thorns: '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19"/>',
  banner: '<path d="M6 21V3"/><path d="M6 4h12l-3 4 3 4H6"/>',
  wing: '<path d="M3 16c4-8 10-11 18-12-2 7-7 13-14 13"/><path d="M8 12h6M6 16h4"/>',
  spark: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
  nova: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/>',
  pierce: '<path d="M2 12h17M15 8l4 4-4 4"/><path d="M8 7v10M12.5 7v10" stroke-dasharray="2 2.5"/>',
  meteor: '<circle cx="15" cy="15" r="4.5"/><path d="M3 3l8 8M7.5 3l5 5M3 7.5l5 5"/>',
  flask: '<path d="M9.5 3h5M10.5 3v5.2a7 7 0 1 0 3 0V3"/><path d="M7.5 15h9"/>',
  blink: '<circle cx="6" cy="18" r="2.2" stroke-dasharray="2 2"/><path d="M8 16l8-8"/><path d="M12 7h5v5"/><circle cx="18.5" cy="5.5" r="1.6"/>',
  mirror: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="16" cy="8" r="3" stroke-dasharray="2 2"/><path d="M15.5 14c3.2.2 5.5 2.6 5.5 6" stroke-dasharray="2 2"/>',
  arrowhead: '<path d="M4 20 17 7M12 5.5 19.5 4.5 18.5 12"/><path d="M4 16v4h4"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  rain: '<path d="M6 3v9M12 3v12M18 3v9M4 10l2 2 2-2M10 13l2 2 2-2M16 10l2 2 2-2M3 21h18"/>',
  smoke: '<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5z"/>',
  leaf: '<path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14z"/><path d="M5 19 13 11"/>',
};
const pas = (name, stat, per, max, desc, icon) => ({ name, stat, per, max, fx: (r) => STAT_FX[stat](per * r), desc, icon: svgI(IC[icon]) });
const abl = (name, cd, use, desc, icon) => ({ name, cd, use, desc, icon: svgI(IC[icon]) });

// ---- ability mechanics; each class's abilities are built from these with their own numbers and looks
let decoy = null, zones = [];
function hitArea(x, z, r, dmg, nestDmg, { slow = 0, push = 2 } = {}) {
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) || 1;
    if (d < r + e.r) { if (slow) e.slow = slow; damageEnemy(e, dmg, (dx / d) * push, (dz / d) * push); }
  }
  for (const n of nests) if (n.alive && Math.hypot(n.x - x, n.z - z) < r + 0.6) damageNest(n, nestDmg);
}
function aheadPoint(dist, dx, dz) { // up to dist along a direction, stopping short of walls and doors
  let x = player.x, z = player.z;
  for (let d = 0.25; d <= dist; d += 0.25) { const nx = player.x + dx * d, nz = player.z + dz * d; if (blocksShot(toTile(nx), toTile(nz))) break; x = nx; z = nz; }
  return [x, z];
}
const faceDir = () => [Math.sin(player.face), Math.cos(player.face)];
const moveDir = () => { const l = Math.hypot(input.mx, input.mz); return l < 0.2 ? faceDir() : [input.mx / l, input.mz / l]; };
const aimDir = (range) => { const d = aimAssist(...faceDir(), range); player.face = Math.atan2(d[0], d[1]); heroes[state.hero].atk = 1; return d; };
const mkLook = (fn) => { const g = new THREE.Group(); fn(g); return g; };
const LOOK = {
  pod: mkLook((g) => kit(g, [P('gloss', SPH, 0x7a3a64, [0, 0.24, 0], [0, 0, 0], [0.26, 0.24, 0.26]), P('glow', SPH, hdr(0xff7ad8, 2.6), [0, 0.36, 0], [0, 0, 0], 0.12), P('matte', CONE, 0x5a7a3a, [0, 0.5, 0], [0, 0, 0], [0.05, 0.12, 0.05])], false)),
  banner: mkLook((g) => kit(g, [P('matte', CYL, 0x6a4a2a, [0, 0.9, 0], [0, 0, 0], [0.035, 1.8, 0.035]), P('cloth', BOX, 0x2a5aa8, [0.3, 1.45, 0], [0, 0, 0], [0.56, 0.62, 0.03]), P('cloth', BOX, 0xe8c050, [0.3, 1.45, 0.02], [0, 0, 0.785], [0.18, 0.18, 0.02]), P('glow', SPH, hdr(0xffe08a, 2.6), [0, 1.86, 0], [0, 0, 0], 0.08), P('metal', CYL, 0xb8bcc4, [0, 0.06, 0], [0, 0, 0], [0.16, 0.12, 0.16])], false)),
  meteor: mkLook((g) => kit(g, [P('glow', SPH, hdr(0xff8a3a, 3.2), [0, 0, 0], [0, 0, 0], 0.42), P('glow', SPH, hdr(0xffe0a0, 3.2), [0, 0, 0], [0, 0, 0], 0.24)], false)),
};
SHOT_LOOK.axe = mkLook((g) => { const s = new THREE.Group(); g.add(s); kit(s, [P('leather', CYL, 0x6a4a2a, [0, 0, 0], [0, 0, 0], [0.03, 0.8, 0.03]), P('metal', BOX, 0xb8bcc4, [0.16, 0.28, 0], [0, 0, 0], [0.32, 0.26, 0.035]), P('iron', BOX, 0x5a5a62, [0.02, 0.28, 0], [0, 0, 0], [0.08, 0.14, 0.06])], false); });
SHOT_LOOK.bigarrow = (() => { const g = SHOT_LOOK.arrow.clone(); g.scale.setScalar(1.8); return g; })();
const GHOST = new THREE.MeshBasicMaterial({ color: hdr(0xb88aff, 0.9), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
function ghostOfHero() { // a see-through copy of the hero, for Mirror Image
  const R = heroes[state.hero].root, g = new THREE.Group(), inv = new THREE.Matrix4();
  R.updateMatrixWorld(true); inv.copy(R.matrixWorld).invert();
  R.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; const m = new THREE.Mesh(o.geometry, GHOST); m.matrix.multiplyMatrices(inv, o.matrixWorld); m.matrix.decompose(m.position, m.quaternion, m.scale); g.add(m); });
  g.rotation.y = player.face; return g;
}
const AB = {
  quake: (o) => () => { // a blast all around the hero
    const dm = G.dmg();
    SFX[o.sfx](); view.shake = Math.max(view.shake, o.shake ?? 0.4); heroes[state.hero].atk = 1;
    ringFX(player.x, player.z, o.r, o.color);
    if (o.frost) burst(player.x, 0.5, player.z, REDUCED ? 12 : 34, o.color, { speed: 7, size: 0.14, life: 0.55, up: 0.8, grav: 0.5 });
    else burst(player.x, 0.2, player.z, REDUCED ? 10 : 26, 0xb8a890, { glow: false, speed: 5, up: 0.6, grav: 3, size: 0.4, life: 0.8, alpha: 0.5, grow: 1.2 });
    hitArea(player.x, player.z, o.r, o.dmg * dm, o.nest * dm, { slow: o.slow });
  },
  fury: (o) => () => { // a battle cry
    player.fury = o.t; SFX.cry(); heroes[state.hero].atk = 1;
    ringFX(player.x, player.z, 2.4, o.color, 0.5);
    burst(player.x, 1.2, player.z, REDUCED ? 8 : 22, o.color, { speed: 3, size: 0.15, life: 0.6, up: 3 });
    popup(o.word, player.x, 2.3, player.z, 'bad');
  },
  shell: (o) => () => { // a ward that soaks up harm
    player.shield = o.amt; player.shieldT = o.t; SFX.shield();
    bubble.material.uniforms.uC.value.set(o.color); bubble.material.uniforms.uHit.value = 1;
    burst(player.x, 1, player.z, REDUCED ? 6 : 18, o.color, { speed: 2, size: 0.14, life: 0.6, up: 1.5 });
  },
  regen: (o) => () => { // healing over a few seconds
    player.regen = o.t; player.regenRate = o.amt / o.t; player.regenColor = o.color; SFX.mend();
    popup(`+${o.amt} health`, player.x, 2.2, player.z, 'hp');
    burst(player.x, 0.6, player.z, REDUCED ? 6 : 16, o.color, { speed: 1.6, size: 0.14, life: 0.8, up: 2.5, grav: 0 });
  },
  dash: () => () => { // a quick dodge
    const [dx, dz] = moveDir();
    Object.assign(player, { roll: 0.2, rollX: dx, rollZ: dz, face: Math.atan2(dx, dz), invuln: Math.max(player.invuln, 0.32) });
    SFX.scuttle();
  },
  blink: (o) => () => { // vanish and reappear further on
    const [dx, dz] = moveDir(), [x, z] = aheadPoint(o.dist, dx, dz);
    burst(player.x, 0.9, player.z, REDUCED ? 8 : 22, 0xc8a0ff, { speed: 2.5, size: 0.14, life: 0.5, up: 1 });
    player.x = x; player.z = z; player.face = Math.atan2(dx, dz); collideCircle(player, player.r);
    player.invuln = Math.max(player.invuln, 0.4); heroes[state.hero].root.position.set(player.x, 0, player.z);
    burst(player.x, 0.9, player.z, REDUCED ? 8 : 22, 0xc8a0ff, { speed: 2.5, size: 0.14, life: 0.5, up: 1 });
    ringFX(player.x, player.z, 1.4, 0xb88aff, 0.35); SFX.blink();
  },
  lure: (o) => () => { // something insects chase, which bursts after a while
    const [fx, fz] = faceDir(), [x, z] = aheadPoint(4, fx, fz);
    if (decoy) popDecoy();
    const obj = o.look === 'mirror' ? ghostOfHero() : LOOK[o.look].clone();
    obj.position.set(x, 0, z); if (o.look === 'banner') obj.rotation.y = FACE_CAM + Math.PI / 2;
    dynRoot.add(obj); heroes[state.hero].atk = 1;
    decoy = { x, z, t: 5, obj, dmg: o.dmg, color: o.color, look: o.look }; SFX[o.sfx]();
    burst(x, 0.4, z, 12, o.color, { speed: 2, size: 0.12, life: 0.5, up: 2 });
  },
  rage: (o) => () => { // take less harm; kills heal
    player.rage = o.t; SFX.rage(); heroes[state.hero].atk = 1; view.shake = Math.max(view.shake, 0.2);
    ringFX(player.x, player.z, 2.6, 0xff5030, 0.5);
    burst(player.x, 1, player.z, REDUCED ? 8 : 24, 0xff6a2a, { speed: 3, size: 0.15, life: 0.7, up: 3 });
    popup('Berserk!', player.x, 2.3, player.z, 'bad');
  },
  throw: (o) => () => { // one heavy missile that passes through every insect in its path
    const [fx, fz] = aimDir(12), obj = SHOT_LOOK[o.look].clone(); dynRoot.add(obj);
    const sx = player.x + fx * 0.6, sz = player.z + fz * 0.6;
    obj.position.set(sx, 0.95, sz); obj.rotation.y = Math.atan2(fx, fz);
    shots.push({ obj, x: sx, z: sz, y: 0.95, vx: fx * o.speed, vz: fz * o.speed, life: o.life, dmg: o.dmg * G.dmg(), r: o.r, pierce: 99, kind: o.look, hit: new Set(), foe: false });
    SFX[o.sfx]();
  },
  leap: (o) => () => { // jump forward and crash down
    const [dx, dz] = moveDir(), [x1, z1] = aheadPoint(o.dist, dx, dz);
    player.leap = { t: 0, dur: 0.45, x0: player.x, z0: player.z, x1, z1, o };
    player.face = Math.atan2(dx, dz); player.invuln = Math.max(player.invuln, 0.5); heroes[state.hero].atk = 1; SFX.jump();
    burst(player.x, 0.2, player.z, REDUCED ? 6 : 14, 0xb8a890, { glow: false, speed: 2, up: 0.6, grav: 1, size: 0.35, life: 0.6, alpha: 0.4, grow: 1.2 });
  },
  flurry: (o) => () => { player.flurry = { n: o.hits, t: 0, o }; }, // quick strokes, one after another
  zone: (o) => () => { // a strike on a spot ahead (on the insect you face, if there is one): a meteor or a rain of arrows
    const [fx, fz] = aimDir(12);
    let best = o.dist + 2, dist = o.dist;
    for (const e of enemies) {
      if (!e.alive) continue;
      const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
      if (d < best && d > 0.5 && (dx * fx + dz * fz) / d > 0.85) { best = d; dist = Math.min(d, o.dist + 2); }
    }
    const [x, z] = aheadPoint(dist, fx, fz);
    const obj = o.kind === 'meteor' ? LOOK.meteor.clone() : null;
    if (obj) { obj.position.set(x - 2, 9, z - 2); dynRoot.add(obj); }
    zones.push({ x, z, o, age: 0, n: o.ticks, next: o.delay, obj, dm: G.dmg() });
    ringFX(x, z, o.r, o.color, o.delay + 0.25); SFX[o.sfx]();
  },
  smoke: (o) => () => { // vanish from the insects' sight
    player.hidden = o.t; SFX.smoke();
    burst(player.x, 0.6, player.z, REDUCED ? 10 : 36, 0x8a8478, { glow: false, speed: 3, up: 1, grav: 0, drag: 3, size: 0.6, life: 1.4, alpha: 0.6, grow: 2 });
  },
};

// ---- the four class trees: three branches each of passive boosts (some with ranks) and abilities
const SKILLS = {
  // Barbarian
  ba_heavy: pas('Heavy Swings', 'dmg', 6, 3, 'Every axe blow hits harder.', 'jaws'),
  ba_slam: abl('Ground Slam', 10, AB.quake({ r: 3.6, dmg: 55, nest: 30, slow: 3, color: 0xff9a5a, sfx: 'tremor' }), 'Slam the ground. Insects close by take a heavy blow and crawl at half speed for 3 seconds.', 'slam'),
  ba_thirst: pas('Bloodthirst', 'lifesteal', 8, 2, 'Every axe blow that lands heals you a little.', 'drop'),
  ba_warcry: abl('War Cry', 22, AB.fury({ t: 6, color: 0xff5a3a, word: 'War cry!' }), 'A roar that lasts 6 seconds: 35% more damage and attacks a third faster.', 'cry'),
  ba_hide: pas('Thick Hide', 'armor', 4, 3, 'Take less harm from every bite and spit.', 'plates'),
  ba_wind: abl('Second Wind', 25, AB.regen({ amt: 240, t: 4, color: 0x9cff8a }), 'Catch your breath and heal 240 health over 4 seconds.', 'mend'),
  ba_belly: pas('Iron Belly', 'hearty', 25, 2, 'More from every meal and a slower health drain.', 'heart'),
  ba_berserk: abl('Berserk', 24, AB.rage({ t: 8 }), 'For 8 seconds take 40% less harm, and every insect you defeat heals 25 health.', 'flame'),
  ba_reach: pas('Long Arms', 'reach', 10, 3, 'Your axe reaches further.', 'reach'),
  ba_axe: abl('Axe Throw', 8, AB.throw({ look: 'axe', dmg: 60, speed: 15, life: 0.75, r: 0.5, sfx: 'throwAxe' }), 'Hurl a spare axe. It spins through every insect in its path.', 'axe'),
  ba_cleave: pas('Cleave', 'haste', 7, 2, 'Swing your axe faster.', 'arc'),
  ba_leap: abl('Leap', 14, AB.leap({ dist: 5, r: 2.8, dmg: 70, nest: 40 }), 'Leap up to 5 paces the way you are moving and crash down on the insects there. Nothing can hurt you in the air.', 'leap'),
  // Valkyrie
  va_wall: pas('Shield Wall', 'armor', 4, 3, 'Your shield turns aside more of every bite.', 'plates'),
  va_aegis: abl('Aegis', 18, AB.shell({ amt: 180, t: 8, color: 0x8ac8ff }), 'A shining ward that soaks up the next 180 harm. It lasts up to 8 seconds.', 'shield'),
  va_thorns: pas('Spiked Shield', 'thorns', 50, 2, 'Insects that bite you are hurt in turn.', 'thorns'),
  va_banner: abl('Rally Banner', 16, AB.lure({ look: 'banner', color: 0xffd36a, dmg: 80, sfx: 'banner' }), 'Plant a banner a few paces ahead. Insects nearby rush at it, and after 5 seconds it bursts with light.', 'banner'),
  va_keen: pas('Keen Edge', 'dmg', 6, 3, 'Every sword stroke hits harder.', 'sword'),
  va_flurry: abl('Blade Flurry', 7, AB.flurry({ hits: 3, dmg: 34, reach: 2.3 }), 'Three lightning-fast sword strokes at the insects in front of you.', 'flurry'),
  va_rhythm: pas('Battle Rhythm', 'haste', 7, 2, 'Strike faster.', 'chev'),
  va_call: abl('Valkyrie’s Call', 22, AB.fury({ t: 6, color: 0xffb86a, word: 'For the colony!' }), 'A battle call that lasts 6 seconds: 35% more damage and attacks a third faster.', 'cry'),
  va_fleet: pas('Fleet Foot', 'speed', 4, 3, 'Move faster.', 'wing'),
  va_step: abl('Sidestep', 5, AB.dash(), 'A quick dodge the way you are moving. Nothing can hurt you mid-dodge.', 'dash'),
  va_focus: pas('Focus', 'cdr', 8, 2, 'A clear head: everything recharges sooner.', 'hourglass'),
  va_bless: abl('Blessing', 25, AB.regen({ amt: 260, t: 4, color: 0xffe08a }), 'A warm light that heals 260 health over 4 seconds.', 'mend'),
  // Wizard
  wi_arcane: pas('Arcane Power', 'dmg', 6, 3, 'Bolts and spells hit harder.', 'spark'),
  wi_nova: abl('Frost Nova', 11, AB.quake({ r: 3.8, dmg: 45, nest: 25, slow: 4, color: 0x9ae8ff, sfx: 'nova', frost: true, shake: 0.15 }), 'A ring of frost bursts out. Insects close by are hurt and crawl at half speed for 4 seconds.', 'nova'),
  wi_pierce: pas('Piercing Bolts', 'pierce', 1, 2, 'Your bolts pass through more insects.', 'pierce'),
  wi_meteor: abl('Meteor', 18, AB.zone({ kind: 'meteor', dist: 6, r: 3.2, delay: 0.8, ticks: 1, every: 0, dmg: 140, nest: 70, color: 0xff8a3a, sfx: 'meteor' }), 'Call down a meteor on the insect you face, or a few paces ahead. It lands a moment later with a huge blast.', 'meteor'),
  wi_robes: pas('Warded Robes', 'armor', 4, 3, 'Take less harm from every bite and spit.', 'plates'),
  wi_mana: abl('Mana Shield', 18, AB.shell({ amt: 150, t: 8, color: 0xb88aff }), 'A shimmering ward that soaks up the next 150 harm. It lasts up to 8 seconds.', 'shield'),
  wi_lore: pas('Potion Lore', 'potion', 15, 2, 'Your potions blast harder.', 'flask'),
  wi_rejuv: abl('Rejuvenate', 25, AB.regen({ amt: 240, t: 4, color: 0xb8ffda }), 'Gentle magic that heals 240 health over 4 seconds.', 'mend'),
  wi_swift: pas('Swift Casting', 'haste', 7, 3, 'Cast bolts faster.', 'chev'),
  wi_blink: abl('Blink', 6, AB.blink({ dist: 5 }), 'Vanish and reappear up to 5 paces the way you are moving.', 'blink'),
  wi_focus: pas('Focus', 'cdr', 8, 2, 'A clear head: everything recharges sooner.', 'hourglass'),
  wi_mirror: abl('Mirror Image', 16, AB.lure({ look: 'mirror', color: 0xb88aff, dmg: 75, sfx: 'mirror' }), 'Leave a shimmering copy of yourself ahead. Insects nearby chase it, and after 5 seconds it bursts in arcane fire.', 'mirror'),
  // Archer
  ar_sharp: pas('Sharp Arrows', 'dmg', 6, 3, 'Every arrow hits harder.', 'arrowhead'),
  ar_pierce: abl('Piercing Shot', 8, AB.throw({ look: 'bigarrow', dmg: 90, speed: 28, life: 0.7, r: 0.35, sfx: 'bigshot' }), 'A heavy arrow that flies through every insect in a line.', 'pierce'),
  ar_deadeye: pas('Deadeye', 'crit', 10, 2, 'Any arrow or blow may land a double-damage hit.', 'target'),
  ar_rain: abl('Arrow Rain', 16, AB.zone({ kind: 'rain', dist: 6, r: 3, delay: 0.35, ticks: 8, every: 0.2, dmg: 20, nest: 10, color: 0xffe0a0, sfx: 'volley' }), 'Loose a storm of arrows at the insect you face, or a few paces ahead. They rain down for more than a second.', 'rain'),
  ar_light: pas('Light Step', 'speed', 4, 3, 'Move faster.', 'legs'),
  ar_tumble: abl('Tumble', 5, AB.dash(), 'A quick roll the way you are moving. Nothing can hurt you mid-roll.', 'dash'),
  ar_draw: pas('Quick Draw', 'haste', 7, 2, 'Shoot faster.', 'chev'),
  ar_lure: abl('Scent Lure', 16, AB.lure({ look: 'pod', color: 0xff7ad8, dmg: 70, sfx: 'lure' }), 'Toss a scent pod ahead. Insects nearby chase it, and after 5 seconds it bursts.', 'pod'),
  ar_leather: pas('Leather Guard', 'armor', 4, 3, 'Take less harm from every bite and spit.', 'plates'),
  ar_herbs: abl('Healing Herbs', 25, AB.regen({ amt: 240, t: 4, color: 0x9cff8a }), 'Chew healing herbs: 240 health over 4 seconds.', 'leaf'),
  ar_forager: pas('Forager', 'hearty', 25, 2, 'More from every meal and a slower health drain.', 'heart'),
  ar_smoke: abl('Smoke Bomb', 18, AB.smoke({ t: 4 }), 'Vanish in a cloud of smoke. For 4 seconds insects lose track of you and cannot bite.', 'smoke'),
};
const TREES = {
  barbarian: [
    { name: 'Fury', color: '#ff7a4a', nodes: ['ba_heavy', 'ba_slam', 'ba_thirst', 'ba_warcry'] },
    { name: 'Hide', color: '#e0b070', nodes: ['ba_hide', 'ba_wind', 'ba_belly', 'ba_berserk'] },
    { name: 'Brute', color: '#f0789a', nodes: ['ba_reach', 'ba_axe', 'ba_cleave', 'ba_leap'] },
  ],
  valkyrie: [
    { name: 'Shield', color: '#8ac8ff', nodes: ['va_wall', 'va_aegis', 'va_thorns', 'va_banner'] },
    { name: 'Blade', color: '#ffb86a', nodes: ['va_keen', 'va_flurry', 'va_rhythm', 'va_call'] },
    { name: 'Wings', color: '#9ae8c8', nodes: ['va_fleet', 'va_step', 'va_focus', 'va_bless'] },
  ],
  wizard: [
    { name: 'Storm', color: '#8ae8ff', nodes: ['wi_arcane', 'wi_nova', 'wi_pierce', 'wi_meteor'] },
    { name: 'Ward', color: '#b88aff', nodes: ['wi_robes', 'wi_mana', 'wi_lore', 'wi_rejuv'] },
    { name: 'Mind', color: '#ff9ae0', nodes: ['wi_swift', 'wi_blink', 'wi_focus', 'wi_mirror'] },
  ],
  archer: [
    { name: 'Marksman', color: '#ff9a6a', nodes: ['ar_sharp', 'ar_pierce', 'ar_deadeye', 'ar_rain'] },
    { name: 'Ranger', color: '#9ae87a', nodes: ['ar_light', 'ar_tumble', 'ar_draw', 'ar_lure'] },
    { name: 'Survival', color: '#e0b070', nodes: ['ar_leather', 'ar_herbs', 'ar_forager', 'ar_smoke'] },
  ],
};
const TIER_LV = [1, 2, 4, 6];
const NODE_AT = {};
for (const [hero, tree] of Object.entries(TREES)) tree.forEach((b) => b.nodes.forEach((id, tier) => { NODE_AT[id] = { b, tier, hero }; }));
const treeOf = (k = state.hero) => TREES[k];
const treeIds = (k = state.hero) => TREES[k].flatMap((b) => b.nodes);
function prog(k = state.hero) { // a hero's experience, learned skills and slotted abilities
  const p = (save.prog[k] ||= { xp: 0, ranks: {}, slots: [null, null] });
  if (!Array.isArray(p.slots) || p.slots.length !== 2) p.slots = [null, null];
  return p;
}
const rankOf = (id, p = prog()) => p.ranks[id] || 0;
const spentPts = (p) => Object.values(p.ranks).reduce((a, b) => a + b, 0);
const freePoints = (p = prog()) => Math.max(0, levelOf(p.xp).level - 1 - spentPts(p));
function needs(id, p = prog()) { // what still stands between the hero and this skill
  const { b, tier } = NODE_AT[id], out = [];
  if (tier > 0 && !rankOf(b.nodes[tier - 1], p)) out.push(`learn ${SKILLS[b.nodes[tier - 1]].name}`);
  if (levelOf(p.xp).level < TIER_LV[tier]) out.push(`reach level ${TIER_LV[tier]}`);
  return out;
}
const canLearn = (id, p = prog()) => rankOf(id, p) < (SKILLS[id].max || 1) && !needs(id, p).length && freePoints(p) > 0;
function recalcSkills() {
  const k = state.hero, p = prog(k);
  for (const id of Object.keys(p.ranks)) if (NODE_AT[id]?.hero !== k) delete p.ranks[id]; // skills from before the class trees are refunded
  p.slots = p.slots.map((id) => (id && NODE_AT[id]?.hero === k && SKILLS[id].cd && rankOf(id, p) ? id : null));
  for (const s in skillT) skillT[s] = 0;
  for (const [id, r] of Object.entries(p.ranks)) { const sk = SKILLS[id]; if (sk.stat) skillT[sk.stat] += sk.per * r; }
}
function gainXp(n) {
  const p = prog(), before = levelOf(p.xp).level;
  p.xp += n; player.xpRun = (player.xpRun || 0) + n;
  const lv = levelOf(p.xp).level;
  if (lv <= before) return;
  player.hp += LEVEL_HP * (lv - before);
  SFX.levelup(); flash.set(1, 0.85, 0.4, REDUCED ? 0.08 : 0.25);
  ringFX(player.x, player.z, 3, 0xffd36a, 0.7);
  burst(player.x, 1, player.z, REDUCED ? 12 : 30, 0xffd36a, { speed: 3, size: 0.16, life: 0.9, up: 4, grav: 2 });
  popup(`Level ${lv}!`, player.x, 2.5, player.z, 'lvl');
  say(`Level ${lv}! +${LEVEL_HP} health and a skill point. Open the menu's Skills tab to spend it.`, 4200);
  writeSave();
}

// ---- using abilities from the two slots, and what they leave running
const RING_GOLD = heroRing.material.color.clone(), RING_FURY = new THREE.Color(hdr(0xff5a3a, 1.6)), RING_RAGE = new THREE.Color(hdr(0xff8a2a, 1.6)), RING_HID = new THREE.Color(0x6a665e);
function popDecoy() { // the lure bursts, hurting the insects it drew in
  const d = decoy; if (!d) return;
  decoy = null; dynRoot.remove(d.obj);
  const R = 3.2;
  SFX.pop(); ringFX(d.x, d.z, R, d.color); view.shake = Math.max(view.shake, 0.2);
  burst(d.x, 0.5, d.z, REDUCED ? 14 : 34, d.color, { speed: 5, size: 0.16, life: 0.6, up: 2 });
  hitArea(d.x, d.z, R, d.dmg * G.dmg(), d.dmg * 0.5 * G.dmg());
}
function slash(o) { // one stroke of Blade Flurry
  const [fx, fz] = aimDir(3.5), dm = G.dmg(), side = player.flurry.n % 2 ? 1 : -1;
  SFX.sword();
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz);
    if (d < o.reach + e.r && (dx * fx + dz * fz) / (d || 1) > 0.1) damageEnemy(e, o.dmg * dm, fx * 1.5, fz * 1.5);
  }
  for (const n of nests) { const dx = n.x - player.x, dz = n.z - player.z, d = Math.hypot(dx, dz); if (n.alive && d < o.reach + 0.9 && (dx * fx + dz * fz) / (d || 1) > 0.1) damageNest(n, o.dmg * 0.6 * dm); }
  const base = Math.atan2(fx, fz);
  if (!REDUCED) for (let i = 0; i < 9; i++) { const a = base + side * (i / 8 - 0.5) * 2; glowFX.emit(player.x + Math.sin(a) * o.reach * 0.75, 0.8 + i * 0.03, player.z + Math.cos(a) * o.reach * 0.75, 0, 0.2, 0, 0.2, 0.11, 0xffe8c0, 0.9); }
}
function useAbility(i) {
  if (state.mode !== 'play') return;
  const id = prog().slots[i];
  if (!id) { say(`Ability slot ${i + 1} is empty. Open the menu's Skills tab to fill it.`, 2400); return; }
  if ((player.abCd[id] || 0) > 0 || player.leap) return;
  player.abCd[id] = player.abMax[id] = SKILLS[id].cd * G.cdr();
  SKILLS[id].use(); refreshHud();
}
function resetAbilities() {
  Object.assign(player, { abCd: {}, abMax: {}, fury: 0, rage: 0, hidden: 0, shield: 0, shieldT: 0, regen: 0, regenRate: 0, roll: 0, leap: null, flurry: null, xpRun: 0 });
  decoy = null; zones = []; bubble.visible = false; heroRing.material.color.copy(RING_GOLD);
}
function updateZones(dt) {
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i], o = z.o;
    z.age += dt;
    if (z.obj) { // the meteor falls in at a slant
      const k = Math.min(1, z.age / o.delay);
      z.obj.position.set(z.x - 2 * (1 - k), lerp(9, 0.4, k * k), z.z - 2 * (1 - k));
      if (!REDUCED) glowFX.emit(z.obj.position.x, z.obj.position.y, z.obj.position.z, rand(-0.4, 0.4), rand(0.5, 1.5), rand(-0.4, 0.4), 0.45, 0.3, 0xff8a3a, 0.9);
    }
    if (z.age < z.next) continue;
    z.next += o.every || 1; z.n--;
    if (o.kind === 'meteor') {
      dynRoot.remove(z.obj); SFX.boom(); view.shake = Math.max(view.shake, 0.55); flash.set(1, 0.6, 0.25, REDUCED ? 0.08 : 0.25);
      ringFX(z.x, z.z, o.r, o.color, 0.6);
      burst(z.x, 0.5, z.z, REDUCED ? 16 : 48, 0xff9a4a, { speed: 7, size: 0.2, life: 0.8, up: 4, grav: 4 });
      burst(z.x, 0.3, z.z, REDUCED ? 8 : 20, 0x6a5a4a, { glow: false, speed: 3, up: 1, grav: 0.5, size: 0.6, life: 1.2, alpha: 0.5, grow: 1.5 });
    } else {
      SFX.arrow();
      for (let j = 0; j < (REDUCED ? 3 : 7); j++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * o.r; glowFX.emit(z.x + Math.sin(a) * r, 5, z.z + Math.cos(a) * r, 0, -24, 0, 0.2, 0.08, 0xffe8c0, 1, 0, 0); }
    }
    hitArea(z.x, z.z, o.r, o.dmg * z.dm, o.nest * z.dm, { push: o.kind === 'meteor' ? 3 : 0.3 });
    if (z.n <= 0) zones.splice(i, 1);
  }
}
function updateAbilities(dt) {
  const slots = prog().slots;
  for (const id in player.abCd) {
    if (player.abCd[id] <= 0) continue;
    player.abCd[id] = Math.max(0, player.abCd[id] - dt);
    if (player.abCd[id] === 0 && slots.includes(id)) SFX.ready();
  }
  player.fury = Math.max(0, player.fury - dt); player.rage = Math.max(0, player.rage - dt); player.hidden = Math.max(0, player.hidden - dt);
  heroRing.material.color.copy(player.hidden > 0 ? RING_HID : player.rage > 0 ? RING_RAGE : player.fury > 0 ? RING_FURY : RING_GOLD);
  if ((player.fury > 0 || player.rage > 0) && !REDUCED && Math.random() < dt * 14) glowFX.emit(player.x + rand(-0.4, 0.4), 0.3, player.z + rand(-0.4, 0.4), 0, rand(1, 2), 0, 0.5, 0.1, player.rage > 0 ? 0xff8a2a : 0xff6a3a, 0.9);
  if (player.hidden > 0 && !REDUCED && Math.random() < dt * 12) dustFX.emit(player.x + rand(-0.6, 0.6), rand(0.3, 1.2), player.z + rand(-0.6, 0.6), rand(-0.2, 0.2), 0.3, rand(-0.2, 0.2), 1.1, 0.5, 0x8a8478, 0.35, 0, 1, 1.5);
  if (player.regen > 0) {
    const h = Math.min(player.regen, dt); player.regen -= h; player.hp += player.regenRate * h;
    if (!REDUCED && Math.random() < dt * 10) glowFX.emit(player.x + rand(-0.4, 0.4), 0.4, player.z + rand(-0.4, 0.4), 0, rand(0.8, 1.6), 0, 0.7, 0.1, player.regenColor, 0.9);
  }
  if (player.shield > 0) { player.shieldT -= dt; if (player.shieldT <= 0) { player.shield = 0; SFX.shieldBreak(); } }
  bubble.visible = player.shield > 0;
  if (bubble.visible) {
    const u = bubble.material.uniforms;
    u.uHit.value = Math.max(0, u.uHit.value - dt * 4);
    u.uA.value = player.shieldT > 1.5 || REDUCED ? 1 : 0.45 + 0.55 * Math.abs(Math.sin(player.shieldT * 9));
    bubble.position.set(player.x, 0.85, player.z); bubble.scale.setScalar(1 + (REDUCED ? 0 : Math.sin(state.time * 5) * 0.02));
  }
  const R = heroes[state.hero];
  if (player.roll > 0) {
    const h = Math.min(player.roll, dt); player.roll -= h;
    for (let k = 0; k < 2; k++) { player.x += player.rollX * 9 * h; player.z += player.rollZ * 9 * h; collideCircle(player, player.r); }
    R.root.position.set(player.x, 0, player.z);
    if (!REDUCED) dustFX.emit(player.x + rand(-0.2, 0.2), 0.12, player.z + rand(-0.2, 0.2), 0, 0.4, 0, 0.45, 0.3, 0xb8a890, 0.4, 0, 2, 1.5);
  }
  if (player.leap) {
    const L = player.leap, k = Math.min(1, (L.t += dt) / L.dur);
    player.x = lerp(L.x0, L.x1, k); player.z = lerp(L.z0, L.z1, k);
    R.root.position.set(player.x, Math.sin(k * Math.PI) * 1.6, player.z);
    if (k >= 1) {
      player.leap = null; collideCircle(player, player.r); R.root.position.set(player.x, 0, player.z);
      const o = L.o, dm = G.dmg();
      SFX.tremor(); view.shake = Math.max(view.shake, 0.45); ringFX(player.x, player.z, o.r, 0xffb06a);
      burst(player.x, 0.2, player.z, REDUCED ? 10 : 26, 0xb8a890, { glow: false, speed: 5, up: 0.6, grav: 3, size: 0.4, life: 0.8, alpha: 0.5, grow: 1.2 });
      hitArea(player.x, player.z, o.r, o.dmg * dm, o.nest * dm, { slow: 1.5, push: 3 });
    }
  }
  if (player.flurry) { const F = player.flurry; F.t -= dt; if (F.t <= 0) { F.t = 0.13; slash(F.o); if (--F.n <= 0) player.flurry = null; } }
  updateZones(dt);
  if (decoy) {
    decoy.t -= dt;
    const s = 1 + (REDUCED ? 0 : Math.sin(decoy.t * (decoy.t < 1.5 ? 18 : 6)) * 0.06);
    decoy.obj.scale.setScalar(s);
    if (!REDUCED && Math.random() < dt * 9) glowFX.emit(decoy.x + rand(-0.3, 0.3), decoy.look === 'pod' ? 0.5 : 1.1, decoy.z + rand(-0.3, 0.3), rand(-0.3, 0.3), rand(0.6, 1.2), rand(-0.3, 0.3), 1, 0.12, decoy.color, 0.7);
    if (decoy.t <= 0) popDecoy();
  }
}

// ---- the menu's Skills tab
let skSel = { kind: 'node', id: 'ba_heavy' }, resetArm = 0, resetTimer = 0;
function renderSkills() {
  const p = prog(), L = levelOf(p.xp), pts = freePoints(p), def = HEROES[state.hero];
  $('sk-head').innerHTML = `<span>${esc(def.name)} &middot; Level <b>${L.level}</b></span><span>${L.need ? `${L.into} of ${L.need} experience to level ${L.level + 1}` : 'Highest level reached'}</span><span class="sk-pts${pts ? ' on' : ''}"><b>${pts}</b> skill point${pts === 1 ? '' : 's'}</span>`;
  $('sk-xp').style.transform = `scaleX(${L.need ? L.into / L.need : 1})`;
  const slotBtn = (i) => {
    const id = p.slots[i], sel = skSel.kind === 'slot' && skSel.id === i;
    return `<button type="button" class="sk-slot${sel ? ' sel' : ''}${id ? '' : ' empty'}" data-slot="${i}" aria-pressed="${sel}" style="--bc:${id ? NODE_AT[id].b.color : '#8a7a5c'}"><span class="ic">${id ? SKILLS[id].icon : PLUS_SVG}</span><span class="nm">${id ? esc(SKILLS[id].name) : 'Empty slot'}<small>Slot ${i + 1} &middot; ${IS_TOUCH ? 'round button' : `key ${i + 1}`}</small></span></button>`;
  };
  $('sk-slots').innerHTML = `<div class="sk-slot fixed" style="--bc:#f2c45a"><span class="ic">${SPECIAL_SVG}</span><span class="nm">${esc(def.special.name)}<small>Special &middot; ${IS_TOUCH ? 'Special button' : 'R or Shift'}</small></span></div>${slotBtn(0)}${slotBtn(1)}`;
  $('sk-tree').innerHTML = treeOf().map((b) => `<div class="sk-branch" style="--bc:${b.color}"><h4>${b.name}</h4>${b.nodes.map((id, tier) => {
    const sk = SKILLS[id], r = rankOf(id, p), max = sk.max || 1, nd = needs(id, p);
    const st = r >= max ? 'has' : canLearn(id, p) ? 'can' : nd.length ? 'locked' : r ? 'part' : 'open';
    const sel = skSel.kind === 'node' && skSel.id === id;
    const label = `${sk.name}, ${sk.cd ? 'ability' : 'passive'}, ${max > 1 ? `rank ${r} of ${max}` : r ? 'learned' : 'not learned'}${st === 'can' ? ', can learn now' : nd.length ? `, needs: ${nd.join(' and ')}` : ''}`;
    const pips = max > 1 ? `<span class="rk">${Array.from({ length: max }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('')}</span>` : `<span class="rk">${sk.cd ? 'Ability' : ''}</span>`;
    return `<button type="button" class="sk-node ${st}${sel ? ' sel' : ''}${sk.cd ? ' ab' : ''}" data-node="${id}" aria-pressed="${sel}" aria-label="${esc(label)}"><span class="ic">${sk.icon}</span><span class="nm">${esc(sk.name)}</span>${pips}${st === 'locked' && L.level < TIER_LV[tier] ? `<span class="lv">Lv ${TIER_LV[tier]}</span>` : ''}</button>`;
  }).join('')}</div>`).join('');
  const d = $('sk-detail');
  if (skSel.kind === 'slot') {
    const i = skSel.id, cur = p.slots[i], learned = treeIds().filter((id) => SKILLS[id].cd && rankOf(id, p));
    let h = `<h4>Ability slot ${i + 1}</h4><p class="meta">${cur ? `Holds ${esc(SKILLS[cur].name)}` : 'Empty'} &middot; ${IS_TOUCH ? 'a round button beside Attack' : `press ${i + 1} in the dungeon`}</p>`;
    if (!learned.length) h += '<p>Learn an ability to fill this slot. The second and fourth skills in each branch are abilities.</p>';
    else h += `<p class="meta">Choose an ability for this slot:</p><div class="sk-pick">${learned.map((id) => `<button type="button" class="sk-slot${cur === id ? ' sel' : ''}" data-sk="put" data-id="${id}" aria-pressed="${cur === id}" style="--bc:${NODE_AT[id].b.color}"><span class="ic">${SKILLS[id].icon}</span><span class="nm">${esc(SKILLS[id].name)}<small>${p.slots[1 - i] === id ? `In slot ${2 - i}: swaps over` : `${Math.round(SKILLS[id].cd * G.cdr())} s recharge`}</small></span></button>`).join('')}</div>`;
    if (cur) h += '<div class="actions"><button type="button" class="btn" data-sk="clear">Clear slot</button></div>';
    d.innerHTML = h;
  } else {
    const id = skSel.id, sk = SKILLS[id], { b } = NODE_AT[id], r = rankOf(id, p), max = sk.max || 1, nd = needs(id, p);
    let h = `<h4 style="color:${b.color}">${esc(sk.name)}</h4><p class="meta">${b.name} &middot; ${sk.cd ? `Ability &middot; ${Math.round(sk.cd * G.cdr())} s recharge` : `Passive &middot; rank ${r} of ${max}`}</p><p>${esc(sk.desc)}</p>`;
    if (sk.stat) h += `<ul><li>Now: ${r ? sk.fx(r) : 'not learned yet'}</li>${r < max ? `<li>Next rank: ${sk.fx(r + 1)}</li>` : ''}</ul>`;
    if (nd.length) h += `<p class="tip">To learn it, ${nd.join(' and ')}.</p>`;
    else if (r < max && !pts) h += '<p class="tip">No skill points left. Earn experience in the dungeon to level up.</p>';
    const acts = [];
    if (r < max) acts.push(`<button type="button" class="btn btn--primary" data-sk="learn"${canLearn(id, p) ? '' : ' disabled'}>${r ? 'Learn next rank' : 'Learn'} &middot; 1 point</button>`);
    if (sk.cd && r) for (const i of [0, 1]) acts.push(`<button type="button" class="btn" data-sk="slot" data-to="${i}"${p.slots[i] === id ? ' disabled' : ''}>${p.slots[i] === id ? `In slot ${i + 1}` : `Put in slot ${i + 1}`}</button>`);
    d.innerHTML = h + (acts.length ? `<div class="actions">${acts.join('')}</div>` : '');
  }
  const rb = $('sk-reset');
  rb.disabled = !spentPts(p); rb.textContent = resetArm ? 'Press again to reset' : 'Reset skills'; rb.classList.toggle('warn', !!resetArm);
}
function assignSlot(i, id) { const p = prog(), j = 1 - i; if (p.slots[j] === id) p.slots[j] = p.slots[i]; p.slots[i] = id; SFX.equip(); }
$('skills').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const p = prog();
  let focus = null;
  if (b.id === 'sk-reset') {
    if (!resetArm) { resetArm = 1; renderSkills(); clearTimeout(resetTimer); resetTimer = setTimeout(() => { if (resetArm && state.mode === 'menu' && menuTab === 'skills') { resetArm = 0; renderSkills(); } }, 4000); $('sk-reset').focus(); return; }
    p.ranks = {}; p.slots = [null, null]; resetArm = 0; SFX.page(); focus = '#sk-reset';
    say('Skills reset. Your points are ready to spend again.', 2600);
  } else if (b.dataset.node) { skSel = { kind: 'node', id: b.dataset.node }; focus = `[data-node="${b.dataset.node}"]`; }
  else if (b.dataset.slot) { skSel = { kind: 'slot', id: +b.dataset.slot }; focus = `[data-slot="${b.dataset.slot}"]`; }
  else {
    const act = b.dataset.sk;
    if (act === 'learn' && skSel.kind === 'node' && canLearn(skSel.id, p)) {
      const id = skSel.id; p.ranks[id] = rankOf(id, p) + 1; SFX.learn();
      if (SKILLS[id].cd && !p.slots.includes(id) && p.slots.includes(null)) p.slots[p.slots.indexOf(null)] = id;
      focus = '[data-sk="learn"]';
    } else if (act === 'slot') { assignSlot(+b.dataset.to, skSel.id); focus = `[data-sk="slot"][data-to="${1 - +b.dataset.to}"]`; }
    else if (act === 'put') { assignSlot(skSel.id, b.dataset.id); focus = `[data-sk="put"][data-id="${b.dataset.id}"]`; }
    else if (act === 'clear') { p.slots[skSel.id] = null; SFX.equip(); focus = `[data-slot="${skSel.id}"]`; }
  }
  if (b.id !== 'sk-reset') resetArm = 0;
  recalcSkills(); writeSave(); renderSkills(); renderTabBadges(); refreshHud(true);
  const f = (focus && ui.skills.querySelector(focus)) || null;
  (f && !f.disabled ? f : ui.skills.querySelector('.sk-node.sel, .sk-slot.sel') || $('tab-skills')).focus({ preventScroll: true });
  if ((b.dataset.node || b.dataset.slot) && matchMedia('(max-width: 620px)').matches) $('sk-detail').scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' }); // the details sit below the tree on phones
});

// ---------------------------------------------------------------- the shop
let shopSel = null; // { from: 'stock' | 'bag' | 'potion', id }
function openShop() {
  state.mode = 'shop'; hideNear(); merchant.waveT = 1.6; SFX.coin();
  $('shop-note').textContent = pick(['Fresh from the surface, all of it.', 'Mind the honey jars, dear.', 'Gold first, then the goods.', 'Back in one piece? Good. Spend!']);
  shopSel = save.stock.items[0] ? { from: 'stock', id: save.stock.items[0].id } : { from: 'potion' };
  ui.shop.hidden = false; renderShop();
  (ui.shop.querySelector('.shop-item.sel') || $('shop-close')).focus();
}
function closeShop() {
  if (state.mode !== 'shop') return;
  state.mode = 'home'; ui.shop.hidden = true; homeUse = true; writeSave(); refreshHud(true); canvas.focus({ preventScroll: true });
}
const compareHTML = (it) => {
  const cur = gear.equip[it.slot];
  if (!cur || cur === it) return cur ? '' : `<p class="meta">Your ${SLOT_NAME[it.slot].toLowerCase()} slot is empty, so this would be worn straight away.</p>`;
  const ks = STAT_KEYS.filter((k) => (it.stats[k] || 0) !== (cur.stats[k] || 0));
  return `<p class="meta">Compared with your ${esc(cur.name)}:</p><ul class="cmp">${ks.map((k) => { const dv = (it.stats[k] || 0) - (cur.stats[k] || 0); return `<li class="${dv > 0 ? 'pos' : 'neg'}">${fmtStat(k, dv)}</li>`; }).join('') || '<li>No difference</li>'}</ul>`;
};
function renderShop() {
  const st = save.stock.items, sel = shopSel || {};
  $('shop-gold').textContent = save.gold;
  const row = (id, from, icon, name, sub, price, css, label) => `<button type="button" class="shop-item${sel.from === from && sel.id === id ? ' sel' : ''}" data-from="${from}" data-id="${id ?? ''}" aria-pressed="${sel.from === from && sel.id === id}" aria-label="${esc(label)}" style="--rc:${css}">${icon}<span class="nm">${esc(name)}<small>${esc(sub)}</small></span><span class="price${price > save.gold ? ' dear' : ''}">${price}</span></button>`;
  $('shop-stock').innerHTML = st.map((it) => {
    const up = itemScore(it) > itemScore(gear.equip[it.slot]);
    return row(it.id, 'stock', ICON[it.slot], it.name, `${RARITY[it.rar].name} ${SLOT_NAME[it.slot].toLowerCase()}${up ? ' · upgrade' : ''}`, it.price, RARITY[it.rar].css, `${it.name}, ${RARITY[it.rar].name.toLowerCase()} ${SLOT_NAME[it.slot].toLowerCase()}, ${it.price} gold${up ? ', an upgrade' : ''}`);
  }).join('') + row(undefined, 'potion', POTION_SVG, 'Blast potion', `You carry ${player.potions} of ${MAX_POTIONS}`, POTION_PRICE, '#6ab8ff', `Blast potion, ${POTION_PRICE} gold`)
    + (st.length ? '' : '<p class="meta">Sold out until your next trip down.</p>');
  $('shop-bag').innerHTML = Array.from({ length: BAG_SIZE }, (_, i) => {
    const it = gear.bag[i]; if (!it) return '<div class="inv-item empty" aria-hidden="true"></div>';
    const on = sel.from === 'bag' && sel.id === it.id;
    return `<button type="button" class="inv-item${on ? ' sel' : ''}" data-from="bag" data-id="${it.id}" aria-pressed="${on}" aria-label="${esc(`${it.name}, sells for ${RARITY[it.rar].scrap} gold`)}" style="--rc:${RARITY[it.rar].css}">${ICON[it.slot]}</button>`;
  }).join('');
  $('shop-count').textContent = `${gear.bag.length} of ${BAG_SIZE}`;
  const d = $('shop-detail');
  if (sel.from === 'potion') {
    const full = player.potions >= MAX_POTIONS, poor = save.gold < POTION_PRICE;
    d.innerHTML = `<h4 style="color:#6ab8ff">Blast potion</h4><p class="meta">Breaks in a ring of cold light that hurts every insect and nest nearby. You carry ${player.potions} of ${MAX_POTIONS}.</p>
      <div class="actions"><button type="button" class="btn btn--primary" data-shop="potion"${full || poor ? ' disabled' : ''}>Buy for ${POTION_PRICE} gold</button></div>${full ? '<p class="meta">You cannot carry any more.</p>' : poor ? '<p class="meta">You need more gold.</p>' : ''}`;
    return;
  }
  const it = sel.from === 'stock' ? st.find((x) => x.id === sel.id) : gear.bag.find((x) => x.id === sel.id);
  if (!it) { d.innerHTML = '<p class="meta">Choose something to see it. Sell spare gear from your pack on the right.</p>'; return; }
  const head = `<h4 style="color:${RARITY[it.rar].css}">${esc(it.name)}</h4><p class="meta">${RARITY[it.rar].name} ${SLOT_NAME[it.slot].toLowerCase()}</p><ul>${statLines(it).map((l) => `<li>${l}</li>`).join('')}</ul>${compareHTML(it)}`;
  if (sel.from === 'stock') {
    const poor = save.gold < it.price, full = gear.equip[it.slot] && gear.bag.length >= BAG_SIZE;
    d.innerHTML = `${head}<div class="actions"><button type="button" class="btn btn--primary" data-shop="buy"${poor || full ? ' disabled' : ''}>Buy for ${it.price} gold</button></div>${poor ? '<p class="meta">You need more gold.</p>' : full ? '<p class="meta">Your pack is full. Sell something first.</p>' : ''}`;
  } else d.innerHTML = `${head}<div class="actions"><button type="button" class="btn" data-shop="sell">Sell for ${RARITY[it.rar].scrap} gold</button></div>`;
}
$('shop').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.id === 'shop-close') { closeShop(); return; }
  if (b.dataset.from) { shopSel = { from: b.dataset.from, id: b.dataset.id ? +b.dataset.id : undefined }; renderShop(); ui.shop.querySelector(`[data-from="${shopSel.from}"]${shopSel.id ? `[data-id="${shopSel.id}"]` : ''}`)?.focus(); return; }
  const act = b.dataset.shop, st = save.stock.items;
  const note = (t) => { $('shop-note').textContent = t; };
  if (act === 'potion' && save.gold >= POTION_PRICE && player.potions < MAX_POTIONS) { save.gold -= POTION_PRICE; player.potions++; SFX.buy(); note('A blast potion, wrapped in a leaf.'); }
  else if (act === 'buy') { // an upgrade is worn straight away and the old piece goes in the pack
    const i = st.findIndex((x) => x.id === shopSel.id), it = st[i]; if (!it || save.gold < it.price) return;
    const cur = gear.equip[it.slot];
    if (cur && gear.bag.length >= BAG_SIZE) return;
    save.gold -= it.price; st.splice(i, 1); delete it.price; SFX.buy();
    if (!cur) { gear.equip[it.slot] = it; note(`You put on the ${it.name}.`); }
    else if (itemScore(it) > itemScore(cur)) { gear.equip[it.slot] = it; gear.bag.push(cur); note(`You put on the ${it.name}. Your ${cur.name === it.name ? "old one" : cur.name} is in your pack.`); }
    else { gear.bag.push(it); note(`The ${it.name} is in your pack.`); }
    recalcGear();
    shopSel = st[0] ? { from: 'stock', id: st[0].id } : { from: 'potion' };
  } else if (act === 'sell') {
    const i = gear.bag.findIndex((x) => x.id === shopSel.id), it = gear.bag[i]; if (!it) return;
    gear.bag.splice(i, 1); save.gold += RARITY[it.rar].scrap; SFX.coin(); note(`Sold the ${it.name} for ${RARITY[it.rar].scrap} gold.`);
    shopSel = gear.bag[Math.min(i, gear.bag.length - 1)] ? { from: 'bag', id: gear.bag[Math.min(i, gear.bag.length - 1)].id } : null;
  } else return;
  writeSave(); renderShop(); refreshHud();
  (ui.shop.querySelector('.sel') || ui.shop.querySelector('[data-shop]') || $('shop-close')).focus();
});

// ---------------------------------------------------------------- the records: a bestiary and the colony's tally
const BEASTS = [
  ['termite', 'Termite', 'A pale worker that pours out of termite mounds by the dozen. Weak alone, dangerous in a crowd.', 'Break the mound and the stream stops.'],
  ['wasp', 'Wasp', 'Flies over everything on a wobbling line and stings hard. Doors and walls do not slow it down.', 'Strike as it closes in; it cannot dodge.'],
  ['beetle', 'Stag beetle', 'Slow and armoured, with jaws that bite harder than anything else down here.', 'Keep moving and hit it from the side.'],
  ['spitter', 'Bombardier beetle', 'Keeps its distance and sprays boiling acid from its rear end.', 'Watch for the glowing tail, step aside, then close in.'],
  ['woodlouse', 'Woodlouse', 'A grey, plated crawler from under damp stones. It curls into a ball and rolls at you, and blows glance off its plates.', 'Step aside: when it hits a wall it lies dazed on its back, soft and easy to hit.'],
  ['spider', 'Wolf spider', 'A hairy hunter that crouches, then pounces on the spot where you are about to be, and leaves sticky silk where it lands.', 'Keep moving when it crouches, and keep off the webs.'],
  ['mosquito', 'Mosquito', 'A whining needle on wings. It drinks your health to mend itself, swells up red and darts away before coming back for more.', 'Swat it as it comes in; a full one takes longer to kill.'],
  ['tick', 'Blister tick', 'A tight, shiny sac on legs. When it reaches you it swells, flashes and bursts, scalding everything close, insects included.', 'Kill it from a distance, or let it burst among its friends.'],
  ['antlion', 'Antlion', 'A pit-digger that tunnels under the floor. All you see is a ripple of sand, until its jaws come up beneath you.', 'Nothing hurts it underground. When the ground shakes, step away, then strike.'],
  ['T', 'Termite mound', 'A tower of chewed earth that sends out termites while anyone is near.', 'Three cracks and it falls.'],
  ['W', 'Wasp nest', 'Grey paper layered like a lantern. Wasps leave it every few seconds, and every crack lets out another.', 'Bring it down quickly; wasps will follow you anywhere.'],
  ['B', 'Beetle burrow', 'Red eyes in a dark hole. Slow to stir, but what crawls out is tough.', 'Potions break burrows fast.'],
  ['E', 'Spider egg sac', 'A silk bundle of eggs strung across the floor. Spiders creep from it now and then.', 'Break it and the whole clutch hatches at once, so be ready for them.'],
  ['M', 'Stagnant puddle', 'Black water skinned with scum and wriggling with larvae. Mosquitoes rise from it all the time.', 'Keep hitting it: left alone for a moment, it fills back up.'],
  ['G', 'Damp stone', 'A heavy, mossy stone over a dark hollow. Woodlice crawl out from under it two at a time.', 'It takes a lot of breaking. Potions and specials help.'],
  ['stagking', 'The Stag King', 'The oldest stag beetle under the garden wall, crowned in bronze. He lowers his antlers and charges the length of the room. Hurt him enough and the ceiling starts to fall.', 'Step out of the red lane. If he hits a wall he reels, and that is the time to strike.'],
  ['termqueen', 'The Termite Queen', 'Vast and pale, the queen of the log hardly moves, but her brood never stops coming and she spits mud that bogs you down.', 'While three or more termites stand by her she is shielded. Clear them first.'],
  ['matriarch', 'The Bombardier Matriarch', 'Mother of every bombardier in the pantry. She lobs acid that burns the floor, boils over when you crowd her and lays blister ticks.', 'Back off when she starts to steam, and lead her ticks back into her.'],
  ['waspqueen', 'The Wasp Queen', 'Queen of the paper fortress. She circles, dives along a straight line and showers stings when hard pressed.', 'Watch the red lane and step out of it. After a dive she has to rest.'],
];
const SPEED_WORD = (v) => (v < 2.5 ? 'Slow' : v < 3.5 ? 'Steady' : v < 4.2 ? 'Quick' : 'Fast');
let beastSel = null;
const portraits = {};
function openRecords() {
  state.mode = 'records'; hideNear(); SFX.page();
  for (const [k] of BEASTS) if (save.seen[k] && !portraits[k]) portraits[k] = renderPortrait(k);
  beastSel = beastSel || BEASTS[0][0];
  ui.records.hidden = false; renderRecords();
  (ui.records.querySelector('.beast.sel') || $('records-close')).focus();
}
function closeRecords() {
  if (state.mode !== 'records') return;
  state.mode = 'home'; ui.records.hidden = true; homeUse = true; canvas.focus({ preventScroll: true });
}
function renderRecords() {
  const known = BEASTS.filter(([k]) => save.seen[k]).length;
  $('beast-count').textContent = `${known} of ${BEASTS.length} known`;
  $('beast-list').innerHTML = BEASTS.map(([k, name]) => {
    const n = save.seen[k] || 0, on = beastSel === k;
    return `<button type="button" class="beast${on ? ' sel' : ''}${n ? '' : ' locked'}" data-beast="${k}" aria-pressed="${on}">${n ? `<img src="${portraits[k]}" alt="">` : '<span class="unknown" aria-hidden="true">?</span>'}<span class="nm">${n ? esc(name) : 'Unknown'}<small>${n ? `${NESTS[k] ? 'Destroyed' : 'Defeated'} ${n}` : 'Not yet defeated'}</small></span></button>`;
  }).join('');
  const b = BEASTS.find(([k]) => k === beastSel), [k, name, text, tip] = b, n = save.seen[k] || 0, d = $('beast-detail');
  if (!n) d.innerHTML = `<h4>Unknown</h4><p class="meta">Nobody in the colony has beaten one of these yet. Defeat one in the dungeon and the scribes will carve it here.</p>`;
  else {
    const foe = FOES[k], nest = NESTS[k];
    const stats = foe
      ? [['Health', foe.hp], ['Bite', foe.dmg], ['Speed', SPEED_WORD(foe.speed)], ['Moves', foe.moves], ...(foe.boss ? [['Guards', DUNGEONS.find((D) => D.boss === k).name]] : []), ['Score', foe.score], ['Defeated', n]]
      : [['Health', Math.round(90 * (nest.hpMul || 1))], ['Sends out', `${FOES[nest.kind].name.toLowerCase()}s, ${nest.pair ? 'two' : 'one'} every ${nest.every} s`], ['Trait', nest.trait], ['Score', nest.score], ['Destroyed', n]];
    d.innerHTML = `<div class="beast-head"><img src="${portraits[k]}" alt=""><div><h4>${esc(name)}</h4><p class="meta">${esc(text)}</p></div></div><dl class="inv-totals">${stats.map(([a, v]) => `<dt>${a}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p class="tip">${esc(tip)}</p>`;
  }
  const r = save.rec, f = Math.round(r.fastest);
  $('rec-list').innerHTML = [
    ['Trips into the dungeon', r.runs], ['Escapes', r.clears], ['Falls', r.deaths], ['Best score', r.best],
    ['Fastest escape', f ? `${Math.floor(f / 60)}:${String(f % 60).padStart(2, '0')}` : '–'],
    ['Insects defeated', r.kills], ['Nests destroyed', r.nests], ['Gold brought home', r.gold], ['Quests completed', r.quests], ['Nights slept', r.nights],
    ...DUNGEONS.map((D, i) => [D.name, !portalOpen(i) ? 'Sealed' : save.dun.best[i] ? `Escaped at ${save.dun.best[i]} star${save.dun.best[i] > 1 ? 's' : ''}` : 'Not yet escaped']),
  ].map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join('');
}
$('records').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'records-close') { closeRecords(); return; }
  if (b.dataset.beast) { beastSel = b.dataset.beast; renderRecords(); ui.records.querySelector(`[data-beast="${beastSel}"]`)?.focus(); }
});
// portraits: each insect and nest is rendered once into a small picture for the bestiary
const pScene = new THREE.Scene(), pCam = new THREE.PerspectiveCamera(28, 1, 0.05, 60);
pScene.environment = scene.environment; pScene.environmentIntensity = 0.5;
pScene.add(new THREE.HemisphereLight(0xc8d4ff, 0x4a3420, 1.6));
{ const k = new THREE.DirectionalLight(0xfff0d8, 2.6); k.position.set(2, 4, 3); pScene.add(k); const r = new THREE.DirectionalLight(0x8ab8ff, 1.4); r.position.set(-3, 2, -2); pScene.add(r); }
function renderPortrait(key) {
  const S = 256;
  let obj;
  if (FOES[key]) {
    obj = cloneFoe(key).obj;
    const a = obj.anim; a.body.position.y = FOES[key].fly ? 0.3 : a.baseY;
    a.wings?.forEach((w) => { w.rotation.z = 0.35 * w.userData.side; });
  } else obj = NEST_BUILD[key]();
  obj.rotation.y = 0.55;
  pScene.add(obj); obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(V3()), size = box.getSize(V3()).length();
  pCam.position.copy(c).add(V3(0.15, 0.62, 1).normalize().multiplyScalar(size * 1.45)); pCam.lookAt(c);
  const rt = new THREE.WebGLRenderTarget(S, S), px = new Uint8Array(S * S * 4);
  const oldCol = renderer.getClearColor(new THREE.Color()), oldA = renderer.getClearAlpha(), oldShadow = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(pScene, pCam);
  renderer.readRenderTargetPixels(rt, 0, 0, S, S, px);
  renderer.setRenderTarget(null); renderer.setClearColor(oldCol, oldA); renderer.shadowMap.autoUpdate = oldShadow;
  pScene.remove(obj); rt.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d'), img = cx.createImageData(S, S);
  const enc = (v) => { v = v / (1 + v * 0.25) * 1.25; return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }; // a soft shoulder, then sRGB
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4, a = px[i + 3] / 255;
    for (let ch = 0; ch < 3; ch++) img.data[o + ch] = clamp(enc(a > 0 ? px[i + ch] / 255 / a : 0), 0, 1) * 255;
    img.data[o + 3] = px[i + 3];
  }
  cx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

// ---------------------------------------------------------------- the shafts down: choosing a dungeon and its difficulty
// Each shaft leads to its own dungeon. The first is open from the start at one star; each escape at the newest
// unlock opens the next one in line (all four at one star, then all four at two, up to five; see syncDun).
const PORTAL_CSS = ['#9affdc', '#d2ec8a', '#a8ccff', '#ffbf6a'];
const STAR_WORD = ['Gentle', 'Tricky', 'Tough', 'Fierce', 'Deadly'];
const portalOpen = (d) => d < save.dun.open;
const foesWord = (f) => `${FOES[f].name.toLowerCase()}s`;
function refreshPortals() {
  portalObjs.forEach((o, i) => { const open = portalOpen(i); o.well.visible = open; o.seal.visible = !open; });
  ui.labels.innerHTML = STATIONS.map((st) => {
    if (st.key !== 'portal') return `<div class="place place--${st.key}">${esc(st.name)}</div>`;
    const open = portalOpen(st.d);
    return `<div class="place place--portal${open ? '' : ' sealed'}" style="--pc:${PORTAL_CSS[st.d]}">${esc(st.name)}<span class="stars">${open ? starStr(save.dun.max[st.d], MAX_STARS) : 'Sealed'}</span></div>`;
  }).join('');
}
let portalD = 0;
function openPortal(d) {
  const dn = save.dun, D = DUNGEONS[d];
  if (!portalOpen(d)) { SFX.locked(); say(`Boarded up. Escape ${DUNGEONS[d - 1].name} to open the way down to ${D.name}.`, 3800); return; }
  state.mode = 'portal'; hideNear(); keys.clear(); portalD = d; SFX.page();
  ui.portal.style.setProperty('--pc', PORTAL_CSS[d]);
  $('portal-title').textContent = D.name;
  $('portal-where').textContent = D.where;
  const pick = clamp(dn.pick[d] || 1, 1, dn.max[d]);
  $('portal-stars').innerHTML = Array.from({ length: MAX_STARS }, (_, k) => {
    const s = k + 1, ok = s <= dn.max[d], prev = stepOf(d, s) - 1, pd = prev % DUNGEONS.length, ps = Math.floor(prev / DUNGEONS.length) + 1;
    return `<label class="star-opt${ok ? '' : ' locked'}"><input type="radio" name="stars" value="${s}"${s === pick ? ' checked' : ''}${ok ? '' : ' disabled'}><span class="st" aria-hidden="true">${starStr(s, MAX_STARS)}</span><span class="sr-only">${s} stars</span><small>${ok ? STAR_WORD[s - 1] : `Locked: escape ${esc(DUNGEONS[pd].short)} at ${ps} star${ps > 1 ? 's' : ''} first`}</small></label>`;
  }).join('');
  renderPortal(); ui.portal.hidden = false;
  ui.portal.querySelector('input[name=stars]:checked').focus({ preventScroll: true });
}
function closePortal() {
  if (state.mode !== 'portal') return;
  state.mode = 'home'; ui.portal.hidden = true; homeUse = true; writeSave(); canvas.focus({ preventScroll: true });
}
const pickedStars = () => +(ui.portal.querySelector('input[name=stars]:checked')?.value || 1);
function renderPortal() {
  const d = portalD, D = DUNGEONS[d], dn = save.dun, s = pickedStars(), k = s - 1;
  const pct = (v) => (s > 1 ? `+${Math.round((v - 1) * 100)}%` : 'Normal');
  $('portal-facts').innerHTML = [
    ['Insects', D.foes.map(foesWord).join(', ')], ['Nests', D.nests], ['Guardian', FOES[D.boss].name],
    ['Insect health', pct(STAR.hp[k])], ['Insect bites', pct(STAR.dmg[k])], ['Gold and experience', pct(STAR.reward[k])],
    ['Best escape', dn.best[d] ? `${dn.best[d]} star${dn.best[d] > 1 ? 's' : ''}` : 'Not yet'],
  ].map(([a, b]) => `<dt>${a}</dt><dd>${esc(String(b))}</dd>`).join('');
  const q = save.quest, off = q && q.kind === 'slay' && !D.foes.includes(q.foe);
  $('portal-quest').innerHTML = q
    ? `<b>Your quest:</b> ${esc(questTitle(q))}.${off ? ` <span class="warn">No ${esc(foesWord(q.foe))} live here.</span>` : ''}`
    : 'No quest taken. The scout by the notice board has work for you.';
  $('portal-go').textContent = `Climb down at ${s} star${s > 1 ? 's' : ''}`;
}
$('portal').addEventListener('change', (e) => { if (e.target.name === 'stars') { save.dun.pick[portalD] = +e.target.value; SFX.select(); renderPortal(); } });
$('portal').addEventListener('submit', (e) => {
  e.preventDefault();
  const d = portalD, s = pickedStars();
  save.dun.pick[d] = s; ui.portal.hidden = true; homeUse = true;
  SFX.door(); fadeTo(() => enterDungeon(d, s), 520);
});
$('portal-close').addEventListener('click', () => closePortal());

// ---------------------------------------------------------------- quests from the scout
// The board offers three quests, fresh after every trip. Take one and it comes with you into the next
// dungeon; it must be finished in a single trip and is paid when you escape (more on harder dungeons).
// A fall or a retreat keeps the quest for another try.
const QUEST_FOES = { termite: [14, 22], wasp: [8, 14], beetle: [4, 7], spitter: [3, 4], woodlouse: [4, 7], spider: [3, 6], mosquito: [6, 10], tick: [4, 7], antlion: [2, 3] };
const QUEST_WORDS = {
  termite: 'Termites are chewing at the nursery walls again. Thin them out for me.',
  wasp: 'Wasps have been snatching our foragers off the trails. Swat a few.',
  beetle: 'Stag beetles keep blocking the supply tunnels. Show them who digs here.',
  spitter: 'Bombardier beetles scalded two of my scouts. Return the favour.',
  woodlouse: 'Woodlice keep rolling through the fungus garden like boulders. Crack a few shells.',
  spider: 'Wolf spiders are hunting our foragers at dusk. Hunt them first.',
  mosquito: 'Mosquitoes have been bleeding the night watch dry. Swat them.',
  tick: 'Blister ticks burst in the brood chamber and scalded the nurses. Pop some, from a distance.',
  antlion: 'Antlions have dug pits across the old trail. Dig them out and finish them.',
  nests: 'Every nest you knock down is a hundred fewer pests by summer.',
  gold: 'The queen wants the treasury filled. Find the gold in a single trip, mind.',
  rescue: 'One of the nursery larvae was carried off down there. Find it and carry it out.',
  swift: 'I need to know how fast a runner can get through. Reach the exit in time.',
};
const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const rint = (a, b) => a + ((Math.random() * (b - a + 1)) | 0);
function questTitle(q) {
  if (q.kind === 'slay') return `Defeat ${q.n} ${foesWord(q.foe)}`;
  if (q.kind === 'nests') return `Destroy ${q.n} nests`;
  if (q.kind === 'gold') return `Find ${q.n} gold in one trip`;
  if (q.kind === 'rescue') return 'Rescue a lost larva';
  return `Escape within ${fmtTime(q.n)}`;
}
function makeQuest(kind, foe) {
  const q = { id: Math.random().toString(36).slice(2, 9), kind, n: 1 };
  if (kind === 'slay') { q.foe = foe; q.n = rint(...QUEST_FOES[foe]); }
  else if (kind === 'nests') q.n = rint(2, 4);
  else if (kind === 'gold') q.n = 50 * rint(5, 9);
  else if (kind === 'swift') q.n = 60 * rint(4, 6); // the guardian takes time, so there is more of it
  const hard = { slay: ['spitter', 'beetle', 'spider', 'antlion'].includes(q.foe) ? 1.2 : 1, nests: q.n / 3, gold: q.n / 350, rescue: 1.15, swift: 360 / q.n }[kind];
  q.gold = Math.round(160 * hard / 10) * 10; q.xp = Math.round(220 * hard / 10) * 10;
  return q;
}
function questBoard() {
  if (!save.board) {
    const kinds = ['slay', 'nests', 'gold', 'rescue', 'swift'].filter((k) => k !== save.quest?.kind).sort(() => Math.random() - 0.5).slice(0, 2);
    const foes = Object.keys(QUEST_FOES).filter((f) => f !== save.quest?.foe);
    save.board = [makeQuest('slay', pick(foes)), ...kinds.map((k) => makeQuest(k, pick(foes)))];
  }
  return save.board;
}
// progress through a trip
function questProgress(q) {
  if (q.kind === 'gold') return player.gold - run.bonus;
  if (q.kind === 'rescue') return run.larva ? 1 : 0;
  if (q.kind === 'swift') return state.time;
  return run.qp;
}
function questMet() {
  const q = save.quest; if (!q || state.where !== 'dungeon') return false;
  return q.kind === 'swift' ? state.time <= q.n : questProgress(q) >= q.n;
}
function questStep() { run.qp++; checkQuest(); }
function checkQuest() {
  const q = save.quest; if (!q || run.qDone || state.mode !== 'play') return;
  if (q.kind === 'swift') { if (state.time > q.n) { run.qDone = true; say('Too slow for the scout this time. The quest will keep.', 3200); } return; }
  if (!questMet()) return;
  run.qDone = true; SFX.ready();
  popup('Quest done!', player.x, 2.5, player.z, 'lvl');
  say(`Quest done: ${questTitle(q)}. Reach the exit to claim your reward.`, 3800);
}
function questLine() {
  const q = save.quest; if (!q) return '';
  if (state.where !== 'dungeon') return `Quest: ${questTitle(q)}`;
  if (q.kind === 'swift') { const left = q.n - state.time; return left > 0 ? `${questTitle(q)} · ${fmtTime(left)} left` : `${questTitle(q)} · too slow`; }
  if (questMet()) return `${questTitle(q)} · done, now escape`;
  if (q.kind === 'rescue') return `${questTitle(q)} · still lost`;
  return `${questTitle(q)} · ${Math.min(questProgress(q), q.n)} of ${q.n}`;
}
// the quest board screen
let questSel = null;
function openQuests() {
  state.mode = 'quests'; hideNear(); keys.clear(); scout.waveT = 1.6; SFX.page();
  questBoard(); questSel = save.quest?.id || save.board[0]?.id;
  $('quest-note').textContent = save.quest ? 'Back for more? Finish what you took, or swap it for another.' : pick(['Work for a strong pair of jaws, if you want it.', 'Pick one and take it down with you.', 'The colony pays well for brave ants.']);
  ui.quests.hidden = false; renderQuests();
  (ui.quests.querySelector('.shop-item.sel') || $('quests-close')).focus();
}
function closeQuests() {
  if (state.mode !== 'quests') return;
  state.mode = 'home'; ui.quests.hidden = true; homeUse = true; writeSave(); refreshHud(true); canvas.focus({ preventScroll: true });
}
const QUEST_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h10l2 2v16H6z"/><path d="M9 9h6M9 13h6M9 17h4"/></svg>';
function renderQuests() {
  const all = [...(save.quest ? [save.quest] : []), ...save.board];
  const row = (q) => {
    const on = q.id === questSel, mine = q === save.quest;
    return `<button type="button" class="shop-item${on ? ' sel' : ''}" data-quest="${q.id}" aria-pressed="${on}" style="--rc:${mine ? '#ffd36a' : '#c8b898'}">${QUEST_ICON}<span class="nm">${esc(questTitle(q))}<small>${mine ? 'Your quest' : `${q.gold} gold, ${q.xp} experience`}</small></span></button>`;
  };
  $('quest-mine').innerHTML = save.quest ? row(save.quest) : '<p class="meta">None yet. Choose one from the board.</p>';
  $('quest-list').innerHTML = save.board.length ? save.board.map(row).join('') : '<p class="meta">Nothing more until your next trip down.</p>';
  const q = all.find((x) => x.id === questSel), d = $('quest-detail');
  if (!q) { d.innerHTML = '<p class="meta">Choose a quest to read it.</p>'; return; }
  const mine = q === save.quest, bonus = 'Paid when you escape, and worth more on harder ratings: up to two and a half times as much at 5 stars.';
  const where = q.kind === 'slay' ? DUNGEONS.filter((D, i) => portalOpen(i) && D.foes.includes(q.foe)).map((D) => D.short).join(', ') : '';
  d.innerHTML = `<h4>${esc(questTitle(q))}</h4><p class="tip">&ldquo;${esc(q.kind === 'slay' ? QUEST_WORDS[q.foe] : QUEST_WORDS[q.kind])}&rdquo;</p>
    <dl class="inv-totals"><dt>Reward</dt><dd>${q.gold} gold, ${q.xp} experience</dd>${q.kind === 'slay' ? `<dt>Found in</dt><dd>${esc(where || 'none of the open dungeons yet')}</dd>` : ''}</dl>
    <p class="meta">${bonus} It must be done in one trip.</p>
    <div class="actions">${mine ? '<button type="button" class="btn warn" data-qact="drop">Abandon quest</button>' : `<button type="button" class="btn btn--primary" data-qact="take">${save.quest ? 'Swap for this quest' : 'Take this quest'}</button>`}</div>`;
}
$('quests').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'quests-close') { closeQuests(); return; }
  if (b.dataset.quest) { questSel = b.dataset.quest; renderQuests(); ui.quests.querySelector(`[data-quest="${questSel}"]`)?.focus(); return; }
  const act = b.dataset.qact;
  if (act === 'take') {
    const i = save.board.findIndex((x) => x.id === questSel); if (i < 0) return;
    const [q] = save.board.splice(i, 1);
    if (save.quest) save.board.push(save.quest); // a swapped quest goes back on the board
    save.quest = q; SFX.equip(); scout.waveT = 1.4;
    $('quest-note').textContent = `${questTitle(q)}. Good hunting.`;
  } else if (act === 'drop') {
    save.board.push(save.quest); save.quest = null; SFX.page();
    $('quest-note').textContent = 'Fair enough. It is back on the board.';
  } else return;
  writeSave(); renderQuests(); refreshHud(true);
  (ui.quests.querySelector('[data-qact]') || ui.quests.querySelector('.shop-item.sel') || $('quests-close')).focus();
});

// ---------------------------------------------------------------- update
let dripT = 3;
function moveHero(dt, blockers) { // shared by the dungeon and the anthill
  const def = HEROES[state.hero], R = heroes[state.hero];
  const mv = Math.hypot(input.mx, input.mz);
  const sp = def.speed * G.speed() * (player.webbed > 0 ? 0.5 : 1); // webs and mud bog the hero down
  const ox = player.x, oz = player.z;
  player.x += input.mx * sp * dt; player.z += input.mz * sp * dt;
  blockers();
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
}
function update(dt) {
  state.time += dt;
  readInput();
  const def = HEROES[state.hero];
  moveHero(dt, () => { // ground insects block the hero, who can nudge them a little
    for (const e of enemies) {
      if (!e.alive || e.def.fly || e.buried) continue;
      const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz), min = player.r + e.r;
      if (d < min && d > 1e-4) { const push = min - d, k = e.def.boss ? 1 : 0.7; player.x += (dx / d) * push * k; player.z += (dz / d) * push * k; e.x -= (dx / d) * push * (1 - k); e.z -= (dz / d) * push * (1 - k); }
    }
  });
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
  updateAbilities(dt);
  updateLoot(dt);
  player.webbed = Math.max(0, player.webbed - dt); player.webMsg -= dt;
  if (player.webbed > 0 && !REDUCED && Math.random() < dt * 8) dustFX.emit(player.x + rand(-0.3, 0.3), rand(0.1, 0.6), player.z + rand(-0.3, 0.3), 0, 0.2, 0, 0.5, 0.18, 0xf4f2ea, 0.5);
  // health drains slowly, as in the classic arcade crawlers
  player.hp -= dt * (1 - skillT.hearty * 0.008);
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
  if (Math.hypot(player.x - ec * T, player.z - er * T) < 0.75) {
    if (!bossAlive()) { endGame(true); return; }
    if (player.lockMsg <= 0) { player.lockMsg = 3; say(`Sealed. Defeat ${run.boss.def.name} to open the way out.`, 2400); SFX.locked(); }
  }
  updateNests(dt);
  updateEnemies(dt);
  updateShots(dt);
  updateHazards(dt); updateStrikes(dt); updateWarns(dt);
  refreshBoss();
  if (player.hp <= 0) { player.hp = 0; refreshHud(); endGame(false); return; }
  // ambience
  dripT -= dt; if (dripT < 0) { dripT = rand(2.5, 7); SFX.drip(); }
  if (buzz) {
    let near = 99; for (const e of enemies) if (e.alive && e.def.fly) near = Math.min(near, Math.hypot(e.x - player.x, e.z - player.z));
    buzz.gain.setTargetAtTime(muted ? 0 : clamp(1 - near / 12, 0, 1) * 0.035, actx.currentTime, 0.1);
  }
  refreshHud();
}
function pickUp(it) {
  const ch = it.ch;
  if (ch === 'C') {
    if (it.opened) return;
    it.opened = true; it.taken = true; SFX.chest();
    const g = Math.round(150 * run.reward); player.score += g; player.gold += g;
    burst(it.x, 0.8, it.z, 24, 0xffd04a, { speed: 3, size: 0.16, life: 0.8, up: 4 });
    popup(`+${g} gold`, it.x, 1.6, it.z);
    dropLoot(it.x, it.z, 'chest');
    return;
  }
  it.taken = true; dynRoot.remove(it.obj);
  const y = it.obj.userData.float ? 1 : 0.4;
  if (ch === '$') { const g = Math.round(50 * run.reward); player.score += g; player.gold += g; SFX.coin(); popup(`+${g} gold`, it.x, 1.4, it.z); burst(it.x, y, it.z, 14, 0xffd04a, { speed: 2.5, size: 0.14, life: 0.6, up: 3 }); }
  else if (ch === 'L') { run.larva = true; SFX.key(); popup('Larva rescued', it.x, 1.4, it.z, 'key'); say('You scoop up the lost larva. Carry it out through the exit!', 3400); burst(it.x, y, it.z, 18, 0xfff4d8, { speed: 2, size: 0.14, life: 0.8, up: 2 }); questStep(); }
  else if (ch === 'K') { player.keys++; SFX.key(); popup('Key', it.x, 1.6, it.z, 'key'); say(player.keys > 1 ? 'Another key.' : 'You found a key. Keys open locked doors.'); burst(it.x, y, it.z, 18, 0xffe08a, { speed: 2.5, size: 0.14, life: 0.7, up: 2 }); }
  else if (ch === 'F') { const h = Math.round(150 * (1 + skillT.hearty / 100)); player.hp += h; SFX.food(); popup(`+${h} health`, it.x, 1.4, it.z, 'hp'); say('A roast feast!'); burst(it.x, y, it.z, 14, 0xa8ff8a, { speed: 2, size: 0.14, life: 0.7, up: 2 }); }
  else if (ch === 'H') { const h = Math.round(75 * (1 + skillT.hearty / 100)); player.hp += h; SFX.food(); popup(`+${h} health`, it.x, 1.4, it.z, 'hp'); say('Sweet honeydew.'); burst(it.x, y, it.z, 12, 0xffc040, { speed: 2, size: 0.14, life: 0.7, up: 2 }); }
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
    if (n.def.regen && n.hp < n.max && state.time - n.hitT > 3) { // a puddle fills back up when left alone
      n.hp = Math.min(n.max, n.hp + n.def.regen * (run.nestHp / 90) * dt); n.level = Math.min(3, Math.ceil(n.hp / n.step));
      if (!REDUCED && Math.random() < dt * 6) glowFX.emit(n.x + rand(-0.6, 0.6), 0.1, n.z + rand(-0.6, 0.6), 0, rand(0.3, 0.7), 0, 0.6, 0.1, 0x8ae8b0, 0.8);
    }
    const d = Math.hypot(n.x - player.x, n.z - player.z);
    if (d > 15 || alive >= 34) continue;
    n.timer -= dt;
    if (n.timer > 0) continue;
    n.timer = n.every * rand(0.8, 1.25);
    for (let k = n.def.pair ? 2 : 1; k > 0; k--) if (nestSpawn(n)) alive++;
  }
}
function updateEnemies(dt) {
  const t = state.time;
  for (const e of enemies) {
    if (!e.alive) continue;
    const def = e.def, ud = e.obj.anim;
    e.cd -= dt; e.ph += dt; e.st += dt; e.dmgMul = 1; e.hop = e.bob = e.lift = 0;
    const dx = player.x - e.x, dz = player.z - e.z, dist = Math.hypot(dx, dz);
    let tx = null, tz = null, want = 1, spMul = 1, rush = null, bite = true, faceTo = null;
    const act = def.ai ? AI[def.ai](e, dt, dx, dz, dist) : null; // a special move under way steers the insect itself
    if (!e.alive) continue; // a tick can burst during its own move
    const ld = decoy ? Math.hypot(decoy.x - e.x, decoy.z - e.z) : 99;
    if (act) ({ tx = null, tz = null, want = 1, spMul = 1, rush = null, bite = true, faceTo = null } = act);
    else if (ld < 14 && lineOfSight(e.x, e.z, decoy.x, decoy.z)) { // a scent lure draws insects away from the hero
      if (ld > 0.7) { tx = decoy.x; tz = decoy.z; } else want = 0;
    } else if (dist < 20 && !(player.hidden > 0)) {
      const los = dist < 9 && lineOfSight(e.x, e.z, player.x, player.z);
      if (def.ranged && los) {
        if (dist < 3.5) { tx = e.x - dx; tz = e.z - dz; }
        else if (dist > 7.5) { tx = player.x; tz = player.z; }
        else want = 0;
        if (e.cd <= 0 && dist < 9.5) { e.charge += dt; if (e.charge > 0.45) { spit(e); e.cd = def.cd * rand(0.85, 1.2); e.charge = 0; } }
      } else if (los && dist < 3.2) { tx = player.x; tz = player.z; }
      else { const s = flowStep(e); if (s) { tx = s[0]; tz = s[1]; } }
    }
    const sp = def.speed * spMul * (e.spawnT > 0 ? 0.3 : 1) * (e.slow > 0 ? 0.45 : 1);
    e.spawnT -= dt; e.slow = (e.slow || 0) - dt;
    if (e.slow > 0 && !REDUCED && Math.random() < dt * 4) dustFX.emit(e.x + rand(-0.3, 0.3), 0.15, e.z + rand(-0.3, 0.3), 0, 0.3, 0, 0.6, 0.3, 0xb8a890, 0.4, 0, 2, 1.2);
    if (rush) { e.vx = rush[0]; e.vz = rush[1]; } // charges, rolls, leaps and dives go in a straight line at full tilt
    else {
      let mx = 0, mz = 0;
      if (tx !== null && want) { const ax = tx - e.x, az = tz - e.z, l = Math.hypot(ax, az); if (l > 0.05) { mx = ax / l; mz = az / l; } }
      if (def.fly && !def.boss) { const w = Math.sin(t * 3 + e.wobble) * 0.6; const px = -mz, pz = mx; mx += px * w; mz += pz * w; }
      if (!e.buried) for (const o of enemies) { // separation
        if (o === e || !o.alive || o.buried) continue;
        const sx = e.x - o.x, sz = e.z - o.z, d2 = sx * sx + sz * sz, min = e.r + o.r;
        if (d2 < min * min && d2 > 1e-6) { const d = Math.sqrt(d2), k = ((min - d) / min) * (o.def.boss ? 3 : 1); mx += (sx / d) * k * 1.6; mz += (sz / d) * k * 1.6; }
      }
      const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
      e.vx = lerp(e.vx, mx * sp, damp(8, dt)); e.vz = lerp(e.vz, mz * sp, damp(8, dt));
    }
    e.x += e.vx * dt; e.z += e.vz * dt;
    if (!def.fly && !e.buried) { // stop at the hero instead of pushing them along
      const ox = e.x - player.x, oz = e.z - player.z, od = Math.hypot(ox, oz), min = e.r + player.r;
      if (od < min && od > 1e-4) { e.x = player.x + (ox / od) * min; e.z = player.z + (oz / od) * min; }
    }
    const preX = e.x, preZ = e.z;
    collideCircle(e, e.r);
    e.bonk = !!rush && Math.hypot(e.x - preX, e.z - preZ) > 0.01; // a rush that met a wall
    // facing: spitters turn their rear to the player when charging
    if (faceTo === null) {
      faceTo = Math.hypot(e.vx, e.vz) > 0.2 ? Math.atan2(e.vx, e.vz) : e.face;
      if (def.ranged && e.charge > 0) faceTo = Math.atan2(-dx, -dz);
      else if (dist < 3 && !e.buried) faceTo = Math.atan2(dx, dz);
    }
    let df = faceTo - e.face; df = Math.atan2(Math.sin(df), Math.cos(df)); e.face += df * damp(def.boss ? 6 : 10, dt);
    e.obj.position.set(e.x, e.hop, e.z); e.obj.rotation.y = e.face;
    // melee bites
    const canBite = bite && !(player.hidden > 0) && e.cd <= 0 && !e.buried;
    if (!def.ranged && dist < e.r + player.r + 0.25 && canBite) { e.cd = def.cd * rand(0.85, 1.15); hurtPlayer(def.dmg, e); e.lunge = 1; if (skillT.thorns) damageEnemy(e, def.dmg * skillT.thorns / 100); if (e.alive) BITE[def.ai]?.(e); }
    if (def.ranged && dist < e.r + player.r + 0.2 && canBite) { e.cd = def.cd; hurtPlayer(def.dmg * 0.5, e); if (skillT.thorns) damageEnemy(e, def.dmg * 0.5 * skillT.thorns / 100); }
    // animation
    const spd = Math.hypot(e.vx, e.vz);
    const gait = e.ph * (6 + spd * 3);
    for (const lg of ud.legs) {
      const p = lg.userData.ph ?? 0;
      lg.rotation.y = (lg.userData.rest?.y ?? 0) + Math.sin(gait + p) * 0.45 * Math.min(1, spd + 0.15);
      lg.rotation.z = Math.max(0, Math.cos(gait + p)) * 0.3 * (lg.userData.side ?? 1) * Math.min(1, spd);
    }
    if (def.fly) {
      ud.body.position.y = ud.baseY + Math.sin(t * 5 + e.wobble) * 0.12 + e.lift;
      for (const w of ud.wings) w.rotation.z = (REDUCED ? 0.2 : Math.sin(t * 55 + e.wobble) * 0.7) * w.userData.side;
      if (ud.abd) ud.abd.rotation.x = 0.38 + Math.sin(t * 4 + e.wobble) * 0.12;
    } else {
      ud.body.position.y = ud.baseY + Math.abs(Math.sin(gait)) * 0.02 + e.bob;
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
      const ox = s.x, oz = s.z;
      s.x += (s.vx * dt) / steps; s.z += (s.vz * dt) / steps;
      if (blocksShot(toTile(s.x), toTile(s.z)) || s.life <= 0) {
        if (s.life > 0) { burst(s.x, s.y, s.z, s.kind === 'bolt' || s.foe ? 12 : 7, SHOT_HIT[s.kind] ?? 0xffe0a0, { speed: 2.5, size: 0.12, life: 0.35 }); if (!s.foe) SFX.clank(); }
        if (s.puddle) addHazard('acid', ox, oz, s.puddle, 4.5, Math.round(s.dmg * 0.35)); // acid that lands burns the floor a while
        dynRoot.remove(s.obj); break;
      }
      if (s.foe) {
        if (Math.hypot(player.x - s.x, player.z - s.z) < player.r + s.r) {
          hurtPlayer(s.dmg, true); burst(s.x, s.y, s.z, 12, SHOT_HIT[s.kind], { speed: 3, size: 0.14, life: 0.4 });
          if (s.kind === 'mud') player.webbed = Math.max(player.webbed, 1.4);
          if (s.puddle) addHazard('acid', s.x, s.z, s.puddle, 4.5, Math.round(s.dmg * 0.35));
          dynRoot.remove(s.obj); break;
        }
        continue;
      }
      for (const e of enemies) {
        if (!e.alive || e.buried || s.hit.has(e)) continue;
        if (Math.hypot(e.x - s.x, e.z - s.z) < e.r + s.r) {
          s.hit.add(e); damageEnemy(e, s.dmg, s.vx / 20, s.vz / 20);
          if (s.crit) { popup('Critical!', e.x, 1.9, e.z, 'key'); s.crit = false; }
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
    if (s.kind === 'axe') s.obj.children[0].rotation.x += dt * 24;
    if (s.kind === 'bigarrow' && !REDUCED) glowFX.emit(s.x, s.y, s.z, 0, 0, 0, 0.25, 0.14, 0xffe0a0, 0.8);
    if (s.kind === 'bolt') { glowFX.emit(s.x, s.y, s.z, rand(-0.4, 0.4), rand(-0.2, 0.4), rand(-0.4, 0.4), 0.35, 0.22, 0x6ad8ff, 0.8); }
    if (s.kind === 'acid') { glowFX.emit(s.x, s.y, s.z, rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3), 0.3, 0.16, 0xb8ff3a, 0.7); s.y = s.y0 + Math.sin((s.life0 - s.life) * 6) * 0.08; }
    if (s.kind === 'sting' && !REDUCED) glowFX.emit(s.x, s.y, s.z, 0, 0, 0, 0.2, 0.1, 0xffc030, 0.8);
    if (s.kind === 'mud') { s.obj.rotation.x += dt * 8; if (!REDUCED && Math.random() < dt * 10) dustFX.emit(s.x, s.y, s.z, 0, -0.5, 0, 0.4, 0.15, 0x7a5a3a, 0.6); }
  }
  if (shots.length > 40) shots = shots.filter((s) => s.obj.parent);
}

// ---------------------------------------------------------------- ambient animation (runs in every mode)
const torchDist = [], torchOrder = []; // filled by loadDungeon
function animateWorld(dt, t) {
  fireMat.uniforms.uTime.value = t;
  for (const m of wellMats) m.uniforms.uTime.value = t;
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
  const sealed = state.where === 'dungeon' && bossAlive();
  exitLight.intensity = (sealed ? 9 : 22) + (REDUCED ? 0 : Math.sin(t * 2.5) * (sealed ? 3 : 6));
  if (state.where === 'dungeon') {
    exitLight.color.set(sealed ? 0xff4a2a : 0x5cffc6);
    if (exitSeal) { exitSeal.visible = sealed; exitShaft.userData.well.visible = !sealed; exitSeal.userData.rune.rotation.y = REDUCED ? 0 : t * 0.6; exitSeal.userData.rune.scale.setScalar(REDUCED ? 1 : 1 + Math.max(0, Math.sin(t * 4)) * 0.06); }
  }
  if (!REDUCED && Math.random() < dt * 6) { const [c, r] = exitTile; const a = rand(0, TAU), rr = rand(0, 0.6); glowFX.emit(c * T + Math.cos(a) * rr, 0.1, r * T + Math.sin(a) * rr, 0, rand(0.8, 1.6), 0, rand(0.8, 1.4), 0.12, sealed ? 0xff5a2a : 0x6affc8, 0.9, -0.2, 0.3); }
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
  for (const m of skillRings) {
    if (!m.visible) continue;
    const k = (m.userData.t += dt) / m.userData.dur;
    m.material.uniforms.uR.value = 1 - (1 - Math.min(k, 1)) ** 2; m.material.uniforms.uA.value = Math.max(0, 1 - k);
    if (k >= 1) m.visible = false;
  }
  flash.w = Math.max(0, flash.w - dt * 2.2);
  grade.uniforms.uFlash.value.copy(flash);
  if (state.where === 'home') animateHome(dt, t);
}
function animateHome(dt, t) {
  for (const c of candles) { const k = REDUCED ? 1 : 0.85 + 0.12 * Math.sin(t * 11 + c.ph) + 0.06 * Math.sin(t * 27 + c.ph); c.f.scale.set(0.035, 0.07 * k, 0.035); }
  // the shaft glow light sits in the open shaft nearest the hero, in that dungeon's colour
  let best = -1, bd = 1e9;
  HOME.portals.forEach((p, i) => { if (!portalOpen(i)) return; const d = Math.hypot(p.x - player.x, p.z - player.z); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) { const p = HOME.portals[best]; exitLight.position.set(p.x, 1.2, p.z); exitLight.color.setRGB(...THEMES[DUNGEONS[best].key].well).multiplyScalar(0.6); }
  if (!REDUCED) {
    HOME.portals.forEach((p, i) => {
      if (!portalOpen(i) || Math.random() > dt * 5) return;
      const a = rand(0, TAU), rr = rand(0, 0.6), col = THEMES[DUNGEONS[i].key].well;
      glowFX.emit(p.x + Math.cos(a) * rr, 0.1, p.z + Math.sin(a) * rr, 0, rand(0.8, 1.6), 0, rand(0.8, 1.4), 0.12, _c2.setRGB(col[0] * 0.5, col[1] * 0.5, col[2] * 0.5), 0.9, -0.2, 0.3);
    });
    if (Math.random() < dt * 2.5) glowFX.emit(rand(HOME.box[0], HOME.box[1]), rand(0.6, 2.6), rand(HOME.box[2], HOME.box[3]), rand(-0.25, 0.25), rand(-0.05, 0.15), rand(-0.25, 0.25), rand(2.5, 4), 0.07, 0xffe680, 0.9, 0, 0.1);
    for (const [c, r] of homeProps.u) if (Math.random() < dt * 0.8) glowFX.emit(c * T + rand(-0.4, 0.4), rand(0.5, 1.1), r * T + rand(-0.4, 0.4), 0, rand(0.1, 0.3), 0, rand(1.5, 2.5), 0.05, 0x7affe0, 0.9, -0.05, 0.2);
  }
  animateNpc(merchant, HOME.shop, 'shop', dt, t);
  animateNpc(scout, HOME.scout, 'quests', dt, t);
}
const _c2 = new THREE.Color();
function animateNpc(M, at, mode, dt, t) { // the merchant and the scout breathe, watch you and wave when you come close
  const d = Math.hypot(player.x - at.x, player.z - at.z), close = d < 5;
  if (close && !M.near && state.mode === 'home') M.waveT = 1.5;
  M.near = close; M.waveT = Math.max(0, M.waveT - dt);
  M.wave = lerp(M.wave, M.waveT > 0 ? 1 : 0, damp(7, dt));
  const breathe = REDUCED ? 0 : Math.sin(t * 1.8 + (M === scout ? 1.3 : 0));
  M.chest.position.y = 0.05 + breathe * 0.008;
  M.armL.rotation.set(-0.55, 0, 0.12); M.elbowL.rotation.set(-0.75, 0, 0);
  M.armR.rotation.set(-0.55 - M.wave * 2.0, 0, -0.12 - M.wave * 0.35); M.elbowR.rotation.set(-0.75 - M.wave * (0.25 + (REDUCED ? 0 : 0.35 * Math.sin(t * 11))), 0, 0);
  const look = close || state.mode === mode ? clamp(Math.atan2(player.x - M.root.position.x, player.z - M.root.position.z), -0.7, 0.7) : (REDUCED ? 0 : Math.sin(t * 0.4 + (M === scout ? 2 : 0)) * 0.25);
  M.head.rotation.y = lerp(M.head.rotation.y, look, damp(4, dt));
  if (!REDUCED) { M.antL.rotation.set(Math.sin(t * 1.6) * 0.12, 0, Math.sin(t * 2.2) * 0.1); M.antR.rotation.set(Math.sin(t * 1.8 + 1) * 0.12, 0, -Math.sin(t * 2.0 + 1) * 0.1); }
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
    if (state.mode === 'play' || state.mode === 'home') animateHero(R, dt, t);
    if (state.where === 'home') for (const k of HERO_KEYS) { // the others wait on the mat and watch you go by
      if (k === state.hero) continue;
      const H = heroes[k], p = H.root.position, d = Math.hypot(player.x - p.x, player.z - p.z);
      const want = d < 5 ? Math.atan2(player.x - p.x, player.z - p.z) : FACE_CAM;
      let df = want - H.root.rotation.y; df = Math.atan2(Math.sin(df), Math.cos(df)); H.root.rotation.y += df * damp(3, dt);
      H.move = 0; animateHero(H, dt, t);
    }
    heroLight.position.set(player.x + 0.6, 3.1, player.z + 0.6);
    heroRing.position.set(player.x, 0.045, player.z);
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
  watchFrames(now - last, now);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = Math.max(last, now); // rAF can hand back a stamp from before a long main-thread task
  const t = now / 1000;
  if (state.mode === 'play') update(dt);
  else if (state.mode === 'home') updateHome(dt);
  if (state.mode === 'play' || state.mode === 'home') view.goal.target.set(player.x, 0.9, player.z);
  if (state.mode !== 'paused' && state.mode !== 'menu' && state.mode !== 'loading') {
    animateHeroes(dt, t);
    glowFX.update(dt); dustFX.update(dt);
    updateFlashes(dt); updatePops(dt);
  }
  animateWorld(dt, t);
  updateCamera(dt, firstFrame);
  updateHomeUI();
  if (++gfx.frame % QUALITY[gfx.level].shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
  composer.render();
  if (firstFrame) {
    firstFrame = false;
    ui.loading.hidden = true;
    showSelect();
  }
}
setMuted(false);
loadDungeon(0); refreshPortals();
loadHero(state.hero);
setWhere('home');
state.mode = 'select';
setSelectView();
resize();
applyLive(); applyHeavy(); gfxLabel();
requestAnimationFrame(frame);
