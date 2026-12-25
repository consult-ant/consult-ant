// What the ant can bump into: spheres, capsules, turned boxes and flat round pads, kept in a grid.
import { clamp } from './util.js';
import { swayAt } from './gfx.js';

const CELL = 60, key = (i, j) => i * 4096 + j;
export class Colliders {
  constructor() { this.grid = new Map(); this.big = []; this.pads = []; this.moving = []; this.stamp = 0; }
  put(o, x0, z0, x1, z1) { if ((x1 - x0) * (z1 - z0) > 4e6) { this.big.push(o); return o; } for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i, j); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(o); } return o; }
  sphere(x, y, z, r, o = {}) { return this.put({ t: 0, x, y, z, r, ...o }, x - r, z - r, x + r, z + r); }
  capsule(a, b, r, o = {}) { return this.put({ t: 1, a, b, r, ...o }, Math.min(a[0], b[0]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[2], b[2]) + r); }
  box(x, y, z, hx, hy, hz, yaw = 0, o = {}) { const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), ex = hx * c + hz * s, ez = hx * s + hz * c; return this.put({ t: 2, x, y, z, hx, hy, hz, c: Math.cos(yaw), s: Math.sin(yaw), ...o }, x - ex, z - ez, x + ex, z + ez); }
  pad(x, y, z, r, o = {}) { const p = { t: 3, x, y, z, r, k: 0, ox: 0, oz: 0, base: 0, ...o }; this.pads.push(p); return this.put(p, x - r - 4, z - r - 4, x + r + 4, z + r + 4); }
  near(x, z, rad, f) { this.stamp++; const s = this.stamp; for (const o of this.big) f(o); for (const o of this.moving) f(o); for (let i = Math.floor((x - rad) / CELL); i <= Math.floor((x + rad) / CELL); i++) for (let j = Math.floor((z - rad) / CELL); j <= Math.floor((z + rad) / CELL); j++) { const l = this.grid.get(key(i, j)); if (l) for (const o of l) if (o.s_ !== s) { o.s_ = s; f(o); } } }
  // Calls hit(nx, ny, nz, depth, object) for everything a ball at p touches.
  test(p, R, hit) {
    this.near(p.x, p.z, R + 2, (o) => {
      if (o.off) return;
      if (o.t === 0) { const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, q = R + o.r, d2 = dx * dx + dy * dy + dz * dz; if (d2 < q * q) { const d = Math.sqrt(d2) || 1e-4; hit(dx / d, dy / d, dz / d, q - d, o); } }
      else if (o.t === 1) { const { a, b } = o, ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], t = clamp(((p.x - a[0]) * ax + (p.y - a[1]) * ay + (p.z - a[2]) * az) / (ax * ax + ay * ay + az * az)), dx = p.x - a[0] - ax * t, dy = p.y - a[1] - ay * t, dz = p.z - a[2] - az * t, q = R + o.r, d2 = dx * dx + dy * dy + dz * dz; if (d2 < q * q) { const d = Math.sqrt(d2) || 1e-4; hit(dx / d, dy / d, dz / d, q - d, o); } }
      else if (o.t === 2) {
        const rx = p.x - o.x, rz = p.z - o.z, lx = rx * o.c - rz * o.s, lz = rx * o.s + rz * o.c, ly = p.y - o.y, cx = clamp(lx, -o.hx, o.hx), cy = clamp(ly, -o.hy, o.hy), cz = clamp(lz, -o.hz, o.hz); let nx = lx - cx, ny = ly - cy, nz = lz - cz; const d2 = nx * nx + ny * ny + nz * nz; if (d2 >= R * R) return; let dep;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nx /= d; ny /= d; nz /= d; dep = R - d; } else { const ex = o.hx - Math.abs(lx), ey = o.hy - Math.abs(ly), ez = o.hz - Math.abs(lz); nx = ny = nz = 0; if (ey <= ex && ey <= ez) { ny = Math.sign(ly) || 1; dep = ey + R; } else if (ex <= ez) { nx = Math.sign(lx) || 1; dep = ex + R; } else { nz = Math.sign(lz) || 1; dep = ez + R; } }
        hit(nx * o.c + nz * o.s, ny, -nx * o.s + nz * o.c, dep, o);
      } else { const w = this.padAt(o), dx = p.x - w.x, dz = p.z - w.z, dy = p.y - w.y, d = Math.hypot(dx, dz); if (d < o.r + R * 0.3 && Math.abs(dy) < R) hit(0, dy >= -0.1 ? 1 : -1, 0, R - Math.abs(dy), o); }
    });
  }
  padAt(o) { const w = this._w ||= { x: 0, y: 0, z: 0, k: { x: 0, z: 0 } }; w.x = o.x; w.y = o.y; w.z = o.z; if (o.k) { swayAt(o.bx ?? o.x, o.bz ?? o.z, o.y - o.base, o.k, w.k); w.x += w.k.x; w.z += w.k.z; } return w; }
  // How far a daisy's real surface sits above (or below) its flat pad, d out from the middle: a domed
  // centre, then the petals. Same proportions as daisy() in plants.js.
  crown(o, d) { const q = d / (o.r * 0.33); return o.r * (Math.max(0.05, q < 1 ? 0.015 + 0.17 * Math.sqrt(1 - q * q) : 0) - 0.14); }
  // the best pad to settle on: close, below, and in front
  bestPad(p, fx, fz, max = 45, skip = null) { let best = null, bs = 1e9; for (const o of this.pads) { if (o.off || o === skip) continue; const dx = o.x - p.x, dz = o.z - p.z, dy = p.y - o.y; if (Math.abs(dx) > max || Math.abs(dz) > max || dy < -3 || dy > max) continue; const d = Math.hypot(dx, dz), s = d + Math.abs(dy) * 0.5 - (dx * fx + dz * fz) / (d + 1) * 8; if (d < max && s < bs) { bs = s; best = o; } } return best; }
  // is the straight line from a to b clear? used for shelter from rain and by hunting animals
  blocked(ax, ay, az, dx, dy, dz, len, step = 6) { const q = { x: 0, y: 0, z: 0 }; let hit = null; for (let t = step; t < len && !hit; t += step) { q.x = ax + dx * t; q.y = ay + dy * t; q.z = az + dz * t; this.test(q, step * 0.55, (a, b, c, d, o) => { if (!o.thin) hit = o; }); } return hit; }
}
