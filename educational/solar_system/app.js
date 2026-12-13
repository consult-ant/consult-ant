import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BODIES, GROUPS, CURRICULUM, LESSONS, QUIZ, AU_KM, EARTH_RADIUS_KM, EARTH_G } from './data.js';
import { bodyTexture, earthTextures, ringTexture, glowTexture, dotTexture, dirFromLatLon, rng } from './textures.js';
import EARTH_MASK from './earth-mask.js';

const DEG = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);
const ISS_FIRST_DAYS = (Date.UTC(1998, 10, 20) - J2000) / 86400000; // the first part of the ISS was launched on 20 November 1998
const DAY_MS = 86400000;
const C_KM_S = 299792.458;
const OBLIQUITY = 23.4392911 * DEG;
const MIN_DAYS = (Date.UTC(1600, 0, 1) - J2000) / DAY_MS;
const MAX_DAYS = (Date.UTC(2400, 11, 31) - J2000) / DAY_MS;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SPEEDS = [
  { label: 'Real time', perSec: 1 / 86400 },
  { label: '1 minute per second', perSec: 1 / 1440 },
  { label: '1 hour per second', perSec: 1 / 24 },
  { label: '6 hours per second', perSec: 0.25 },
  { label: '1 day per second', perSec: 1 },
  { label: '1 week per second', perSec: 7 },
  { label: '1 month per second', perSec: 30.44 },
  { label: '1 year per second', perSec: 365.25 },
  { label: '10 years per second', perSec: 3652.5 }
];

// Explorer view: distances squashed (40 × AU^0.55) and bodies enlarged. True scale: 1 AU = 1000 units.
const EXP = { k: 40, p: 0.55, sun: 9, base: 1.1, pow: 0.6, minR: 0.05 };
const TRUE_AU = 1000;

const state = {
  days: (Date.now() - J2000) / DAY_MS,
  playing: !reduceMotion,
  reverse: false,
  speed: 4,
  blend: 0,
  blendFrom: 0,
  blendTo: 0,
  blendStart: 0,
  labels: true,
  orbits: true,
  axes: false,
  selected: null,
  focus: null,
  focusOffset: new THREE.Vector3(),
  flight: null,
  mass: 30,
  age: 10,
  lesson: null,
  quiz: null,
  afterBlend: null
};

const mapDistAU = (r, blend = state.blend) => lerp(EXP.k * Math.pow(r, EXP.p), TRUE_AU * r, blend);
const moonMap = (x) => (x <= 2.4 ? x : 2.4 + 0.5 * Math.log(x / 2.4));

// ---------------- Coordinates ----------------
function eqVecToScene(x, y, z, out = new THREE.Vector3()) {
  const ce = Math.cos(OBLIQUITY), se = Math.sin(OBLIQUITY);
  const ye = y * ce + z * se, ze = -y * se + z * ce;
  return out.set(x, ze, -ye);
}
function eqToScene(raDeg, decDeg, out = new THREE.Vector3()) {
  const ra = raDeg * DEG, dec = decDeg * DEG;
  return eqVecToScene(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec), out);
}
// IAU frame: Y is the north pole, X the ascending node of the equator on the celestial equator.
function frameFromPole(ra, dec) {
  const P = eqToScene(ra, dec);
  const Q = eqVecToScene(-Math.sin(ra * DEG), Math.cos(ra * DEG), 0);
  const Z = new THREE.Vector3().crossVectors(Q, P);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Q, P, Z));
}

// Kepler's equation M = E - e sin E, for M in [-pi, pi]. Danby's starting guess and a
// bracketed Newton step keep it stable for very stretched orbits such as Halley's.
function solveKepler(M, e) {
  let lo = -Math.PI, hi = Math.PI;
  let E = M + 0.85 * e * Math.sign(Math.sin(M));
  for (let k = 0; k < 60; k++) {
    const f = E - e * Math.sin(E) - M;
    if (f > 0) hi = E; else lo = E;
    let next = E - f / (1 - e * Math.cos(E));
    if (!(next > lo && next < hi)) next = (lo + hi) / 2; // stay inside the bracket
    if (Math.abs(next - E) < 1e-12) return next;
    E = next;
  }
  return E;
}

function elementsAt(o, d) {
  if (o.type === 'jpl') {
    const T = d / 36525;
    const el = o.el.map((v, i) => v + o.rate[i] * T);
    const [a, e, I, L, varpi, node] = el;
    return { a, e, I, node, peri: varpi - node, M: L - varpi };
  }
  const n = 360 / (Math.pow(o.a, 1.5) * 365.25);
  const tp = (o.perihelionYear - 2000) * 365.25 - 0.5;
  return { a: o.a, e: o.e, I: o.i, node: o.node, peri: o.peri, M: n * (d - tp) };
}

// Heliocentric position in AU (scene axes) for given elements and eccentric anomaly.
function posFromE(el, E, out) {
  const { a, e } = el;
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(el.peri * DEG), sw = Math.sin(el.peri * DEG);
  const cO = Math.cos(el.node * DEG), sO = Math.sin(el.node * DEG);
  const cI = Math.cos(el.I * DEG), sI = Math.sin(el.I * DEG);
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = sw * sI * xp + cw * sI * yp;
  return out.set(x, z, -y);
}

function helio(o, d, out) {
  const el = elementsAt(o, d);
  let M = (el.M % 360) * DEG;
  if (M > Math.PI) M -= 2 * Math.PI;
  if (M < -Math.PI) M += 2 * Math.PI;
  return posFromE(el, solveKepler(M, el.e), out);
}

// ---------------- Renderer and scene ----------------
const canvasEl = $('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
} catch (err) {
  $('loading-msg').textContent = 'Sorry, this browser could not start WebGL, which the 3D model needs.';
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
renderer.setClearColor(0x03050c, 1);
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1e-5, 1e10);
camera.position.set(300, 260, 420);
const skyScene = new THREE.Scene();
const skyCam = new THREE.PerspectiveCamera(45, camera.aspect, 0.1, 2000);

const controls = new OrbitControls(camera, canvasEl);
controls.enableDamping = !reduceMotion;
controls.dampingFactor = 0.08;
controls.rotateSpeed = 0.6;
controls.zoomSpeed = 1.15;
controls.panSpeed = 0.9;
controls.screenSpacePanning = true;
controls.maxDistance = 4e5;
controls.listenToKeyEvents(canvasEl);
controls.keyPanSpeed = 14;

scene.add(new THREE.AmbientLight(0x8fa0d0, 0.1));
const sunLight = new THREE.PointLight(0xfff4e8, 3.3, 0, 0);
scene.add(sunLight);

function srgbTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

const LOGDEPTH_V = '#include <common>\n#include <logdepthbuf_pars_vertex>\n';
const LOGDEPTH_F = '#include <logdepthbuf_pars_fragment>\n';

// ---------------- Background stars and Milky Way ----------------
(function buildSky() {
  const r = rng(99);
  const N_STARS = 3600, N_MW = 9000;
  const pos = new Float32Array((N_STARS + N_MW) * 3);
  const col = new Float32Array((N_STARS + N_MW) * 3);
  const size = new Float32Array(N_STARS + N_MW);
  const v = new THREE.Vector3();
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return s - 3; };
  const NGP = eqToScene(192.85948, 27.12825);
  const GC = eqToScene(266.405, -28.936);
  const gx = GC.clone().sub(NGP.clone().multiplyScalar(GC.dot(NGP))).normalize();
  const gy = new THREE.Vector3().crossVectors(NGP, gx);
  const tints = [[1, 0.85, 0.7], [1, 0.95, 0.88], [0.85, 0.9, 1], [0.75, 0.85, 1], [1, 1, 1]];
  for (let i = 0; i < N_STARS + N_MW; i++) {
    if (i < N_STARS) {
      const z = 2 * r() - 1, ph = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      v.set(s * Math.cos(ph), z, s * Math.sin(ph));
      const mag = Math.pow(r(), 6);
      size[i] = 1.1 + mag * 3.2;
      const t = tints[Math.floor(r() * tints.length)];
      const b = 0.45 + 0.55 * Math.pow(r(), 0.6);
      col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
    } else {
      // Milky Way: crowded towards the galactic plane and brighter towards the centre
      let l = (r() * 2 - 1) * Math.PI;
      if (r() < 0.45) l *= 0.35;
      const bLat = gauss() * 0.07 * (1.3 - 0.5 * Math.cos(l));
      v.copy(gx).multiplyScalar(Math.cos(bLat) * Math.cos(l))
        .addScaledVector(gy, Math.cos(bLat) * Math.sin(l))
        .addScaledVector(NGP, Math.sin(bLat)).normalize();
      size[i] = 0.9 + r() * 1.3;
      const b = (0.12 + 0.22 * r()) * (1.25 + 0.6 * Math.cos(l));
      col.set([b * 0.95, b * 0.9, b * 1.05], i * 3);
    }
    pos.set([v.x * 500, v.y * 500, v.z * 500], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uPR: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uPR;
      void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uPR; }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord - 0.5; float d = dot(p,p)*4.0; if(d>1.0) discard; gl_FragColor = vec4(vC * (1.0 - d), 1.0); }`,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true
  });
  skyScene.add(new THREE.Points(g, m));
})();

// ---------------- Belts (asteroids, Trojans, Kuiper Belt, Oort Cloud) ----------------
const beltMaterials = [];
function makeBelt(count, sample, { color, size, opacity }) {
  const r = rng(count * 7 + Math.round(size * 100));
  const orbit = new Float32Array(count * 4);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const s = sample(r);
    orbit.set([s.a, s.phase, s.incl, s.node], i * 4);
    seed[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e12);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uDays: { value: 0 }, uBlend: { value: 0 }, uSize: { value: size }, uPR: { value: renderer.getPixelRatio() },
      uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }
    },
    vertexShader: LOGDEPTH_V + `
      attribute vec4 aOrbit; attribute float aSeed;
      uniform float uDays, uBlend, uSize, uPR;
      varying float vA;
      void main(){
        float a = aOrbit.x;
        float n = 6.2831853 / (pow(a, 1.5) * 365.25);
        float th = aOrbit.y + n * uDays;
        float ci = cos(aOrbit.z), si = sin(aOrbit.z), cO = cos(aOrbit.w), sO = sin(aOrbit.w);
        float ct = cos(th), st = sin(th);
        vec3 e = vec3(cO*ct - sO*st*ci, sO*ct + cO*st*ci, st*si);
        vec3 dir = vec3(e.x, e.z, -e.y);
        float d = mix(${EXP.k.toFixed(1)} * pow(a, ${EXP.p}), ${TRUE_AU.toFixed(1)} * a, uBlend);
        vec4 mv = modelViewMatrix * vec4(dir * d, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPR * (0.55 + 0.9 * aSeed);
        vA = 0.3 + 0.7 * aSeed;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: LOGDEPTH_F + `
      uniform vec3 uColor; uniform float uOpacity; varying float vA;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord - 0.5; float d = dot(p,p)*4.0; if (d > 1.0) discard;
        gl_FragColor = vec4(uColor, (1.0 - d) * vA * uOpacity);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false
  });
  beltMaterials.push(m);
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  scene.add(pts);
  return { points: pts, material: m };
}
const KIRKWOOD = [2.502, 2.825, 2.958, 3.279];
const asteroidBelt = makeBelt(4200, (r) => {
  let a;
  do { a = 2.1 + Math.pow(r(), 0.8) * 1.2; } while (KIRKWOOD.some((k) => Math.abs(a - k) < 0.025));
  return { a, phase: r() * Math.PI * 2, incl: Math.abs((r() + r() + r() - 1.5) * 0.25), node: r() * Math.PI * 2 };
}, { color: '#b8a98f', size: 1.8, opacity: 0.85 });
const trojans = makeBelt(1400, (r) => {
  const lead = r() < 0.5 ? 1 : -1;
  const node = r() * Math.PI * 2;
  const lam = (34.4 + lead * 60 + (r() + r() - 1) * 22) * DEG;
  return { a: 5.2 + (r() - 0.5) * 0.12, phase: lam - node, incl: Math.abs((r() + r() - 1) * 0.35), node };
}, { color: '#c9b48e', size: 1.6, opacity: 0.7 });
const kuiper = makeBelt(5200, (r) => {
  const u = r();
  let a, incl;
  if (u < 0.62) { a = 42 + r() * 6; incl = Math.abs((r() + r() - 1) * 0.12); }
  else if (u < 0.85) { a = 39.4 + (r() - 0.5) * 0.6; incl = Math.abs((r() + r() - 1) * 0.4); }
  else { a = 30 + Math.pow(r(), 2) * 70; incl = Math.abs((r() + r() - 1) * 0.6); }
  return { a, phase: r() * Math.PI * 2, incl, node: r() * Math.PI * 2 };
}, { color: '#9ec3e6', size: 1.7, opacity: 0.7 });
const oort = makeBelt(3500, (r) => {
  const a = 2000 * Math.pow(50, r());
  return { a, phase: r() * Math.PI * 2, incl: Math.acos(2 * r() - 1), node: r() * Math.PI * 2 };
}, { color: '#9fb0d6', size: 1.6, opacity: 0.6 });

// ---------------- Bodies ----------------
const bodies = BODIES.map((d) => ({ ...d }));
const byId = Object.fromEntries(bodies.map((b) => [b.id, b]));
for (const b of bodies) {
  b.parentBody = b.parent ? byId[b.parent] : null;
  b.moonsList = bodies.filter((m) => m.parent === b.id && (m.kind === 'moon' || m.kind === 'craft'));
  b.real = new THREE.Vector3();
  b.scene = new THREE.Vector3();
  b.screen = { x: 0, y: 0, r: 0, dist: 1, on: false };
  b.spinAngle = 0;
  b.blurred = false;
  b.visible = true;
  if (b.radiusKm) {
    b.rExp = b.kind === 'star' ? EXP.sun
      : b.kind === 'craft' ? 0.03
      : Math.max(EXP.minR, EXP.base * Math.pow(b.radiusKm / EARTH_RADIUS_KM, EXP.pow));
    b.rTrue = (b.radiusKm / AU_KM) * TRUE_AU;
  }
}
const radiusOf = (b) => (b.radiusKm ? lerp(b.rExp, b.rTrue, state.blend) : 0);
const isHelio = (b) => b.orbit && (b.orbit.type === 'jpl' || b.orbit.type === 'kep');

const unitSphere = new THREE.SphereGeometry(1, 64, 48);
const smallSphere = new THREE.SphereGeometry(1, 32, 24);
const glowTex = srgbTexture(glowTexture());
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
const Y_AXIS = new THREE.Vector3(0, 1, 0), X_AXIS = new THREE.Vector3(1, 0, 0);

const atmosphereShader = {
  vertexShader: LOGDEPTH_V + `
    varying vec3 vN; varying vec3 vW;
    void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: LOGDEPTH_F + `
    uniform vec3 uColor; uniform float uStrength; uniform vec3 uSun;
    varying vec3 vN; varying vec3 vW;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN); vec3 L = normalize(uSun - vW);
      float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.6);
      float day = smoothstep(-0.3, 0.35, dot(N, L));
      float a = rim * day * uStrength;
      gl_FragColor = vec4(uColor * a, a);
      #include <colorspace_fragment>
    }`
};

// ---------------- The highlighted country ----------------
// Outlines load in the background. A saved choice keeps its position too, so its dot is right straight away;
// otherwise nothing is marked until the outlines (and the guess from the time zone) are in.
let COUNTRIES = null;
const place = { name: 'United Kingdom', lat: 53.91, lon: -2.5, known: false };
let placeSaved = false; // true once the visitor has picked a country themselves
try {
  const saved = localStorage.getItem('ssx-country');
  if (saved !== null) {
    place.name = saved; placeSaved = true;
    const at = (localStorage.getItem('ssx-country-at') || '').split(',').map(Number);
    if (!saved) place.known = true; // "None"
    else if (at.length === 2 && at.every(Number.isFinite)) { [place.lat, place.lon] = at; place.known = true; }
  }
} catch { /* storage may be blocked */ }
const placeShown = () => !!place.name && place.known;
// "the United Kingdom", "the Philippines", but "France"
function placeName(capital = false) {
  const n = place.name;
  const the = /^(United |Democratic |Central African|Dominican)|(Islands|Republic|Territory|Territories|Lands)$|^(Netherlands|Philippines|Bahamas|Gambia|Maldives|Comoros|Seychelles)$/.test(n);
  return the ? `${capital ? 'The' : 'the'} ${n}` : n;
}

// Shadows between a planet and its rings, worked out per pixel in view space.
const ringedBodies = [];
const SHADOW_UNIFORMS = `
uniform sampler2D uRingTex; uniform vec3 uRingC; uniform vec3 uRingN; uniform vec3 uSunV; uniform vec3 uRingR;`;
const RING_SHADOW_GLSL = `{
  vec3 sP = -vViewPosition;
  vec3 sL = normalize(uSunV - sP);
  float sDn = dot(sL, uRingN);
  if (abs(sDn) > 1e-4) {
    float sT = dot(uRingC - sP, uRingN) / sDn;
    float sR = length(sP + sT * sL - uRingC) / uRingR.x;
    if (sT > 0.0 && sR > uRingR.y && sR < uRingR.z) {
      float sA = texture2D(uRingTex, vec2((sR - uRingR.y) / (uRingR.z - uRingR.y), 0.5)).a;
      outgoingLight *= 1.0 - 0.8 * sA;
    }
  }
}`;
const PLANET_SHADOW_GLSL = `{
  vec3 sP = -vViewPosition;
  vec3 sL = normalize(uSunV - sP);
  vec3 sO = sP - uRingC;
  float sB = dot(sO, sL);
  float sD = sqrt(max(dot(sO, sO) - sB * sB, 0.0));
  if (sB < 0.0) outgoingLight *= mix(0.1, 1.0, smoothstep(uRingR.x * 0.97, uRingR.x * 1.03, sD));
}`;
function addShadowShader(mat, uniforms, glsl, key) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${SHADOW_UNIFORMS}`)
      .replace('#include <opaque_fragment>', `${glsl}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
}
const shadowV = new THREE.Vector3(), shadowQ = new THREE.Quaternion();
function updateRingShadows() {
  camera.updateMatrixWorld();
  const view = camera.matrixWorldInverse;
  byId.sun.anchor.getWorldPosition(shadowV).applyMatrix4(view);
  for (const b of ringedBodies) {
    const u = b.ringShadow;
    u.uSunV.value.copy(shadowV);
    b.sized.getWorldPosition(u.uRingC.value).applyMatrix4(view);
    u.uRingN.value.set(0, 1, 0).applyQuaternion(b.frame.getWorldQuaternion(shadowQ)).transformDirection(view);
    u.uRingR.value.x = b.sized.getWorldScale(tmpV2).x;
  }
}

function buildBody(b) {
  b.anchor = new THREE.Group();
  b.frame = new THREE.Group();
  b.sized = new THREE.Group();
  b.spinner = new THREE.Group();
  b.anchor.add(b.frame);
  b.frame.add(b.sized);
  b.sized.add(b.spinner);
  scene.add(b.anchor);

  if (b.pole && !(b.orbit && b.orbit.type === 'luna')) b.frame.quaternion.copy(frameFromPole(b.pole[0], b.pole[1]));
  else if (b.tilt != null) b.frame.quaternion.setFromAxisAngle(X_AXIS, b.tilt * DEG);

  if (b.kind === 'region') return;

  if (b.kind === 'star') {
    b.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: null }, uHasMap: { value: 0 }, uTime: { value: 0 } },
      vertexShader: LOGDEPTH_V + `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: LOGDEPTH_F + `uniform sampler2D uMap; uniform float uHasMap, uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
          #include <logdepthbuf_fragment>
          vec3 base = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(1.0, 0.62, 0.2);
          float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
          float flick = 0.05 * sin(uTime * 1.7 + vUv.x * 60.0) * sin(uTime * 1.1 + vUv.y * 45.0);
          vec3 col = base * (0.5 + 0.62 * pow(mu, 0.45) + flick) * 1.15;
          col = mix(col, vec3(1.0, 0.42, 0.08), (1.0 - mu) * 0.3);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`
    });
    b.mesh = new THREE.Mesh(unitSphere, b.material);
    b.spinner.add(b.mesh);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd27a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.setScalar(6);
    b.sized.add(glow);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a40, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.22 }));
    halo.scale.setScalar(14);
    b.sized.add(halo);
    // a constant-size star sprite so the Sun still shines when it is far away
    b.star = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, sizeAttenuation: false }));
    b.anchor.add(b.star);
    return;
  }

  if (b.id === 'iss') {
    // a little glow of their own, so the station still shows up over Earth's night side
    const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.6, metalness: 0.3, emissive: 0x3a2e12 });
    const grey = new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.6, emissive: 0x2a2e34 });
    const truss = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.12), grey);
    b.spinner.add(truss);
    const mod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 12), grey);
    mod.rotation.x = Math.PI / 2;
    b.spinner.add(mod);
    for (const x of [-0.85, -0.45, 0.45, 0.85]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 1.4), gold);
      p.position.x = x;
      b.spinner.add(p);
    }
    b.sized.scale.setScalar(0.03);
    return;
  }
  if (b.id === 'voyager1') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.5, metalness: 0.4 });
    const dish = new THREE.Mesh(new THREE.ConeGeometry(1, 0.35, 24, 1, true), mat);
    dish.material.side = THREE.DoubleSide;
    b.spinner.add(dish);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), mat);
    boom.rotation.z = Math.PI / 2;
    boom.position.y = -0.4;
    b.spinner.add(boom);
    return;
  }

  const geo = b.kind === 'planet' || b.id === 'moon' ? unitSphere : smallSphere;
  b.material = new THREE.MeshStandardMaterial({ color: b.color, roughness: 1, metalness: 0 });
  b.mesh = new THREE.Mesh(geo, b.material);
  if (b.shape) b.mesh.scale.set(b.shape[0], b.shape[1], b.shape[2]);
  b.spinner.add(b.mesh);

  if (b.atmosphere) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(b.atmosphere.color) }, uStrength: { value: b.atmosphere.strength }, uSun: { value: new THREE.Vector3() } },
      ...atmosphereShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const shell = new THREE.Mesh(geo, m);
    shell.scale.setScalar(1.035);
    b.sized.add(shell);
    b.atmoMat = m;
  }
  if (b.rings) {
    const { inner, outer } = b.rings;
    const g = new THREE.RingGeometry(inner, outer, 192, 1);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (r - inner) / (outer - inner), 0.5);
    }
    g.rotateX(-Math.PI / 2);
    const tex = srgbTexture(ringTexture(b.rings));
    const ringMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false });
    const ring = new THREE.Mesh(g, ringMat);
    b.sized.add(ring);
    // the rings throw a shadow on the planet, and the planet on the rings
    b.ringShadow = {
      uRingTex: { value: tex }, uRingC: { value: new THREE.Vector3() }, uRingN: { value: new THREE.Vector3(0, 1, 0) },
      uSunV: { value: new THREE.Vector3() }, uRingR: { value: new THREE.Vector3(1, inner, outer) }
    };
    addShadowShader(b.material, b.ringShadow, RING_SHADOW_GLSL, 'ring-shadow');
    addShadowShader(ringMat, b.ringShadow, PLANET_SHADOW_GLSL, 'planet-shadow');
    ringedBodies.push(b);
  }
  if (['planet', 'dwarf', 'star'].includes(b.kind) || b.id === 'moon') {
    const axis = new THREE.Group();
    const north = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.7, 0)]), new THREE.LineBasicMaterial({ color: 0xff7a3d }));
    const south = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1.7, 0)]), new THREE.LineBasicMaterial({ color: 0x8090b8 }));
    axis.add(north, south);
    axis.visible = false;
    b.sized.add(axis);
    b.axis = axis;
  }
  if (b.id === 'earth') {
    b.clouds = new THREE.Mesh(unitSphere, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, roughness: 1 }));
    b.clouds.scale.setScalar(1.012);
    b.clouds.visible = false;
    b.spinner.add(b.clouds);
    // the highlighted country: its shape painted on a transparent shell, plus a dot in its middle
    b.placeCanvas = document.createElement('canvas');
    b.placeCanvas.width = 2048; b.placeCanvas.height = 1024;
    b.placeTex = srgbTexture(b.placeCanvas);
    b.placeMesh = new THREE.Mesh(unitSphere, new THREE.MeshBasicMaterial({ map: b.placeTex, transparent: true, depthWrite: false }));
    b.placeMesh.scale.setScalar(1.014);
    b.spinner.add(b.placeMesh);
    const dir = dirFromLatLon(place.lat, place.lon);
    b.ukMarker = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a3d }));
    b.ukMarker.position.set(dir[0], dir[1], dir[2]).multiplyScalar(1.02);
    b.spinner.add(b.ukMarker);
  }
  if (b.extra === 'comet') {
    const tailGeo = new THREE.CylinderGeometry(1, 0.04, 1, 32, 1, true).translate(0, 0.5, 0);
    const tailMat = (color, strength) => new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } },
      vertexShader: LOGDEPTH_V + `varying float vT; varying vec3 vN; varying vec3 vW;
        void main(){ vT = position.y; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: LOGDEPTH_F + `uniform vec3 uColor; uniform float uStrength; varying float vT; varying vec3 vN; varying vec3 vW;
        void main(){
          #include <logdepthbuf_fragment>
          float fall = pow(1.0 - vT, 1.7);
          float edge = pow(abs(dot(normalize(vN), normalize(cameraPosition - vW))), 1.3);
          float a = fall * edge * uStrength;
          gl_FragColor = vec4(uColor * a, a);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    b.ionTail = new THREE.Mesh(tailGeo, tailMat('#8fd0ff', 0.9));
    b.dustTail = new THREE.Mesh(tailGeo, tailMat('#ffe6b5', 0.7));
    b.coma = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xbfe6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    for (const o of [b.ionTail, b.dustTail, b.coma]) { o.visible = false; o.frustumCulled = false; scene.add(o); }
  }
}
bodies.forEach(buildBody);

// Moon orbital planes: parent's equator, turned by a node angle and tilted by the inclination.
for (const b of bodies) {
  if (b.orbit && b.orbit.type === 'sat') {
    const o = b.orbit;
    const incl = o.retro ? 180 - o.incl : o.incl;
    const q = b.parentBody.frame.quaternion.clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS, (o.phase * 1.7) * DEG))
      .multiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, incl * DEG));
    b.orbitQuat = q;
    b.frame.quaternion.copy(q);
  }
}

// ---------------- Orbit lines ----------------
const orbitGroup = new THREE.Group();
scene.add(orbitGroup);
const circleGeo = (() => {
  const pts = [];
  for (let i = 0; i < 128; i++) { const t = (i / 128) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t), 0, -Math.sin(t))); }
  return new THREE.BufferGeometry().setFromPoints(pts);
})();
for (const b of bodies) {
  if (!b.orbit || b.orbit.type === 'voyager') continue;
  const mat = new THREE.LineBasicMaterial({ color: b.color, transparent: true, opacity: 0.35, depthWrite: false });
  if (isHelio(b)) {
    const n = b.orbit.type === 'kep' && b.orbit.e > 0.5 ? 1024 : 360;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    b.orbitLine = new THREE.LineLoop(g, mat);
    b.orbitLine.userData.n = n;
    b.orbitLine.frustumCulled = false;
  } else {
    b.orbitLine = new THREE.LineLoop(circleGeo, mat);
  }
  b.orbitLine.userData.baseOpacity = b.kind === 'planet' ? 0.38 : b.kind === 'dwarf' || b.kind === 'comet' ? 0.26 : 0.3;
  orbitGroup.add(b.orbitLine);
}
let orbitsBuiltAt = { days: NaN, blend: NaN };
function rebuildHelioOrbits() {
  for (const b of bodies) {
    if (!isHelio(b) || !b.orbitLine) continue;
    const el = elementsAt(b.orbit, state.days);
    const n = b.orbitLine.userData.n;
    const arr = b.orbitLine.geometry.attributes.position.array;
    for (let i = 0; i < n; i++) {
      posFromE(el, (i / n) * Math.PI * 2, tmpV);
      const r = tmpV.length();
      tmpV.multiplyScalar(mapDistAU(r) / r);
      arr[i * 3] = tmpV.x; arr[i * 3 + 1] = tmpV.y; arr[i * 3 + 2] = tmpV.z;
    }
    b.orbitLine.geometry.attributes.position.needsUpdate = true;
    b.orbitLine.geometry.computeBoundingSphere();
  }
  orbitsBuiltAt = { days: state.days, blend: state.blend };
}

// ---------------- Marker dots (so tiny bodies still show) ----------------
const markerBodies = bodies.filter((b) => b.kind !== 'region');
const markerGeo = new THREE.BufferGeometry();
markerGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(markerBodies.length * 3), 3));
markerGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(markerBodies.length * 4), 4));
const markers = new THREE.Points(markerGeo, new THREE.PointsMaterial({
  size: 6 * renderer.getPixelRatio(), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, map: new THREE.CanvasTexture(dotTexture())
}));
markers.frustumCulled = false;
scene.add(markers);

// ---------------- Positions ----------------
function voyagerPosition(d, out) {
  const year = 2000 + d / 365.25;
  if (year < 1981) return null;
  const r = 172.9 + 3.57 * (year - 2026.95);
  return eqToScene(258.3, 12.05, out).multiplyScalar(r);
}

function updatePositions(d) {
  const T = state.blend;
  for (const b of bodies) {
    if (b.kind === 'star') continue;
    const o = b.orbit;
    if (!o) continue;
    if (o.type === 'jpl' || o.type === 'kep') {
      helio(o, d, b.real);
      const r = b.real.length();
      b.scene.copy(b.real).multiplyScalar(mapDistAU(r) / r);
    } else if (o.type === 'sat') {
      const P = b.parentBody;
      const th = (o.phase + (360 * d) / o.periodDays) * DEG;
      b.orbitAngle = th;
      tmpV.set(Math.cos(th), 0, -Math.sin(th)).applyQuaternion(b.orbitQuat);
      b.real.copy(P.real).addScaledVector(tmpV, o.aKm / AU_KM);
      b.orbitDist = lerp(P.rExp * moonMap(o.aKm / P.radiusKm), (o.aKm / AU_KM) * TRUE_AU, T);
      b.scene.copy(P.scene).addScaledVector(tmpV, b.orbitDist);
      if (b.id === 'iss') b.inRange = d >= ISS_FIRST_DAYS;
    } else if (o.type === 'luna') {
      const P = b.parentBody;
      const L = 218.316 + 13.176396 * d, M = (134.963 + 13.064993 * d) * DEG, F = (93.272 + 13.22935 * d) * DEG;
      const lam = (L + 6.289 * Math.sin(M)) * DEG, bet = 5.128 * Math.sin(F) * DEG;
      const km = 385001 - 20905 * Math.cos(M);
      tmpV.set(Math.cos(bet) * Math.cos(lam), Math.sin(bet), -Math.cos(bet) * Math.sin(lam));
      b.real.copy(P.real).addScaledVector(tmpV, km / AU_KM);
      b.orbitDist = lerp(P.rExp * moonMap(km / P.radiusKm), (km / AU_KM) * TRUE_AU, T);
      b.scene.copy(P.scene).addScaledVector(tmpV, b.orbitDist);
      b.lunaDir = tmpV.clone();
      b.lunaNode = (125.044 - 0.0529538 * d) * DEG;
    } else if (o.type === 'voyager') {
      const p = voyagerPosition(d, b.real);
      b.inRange = !!p;
      if (p) {
        const r = b.real.length();
        b.scene.copy(b.real).multiplyScalar(mapDistAU(r) / r);
      }
    }
  }
}

function spinTarget(b, d) {
  return b.spin ? (b.spin[0] + b.spin[1] * d) * DEG : 0;
}

function updateTransforms(dt, perSec) {
  const exact = !state.playing || Math.abs(perSec) <= 1.01;
  const maxRate = Math.PI * 2 * 0.4;
  for (const b of bodies) {
    if (b.kind === 'region') continue;
    b.anchor.position.copy(b.scene);
    const r = radiusOf(b);
    if (b.kind === 'craft') {
      const s = lerp(b.id === 'iss' ? 0.03 : 0.05, b.id === 'iss' ? 0.0004 : 0.0002, state.blend);
      b.sized.scale.setScalar(s);
    } else {
      b.sized.scale.setScalar(r);
    }
    if (b.orbit && b.orbit.type === 'sat') {
      b.spinner.rotation.y = b.orbitAngle + Math.PI; // tidally locked: +X faces the parent
    } else if (b.orbit && b.orbit.type === 'luna') {
      b.spinner.rotation.y = Math.atan2(b.lunaDir.z, -b.lunaDir.x);
    } else if (b.spin) {
      const target = spinTarget(b, state.days);
      if (exact) b.spinAngle = target;
      else b.spinAngle += clamp(b.spin[1] * DEG * perSec * dt, -maxRate * dt, maxRate * dt);
      b.spinner.rotation.y = b.spinAngle;
    }
    if (b.clouds) b.clouds.rotation.y = state.days * 0.05;
    if (b.atmoMat) b.atmoMat.uniforms.uSun.value.set(0, 0, 0);
    if (b.axis) b.axis.visible = state.axes;
  }
}

// Bodies whose orbit would flash past in under half a second become a blur: hide them and brighten the orbit.
const periodOf = (b) => b.periodDays || (b.kind !== 'star' && b.parent === 'sun' ? b.yearDays : 0);
function updateBlur(perSec) {
  const rate = state.playing ? Math.abs(perSec) : 0;
  for (const b of bodies) {
    const period = periodOf(b);
    const was = b.blurred;
    b.blurred = !!period && rate > 0 && period / rate < 0.5;
    if (b === state.focus && was !== b.blurred) {
      state.focusOffset.copy(controls.target).sub(followPoint(b));
    }
  }
}

function updateComet() {
  const b = byId.halley;
  const r = b.real.length();
  const act = smoothstep(4.5, 1.0, r);
  const show = act > 0.01 && !b.blurred;
  for (const o of [b.ionTail, b.dustTail, b.coma]) o.visible = show;
  if (!show) return;
  const away = tmpV.copy(b.real).normalize();
  helio(b.orbit, state.days + 1, tmpV2).sub(b.real).normalize();
  const len = act * lerp(16, 320, state.blend);
  const width = lerp(0.12, 0.08, state.blend);
  b.ionTail.position.copy(b.scene);
  b.ionTail.quaternion.setFromUnitVectors(Y_AXIS, away);
  b.ionTail.scale.set(len * 0.05, len * 1.25, len * 0.05);
  const dustDir = tmpV.clone().multiplyScalar(0.85).addScaledVector(tmpV2, -0.35).normalize();
  b.dustTail.position.copy(b.scene);
  b.dustTail.quaternion.setFromUnitVectors(Y_AXIS, dustDir);
  b.dustTail.scale.set(len * width, len, len * width);
  b.coma.position.copy(b.scene);
  b.coma.scale.setScalar(len * 0.22 + 0.2);
}

// ---------------- Textures (generated in the background) ----------------
const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
function textureSize(b) {
  if (b.kind === 'star') return [512, 256];
  if (b.id === 'jupiter' || b.id === 'saturn' || b.id === 'moon') return isSmall ? [512, 256] : [1024, 512];
  if (b.kind === 'planet' || b.kind === 'dwarf' || ['io', 'europa', 'ganymede', 'callisto', 'titan', 'triton'].includes(b.id)) return [512, 256];
  return [256, 128];
}
async function generateTextures(onProgress) {
  const order = ['sun', 'earth', 'moon', 'jupiter', 'saturn', 'mars', 'venus', 'mercury', 'uranus', 'neptune', 'pluto'];
  const list = [...order.map((id) => byId[id]), ...bodies.filter((b) => !order.includes(b.id) && b.look)];
  let done = 0;
  for (const b of list) {
    await nextFrame();
    try {
      if (b.id === 'earth') {
        const size = isSmall ? 1024 : 2048;
        const t = await earthTextures(EARTH_MASK, size, size / 2);
        b.material.map = srgbTexture(t.map);
        const rough = new THREE.CanvasTexture(t.rough);
        b.material.roughnessMap = rough;
        b.material.color.set(0xffffff);
        b.material.needsUpdate = true;
        b.clouds.material.map = srgbTexture(t.clouds);
        b.clouds.material.needsUpdate = true;
        b.clouds.visible = true;
      } else if (b.kind === 'star') {
        const [w, h] = textureSize(b);
        const tex = new THREE.CanvasTexture(bodyTexture(b.look, w, h));
        tex.colorSpace = THREE.SRGBColorSpace;
        b.material.uniforms.uMap.value = tex;
        b.material.uniforms.uHasMap.value = 1;
      } else {
        const [w, h] = textureSize(b);
        b.material.map = srgbTexture(bodyTexture(b.look, w, h));
        b.material.color.set(0xffffff);
        b.material.needsUpdate = true;
      }
    } catch (err) {
      console.warn('Texture failed for', b.id, err);
    }
    done++;
    onProgress(b, done, list.length);
  }
}

// ---------------- Labels ----------------
const labelLayer = $('labels');
const PRIORITY = { star: 0, planet: 1, dwarf: 2, region: 3, comet: 3, small: 3, craft: 4, moon: 5 };
for (const b of bodies) {
  const el = document.createElement('button');
  el.type = 'button';
  el.tabIndex = -1;
  el.className = `lbl lbl--${b.kind}`;
  el.style.setProperty('--c', b.color);
  el.textContent = b.short || b.name;
  el.addEventListener('click', () => select(b.id, { fly: true }));
  labelLayer.appendChild(el);
  b.labelEl = el;
  b.labelW = 60;
  if (b.region) {
    const { labelAU, labelAngle, labelLat = 0 } = b.region;
    b.labelDir = new THREE.Vector3(Math.cos(labelLat * DEG) * Math.cos(labelAngle * DEG), Math.sin(labelLat * DEG), -Math.cos(labelLat * DEG) * Math.sin(labelAngle * DEG));
  }
}
const ukLabel = document.createElement('span');
ukLabel.className = 'lbl lbl--marker';
ukLabel.textContent = place.name;
labelLayer.appendChild(ukLabel);
function measureLabels() { for (const b of bodies) b.labelW = b.labelEl.offsetWidth || 60; }
document.fonts?.ready.then(measureLabels);

const selectRing = $('select-ring');
const proj = new THREE.Vector3();
let viewW = window.innerWidth, viewH = window.innerHeight;
function screenOf(pos, r, out) {
  proj.copy(pos).project(camera);
  const dist = camera.position.distanceTo(pos);
  out.on = proj.z < 1 && proj.z > -1 && dist > 0;
  out.x = (proj.x * 0.5 + 0.5) * viewW;
  out.y = (-proj.y * 0.5 + 0.5) * viewH;
  out.dist = dist;
  out.r = r / (dist * Math.tan((camera.fov * DEG) / 2)) * (viewH / 2);
  return out;
}

function labelPosition(b, out) {
  if (b.region) return out.copy(b.labelDir).multiplyScalar(mapDistAU(b.region.labelAU));
  return out.copy(b.scene);
}

function bodyShown(b) {
  if (b.kind === 'region') return true;
  if (b.blurred) return false;
  if ((b.id === 'voyager1' || b.id === 'iss') && !b.inRange) return false;
  return true;
}

function updateScreen() {
  for (const b of bodies) {
    labelPosition(b, tmpV);
    screenOf(tmpV, radiusOf(b), b.screen);
    if (!bodyShown(b)) b.screen.on = false;
  }
}

const placed = [];
const occluders = [];
// bodies that fill a good part of the screen hide the labels and dots of things behind them
function findOccluders() {
  occluders.length = 0;
  for (const b of bodies) if (b.kind !== 'region' && b.screen.on && b.screen.r > 14) occluders.push(b);
}
// lx, ly, lw: the label's box (top-left corner and width), if there is one
function hiddenBehind(b, lx, ly, lw = 0) {
  const s = b.screen;
  for (const o of occluders) {
    const O = o.screen;
    if (o === b || o === b.parentBody || (b.kind !== 'region' && s.dist <= O.dist)) continue;
    if (Math.hypot(s.x - O.x, s.y - O.y) < O.r * 0.98) return true;
    // the label itself would sit on top of the nearer body
    if (lx !== undefined && Math.hypot(clamp(O.x, lx, lx + lw) - O.x, clamp(O.y, ly, ly + 20) - O.y) < O.r) return true;
  }
  return false;
}
// labels never sit underneath the buttons, bars and panels
const UI_SELECTORS = ['.title-block', '.top-actions', '.site-back', '.site-info', '.timebar', '#sidebar', '#info', '#tip'];
function uiRects() {
  const out = [];
  for (const sel of UI_SELECTORS) {
    const el = document.querySelector(sel);
    if (!el || el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push(r);
  }
  return out;
}
function updateLabels() {
  placed.length = 0;
  const ui = uiRects();
  // Earth's label wins over its neighbours when the inner planets crowd together
  const rank = (b) => (b.id === 'earth' ? 0.5 : PRIORITY[b.kind]);
  const order = bodies.slice().sort((a, b) => (a === state.selected ? -1 : b === state.selected ? 1 : rank(a) - rank(b)));
  for (const b of order) {
    const s = b.screen;
    let show = state.labels && s.on;
    if (show && (b.kind === 'moon' || b.kind === 'craft') && b.parentBody && b.parentBody.kind !== 'star') {
      const P = b.parentBody.screen;
      const sep = Math.hypot(s.x - P.x, s.y - P.y);
      show = sep > Math.max(P.r, 3) + 24;
    }
    if (show && b.id === 'oort-cloud') show = b.screen.dist > mapDistAU(1500);
    if (show && b.kind === 'region' && b.id !== 'oort-cloud') show = s.dist < mapDistAU(b.region.outer) * 40;
    // belt names are noise in a close-up of one body
    if (show && b.kind === 'region' && state.focus && state.focus.kind !== 'region' && state.focus.kind !== 'star' && state.focus.screen.r > 50) show = false;
    if (b === state.selected && s.on) show = true;
    const x = b.kind === 'region' ? s.x - b.labelW / 2 : s.x + Math.max(s.r, 3) + 6;
    const y = s.y - 10;
    if (show && b !== state.selected && hiddenBehind(b, x, y, b.labelW)) show = false;
    if (show) {
      const w = b.labelW;
      for (const r of ui) {
        if (x < r.right && x + w > r.left && y < r.bottom && y + 20 > r.top) { show = false; break; }
      }
    }
    if (show && b !== state.selected) {
      for (const p of placed) {
        if (x < p[0] + p[2] && x + b.labelW > p[0] && y < p[1] + 20 && y + 20 > p[1]) { show = false; break; }
      }
    }
    if (show) {
      placed.push([x, y, b.labelW]);
      b.labelEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      b.labelEl.style.visibility = 'visible';
    } else {
      b.labelEl.style.visibility = 'hidden';
    }
  }
  // the UK marker, when Earth is close and the UK faces us
  const earth = byId.earth;
  let ukShow = false;
  if (state.labels && placeShown() && earth.screen.on && earth.screen.r > 40) {
    earth.ukMarker.getWorldPosition(tmpV);
    const facing = tmpV2.copy(tmpV).sub(earth.scene).normalize().dot(tmpV.clone().sub(camera.position).normalize()) < -0.15;
    if (facing) {
      const s = screenOf(tmpV, 0, {});
      ukLabel.style.transform = `translate(${(s.x + 8).toFixed(1)}px, ${(s.y - 10).toFixed(1)}px)`;
      ukShow = true;
    }
  }
  earth.ukMarker.visible = placeShown() && earth.screen.r > 40;
  ukLabel.style.visibility = ukShow ? 'visible' : 'hidden';

  const sel = state.selected;
  if (sel && sel.kind !== 'region' && sel.screen.on) {
    const d = Math.max(sel.screen.r, 5) * 2 + 14;
    selectRing.hidden = false;
    selectRing.style.width = selectRing.style.height = `${d}px`;
    selectRing.style.transform = `translate(${(sel.screen.x - d / 2).toFixed(1)}px, ${(sel.screen.y - d / 2).toFixed(1)}px)`;
  } else {
    selectRing.hidden = true;
  }
}

function updateMarkers() {
  const pos = markerGeo.attributes.position.array, col = markerGeo.attributes.color.array;
  const c = new THREE.Color();
  markerBodies.forEach((b, i) => {
    pos[i * 3] = b.scene.x; pos[i * 3 + 1] = b.scene.y; pos[i * 3 + 2] = b.scene.z;
    c.set(b.color);
    let a = bodyShown(b) ? 1 - smoothstep(1.5, 4, b.screen.r) : 0;
    if (b.kind === 'star' || hiddenBehind(b)) a = 0;
    if ((b.kind === 'moon' || b.kind === 'craft') && b.parentBody.kind !== 'star') {
      const P = b.parentBody.screen;
      a *= smoothstep(4, 12, Math.hypot(b.screen.x - P.x, b.screen.y - P.y) - P.r);
    }
    col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = a;
    b.anchor.visible = bodyShown(b);
  });
  markerGeo.attributes.position.needsUpdate = true;
  markerGeo.attributes.color.needsUpdate = true;
  // the Sun's constant-size sparkle
  const sun = byId.sun;
  const px = 44 * smoothstep(6, 1.5, sun.screen.r);
  sun.star.visible = px > 1;
  sun.star.scale.setScalar((px * 2 * Math.tan((camera.fov * DEG) / 2)) / viewH);
}

function updateOrbitLines() {
  const tanH = Math.tan((camera.fov * DEG) / 2);
  // in a close-up, the big Sun-centred orbits of other bodies only clutter the view
  const F = state.focus;
  const closeUp = F && F.kind !== 'region' ? smoothstep(40, 160, F.screen.r) : 0;
  const home = F ? (F.parentBody && F.parentBody.kind !== 'star' ? F.parentBody : F) : null;
  for (const b of bodies) {
    const line = b.orbitLine;
    if (!line) continue;
    let op = state.orbits ? line.userData.baseOpacity : 0;
    if (b.orbit.type === 'sat' || b.orbit.type === 'luna') {
      const P = b.parentBody;
      line.position.copy(P.scene);
      if (b.orbit.type === 'luna') line.quaternion.setFromAxisAngle(Y_AXIS, b.lunaNode).multiply(tmpQ.setFromAxisAngle(X_AXIS, 5.145 * DEG));
      else line.quaternion.copy(b.orbitQuat);
      line.scale.setScalar(b.orbitDist);
      const px = (b.orbitDist / (P.screen.dist * tanH)) * (viewH / 2);
      op *= smoothstep(18, 60, px);
      if (b.kind === 'craft') op *= 0.6;
    }
    else if (b !== home) op *= 1 - 0.75 * closeUp;
    if (b.blurred && state.orbits) op = Math.max(op, 0.6);
    if (b.inRange === false) op = 0;
    if (b === state.selected) op = Math.min(1, op * 2.4 + 0.1);
    line.material.opacity = op;
    line.visible = op > 0.01;
  }
}

// ---------------- Camera: flights, following and views ----------------
// The visible part of the screen once the sidebar, facts panel and bars are taken away.
function freeArea() {
  const W = viewW, H = viewH;
  let left = 0, right = 0, top = 64, bottom = 0;
  const bar = document.querySelector('.timebar').getBoundingClientRect();
  bottom = H - bar.top;
  if (isMobile()) {
    top = 60;
    const sheet = !infoEl.hidden ? infoEl : sidebar.classList.contains('is-open') ? sidebar : null;
    if (sheet) bottom = H - sheet.getBoundingClientRect().top;
  } else {
    if (!sidebar.hidden) left = sidebar.getBoundingClientRect().right;
    if (!infoEl.hidden) right = W - infoEl.getBoundingClientRect().left;
  }
  return { left, right, top, bottom, w: Math.max(120, W - left - right), h: Math.max(120, H - top - bottom) };
}
const viewShift = { x: 0, y: 0 };
function updateViewOffset(dt, snap = false) {
  const a = freeArea();
  const tx = (a.left - a.right) / 2, ty = (a.top - a.bottom) / 2;
  const k = snap || reduceMotion ? 1 : 1 - Math.exp(-dt * 6);
  viewShift.x += (tx - viewShift.x) * k;
  viewShift.y += (ty - viewShift.y) * k;
  camera.setViewOffset(viewW, viewH, -viewShift.x, -viewShift.y, viewW, viewH);
}

function followPoint(b) {
  if (b.blurred && b.parentBody) return b.parentBody.scene;
  if (b.kind === 'region') return byId.sun.scene;
  return b.scene;
}

function viewDistance(b, opts = {}) {
  // step back further when panels leave only a small part of the screen free
  const a = freeArea();
  return baseViewDistance(b, opts) * clamp((0.8 * viewH) / Math.max(Math.min(a.w, a.h), 1), 1, 3);
}
function baseViewDistance(b, opts) {
  const r = radiusOf(b);
  if (b.id === 'halley') return Math.max(r * 30, 3 + 18 * smoothstep(4.5, 1, b.real.length())) * lerp(1, 6, state.blend);
  if (b.id === 'iss') return radiusOf(byId.earth) * 0.9;
  if (b.id === 'voyager1') return b.scene.length() * 0.35;
  if (opts.system && b.moonsList.length) {
    const far = Math.max(...b.moonsList.filter((m) => m.kind === 'moon').map((m) => m.orbitDist || 0), r * 3);
    return far * 2.6;
  }
  if (b.kind === 'star') return r * 4.2;
  if (b.rings) return r * 5.2;
  return r * 4.2;
}

function viewDirection(b, angle) {
  const p = followPoint(b);
  const toSun = tmpV2.copy(p).negate();
  if (toSun.lengthSq() < 1e-12) toSun.set(1, 0, 0);
  toSun.normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(up, toSun).normalize();
  const cur = camera.position.clone().sub(p).normalize();
  const dir = new THREE.Vector3();
  switch (angle) {
    case 'half': dir.copy(side).multiplyScalar(1).addScaledVector(toSun, 0.25).addScaledVector(up, 0.25); break;
    case 'side': dir.copy(side).addScaledVector(toSun, -0.15).addScaledVector(up, 0.12); break;
    case 'top': dir.set(0, 1, 0).addScaledVector(toSun, 0.12); break;
    case 'earth': dir.copy(byId.earth.scene).sub(p).normalize().addScaledVector(up, 0.1); break;
    case 'out': dir.copy(p).normalize().addScaledVector(up, 0.35); break;
    default:
      if (b.kind === 'star') dir.copy(cur).add(new THREE.Vector3(0, 0.25, 0));
      else dir.copy(toSun).multiplyScalar(0.8).addScaledVector(side, 0.5).addScaledVector(up, 0.3).addScaledVector(cur, 0.35);
      // look down on ring systems a little, so the rings show even when they are edge-on to the Sun
      if (b.rings) {
        dir.normalize();
        const pole = new THREE.Vector3(0, 1, 0).applyQuaternion(b.frame.quaternion);
        if (pole.dot(dir) < 0) pole.negate();
        dir.addScaledVector(pole, 0.4);
      }
  }
  return dir.normalize();
}

function startFlight({ body, dir, dist, target = null }) {
  const fromTarget = controls.target.clone();
  const fromOffset = camera.position.clone().sub(fromTarget);
  const toPoint = () => (target ? target.clone() : followPoint(body).clone());
  const travel = fromTarget.distanceTo(toPoint());
  const d0 = Math.max(fromOffset.length(), 1e-6);
  const dur = reduceMotion ? 0 : clamp(1.1 + 0.35 * Math.log10(1 + travel / Math.max(dist, d0) + Math.max(dist, d0) / Math.min(dist, d0)), 1.1, 2.8);
  state.flight = {
    body, start: performance.now(), dur: dur * 1000,
    fromTarget, fromDir: fromOffset.clone().normalize(), d0, d1: dist, toDir: dir.clone(), toPoint,
    peak: Math.max(d0, dist, travel * 0.6)
  };
  state.focus = body;
  state.focusOffset.set(0, 0, 0);
  controls.enabled = false;
  controls.minDistance = 0;
  if (dur === 0) stepFlight(performance.now());
}

function stepFlight(now) {
  const f = state.flight;
  if (!f) return;
  const t = f.dur ? clamp((now - f.start) / f.dur, 0, 1) : 1;
  const e = ease(t);
  const to = f.toPoint();
  controls.target.copy(f.fromTarget).lerp(to, e);
  const L0 = Math.log(f.d0), L1 = Math.log(f.d1);
  const base = lerp(L0, L1, e);
  const bump = Math.max(0, Math.log(f.peak) - (L0 + L1) / 2) * Math.sin(Math.PI * e) * 0.85;
  const dist = Math.exp(base + bump);
  const dir = tmpV.copy(f.fromDir).lerp(f.toDir, e);
  if (dir.lengthSq() < 1e-6) dir.copy(f.toDir);
  dir.normalize();
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  camera.lookAt(controls.target);
  if (t >= 1) {
    state.flight = null;
    controls.enabled = true;
    state.focusOffset.copy(controls.target).sub(followPoint(f.body));
    updateZoomLimits();
  }
}

function cancelFlight() {
  if (!state.flight) return;
  const f = state.flight;
  state.flight = null;
  controls.enabled = true;
  state.focusOffset.copy(controls.target).sub(followPoint(f.body));
  updateZoomLimits();
}

function updateZoomLimits() {
  const b = state.focus;
  const r = b && b.kind !== 'region' && !b.blurred ? radiusOf(b) : 0;
  controls.minDistance = r ? r * (b.kind === 'craft' ? 3 : 1.15) : 1e-4;
  controls.maxDistance = mapDistAU(160000) * 4;
}

function follow() {
  const b = state.focus;
  if (!b || state.flight) return;
  const want = tmpV.copy(followPoint(b)).add(state.focusOffset);
  const delta = want.sub(controls.target);
  controls.target.add(delta);
  camera.position.add(delta);
}

const PRESETS = {
  overview: { fitAU: 31, elev: 30 },
  inner: { fitAU: 1.75, elev: 38 },
  outer: { fitAU: 31, elev: 20 },
  top: { fitAU: 31, elev: 89 },
  'top-inner': { fitAU: 1.8, elev: 89 },
  belt: { fitAU: 3.6, elev: 52 },
  kuiper: { fitAU: 55, elev: 32 },
  oort: { fitAU: 110000, elev: 28 }
};
function presetDistance(fitAU, elevDeg = 30) {
  const half = Math.tan((camera.fov * DEG) / 2);
  const a = freeArea();
  const r = mapDistAU(fitAU);
  // the orbit circle must fit across the free width and, seen at this elevation, down its height
  const needW = r / ((a.w / viewH) * half);
  const needH = (r * Math.max(Math.sin(elevDeg * DEG), 0.3)) / ((a.h / viewH) * half);
  return Math.max(needW, needH) * 1.06;
}
function goPreset(name) {
  const p = PRESETS[name];
  const sun = byId.sun;
  const cur = camera.position.clone().sub(controls.target);
  let az = Math.atan2(cur.x, cur.z);
  if (!isFinite(az) || cur.lengthSq() < 1e-9) az = 0.6;
  const el = p.elev * DEG;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  startFlight({ body: sun, dir, dist: presetDistance(p.fitAU, p.elev), target: new THREE.Vector3() });
}

function flyTo(b, opts = {}) {
  if (b.kind === 'region') {
    goPreset(b.id === 'asteroid-belt' ? 'belt' : b.id === 'kuiper-belt' ? 'kuiper' : 'oort');
    state.focus = byId.sun;
    return;
  }
  let angle = opts.angle;
  if (!angle && b.id === 'voyager1') angle = 'out';
  if (!angle && b.id === 'iss') angle = 'out-earth';
  let dir;
  if (opts.dir) dir = opts.dir.clone();
  else if (angle === 'out-earth') dir = b.scene.clone().sub(byId.earth.scene).normalize().addScaledVector(Y_AXIS, 0.4).normalize();
  else dir = viewDirection(b, angle);
  startFlight({ body: b, dir, dist: viewDistance(b, opts) });
}

// ---------------- Scale switching ----------------
function setScale(trueScale, then) {
  const to = trueScale ? 1 : 0;
  $('btn-scale').setAttribute('aria-pressed', String(trueScale));
  if (state.blendTo === to && state.blend === to) { then && then(); return; }
  cancelFlight();
  state.blendFrom = state.blend;
  state.blendTo = to;
  state.blendStart = performance.now();
  state.afterBlend = then || null;
  if (reduceMotion) applyBlend(to);
}
function inverseMap(dist, blend) {
  let lo = 1e-7, hi = 1e7;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (mapDistAU(mid, blend) < dist) lo = mid; else hi = mid;
  }
  return Math.sqrt(lo * hi);
}
function applyBlend(next) {
  const prev = state.blend;
  if (prev === next) return;
  const offset = camera.position.clone().sub(controls.target);
  const b = state.focus;
  let ratio;
  if (b && b.kind !== 'star' && b.kind !== 'region' && b.radiusKm && b.kind !== 'craft') {
    const r0 = lerp(b.rExp, b.rTrue, prev), r1 = lerp(b.rExp, b.rTrue, next);
    ratio = r1 / r0;
  } else {
    const au = inverseMap(offset.length() * 0.5, prev);
    ratio = mapDistAU(au, next) / mapDistAU(au, prev);
  }
  state.blend = next;
  for (const m of beltMaterials) m.uniforms.uBlend.value = next;
  updatePositions(state.days);
  if (state.focus) state.focusOffset.multiplyScalar(ratio);
  const fp = state.focus ? followPoint(state.focus).clone().add(state.focusOffset) : controls.target.clone().multiplyScalar(ratio);
  controls.target.copy(fp);
  camera.position.copy(fp).addScaledVector(offset, ratio);
  updateZoomLimits();
}
function stepBlend(now) {
  if (state.blend === state.blendTo && !state.afterBlend) return;
  if (state.blend !== state.blendTo) {
    const t = clamp((now - state.blendStart) / 1600, 0, 1);
    applyBlend(t >= 1 ? state.blendTo : lerp(state.blendFrom, state.blendTo, ease(t)));
  }
  if (state.blend === state.blendTo && state.afterBlend) {
    const fn = state.afterBlend;
    state.afterBlend = null;
    fn();
  }
}

// ---------------- Selection ----------------
const listButtons = new Map();
function select(id, opts = {}) {
  const b = byId[id];
  if (!b) return;
  if (state.selected) state.selected.labelEl.classList.remove('is-selected');
  state.selected = b;
  b.labelEl.classList.add('is-selected');
  for (const [bid, btn] of listButtons) {
    if (bid === id) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  }
  // slow time down if this body would otherwise whizz round too fast to see
  const period = periodOf(b);
  if (period && state.playing && period / SPEEDS[state.speed].perSec < 2) {
    let i = state.speed;
    while (i > 0 && period / SPEEDS[i].perSec < 2) i--;
    setSpeed(i);
  }
  // open the facts first, so the flight can frame the body in the space that is left
  if (opts.openInfo !== false) openInfo(b, opts);
  if (opts.fly !== false) flyTo(b, opts);
}

function overview() {
  if (state.selected) state.selected.labelEl.classList.remove('is-selected');
  state.selected = null;
  for (const btn of listButtons.values()) btn.removeAttribute('aria-current');
  closeInfo(false);
  goPreset('overview');
}

// ---------------- Formatting ----------------
const nf = (d = 0) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const trim = (s) => s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
function fmtKm(km) {
  if (km < 1e6) return `${nf(0).format(Math.round(km))} km`;
  if (km < 1e9) return `${trim((km / 1e6).toFixed(km < 1e7 ? 2 : 1))} million km`;
  return `${trim((km / 1e9).toFixed(2))} billion km`;
}
function fmtDuration(sec) {
  if (sec < 60) return `${trim(sec.toFixed(sec < 10 ? 2 : 1))} seconds`;
  if (sec < 3600) { const t = Math.round(sec); if (t < 3600) return `${Math.floor(t / 60)} min ${t % 60} s`; }
  if (sec < 86400 * 2) { const t = Math.round(sec / 60); return `${Math.floor(t / 60)} h ${t % 60} min`; }
  return `${trim((sec / 86400).toFixed(1))} days`;
}
function fmtPeriod(days) {
  if (days < 1) { const t = Math.round(days * 1440); return `${Math.floor(t / 60)} h ${t % 60} min`; }
  if (days < 100) return `${trim(days.toFixed(days < 10 ? 2 : 1))} Earth days`;
  if (days < 1000) return `${nf(0).format(days)} Earth days (${trim((days / 365.25).toFixed(1))} Earth years)`;
  const y = days / 365.25;
  return `${trim(y.toFixed(y < 100 ? 1 : 0))} Earth years`;
}
function fmtRatio(x) {
  if (x >= 100) return nf(0).format(x);
  if (x >= 10) return trim(x.toFixed(1));
  if (x >= 0.1) return trim(x.toFixed(2));
  if (x >= 0.001) return trim(x.toFixed(4));
  return trim(x.toFixed(1 - Math.floor(Math.log10(x)))); // two significant figures, never 5.8e-4
}
function fmtDate(days, withTime = true) {
  const dt = new Date(J2000 + days * DAY_MS);
  const opts = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return dt.toLocaleString('en-GB', opts) + (withTime ? ' UTC' : '');
}

// ---------------- Info panel ----------------
const infoEl = $('info');
const infoBody = $('info-body');
const KIND_LABEL = { star: 'Star', planet: 'Planet', moon: 'Moon', dwarf: 'Dwarf planet', small: 'Asteroid', comet: 'Comet', region: 'Region', craft: 'Spacecraft' };

function sizeCompare(b) {
  if (!b.radiusKm || b.kind === 'craft' || b.kind === 'region') return '';
  const other = b.id === 'earth' ? byId.moon : byId.earth;
  const r1 = b.radiusKm, r2 = other.radiusKm;
  const s = 26 / Math.max(r1, r2);
  const a = Math.max(r1 * s, 0.8), c = Math.max(r2 * s, 0.8);
  const w = a * 2 + c * 2 + 18;
  const label = b.kind === 'star'
    ? 'The Sun next to Earth (the tiny dot). 109 Earths would fit across it.'
    : `${esc(b.short || b.name)} (left) next to ${other.id === 'moon' ? 'the Moon' : 'Earth'} (right), to scale.`;
  return `<div class="size-compare"><svg width="${w.toFixed(0)}" height="56" viewBox="0 0 ${w.toFixed(1)} 56" role="img" aria-label="${label}">
    <circle cx="${a.toFixed(2)}" cy="${(54 - a).toFixed(2)}" r="${a.toFixed(2)}" fill="${b.color}"/>
    <circle cx="${(a * 2 + 12 + c).toFixed(2)}" cy="${(54 - c).toFixed(2)}" r="${c.toFixed(2)}" fill="${other.color}"/></svg><span>${label}</span></div>`;
}

function statsRows(b) {
  const rows = [];
  const s = b.stats || {};
  if (b.radiusKm && b.kind !== 'craft') {
    const ratio = b.radiusKm / EARTH_RADIUS_KM;
    rows.push(['Diameter', `${nf(0).format(Math.round(b.radiusKm * 2))} km${b.shape ? ' on average' : ''}${b.id === 'earth' ? '' : ratio < 0.01 ? ` (Earth is about ${nf(0).format(Number((1 / ratio).toPrecision(2)))} times wider)` : ` (${fmtRatio(ratio)} × Earth)`}`]);
  }
  if (s.size) rows.push(['Size', s.size]);
  if (b.massEarth) rows.push(['Mass', b.id === 'earth' ? '5.97 × 10²⁴ kg' : `${fmtRatio(b.massEarth)} × Earth`]);
  if (isHelio(b)) {
    const el = elementsAt(b.orbit, state.days);
    let txt = `${trim(el.a.toFixed(el.a < 10 ? 2 : 1))} AU (${fmtKm(el.a * AU_KM)}) on average`;
    if (el.e > 0.1) txt += `; from ${trim((el.a * (1 - el.e)).toFixed(1))} to ${trim((el.a * (1 + el.e)).toFixed(1))} AU`;
    rows.push(['Distance from the Sun', txt]);
  }
  if (b.orbit && (b.orbit.type === 'sat' || b.orbit.type === 'luna')) {
    rows.push([`Distance from ${b.parentBody.short || b.parentBody.name}`, s.height || `${nf(0).format(b.orbit.aKm)} km on average`]);
  }
  if (s.distance) rows.push(['Where', s.distance]);
  if (b.yearDays && b.parent === 'sun') rows.push(['Year (one orbit)', fmtPeriod(b.yearDays)]);
  if (b.periodDays) rows.push([`Time to orbit ${b.parentBody.short || b.parentBody.name}`, fmtPeriod(b.periodDays)]);
  if (s.day) rows.push(['Day length', s.day]);
  if (s.moons) rows.push(['Moons', s.moons]);
  if (s.temp) rows.push(['Temperature', s.temp]);
  if (b.gravity) rows.push(['Gravitational field strength', `${b.gravity} N/kg${b.gravityNote ? ` ${b.gravityNote}` : ''} (${fmtRatio(b.gravity / EARTH_G)} × Earth)`]);
  if (s.atmosphere) rows.push(['Atmosphere', s.atmosphere]);
  if (b.tilt != null && (b.kind === 'planet' || b.kind === 'dwarf')) rows.push(['Axial tilt', `${b.tilt}°`]);
  if (s.speed) rows.push(['Speed', s.speed]);
  if (s.launched) rows.push(['Launched', s.launched]);
  if (s.age) rows.push(['Age', s.age]);
  return rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
}

function calcBlock(b) {
  const parts = [];
  if (b.gravity && b.kind !== 'craft') {
    parts.push(`<label>Your mass <input type="number" inputmode="decimal" min="1" max="500" step="1" value="${state.mass}" data-calc="mass" aria-describedby="w-hint"> kg</label>
      <p>Your weight here: <output data-out="weight"></output></p>
      <p class="hint" id="w-hint">Weight = mass × gravitational field strength (W = m × g). Here g is ${b.gravity} N/kg; on Earth it is about 9.8 N/kg.</p>`);
  }
  if (b.yearDays && b.parent === 'sun' && b.id !== 'earth') {
    parts.push(`<label>Your age <input type="number" inputmode="decimal" min="1" max="120" step="1" value="${state.age}" data-calc="age"> Earth years</label>
      <p>Your age in ${esc(b.short || b.name)} years: <output data-out="age"></output></p>`);
  }
  return parts.length ? `<h3>Try the maths</h3><div class="calc">${parts.join('')}</div>` : '';
}

function updateCalc(b) {
  const w = infoBody.querySelector('[data-out="weight"]');
  if (w) {
    const m = state.mass;
    const W = m * b.gravity;
    w.textContent = `${nf(W < 10 ? 2 : 0).format(W)} N (on Earth: ${nf(0).format(m * EARTH_G)} N). It would feel like carrying ${nf(m * b.gravity / EARTH_G < 10 ? 1 : 0).format(m * b.gravity / EARTH_G)} kg on Earth.`;
  }
  const a = infoBody.querySelector('[data-out="age"]');
  if (a) {
    const yrs = (state.age * 365.25) / b.yearDays;
    let txt = `${trim(yrs.toFixed(yrs < 1 ? 2 : 1))}`;
    if (yrs < 1) {
      const wait = b.yearDays / 365.25;
      txt += ` – your first birthday here would come after ${trim(wait.toFixed(wait < 10 ? 1 : 0))} Earth years`;
    }
    a.textContent = txt;
  }
}

function openInfo(b, opts = {}) {
  const parent = b.parentBody;
  $('info-kicker').textContent = b.type || KIND_LABEL[b.kind];
  $('info-title').textContent = b.name;
  const html = [];
  html.push(`<p class="summary">${esc(b.summary)}</p>`);
  html.push(sizeCompare(b));
  html.push('<div class="live" id="live" aria-live="off"></div>');
  html.push(`<h3>Key numbers</h3><dl class="stats">${statsRows(b)}</dl>`);
  html.push(calcBlock(b));
  html.push(`<h3>Facts</h3><ul class="facts">${b.facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`);
  const moons = b.moonsList;
  if (moons.length) {
    html.push(`<h3>${b.id === 'earth' ? 'Orbiting Earth in this model' : 'Moons in this model'}</h3><div class="moon-chips">${moons.map((m) => `<button type="button" data-go="${m.id}">${esc(m.short || m.name)}</button>`).join('')}</div>`);
    if (moons.some((m) => m.kind === 'moon')) html.push('<div class="info-actions"><button type="button" class="btn" data-system="1">Show the whole moon system</button></div>');
  }
  if (parent && parent.kind !== 'star') html.push(`<div class="info-actions"><button type="button" class="btn" data-go="${parent.id}">Go to ${esc(parent.short || parent.name)}</button></div>`);
  if (b.tryThis) html.push(`<h3>Try this</h3><p class="try">${esc(b.tryThis)}</p>`);
  if (b.curriculum?.length) {
    html.push(`<h3>In the curriculum</h3><ul class="curr">${b.curriculum.map((k) => {
      const c = CURRICULUM[k];
      return `<li><span class="chip">${esc(c.stage)}</span><span class="topic">${esc(c.topic)}</span><q>${esc(c.text)}</q></li>`;
    }).join('')}</ul>`);
  }
  if (b.missions) html.push(`<h3>Explored by</h3><p>${esc(b.missions)}</p>`);
  if (b.note) html.push(`<p class="note">${esc(b.note)}</p>`);
  infoBody.innerHTML = html.join('');
  infoBody.scrollTop = 0;
  infoEl.hidden = false;
  infoEl.dataset.body = b.id;
  updateCalc(b);
  updateLive(true);
  if (isMobile()) closeSidebar();
  if (opts.focusPanel) $('info-title').focus({ preventScroll: true });
}

function closeInfo(restoreFocus = true) {
  if (infoEl.hidden) return;
  const id = infoEl.dataset.body;
  infoEl.hidden = true;
  if (restoreFocus && listButtons.get(id) && !isMobile()) listButtons.get(id).focus({ preventScroll: true });
}

infoBody.addEventListener('input', (e) => {
  const k = e.target.dataset.calc;
  if (!k) return;
  const v = parseFloat(e.target.value);
  if (!(v > 0)) return;
  state[k] = v;
  updateCalc(byId[infoEl.dataset.body]);
});
infoBody.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { select(go.dataset.go, { fly: true, focusPanel: true }); return; }
  if (e.target.closest('[data-system]')) flyTo(byId[infoEl.dataset.body], { system: true, angle: 'lit' });
});
$('info-close').addEventListener('click', () => closeInfo());

function moonPhase() {
  const e = byId.earth.real, m = byId.moon.real;
  const toMoon = tmpV.copy(m).sub(e).normalize();
  const toSun = tmpV2.copy(e).negate().normalize();
  const elong = Math.acos(clamp(toMoon.dot(toSun), -1, 1));
  const lit = (1 - Math.cos(elong)) / 2;
  const lamM = Math.atan2(-toMoon.z, toMoon.x), lamS = Math.atan2(-toSun.z, toSun.x);
  const waxing = ((lamM - lamS + 4 * Math.PI) % (2 * Math.PI)) < Math.PI;
  let name;
  if (lit < 0.02) name = 'New moon';
  else if (lit > 0.98) name = 'Full moon';
  else if (Math.abs(lit - 0.5) < 0.04) name = waxing ? 'First quarter' : 'Last quarter';
  else if (lit < 0.5) name = waxing ? 'Waxing crescent' : 'Waning crescent';
  else name = waxing ? 'Waxing gibbous' : 'Waning gibbous';
  return { name, lit };
}

function earthSeason(latDeg = 51.5) {
  const e = byId.earth.real;
  const lamSun = (Math.atan2(e.z, -e.x) * 180) / Math.PI; // the Sun's ecliptic longitude seen from Earth
  const L = (lamSun + 360) % 360;
  const north = ['spring', 'summer', 'autumn', 'winter'][Math.floor(L / 90)];
  const south = ['autumn', 'winter', 'spring', 'summer'][Math.floor(L / 90)];
  const dec = Math.asin(Math.sin(OBLIQUITY) * Math.sin(L * DEG));
  const phi = latDeg * DEG;
  const cosH = (Math.sin(-0.833 * DEG) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  const hours = (2 * Math.acos(clamp(cosH, -1, 1)) / DEG) / 15;
  const h = Math.floor(hours), m = Math.round((hours - h) * 60);
  const day = hours <= 0.01 ? 'no time at all: the Sun does not rise (polar night)' : hours >= 23.99 ? 'all 24 hours: the Sun does not set (midnight Sun)' : `about ${h} h ${m} min`;
  return { north, south, day };
}

let lastLive = 0;
function updateLive(force = false) {
  const now = performance.now();
  if (!force && now - lastLive < 400) return;
  lastLive = now;
  const live = document.getElementById('live');
  if (!live || infoEl.hidden) return;
  const b = byId[infoEl.dataset.body];
  const lines = [`<p><strong>On ${esc(fmtDate(state.days, false))}</strong></p>`];
  const earth = byId.earth;
  if (b.kind === 'region') { live.hidden = true; return; }
  live.hidden = false;
  if (b.id !== 'sun' && b.kind !== 'region' && !(b.parentBody && b.parentBody.kind !== 'star')) {
    const au = b.real.length();
    lines.push(`<p>Distance from the Sun: ${trim(au.toFixed(au < 10 ? 3 : 1))} AU (${fmtKm(au * AU_KM)}). Sunlight takes ${fmtDuration((au * AU_KM) / C_KM_S)} to get here.</p>`);
  }
  if (b.id !== 'earth' && b.id !== 'iss') {
    const km = b.real.distanceTo(earth.real) * AU_KM;
    if (b.id !== 'voyager1' || b.inRange) lines.push(`<p>Distance from Earth: ${fmtKm(km)}. Light takes ${fmtDuration(km / C_KM_S)} to travel between them.</p>`);
  }
  if (b.id === 'earth') {
    const s = earthSeason(placeShown() ? place.lat : 51.5);
    lines.push(`<p>It is ${s.north} in the northern hemisphere and ${s.south} in the southern hemisphere.</p>`);
    if (placeShown()) {
      const where = esc(placeName());
      if (Math.abs(place.lat) < 10) lines.push(`<p>${esc(placeName(true))} is close to the equator, so its days stay close to 12 hours long all year. Today daylight in the middle of ${where} lasts ${s.day}.</p>`);
      else lines.push(`<p>So it is ${place.lat > 0 ? s.north : s.south} in ${where}. Today daylight in the middle of ${where} lasts ${s.day}.</p>`);
    }
  }
  if (b.id === 'moon') {
    const p = moonPhase();
    lines.push(`<p>Phase: <strong>${p.name}</strong>, ${Math.round(p.lit * 100)}% of the side facing Earth is lit.</p>`);
  }
  if (b.id === 'voyager1' && !b.inRange) lines.push('<p>Voyager 1 is shown here only from 1981, after its flyby of Saturn.</p>');
  if (b.id === 'iss') {
    if (!b.inRange) lines.push('<p>The first part of the ISS was launched on 20 November 1998, so on this date it is not in space yet.</p>');
    else {
      const orbits = ((state.days - ISS_FIRST_DAYS) * 1440) / 92.9;
      // in Earth's shadow when it is on the far side from the Sun and within Earth's width of the Sun–Earth line
      const rel = tmpV.copy(b.real).sub(earth.real), sunDir = tmpV2.copy(earth.real).negate().normalize();
      const along = rel.dot(sunDir), across = Math.sqrt(Math.max(rel.lengthSq() - along * along, 0)) * AU_KM;
      const dark = along < 0 && across < EARTH_RADIUS_KM;
      lines.push(`<p>Right now it is ${dark ? 'in Earth’s shadow, where it is night for the crew' : 'in sunlight, where it is day for the crew'}.</p>`);
      lines.push(`<p>It has gone round Earth about ${nf(0).format(Math.round(orbits / 1000) * 1000)} times since its first part was launched in 1998.</p>`);
    }
  }
  live.innerHTML = lines.join('');
}

// ---------------- Explore list ----------------
const listEl = $('body-list');
function bodyButton(b) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'body-btn';
  btn.dataset.id = b.id;
  btn.innerHTML = `<span class="swatch" style="--c:${b.color}"></span><span>${esc(b.name)}</span>${b.kind === 'moon' || b.kind === 'planet' ? '' : `<span class="kind">${KIND_LABEL[b.kind]}</span>`}`;
  btn.addEventListener('click', () => select(b.id, { fly: true, focusPanel: true }));
  listButtons.set(b.id, btn);
  return btn;
}
function buildList() {
  for (const g of GROUPS) {
    const items = bodies.filter((b) => b.group === g.id);
    if (!items.length) continue;
    const h = document.createElement('h3');
    h.textContent = g.label;
    const ul = document.createElement('ul');
    for (const b of items) {
      const li = document.createElement('li');
      li.dataset.search = `${b.name} ${b.short || ''} ${b.type || ''}`.toLowerCase();
      li.appendChild(bodyButton(b));
      const moons = bodies.filter((m) => m.parent === b.id && m.kind === 'moon');
      if (moons.length) {
        const sub = document.createElement('ul');
        for (const m of moons) {
          const mli = document.createElement('li');
          mli.dataset.search = `${m.name} ${m.type || ''}`.toLowerCase();
          mli.appendChild(bodyButton(m));
          sub.appendChild(mli);
        }
        li.appendChild(sub);
      }
      ul.appendChild(li);
    }
    const sec = document.createElement('section');
    sec.append(h, ul);
    listEl.appendChild(sec);
  }
  const empty = document.createElement('p');
  empty.className = 'empty-note';
  empty.hidden = true;
  empty.textContent = 'Nothing matches that search.';
  listEl.appendChild(empty);
  $('search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    let any = false;
    for (const sec of listEl.querySelectorAll('section')) {
      let secAny = false;
      for (const li of sec.querySelectorAll(':scope > ul > li')) {
        let childAny = false;
        for (const mli of li.querySelectorAll('ul li')) {
          const m = !q || mli.dataset.search.includes(q);
          mli.hidden = !m;
          childAny ||= m && !!q;
        }
        const self = !q || li.dataset.search.includes(q);
        if (self && q) for (const mli of li.querySelectorAll('ul li')) mli.hidden = false;
        li.hidden = !(self || childAny);
        secAny ||= !li.hidden;
      }
      sec.hidden = !secAny;
      any ||= secAny;
    }
    empty.hidden = any;
  });
}

// ---------------- Tabs ----------------
const tabs = ['explore', 'lessons', 'quiz'];
function showTab(name, focus = false) {
  for (const t of tabs) {
    const tab = $(`tab-${t}`), panel = $(`panel-${t}`);
    const on = t === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    panel.hidden = !on;
    if (on && focus) tab.focus();
  }
  if (name === 'lessons' && !state.lesson) renderLessonList();
  if (name === 'quiz' && !state.quiz) renderQuizStart();
}
for (const t of tabs) {
  const tab = $(`tab-${t}`);
  tab.addEventListener('click', () => showTab(t));
  tab.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(t);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      showTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
    }
  });
}

// ---------------- Lessons ----------------
const lessonPanel = $('panel-lessons');
function renderLessonList() {
  state.lesson = null;
  lessonPanel.innerHTML = `<p class="intro">Short guided tours that move the camera and the clock for you. Each one links to the science curriculum.</p>
    ${LESSONS.map((l, i) => `<button type="button" class="card-btn" data-lesson="${i}"><strong>${esc(l.title)}</strong><span class="chip">${esc(l.stage)}</span> <span>${l.steps.length} steps</span></button>`).join('')}`;
}
function renderLessonStep() {
  const { index, step } = state.lesson;
  const l = LESSONS[index];
  const s = l.steps[step];
  const last = step === l.steps.length - 1;
  lessonPanel.innerHTML = `<div class="lesson">
    <button type="button" class="btn--link btn" data-lesson-back>← All lessons</button>
    <h3 tabindex="-1" id="lesson-title">${esc(l.title)}</h3>
    <p class="step-count"><span class="chip">${esc(l.stage)}</span> Step ${step + 1} of ${l.steps.length}</p>
    <p class="step-text">${esc(s.text)}</p>
    ${s.widget === 'weight' ? weightWidget() : ''}
    <div class="nav-row">
      <button type="button" class="btn" data-step="-1" ${step === 0 ? 'disabled' : ''}>Back</button>
      <button type="button" class="btn btn--gold" data-step="1">${last ? 'Finish' : 'Next'}</button>
    </div>
    ${last ? `<h3>Curriculum links</h3><ul class="curr">${l.curriculum.map((k) => { const c = CURRICULUM[k]; return `<li><span class="chip">${esc(c.stage)}</span><span class="topic">${esc(c.topic)}</span><q>${esc(c.text)}</q></li>`; }).join('')}</ul>` : ''}
  </div>`;
  applyAction(s.action || {});
}
function weightWidget() {
  const list = ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].map((id) => byId[id]);
  return `<div class="weight-widget">
    <label>Your mass <input type="number" min="1" max="500" step="1" value="${state.mass}" data-ww style="width:5.5em;min-height:36px;padding:0 8px;border:1px solid var(--edge-2);border-radius:8px;background:#0b1226"> kg</label>
    <table><thead><tr><th>World</th><th>g (N/kg)</th><th>Your weight</th></tr></thead><tbody>
    ${list.map((b) => `<tr><td>${esc(b.short || b.name)}</td><td>${b.gravity}</td><td data-ww-out="${b.gravity}">${nf(0).format(state.mass * b.gravity)} N</td></tr>`).join('')}
    </tbody></table></div>`;
}
lessonPanel.addEventListener('click', (e) => {
  const card = e.target.closest('[data-lesson]');
  if (card) { state.lesson = { index: +card.dataset.lesson, step: 0 }; renderLessonStep(); $('lesson-title')?.focus(); return; }
  if (e.target.closest('[data-lesson-back]')) { renderLessonList(); return; }
  const stepBtn = e.target.closest('[data-step]');
  if (stepBtn) {
    const l = LESSONS[state.lesson.index];
    const next = state.lesson.step + +stepBtn.dataset.step;
    if (next >= l.steps.length) { renderLessonList(); lessonPanel.querySelector('.card-btn')?.focus(); return; }
    state.lesson.step = clamp(next, 0, l.steps.length - 1);
    renderLessonStep();
    lessonPanel.querySelector(`[data-step="${stepBtn.dataset.step}"]:not([disabled])`)?.focus();
  }
});
lessonPanel.addEventListener('input', (e) => {
  if (!e.target.matches('[data-ww]')) return;
  const m = parseFloat(e.target.value);
  if (!(m > 0)) return;
  state.mass = m;
  for (const td of lessonPanel.querySelectorAll('[data-ww-out]')) td.textContent = `${nf(0).format(m * +td.dataset.wwOut)} N`;
});

function setDateMD(md) {
  const year = new Date(J2000 + state.days * DAY_MS).getUTCFullYear();
  const [mo, da] = md.split('-').map(Number);
  setDays((Date.UTC(year, mo - 1, da, 12) - J2000) / DAY_MS);
}

function applyAction(a) {
  const rest = () => {
    if (a.date) setDateMD(a.date);
    if (a.paused) setPlaying(false);
    else if (a.speed != null) { setSpeed(a.speed); setPlaying(!reduceMotion); }
    if ('axes' in a) setToggle('axes', a.axes);
    updatePositions(state.days);
    if (a.view) {
      if (state.selected) state.selected.labelEl.classList.remove('is-selected');
      state.selected = null;
      goPreset(a.view);
    }
    if (a.focus) select(a.focus, { fly: true, angle: a.angle, system: a.system, openInfo: false });
  };
  if (a.scale) setScale(a.scale === 'true', rest);
  else rest();
}

// ---------------- Quiz ----------------
const quizPanel = $('panel-quiz');
function renderQuizStart() {
  state.quiz = null;
  quizPanel.innerHTML = `<p class="intro">Ten questions on the Solar System, from the KS2 and KS3 science curriculum. After each answer you can fly to the world it is about.</p>
    <button type="button" class="btn btn--gold" data-quiz-start>Start the quiz</button>`;
}
function shuffle(arr, r = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function renderQuestion() {
  const q = state.quiz;
  const item = q.items[q.i];
  quizPanel.innerHTML = `<p class="quiz-meta"><span>Question ${q.i + 1} of ${q.items.length}</span><span>Score ${q.score}</span></p>
    <p class="quiz-q" id="quiz-q" tabindex="-1">${esc(item.q)}</p>
    <div class="quiz-opts" role="group" aria-labelledby="quiz-q">${item.order.map((k) => `<button type="button" class="quiz-opt" data-opt="${k}">${esc(item.options[k])}</button>`).join('')}</div>
    <div id="quiz-fb" aria-live="polite"></div>`;
  $('quiz-q').focus({ preventScroll: true });
}
quizPanel.addEventListener('click', (e) => {
  if (e.target.closest('[data-quiz-start]')) {
    state.quiz = { items: shuffle(QUIZ).slice(0, 10).map((x) => ({ ...x, order: shuffle([0, 1, 2, 3]) })), i: 0, score: 0, answered: false };
    renderQuestion();
    return;
  }
  const opt = e.target.closest('[data-opt]');
  const q = state.quiz;
  if (opt && q && !q.answered) {
    q.answered = true;
    const item = q.items[q.i];
    const pick = +opt.dataset.opt;
    const right = pick === item.answer;
    if (right) q.score++;
    for (const b of quizPanel.querySelectorAll('[data-opt]')) {
      b.disabled = true;
      if (+b.dataset.opt === item.answer) b.classList.add('is-right');
      else if (b === opt) b.classList.add('is-wrong');
    }
    const last = q.i === q.items.length - 1;
    $('quiz-fb').innerHTML = `<div class="quiz-feedback"><strong>${right ? 'Correct!' : `Not quite – it’s “${esc(item.options[item.answer])}”.`}</strong>${esc(item.explain)}</div>
      <div class="nav-row"><button type="button" class="btn" data-quiz-show="${item.body}">Show me</button><button type="button" class="btn btn--gold" data-quiz-next>${last ? 'See my score' : 'Next question'}</button></div>`;
    quizPanel.querySelector('[data-quiz-next]').focus();
    return;
  }
  const show = e.target.closest('[data-quiz-show]');
  if (show) { select(show.dataset.quizShow, { fly: true, openInfo: !isMobile() }); return; }
  if (e.target.closest('[data-quiz-next]')) {
    q.i++;
    q.answered = false;
    if (q.i < q.items.length) renderQuestion();
    else {
      const pct = q.score / q.items.length;
      const msg = pct === 1 ? 'Perfect score – you’re a space expert!' : pct >= 0.7 ? 'Brilliant work!' : pct >= 0.4 ? 'Good effort – explore a bit more and try again.' : 'Keep exploring the planets and have another go.';
      quizPanel.innerHTML = `<p class="intro">You scored</p><p class="quiz-score" tabindex="-1" id="quiz-score">${q.score} / ${q.items.length}</p><p>${msg}</p><div class="nav-row"><button type="button" class="btn btn--gold" data-quiz-start>Play again</button></div>`;
      $('quiz-score').focus();
    }
  }
});

// ---------------- Time controls ----------------
const speedSel = $('speed');
SPEEDS.forEach((s, i) => { const o = document.createElement('option'); o.value = i; o.textContent = s.label; speedSel.appendChild(o); });
speedSel.value = state.speed;
speedSel.addEventListener('change', () => setSpeed(+speedSel.value));
function setSpeed(i) {
  state.speed = clamp(i, 0, SPEEDS.length - 1);
  speedSel.value = state.speed;
}
function setPlaying(on) {
  state.playing = on;
  const b = $('btn-play');
  b.classList.toggle('is-paused', !on);
  b.setAttribute('aria-label', on ? 'Pause time' : 'Play time');
}
function setDays(d) {
  state.days = clamp(d, MIN_DAYS, MAX_DAYS);
}
$('btn-play').addEventListener('click', () => setPlaying(!state.playing));
$('btn-reverse').addEventListener('click', () => {
  state.reverse = !state.reverse;
  $('btn-reverse').setAttribute('aria-pressed', String(state.reverse));
});
$('btn-now').addEventListener('click', () => setDays((Date.now() - J2000) / DAY_MS));
const dateIn = $('date-in');
dateIn.addEventListener('change', () => {
  if (!dateIn.value) return;
  const [y, m, d] = dateIn.value.split('-').map(Number);
  const tod = ((state.days % 1) + 1.5) % 1; // keep the time of day
  setDays((Date.UTC(y, m - 1, d) - J2000) / DAY_MS + tod);
});
function setToggle(name, on) {
  state[name] = on;
  $(`btn-${name}`).setAttribute('aria-pressed', String(on));
}
for (const name of ['labels', 'orbits', 'axes']) {
  $(`btn-${name}`).addEventListener('click', () => setToggle(name, !state[name]));
}
$('btn-scale').addEventListener('click', () => setScale(state.blendTo !== 1));
$('btn-overview').addEventListener('click', overview);

let lastDateText = '';
function updateDateUI() {
  const txt = fmtDate(state.days);
  if (txt === lastDateText) return;
  lastDateText = txt;
  $('date-out').textContent = txt;
  $('top-date').textContent = txt;
  if (document.activeElement !== dateIn) {
    const dt = new Date(J2000 + state.days * DAY_MS);
    const y = dt.getUTCFullYear();
    dateIn.value = `${String(y).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }
}

// ---------------- Layout helpers ----------------
const mq = window.matchMedia('(max-width: 820px)');
const isMobile = () => mq.matches;
const sidebar = $('sidebar');
function closeSidebar() { sidebar.classList.remove('is-open'); $('btn-menu').setAttribute('aria-expanded', 'false'); }
$('btn-menu').addEventListener('click', () => {
  const open = !sidebar.classList.contains('is-open');
  sidebar.classList.toggle('is-open', open);
  $('btn-menu').setAttribute('aria-expanded', String(open));
  if (open) infoEl.hidden = true;
});
$('btn-help').addEventListener('click', () => $('help-dialog').showModal());

// ---------------- Picking ----------------
let down = null;
canvasEl.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (state.flight) cancelFlight();
  hideTip();
});
canvasEl.addEventListener('pointerup', (e) => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < 600;
  down = null;
  if (moved > 6 || !quick || e.button !== 0) return;
  const rect = canvasEl.getBoundingClientRect();
  const x = e.clientX - rect.left, y = e.clientY - rect.top;
  let best = null, bestScore = Infinity;
  for (const b of bodies) {
    if (b.kind === 'region' || !b.screen.on || !bodyShown(b)) continue;
    const s = b.screen;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= s.r) {
      const score = -1e9 + s.dist;
      if (score < bestScore) { best = b; bestScore = score; }
    } else if (d <= Math.max(s.r, 0) + 14) {
      if ((b.kind === 'moon' || b.kind === 'craft') && b.parentBody.kind !== 'star') {
        const P = b.parentBody.screen;
        if (Math.hypot(s.x - P.x, s.y - P.y) - P.r < 6) continue;
      }
      const score = d + PRIORITY[b.kind] * 2;
      if (score < bestScore) { best = b; bestScore = score; }
    }
  }
  if (best) select(best.id, { fly: true });
});
controls.addEventListener('start', () => { if (state.flight) cancelFlight(); });

// ---------------- Keyboard ----------------
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  const onButton = tag === 'BUTTON' || tag === 'A';
  switch (e.key) {
    case ' ':
      if (onButton) return;
      e.preventDefault();
      setPlaying(!state.playing);
      break;
    case ',': setSpeed(state.speed - 1); break;
    case '.': setSpeed(state.speed + 1); break;
    case 'o': case 'O': overview(); break;
    case 'l': case 'L': setToggle('labels', !state.labels); break;
    case 'b': case 'B': setToggle('orbits', !state.orbits); break;
    case 't': case 'T': setScale(state.blendTo !== 1); break;
    case '+': case '=': zoomBy(0.8); break;
    case '-': case '_': zoomBy(1.25); break;
    case 'Escape':
      if (!infoEl.hidden) closeInfo();
      else if (sidebar.classList.contains('is-open')) closeSidebar();
      break;
    default: return;
  }
});
function zoomBy(f) {
  cancelFlight();
  const off = camera.position.clone().sub(controls.target);
  const len = clamp(off.length() * f, controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).addScaledVector(off.normalize(), len);
}

// ---------------- Tip ----------------
const tipEl = $('tip');
function hideTip() {
  if (tipEl.hidden) return;
  tipEl.hidden = true;
  try { localStorage.setItem('ssx-tip-seen', '1'); } catch { /* storage may be blocked */ }
}
$('tip-close').addEventListener('click', hideTip);

// ---------------- Resize ----------------
function resize() {
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  renderer.setSize(viewW, viewH);
  camera.aspect = viewW / viewH;
  camera.updateProjectionMatrix();
  skyCam.aspect = camera.aspect;
  skyCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
mq.addEventListener?.('change', () => { if (!isMobile()) closeSidebar(); });

// ---------------- Main loop ----------------
let last = performance.now();
let elapsed = 0;
let revealed = false;
const loadingEl = $('loading');
const loadingMsg = $('loading-msg');
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  elapsed += dt;
  const perSec = SPEEDS[state.speed].perSec * (state.reverse ? -1 : 1);
  if (state.playing && revealed) setDays(state.days + dt * perSec);

  stepBlend(now);
  updatePositions(state.days);
  updateBlur(perSec);
  updateTransforms(dt, perSec);
  updateComet();
  if (Math.abs(state.days - orbitsBuiltAt.days) > 1500 || state.blend !== orbitsBuiltAt.blend) rebuildHelioOrbits();
  for (const m of beltMaterials) m.uniforms.uDays.value = state.days;
  const oortIn = mapDistAU(2000);
  oort.material.uniforms.uOpacity.value = 0.6 * smoothstep(oortIn * 0.15, oortIn * 0.8, camera.position.length());
  byId.sun.material.uniforms.uTime.value = reduceMotion ? 0 : elapsed;

  if (state.flight) stepFlight(now);
  else {
    follow();
    controls.update();
    if (state.focus) state.focusOffset.copy(controls.target).sub(followPoint(state.focus));
  }
  if (!state.flight) updateZoomLimits();

  updateScreen();
  findOccluders();
  updateOrbitLines();
  updateMarkers();

  updateViewOffset(dt);
  skyCam.quaternion.copy(camera.quaternion);
  skyCam.setViewOffset(viewW, viewH, -viewShift.x, -viewShift.y, viewW, viewH);
  updateRingShadows();
  renderer.clear();
  renderer.render(skyScene, skyCam);
  renderer.render(scene, camera);

  updateLabels();
  updateDateUI();
  updateLive();
  requestAnimationFrame(frame);
}

// ---------------- Country picker ----------------
function drawPlace() {
  const earth = byId.earth, c = earth.placeCanvas, g = c.getContext('2d'), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const entry = COUNTRIES && COUNTRIES.find((x) => x.n === place.name);
  if (entry) {
    place.lat = entry.c[0]; place.lon = entry.c[1]; place.known = true;
    g.fillStyle = 'rgba(255, 122, 61, 0.6)';
    g.strokeStyle = '#ffc2a3';
    g.lineWidth = 2.5;
    g.lineJoin = 'round';
    for (const off of [-W, 0, W]) { // copies either side, for shapes that cross the date line
      g.beginPath();
      for (const poly of entry.p) {
        for (const r of poly) {
          let x = r[0], y = r[1];
          for (let i = 0; i < r.length; i += 2) {
            if (i) { x += r[i]; y += r[i + 1]; }
            const px = ((x / 20 + 180) / 360) * W + off, py = ((90 - y / 20) / 180) * H;
            if (i) g.lineTo(px, py); else g.moveTo(px, py);
          }
          g.closePath();
        }
      }
      g.fill('evenodd');
      g.stroke();
    }
  }
  earth.placeTex.needsUpdate = true;
  earth.placeMesh.visible = placeShown();
  const d = dirFromLatLon(place.lat, place.lon);
  earth.ukMarker.position.set(d[0], d[1], d[2]).multiplyScalar(1.02);
  ukLabel.textContent = place.name;
  const sel = $('place');
  if (sel.value !== place.name) sel.value = place.name;
}
function fillPlaces() {
  const sel = $('place');
  // until the outlines load, list just the current choice so a saved country is not lost
  const names = COUNTRIES ? COUNTRIES.map((x) => x.n) : [place.name || 'United Kingdom'];
  sel.innerHTML = `<option value="">None</option>${names.map((n) => `<option>${esc(n)}</option>`).join('')}`;
  if (place.name && !names.includes(place.name)) place.name = 'United Kingdom';
  sel.value = place.name;
}
$('place').addEventListener('change', (e) => {
  place.name = e.target.value;
  drawPlace(); // fills in the position from the outlines
  try {
    localStorage.setItem('ssx-country', place.name);
    localStorage.setItem('ssx-country-at', place.name ? `${place.lat},${place.lon}` : '');
  } catch { /* ignore */ }
  placeSaved = true;
  $('place-note').hidden = true;
  updateLive(true);
  if (!place.name) return;
  // turn to face the chosen country
  const earth = byId.earth;
  earth.spinner.updateWorldMatrix(true, false);
  const dir = earth.ukMarker.getWorldPosition(new THREE.Vector3()).sub(earth.anchor.getWorldPosition(new THREE.Vector3())).normalize();
  select('earth', { fly: false });
  flyTo(earth, { dir: dir.addScaledVector(Y_AXIS, 0.15).normalize() });
});
fillPlaces();
drawPlace();
// With no saved choice, start from the country the device's time zone is in, then its language setting
// (e.g. en-GB). This runs only in the browser: nothing is looked up online.
function guessPlace(zones) {
  const byCode = (k) => k && COUNTRIES.find((x) => x.k === k);
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  const fromZone = byCode(zones && zones[tz]);
  if (fromZone) return { name: fromZone.n, how: 'time zone' };
  for (const lang of navigator.languages || [navigator.language]) {
    let region = '';
    try { region = new Intl.Locale(lang).region || ''; } catch { /* ignore */ }
    const fromLang = byCode(region.toUpperCase());
    if (fromLang) return { name: fromLang.n, how: 'language setting' };
  }
  return null;
}
Promise.all([import('./countries.js'), placeSaved ? null : import('./timezones.js').catch(() => null)]).then(([m, tzm]) => {
  COUNTRIES = m.default;
  if (!placeSaved) {
    const guess = guessPlace(tzm && tzm.default);
    if (guess) {
      place.name = guess.name;
      const note = $('place-note');
      note.textContent = `Picked from your device’s ${guess.how}. Choose another country any time.`;
      note.hidden = false;
    }
  }
  fillPlaces();
  drawPlace();
  updateLive(true);
}).catch(() => {
  // no outlines: keep a saved position if there is one, or else mark the UK with a dot only
  if (!place.known) Object.assign(place, { name: 'United Kingdom', lat: 53.91, lon: -2.5, known: true });
  fillPlaces();
  drawPlace();
  updateLive(true);
});

// ---------------- Time bar: fold on phones, and keep the sheets just above it ----------------
{
  const bar = document.querySelector('.timebar');
  const btn = $('btn-controls');
  const setFolded = (folded) => {
    bar.classList.toggle('is-collapsed', folded);
    btn.setAttribute('aria-expanded', String(!folded));
    btn.setAttribute('aria-label', folded ? 'More controls' : 'Fewer controls');
  };
  let folded = true;
  try { folded = localStorage.getItem('ssx-bar-open') !== '1'; } catch { /* storage may be blocked */ }
  setFolded(folded);
  btn.addEventListener('click', () => {
    const now = !bar.classList.contains('is-collapsed');
    setFolded(now);
    try { localStorage.setItem('ssx-bar-open', now ? '0' : '1'); } catch { /* ignore */ }
  });
  const barObserver = new ResizeObserver(() => {
    document.documentElement.style.setProperty('--bar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  });
  barObserver.observe(bar);
}

// ---------------- Start ----------------
buildList();
setPlaying(state.playing);
updatePositions(state.days);
rebuildHelioOrbits();
{
  updateViewOffset(0, true);
  const dist = presetDistance(PRESETS.overview.fitAU, PRESETS.overview.elev);
  const el = PRESETS.overview.elev * DEG, az = 0.55;
  camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist);
  controls.target.set(0, 0, 0);
  state.focus = byId.sun;
  camera.lookAt(0, 0, 0);
}
resize();
measureLabels();
requestAnimationFrame((t) => { last = t; frame(t); });

function reveal() {
  if (revealed) return;
  revealed = true;
  setDays((Date.now() - J2000) / DAY_MS);
  for (const el of document.querySelectorAll('[inert]')) el.inert = false; // the controls wait for the scene
  loadingEl.classList.add('is-done');
  setTimeout(() => { loadingEl.hidden = true; }, 700);
  let seen = false;
  try { seen = localStorage.getItem('ssx-tip-seen') === '1'; } catch { /* ignore */ }
  if (!seen) {
    tipEl.hidden = false;
    setTimeout(hideTip, 12000);
  }
}
loadingMsg.textContent = 'Painting the Sun…';
generateTextures((b, done, total) => {
  if (!revealed) loadingMsg.textContent = `Painting ${b.short || b.name}… (${done} of ${total})`;
  if (b.id === 'earth' || done >= total) reveal();
});
setTimeout(reveal, 6000);

// Expose a little state for debugging in the console.
window.solarSystem = { state, bodies: byId, select, setScale, goPreset };
