// Ant Alert's insects, chambers and picnic, modelled in three.js. bake.mjs photographs them into the
// 2D sprite sheets in games/ant_alert/sprites/, so the game itself never loads three.js.
// One unit is one map tile. Models face +x. Materials marked `team` are baked white and tinted in game.
import * as THREE from 'three';

const cache = new Map();
export function mat(colour, o = {}) {
  const k = colour + JSON.stringify(o);
  if (!cache.has(k)) {
    const { team, ...rest } = o;
    const m = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.55, envMapIntensity: 0.6, ...rest });
    m.userData.team = !!team;
    cache.set(k, m);
  }
  return cache.get(k);
}
export const TEAM = 0xd2d2d2;
const team = (shade = TEAM, o = {}) => mat(shade, { team: true, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35, ...o });
const DARK = () => mat(0x2a1812, { roughness: 0.4, clearcoat: 0.5 });
const WOOD = () => mat(0x9a6a3c, { roughness: 0.85 }), WOOD2 = () => mat(0x6f4726, { roughness: 0.9 });
const STEEL = () => mat(0x8d9288, { roughness: 0.35, metalness: 0.75 });
const GOLD = () => mat(0xf2c14a, { roughness: 0.25, metalness: 0.8 });
const LEAF = () => mat(0x5c9a3a, { roughness: 0.7, side: THREE.DoubleSide });
const SUGAR = () => mat(0xfffdf6, { roughness: 0.5, emissive: 0x6a675e, emissiveIntensity: 0.5 });
const HOLE = () => mat(0x120a06, { roughness: 1 });

const sphere = new THREE.SphereGeometry(1, 28, 20), box = new THREE.BoxGeometry(1, 1, 1);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function add(p, geo, m, x = 0, y = 0, z = 0, s = 1) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z);
  if (Array.isArray(s)) o.scale.set(...s); else o.scale.setScalar(s);
  o.castShadow = o.receiveShadow = true; p.add(o); return o;
}
const ell = (p, m, x, y, z, a, b, c) => add(p, sphere, m, x, y, z, [a, b, c]);
const cube = (p, m, x, y, z, a, b, c) => add(p, box, m, x, y, z, [a, b, c]);
const cyl = (p, m, x, y, z, r0, r1, h, n = 24) => add(p, new THREE.CylinderGeometry(r0, r1, h, n), m, x, y, z);
const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
function tube(p, m, pts, r0, r1 = r0, n = 14) {
  const c = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(c, n, 1, 8), a = geo.attributes.position;
  for (let i = 0; i <= n; i++) {
    const o = c.getPointAt(i / n), r = r0 + (r1 - r0) * i / n;
    for (let j = 0; j <= 8; j++) { const k = i * 9 + j, v = V(a.getX(k), a.getY(k), a.getZ(k)).sub(o).multiplyScalar(r).add(o); a.setXYZ(k, v.x, v.y, v.z); }
  }
  geo.computeVertexNormals();
  return add(p, geo, m);
}
const stick = (p, m, a, b, r0, r1 = r0) => tube(p, m, [a, a.clone().lerp(b, 0.5), b], r0, r1, 2);
export function rand(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
// Smooth value noise, for lumpy soil and stone
function noise3(x, y, z) {
  const h = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const f = (t) => t * t * (3 - 2 * t), xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}
function lumpy(geo, amt, freq, seed = 0) {
  const a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), n = noise3(x * freq + seed, y * freq + 5, z * freq) + 0.5 * noise3(x * freq * 2.3, y * freq * 2.3 + seed, z * freq * 2.3);
    const L = Math.hypot(x, y, z) || 1, k = 1 + amt * n / L; a.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals(); return geo;
}
// A heap of dug earth: height h, foot radius r, flat top radius t
const SOIL = (c = 0x8a5a34) => mat(c, { roughness: 1, clearcoat: 0 });
function mound(p, x, z, r, h, { t = 0.12, c = 0x8a5a34, seed = 1, rz = r, steps = 0 } = {}) {
  const pts = [], N = 22;
  for (let i = 0; i <= N; i++) { const u = i / N; let y = h * Math.pow(1 - u, 1.35) + 0.0; if (steps) y = h * (Math.floor((1 - u) * steps) / steps * 0.45 + 0.55 * Math.pow(1 - u, 1.2)); pts.push(new THREE.Vector2(t + (1 - t) * u, y)); }
  pts.unshift(new THREE.Vector2(0.0001, h));
  const g = new THREE.LatheGeometry(pts.reverse().map((v) => v), 64), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let X = a.getX(i) * r, Y = a.getY(i), Z = a.getZ(i) * rz;
    const n = noise3(X * 3 + seed * 9, Y * 3, Z * 3) * 0.07 + noise3(X * 8 + seed, Y * 8, Z * 8) * 0.035, d = Math.hypot(X, Z) || 1;
    a.setXYZ(i, X * (1 + n / d * 0.7), Math.max(0, Y + n * 0.6 * (Y > 0.01 ? 1 : 0)), Z * (1 + n / d * 0.7));
  }
  g.computeVertexNormals();
  const m = SOIL(c).clone(); m.side = THREE.DoubleSide; m.userData = { team: false };
  add(p, g, m, x, 0, z);
  const R = rand(seed * 77 + 3);
  for (let i = 0; i < 26 * r; i++) { const an = R() * 6.28, d = r * (0.75 + R() * 0.4), s = 0.025 + R() * 0.045; ell(p, SOIL(R() < 0.5 ? 0x74492a : 0xa8713f), x + Math.cos(an) * d, s * 0.5, z + Math.sin(an) * d * rz / r, s, s * 0.8, s); }
}
function doorway(p, x, y, z, s, a = 0, frame = true) { // faces +z when a = 0
  const g = group(p, x, y, z); g.rotation.y = a;
  const d = ell(g, HOLE(), 0, 0.42 * s, 0, 0.36 * s, 0.46 * s, 0.12 * s); d.castShadow = false;
  if (frame) {
    stick(g, WOOD(), V(-0.42 * s, 0, 0.1 * s), V(-0.36 * s, 0.86 * s, 0.02 * s), 0.055 * s);
    stick(g, WOOD(), V(0.42 * s, 0, 0.1 * s), V(0.36 * s, 0.86 * s, 0.02 * s), 0.055 * s);
    stick(g, WOOD2(), V(-0.56 * s, 0.86 * s, 0.05 * s), V(0.56 * s, 0.9 * s, 0.05 * s), 0.07 * s);
  }
  return g;
}
function flag(p, x, y, z, h = 0.7, s = 1) {
  stick(p, WOOD2(), V(x, y, z), V(x, y + h, z), 0.022, 0.018);
  const g = new THREE.PlaneGeometry(0.42 * s, 0.26 * s, 10, 4), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const u = a.getX(i) / (0.42 * s) + 0.5; a.setZ(i, Math.sin(u * 5) * 0.045 * s); a.setY(i, a.getY(i) * (1 - u * 0.25)); }
  g.computeVertexNormals();
  add(p, g, team(TEAM, { side: THREE.DoubleSide, clearcoat: 0, roughness: 0.8 }), x + 0.22 * s, y + h - 0.14 * s, z);
  ell(p, GOLD(), x, y + h + 0.02, z, 0.035, 0.035, 0.035);
}

// ---------- ants ----------
const EYE = () => mat(0x0c0a0a, { roughness: 0.08, clearcoat: 1 }), GLINT = () => mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1 });
function antHead(p, x, y, z, s, o = {}) {
  const h = group(p, x, y, z); h.scale.setScalar(s); h.rotation.z = o.tilt || 0;
  ell(h, team(), 0, 0, 0, 0.17, 0.15, 0.165);
  for (const k of [-1, 1]) {
    ell(h, EYE(), 0.07, 0.045, 0.125 * k, 0.05, 0.062, 0.042); ell(h, GLINT(), 0.095, 0.075, 0.145 * k, 0.012, 0.012, 0.012);
    const open = o.jaw || 0;
    tube(h, DARK(), [V(0.13, -0.05, 0.07 * k), V(0.23, -0.055, (0.1 + open * 0.05) * k), V(0.29, -0.05, (0.02 + open * 0.07) * k)], 0.03, 0.012, 8);
    tube(h, DARK(), [V(0.08, 0.1, 0.05 * k), V(0.17, 0.27, 0.12 * k), V(0.33, 0.29 + (o.wave || 0) * k * 0.05, 0.19 * k)], 0.016, 0.012, 10);
  }
  if (o.hat === 'helmet') {
    const d = add(h, new THREE.SphereGeometry(0.19, 28, 14, 0, 6.29, 0, 1.45), STEEL(), -0.03, 0.035, 0, [1.05, 0.95, 1.05]); d.rotation.z = 0.12;
    const r = add(h, new THREE.TorusGeometry(0.19, 0.02, 8, 30), STEEL(), -0.03, 0.05, 0, [1.08, 1.08, 1]); r.rotation.set(Math.PI / 2, 0.12, 0);
    const c = cube(h, team(), -0.03, 0.225, 0, 0.3, 0.05, 0.05); c.rotation.z = 0.08;
  } else if (o.hat === 'hard') {
    const y1 = mat(0xffc928, { roughness: 0.3, clearcoat: 0.6 });
    add(h, new THREE.SphereGeometry(0.18, 28, 14, 0, 6.29, 0, 1.5), y1, -0.02, 0.05, 0, [1.05, 0.95, 1.05]);
    const b = cyl(h, y1, 0.03, 0.06, 0, 0.235, 0.235, 0.02); b.scale.z = 0.86;
    cube(h, y1, -0.02, 0.215, 0, 0.26, 0.04, 0.05);
  } else if (o.hat === 'goggles') {
    const r = add(h, new THREE.TorusGeometry(0.165, 0.02, 8, 30), WOOD2(), 0, 0.03, 0); r.rotation.y = Math.PI / 2;
    for (const k of [-1, 1]) { const g = cyl(h, GOLD(), 0.12, 0.07, 0.085 * k, 0.062, 0.062, 0.05); g.rotation.z = Math.PI / 2; const l = cyl(h, mat(0x9fe85a, { roughness: 0.1, emissive: 0x4f8a1f, emissiveIntensity: 0.6 }), 0.14, 0.07, 0.085 * k, 0.045, 0.045, 0.05); l.rotation.z = Math.PI / 2; }
  } else if (o.hat === 'crown') {
    cyl(h, GOLD(), -0.03, 0.15, 0, 0.13, 0.11, 0.07);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; add(h, new THREE.ConeGeometry(0.035, 0.1, 8), GOLD(), -0.03 + Math.cos(a) * 0.115, 0.225, Math.sin(a) * 0.115); }
  }
  return h;
}
function legs(p, m, hips, { y = 0.2, spread = 0.34, reach = 0.2, phase = 0, stride = 0.09, r = 0.026, lift = 0.07, knee = 0.13, still = false } = {}) {
  hips.forEach((x, i) => { for (const k of [-1, 1]) {
    const t = phase * 6.283 + ((i + (k > 0 ? 1 : 0)) % 2) * Math.PI, sw = still ? 0 : Math.sin(t) * stride, up = still ? 0 : Math.max(0, Math.cos(t)) * lift;
    const fx = x + (1 - i) * reach + sw;
    tube(p, m, [V(x, y, 0.06 * k), V(x + (fx - x) * 0.45, y + knee + up * 0.6, spread * 0.55 * k), V(fx, up + 0.015, spread * k)], r, r * 0.6, 10);
  } });
}
export function ant({ phase = 0, still = false, attack = 0, hat, tank = false, load = false, seed = false, fly = false, wing = 0, s = 1 } = {}) {
  const root = new THREE.Group(), g = group(root); g.scale.setScalar(s);
  const bob = still ? 0 : Math.abs(Math.sin(phase * 6.283)) * 0.015, lunge = attack && !tank ? 0.09 * attack : 0;
  const b = group(g, lunge, bob, 0);
  if (!fly) legs(g, DARK(), [0.1, 0, -0.1], { phase, still, y: 0.2 + bob });
  else [0.1, 0, -0.1].forEach((x, i) => { for (const k of [-1, 1]) tube(b, DARK(), [V(x, 0.17, 0.05 * k), V(x - 0.02, 0.06, 0.15 * k), V(x - 0.14, 0, 0.1 * k)], 0.022, 0.014, 8); });
  ell(b, team(), 0.02, 0.22, 0, 0.16, 0.105, 0.105);
  ell(b, DARK(), -0.15, 0.215, 0, 0.045, 0.06, 0.045);
  // gaster: spitters swing it up and over to fire
  const up = tank ? attack * 1.25 : 0, gp = group(b, -0.17, 0.21, 0); gp.rotation.z = -up;
  ell(gp, team(), -0.2, 0.045, 0, 0.225, 0.17, 0.175);
  for (const q of [-0.26, -0.14]) { const r = add(gp, new THREE.TorusGeometry(0.17, 0.009, 6, 30), DARK(), q, 0.045, 0, [1, 0.96, 1]); r.rotation.y = Math.PI / 2; }
  ell(gp, DARK(), -0.42, 0.04, 0, 0.03, 0.03, 0.03);
  antHead(b, 0.28 + lunge * 0.4, 0.27, 0, 1.02, { hat, jaw: attack, wave: Math.sin(phase * 6.283) });
  if (tank) for (const k of [-1, 1]) { const c = add(b, new THREE.CapsuleGeometry(0.052, 0.12, 6, 14), mat(0xa6ee4e, { roughness: 0.15, clearcoat: 1, emissive: 0x4e8e18, emissiveIntensity: 0.55 }), -0.01, 0.35, 0.06 * k); c.rotation.z = Math.PI / 2; cyl(b, GOLD(), 0.1, 0.35, 0.06 * k, 0.03, 0.03, 0.03).rotation.z = Math.PI / 2; }
  if (load) { const c = cube(b, SUGAR(), -0.02, 0.5, 0, 0.32, 0.3, 0.32); c.rotation.set(0.05, 0.35, 0.05); const d = cube(b, SUGAR(), -0.26, 0.45, 0.04, 0.17, 0.17, 0.17); d.rotation.y = 0.7; }
  if (fly) {
    const wm = mat(0xe8f4ff, { transparent: true, opacity: 0.5, roughness: 0.1, side: THREE.DoubleSide, iridescence: 1 }); wm.userData.ghost = true;
    const f = Math.sin(wing * 6.283);
    for (const k of [-1, 1]) for (const [x, L, w, back] of [[0.06, 0.72, 0.2, 0.25], [-0.06, 0.52, 0.16, 0.6]]) {
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(L * 0.3, w * 1.1, L * 0.95, w * 1.1, L, w * 0.15); sh.bezierCurveTo(L * 0.95, -w * 0.55, L * 0.4, -w * 0.4, 0, 0);
      const piv = group(b, x, 0.33, 0.05 * k); piv.rotation.y = k > 0 ? -Math.PI / 2 - back : Math.PI / 2 + back;
      const h = group(piv); h.rotation.z = f * 0.62 + 0.12; const mm = add(h, new THREE.ShapeGeometry(sh, 12), wm); mm.rotation.x = -Math.PI / 2 * k; mm.castShadow = false;
    }
    if (seed) { const n = add(b, lumpy(new THREE.SphereGeometry(0.12, 16, 12), 0.015, 12), mat(0x6b3f1e, { roughness: 0.6 }), 0, 0.02, 0, [1.25, 1, 1]); n.rotation.z = 0.2; }
  }
  return root;
}
function rider(p, x, y, attack = 0, s = 0.8) { // sat upright with a pennant lance
  const g = group(p, x, y, 0); g.scale.setScalar(s);
  ell(g, team(), -0.13, 0.06, 0, 0.16, 0.12, 0.13); const t = ell(g, team(), 0, 0.2, 0, 0.09, 0.15, 0.1); t.rotation.z = -0.2;
  antHead(g, 0.06, 0.42, 0, 0.95, { hat: 'helmet' });
  for (const k of [-1, 1]) tube(g, DARK(), [V(0.02, 0.08, 0.08 * k), V(0.13, 0.04, 0.2 * k), V(0.08, -0.12, 0.24 * k)], 0.028, 0.02, 8);
  const l = group(g, 0.1, 0.22, 0.17); l.rotation.z = attack ? 0.1 : 0.75; l.position.x += attack * 0.12;
  stick(l, WOOD(), V(-0.35, 0, 0), V(0.75, 0, 0), 0.022); add(l, new THREE.ConeGeometry(0.045, 0.15, 10), STEEL(), 0.8, 0, 0).rotation.z = -Math.PI / 2;
  const f = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.26, -0.09), new THREE.Vector2(0, -0.18)]);
  add(l, new THREE.ShapeGeometry(f), team(TEAM, { side: THREE.DoubleSide, clearcoat: 0 }), 0.38, 0, 0).rotation.z = Math.PI * 0.9;
  tube(g, DARK(), [V(0.02, 0.27, 0.07), V(0.08, 0.2, 0.16), V(0.13, 0.24, 0.17)], 0.024, 0.02, 6);
}
function shellHalf(p, m, L, H, W, x, y, gap = 0.012) {
  for (const k of [-1, 1]) { const g = new THREE.SphereGeometry(1, 36, 20, k > 0 ? 0 : Math.PI, Math.PI, 0, 1.75); add(p, g, m, x, y, gap * k, [L, H, W]).rotation.y = 0; }
}
export function ladybird({ phase = 0, still = false, attack = 0 } = {}) {
  const root = new THREE.Group(), g = group(root, attack * 0.1, 0, 0);
  legs(g, DARK(), [0.22, 0, -0.22], { phase, still, y: 0.18, spread: 0.52, reach: 0.18, stride: 0.13, r: 0.034 });
  ell(g, mat(0x171210, { roughness: 0.4 }), 0, 0.2, 0, 0.45, 0.12, 0.38);
  shellHalf(g, team(TEAM, { clearcoat: 1, clearcoatRoughness: 0.12 }), 0.5, 0.38, 0.43, -0.04, 0.2, 0.014);
  const blk = mat(0x120e0d, { roughness: 0.25, clearcoat: 0.8 });
  for (const [a, e] of [[0.5, 0.75], [1.5, 0.55], [2.5, 0.75], [1.0, 1.2], [2.1, 1.2]]) for (const k of [-1, 1]) {
    const n = V(Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e) * k), d = ell(g, blk, -0.04 + n.x * 0.497, 0.2 + n.y * 0.377, n.z * 0.427, 0.085, 0.03, 0.085);
    d.quaternion.setFromUnitVectors(V(0, 1, 0), V(n.x / 0.5, n.y / 0.38, n.z / 0.43).normalize());
  }
  ell(g, blk, 0.41, 0.25, 0, 0.16, 0.16, 0.25);
  for (const k of [-1, 1]) { ell(g, mat(0xfaf6ea), 0.47, 0.32, 0.14 * k, 0.06, 0.06, 0.06); ell(g, EYE(), 0.54, 0.27, 0.12 * k, 0.045, 0.045, 0.045); tube(g, blk, [V(0.52, 0.3, 0.07 * k), V(0.63, 0.41, 0.12 * k), V(0.72, 0.39, 0.17 * k)], 0.016, 0.02, 6); }
  cube(g, WOOD2(), -0.05, 0.58, 0, 0.28, 0.04, 0.26); rider(g, -0.05, 0.62, attack, 0.8);
  return root;
}
export function stag({ phase = 0, still = false, attack = 0 } = {}) {
  const root = new THREE.Group(), g = group(root, attack * 0.08, 0, 0), sh = mat(0x4a2414, { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }), jaw = mat(0x7a2c14, { roughness: 0.25, clearcoat: 1 });
  legs(g, DARK(), [0.3, 0, -0.32], { phase, still, y: 0.24, spread: 0.68, reach: 0.24, stride: 0.13, r: 0.052, knee: 0.18 });
  ell(g, mat(0x24110a), -0.1, 0.25, 0, 0.62, 0.16, 0.42);
  shellHalf(g, sh, 0.66, 0.38, 0.46, -0.22, 0.24, 0.016);
  for (const x of [-0.5]) { const b = add(g, new THREE.TorusGeometry(1, 0.05, 10, 40, Math.PI), team(), x, 0.24, 0, [0.42, 0.365, 1]); b.rotation.y = Math.PI / 2; b.scale.set(0.432, 0.36, 1.3); }
  ell(g, sh, 0.42, 0.32, 0, 0.24, 0.24, 0.37); ell(g, sh, 0.68, 0.3, 0, 0.19, 0.17, 0.27);
  const lift = attack * 0.3;
  for (const k of [-1, 1]) {
    tube(g, jaw, [V(0.78, 0.3, 0.14 * k), V(0.98, 0.36 + lift * 0.6, (0.33 - attack * 0.08) * k), V(1.2, 0.42 + lift, (0.29 - attack * 0.12) * k), V(1.32, 0.46 + lift * 1.1, (0.1) * k)], 0.075, 0.028, 16);
    tube(g, jaw, [V(1.08, 0.39 + lift * 0.8, (0.32 - attack * 0.1) * k), V(1.12, 0.42 + lift, 0.17 * k)], 0.045, 0.02, 5);
    ell(g, EYE(), 0.76, 0.38, 0.22 * k, 0.05, 0.05, 0.05);
  }
  const c = add(g, new THREE.SphereGeometry(1, 30, 14, 0, 6.3, 0, 0.95), team(TEAM, { clearcoat: 0, roughness: 0.85 }), -0.18, 0.25, 0, [0.4, 0.41, 0.52]); c.castShadow = false;
  rider(g, -0.16, 0.68, attack, 0.95);
  return root;
}
export function bombardier({ phase = 0, still = false, attack = 0 } = {}) {
  const root = new THREE.Group(), g = group(root, -attack * 0.07, 0, 0), or = mat(0xd9792a, { roughness: 0.4, clearcoat: 0.6 });
  legs(g, or, [0.24, 0, -0.26], { phase, still, y: 0.2, spread: 0.55, reach: 0.22, stride: 0.12, r: 0.036 });
  ell(g, or, -0.12, 0.23, 0, 0.5, 0.13, 0.3);
  shellHalf(g, mat(0x1d3440, { roughness: 0.25, clearcoat: 1 }), 0.5, 0.25, 0.34, -0.2, 0.24, 0.014);
  ell(g, or, 0.32, 0.26, 0, 0.17, 0.15, 0.2); ell(g, or, 0.52, 0.26, 0, 0.14, 0.12, 0.14);
  for (const k of [-1, 1]) { ell(g, EYE(), 0.57, 0.3, 0.11 * k, 0.04, 0.045, 0.04); tube(g, DARK(), [V(0.6, 0.31, 0.06 * k), V(0.75, 0.42, 0.14 * k), V(0.88, 0.4, 0.22 * k)], 0.016, 0.012, 6); }
  const bd = add(g, new THREE.TorusGeometry(1, 0.06, 10, 40, Math.PI), team(), -0.42, 0.24, 0); bd.rotation.y = Math.PI / 2; bd.scale.set(0.325, 0.245, 1.4);
  // acorn mortar on a twig cradle
  const c = group(g, -0.13 - attack * 0.08, 0.52, 0); c.rotation.z = 0.75;
  add(c, new THREE.CapsuleGeometry(0.15, 0.22, 8, 22), mat(0xa9743a, { roughness: 0.4, clearcoat: 0.5 }), 0, 0, 0).rotation.z = Math.PI / 2;
  const cup = add(c, new THREE.CylinderGeometry(0.19, 0.17, 0.12, 24, 1, true), team(TEAM, { side: THREE.DoubleSide }), 0.24, 0, 0); cup.rotation.z = -Math.PI / 2;
  const hole = cyl(c, attack ? mat(0xffc04a, { emissive: 0xff8a1a, emissiveIntensity: 1.6 }) : HOLE(), 0.27, 0, 0, 0.15, 0.15, 0.02); hole.rotation.z = Math.PI / 2;
  for (const k of [-1, 1]) stick(g, WOOD(), V(-0.3, 0.36, 0.2 * k), V(0.05, 0.62, 0.17 * k), 0.028);
  return root;
}
export const wing = ({ phase = 0, load = true } = {}) => ant({ fly: true, wing: phase, still: true, seed: load, hat: 'goggles', s: 1.12 });

// ---------- chambers. (0,0) is the middle of the footprint ----------
const eggs = (p, list) => list.forEach(([x, z, s = 1, y = 0]) => { const e = ell(p, mat(0xfff3da, { roughness: 0.3, clearcoat: 0.6, sheen: 1 }), x, y + 0.13 * s, z, 0.12 * s, 0.17 * s, 0.12 * s); e.rotation.z = 0.15; });
function shroom(p, x, z, s, c = 0xf6ead2, dots = null) {
  cyl(p, mat(0xf3e6cc, { roughness: 0.7 }), x, 0.17 * s, z, 0.055 * s, 0.085 * s, 0.34 * s, 14);
  add(p, new THREE.SphereGeometry(0.24 * s, 24, 12, 0, 6.3, 0, 1.6), mat(c, { roughness: 0.45, clearcoat: 0.3 }), x, 0.3 * s, z, [1, 0.75, 1]);
  if (dots) for (let i = 0; i < 9; i++) { const a = i * 2.4, e = 0.2 + (i % 3) * 0.42; ell(p, mat(dots), x + Math.cos(a) * Math.sin(e) * 0.24 * s, 0.3 * s + Math.cos(e) * 0.182 * s, z + Math.sin(a) * Math.sin(e) * 0.24 * s, 0.032 * s, 0.018 * s, 0.032 * s); }
}
function leafDisc(p, m, x, y, z, r, a = 0) { const s = new THREE.Shape(); s.moveTo(-r, 0); s.bezierCurveTo(-r * 0.5, r * 0.95, r * 0.5, r * 0.8, r * 1.15, 0); s.bezierCurveTo(r * 0.5, -r * 0.8, -r * 0.5, -r * 0.95, -r, 0); const o = add(p, new THREE.ShapeGeometry(s, 14), m, x, y, z); o.rotation.set(-Math.PI / 2, 0, a); return o; }
const cubes = (p, list) => list.forEach(([x, y, z, s, a = 0]) => { cube(p, SUGAR(), x, y + s / 2, z, s, s, s).rotation.y = a; });

export const CHAMBERS = {
  queen(g) {
    mound(g, 0, -0.12, 1.42, 1.5, { t: 0.2, seed: 2, rz: 1.28, steps: 4 });
    mound(g, -0.95, 0.72, 0.52, 0.55, { t: 0.25, seed: 5, c: 0x94623a }); mound(g, 1.0, 0.68, 0.46, 0.48, { t: 0.25, seed: 7, c: 0x94623a });
    doorway(g, 0, 0.02, 1.04, 0.92).rotation.x = -0.12;
    for (const [x, y, z, a] of [[-0.62, 0.55, 0.52, -0.5], [0.62, 0.55, 0.52, 0.5]]) { const w = ell(g, mat(0xffc65a, { emissive: 0xff9a1e, emissiveIntensity: 1.1 }), x, y, z, 0.11, 0.12, 0.06); w.rotation.y = a; }
    cyl(g, team(), 0, 1.5, -0.12, 0.36, 0.44, 0.16); cyl(g, GOLD(), 0, 1.6, -0.12, 0.3, 0.26, 0.12);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + 0.2; add(g, new THREE.ConeGeometry(0.07, 0.26, 10), GOLD(), Math.cos(a) * 0.27, 1.76, -0.12 + Math.sin(a) * 0.27); ell(g, team(), Math.cos(a) * 0.27, 1.91, -0.12 + Math.sin(a) * 0.27, 0.045, 0.045, 0.045); }
    flag(g, -0.95, 0.5, 0.66, 0.8, 1.15); flag(g, 1.0, 0.44, 0.62, 0.8, 1.15);
  },
  fungus(g) {
    mound(g, 0, 0, 0.98, 0.26, { t: 0.72, seed: 11, c: 0x5e3c24 });
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; cyl(g, i % 3 === 0 ? team() : WOOD(), Math.cos(a) * 0.86, 0.17, Math.sin(a) * 0.8, 0.06, 0.07, 0.34, 10); }
    [[-0.34, -0.3, 1.5], [0.3, -0.36, 1.75], [0.02, 0.08, 1.35], [-0.45, 0.28, 1.15], [0.48, 0.2, 1.3], [0.05, 0.5, 0.95], [-0.05, -0.58, 1.1]].forEach(([x, z, s], i) => { const h = group(g, x, 0.2, z); shroom(h, 0, 0, s, [0xf7f0dd, 0xe9dcf2, 0xf3e3c3][i % 3]); });
    leafDisc(g, LEAF(), -0.62, 0.3, -0.05, 0.22, 0.7); leafDisc(g, LEAF(), 0.32, 0.3, 0.6, 0.2, 2);
  },
  store(g) {
    mound(g, -0.62, -0.18, 0.86, 0.95, { t: 0.25, seed: 21, rz: 0.78, c: 0x946038 }); doorway(g, -0.62, 0.02, 0.56, 0.72).rotation.x = -0.1;
    const top = add(g, new THREE.ConeGeometry(0.42, 0.3, 28), team(), -0.62, 1.05, -0.18); top.castShadow = true;
    // pallet of cubes under a striped awning
    cube(g, WOOD(), 0.68, 0.05, 0.05, 1.28, 0.08, 1.3); for (const x of [0.2, 0.52, 0.84, 1.16]) cube(g, WOOD2(), x, 0.1, 0.05, 0.06, 0.03, 1.3);
    cubes(g, [[0.3, 0.11, 0.35, 0.34, 0.1], [0.7, 0.11, 0.4, 0.34, -0.08], [1.08, 0.11, 0.34, 0.32, 0.12], [0.5, 0.45, 0.3, 0.32, 0.2], [0.9, 0.45, 0.33, 0.3, -0.1], [0.68, 0.77, 0.28, 0.27, 0.4], [0.35, 0.11, -0.1, 0.34], [1.02, 0.11, -0.08, 0.34, 0.1]]);
    for (const x of [0.12, 1.24]) { stick(g, WOOD(), V(x, 0, -0.5), V(x, 1.28, -0.5), 0.045); stick(g, WOOD(), V(x, 0, -0.02), V(x, 0.98, -0.02), 0.04); }
    for (let i = 0; i < 6; i++) { const a = cube(g, i % 2 ? mat(0xfaf2df, { roughness: 0.9 }) : team(TEAM, { clearcoat: 0, roughness: 0.9 }), 0.14 + i * 0.216, 1.14, -0.26, 0.216, 0.04, 0.72); a.rotation.x = 0.5; }
  },
  nursery(g) {
    mound(g, 0, -0.16, 0.95, 0.98, { t: 0.3, seed: 31, rz: 0.82, c: 0xa06a40 }); doorway(g, 0.02, 0.02, 0.62, 0.78).rotation.x = -0.1;
    const r = add(g, new THREE.TorusGeometry(0.36, 0.07, 10, 36), team(), 0, 0.93, -0.16); r.rotation.x = Math.PI / 2;
    eggs(g, [[-0.1, -0.2, 1.2, 0.92], [0.14, -0.1, 1.2, 0.92], [0.02, -0.3, 1.25, 0.95], [-0.7, 0.62, 1.1], [-0.5, 0.78, 1], [-0.82, 0.42, 0.9], [0.72, 0.62, 1.15], [0.56, 0.8, 0.95]]);
    flag(g, 0.72, 0.1, -0.2, 0.95, 1);
  },
  pen(g) {
    const e = 1.36; mound(g, 0, 0, 1.45, 0.07, { t: 0.92, seed: 41, c: 0xb58a52 });
    for (let i = 0; i <= 6; i++) for (const [x, z] of [[-e + i * e / 3, -e], [-e, -e + i * e / 3], [e, -e + i * e / 3]]) stick(g, i % 2 ? WOOD() : WOOD2(), V(x, 0, z), V(x + 0.02, 0.62 + (i % 2) * 0.08, z), 0.05, 0.035);
    for (const y of [0.24, 0.48]) { stick(g, WOOD(), V(-e, y, -e), V(e, y, -e), 0.035); for (const x of [-e, e]) stick(g, WOOD(), V(x, y, -e), V(x, y, e), 0.035); }
    // gate
    for (const x of [-0.78, 0.78]) { stick(g, WOOD2(), V(x, 0, e), V(x * 0.96, 1.12, e), 0.09, 0.07); }
    stick(g, WOOD(), V(-1.0, 1.1, e), V(1.0, 1.14, e), 0.08); for (const k of [-1, 1]) tube(g, mat(0x7a2c14, { roughness: 0.3, clearcoat: 0.8 }), [V(0.08 * k, 1.16, e), V(0.42 * k, 1.36, e), V(0.4 * k, 1.66, e), V(0.12 * k, 1.8, e)], 0.075, 0.03, 14);
    for (const x of [-1.07, 1.07]) for (const y of [0.22, 0.45]) stick(g, WOOD(), V(x - 0.28, y, e), V(x + 0.28, y, e), 0.035);
    // walnut-shell stable
    const nut = add(g, lumpy(new THREE.SphereGeometry(0.86, 48, 26, 0, 6.3, 0, 1.6), 0.05, 5, 3), mat(0xb98148, { roughness: 0.8 }), 0, 0.02, -0.55, [1.2, 1.02, 0.86]); nut.castShadow = true;
    const st = add(g, new THREE.TorusGeometry(0.86, 0.075, 10, 40, Math.PI), team(), 0, 0.03, -0.55, [1.21, 1.04, 1.6]); st.castShadow = true;
    const d = ell(g, HOLE(), 0, 0.3, 0.13, 0.46, 0.4, 0.12); d.castShadow = false;
    for (let i = 0; i < 14; i++) { const a = i * 1.7; stick(g, mat(0xe2c063, { roughness: 1 }), V(0.8 + Math.cos(a) * 0.2, 0.08 + i * 0.01, 0.6 + Math.sin(a) * 0.2), V(0.8 - Math.cos(a) * 0.22, 0.1 + i * 0.012, 0.6 - Math.sin(a) * 0.2), 0.018); }
  },
  lookout(g) {
    mound(g, 0, 0, 0.85, 0.42, { t: 0.3, seed: 51 }); doorway(g, 0, 0.0, 0.66, 0.45);
    tube(g, mat(0x6fa343, { roughness: 0.6 }), [V(0, 0.3, 0), V(0.05, 1.0, 0.02), V(-0.03, 1.7, 0), V(0, 2.25, 0)], 0.12, 0.085, 20);
    for (let i = 0; i < 9; i++) { const a = i * 0.9; stick(g, WOOD(), V(Math.cos(a) * 0.09, 0.42 + i * 0.19, Math.sin(a) * 0.09), V(Math.cos(a) * 0.24, 0.42 + i * 0.19, Math.sin(a) * 0.24), 0.022); }
    leafDisc(g, LEAF(), 0.36, 1.1, 0.12, 0.3, -0.3).rotation.y = 0.35; leafDisc(g, LEAF(), -0.36, 1.45, -0.05, 0.27, 3).rotation.y = -0.35;
    cyl(g, WOOD(), 0, 2.2, 0, 0.42, 0.36, 0.07); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; stick(g, WOOD2(), V(Math.cos(a) * 0.39, 2.23, Math.sin(a) * 0.39), V(Math.cos(a) * 0.41, 2.4, Math.sin(a) * 0.41), 0.018); }
    const r = add(g, new THREE.TorusGeometry(0.41, 0.028, 8, 36), team(), 0, 2.4, 0); r.rotation.x = Math.PI / 2;
    const dish = group(g, 0, 2.62, 0); dish.rotation.set(0.75, 0.55, 0);
    add(dish, new THREE.SphereGeometry(0.42, 30, 12, 0, 6.3, 0, 1.05), team(TEAM, { side: THREE.DoubleSide, clearcoat: 0.2 }), 0, 0.28, 0).rotation.x = Math.PI;
    stick(dish, GOLD(), V(0, -0.1, 0), V(0, 0.34, 0), 0.022); ell(dish, mat(0xff5a3a, { emissive: 0xff3a1a, emissiveIntensity: 1 }), 0, 0.37, 0, 0.055, 0.055, 0.055);
  },
  flight(g) {
    mound(g, 0, 0, 1.45, 0.34, { t: 0.8, seed: 61, rz: 0.96, c: 0x9a6a40 });
    [[-0.88, -0.3], [0.02, -0.42], [0.86, -0.28], [0.36, 0.34]].forEach(([x, z], i) => {
      for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283, o = ell(g, mat(0xfffaf0, { roughness: 0.6 }), x + Math.cos(a) * 0.23, 0.38, z + Math.sin(a) * 0.23, 0.15, 0.02, 0.055); o.rotation.y = -a; }
      cyl(g, team(), x, 0.4, z, 0.13, 0.14, 0.05);
    });
    doorway(g, -0.45, 0.0, 0.74, 0.55).rotation.x = -0.15;
    stick(g, WOOD(), V(1.22, 0.1, 0.5), V(1.22, 1.15, 0.5), 0.035); // windsock
    const w = add(g, new THREE.CylinderGeometry(0.13, 0.06, 0.5, 18, 1, true), team(TEAM, { side: THREE.DoubleSide, clearcoat: 0 }), 0.96, 1.05, 0.5); w.rotation.z = Math.PI / 2 - 0.25;
  },
  lens(g) {
    mound(g, 0, 0, 0.98, 0.3, { t: 0.55, seed: 71, c: 0x7d5432 });
    for (const [x, z] of [[-0.62, 0.42], [0.62, 0.42], [0, -0.62]]) stick(g, WOOD2(), V(x, 0.02, z), V(x * 0.15, 1.32, z * 0.15), 0.065, 0.05);
    cyl(g, team(), 0, 1.28, 0, 0.14, 0.16, 0.16);
    const m = group(g, 0, 1.72, 0.02); m.rotation.set(-0.72, 0, 0.32);
    const rim = add(m, new THREE.TorusGeometry(0.62, 0.075, 14, 56), GOLD(), 0.12, 0.2, 0);
    rim.castShadow = true; const gl = mat(0xcfefff, { transparent: true, opacity: 0.42, roughness: 0.03, clearcoat: 1, envMapIntensity: 2 }); gl.userData.ghost = true;
    add(m, sphere, gl, 0.12, 0.2, 0, [0.58, 0.58, 0.08]).castShadow = false; const hi = mat(0xffffff, { transparent: true, opacity: 0.75, emissive: 0xffffff }); hi.userData.ghost = true; const h = add(m, new THREE.TorusGeometry(0.43, 0.03, 8, 20, 1.1), hi, 0.12, 0.2, 0.08); h.rotation.z = 1.6; h.castShadow = false;
    stick(m, team(), V(-0.42, -0.34, 0), V(-0.86, -0.78, 0), 0.085, 0.1); stick(m, GOLD(), V(-0.34, -0.26, 0), V(-0.44, -0.36, 0), 0.1);
  },
};
export function turret({ attack = 0 } = {}) { // 16 facings, so it is baked like a unit
  const root = new THREE.Group(); return root.userData.fixed = (() => { const f = new THREE.Group(); mound(f, 0, 0, 0.46, 0.34, { t: 0.5, seed: 81, c: 0x7d5030 }); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; cyl(f, i % 2 ? WOOD() : team(), Math.cos(a) * 0.36, 0.17, Math.sin(a) * 0.36, 0.05, 0.06, 0.32, 10); } return f; })(), build();
  function build() {
    const g = group(root, 0, 0.3, 0); ell(g, team(), -0.08, 0.16, 0, 0.24, 0.21, 0.22);
    for (const x of [-0.16, -0.02]) { const r = add(g, new THREE.TorusGeometry(0.21, 0.01, 6, 30), DARK(), x, 0.16, 0); r.rotation.y = Math.PI / 2; }
    const n = group(g, 0.08 - attack * 0.06, 0.24, 0); n.rotation.z = 0.32;
    const acid = mat(0xa6ee4e, { roughness: 0.15, clearcoat: 1, emissive: 0x4e8e18, emissiveIntensity: attack ? 1.6 : 0.5 });
    cyl(n, DARK(), 0.2, 0, 0, 0.06, 0.1, 0.36).rotation.z = -Math.PI / 2; add(n, new THREE.TorusGeometry(0.065, 0.026, 8, 20), GOLD(), 0.38, 0, 0).rotation.y = Math.PI / 2; ell(n, acid, 0.39, 0, 0, 0.05, 0.05, 0.05);
    for (const k of [-1, 1]) ell(g, acid, -0.16, 0.36, 0.09 * k, 0.09, 0.08, 0.07);
    return root;
  }
}

// ---------- garden and picnic ----------
const STONE = [0x9a958a, 0x86827c, 0xa89f8e];
function pebble(p, x, z, r, h, seed) { const R = rand(seed * 131 + 7), o = add(p, lumpy(new THREE.SphereGeometry(r, 36, 24), r * 0.16, 1.7 / r, seed), mat(STONE[seed % 3], { roughness: 0.92 }), x, h * 0.32, z, [1, h / r * 0.62, 0.92]); o.rotation.y = R() * 6; }
export const PROPS = {
  rock1: (g, v) => { pebble(g, 0, 0, 0.44, 0.42, v + 1); pebble(g, 0.32, 0.24, 0.17, 0.18, v + 5); },
  rock2: (g, v) => { pebble(g, -0.12, -0.12, 0.8, 0.85, v + 2); pebble(g, 0.62, 0.5, 0.34, 0.34, v + 4); pebble(g, -0.55, 0.66, 0.25, 0.22, v + 9); },
  rock3: (g, v) => { pebble(g, -0.3, -0.3, 1.1, 1.25, v + 3); pebble(g, 0.85, 0.35, 0.62, 0.7, v + 6); pebble(g, -0.4, 0.95, 0.46, 0.42, v + 11); pebble(g, 0.62, 1.12, 0.26, 0.24, v + 12); },
  mushroom: (g, v) => { const h = group(g, -0.1, 0, -0.1); shroom(h, 0, 0, 3.1, v % 2 ? 0xc8702f : 0xc9342a, v % 2 ? null : 0xfff4e2); const k = group(g, 0.62, 0, 0.5); shroom(k, 0, 0, 1.4, v % 2 ? 0xd98a4a : 0xd84a3c, v % 2 ? null : 0xfff4e2); },
  dandelion: (g, v) => {
    const x = (v % 3 - 1) * 0.12; tube(g, mat(0x7fae52), [V(0, 0, 0), V(x, 0.8, 0.03), V(x * 0.6, 1.55, 0)], 0.05, 0.035, 14);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + v, l = leafDisc(g, LEAF(), Math.cos(a) * 0.32, 0.06, Math.sin(a) * 0.32, 0.26, -a); l.scale.y = 0.45; }
    if (v % 2) { const R = rand(v + 4); for (let i = 0; i < 170; i++) { const a = R() * 6.283, e = Math.acos(1 - R() * 1.2), r = 0.28; stick(g, mat(0xffc928, { roughness: 0.7 }), V(x * 0.6, 1.55, 0), V(x * 0.6 + Math.cos(a) * Math.sin(e) * r, 1.55 + Math.cos(e) * r * 0.55, Math.sin(a) * Math.sin(e) * r), 0.016); } }
    else { const m = mat(0xffffff, { roughness: 1, transparent: true, opacity: 0.85 }), R = rand(v + 9); ell(g, WOOD(), x * 0.6, 1.55, 0, 0.06, 0.06, 0.06); for (let i = 0; i < 190; i++) { const y = 1 - 2 * R(), a = R() * 6.283, s = Math.sqrt(1 - y * y), r = 0.36; stick(g, m, V(x * 0.6, 1.55, 0), V(x * 0.6 + Math.cos(a) * s * r, 1.55 + y * r, Math.sin(a) * s * r), 0.004); ell(g, m, x * 0.6 + Math.cos(a) * s * r, 1.55 + y * r, Math.sin(a) * s * r, 0.022, 0.022, 0.022); } }
  },
  daisy: (g, v) => {
    for (const [x, z, h, s] of [[-0.14, -0.1, 1.05, 1], [0.24, 0.16, 0.72, 0.8]]) {
      stick(g, mat(0x6fa343), V(x, 0, z), V(x + 0.05, h, z), 0.03); const f = group(g, x + 0.05, h, z); f.scale.setScalar(s); f.rotation.x = 0.35;
      for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; ell(f, mat(0xffffff, { roughness: 0.6 }), Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, 0.14, 0.02, 0.045).rotation.y = -a; } ell(f, mat(0xffc21f), 0, 0.03, 0, 0.1, 0.06, 0.1);
    }
  },
  sandwich: (g) => {
    const pl = mat(0xe9e3d4, { roughness: 0.2, clearcoat: 0.8, side: THREE.DoubleSide }); add(g, new THREE.LatheGeometry([[0.001, 0.12], [2.7, 0.12], [3.0, 0.2], [3.8, 0.42], [3.86, 0.38], [3.0, 0.08], [2.4, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 90), pl);
    const rg = add(g, new THREE.TorusGeometry(3.42, 0.035, 8, 90), mat(0x3f6fa8), 0, 0.335, 0); rg.rotation.x = Math.PI / 2; rg.scale.z = 0.5;
    const tri = (k) => { const s = new THREE.Shape(), a = 2.05 * k; s.moveTo(-a, -a * 0.75); s.lineTo(a, -a * 0.75); s.lineTo(0, a * 0.95); s.closePath(); return s; };
    const slab = (k, h, y, m, c = 0.06) => { const e = new THREE.ExtrudeGeometry(tri(k), { depth: h, bevelEnabled: true, bevelSize: c, bevelThickness: c, bevelSegments: 4, curveSegments: 4 }); const o = add(s1, e, m, 0, y, 0); o.rotation.x = -Math.PI / 2; return o; };
    const s1 = group(g, -0.3, 0.2, -0.1); s1.rotation.y = 0.25;
    const crumb = mat(0xf0d6a4, { roughness: 1 }), crust = mat(0xb87333, { roughness: 0.9 });
    slab(1, 0.32, 0.05, crumb); slab(1.02, 0.1, 0.08, crust, 0.05);
    slab(1.06, 0.05, 0.46, mat(0x7cbf3f, { roughness: 0.5 })); slab(0.98, 0.09, 0.56, mat(0xffc93c, { roughness: 0.45 })); slab(1.0, 0.1, 0.72, mat(0xe88a86, { roughness: 0.4, clearcoat: 0.3 })); slab(1.07, 0.04, 0.88, mat(0x8fce4a, { roughness: 0.5 }));
    slab(1, 0.32, 1.0, crumb); slab(1.03, 0.05, 1.34, crust, 0.05);
    stick(s1, WOOD(), V(0, 1.3, 0.1), V(0, 2.7, 0.1), 0.045); ell(s1, mat(0x7da33a, { roughness: 0.25, clearcoat: 1 }), 0, 2.45, 0.1, 0.26, 0.32, 0.26); ell(s1, mat(0xd13b26), 0, 2.72, 0.1, 0.1, 0.08, 0.1);
    const tm = mat(0xd8402c, { roughness: 0.25, clearcoat: 0.8 }); for (const [x, z] of [[2.1, 1.3], [2.5, 0.35]]) { cyl(g, tm, x, 0.32, z, 0.6, 0.6, 0.16, 40); cyl(g, mat(0xf08a6a), x, 0.41, z, 0.5, 0.5, 0.02, 40); }
    const R = rand(5); for (let i = 0; i < 40; i++) { const a = R() * 6.28, r = 1.6 + R() * 1.7, s = 0.04 + R() * 0.07; ell(g, crumb, Math.cos(a) * r, 0.22 + s, Math.sin(a) * r, s * 1.3, s, s); }
  },
  cup: (g) => {
    const c = mat(0xf7efe0, { roughness: 0.15, clearcoat: 1 }), b = mat(0x3f6fa8, { roughness: 0.3 });
    cyl(g, c, 0, 0.09, 0, 1.4, 0.95, 0.14, 60); add(g, new THREE.LatheGeometry([[0.5, 0.15], [0.62, 0.2], [0.92, 0.75], [1.02, 1.35], [0.96, 1.35], [0.86, 0.78], [0.5, 0.3]].map(([a, d]) => new THREE.Vector2(a, d)), 60), (() => { const m = c.clone(); m.side = THREE.DoubleSide; return m; })());
    cyl(g, mat(0x9a5a2a, { roughness: 0.08, clearcoat: 1 }), 0, 1.2, 0, 0.94, 0.94, 0.02, 60); const r = add(g, new THREE.TorusGeometry(0.985, 0.035, 8, 60), b, 0, 1.12, 0); r.rotation.x = Math.PI / 2; add(g, new THREE.TorusGeometry(0.32, 0.075, 12, 30), c, 1.12, 0.82, 0.2).rotation.y = -0.2;
  },
  apple: (g) => {
    const a = new THREE.SphereGeometry(1.15, 50, 40), p = a.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, y * 0.94 - Math.exp(-r * r * 9) * 0.32 * Math.sign(y)); p.setX(i, x * (1 + y * 0.09)); p.setZ(i, z * (1 + y * 0.09)); } a.computeVertexNormals();
    add(g, a, mat(0xc5281f, { roughness: 0.18, clearcoat: 1 }), 0, 1.05, 0); tube(g, WOOD2(), [V(0, 1.85, 0), V(0.05, 2.2, 0), V(0.18, 2.4, 0)], 0.05, 0.065); leafDisc(g, LEAF(), 0.45, 2.22, 0.1, 0.38, 0.2).rotation.y = 0.3;
  },
  jam: (g) => {
    const gl = mat(0xb01832, { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.93 }); add(g, new THREE.LatheGeometry([[0.001, 0.02], [0.95, 0.02], [1.08, 0.15], [1.08, 1.2], [0.92, 1.42], [0.001, 1.42]].map(([a, d]) => new THREE.Vector2(a, d)), 60), gl);
    cyl(g, mat(0xf9f2df, { roughness: 0.9 }), 0, 0.72, 0, 1.095, 1.095, 0.6, 60); for (const y of [0.5, 0.94]) cyl(g, mat(0xb01832), 0, y, 0, 1.1, 1.1, 0.04, 60);
    const cl = mat(0xd8402c, { roughness: 0.9 }); cyl(g, cl, 0, 1.6, 0, 0.98, 0.98, 0.22, 50); const sk = add(g, new THREE.CylinderGeometry(0.99, 1.24, 0.25, 40, 1, true), (() => { const m = cl.clone(); m.side = THREE.DoubleSide; return m; })(), 0, 1.4, 0); sk.castShadow = true; for (let i = 0; i < 16; i++) { const a = R2(i) * 6.28, r = R2(i + 40) * 0.8; ell(g, mat(0xfaf2df), Math.cos(a) * r, 1.71, Math.sin(a) * r, 0.07, 0.012, 0.07); } const t = add(g, new THREE.TorusGeometry(1.0, 0.03, 8, 50), GOLD(), 0, 1.5, 0); t.rotation.x = Math.PI / 2;
  },
  cake: (g) => {
    const w = new THREE.CylinderGeometry(1.0, 0.74, 0.95, 44, 1), p = w.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 22) * 0.03; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } w.computeVertexNormals();
    add(g, w, mat(0x4f8f8a, { roughness: 0.9 }), 0, 0.48, 0); const ic = mat(0xf9d2dc, { roughness: 0.35, clearcoat: 0.4 }); for (let i = 0; i < 4; i++) { const t = add(g, new THREE.TorusGeometry(0.84 - i * 0.24, 0.24 - i * 0.02, 16, 50), ic, 0, 1.04 + i * 0.26, 0); t.rotation.x = Math.PI / 2; } ell(g, ic, 0, 1.9, 0, 0.18, 0.22, 0.18); ell(g, mat(0xb8161c, { roughness: 0.1, clearcoat: 1 }), 0, 2.15, 0, 0.22, 0.22, 0.22);
    const cs = [0xffc928, 0x4f8f8a, 0xe2402b, 0xffffff]; for (let i = 0; i < 44; i++) { const a = R2(i) * 6.28, lv = i % 3, r = 0.86 - lv * 0.24; const s = cube(g, mat(cs[i % 4]), Math.cos(a) * r, 1.27 + lv * 0.26, Math.sin(a) * r, 0.12, 0.03, 0.03); s.rotation.y = i; }
  },
  strawberry: (g) => {
    const b = group(g, 0, 0.55, 0); b.rotation.z = 1.15; b.rotation.y = 0.4; const a = new THREE.SphereGeometry(0.72, 40, 30), p = a.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - Math.max(0, -y) * 0.52; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setY(i, y * 1.12); } a.computeVertexNormals(); add(b, a, mat(0xd3222a, { roughness: 0.2, clearcoat: 1 }));
    for (let i = 0; i < 60; i++) { const y = 0.85 - i / 60 * 1.6, an = i * 2.4, r = Math.sqrt(Math.max(0, 1 - y * y)) * 0.72 * (1 - Math.max(0, -y * 0.72) * 0.52); ell(b, mat(0xf5cf5a), Math.cos(an) * r, y * 0.8, Math.sin(an) * r, 0.022, 0.035, 0.022); }
    for (let i = 0; i < 7; i++) { const an = i / 7 * 6.283, l = leafDisc(b, LEAF(), Math.cos(an) * 0.26, 0.83, Math.sin(an) * 0.26, 0.3, -an); l.scale.y = 0.5; }
  },
};
function R2(i) { const s = Math.sin(i * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); }
export function sugarPile(level, v) { // 0 = nearly gone … 3 = heaped
  const g = new THREE.Group(), R = rand(v * 53 + level * 7 + 11), n = [7, 13, 20, 30][level];
  for (let i = 0; i < n; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.52, big = R() < 0.18 + level * 0.08, s = big ? 0.15 + R() * 0.09 : 0.05 + R() * 0.05; const c = cube(g, SUGAR(), Math.cos(a) * r, s * 0.45 + (level > 1 ? (0.52 - r) * 0.35 * R() : 0), Math.sin(a) * r, s, s, s); c.rotation.set(R() * 0.5, R() * 3, R() * 0.5); }
  for (let i = 0; i < n * 3; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.62; ell(g, SUGAR(), Math.cos(a) * r, 0.012, Math.sin(a) * r, 0.022, 0.018, 0.022); }
  return g;
}
export { rider, shroom, leafDisc, LEAF, stick, ell, cube, tube, V, SOIL, WOOD, WOOD2, lumpy, noise3 };
