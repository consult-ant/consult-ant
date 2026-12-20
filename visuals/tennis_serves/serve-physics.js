// Tennis serve flight model shared by the 2D and 3D views.
// Axes (metres): x runs down the court from the server's baseline, y points to the
// server's left, z is up. Forces: gravity, drag and Magnus lift (Cross & Lindsey's
// fit CL = 1 / (2 + v / (r·ω))). The bounce uses a friction-and-restitution impulse
// model, so spin changes the ball's speed, direction and spin as it leaves the court.

export const COURT = {
  length: 23.77,          // baseline to baseline
  net: 11.885,            // baseline to net
  serviceLine: 18.285,    // server's baseline to the far service line
  singlesHalf: 4.115,     // centre line to singles sideline
  doublesHalf: 5.485,
  netCentre: 0.914,
  netPost: 1.07,
  postHalf: 6.40,         // centre line to net post
};

const BALL = { m: 0.0577, r: 0.0335, alpha: 0.55 }; // alpha = I / (m r²) for a hollow felt ball
const RHO = 1.21, CD = 0.55, G = 9.81;
const AREA = Math.PI * BALL.r * BALL.r;
const K = 0.5 * RHO * AREA / BALL.m;

export const SURFACES = {
  grass: { label: 'Grass', mu: 0.55, e: 0.75 },
  hard:  { label: 'Hard',  mu: 0.62, e: 0.80 },
  clay:  { label: 'Clay',  mu: 0.78, e: 0.84 },
};

export const RPM = (2 * Math.PI) / 60;

export function netHeight(y) {
  const t = Math.min(Math.abs(y) / COURT.postHalf, 1);
  return COURT.netCentre + (COURT.netPost - COURT.netCentre) * t;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

function accel(v, w) {
  const s = len(v);
  const ws = len(w);
  const ax = -K * CD * s * v[0];
  const ay = -K * CD * s * v[1];
  let az = -K * CD * s * v[2] - G;
  let m = [0, 0, 0];
  if (ws > 0 && s > 0) {
    const cl = 1 / (2 + s / (BALL.r * ws));
    const c = cross(w, v);
    const cn = len(c);
    if (cn > 1e-9) {
      const f = K * cl * s * s / cn;
      m = [c[0] * f, c[1] * f, c[2] * f];
    }
  }
  return [ax + m[0], ay + m[1], az + m[2]];
}

// One RK4 step; spin is held constant in flight (it decays only a few percent in half a second).
function step(p, v, w, dt) {
  const a1 = accel(v, w);
  const v2 = v.map((c, i) => c + a1[i] * dt / 2);
  const a2 = accel(v2, w);
  const v3 = v.map((c, i) => c + a2[i] * dt / 2);
  const a3 = accel(v3, w);
  const v4 = v.map((c, i) => c + a3[i] * dt);
  const a4 = accel(v4, w);
  const np = p.map((c, i) => c + dt / 6 * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i]));
  const nv = v.map((c, i) => c + dt / 6 * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]));
  return [np, nv];
}

function bounce(v, w, surface) {
  const { mu, e } = surface;
  const r = BALL.r, a = BALL.alpha;
  const vzIn = Math.abs(v[2]);
  // velocity of the contact point (bottom of the ball)
  const u = [v[0] - r * w[1], v[1] + r * w[0]];
  const un = Math.hypot(u[0], u[1]);
  const factor = 1 + 1 / a;
  let J = [0, 0];
  let grips = false;
  if (un > 1e-9) {
    const need = un / factor;               // impulse that would leave the ball rolling
    const cap = mu * (1 + e) * vzIn;        // most that friction can give
    const mag = Math.min(need, cap);
    grips = need <= cap;
    J = [-u[0] / un * mag, -u[1] / un * mag];
  }
  const nv = [v[0] + J[0], v[1] + J[1], e * vzIn];
  const nw = [w[0] + J[1] / (a * r), w[1] - J[0] / (a * r), w[2]];
  return { v: nv, w: nw, grips };
}

// spin: { rpm, top, side, rifle } — axis weights. top>0 = topspin, side>0 = curves to the
// server's left (slice for a right-hander), rifle>0 = bottom of ball moves to the server's
// left, which throws the bounce to the right (kick for a right-hander).
export function spinVector(spin, hand = 1) {
  const n = Math.hypot(spin.top, spin.side, spin.rifle) || 1;
  const w = spin.rpm * RPM;
  // Mirroring y for a left-hander flips the x and z parts of the spin (it is an axial vector).
  return [hand * w * spin.rifle / n, w * spin.top / n, hand * w * spin.side / n];
}

export function simulate({ contact, speedKmh, elev, azim, spinW, surface, dt = 0.0015, xEnd = 25.2 }) {
  const s = speedKmh / 3.6;
  let p = contact.slice();
  let v = [s * Math.cos(elev) * Math.cos(azim), s * Math.cos(elev) * Math.sin(azim), s * Math.sin(elev)];
  let w = spinW.slice();
  const pts = [{ t: 0, p: p.slice(), v: v.slice(), w: w.slice() }];
  let t = 0, bounceInfo = null, netInfo = null, fault = null;
  for (let i = 0; i < 4000; i++) {
    const [np, nv] = step(p, v, w, dt);
    // net crossing
    if (!netInfo && p[0] < COURT.net && np[0] >= COURT.net) {
      const f = (COURT.net - p[0]) / (np[0] - p[0]);
      const y = p[1] + f * (np[1] - p[1]);
      const z = p[2] + f * (np[2] - p[2]);
      netInfo = { t: t + f * dt, y, z, clearance: z - netHeight(y) };
      if (netInfo.clearance < BALL.r) fault = 'net';
    }
    if (np[2] <= BALL.r && nv[2] < 0) {
      const f = (p[2] - BALL.r) / (p[2] - np[2]);
      const bp = p.map((c, k) => c + f * (np[k] - c));
      const bv = v.map((c, k) => c + f * (nv[k] - c));
      bp[2] = BALL.r;
      t += f * dt;
      if (!bounceInfo) {
        const out = bounce(bv, w, surface);
        bounceInfo = { t, p: bp.slice(), vIn: bv.slice(), vOut: out.v.slice(), wIn: w.slice(), wOut: out.w.slice(), grips: out.grips };
        pts.push({ t, p: bp.slice(), v: out.v.slice(), w: out.w.slice(), bounce: true });
        p = bp; v = out.v; w = out.w;
        continue;
      }
      pts.push({ t, p: bp, v: bv, w: w.slice() });
      break;
    }
    p = np; v = nv; t += dt;
    pts.push({ t, p: p.slice(), v: v.slice(), w: w.slice() });
    if (p[0] >= xEnd || t > 3) break;
  }
  return { pts, bounce: bounceInfo, net: netInfo, fault };
}

// Find the launch angles that land the ball on (tx, ty). Newton's method with a numerical Jacobian.
export function aim(opts, tx, ty) {
  let elev = opts.elev0 ?? Math.atan2(-opts.contact[2] * 0.6, tx - opts.contact[0]);
  let azim = Math.atan2(ty - opts.contact[1], tx - opts.contact[0]);
  const land = (e, a) => {
    const r = simulate({ ...opts, elev: e, azim: a, xEnd: 1e9 });
    if (!r.bounce) return [99, 0];
    return [r.bounce.p[0], r.bounce.p[1]];
  };
  for (let i = 0; i < 25; i++) {
    const [x, y] = land(elev, azim);
    const ex = tx - x, ey = ty - y;
    if (Math.hypot(ex, ey) < 0.01) break;
    const h = 1e-4;
    const [xe, ye] = land(elev + h, azim);
    const [xa, ya] = land(elev, azim + h);
    const j11 = (xe - x) / h, j12 = (xa - x) / h, j21 = (ye - y) / h, j22 = (ya - y) / h;
    const det = j11 * j22 - j12 * j21;
    if (Math.abs(det) < 1e-12) break;
    let de = (ex * j22 - j12 * ey) / det;
    let da = (j11 * ey - j21 * ex) / det;
    const cap = 0.05;
    de = Math.max(-cap, Math.min(cap, de));
    da = Math.max(-cap, Math.min(cap, da));
    elev += de; azim += da;
  }
  return { elev, azim };
}

// ---- Sampling and ball orientation (shared by both views) ----

export function stateAt(run, t) {
  const pts = run.pts;
  if (t <= 0) return pts[0];
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1];
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid].t <= t) lo = mid; else hi = mid; }
  const a = pts[lo], b = pts[hi];
  const f = (t - a.t) / ((b.t - a.t) || 1);
  return {
    t,
    p: a.p.map((c, i) => c + f * (b.p[i] - c)),
    v: a.v.map((c, i) => c + f * (b.v[i] - c)),
    w: a.w,
    afterBounce: run.bounce ? t >= run.bounce.t : false,
  };
}

// Quaternions as [w, x, y, z].
export function quatAxisAngle(axis, angle) {
  const n = Math.hypot(axis[0], axis[1], axis[2]);
  if (n < 1e-12 || angle === 0) return [1, 0, 0, 0];
  const s = Math.sin(angle / 2) / n;
  return [Math.cos(angle / 2), axis[0] * s, axis[1] * s, axis[2] * s];
}
export function quatMul(a, b) {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
  ];
}
export function quatRotate(q, v) {
  const [w, x, y, z] = q;
  const ix = w * v[0] + y * v[2] - z * v[1];
  const iy = w * v[1] + z * v[0] - x * v[2];
  const iz = w * v[2] + x * v[1] - y * v[0];
  const iw = -x * v[0] - y * v[1] - z * v[2];
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}

// Orientation after t seconds: spin about the launch axis until the bounce, then about the new axis.
export function orientationAt(run, t) {
  const w0 = run.pts[0].w;
  const b = run.bounce;
  if (!b || t < b.t) return quatAxisAngle(w0, Math.hypot(...w0) * Math.max(t, 0));
  const q1 = quatAxisAngle(w0, Math.hypot(...w0) * b.t);
  const q2 = quatAxisAngle(b.wOut, Math.hypot(...b.wOut) * (t - b.t));
  return quatMul(q2, q1);
}

// The tennis ball's seam: the classic two-lobed curve, pushed onto the unit sphere.
export function seamPoints(n = 160) {
  const a = 0.72, bb = 0.28, c = 2 * Math.sqrt(a * bb);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const p = [a * Math.cos(t) + bb * Math.cos(3 * t), a * Math.sin(t) - bb * Math.sin(3 * t), c * Math.sin(2 * t)];
    const l = Math.hypot(...p);
    out.push([p[0] / l, p[1] / l, p[2] / l]);
  }
  return out;
}

export function buildRun(serve, hand, surface, contactXY) {
  const contact = [contactXY.x, hand * contactXY.y, serve.contactH];
  const opts = { contact, speedKmh: serve.speedKmh, spinW: spinVector(serve.spin, hand), surface, elev0: serve.elev0 };
  const angles = aim(opts, serve.target[0], hand * serve.target[1]);
  const run = simulate({ ...opts, ...angles });
  run.angles = angles;
  run.hand = hand;
  // play on until the ball reaches the receiver, or half a second after the bounce
  run.tEnd = Math.min(run.pts[run.pts.length - 1].t, run.bounce ? run.bounce.t + 0.5 : Infinity);
  return run;
}
