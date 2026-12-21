// Route finding. Everyone heading for the same place shares one flow field: the distance from every
// tile to the goal, worked out once and followed downhill.
import { SIZE } from './data.js';

const N = SIZE * SIZE, FAR = 1e9;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

export class Paths {
  constructor(solid) { this.solid = solid; this.occ = new Uint8Array(N); this.near = new Uint8Array(N); this.cache = new Map(); this.refresh(); }
  open(x, y) { x = Math.floor(x); y = Math.floor(y); return x >= 0 && y >= 0 && x < SIZE && y < SIZE && !this.solid[y * SIZE + x] && !this.occ[y * SIZE + x]; }
  // Call after a building goes up or comes down.
  refresh() {
    this.cache.clear();
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      let n = 0; for (let d = 0; d < 8; d++) if (!this.open(x + DX[d], y + DY[d])) n++;
      this.near[y * SIZE + x] = n ? 4 : 0; // keep a little way off walls
    }
  }
  // seeds: tile indexes to head for. They may be blocked, as a building's own tiles are.
  field(key, seeds) {
    let f = this.cache.get(key);
    if (f) { this.cache.delete(key); this.cache.set(key, f); return f; }
    f = new Int32Array(N).fill(FAR);
    const B = 32, buckets = Array.from({ length: B }, () => []); let left = 0;
    for (const s of seeds) { f[s] = 0; buckets[0].push(s); left++; }
    for (let d = 0; left > 0; d++) {
      const b = buckets[d % B];
      while (b.length) {
        const c = b.pop(); left--;
        if (f[c] !== d) continue;
        const x = c % SIZE, y = (c / SIZE) | 0;
        for (let k = 0; k < 8; k++) {
          const nx = x + DX[k], ny = y + DY[k];
          if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
          const i = ny * SIZE + nx;
          if (this.solid[i] || this.occ[i]) continue;
          if (k > 3 && (!this.open(x, ny) || !this.open(nx, y))) continue;
          const v = d + (k > 3 ? 14 : 10) + this.near[i];
          if (v < f[i]) { f[i] = v; buckets[v % B].push(i); left++; }
        }
      }
    }
    this.cache.set(key, f);
    if (this.cache.size > 90) this.cache.delete(this.cache.keys().next().value);
    return f;
  }
  // Can something of radius r walk straight from a to b?
  clear(ax, ay, bx, by, r) {
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    if (L < 0.01) return true;
    const n = Math.ceil(L / 0.4), w = Math.min(r, 0.4), px = -dy / L * w, py = dx / L * w;
    for (let i = 1; i <= n; i++) { const x = ax + dx * i / n, y = ay + dy * i / n; if (!this.open(x + px, y + py) || !this.open(x - px, y - py)) return false; }
    return true;
  }
  // The furthest point along the field that can be walked to in a straight line.
  ahead(f, x, y, r) {
    let cx = Math.floor(x), cy = Math.floor(y), best = null;
    for (let s = 0; s < 9; s++) {
      let v = f[cy * SIZE + cx], bx = -1, by = 0;
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k], ny = cy + DY[k];
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
        const i = ny * SIZE + nx;
        if (f[i] >= v || (k > 3 && (!this.open(cx, ny) || !this.open(nx, cy)))) continue;
        v = f[i]; bx = nx; by = ny;
      }
      if (bx < 0) break;
      if (best && !this.clear(x, y, bx + 0.5, by + 0.5, r)) break;
      best = [bx + 0.5, by + 0.5]; cx = bx; cy = by;
      if (!this.open(cx, cy)) break;
    }
    return best;
  }
  // Nearest open tile centre to a point, spiralling out.
  nearest(x, y, max = 12) {
    if (this.open(x, y)) return [x, y];
    let best = null, bd = 1e9; const cx = Math.floor(x), cy = Math.floor(y);
    for (let r = 1; r <= max && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r || !this.open(cx + i, cy + j)) continue;
      const d = Math.hypot(cx + i + 0.5 - x, cy + j + 0.5 - y); if (d < bd) { bd = d; best = [cx + i + 0.5, cy + j + 0.5]; }
    }
    return best;
  }
}
