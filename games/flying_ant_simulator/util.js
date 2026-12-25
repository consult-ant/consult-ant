// Small shared helpers: maths, seeded randomness, tileable noise and the Kit geometry builder.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const col = (c) => new THREE.Color(c);

export function rng(seed) {                       // mulberry32
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r(); r.pick = (l) => l[Math.floor(r() * l.length)]; r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}

// ---------- noise ----------
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function vnoise(x, y, period = 0, s = 0) { // value noise; tiles when period is set
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const w = period ? (n) => ((n % period) + period) % period : (n) => n, x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
  return lerp(lerp(hash(x0, y0, s), hash(x1, y0, s), u), lerp(hash(x0, y1, s), hash(x1, y1, s), u), v);
}
export function fbm(x, y, { oct = 4, period = 0, s = 0, gain = 0.5 } = {}) {
  let a = 0.5, sum = 0, n = 0; for (let i = 0; i < oct; i++) { sum += a * vnoise(x, y, period, s + i * 17); n += a; a *= gain; x *= 2; y *= 2; period *= 2; } return sum / n;
}
export function worley(x, y, period, s = 0) {      // distances to the nearest two cell points, and the nearest cell's id
  const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = period ? ((cx % period) + period) % period : cx, wy = period ? ((cy % period) + period) % period : cy;
    const dx = cx + hash(wx, wy, s) - x, dy = cy + hash(wx, wy, s + 9) - y, d = Math.hypot(dx, dy);
    if (d < d1) { d2 = d1; d1 = d; id = hash(wx, wy, s + 5); } else if (d < d2) d2 = d;
  }
  return [d1, d2, id];
}

// ---------- geometry ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V3(), _s = V3(), _n = V3(), _v = V3(), _c = new THREE.Color(), _nm = new THREE.Matrix3();
export const xf = (p = [0, 0, 0], r = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s));

// Collects many shapes into one geometry with vertex colours. A colour can be a hex string, a
// number, or a function (local position, uv, out) for gradients. `cell` picks a flora-atlas tile.
export class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.v = 0; }
  add(geo, color = '#fff', m = null, cell = null, uvScale = null) {
    const P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.uv, base = this.v, fn = typeof color === 'function';
    if (!fn) _c.set(color); if (m) _nm.getNormalMatrix(m);
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k); const u = T ? T.getX(k) : 0, v = T ? T.getY(k) : 0;
      if (fn) color(_v, u, v, _c);
      if (m) _v.applyMatrix4(m);
      this.p.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(N, k); if (_n.lengthSq() < 1e-8) _n.set(0, 1, 0); if (m) _n.applyMatrix3(_nm).normalize(); this.n.push(_n.x, _n.y, _n.z);
      if (cell !== null) this.uv.push(((cell % 4) + 0.04 + clamp(u) * 0.92) / 4, 1 - (Math.floor(cell / 4) + 0.96 - clamp(v) * 0.92) / 4);
      else if (uvScale) this.uv.push(u * uvScale[0], v * uvScale[1]); else this.uv.push(u, v);
      this.c.push(_c.r, _c.g, _c.b);
    }
    const flip = m && m.determinant() < 0;
    if (geo.index) for (let k = 0; k < geo.index.count; k += 3) { const a = geo.index.getX(k), b = geo.index.getX(k + 1), c = geo.index.getX(k + 2); this.i.push(base + a, base + (flip ? c : b), base + (flip ? b : c)); }
    else for (let k = 0; k < P.count; k += 3) this.i.push(base + k, base + k + (flip ? 2 : 1), base + k + (flip ? 1 : 2));
    this.v += P.count; return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
export const LOD = { lo: false };       // while set, shapes are built with far fewer triangles, for use in the distance
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const G = {
  sph: (a = 20, b = 14) => { if (LOD.lo) { a = Math.max(4, Math.ceil(a * 0.45)); b = Math.max(3, Math.ceil(b * 0.45)); } return G.sph_(a, b); },
  sph_: (a, b) => memo(`s${a},${b}`, () => new THREE.SphereGeometry(1, a, b)),
  dome: (a = 24, b = 8) => (LOD.lo ? G.dome_(Math.max(5, Math.ceil(a * 0.45)), 2) : G.dome_(a, b)),
  dome_: (a, b) => memo(`d${a},${b}`, () => new THREE.SphereGeometry(1, a, b, 0, TAU, 0, Math.PI / 2)),
  cyl: (seg = 14, top = 1, open = false, h = 1) => memo(`c${seg},${top},${open},${h}`, () => new THREE.CylinderGeometry(top, 1, 1, seg, h, open)),
  cone: (seg = 12) => memo(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg)),
  box: () => memo('b', () => new THREE.BoxGeometry(1, 1, 1)),
  tor: (R, r, a = 8, b = 24, arc = TAU) => new THREE.TorusGeometry(R, r, a, b, arc),
  lathe: (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), LOD.lo ? Math.max(5, Math.ceil(seg * 0.4)) : seg),
  lathe_: (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg),
};
// a box whose texture coordinates run in world units, so planks and bricks keep their size
export function boxUV(w, h, d, t = 100, turn = false) {
  const [tu, tv] = Array.isArray(t) ? t : [t, t], g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k, a = uv.getX(i) * dims[f][0], b = uv.getY(i) * dims[f][1]; if (turn) uv.setXY(i, b / tu, a / tv); else uv.setXY(i, a / tu, b / tv); }
  return g;
}
// a tapering tube through points; r may be a function of 0..1
export function tube(pts, r0, r1 = r0, seg = 12, radial = 7) {
  if (LOD.lo) { seg = Math.max(1, Math.ceil(seg * 0.4)); radial = 3; }
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p)))), g = new THREE.TubeGeometry(curve, seg, 1, radial, false), P = g.attributes.position, c = V3();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = typeof r0 === 'function' ? r0(i / seg) : lerp(r0, r1, i / seg); for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; _v.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, _v.x, _v.y, _v.z); } }
  g.computeVertexNormals(); return g;
}
// A leaf or petal: runs along +z from the origin, lying flat (up is +y). width(t) gives the outline,
// lift(t) the height along the midrib, fold bends the two halves up, wave ruffles the edge.
export function blade(len, w, { seg = 7, across = 4, width = (t) => Math.sin(Math.PI * Math.pow(t, 0.8)), lift = () => 0, fold = 0.15, wave = 0, waves = 5, twist = 0 } = {}) {
  if (LOD.lo) { seg = Math.max(seg > 1 ? 2 : 1, Math.ceil(seg * 0.4)); across = across > 3 ? 2 : 1; }
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, hw = width(t) * w / 2, tw = twist * t;
    for (let j = 0; j <= across; j++) { const s = (j / across) * 2 - 1, a = Math.abs(s), x = s * hw, y = a * a * hw * fold + wave * Math.sin(t * waves * TAU + s * 2) * a * hw; pos.push(x * Math.cos(tw) - y * Math.sin(tw), lift(t) * len + x * Math.sin(tw) + y * Math.cos(tw), t * len); uv.push(j / across, t); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < across; j++) { const a = i * (across + 1) + j, b = a + across + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// colour ramps for Kit
export const grad = (a, b, f) => { const A = col(a), B = col(b); return (p, u, v, o) => o.lerpColors(A, B, clamp(f(p, u, v))); };
export const alongV = (a, b, k = 1) => grad(a, b, (p, u, v) => Math.pow(v, k));
export const jitter = (c, r, amt = 0.08) => { const h = {}; col(c).getHSL(h); return new THREE.Color().setHSL(h.h + (r() - 0.5) * amt * 0.5, clamp(h.s * (1 + (r() - 0.5) * amt * 2)), clamp(h.l * (1 + (r() - 0.5) * amt * 3))); };
// a lumpy version of a geometry, for stones, soil and bark
export function lumpy(geo, amt, freq, s = 0) {
  const g = geo.clone(), P = g.attributes.position;
  for (let k = 0; k < P.count; k++) { _v.fromBufferAttribute(P, k); _n.copy(_v).normalize(); const n = vnoise(_n.x * freq + 9, _n.y * freq + _n.z * freq * 1.7 + 5, 0, s) + 0.5 * vnoise(_n.z * freq * 2 + 3, _n.x * freq * 2 - _n.y * freq * 2.3, 0, s + 3) - 0.75; _v.multiplyScalar(1 + n * amt); P.setXYZ(k, _v.x, _v.y, _v.z); }
  g.computeVertexNormals(); return g;
}
