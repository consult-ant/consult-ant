// Where the bees go. Each body is treated as a capsule (a line with a radius), so long thin bees
// pack closely and no two bodies overlap. Wings may cross.
// Two arrangements: a beeswarm along the size axis, and clusters for comparing groups.
import { lookOf, reach } from './bees-art.js';

// The axis is logarithmic: equal distances are equal proportions, so 1 to 2 mm takes as much room as
// 3 to 6 mm. On a linear axis over half the species would be squeezed into a fifth of its length.
export const DOMAIN = [.8, 7.3]; // mm
export const axis = (mm, start, end) => start + Math.log(mm / DOMAIN[0]) / Math.log(DOMAIN[1] / DOMAIN[0]) * (end - start);

const noise = i => { const x = Math.sin(i * 91.7 + 11.3) * 24634.6; return x - Math.floor(x); };

// angle: the way the head points, in radians clockwise from up
export function capsule(bee, k, angle) {
  const u = bee.mm * k, r = reach(lookOf(bee.sp)), radius = r.half * u + .5;
  const x = Math.sin(angle), y = -Math.cos(angle), f = r.front * u - radius, b = Math.max(0, r.back * u - radius);
  return { radius, angle, ax: x * f, ay: y * f, bx: -x * b, by: -y * b, span: radius + Math.max(f, b) };
}

const pointSeg = (x, y, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.sqrt((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
};
const side = (x1, y1, x2, y2, x, y) => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
// Gap between two bodies whose thoraxes are (dx, dy) apart; below zero means they overlap
export function gap(A, B, dx, dy) {
  const cx = B.ax + dx, cy = B.ay + dy, ex = B.bx + dx, ey = B.by + dy;
  if (side(A.ax, A.ay, A.bx, A.by, cx, cy) * side(A.ax, A.ay, A.bx, A.by, ex, ey) < 0 &&
      side(cx, cy, ex, ey, A.ax, A.ay) * side(cx, cy, ex, ey, A.bx, A.by) < 0) return -A.radius - B.radius;
  return Math.min(pointSeg(A.ax, A.ay, cx, cy, ex, ey), pointSeg(A.bx, A.by, cx, cy, ex, ey),
    pointSeg(cx, cy, A.ax, A.ay, A.bx, A.by), pointSeg(ex, ey, A.ax, A.ay, A.bx, A.by)) - A.radius - B.radius;
}

// True if any body in the list blocks this spot. The last blocker usually blocks the next spot
// too, so it is moved to the front and tested first.
function blocked(list, test) {
  for (let i = 0; i < list.length; i++) if (test(list[i])) {
    if (i) { const o = list[i]; list[i] = list[0]; list[0] = o; }
    return true;
  }
  return false;
}

// Bees placed one by one, biggest first, each as close to the middle line as it can get, trying a
// few angles. frame: start and end of the axis, from and to across it, down: the axis runs down.
export function swarm(bees, k, { start, end, from, to, down }) {
  const placed = [], pos = [], step = Math.max(.7, k * .22), base = down ? Math.PI / 2 : 0;
  let lo = 0, hi = 0;
  for (const bee of [...bees].sort((a, b) => b.mm - a.mm || a.i - b.i)) {
    const p = axis(bee.mm, start, end), flip = down && noise(bee.i) < .5 ? Math.PI : 0;
    let best = null;
    for (const tilt of [noise(bee.i + 40) * .3 - .15, .42, -.42]) {
      const cap = capsule(bee, k, base + flip + tilt), mid = down ? (cap.ax + cap.bx) / 2 : (cap.ay + cap.by) / 2;
      const near = placed.filter(o => Math.abs(o.p - p) < o.cap.span + cap.span);
      for (let s = 0; ; s++) {
        const off = (s % 2 ? 1 : -1) * Math.ceil(s / 2) * step, q = off - mid;
        if (best && Math.abs(off) >= best.far - step) break;
        if (!blocked(near, o => Math.abs(q - o.q) < o.cap.span + cap.span &&
          (down ? gap(o.cap, cap, q - o.q, p - o.p) : gap(o.cap, cap, p - o.p, q - o.q)) < 0)) {
          best = { cap, p, q, far: Math.abs(off) }; break;
        }
      }
    }
    placed.push(best);
    const e = down ? [best.cap.ax, best.cap.bx] : [best.cap.ay, best.cap.by];
    lo = Math.min(lo, best.q + Math.min(...e) - best.cap.radius);
    hi = Math.max(hi, best.q + Math.max(...e) + best.cap.radius);
    pos[bee.i] = best;
  }
  const shift = (from + to) / 2 - (lo + hi) / 2;
  bees.forEach(b => {
    const o = pos[b.i];
    pos[b.i] = down ? { x: o.q + shift, y: o.p, cap: o.cap } : { x: o.p, y: o.q + shift, cap: o.cap };
  });
  return { k, pos, used: hi - lo, room: to - from };
}

// The swarm at the largest scale (px per mm) that fits. The room it needs grows a little faster
// than its scale, so a few corrected guesses get there.
export function fitSwarm(bees, frame, max) {
  let k = Math.min(max, .0067 * Math.sqrt((frame.end - frame.start) * (frame.to - frame.from))), best = null;
  for (let n = 0; n < 4; n++) {
    const s = swarm(bees, k, frame);
    if (s.used <= s.room && (!best || k > best.k)) best = s;
    if (best && (best.k >= max || best.used > best.room * .93)) return best;
    k = Math.min(max, k * Math.min(1.5, (s.room / s.used) ** .55) * .99);
  }
  while (!best) { k *= .9; const s = swarm(bees, k, frame); if (s.used <= s.room || k < .3) best = s; }
  return best;
}

// One group gathered in a loose oval inside a box { x, y, w, h }, biggest bees in the middle.
// fits is false if any bee ends up outside the box.
export function cluster(bees, k, box) {
  const placed = [], pos = [], cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const stretch = Math.sqrt(Math.max(.3, Math.min(3.4, box.w / box.h))), golden = 2.399963;
  let over = 0, top = Infinity, bottom = -Infinity;
  // Map of the ground already covered by bodies, in 2px squares, so most taken spots are ruled out at once
  const x0 = box.x - 40, y0 = box.y - 40, cols = Math.ceil((box.w + 80) / 2), rows = Math.ceil((box.h + 80) / 2), taken = new Uint8Array(cols * rows);
  const isTaken = (x, y) => { const c = (x - x0) / 2 | 0, r = (y - y0) / 2 | 0; return c >= 0 && r >= 0 && c < cols && r < rows && taken[r * cols + c]; };
  const cover = (x, y, cap) => {
    const s = cap.span;
    for (let r = Math.max(0, (y - s - y0) / 2 | 0); r < Math.min(rows, (y + s - y0) / 2); r++)
      for (let c = Math.max(0, (x - s - x0) / 2 | 0); c < Math.min(cols, (x + s - x0) / 2); c++)
        if (pointSeg(x0 + c * 2 + 1 - x, y0 + r * 2 + 1 - y, cap.ax, cap.ay, cap.bx, cap.by) < cap.radius - 1.5) taken[r * cols + c] = 1;
  };
  for (const bee of [...bees].sort((a, b) => b.mm - a.mm || a.i - b.i)) {
    const cap = capsule(bee, k, (noise(bee.i) - .5) * 1.5), step = Math.max(1.6, k * .8);
    const mx = (cap.ax + cap.bx) / 2, my = (cap.ay + cap.by) / 2, near = [...placed];
    for (let s = 0; ; s++) {
      const r = step * Math.sqrt(s), x = cx + Math.cos(s * golden) * r * stretch - mx, y = cy + Math.sin(s * golden) * r / stretch - my;
      if (isTaken(x, y) || isTaken(x + cap.ax, y + cap.ay) || isTaken(x + cap.bx, y + cap.by)) continue;
      if (blocked(near, o => { const dx = x - o.x, dy = y - o.y, m = o.cap.span + cap.span; return dx * dx + dy * dy < m * m && gap(o.cap, cap, dx, dy) < 0; })) continue;
      const l = Math.min(x + cap.ax, x + cap.bx) - cap.radius, t = Math.min(y + cap.ay, y + cap.by) - cap.radius;
      const rr = Math.max(x + cap.ax, x + cap.bx) + cap.radius, b = Math.max(y + cap.ay, y + cap.by) + cap.radius;
      const out = Math.max(box.x - l, box.y - t, rr - box.x - box.w, b - box.y - box.h);
      if (out > 0 && s < 6000) continue; // look for a spot inside the box first
      over = Math.max(over, out); top = Math.min(top, t); bottom = Math.max(bottom, b);
      placed.push(pos[bee.i] = { x, y, cap });
      cover(x, y, cap);
      break;
    }
  }
  return { pos, fits: over <= 0, top, bottom };
}
