// Runs inside headless Chromium for bake.mjs: photographs the models from Ant Alert's fixed camera.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as M from './models.js';
import { buildMap, T, rng } from '../../games/ant_alert/map.js';
import { SIZE, BUILDINGS, UNITS } from '../../games/ant_alert/data.js';

const SIN = 0.75, COS = Math.sqrt(1 - SIN * SIN); // a tile is drawn 3/4 as tall as it is wide
const PX = 72, SS = 2;                            // baked pixels per tile, and supersampling
const canvas = document.createElement('canvas');
const R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
const scene = new THREE.Scene(), env = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = env; scene.environmentIntensity = 0.4;
const sun = new THREE.DirectionalLight(0xfff0d2, 2.35); sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
const fill = new THREE.DirectionalLight(0xd8e6ff, 0.5); scene.add(sun, sun.target, fill, fill.target, new THREE.HemisphereLight(0xe9f2ff, 0x6b4a2c, 0.5));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.42 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
function lights(x, z, reach, map = 1024) {
  sun.target.position.set(x, 0, z); sun.position.set(x - 14, 23, z - 5); fill.target.position.set(x, 0, z); fill.position.set(x + 6, 10, z + 16);
  const c = sun.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 60; c.updateProjectionMatrix();
  if (sun.shadow.mapSize.x !== map) { sun.shadow.mapSize.set(map, map); sun.shadow.map?.dispose(); sun.shadow.map = null; }
}
// Look at ground point (x, z) with a W×H-tile window (screen tiles); up shifts the view to leave headroom.
function look(x, z, W, H, up = 0, sin = SIN) {
  const cos = Math.sqrt(1 - sin * sin);
  cam.left = -W / 2; cam.right = W / 2; cam.top = H / 2 + up; cam.bottom = -H / 2 + up; cam.near = 0.1; cam.far = 200;
  cam.position.set(x, 60 * sin, z + 60 * cos); cam.lookAt(x, 0, z); cam.updateProjectionMatrix();
}
const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false }), black = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, toneMapped: false });
function shoot(w, h, clear = 0) { R.setPixelRatio(1); R.setSize(w, h, false); R.setClearColor(0, clear); R.render(scene, cam); }
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function snap(w, h) { shoot(w * SS, h * SS); const c = cv(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, w, h); return c; }
function snapMask(obj, w, h) { // white where the colony colour goes
  const saved = [], hid = [];
  obj.traverse((o) => { if (o.isMesh) { saved.push([o, o.material]); if (o.material.userData.ghost) { if (o.visible) { o.visible = false; hid.push(o); } } else o.material = o.material.userData.team ? white : black; } });
  const f = floor.visible; floor.visible = false; shoot(w * SS, h * SS, 1); floor.visible = f;
  for (const [o, m] of saved) o.material = m; for (const o of hid) o.visible = true;
  const c = cv(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) { a[i + 3] = a[i]; a[i] = a[i + 1] = a[i + 2] = 255; } x.putImageData(d, 0, 0); return c;
}
function bounds(list, w, h) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const c of list) { const a = c.getContext('2d').getImageData(0, 0, w, h).data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return { x: Math.max(0, x0 - 1), y: Math.max(0, y0 - 1), w: Math.min(w, x1 + 2) - Math.max(0, x0 - 1), h: Math.min(h, y1 + 2) - Math.max(0, y0 - 1) };
}
const url = (c, q) => c.toDataURL('image/webp', q);
// Bakes frames that share a cell size into one sheet. `ax, ay` is where the model's ground origin falls in a cell.
function sheet(frames, { W, H, up, cols, mask, q = 0.88, shadow = true, px = PX }) {
  const w = Math.ceil(W * px), h = Math.ceil(H * px), shots = [], masks = [];
  floor.visible = shadow;
  for (const make of frames) { const o = make(); scene.add(o); look(0, 0, W, H, up); shots.push(snap(w, h)); if (mask) masks.push(snapMask(o, w, h)); scene.remove(o); }
  const b = bounds(shots, w, h), rows = Math.ceil(frames.length / cols), A = cv(b.w * cols, b.h * rows), B = mask && cv(b.w * cols, b.h * rows);
  shots.forEach((s, i) => { const X = (i % cols) * b.w, Y = Math.floor(i / cols) * b.h; A.getContext('2d').drawImage(s, b.x, b.y, b.w, b.h, X, Y, b.w, b.h); if (mask) B.getContext('2d').drawImage(masks[i], b.x, b.y, b.w, b.h, X, Y, b.w, b.h); });
  return { info: { w: b.w, h: b.h, ax: +(w / 2 - b.x).toFixed(1), ay: +(h / 2 + up * px - b.y).toFixed(1), cols, n: frames.length, mask: !!mask }, img: url(A, q), mask: mask && url(B, 0.8) };
}
scene.add(floor);

// ---------- units ----------
const FR = 6; // four steps and two attack frames per facing
const step = (f) => (f < 4 ? { phase: f / 4 } : { still: true, attack: f === 4 ? 1 : 0.45 });
const BUILD = {
  worker: (f) => M.ant({ ...step(f % 4), hat: 'hard', load: f >= 4, s: 1.15 }),
  soldier: (f) => M.ant({ ...step(f), hat: 'helmet' }),
  spitter: (f) => M.ant({ ...step(f), hat: 'goggles', tank: true }),
  ladybird: (f) => M.ladybird(step(f)), stag: (f) => M.stag(step(f)), bombardier: (f) => M.bombardier(step(f)),
  wing: (f) => M.wing({ phase: (f % 4) / 4, load: f < 4 }),
};
const FRAMES = { worker: 8, wing: 8 };
function unitSheet(name) {
  const n = FRAMES[name] || FR, frames = [], big = ['stag', 'wing', 'bombardier', 'ladybird'].includes(name) ? 1.45 : 1; // drawn a little larger than life
  for (let d = 0; d < 16; d++) for (let f = 0; f < n; f++) frames.push(() => { const o = BUILD[name](f), g = new THREE.Group(); g.add(o); o.scale.multiplyScalar(name === 'stag' || name === 'bombardier' ? 0.92 : name === 'ladybird' ? 0.98 : 1.12); g.rotation.y = -d / 16 * Math.PI * 2; return g; });
  lights(0, 0, 3);
  return sheet(frames, { W: 2.4 * big, H: 2.2 * big, up: 0.25, cols: n * 2, mask: true, shadow: name !== 'wing' });
}
function turretSheet() {
  const frames = [];
  for (let d = 0; d < 16; d++) for (const at of [0, 1]) frames.push(() => { const g = new THREE.Group(), t = M.turret({ attack: at }); t.rotation.y = -d / 16 * Math.PI * 2; g.add(t, t.userData.fixed); return g; });
  lights(0, 0, 3); return sheet(frames, { W: 2.4, H: 2.4, up: 0.35, cols: 8, mask: true });
}
function chamberSheet(name) {
  const make = () => { const g = new THREE.Group(); M.CHAMBERS[name](g); return g; };
  lights(0, 0, 5, 2048); return sheet([make], { W: 6, H: 6, up: 1.1, cols: 1, mask: true, q: 0.92 });
}
const VARIANTS = { rock1: 3, rock2: 3, rock3: 2, mushroom: 2, dandelion: 4, daisy: 1 };
function propSheet(name) {
  const n = VARIANTS[name] || 1, w = { rock3: 3, sandwich: 8, cup: 3, apple: 3, jam: 3, cake: 3, mushroom: 2, strawberry: 2, rock2: 2 }[name] || 1;
  lights(0, 0, w * 0.8 + 3, 2048);
  return sheet(Array.from({ length: n }, (_, v) => () => { const g = new THREE.Group(); M.PROPS[name](g, v); return g; }), { W: w * 1.6 + 2.2, H: w * 1.4 + 3.4, up: w === 8 ? 0.8 : 1.1, cols: n, q: 0.86, px: name === 'sandwich' ? 60 : PX });
}
function sugarSheet() { lights(0, 0, 2); const fr = []; for (let l = 0; l < 4; l++) for (let v = 0; v < 4; v++) fr.push(() => M.sugarPile(l, v)); return sheet(fr, { W: 2, H: 1.8, up: 0.1, cols: 4, q: 0.84 }); }

// Sidebar pictures: a lower, closer camera
function icons() {
  const names = ['fungus', 'store', 'nursery', 'turret', 'pen', 'lookout', 'flight', 'lens', 'worker', 'soldier', 'spitter', 'ladybird', 'stag', 'bombardier', 'wing', 'queen'], W = 132, H = 100, A = cv(W * 4, H * 4), B = cv(W * 4, H * 4);
  floor.visible = true;
  names.forEach((n, i) => {
    const g = new THREE.Group(); let r;
    if (M.CHAMBERS[n]) M.CHAMBERS[n](g); else if (n === 'turret') { const t = M.turret({}); t.rotation.y = -0.7; g.add(t, t.userData.fixed); } else { const o = n === 'worker' ? M.ant({ still: true, hat: 'hard', load: true, s: 1.1 }) : BUILD[n](n === 'wing' ? 1 : 0); o.rotation.y = -0.75; g.add(o); }
    scene.add(g); g.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
    lights(0, 0, 4, 2048); const sin = 0.5; r = Math.max(Math.hypot(s.x, 0) * 1.04, (s.y * 0.87 + s.z * 0.5) * W / H * 1.02); if (!M.CHAMBERS[n]) r *= 0.93;
    look(c.x, c.z, r, r * H / W, c.y * 0.87, sin);
    A.getContext('2d').drawImage(snap(W, H), (i % 4) * W, Math.floor(i / 4) * H); B.getContext('2d').drawImage(snapMask(g, W, H), (i % 4) * W, Math.floor(i / 4) * H); scene.remove(g);
  });
  return { info: { w: W, h: H, cols: 4, names, mask: true }, img: url(A, 0.88), mask: url(B, 0.8) };
}
// Title art: a parade seen from ground level
function parade() {
  const g = new THREE.Group(), put = (o, x, z, a, y = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = -a; o.scale.multiplyScalar(s); g.add(o); };
  put(M.stag({ phase: 0.1 }), 0, 0, 0.95, 0, 1.5);
  put(M.ant({ phase: 0.2, hat: 'helmet' }), -1.65, 0.75, 1.0, 0, 1.45); put(M.ant({ phase: 0.45, hat: 'goggles', tank: true }), 1.75, 0.6, 1.1, 0, 1.45);
  put(M.ant({ phase: 0.7, hat: 'helmet' }), -2.75, 0.1, 1.0, 0, 1.4); put(M.ant({ phase: 0.0, hat: 'hard', load: true }), 2.85, 0.15, 1.15, 0, 1.45);
  put(M.wing({ phase: 0.1 }), -1.55, -0.6, 0.75, 1.75, 1.35); put(M.wing({ phase: 0.35 }), 1.75, -0.8, 1.0, 2.05, 1.25);
  put(M.ladybird({ phase: 0.3 }), -3.9, -0.5, 0.85, 0, 1.15); put(M.bombardier({ phase: 0.3 }), 3.95, -0.4, 1.2, 0, 1.2);
  scene.add(g); lights(0, 0, 7, 2048); floor.visible = true; look(0, 0, 10.6, 5.3, 1.45, 0.3);
  g.traverse((o) => { if (o.isMesh && o.material.userData.team) { o.material = o.material.clone(); o.material.color.set(0xd8321f); } });
  const c = snap(1400, 700); scene.remove(g); return url(c, 0.86);
}

// ---------- ground ----------
const map = buildMap(), GP = 64, CH = 24, TP = 48; // texture px per tile, chunk size in tiles, baked px per tile
const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const H2 = new Float32Array(65536); { const r = rng(77); for (let i = 0; i < 65536; i++) H2[i] = r(); }
const hs = (x, y) => H2[((x & 255) << 8) | (y & 255)];
function n2(x, y) { const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hs(xi, yi), hs(xi + 1, yi), a), lerp(hs(xi, yi + 1), hs(xi + 1, yi + 1), a), b); }
const fbm = (x, y) => n2(x, y) * 0.5 + n2(x * 2.1 + 9, y * 2.1) * 0.27 + n2(x * 4.3, y * 4.3 + 5) * 0.15 + n2(x * 9, y * 9) * 0.08;
const field = (test) => { const a = new Float32Array(SIZE * SIZE); for (let i = 0; i < a.length; i++) a[i] = test(i) ? 1 : 0; return (x, y) => { x = Math.min(SIZE - 1.001, Math.max(0, x - 0.5)); y = Math.min(SIZE - 1.001, Math.max(0, y - 0.5)); const X = x | 0, Y = y | 0, u = x - X, v = y - Y, i = Y * SIZE + X; return lerp(lerp(a[i], a[i + 1], u), lerp(a[i + SIZE], a[i + SIZE + 1], u), v); }; };
const fWater = field((i) => map.terrain[i] === T.WATER || map.terrain[i] === T.BRIDGE), fDirt = field((i) => map.terrain[i] === T.DIRT), fSugar = field((i) => map.sugar[i] > 0);
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function ground(x, y) {
  const wx = x + (fbm(x * 0.9, y * 0.9) - 0.5) * 1.5, wy = y + (fbm(x * 0.9 + 40, y * 0.9) - 0.5) * 1.5, big = fbm(x * 0.11, y * 0.11), mid = fbm(x * 0.7, y * 0.7), fine = n2(x * 17, y * 17), grit = n2(x * 34, y * 34);
  let c = mix([62, 96, 36], [116, 142, 58], sm(0.25, 0.75, big * 0.6 + mid * 0.4)); c = mix(c, [142, 128, 66], sm(0.58, 0.82, fbm(x * 0.23 + 60, y * 0.23)) * 0.6); const g = 0.82 + fine * 0.22 + grit * 0.12; c = c.map((v) => v * g * 0.86);
  const dirt = sm(0.35, 0.62, Math.max(fDirt(wx, wy), fSugar(wx, wy) * 0.72)); if (dirt > 0) { let d = mix([112, 76, 46], [158, 112, 70], mid); d = d.map((v) => v * (0.8 + fine * 0.22 + grit * 0.2)); c = mix(c, d, dirt); }
  const w = fWater(wx * 0.5 + x * 0.5, wy * 0.5 + y * 0.5); const mud = sm(0.12, 0.4, w); if (mud > 0) c = mix(c, [84 + fine * 18, 62 + fine * 14, 42 + fine * 10], mud * 0.85);
  const wet = sm(0.46, 0.54, w); if (wet > 0) { const deep = sm(0.5, 1, w), rip = n2(x * 2.2 + n2(x, y) * 2, y * 4.5); let q = mix([96, 140, 134], [38, 88, 112], deep * (0.7 + mid * 0.3)); q = q.map((v) => v * (0.9 + rip * 0.2)); if (rip > 0.8) q = mix(q, [205, 228, 226], (rip - 0.8) * 1.8); const e = sm(0.62, 0.52, w); c = mix(c, mix(q, [186, 208, 190], e * 0.5), wet); }
  // gingham blanket, with a fringe
  const bx = Math.min(x - 31, 65 - x), by = Math.min(y - 31, 65 - y), e = Math.min(bx, by) + (n2(x * 0.8, y * 0.8) - 0.5) * 0.25;
  if (e > 0) { const s = 2, a = Math.floor((x - 31) / s) & 1, b = Math.floor((y - 31) / s) & 1, th = 0.93 + 0.07 * Math.sin(x * 88) * Math.sin(y * 88), fold = 0.86 + fbm(x * 0.2 + 7, y * 0.2) * 0.26; let k = a && b ? [122, 44, 40] : a || b ? [160, 98, 82] : [186, 164, 130]; if (e < 0.55 && e > 0.32) k = [112, 38, 36]; c = k.map((v) => v * th * fold * (0.96 + grit * 0.07) * (e < 0.06 ? 0.7 : 1)); }
  else if (e > -0.28 && n2(x * 9, y * 9) > 0.52 && Math.sin((bx < by ? y : x) * 26) > 0) c = [180, 160, 126];
  else if (e > -0.75) c = c.map((v) => v * (0.72 + 0.28 * sm(0, -0.75, e)));
  return c;
}
function terrainChunk(cx, cy) {
  const pad = 2, n = CH + pad * 2, S = n * GP, c = cv(S, S), x = c.getContext('2d'), id = x.createImageData(S, S), a = id.data, ox = cx * CH - pad, oy = cy * CH - pad;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = ground(ox + (i + 0.5) / GP, oy + (j + 0.5) / GP), o = (j * S + i) * 4; a[o] = k[0]; a[o + 1] = k[1]; a[o + 2] = k[2]; a[o + 3] = 255; }
  x.putImageData(id, 0, 0);
  const g = new THREE.Group(), tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(n, n), new THREE.MeshStandardMaterial({ map: tx, roughness: 1, envMapIntensity: 0.4 })); pl.rotation.x = -Math.PI / 2; pl.position.set(ox + n / 2, 0, oy + n / 2); pl.receiveShadow = true; g.add(pl);
  // grass, clover, tiny flowers and grit, all placed from tile coordinates so neighbouring chunks agree
  const blade = new THREE.ConeGeometry(0.03, 1, 3, 3), bp = blade.attributes.position; for (let i = 0; i < bp.count; i++) { const t = bp.getY(i) + 0.5; bp.setY(i, t); bp.setX(i, bp.getX(i) + t * t * 0.45); } blade.computeVertexNormals();
  const B = [], C = [], D = [], G = [], o = new THREE.Object3D(), col = new THREE.Color();
  for (let ty = Math.max(0, oy); ty < Math.min(SIZE, oy + n); ty++) for (let tx2 = Math.max(0, ox); tx2 < Math.min(SIZE, ox + n); tx2++) {
    const r = rng(ty * 911 + tx2 * 37 + 5), t = map.terrain[ty * SIZE + tx2], sug = map.sugar[ty * SIZE + tx2] > 0, lush = fbm(tx2 * 0.23 + 3, ty * 0.23);
    for (let i = 0; i < 40; i++) { const px = tx2 + r(), py = ty + r(), h = r(), q = r(), s = r(); if (t !== T.GRASS || fDirt(px, py) > 0.3 || fWater(px, py) > 0.32 || (px > 30.4 && px < 65.6 && py > 30.4 && py < 65.6) || (sug && i > 7)) continue; if (n2(px * 1.3, py * 1.3) * 0.6 + lush * 0.6 < 0.42 + q * 0.25) continue; B.push([px, py, 0.1 + h * h * 0.24, s, q]); }
    if (t === T.GRASS && !sug && r() < 0.13) for (let i = 0, k = 3 + r() * 6; i < k; i++) C.push([tx2 + r(), ty + r(), r()]);
    if (t === T.GRASS && !sug && r() < 0.05) D.push([tx2 + r(), ty + r(), r()]);
    if ((t === T.DIRT || r() < 0.12) && t !== T.BLANKET && t !== T.WATER && t !== T.BRIDGE) for (let i = 0; i < 3; i++) G.push([tx2 + r(), ty + r(), r()]);
  }
  const inst = (geo, m, list, fn) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, m, list.length); list.forEach((e, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); fn(e, i); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; g.add(im); };
  inst(blade, new THREE.MeshStandardMaterial({ roughness: 0.8 }), B, ([x, y, h, s, q]) => { o.position.set(x, 0, y); o.rotation.y = s * 6.283; o.scale.set(1.1, h, 1.1); col.setRGB(0.12 + q * 0.13, 0.25 + s * 0.13, 0.045 + q * 0.03); });
  const cl = new THREE.SphereGeometry(0.055, 8, 6); cl.scale(1, 0.3, 1); const C3 = C.flatMap(([x, y, q]) => [0, 1, 2].map((k) => [x + Math.cos(k * 2.09 + q * 6) * 0.055, y + Math.sin(k * 2.09 + q * 6) * 0.055, q]));
  inst(cl, new THREE.MeshStandardMaterial({ roughness: 0.8 }), C3, ([x, y, q]) => { o.position.set(x, 0.1, y); col.setRGB(0.09, 0.33 + q * 0.12, 0.08); });
  const D7 = D.flatMap(([x, y, q]) => Array.from({ length: 7 }, (_, k) => [x + Math.cos(k * 0.9) * 0.055, y + Math.sin(k * 0.9) * 0.055, q])), pt = new THREE.SphereGeometry(0.036, 8, 6);
  inst(pt, new THREE.MeshStandardMaterial({ roughness: 0.6 }), D7, ([x, y, q]) => { o.position.set(x, 0.13, y); o.scale.y = 0.4; q < 0.6 ? col.setRGB(0.95, 0.95, 0.9) : col.setRGB(0.55, 0.4, 0.85); }); inst(pt, new THREE.MeshStandardMaterial(), D, ([x, y]) => { o.position.set(x, 0.145, y); col.setRGB(1, 0.62, 0.05); });
  inst(new THREE.DodecahedronGeometry(0.05), new THREE.MeshStandardMaterial({ roughness: 1 }), G, ([x, y, q]) => { o.position.set(x, 0.015, y); o.rotation.set(q * 6, q * 9, 0); o.scale.set(0.5 + q, 0.5 + q * 0.5, 0.6 + q); col.setRGB(0.12 + q * 0.07, 0.075 + q * 0.05, 0.045 + q * 0.035); });
  // twig bridges
  for (let k = 0; k < 4; k++) { const b = new THREE.Group(), r = M.rand(k * 31 + 5); for (let i = 0; i < 50; i++) { const x = 40.2 - 47.5 + i * 0.31, l = 1.62 + r() * 0.22; if (x > 7.4) break; M.stick(b, i % 3 ? M.WOOD() : M.WOOD2(), M.V(x, 0.07 + r() * 0.03, -l), M.V(x + (r() - 0.5) * 0.18, 0.07 + r() * 0.03, l), 0.12 + r() * 0.04); } for (const z of [-1.5, 1.5]) M.stick(b, M.WOOD2(), M.V(-7.5, 0.24, z), M.V(7.3, 0.22, z + 0.05), 0.075); const p = new THREE.Vector3(47.5 + 0.5 - 48, 0, 14.5 - 48).applyAxisAngle(M.V(0, 1, 0), -k * Math.PI / 2); b.position.set(48 + p.x, 0, 48 + p.z); b.rotation.y = -k * Math.PI / 2; g.add(b); }
  scene.add(g); floor.visible = false; const mx = cx * CH + CH / 2, my = cy * CH + CH / 2; lights(mx, my, 18, 4096); look(mx, my, CH, CH * SIN);
  const out = snap(CH * TP, CH * TP * SIN); scene.remove(g); tx.dispose(); g.traverse((m) => m.isInstancedMesh && m.dispose()); return url(out, 0.62);
}
// Minimap picture
function mini() { const c = cv(192, 192), x = c.getContext('2d'), id = x.createImageData(192, 192); for (let j = 0; j < 192; j++) for (let i = 0; i < 192; i++) { const k = ground(i / 2 + 0.25, j / 2 + 0.25), o = (j * 192 + i) * 4; id.data.set([k[0], k[1], k[2], 255], o); } x.putImageData(id, 0, 0); return url(c, 0.8); }

window.BAKE = { units: Object.keys(UNITS), chambers: Object.keys(BUILDINGS).filter((k) => k !== 'turret'), props: Object.keys(M.PROPS), unitSheet, turretSheet, chamberSheet, propSheet, sugarSheet, icons, parade, terrainChunk, mini };
