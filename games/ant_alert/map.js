// The Picnic: a 96×96 garden. One corner is described and turned through 90° for the other three,
// so every colony starts with exactly the same ground.
import { SIZE } from './data.js';

export const T = { GRASS: 0, DIRT: 1, BLANKET: 2, WATER: 3, BRIDGE: 4 };
const M = SIZE - 1;
export const turn = (x, y, n) => { for (let i = 0; i < n; i++) [x, y] = [M - y, x]; return [x, y]; };

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const wobble = (x, y) => Math.sin(x * 0.9 + y * 0.35) * 0.5 + Math.sin(y * 0.6 - x * 0.25 + 1.3) * 0.5;

export function buildMap() {
  const n = SIZE * SIZE, terrain = new Uint8Array(n), solid = new Uint8Array(n), sugar = new Float32Array(n);
  const at = (x, y) => y * SIZE + x;
  const props = [], sources = [], starts = [];
  const four = (x, y, fn) => { for (let k = 0; k < 4; k++) { const [a, b] = turn(x, y, k); fn(a, b, k); } };

  // blanket
  for (let y = 31; y <= 64; y++) for (let x = 31; x <= 64; x++) terrain[at(x, y)] = T.BLANKET;

  // four puddles, each crossed by a twig bridge
  for (let y = 0; y < 32; y++) for (let x = 34; x < 62; x++) {
    const dx = (x - 47.5) / (6.6 + wobble(x, y) * 0.9), dy = (y - 9) / (16.5 + wobble(y, x));
    if (dx * dx + dy * dy < 1) four(x, y, (a, b) => { if (terrain[at(a, b)] !== T.BLANKET) terrain[at(a, b)] = T.WATER; });
  }
  for (let y = 13; y <= 15; y++) for (let x = 39; x <= 56; x++) four(x, y, (a, b) => { if (terrain[at(a, b)] === T.WATER) terrain[at(a, b)] = T.BRIDGE; });

  // bare earth round each start
  for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) {
    if (Math.hypot(x - 14, y - 14) < 8.5 + wobble(x, y) * 1.4) four(x, y, (a, b) => { terrain[at(a, b)] = T.DIRT; });
  }
  for (let k = 0; k < 4; k++) { const [x, y] = turn(14, 14, k); starts.push({ x, y }); }

  // sugar: [centre x, centre y, radius, amount per tile]
  const spill = (cx, cy, r, amt, src = true) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r + wobble(x * 1.7, y * 1.7) * 0.7) continue;
      four(x, y, (a, b) => { if (terrain[at(a, b)] !== T.WATER) sugar[at(a, b)] = amt * (1 - 0.45 * d / (r + 1)); });
    }
    if (src) four(cx, cy, (a, b) => sources.push({ x: a, y: b }));
  };
  spill(25, 12, 3, 380);
  spill(12, 27, 3, 380);
  spill(35, 6, 2.6, 420);
  spill(6, 40, 2.6, 420);
  spill(41, 39, 3.6, 620);

  const block = (x, y, w) => { for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) solid[at(x + i, y + j)] = 1; };
  const place = (kind, x, y, w, kinds) => four(x + (w - 1) / 2, y + (w - 1) / 2, (a, b, k) => {
    const px = Math.round(a - (w - 1) / 2), py = Math.round(b - (w - 1) / 2);
    block(px, py, w);
    props.push({ kind: kinds ? kinds[k] : kind, x: px, y: py, w });
  });
  // the picnic itself
  block(44, 44, 8); props.push({ kind: 'sandwich', x: 44, y: 44, w: 8 });
  place('cup', 34, 34, 3, ['cup', 'apple', 'jam', 'cake']);
  place('strawberry', 46, 35, 2);
  // hand-placed cover round each base
  place('rock3', 25, 22, 3); place('rock2', 22, 27, 2); place('mushroom', 30, 17, 2); place('mushroom', 18, 32, 2);
  place('rock2', 35, 19, 2); place('rock2', 20, 38, 2); place('dandelion', 27, 29, 1); place('dandelion', 31, 26, 1);

  // scattered stones, dandelions and mushrooms, clear of bases, sugar and bridges
  const R = rng(1996), free = (x, y, w) => {
    for (let j = -1; j <= w; j++) for (let i = -1; i <= w; i++) {
      const a = x + i, b = y + j;
      if (a < 0 || b < 0 || a > M || b > M) return false;
      const c = at(a, b);
      if (solid[c] || sugar[c] || terrain[c] !== T.GRASS) return false;
    }
    return Math.hypot(x - 14, y - 14) > 12.5 && !(y > 10 && y < 19 && x > 28);
  };
  for (let i = 0; i < 260; i++) {
    const w = R() < 0.72 ? 1 : 2, x = Math.floor(R() * 47), y = Math.floor(R() * 47), t = R();
    if (!free(x, y, w)) continue;
    place(w === 2 ? (t < 0.6 ? 'rock2' : 'mushroom') : t < 0.45 ? 'rock1' : t < 0.8 ? 'dandelion' : 'daisy', x, y, w);
  }
  for (let i = 0; i < n; i++) { if (terrain[i] === T.WATER) solid[i] = 1; if (solid[i]) sugar[i] = 0; }
  const buildable = new Uint8Array(n);
  for (let i = 0; i < n; i++) buildable[i] = !solid[i] && (terrain[i] === T.GRASS || terrain[i] === T.DIRT) ? 1 : 0;
  return { size: SIZE, terrain, solid, sugar, buildable, props, sources, starts };
}
