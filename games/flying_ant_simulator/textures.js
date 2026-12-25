// Every texture in the game is drawn here at load time, so there are no image files to fetch.
import * as THREE from 'three';
import { fbm, vnoise, worley, clamp, lerp, smooth, TAU } from './util.js';

const finish = (t, srgb, rep = true) => { t.wrapS = t.wrapT = rep ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
// f(u, v) returns [r, g, b, height] in 0..1; the normal map comes from the heights
export function bake(w, h, f, bump = 2, rep = true) {
  const a = new Uint8Array(w * h * 4), H = new Float32Array(w * h), n = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f((x + 0.5) / w, (y + 0.5) / h), k = y * w + x; a[k * 4] = clamp(c[0]) * 255; a[k * 4 + 1] = clamp(c[1]) * 255; a[k * 4 + 2] = clamp(c[2]) * 255; a[k * 4 + 3] = 255; H[k] = c[3]; }
  const at = (x, y) => (rep ? H[((y + h) % h) * w + ((x + w) % w)] : H[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * bump * w / 256, dy = (at(x, y - 1) - at(x, y + 1)) * bump * h / 256, l = 1 / Math.hypot(dx, dy, 1), k = (y * w + x) * 4; n[k] = (dx * l * 0.5 + 0.5) * 255; n[k + 1] = (dy * l * 0.5 + 0.5) * 255; n[k + 2] = (l * 0.5 + 0.5) * 255; n[k + 3] = 255; }
  return { map: finish(new THREE.DataTexture(a, w, h), true, rep), normalMap: finish(new THREE.DataTexture(n, w, h), false, rep) };
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

// r: soft clouds, g: cells, b: fine grain, a: broad patches
export function noiseTex() {
  const N = 256, a = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, k = (y * N + x) * 4, w = worley(u * 12, v * 12, 12, 4);
    a[k] = clamp((fbm(u * 6, v * 6, { oct: 5, period: 6 }) - 0.2) * 1.65) * 255; a[k + 1] = clamp(w[0]) * 255; a[k + 2] = fbm(u * 48, v * 48, { oct: 2, period: 48, s: 7 }) * 255; a[k + 3] = clamp((fbm(u * 3, v * 3, { oct: 3, period: 3, s: 3 }) - 0.2) * 1.65) * 255; }
  return finish(new THREE.DataTexture(a, N, N), false);
}
export function wood(light = '#f2e2c8', dark = '#a8895f', planks = 4, gap = true) { // planks run along v, one tile is `planks` boards wide
  const L = hex(light), D = hex(dark);
  return bake(512, 512, (u, v) => { const b = Math.floor(u * planks), f = u * planks - b, off = b * 0.37;
    const wob = fbm(u * 6, v * 2 + off, { oct: 3, period: 0, s: b }) * 0.5 * Math.sin(v * TAU) ** 2, ring = 0.5 + 0.5 * Math.sin((f * 5 + wob * 6 + Math.sin(v * TAU + b) * 0.35 + b * 1.7) * TAU), fine = vnoise(u * 256, v * 8, 256, b);
    const knot = Math.hypot((f - 0.3 - 0.4 * ((b * 0.61) % 1)) * 1.1, (v - ((b * 0.43 + 0.2) % 1)) * 5), kn = smooth(0.16, 0.05, knot), t = clamp(ring * 0.45 + fine * 0.4 + kn * 0.7 + (((b * 0.77) % 1) - 0.5) * 0.35);
    const g = gap ? smooth(0, 0.035, f) * smooth(1, 0.965, f) : 1, c = mix3(L, D, t); return [c[0] * lerp(0.25, 1, g), c[1] * lerp(0.25, 1, g), c[2] * lerp(0.25, 1, g), g * 0.6 + (1 - t) * 0.12]; }, 5);
}
export function brick() {
  const cols = ['#a5553a', '#b4654a', '#8f4631', '#bb7455', '#9c5a44', '#7f3f30'].map(hex), mortar = hex('#cbbfa9');
  return bake(512, 512, (u, v) => { const rows = 12, r = Math.floor(v * rows), fy = v * rows - r, x = u * 4 + (r % 2) * 0.5, b = Math.floor(x), fx = x - b, bi = ((b % 4) + 4) % 4, id = ((r * 7 + bi * 13) * 0.618) % 1;
    const e = Math.min(fx * 3, (1 - fx) * 3, fy, 1 - fy) + (vnoise(u * 40, v * 40, 40) - 0.5) * 0.06, k = smooth(0.05, 0.12, e), n = fbm(u * 32, v * 32, { oct: 3, period: 32, s: 2 }), c = cols[Math.floor(id * 6)], s = 0.72 + n * 0.55; return [lerp(mortar[0] * (0.7 + n * 0.5), c[0] * s, k), lerp(mortar[1] * (0.7 + n * 0.5), c[1] * s, k), lerp(mortar[2] * (0.7 + n * 0.5), c[2] * s, k), k * 0.7 + n * 0.25]; }, 4);
}
export function slabs() { // sandstone paving, a 2 x 2 tile of mixed slabs with sandy joints
  const cols = ['#c2ab86', '#b09a7c', '#cbb592', '#a89c8a', '#bfa285'].map(hex), rects = [[0, 0, 0.6, 0.4], [0.6, 0, 0.4, 0.6], [0, 0.4, 0.3, 0.6], [0.3, 0.4, 0.3, 0.3], [0.3, 0.7, 0.3, 0.3], [0.6, 0.6, 0.4, 0.4]];
  return bake(1024, 1024, (u, v) => { let i = 0; for (; i < 5; i++) { const q = rects[i]; if (u >= q[0] && u < q[0] + q[2] && v >= q[1] && v < q[1] + q[3]) break; } const q = rects[i], e = Math.min(u - q[0], q[0] + q[2] - u, v - q[1], q[1] + q[3] - v) + (fbm(u * 24, v * 24, { oct: 3, period: 24 }) - 0.5) * 0.008;
    const k = smooth(0.004, 0.012, e), n = fbm(u * 10, v * 10, { oct: 6, period: 10, s: i }), g = vnoise(u * 256, v * 256, 256), lich = smooth(0.62, 0.7, fbm(u * 14, v * 14, { oct: 4, period: 14, s: 40 })), c = cols[i % 5], s = 0.62 + n * 0.62 + (g - 0.5) * 0.12, j = [0.2 + g * 0.1, 0.17 + g * 0.09, 0.11 + g * 0.05];
    let o = [c[0] * s, c[1] * s, c[2] * s]; o = mix3(o, [0.72, 0.73, 0.6], lich * 0.35); o = mix3(j, o, k); return [...o, k * 0.8 + n * 0.45 + g * 0.05]; }, 2.4);
}
export function plain(rough = 0.12, freq = 24, bumpy = 2) { // a white, slightly mottled surface to tint with vertex colours
  return bake(256, 256, (u, v) => { const n = fbm(u * freq, v * freq, { oct: 4, period: freq }), s = 1 - rough + (n - 0.5) * rough * 2; return [s, s, s, n]; }, bumpy);
}
export function weave() { return bake(128, 128, (u, v) => { const x = u * 32, y = v * 32, o = (Math.floor(x) + Math.floor(y)) % 2, a = Math.sin((x % 1) * Math.PI), b = Math.sin((y % 1) * Math.PI), h = o ? a : b, s = 0.78 + h * 0.22; return [s, s, s, h]; }, 2); }
export function gingham(c = '#b8322c') { const C = hex(c); return bake(256, 256, (u, v) => { const a = Math.floor(u * 8) % 2, b = Math.floor(v * 8) % 2, t = (a + b) / 2, w = 0.93 + 0.07 * Math.sin(u * 128 * TAU) * Math.sin(v * 128 * TAU); return [lerp(0.96, C[0], t) * w, lerp(0.93, C[1], t) * w, lerp(0.87, C[2], t) * w, w]; }, 1); }

// Tiles of the flora atlas (4 across, 4 down): greys that multiply the plants' vertex colours.
export const CELL = { leaf: 0, petal: 1, stem: 2, florets: 3, pad: 4, strap: 5, plain: 6, bark: 7, bean: 8, cap: 9, fruit: 10, cabbage: 11 };
export function flora() {
  const vein = (u, v, n, slope, w = 0.02) => { const x = Math.abs(u - 0.5) * 2, mid = smooth(0.05, 0.015, x * (0.6 + v)), a = (v * n - x * slope) % 1, d = Math.min(Math.abs(a), Math.abs(1 - Math.abs(a))), side = smooth(w * n, w * n * 0.35, d) * smooth(1, 0.55, x); return Math.max(mid, side * 0.8); };
  const F = [
    (u, v) => { const k = vein(u, v, 8, 2.2), n = fbm(u * 18, v * 18, { oct: 3 }); return [0.8 + n * 0.24 + k * 0.14, 0.45 - k * 0.3 + n * 0.12]; },
    (u, v) => { const s = vnoise(u * 34, v * 1.6, 0, 2), s2 = vnoise(u * 90, v * 3, 0, 5); return [0.8 + s * 0.16 + s2 * 0.08, s * 0.4 + s2 * 0.15]; },
    (u, v) => { const s = vnoise(u * 26, v * 3), n = vnoise(u * 60, v * 60); return [0.76 + s * 0.24 + n * 0.05, s * 0.4]; },
    (u, v) => { const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y); let d = 9; const n0 = (r / 0.0205) ** 2; for (let k = Math.max(0, Math.floor(n0 - 46)); k < n0 + 46; k++) { const a = k * 2.399963, q = 0.0205 * Math.sqrt(k); d = Math.min(d, Math.hypot(Math.cos(a) * q - x, Math.sin(a) * q - y)); } const h = smooth(0.021, 0.002, d); return [0.42 + h * 0.62, h]; },
    (u, v) => { const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x) / TAU * 18, d = Math.abs(((a + 90) % 1) - 0.5), k = smooth(0.36, 0.48, d) * smooth(0.05, 0.3, r) * (1 - r * 0.4), n = fbm(u * 20, v * 20, { oct: 4 }); return [0.8 + n * 0.22 + k * 0.12, 0.3 + k * 0.4 + n * 0.12]; },
    (u, v) => { const s = 0.5 + 0.5 * Math.sin(u * 14 * TAU), m = smooth(0.05, 0.01, Math.abs(u - 0.5)); return [0.84 + s * 0.1 + m * 0.12, s * 0.35 - m * 0.2]; },
    (u, v) => { const n = fbm(u * 14, v * 14, { oct: 4 }); return [0.82 + n * 0.28, n * 0.4]; },
    (u, v) => { const w = worley(u * 7 + fbm(u * 6, v * 6) * 0.8, v * 3.2, 0, 3), n = fbm(u * 24, v * 24, { oct: 4 }), c = smooth(0.02, 0.22, w[1] - w[0]); return [0.35 + c * 0.45 + n * 0.3, c * 0.8 + n * 0.35]; },
    (u, v) => { const k = vein(u, v, 6, 1.6, 0.018), n = fbm(u * 26, v * 26, { oct: 3 }), q = worley(u * 16, v * 16, 0, 2); return [0.76 + n * 0.22 + k * 0.16, 0.4 - k * 0.35 + (q[1] - q[0]) * 0.35]; },
    (u, v) => { const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, n = fbm(u * 30, v * 30, { oct: 3 }), s = Math.sin(r * 26); return [0.84 + n * 0.2, n * 0.3 + s * 0.03]; },
    (u, v) => { const n = vnoise(u * 14, v * 3, 0, 1), sp = smooth(0.12, 0.05, worley(u * 16, v * 16, 0, 8)[0]); return [0.78 + n * 0.26 + sp * 0.2, 0.3 + sp * 0.1]; },
    (u, v) => { const k = vein(u, v, 5, 1.2, 0.03), q = worley(u * 9, v * 9, 0, 6), n = fbm(u * 12, v * 12); return [0.74 + k * 0.32 + n * 0.14, 0.35 + (q[1] - q[0]) * 0.55 - k * 0.3]; },
  ];
  return bake(1024, 1024, (u, v) => { const cx = Math.floor(u * 4), cy = Math.floor((1 - v) * 4), f = F[cy * 4 + cx]; if (!f) return [1, 1, 1, 0.5]; const r = f(u * 4 - cx, 1 - ((1 - v) * 4 - cy)); return [r[0], r[0], r[0], r[1]]; }, 3, false);
}
export function canvasTex(w, h, draw, rep = false, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return finish(new THREE.CanvasTexture(c), srgb, rep); }
// an insect wing: clear cells, brown veins, alpha in the picture
export function wingTex(hind = false) {
  return canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.beginPath();
    if (!hind) { g.moveTo(6, 96); g.bezierCurveTo(120, 40, 330, 14, 470, 44); g.bezierCurveTo(520, 66, 506, 130, 450, 168); g.bezierCurveTo(340, 226, 150, 214, 60, 142); } else { g.moveTo(6, 100); g.bezierCurveTo(140, 50, 340, 40, 450, 84); g.bezierCurveTo(490, 120, 430, 190, 330, 206); g.bezierCurveTo(200, 220, 80, 180, 40, 136); }
    g.closePath(); g.save(); g.clip(); const f = g.createLinearGradient(0, 0, w, h); f.addColorStop(0, 'rgba(255,236,200,.42)'); f.addColorStop(0.5, 'rgba(236,240,240,.30)'); f.addColorStop(1, 'rgba(214,232,240,.34)'); g.fillStyle = f; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,72,30,.95)'; g.lineCap = 'round'; const L = (lw, ...p) => { g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); };
    if (!hind) { L(9, 0, 98, 130, 44, 300, 32, 400, 24, 500, 60); L(6, 6, 104, 160, 84, 270, 82, 380, 84, 470, 120); L(5, 10, 112, 140, 124, 240, 142, 330, 156, 400, 186); L(4, 20, 122, 110, 160, 220, 200); L(4, 270, 82, 262, 112, 240, 142); L(4, 330, 34, 320, 60, 300, 82); L(3.5, 350, 84, 350, 120, 330, 156); L(3, 160, 88, 156, 110, 150, 126); g.fillStyle = 'rgba(110,62,24,.9)'; g.beginPath(); g.ellipse(322, 36, 30, 8, 0.02, 0, TAU); g.fill(); } else { L(7, 0, 104, 160, 54, 420, 72); L(5, 6, 110, 180, 104, 400, 130); L(4, 14, 120, 120, 160, 300, 200); L(4, 210, 105, 200, 130, 180, 164); }
    g.restore(); g.strokeStyle = 'rgba(120,72,30,.75)'; g.lineWidth = 3; g.stroke();
  });
}
export const soft = () => canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
