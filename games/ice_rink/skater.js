// Draws the skater. The body is a set of joints in x (forwards), y (up) and z (the skater's right),
// posed by moves.js, turned about the upright axis by `yaw`, then drawn flat. Because clothes, hair
// and skates are built on the same turned joints, spins look right from every side.
//
// yaw 0 faces the right of the screen, -90 faces you, 180 faces left. A rising yaw turns
// anticlockwise seen from above, the way most skaters spin.

import { SKIN, EYES, STARTER, HAIRCOL, OUTFITS, SKATES, byId } from './catalogue.js';

const D = Math.PI / 180, { sin, cos, PI, hypot, max, min, abs, atan2 } = Math;
const INK = '#3a2136';                       // outline: a deep plum rather than black
const clamp = (v, a, b) => max(a, min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// f swings a limb forwards from hanging straight down, a swings it out to its own side.
const dir = (f, a, s) => [sin(f * D) * cos(a * D), -cos(f * D) * cos(a * D), s * sin(a * D)];

const shadeCache = new Map();
export function shade(hex, k) {              // k below 0 darkens, above 0 lightens
  const key = hex + k; let v = shadeCache.get(key); if (v) return v;
  const n = parseInt(hex.slice(1), 16), t = k < 0 ? [58, 33, 54] : [255, 252, 244], a = abs(k);
  v = '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c, i) => Math.round(lerp(c, t[i], a)).toString(16).padStart(2, '0')).join('');
  shadeCache.set(key, v); return v;
}

// ---------- skeleton ----------
export const BONES = { thigh: 45, shin: 43, upper: 27, fore: 25, r: 19.5 };
// pose: { lean, roll, arch, twist, hp, ht, aL, aR: [f,a,f2,a2], lL, lR: [f,a,f2,a2,point] }
export function skeleton(p) {
  const pitch = (v, th) => { const c = cos(th * D), s = sin(th * D); return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]]; };
  const roll = (v) => { const c = cos(p.roll * D), s = sin(p.roll * D); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
  const turn = (v, a) => { const c = cos(a * D), s = sin(a * D); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
  const J = {}, up = [0, 1, 0];
  J.hip = [0, 0, 0];
  J.u1 = roll(pitch(up, p.lean)); J.u2 = roll(pitch(up, p.lean + p.arch));
  J.waist = add(J.hip, J.u1, 18); J.chest = add(J.waist, J.u2, 17); J.neck = add(J.chest, J.u2, 13);
  const inTorso = (v) => roll(pitch(turn(v, p.twist), p.lean + p.arch));
  J.side = inTorso([0, 0, 1]); J.front = inTorso([1, 0, 0]);
  const headA = p.lean + p.arch + p.hp;
  J.hu = roll(pitch(up, headA)); J.hf = roll(pitch(turn([1, 0, 0], p.ht), headA)); J.hr = roll(pitch(turn([0, 0, 1], p.ht), headA));
  J.head = add(add(J.neck, J.u2, 6), J.hu, 20);
  for (const [k, s, a] of [['L', -1, p.aL], ['R', 1, p.aR]]) {
    J['s' + k] = add(add(J.neck, J.u2, -7.5), J.side, s * 11.6);
    J['e' + k] = add(J['s' + k], inTorso(dir(a[0], a[1], s)), BONES.upper);
    J['w' + k] = add(J['e' + k], inTorso(dir(a[2], a[3], s)), BONES.fore);
  }
  for (const [k, s, l] of [['L', -1, p.lL], ['R', 1, p.lR]]) {
    J['h' + k] = [0, -2, s * 5.2];
    J['k' + k] = add(J['h' + k], dir(l[0], l[1], s), BONES.thigh);
    const sd = dir(l[2], l[3], s);
    J['a' + k] = add(J['k' + k], sd, BONES.shin);
    // the foot: flat on the ice at 0, toes pointed along the shin at 1
    const fw = norm(cross(cross(sd, [1, 0.001, 0]), sd)), flat = norm([1, 0, s * 0.28]);
    const turned = norm(mixv(flat, [0.12, 0, s], p.out || 0)), pointed = norm(add([sd[0] * 0.8, sd[1] * 0.8, sd[2] * 0.8], fw, 0.6));
    const fd = norm(mixv(turned, pointed, l[4]));
    const sole = norm(add(sd, fd, -(sd[0] * fd[0] + sd[1] * fd[1] + sd[2] * fd[2])));
    J['f' + k] = { fd, sole, sd };
    J['b' + k] = add(add(J['a' + k], sole, 14), fd, 3);
  }
  return J;
}
const lowest = (J) => min(...['L', 'R'].map((k) => { const f = J['f' + k], a = J['a' + k]; return min(add(add(a, f.sole, 14), f.fd, 14)[1], add(add(a, f.sole, 14), f.fd, -6)[1]); }), J.hip[1] - 11);

// Gems are painted once per colour, then stamped: a dress has about sixty of them in every frame.
const GEM_EDGE = 1.3, gemPictures = {};
function gemPicture(c) {
  if (gemPictures[c]) return gemPictures[c];
  const pic = document.createElement('canvas'), n = 40, R = n / 2 / GEM_EDGE; pic.width = pic.height = n; const g = pic.getContext('2d'); g.translate(n / 2, n / 2);
  const cut = (k, col, from = 0) => { g.beginPath(); for (let i = from; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; g.lineTo(Math.cos(a) * R * k, Math.sin(a) * R * k); } g.closePath(); g.fillStyle = col; g.fill(); };
  cut(1.24, shade(c, -0.5)); cut(1, shade(c, -0.12)); cut(1, shade(c, 0.6), 3); cut(0.56, shade(c, 0.22)); g.fillStyle = '#fff'; g.beginPath(); g.arc(-R * 0.28, -R * 0.28, R * 0.24, 0, 7); g.fill();
  return (gemPictures[c] = pic);
}

// ---------- the drawing itself ----------
// o: { x, y (ice level), s (scale), yaw, flip, air, spin (turns a second), sway, mood, blink, t,
//      wind and lift (for loose hair and hems), tucked (1 while somersaulting),
//      only: 'outfit' for the clothes with nobody in them, or 'skates' for the boots }
export function drawSkater(ctx, look, pose, o) {
  const s = o.s || 1, yaw = (o.yaw || 0) * D, cy = cos(yaw), sy = sin(yaw), flip = (o.flip || 0) * D, t = o.t || 0;
  const J = skeleton(pose), ground = lerp(lowest(J), -92, o.tucked || 0), only = o.only, spin = o.spin || 0, sway = o.sway || 0;
  const outfit = byId(OUTFITS, look.outfit), top = outfit.top, starter = byId(STARTER, look.starter).c;
  const col = (c) => (c === 'starter' ? starter : c);
  const skin = byId(SKIN, look.skin).c, hairC = byId(HAIRCOL, look.hairCol).c, skate = byId(SKATES, look.skates);
  const extra = look.extra, headwear = look.head, paint = look.face;   // paint: glasses and face paint
  const fc = cos(flip), fs = sin(flip), mid = 14;   // somersaults turn about the waist
  // a joint, or any point in the body's own space, to [screen x, screen y, nearness]
  const P = (v) => {
    let x = v[0], y = v[1] - mid; const X = x * fc - y * fs, Y = x * fs + y * fc + mid;
    return [X * cy + v[2] * sy, -(Y - ground), -X * sy + v[2] * cy];
  };
  // a direction, without the move to the ground
  const V = (v) => { const X = v[0] * fc - v[1] * fs, Y = v[0] * fs + v[1] * fc; return [X * cy + v[2] * sy, -Y, -X * sy + v[2] * cy]; };

  ctx.save();
  ctx.translate(o.x, o.y - (o.air || 0) * s); ctx.scale(s, s);
  ctx.lineJoin = ctx.lineCap = 'round';
  const LW = 1.25;

  const path = (pts, close = true) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); if (close) ctx.closePath(); };
  const smooth = (pts) => {                  // a closed curve through the midpoints of pts
    ctx.beginPath(); const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const st = m(pts[n - 1], pts[0]); ctx.moveTo(st[0], st[1]);
    for (let i = 0; i < n; i++) { const e = m(pts[i], pts[(i + 1) % n]); ctx.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); }
    ctx.closePath();
  };
  const ink = (w = LW) => { ctx.lineWidth = w * 2; ctx.strokeStyle = INK; ctx.stroke(); };
  const fill = (c) => { ctx.fillStyle = c; ctx.fill(); };
  const ball = (p, r, c, line = true) => { ctx.beginPath(); ctx.arc(p[0], p[1], max(0.1, r), 0, 7); if (line) ink(); fill(c); };
  // the outline round two circles: one length of a limb
  const capsule = (a, ra, b, rb) => {
    const an = atan2(b[1] - a[1], b[0] - a[0]), d = hypot(b[0] - a[0], b[1] - a[1]);
    ctx.beginPath();
    if (d <= abs(ra - rb)) { const [c, r] = ra > rb ? [a, ra] : [b, rb]; ctx.arc(c[0], c[1], r, 0, 7); return; }
    const k = Math.acos(clamp((ra - rb) / d, -1, 1));
    ctx.arc(a[0], a[1], ra, an + k, an - k + 2 * PI); ctx.arc(b[0], b[1], rb, an - k, an + k); ctx.closePath();
  };
  // several lengths outlined together, then filled together, so no line crosses a joint
  const limb = (parts) => { for (const q of parts) { capsule(q[0], q[1], q[2], q[3]); ink(); } for (const q of parts) { capsule(q[0], q[1], q[2], q[3]); fill(q[4]); } };
  const at = (a, b, k) => mixv(a, b, k);

  // ---------- legs and skates ----------
  const legs = outfit.legs;
  function drawSkate(k, far) {
    const f = J['f' + k], a = J['a' + k], kn = J['k' + k], w = [0, 0, 1];
    const c = far ? shade(skate.c, -far) : skate.c;
    const heel = add(add(a, f.fd, -5), f.sole, 7), toe = add(add(a, f.fd, 13), f.sole, 7.5), cuff = at(a, kn, 0.34);
    const ph = P(heel), pt = P(toe), pa = P(a), pc = P(cuff);
    // steel first, then the boot over the top of it
    const b1 = P(add(add(a, f.fd, -8), f.sole, 14)), b2 = P(add(add(a, f.fd, 16), f.sole, 14)), b3 = P(add(add(a, f.fd, 19), f.sole, 10.5));
    if (skate.glow) { ctx.save(); ctx.shadowColor = skate.glow; ctx.shadowBlur = 12 * s; }
    ctx.beginPath(); ctx.moveTo(...b1); ctx.lineTo(...b2); ctx.lineTo(...b3); ctx.lineWidth = 4.4; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 2.2; ctx.strokeStyle = skate.blade; ctx.stroke();
    if (skate.glow) ctx.restore();
    for (const [q, d] of [[-3, 0], [9, 0]]) { const u = P(add(add(a, f.fd, q), f.sole, 9)), v = P(add(add(a, f.fd, q), f.sole, 14)); ctx.beginPath(); ctx.moveTo(...u); ctx.lineTo(...v); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = skate.blade; ctx.stroke(); }
    // sole
    capsule(P(add(heel, f.sole, 2.2)), 2.8, P(add(toe, f.sole, 1.6)), 2.6); ink(); fill(skate.sole);
    limb([[pc, 6, pa, 5.4, c], [pa, 5.4, ph, 4.6, c], [ph, 4.4, pt, 4, c], [pa, 5, pt, 3.6, c]]);
    if (skate.stripe) { const q = P(add(add(a, f.fd, -2), f.sole, 0)), r = P(add(add(a, f.fd, 5), f.sole, 6.5)); ctx.beginPath(); ctx.moveTo(...q); ctx.lineTo(...r); ctx.lineWidth = 2.6; ctx.strokeStyle = skate.stripe; ctx.stroke(); }
    if (skate.pat) {
      const spot = (u, g, h, side) => { const q = P(add(add(add(at(a, kn, u), f.fd, g), f.sole, h), w, side)); return q; };
      if (skate.pat === 'stripes') for (const [u, h] of [[0.27, 0], [0.13, 0], [0, 3]]) { const q = spot(u, -4, h, 0), r = spot(u, 1.5, h + 1.5, 0); ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(r[0], r[1]); ctx.lineWidth = 2; ctx.strokeStyle = skate.mark; ctx.stroke(); }
      else for (const [u, g, h, r] of [[0.25, -1.5, 0, 1.9], [0.09, 0.5, 0, 1.6], [0, -1.5, 5, 1.8], [0, 6, 6, 1.6]]) { const q = spot(u, g, h, 0); if (skate.pat === 'stars') star([q[0], q[1], 1], r * 1.5, skate.mark); else ball(q, r, skate.mark, false); }
    }
    // laces up the front, where they can be seen
    const front = V(f.fd), rows = [[0.27, 0], [0.13, 0], [0, 1], [0, 5]], rb = ['#e8505b', '#f3a83b', '#3fae73', '#4a86d8'];
    if (front[2] > -0.55) rows.forEach(([u, g], i) => {
      const m = add(add(at(a, kn, u), f.fd, 5 + g), f.sole, g ? g * 0.75 : 0), l = P(add(m, w, -2.6)), r = P(add(m, w, 2.6)), dx = r[0] - l[0];
      ctx.beginPath(); ctx.moveTo(l[0] - (abs(dx) < 2 ? 1.6 : 0), l[1]); ctx.lineTo(r[0] + (abs(dx) < 2 ? 1 : 0), r[1] + 0.6);
      ctx.lineWidth = 1.5; ctx.strokeStyle = skate.lace === 'rainbow' ? rb[i] : skate.lace; ctx.stroke();
    });
    if (skate.fluff) { const puff = []; for (let i = 0; i < 8; i++) puff.push(P(add(add(cuff, f.fd, cos(i * PI / 4) * 5), w, sin(i * PI / 4) * 5))); for (const q of puff) ball(q, 3.2, skate.fluff); for (const q of puff) ball(q, 3.2, skate.fluff, false); ball(P(cuff), 5, skate.fluff, false); }
  }
  function drawLeg(k, far) {
    const h = J['h' + k], kn = J['k' + k], a = J['a' + k], bare = legs.type !== 'trousers', shorts = legs.type === 'shorts';
    let c = legs.skin || shorts ? shade(skin, 0.06) : col(legs.c); if (far) c = shade(c, -far);
    const ph = P(h), pk = P(kn), pa = P(a);
    if (bare) {
      if (!only) { limb([[ph, 7.4, pk, 5.6, c], [pk, 5.7, pa, 4.4, c]]); if (shorts) { const q = P(at(a, kn, 0.72)); limb([[q, 5.9, q, 5.9, '#ffffff']]); limb([[P(at(a, kn, 0.63)), 5.9, pa, 4.9, far ? shade(legs.sock, -far) : legs.sock]]); } drawSkate(k, far); }
      if (shorts) { const cs = far ? shade(legs.c, -far) : legs.c, m = P(at(h, kn, 0.52)); limb([[ph, 8.2, m, 8, cs]]); ctx.beginPath(); ctx.moveTo(ph[0], ph[1] + 4); ctx.lineTo(m[0], m[1] + 6); ctx.lineWidth = 2.2; ctx.strokeStyle = legs.stripe; ctx.stroke(); }
    } else {
      if (!only) drawSkate(k, far);
      const hem = P(at(a, kn, legs.slim ? 0.2 : 0.02)), r = legs.slim ? 5.6 : 7.4;
      limb([[ph, 7.6, pk, 6.5, c], [pk, 6.5, hem, r, c]]);
      if (legs.stripe) { ctx.beginPath(); ctx.moveTo(ph[0], ph[1] + 6); ctx.lineTo(...pk); ctx.lineTo(...hem); ctx.lineWidth = 2.4; ctx.strokeStyle = legs.stripe; ctx.stroke(); }
    }
    if (extra === 'warmers' && !only) {     // chunky knitted bands from the calf to the boot
      const q = [0.78, 0.6, 0.42, 0.24, 0.08].map((u) => P(at(a, kn, u))), tint = (x) => (far ? shade(x, -far) : x);
      for (let i = 0; i < 4; i++) { capsule(q[i], 6.9 + i * 0.35, q[i + 1], 7.2 + i * 0.35); ink(); } for (let i = 0; i < 4; i++) { capsule(q[i], 6.9 + i * 0.35, q[i + 1], 7.2 + i * 0.35); fill(tint(['#ff7fa8', '#ffe08a', '#6fd0c4', '#ff7fa8'][i])); }
    }
  }

  // ---------- arms ----------
  function drawArm(k, far) {
    const S = P(J['s' + k]), E = P(J['e' + k]), W = P(J['w' + k]), tc = col(top.sleeveC || top.c);
    const c = shade(skin, far ? -0.12 : 0), cl = far ? shade(tc, -0.14) : tc;
    const hand = P(add(J['w' + k], norm(add(J['w' + k], J['e' + k], -1)), 6)), glove = extra === 'gloves';
    if (!only) { if (glove) { limb([[W, 4, hand, 4.8, far ? '#c43f63' : '#e0527a']]); } else limb([[W, 3, hand, 3.7, c]]); }
    if (top.sleeve === 'long') { limb([[S, 6.2, E, 4.9, cl], [E, 4.9, W, 4.2, cl]]); if (top.trim) limb([[P(at(J['w' + k], J['e' + k], 0.09)), 4.3, P(at(J['w' + k], J['e' + k], 0.03)), 4.3, far ? shade(top.trim, -0.14) : top.trim]]); }
    else {
      if (!only) limb([[S, 5.2, E, 4.1, c], [E, 4.1, W, 3.1, c]]);
      if (top.sleeve === 'short') { const m = P(at(J['s' + k], J['e' + k], 0.45)); limb([[S, 6.4, m, 6, cl]]); ball(m, 0.1, cl, false); }
    }
    if (top.stripe) { ctx.beginPath(); ctx.moveTo(...S); ctx.lineTo(...E); ctx.lineTo(...W); ctx.lineWidth = 2; ctx.strokeStyle = far ? shade(top.stripe, -0.14) : top.stripe; ctx.stroke(); }
    if (glove && !only) { const q = P(at(J['w' + k], J['e' + k], 0.16)); limb([[q, 5, W, 5, '#fff3ea']]); }
  }

  // ---------- body ----------
  const LV = [[J.hip, -4, 10.4, 8.8], [J.hip, 6, 10.2, 8.4], [J.waist, 0, 8.2, 6.8], [J.chest, 0, 10.8, 8.2], [J.neck, -5, 13.4, 6.8], [J.neck, 0.5, 6.4, 4.6]];
  const ax = (i) => (i < 3 ? J.u1 : J.u2);
  const centre = (i) => add(LV[i][0], ax(i), LV[i][1]);
  // a point on the surface of the body: level i (can be between two), angle round it from the front
  const surf = (i, az, out = 1) => {
    const a = Math.floor(min(i, 4.999)), k = i - a, f = i < 2.5 ? norm(add([1, 0, 0], J.u1, -J.u1[0])) : J.front, sd = i < 2.5 ? [0, 0, 1] : J.side;
    const c = mixv(centre(a), centre(a + 1), k), zr = lerp(LV[a][2], LV[a + 1][2], k), xr = lerp(LV[a][3], LV[a + 1][3], k);
    const q = P(add(add(c, f, cos(az * D) * xr * out), sd, sin(az * D) * zr * out)), n = V(add([f[0] * cos(az * D), f[1] * cos(az * D), f[2] * cos(az * D)], sd, sin(az * D)));
    return [q[0], q[1], n[2]];
  };
  function torso() {
    const c = col(top.c), L = [], R = [], n = 13;
    for (let i = 0; i <= n; i++) {
      const lv = (i / n) * 5; let lo = null, hi = null;
      const a = P(centre(max(0, Math.floor(lv) - (lv > 4.99 ? 1 : 0)))), b = P(centre(min(5, Math.floor(lv) + 1)));
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = hypot(dx, dy); if (l < 1) { dx = 0; dy = -1; } else { dx /= l; dy /= l; }
      for (let q = 0; q < 24; q++) { const s0 = surf(lv, q * 15), d = -s0[0] * dy + s0[1] * dx; if (!lo || d < lo[2]) lo = [s0[0], s0[1], d]; if (!hi || d > hi[2]) hi = [s0[0], s0[1], d]; }
      L.push(lo); R.push(hi);
    }
    const pts = L.concat(R.reverse());
    smooth(pts); ink();
    let paint = c;
    if (top.c2) { const a = P(J.neck), b = P(J.hip); paint = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); paint.addColorStop(0, c); paint.addColorStop(1, col(top.c2)); }
    smooth(pts); fill(paint);
    ctx.save(); smooth(pts); ctx.clip();
    // a soft shadow down the side away from the light

    ctx.globalAlpha = 0.13; ctx.beginPath(); [0, 1, 2, 3, 4, 5].forEach((i) => { const q = P(centre(i)); ctx[i ? 'lineTo' : 'moveTo'](q[0] - 10, q[1]); }); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke(); ctx.globalAlpha = 1;

    details();
    ctx.restore();
  }
  const seen = (p) => p[2] > 0.08;
  // a line round the body at one level
  const ring = (lv, w, c, from = -180, to = 180) => { ctx.beginPath(); let on = false; for (let a = from; a <= to; a += 12) { const p = surf(lv, a); if (seen(p)) { ctx[on ? 'lineTo' : 'moveTo'](p[0], p[1]); on = true; } else on = false; } ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  const line = (pts, w, c) => { ctx.beginPath(); let on = false; for (const q of pts) { const p = surf(q[0], q[1]); if (p[2] > -0.05) { ctx[on ? 'lineTo' : 'moveTo'](p[0], p[1]); on = true; } else on = false; } ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); };
  const patch = (pts, c) => { const q = pts.map((a) => surf(a[0], a[1])); if (q.reduce((m, p) => m + p[2], 0) / q.length < 0.05) return; path(q); fill(c); };
  function star(p, r, c, n = 5, inner = 0.45) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * 2 * PI - PI / 2, q = i % 2 ? r * inner : r; ctx.lineTo(p[0] + cos(a) * q * max(0.25, p[2]), p[1] + sin(a) * q); } ctx.closePath(); fill(c); }
  function flake(p, r, c) { ctx.lineWidth = 0.9; ctx.strokeStyle = c; ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = (i * PI) / 3, x = cos(a) * r * p[2], y = sin(a) * r; ctx.moveTo(p[0] - x, p[1] - y); ctx.lineTo(p[0] + x, p[1] + y); } ctx.stroke(); }
  // a cut gem, with a glint that comes and goes
  function gem(p, r, c, n) {
    if (p[2] < 0.12) return; const h = r * 1.25 * GEM_EDGE, w = h * max(0.4, min(1, p[2])); ctx.drawImage(gemPicture(c), p[0] - w, p[1] - h, w * 2, h * 2);
    const g = o.calm ? (n % 4 ? 0 : 0.6) : max(0, sin((o.t || 0) * 2.4 + n * 2.3)) ** 5; if (g < 0.12) return;
    const q = r * (0.6 + 2.9 * g), k = q * 0.14, x = p[0] - w * 0.2, y = p[1] - h * 0.2;
    ctx.beginPath(); ctx.moveTo(x, y - q); ctx.lineTo(x + k, y - k); ctx.lineTo(x + q, y); ctx.lineTo(x + k, y + k); ctx.lineTo(x, y + q); ctx.lineTo(x - k, y + k); ctx.lineTo(x - q, y); ctx.lineTo(x - k, y - k); ctx.closePath(); fill('#fff');
  }
  const gems = outfit.gems, jewel = (n) => gems[n % gems.length];
  function bodiceGems() {
    if (!gems) return; let n = 0; const vee = top.neck === 'vee';
    for (const a of [-54, -36, -18, 0, 18, 36, 54]) gem(surf(vee ? 3.32 + abs(a) * 0.026 : 3.86 + abs(a) * 0.012, a), a ? 1.5 : 2.5, jewel(n), n++);
    for (const [l, a, r] of [[3.1, 0, 1.9], [2.5, 0, 1.6], [2.75, 26, 1.9], [2.75, -26, 1.9], [2.05, 17, 1.5], [2.05, -17, 1.5], [3.2, 52, 1.6], [3.2, -52, 1.6], [2.2, 58, 1.7], [2.2, -58, 1.7], [2.7, 95, 1.7], [2.7, -95, 1.7], [3.7, 180, 2.4], [3.1, 158, 1.8], [3.1, 202, 1.8], [2.4, 180, 2], [2.1, 142, 1.6], [2.1, 218, 1.6], [3.6, 135, 1.6], [3.6, 225, 1.6]]) gem(surf(l, a), r, jewel(n), n++);
  }
  function details() {
    const m = top.mark, d = top.detail;
    if (d === 'bands') { ring(1.1, 5, m); ring(2.5, 5, m); ring(3.6, 5, m); }
    if (d === 'belly') { patch([[0, -45], [1, -42], [2, -42], [3, -38], [4, -26], [4, 26], [3, 38], [2, 42], [1, 42], [0, 45]], m); if (!top.plain) for (const l of [0.8, 1.8, 2.7, 3.5]) ring(l, 1.1, shade(m, -0.28), -44, 44); }
    if (d === 'feathers') for (let l = 0.6; l < 4; l += 0.62) for (let a = -180; a < 180; a += 30) { const p = surf(l, a + (Math.round(l / 0.62) % 2) * 15); if (seen(p)) { ctx.beginPath(); ctx.arc(p[0], p[1], 3.4, 0.2, PI - 0.2); ctx.lineWidth = 1; ctx.strokeStyle = m; ctx.stroke(); } }
    if (d === 'flakes') for (const [l, a, r] of [[3.2, 28, 3.4], [2.3, -22, 2.6], [1.2, 24, 3], [3.6, -50, 2.2], [3, 160, 3.6], [1.8, 200, 3], [2, 80, 2.8], [2.6, -90, 2.8]]) { const p = surf(l, a); if (seen(p)) flake(p, r, m); }
    if (d === 'stars') for (const [l, a, r] of [[3.4, 40, 2.6], [2.4, 30, 1.8], [1.4, 44, 2.4], [3.1, -46, 2], [1.2, -40, 2.2], [3.2, 170, 3], [2, 200, 2.2], [1.3, 150, 2.4], [2.6, 95, 2], [2.4, -95, 2.2]]) { const p = surf(l, a); if (seen(p)) star(p, r, m); }
    if (d === 'seeds') for (let l = 0.7; l < 4; l += 0.75) for (let a = -180; a < 180; a += 36) { const p = surf(l, a + (Math.round(l / 0.75) % 2) * 18); if (seen(p)) { ctx.beginPath(); ctx.ellipse(p[0], p[1], 1 * p[2], 1.7, 0, 0, 7); fill(m); } }
    if (d === 'scales') for (let l = 3.7; l > 0; l -= 0.5) for (let a = -180; a < 180; a += 26) { const p = surf(l, a + (Math.round(l / 0.5) % 2) * 13); if (seen(p)) { ctx.beginPath(); ctx.arc(p[0], p[1], 3.5, 0, PI); ctx.lineWidth = 1.2; ctx.strokeStyle = m; ctx.globalAlpha = 0.75; ctx.stroke(); ctx.globalAlpha = 1; } }
    if (d === 'pocket') { patch([[0.3, -46], [1.5, -34], [1.5, 34], [0.3, 46]], shade(col(top.c), -0.14)); const p = surf(3.05, 0); if (seen(p)) { const w = p[2]; ctx.beginPath(); ctx.moveTo(p[0], p[1] + 4.6); ctx.bezierCurveTo(p[0] - 8 * w, p[1] - 1, p[0] - 4 * w, p[1] - 6, p[0], p[1] - 2); ctx.bezierCurveTo(p[0] + 4 * w, p[1] - 6, p[0] + 8 * w, p[1] - 1, p[0], p[1] + 4.6); fill(m); } }
    if (d === 'kit') { for (const a of [-72, -36, 36, 72, 108, 252]) line([[0, a], [1, a], [2, a], [3, a], [4, a]], 2.6, m); for (const [a, size] of [[180, 15], [0, 0]]) { const p = surf(2.7, a); if (size && p[2] > 0.25) { ctx.save(); ctx.translate(p[0], p[1]); const dn = V(J.u2); ctx.rotate(atan2(dn[0], -dn[1])); ctx.scale(p[2], 1); ctx.font = '800 15px Grandstander, "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = m; ctx.fillText('10', 0, 0); ctx.restore(); } } const b = surf(3.3, 26); if (seen(b)) star(b, 3, '#ffd23f'); }
    if (d === 'bolt') { const p = surf(2.9, 0); if (p[2] > 0.1) { const w = p[2]; ball([p[0], p[1]], 0.1, m, false); ctx.beginPath(); ctx.ellipse(p[0], p[1], 8 * w, 8, 0, 0, 7); fill('#ffffff'); path([[2, -7], [-5, 1.4], [-0.6, 1.4], [-2.4, 7.2], [5, -1.8], [0.6, -1.8]].map(([x, y]) => [p[0] + x * w, p[1] + y])); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke(); fill('#ffb81f'); } ring(0.7, 4, m); }
    if (top.shirt) patch([[2, -3], [3.2, -20], [4.6, -40], [5, 0], [4.6, 40], [3.2, 20], [2, 3]], top.shirt);
    if (d === 'studs') { line([[0.3, 0], [2, 0]], 1.4, m); for (const a of [-1, 1]) for (const l of [2.7, 3.3, 3.9]) { const p = surf(l, a * (14 + (l - 2) * 13)); if (seen(p)) ball(p, 1.1, m, false); } ring(0.4, 3.4, '#1f1b26'); const b = surf(0.4, 0); if (seen(b)) ball(b, 2.4, m, false); }
    if (d === 'waistcoat') { for (const l of [0.7, 1.4]) { const p = surf(l, 0); if (seen(p)) ball(p, 1.2, m, false); } }
    if (d === 'zip') line([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]], 1.6, top.trim);
    if (d === 'badge') { const p = surf(3.3, 30); if (seen(p)) { ball(p, 3.4, m, false); star(p, 2.6, '#fff'); } ring(1.2, 3.2, top.trim); patch([[2, -20], [2.7, -20], [2.7, 20], [2, 20]], '#8b98ad'); const a = surf(2.35, -9), b = surf(2.35, 9); if (seen(a)) ball(a, 1.4, '#e8505b', false); if (seen(b)) ball(b, 1.4, '#5cc9a0', false); }
    if (top.sash) line([[4.6, -50], [3.6, -28], [2.6, 0], [1.6, 26], [0.6, 50]], 4, top.sash);
    // necklines: skin showing, or a trim or collar
    if (!only) {
      if (top.neck === 'scoop') patch([[5, -90], [4.6, -50], [4.05, -22], [3.95, 0], [4.05, 22], [4.6, 50], [5, 90]], skin);
      if (top.neck === 'vee') patch([[5, -90], [4.7, -48], [3.4, 0], [4.7, 48], [5, 90]], skin);
    }
    if (top.neck === 'scoop') line([[4.7, -60], [4.55, -46], [4.05, -22], [3.95, 0], [4.05, 22], [4.55, 46], [4.7, 60]], 1.7, top.trim);
    if (top.neck === 'vee') line([[4.8, -54], [3.4, 0], [4.8, 54]], 1.7, top.trim);
    bodiceGems();
  }
  function spikes() {
    if (!top.spikes) return;
    for (const l of [0.6, 1.5, 2.4, 3.3, 4.2]) { const a = surf(l - 0.35, 180), b = surf(l + 0.35, 180), c = surf(l, 180, 1.95); path([a, c, b]); ink(); fill(top.spikes); }
  }
  function leaves() {                         // a collar of pointed leaves
    if (top.detail === 'waistcoat') { const p = surf(4.5, 0, 1.15); if (p[2] > -0.1) { for (const d of [-1, 1]) { const w = d * 7 * max(0.35, p[2]); path([[p[0], p[1]], [p[0] + w, p[1] - 3.6], [p[0] + w, p[1] + 3.6]]); ink(0.7); fill('#b8323c'); } ball(p, 1.9, '#8d232d'); } }
    if (top.leaves) for (let a = -180; a < 180; a += 36) { const q = [surf(4.75, a - 17, 1.1), surf(3.75, a, 1.16), surf(4.75, a + 17, 1.1)]; if (q[1][2] > 0) { path(q); ink(0.6); fill(top.leaves); } }
  }
  function hood() {                           // a hood lying down the back
    if (!top.hood) return; const c = P(add(add(J.neck, J.front, -7), J.u2, -1)), w = 6 + 7 * abs(V(J.side)[0]);
    ctx.beginPath(); ctx.ellipse(c[0], c[1], w, 8.5, 0, 0, 7); ink(); fill(top.hood); ctx.beginPath(); ctx.ellipse(c[0], c[1] - 3, w * 0.66, 3.6, 0, 0, PI); ctx.lineWidth = 1.2; ctx.strokeStyle = shade(top.hood, -0.35); ctx.stroke();
  }
  // a cape hangs from the shoulders: two panels, folded down the middle, thrown out by speed and spins
  const capeC = extra === 'cape' ? '#6a3fa0' : top.cape;
  function cape() {
    if (!capeC) return;
    const back = [-J.front[0], -J.front[1], -J.front[2]], spread = clamp(abs(spin) / 2, 0, 1), N = 8, L = [], M = [], Rr = [];
    const down = norm(add(add(add([-fs, -fc, 0], back, 0.3 + spread * 0.9), [1, 0, 0], -(o.wind || 0) * 1.1), [0, 1, 0], (o.lift || 0) * 0.55));
    for (let i = 0; i <= N; i++) {
      const u = i / N, c = add(add(add(J.neck, J.u2, -4), back, 6 + sin(u * PI) * 2), down, u * 60), w = lerp(10.5, 21 + spread * 9, u) + (i ? sin(t * 5 + i) * 0.7 : 0), put = (v) => { const q = P(v); q[1] = min(q[1], -2); return q; };
      L.push(put(add(add(c, J.side, -w), back, -u * 3))); M.push(put(add(c, back, 5 * u + sin(t * 6 + i * 0.9) * u * 1.6))); Rr.push(put(add(add(c, J.side, w), back, -u * 3)));
    }
    const inside = V(J.front)[2] > 0, tone = (k) => shade(capeC, inside ? k - 0.24 : k), a = L.concat([...M].reverse()), b = M.concat([...Rr].reverse());
    path(a); ink(); path(b); ink(); path(a); fill(tone(-0.12)); path(b); fill(tone(-0.02));
    if (extra === 'cape' && !inside) for (const [i, k, r] of [[2, 0.5, 2.4], [4, 0.3, 3], [5, 0.7, 2.2], [7, 0.45, 3.2]]) for (const S2 of [L, Rr]) { const q = mixv([...M[i]], S2[i], k); star([q[0], q[1], clamp(abs(S2[i][0] - M[i][0]) / 14, 0.3, 1)], r, '#f3c74e'); }
  }
  function neck() {
    if (top.neck === 'high') { limb([[P(add(J.neck, J.u2, -3)), 6.6, P(add(J.neck, J.u2, 3.5)), 5.4, col(top.c)]]); const a = P(add(J.neck, J.u2, 4)); limb([[a, 5.2, a, 5.2, top.trim]]); }
    if (!only) limb([[P(add(J.neck, J.u2, top.neck === 'high' ? 4 : 0)), 4.6, P(add(J.neck, J.hu, 8)), 4.6, shade(skin, -0.1)]]);
    if (top.neck === 'collar') {
      const c = top.detail === 'studs' ? shade(col(top.c), 0.14) : top.trim;
      for (const a of [-1, 1]) { const q = [[5, a * 100], [4.75, a * 60], [4.05, a * 18], [5, a * 8]].map((v) => surf(v[0], v[1], 1.12)); if (q[2][2] > -0.1) { path(q); ink(0.7); fill(c); } }
    }
  }
  function skirt(front) {
    const k = outfit.skirt; if (!k) return;
    const c = col(k.c), c2 = col(k.c2), sp = clamp(abs(spin) / 2.2, 0, 1), lift = clamp((o.lift || 0), -1, 1);
    const axis = norm(mixv([-J.u1[0], -J.u1[1], -J.u1[2]], [0, -1, 0], 0.35)), a1 = norm(cross(axis, [0, 0, 1])), a2 = [0, 0, 1], f1 = a1[0] < 0 ? [-a1[0], -a1[1], -a1[2]] : a1;
    const start = add(J.hip, J.u1, 9), N = 30;
    const layer = (len, flare, cc, scal, rmul, jewels) => {
      const quads = [];
      const pt = (i, end) => {
        const a = (i / N) * 2 * PI, wob = sin(a * 3 + t * 5) * (1 - sp) * 0.8 + sway * -cos(a) * 1.5;
        const edge = k.style === 'petal' ? abs(sin(a * 5)) * 3.6 : k.style === 'tutu' ? (i % 2) * 1.6 : k.style === 'flame' ? [0, 5, 9, 4, 1][i % 5] : 0;
        const l = end ? (len + edge * scal) * (1 - sp * 0.42) - lift * 5 : 0, r = end ? (8.6 + flare * (0.55 + sp * 0.75) + wob + max(0, lift) * 5) * rmul : 1;
        const q = add(start, axis, l);
        return end ? P(add(add(q, f1, cos(a) * r * 0.94), a2, sin(a) * r)) : P(add(add(q, f1, cos(a) * 8.6), a2, sin(a) * 9.8));
      };
      for (let i = 0; i < N; i++) { const q = [pt(i, 0), pt(i, 1), pt(i + 1, 1), pt(i + 1, 0)], z = (q[1][2] + q[2][2]) / 2 - P(add(start, axis, len))[2]; if (front ? z >= 0 : z < 0) quads.push([z, q, i]); }
      quads.sort((a, b) => a[0] - b[0]);
      for (const [, q] of quads) { path(q); ink(); }
      for (const [, q, i] of quads) { const base = front ? cc : shade(cc, -0.22), cf = i % 3 === 0 ? shade(base, -0.1) : base; path(q); fill(cf); ctx.lineWidth = 0.7; ctx.strokeStyle = cf; ctx.stroke(); }
      if (jewels && k.style === 'tartan') for (const [, q, i] of quads) {
        const seg = (p, r, w, c3) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(r[0], r[1]); ctx.lineWidth = w; ctx.strokeStyle = c3; ctx.stroke(); };
        for (const u of [0.38, 0.76]) seg(mixv(q[0], q[1], u), mixv(q[3], q[2], u), 3, k.line); if (i % 3 === 0) seg(q[0], q[1], 2.2, k.line);
        for (const u of [0.56, 0.93]) seg(mixv(q[0], q[1], u), mixv(q[3], q[2], u), 1, k.line2); if (i % 3 === 1) seg(q[0], q[1], 0.9, k.line2);
      }
      // gems sewn down the panels, biggest at the hem
      if (jewels && front && gems) for (const [, q, i] of quads) for (const [k, r, every, off] of [[0.84, 2.3, 2, 0], [0.5, 1.7, 4, 1]]) if (i % every === off) {
        const a = mixv(q[0], q[1], k), b = mixv(q[3], q[2], k), wide = hypot(b[0] - a[0], b[1] - a[1]) / 3.6; gem([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, min(1, wide)], r, jewel(i + off), i + off * 7);
      }
    };
    if (k.style === 'tutu') { layer(k.len + 2, k.flare * 0.86, c2, 1, 1); layer(k.len - 2, k.flare, c, 1, 1, true); }
    else { layer(k.len + 2.6, k.flare, c2, 1, 0.98); layer(k.len, k.flare, c, 1, 1, true); }
    if (!front && !only) ball(P(J.hip), 9.6, shade(c, -0.26));
    if (front) { ring(1.15, 2.6, k.style === 'tutu' ? c2 : shade(c, -0.16)); if (gems) for (let i = 0; i < 16; i++) gem(surf(1.15, i * 22.5), i % 8 ? 1.5 : 2.6, jewel(i), i + 3); }
  }

  // ---------- head and hair: everything sits on a ball that turns with the skull ----------
  const R = BONES.r, H = P(J.head), hu = V(J.hu), hf = V(J.hf), hr = V(J.hr), upLen = hypot(hu[0], hu[1]), tilt = upLen > 0.12 ? atan2(hu[0], -hu[1]) : 0;
  const ct = cos(-tilt), st = sin(-tilt), loc = (v) => [v[0] * ct - v[1] * st, v[0] * st + v[1] * ct, v[2]];
  const lu = loc(hu), lf = loc(hf), lr = loc(hr);
  const warp = (x, y, k = 1) => { const n = clamp(y, 0, 1.2); return [x * R * k * (1 - 0.2 * upLen * n * n), y * R * k * (1 + 0.06 * upLen)]; };
  // az: round from the nose towards the skater's right, el: up from the middle of the ear
  const on = (az, el, k = 1) => { const a = az * D, e = el * D, c = cos(e); const v = [0, 1, 2].map((i) => lf[i] * cos(a) * c + lr[i] * sin(a) * c + lu[i] * sin(e)); return [...warp(v[0], v[1], k), v[2]]; };
  const headSpace = (fn) => { ctx.save(); ctx.translate(H[0], H[1]); ctx.rotate(tilt); fn(); ctx.restore(); };
  const disc = (k) => { ctx.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 2 * PI, p = warp(cos(a), sin(a), k); ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); } ctx.closePath(); };
  // Everything on the ball above a boundary: edge(az) gives its height at each angle.
  function above(edge, k, c, line = true) {
    const pts = []; for (let a = -180; a < 180; a += 4) { const e = edge(a); pts.push([...on(a, e, k), a]); }
    const n = pts.length; let best = null;
    if (pts.every((p) => p[2] > 0)) { path(pts); if (line) ink(); fill(c); return; }
    for (let i = 0; i < n; i++) if (pts[i][2] > 0 && pts[(i + n - 1) % n][2] <= 0) { const run = []; let j = i; while (pts[j % n][2] > 0 && run.length < n) { run.push(pts[j % n]); j++; } if (!best || run.length > best.length) best = run; }
    if (!best) { if (lu[2] > 0) { disc(k); if (line) ink(); fill(c); } return; }
    const ang = (p) => atan2(p[1], p[0]), A = ang(best[best.length - 1]), B = ang(best[0]);
    // close the shape round the rim, going over the top
    let sweep = ((B - A) % (2 * PI) + 2 * PI) % (2 * PI); const mid1 = A + sweep / 2; if (sin(mid1) > 0 && sweep < PI * 1.9 || sin(mid1) > 0.3) sweep -= 2 * PI;
    const rim = []; for (let i = 0; i <= 30; i++) { const a = A + (sweep * i) / 30; rim.push(warp(cos(a), sin(a), k)); }
    path(best.concat(rim)); if (line) ink(); fill(c);
  }
  const hatOn = headwear === 'bobble' || headwear === 'tophat', style = look.hair;
  const jag = (az, n, d) => abs(sin((az * n * D) / 2)) * d;
  // the edge of the hair for each style: a height above which there is hair
  // read off a list of [angle from the nose, height]
  const along = (list) => (az) => { const a = abs(az); for (let i = 1; i < list.length; i++) if (a <= list[i][0]) return lerp(list[i - 1][1], list[i][1], (a - list[i - 1][0]) / (list[i][0] - list[i - 1][0])); return list[list.length - 1][1]; };
  const updo = along([[0, 42], [58, 34], [68, 8], [78, 4], [84, 18], [106, 16], [126, -20], [146, -36], [180, -37]]);
  const crop = along([[0, 30], [58, 28], [66, -2], [78, -4], [84, 14], [106, 12], [122, -26], [142, -44], [180, -45]]);
  const long = (h) => along([[0, h], [46, h - 3], [54, 4], [72, -30], [90, -62], [104, -88], [180, -88]]);
  const centre2 = along([[0, 48], [58, 24], [66, 2], [78, 0], [84, 14], [106, 10], [126, -22], [146, -36], [180, -37]]);
  const curly = along([[0, 31], [54, 26], [62, 2], [82, -12], [98, -60], [112, -88], [180, -88]]);
  const bobbed = long(19), waved = long(38);
  const EDGE = {
    tousled: (a) => crop(a) - (abs(a) < 58 ? jag(a + 20, 9, 13) - a * 0.06 : 0),
    spiky: (a) => crop(a) + 3 - (abs(a) < 58 ? jag(a, 12, 8) : 0),
    ponytail: (a) => updo(a) - (abs(a) < 58 ? abs(a - 16) * 0.12 : 0),
    bun: updo, puffs: updo, spacebuns: updo, mohawk: (a) => crop(a) + (abs(a) < 58 ? 4 : 0), braid: (a) => updo(a) - (abs(a) < 58 ? abs(a + 14) * 0.12 : 0), locs: (a) => waved(a) - 6, plaits: centre2, bob: bobbed,
    waves: (a) => waved(a) - (abs(a) < 46 ? abs(a + 18) * 0.3 : 0),
    curls: (a) => curly(a) - (abs(a) < 56 ? jag(a, 14, 6) : 0),
  };
  const hairDark = shade(hairC, -0.2), hairLight = shade(hairC, 0.22);
  // hair that hangs: from a point on the skull, falling, and thrown outwards by a spin
  const droop = clamp(abs(spin) / 2, 0, 1);
  function strand(az, el, len, w0, w1, opt = {}) {
    const a = az * D, e = el * D, out = add(add([J.hf[0] * cos(a), J.hf[1] * cos(a), J.hf[2] * cos(a)], J.hr, sin(a)), J.hu, 0);
    const n = add([out[0] * cos(e), out[1] * cos(e), out[2] * cos(e)], J.hu, sin(e)), root = add(J.head, n, R * (opt.k || 0.98));
    const down = [0, -cos(flip), 0]; down[0] = -sin(flip);
    const fall = norm(add(add(add(down, out, (opt.out || 0.12) + droop * 2.4), [1, 0, 0], -(o.wind || 0) * 0.7), [0, 1, 0], (o.lift || 0) * 0.7));
    const pts = [root]; let d = norm(mixv(n, fall, opt.stiff || 0.55)); const N = 9;
    for (let i = 1; i <= N; i++) { d = norm(mixv(d, fall, 0.35)); const w = sin(t * 4 + i * 0.7 + az) * 0.35 * (1 - droop); pts.push(add(add(pts[i - 1], d, len / N), J.hr, w)); }
    const q = pts.map(P); q.z = V(n)[2]; q.w = (i) => lerp(w0, w1, i / N); q.pts = pts; return q;
  }
  function ribbon(q, c, wide = 0, wave = 0, line = true) {
    const L = [], Rr = [], n = q.length;
    for (let i = 0; i < n; i++) {
      const a = q[max(0, i - 1)], b = q[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = q.w(i) + wide * abs(hr[0]) * (1 - i / n * 0.25) + (wave ? sin(i * 1.9) * wave : 0);
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; L.push([q[i][0] + nx * w, q[i][1] + ny * w]); Rr.push([q[i][0] - nx * w, q[i][1] - ny * w]);
    }
    smooth(L.concat(Rr.reverse())); if (line) ink(); fill(c);
  }
    const drape = (q, wide, wave) => {   // a curtain of hair: joined to the head without a seam when seen from behind
    const seen = q.z > 0; ribbon(q, seen ? hairC : hairDark, wide, wave);
    if (seen) { headSpace(() => above(EDGE[style], 1.07, hairC, false)); ribbon(q, hairC, wide, wave, false); }
  };
  const loose = [];     // hanging pieces, each drawn behind or in front of the head
  if (!only) {
    if (style === 'ponytail') loose.push([strand(180, hatOn ? -10 : 26, 42, 5, 2, { out: 0.25 }), (q) => { ribbon(q, hairC); const m = q[1]; ball(m, 3.4, starter); }]);
    if (style === 'plaits') for (const s2 of [-1, 1]) loose.push([strand(s2 * 112, -34, 40, 5, 3, { out: 0.18 }), (q) => { for (let i = 1; i < q.length; i++) ball(q[i], q.w(i), i % 2 ? hairC : shade(hairC, -0.07)); const e = q[q.length - 1]; ball(e, 3, starter); }]);
    if (style === 'spacebuns') for (const s2 of [-1, 1]) loose.push([strand(s2 * 96, hatOn ? -14 : 50, 1, 8, 8, { k: 1.34 }), (q) => { const c = q[0]; ball(c, 8.6, hairC); ctx.lineWidth = 1.2; ctx.strokeStyle = hairDark; for (const r of [5.4, 2.4]) { ctx.beginPath(); ctx.arc(c[0], c[1], r, 0.4, 4.4); ctx.stroke(); } }]);
    if (style === 'braid') loose.push([strand(180, hatOn ? -16 : 14, 62, 6.4, 3.6, { out: 0.14 }), (q) => { for (const pass of [0, 1]) for (let i = 0; i < q.length; i++) for (const d of [-1, 1]) { const p = [q[i][0] + d * q.w(i) * 0.42, q[i][1] + (d > 0 ? 2.4 : 0)]; if (pass) ball(p, q.w(i) * 0.78, d > 0 ? hairC : shade(hairC, -0.1), false); else { ctx.beginPath(); ctx.arc(p[0], p[1], q.w(i) * 0.78, 0, 7); ink(); } } const e = q[q.length - 1]; ball([e[0], e[1] + 3], 3.2, starter); }]);
    if (style === 'locs') for (const az of [180, 158, -158, 136, -136, 116, -116, 98, -98]) loose.push([strand(az, -12, abs(az) < 100 ? 30 : 36, 3.2, 2.7, { out: 0.06, k: 0.94 }), (q) => { ribbon(q, abs(az) % 4 ? hairC : shade(hairC, 0.08)); const e = q[q.length - 1]; ball(e, 2.7, '#f0b32c'); }]);
    if (style === 'waves') loose.push([strand(180, -5, 52, 6, 5, { out: 0.02, k: 0.8 }), (q) => drape(q, 13, 1.4)]);
    if (style === 'bob') loose.push([strand(180, -10, 22, 7, 8, { out: 0.02, k: 0.6 }), (q) => drape(q, 12, 0)]);
    if (style === 'bun' ) { const n = strand(180, hatOn ? -20 : 52, 1, 8, 8, { k: 1.28 }); loose.push([n, (q) => { ball(q[0], 8.6, hairC); ctx.beginPath(); ctx.arc(q[0][0], q[0][1], 5, 0.4, 3.6); ctx.lineWidth = 1.2; ctx.strokeStyle = hairDark; ctx.stroke(); }]); }
    if (style === 'puffs') for (const s2 of [-1, 1]) loose.push([strand(s2 * 118, hatOn ? -12 : 40, 1, 12, 12, { k: 1.38 }), (q) => cloud(q[0], 11.5, 9)]);
  }
  function cloud(c0, r, n) { for (const pass of [0, 1]) { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI; ctx.beginPath(); ctx.arc(c0[0] + cos(a) * r * 0.72, c0[1] + sin(a) * r * 0.72, r * 0.42, 0, 7); if (pass) fill(hairC); else ink(); } ctx.beginPath(); ctx.arc(c0[0], c0[1], r * 0.86, 0, 7); fill(hairC); } ctx.lineWidth = 1; ctx.strokeStyle = hairDark; for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.5; ctx.beginPath(); ctx.arc(c0[0] + cos(a) * r * 0.42, c0[1] + sin(a) * r * 0.42, r * 0.2, a, a + 3.6); ctx.stroke(); } }

  function face() {
    const vis = (p, m = 0.12) => p[2] > m, mood = o.mood || 'smile', blink = o.blink || mood === 'joy';
    const eyeC = byId(EYES, look.eyes).c;
    if (paint === 'starface') { const p = on(25, -3, 0.97); if (vis(p, 0.15)) { star(p, 11.5, '#c98a1b', 5, 0.52); star(p, 10.4, '#ffd04a', 5, 0.52); } for (const [a, e, r] of [[46, -26, 2.4], [36, -36, 1.7], [-30, 30, 1.8], [-42, -26, 2.2]]) { const q = on(a, e, 0.98); if (vis(q, 0.2)) star(q, r * 1.2, '#ff8fc0', 4, 0.35); } }
    if (paint === 'freckles') for (const s2 of [-1, 1]) for (const [a, e] of [[12, -16], [20, -20], [28, -15], [35, -21], [19, -12]]) { const q = on(s2 * a, e, 0.98); if (vis(q, 0.2)) { ctx.beginPath(); ctx.arc(q[0], q[1], 0.95, 0, 7); fill(shade(skin, -0.42)); } }
    for (const s2 of [-1, 1]) {
      const c = on(s2 * 38, -25, 0.96); if (vis(c, 0.2)) { ctx.globalAlpha = 0.32; ctx.beginPath(); ctx.ellipse(c[0], c[1], 3.6 * c[2], 2.4, 0, 0, 7); fill('#e2566a'); ctx.globalAlpha = 1; }
      const e = on(s2 * 25, -3, 0.95), w = clamp(e[2], 0, 1);
      if (vis(e, 0.18)) {
        const up = mood === 'oops' ? 1.12 : 1;
        if (blink) { ctx.beginPath(); ctx.moveTo(e[0] - 3.4 * w, e[1] + 0.6); ctx.quadraticCurveTo(e[0], e[1] - (mood === 'joy' ? 3.6 : -2.4), e[0] + 3.4 * w, e[1] + 0.6); ctx.lineWidth = 1.7; ctx.strokeStyle = INK; ctx.stroke(); }
        else {
          ctx.beginPath(); ctx.ellipse(e[0], e[1], 3.5 * w, 4.5 * up, 0, 0, 7); fill('#fffdf8');
          const look1 = lf[0] * 0.5 * w; ctx.save(); ctx.clip();
          ctx.beginPath(); ctx.ellipse(e[0] + look1, e[1] + 0.3, 2.7 * w, 3.4, 0, 0, 7); fill(eyeC);
          ctx.beginPath(); ctx.ellipse(e[0] + look1, e[1] + 0.4, 1.5 * w, 2.1, 0, 0, 7); fill('#241624');
          ctx.beginPath(); ctx.arc(e[0] + look1 + 0.9 * w, e[1] - 1.2, 0.95, 0, 7); fill('#fff'); ctx.restore();
          ctx.beginPath(); ctx.ellipse(e[0], e[1], 3.6 * w, 4.6 * up, 0, PI * 1.08, PI * 1.92); ctx.lineWidth = 1.7; ctx.strokeStyle = INK; ctx.stroke();
          const od = Math.sign(on(s2 * 34, -3)[0] - e[0]) || s2; ctx.beginPath(); ctx.moveTo(e[0] + od * 3.3 * w, e[1] - 1.8); ctx.lineTo(e[0] + od * 4.9 * w, e[1] - 3.2); ctx.lineWidth = 1.2; ctx.stroke();
        }
        const lift = mood === 'oops' ? 5 : mood === 'focus' ? -2 : 0, b1 = on(s2 * 15, 17 + lift + (mood === 'focus' ? -3 : mood === 'oops' ? 4 : 0), 0.97), b2 = on(s2 * 26, 21 + lift, 0.97), b3 = on(s2 * 37, 16 + lift, 0.97);
        ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.quadraticCurveTo(b2[0], b2[1], b3[0], b3[1]); ctx.lineWidth = 1.6; ctx.strokeStyle = shade(hairC, hairC === '#2b2430' ? 0.1 : -0.35); ctx.stroke();
      }
    }
    const n1 = on(0, -8, 1), n2 = on(0, -17, 1.09); if (vis(n2, -0.2)) { ctx.beginPath(); if (n2[2] < 0.45) { const s3 = on(0, -22, 0.95); path([n1, n2, s3]); fill(skin); ctx.beginPath(); ctx.moveTo(n1[0], n1[1]); ctx.lineTo(n2[0], n2[1]); ctx.lineTo(s3[0], s3[1]); ctx.lineWidth = LW; ctx.strokeStyle = INK; ctx.stroke(); } else { ctx.arc(n2[0] - lf[0], n2[1], 1.5, 0.2, PI - 0.2); ctx.lineWidth = 1.2; ctx.strokeStyle = shade(skin, -0.38); ctx.stroke(); } }
    const m1 = on(-16, -35, 0.96), m3 = on(16, -35, 0.96), mc = on(0, -38, 0.97), m2 = mixv(mixv(m1, m3, 0.5), on(0, -49, 0.97), clamp(mc[2] * 1.5 - 0.1, 0, 1));
    if (vis(mc, 0.05)) {
      const a = m1[2] > 0.12 ? m1 : mc, b = m3[2] > 0.12 ? m3 : mc, open = 2 + 3.5 * clamp(mc[2] * 1.4, 0, 1);
      if (mood === 'oops') { ctx.beginPath(); ctx.ellipse(mc[0], mc[1], 2.5 * clamp(mc[2], 0.4, 1), 3, 0, 0, 7); fill('#7a2338'); }
      else if (mood === 'open' || mood === 'joy') { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m2[0], m2[1] + open, b[0], b[1]); ctx.closePath(); ctx.lineWidth = 1.4; ctx.strokeStyle = INK; ctx.stroke(); fill('#7a2338'); ctx.save(); ctx.clip(); ctx.fillStyle = '#fff'; ctx.fillRect(min(a[0], b[0]), min(a[1], b[1]) - 0.6, abs(a[0] - b[0]), 2); ctx.beginPath(); ctx.arc(mc[0], mc[1] + 4.4, 2.8, 0, 7); fill('#ef7d8c'); ctx.restore(); }
      else { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m2[0], m2[1] + (mood === 'focus' ? -3 : 1.5), b[0], b[1]); ctx.lineWidth = 1.6; ctx.strokeStyle = '#7a2338'; ctx.stroke(); }
    }
    if (paint === 'whiskers') {
      const n = on(0, -16, 1.08); if (vis(n, 0.1)) { ctx.beginPath(); ctx.ellipse(n[0], n[1], 2.9 * max(0.5, n[2]), 2.2, 0, 0, 7); ink(0.6); fill('#f4789a'); }
      ctx.lineWidth = 1.5; ctx.strokeStyle = shade(skin, skin === '#5d3626' || skin === '#8a5434' ? 0.75 : -0.72); for (const s2 of [-1, 1]) for (const d of [-1, 0, 1]) { const p = on(s2 * 28, -23 - d * 3, 0.98), q = on(s2 * 58, -22 - d * 9, 1); if (vis(p, 0.05) && vis(q, -0.1)) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); } }
    }
    if (paint === 'shades') {
      ctx.strokeStyle = '#231a2c'; const a = on(-12, 3, 1.05), b = on(12, 3, 1.05); if (a[2] > 0 && b[2] > 0) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineWidth = 2.4; ctx.stroke(); }
      for (const s2 of [-1, 1]) {
        const p = on(s2 * 42, 2, 1.03), q = on(s2 * 88, 0, 1.03); if (p[2] > 0) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineWidth = 2.4; ctx.stroke(); }
        const e = on(s2 * 25, -2, 1.03), w = 7.4 * clamp(e[2] + 0.1, 0.2, 1); if (e[2] > 0.05) { ctx.beginPath(); ctx.moveTo(e[0] - w, e[1] - 5); ctx.lineTo(e[0] + w, e[1] - 5); ctx.quadraticCurveTo(e[0] + w * 1.05, e[1] + 6.4, e[0], e[1] + 6.4); ctx.quadraticCurveTo(e[0] - w * 1.05, e[1] + 6.4, e[0] - w, e[1] - 5); ctx.closePath(); fill('#2b2136'); ctx.lineWidth = 1.6; ctx.stroke(); ctx.beginPath(); ctx.moveTo(e[0] - w * 0.55, e[1] + 1); ctx.lineTo(e[0] - w * 0.05, e[1] - 3); ctx.lineWidth = 1.6; ctx.save(); ctx.strokeStyle = '#b9a8e8'; ctx.stroke(); ctx.restore(); }
      }
    }
    if (paint === 'glasses') { ctx.lineWidth = 1.7; ctx.strokeStyle = '#7b3f9c'; for (const s2 of [-1, 1]) { const e = on(s2 * 25, -3, 1.03); if (e[2] > 0.1) { ctx.beginPath(); ctx.ellipse(e[0], e[1], 6.4 * clamp(e[2] + 0.1, 0.25, 1), 6.4, 0, 0, 7); ctx.fillStyle = 'rgba(225,243,255,.28)'; ctx.fill(); ctx.stroke(); } const p = on(s2 * 45, -1, 1.03), q = on(s2 * 88, 0, 1.03); if (p[2] > 0) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); } } const a = on(-9, 0, 1.05), b = on(9, 0, 1.05); if (a[2] > 0 && b[2] > 0) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
  }
  function ears() {
    if (['bob', 'waves', 'curls', 'locs'].includes(style) || headwear === 'muffs') return;
    for (const s2 of [-1, 1]) { const e = on(s2 * 92, -8, 1.0); if (e[2] > -0.35) { ctx.beginPath(); ctx.ellipse(e[0], e[1], 3 + 1.2 * max(0, e[2]), 4.6, 0, 0, 7); if (e[2] < 0.5) ink(); fill(skin); ctx.beginPath(); ctx.arc(e[0], e[1], 2, -1.4, 1.6); ctx.lineWidth = 1; ctx.strokeStyle = shade(skin, -0.3); ctx.stroke(); } }
  }
  function hats() {
    const vis = (p, m = 0.05) => p[2] > m, big = style === 'curls' ? 1.2 : 1;
    if (headwear === 'bobble') {
      const c = '#3f7fc4', edge = (a) => (abs(a) < 80 ? 24 : lerp(24, -4, (abs(a) - 80) / 100));
      const pom = on(0, 90, 1.5 * big);
      if (lu[2] < 0.75) { ball(pom, 6.6, '#fff6e6'); }
      above(edge, 1.17 * big, c);
      ctx.lineWidth = 1.2; ctx.strokeStyle = shade(c, 0.4); for (let a = -180; a < 180; a += 24) { const p = on(a, edge(a) + 20, 1.15 * big), q = on(a, 66, 1.15 * big); if (vis(p, 0.1)) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); } }
      for (const w of [8.4, 6]) { ctx.beginPath(); let onp = false; for (let a = -180; a <= 180; a += 6) { const p = on(a, edge(a) + 4, 1.19 * big); if (p[2] > -0.02) { ctx[onp ? 'lineTo' : 'moveTo'](p[0], p[1]); onp = true; } else onp = false; } ctx.lineWidth = w; ctx.strokeStyle = w > 7 ? INK : '#fff6e6'; ctx.stroke(); }
    }
    if (headwear === 'muffs') {
      ctx.beginPath(); for (let a = 0; a <= 180; a += 10) { const e = a <= 90 ? a : 180 - a, p = on(a <= 90 ? 90 : -90, e, 1.16 * big); ctx[a ? 'lineTo' : 'moveTo'](p[0], p[1]); }
      ctx.lineWidth = 4.6; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 2.6; ctx.strokeStyle = '#fff3ea'; ctx.stroke();
      for (const s2 of [-1, 1]) { const p = on(s2 * 92, -6, 1.08 * big); if (p[2] > -0.5) { ball(p, 6.8, '#f07fae'); ball([p[0] - 1.4, p[1] - 1.6], 2.6, '#f9b3cf', false); } }
    }
    if (headwear === 'cat') for (const s2 of [-1, 1]) { const a = on(s2 * 90, 30, 1.06 * big), b = on(s2 * 88, 76, 1.06 * big), c = on(s2 * 86, 56, 1.62 * big), d = on(s2 * 58, 52, 1.06 * big), e = on(s2 * 124, 52, 1.06 * big); path([a, c, b]); ink(); path([d, c, e]); ink(); path([a, c, b]); fill('#4b3f52'); path([d, c, e]); fill('#4b3f52'); const f = mixv(a, b, 0.5), g = (p) => mixv(f, p, 0.55); if (lf[2] > 0.1) { path([g(a), g(c), g(b)]); fill('#f4a0b8'); } }
    if (headwear === 'bow') {
      const p = on(18, 74, 1.17 * big), w = 15 * max(0.45, abs(lr[0]) * 0.6 + 0.4), c = '#e5447f';
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(p[0] + d * w * 0.6, p[1] - 13, p[0] + d * w, p[1] - 8); ctx.quadraticCurveTo(p[0] + d * w * 1.2, p[1] + 1, p[0] + d * w * 0.95, p[1] + 7); ctx.quadraticCurveTo(p[0] + d * w * 0.5, p[1] + 7, p[0], p[1]); ctx.closePath(); ink(); fill(c); ctx.beginPath(); ctx.moveTo(p[0] + d * 3, p[1] - 0.6); ctx.lineTo(p[0] + d * w * 0.62, p[1] - 3.4); ctx.moveTo(p[0] + d * 3, p[1] + 1); ctx.lineTo(p[0] + d * w * 0.6, p[1] + 2.4); ctx.lineWidth = 1.2; ctx.strokeStyle = shade(c, -0.35); ctx.stroke(); }
      ball(p, 3.8, shade(c, 0.2));
    }
    if (headwear === 'tophat') {
      const c = '#352a45', b = on(0, 90, 0.86 * big), tp = on(0, 90, 2.02 * big), z = abs(lu[2]), over = lu[2] > 0.12;
      const brim = () => { ctx.beginPath(); ctx.ellipse(b[0], b[1], 22 * big, 22 * z * big + 3, 0, 0, 7); ink(); fill(shade(c, -0.15)); };
      const tube = (k1, k2) => { const p = mixv(b, tp, k1), q = mixv(b, tp, k2), r1 = lerp(13.4, 15.4, k1) * big, r2 = lerp(13.4, 15.4, k2) * big; ctx.beginPath(); ctx.moveTo(p[0] - r1, p[1]); ctx.lineTo(q[0] - r2, q[1]); ctx.ellipse(q[0], q[1], r2, r2 * z + 0.6, 0, PI, 0); ctx.lineTo(p[0] + r1, p[1]); ctx.ellipse(p[0], p[1], r1, r1 * z + 0.6, 0, 0, PI); ctx.closePath(); };
      if (!over) { tube(0, 1); ink(); fill(c); tube(0.08, 0.34); fill('#e5447f'); brim(); } else { brim(); tube(0, 1); ink(); fill(c); tube(0.08, 0.34); fill('#e5447f'); ctx.beginPath(); ctx.ellipse(tp[0], tp[1], 15.4 * big, 15.4 * z * big + 0.6, 0, 0, 7); ink(0.6); fill(shade(c, 0.12)); }
    }
    if (headwear === 'unicorn') {
      ctx.beginPath(); let up = false; for (let a = -100; a <= 100; a += 8) { const p = on(a, 56 - abs(a) * 0.3, 1.1 * big); if (p[2] > -0.05) { ctx[up ? 'lineTo' : 'moveTo'](p[0], p[1]); up = true; } else up = false; } ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 2.8; ctx.strokeStyle = '#f6a5c8'; ctx.stroke();
      for (const s2 of [-1, 1]) { const q = [on(s2 * 46, 48, 1.06 * big), on(s2 * 58, 62, 1.5 * big), on(s2 * 96, 54, 1.06 * big)]; const q2 = [on(s2 * 72, 36, 1.06 * big), q[1], on(s2 * 72, 72, 1.06 * big)]; path(q); ink(); path(q2); ink(); path(q); fill('#fffaf4'); path(q2); fill('#fffaf4'); }
      const tip = on(0, 66, 2.15 * big), l = on(-22, 58, 1.08 * big), r = on(22, 58, 1.08 * big), fr = on(0, 48, 1.08 * big), bk = on(0, 76, 1.08 * big), sides = [[l, tip, r], [fr, tip, bk]];
      for (const q of sides) { path(q); ink(); } for (const q of sides) { path(q); fill('#ffe9b8'); }
      const [e1, e2] = hypot(l[0] - r[0], l[1] - r[1]) > hypot(fr[0] - bk[0], fr[1] - bk[1]) ? [l, r] : [fr, bk]; ctx.lineWidth = 1.4; ctx.strokeStyle = '#e59a4e'; for (const k of [0.15, 0.38, 0.6]) { const a = mixv(e1, tip, k), b = mixv(e2, tip, k + 0.12); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    }
    if (headwear === 'flowers') for (let i = 0; i < 12; i++) { const p = on(i * 30, 36 - 8 * cos(i * 30 * D) * -1, 1.1 * big); if (p[2] > -0.12) { const c = ['#f26d85', '#fffaf0', '#f3b93f'][i % 3]; const lf1 = on(i * 30 + 15, 34 + 8 * cos(i * 30 * D), 1.1 * big); if (lf1[2] > 0) ball(lf1, 2.4, '#4d9a5a'); for (const pass of [0, 1]) for (let j = 0; j < 5; j++) { const a = (j / 5) * 2 * PI; ctx.beginPath(); ctx.arc(p[0] + cos(a) * 2.5, p[1] + sin(a) * 2.5, 2.1, 0, 7); if (pass) fill(c); else ink(0.8); } ball(p, 1.5, c === '#f3b93f' ? '#a8552a' : '#f3b93f', false); } }
    if (headwear === 'tiara') {
      const c = '#f2c14b', base = [], tips = []; for (let a = -76; a <= 76; a += 4) { const p = on(a, 44 - abs(a) * 0.12, 1.1 * big), spike = Math.pow(abs(cos((a * 7.1 * D) / 2)), 2) * (26 - abs(a) * 0.2), q = on(a, 47 - abs(a) * 0.12 + spike, 1.16 * big + spike * 0.005); if (p[2] > 0) { base.push(p); tips.push(q); } }
      if (base.length > 3) { path(base.concat(tips.reverse())); ink(); fill(c); for (const a of [-50, 0, 50]) { const p = on(a, 52 - abs(a) * 0.1, 1.13 * big); if (p[2] > 0) ball(p, a ? 1.5 : 2.2, a ? '#ff8fb0' : '#7fd3f0', false); } }
    }
  }
  function hairOver() {
    const edge = EDGE[style] || EDGE.tousled, k = style === 'curls' ? 1.12 : 1.07;
    if (style === 'spiky' && !hatOn) {
      const cones = [[0, 50], [52, 54], [-52, 54], [0, 88], [108, 52], [-108, 52], [180, 62], [146, 26], [-146, 26], [180, 14]].map(([a, e]) => { const tp = on(a, e + 8, 1.5); const w = 24 / max(0.45, cos(e * D)); return [[on(a - w, e, 1), tp, on(a + w, e, 1)], [on(a, e - 24, 1), tp, on(a, e + 24, 1)]]; }).flat();
      for (const c of cones) { path(c); ink(); } for (const c of cones) { path(c); fill(hairC); }
    }
    if (style === 'mohawk' && !hatOn) {       // a crest of spikes from the brow to the nape
      const fins = [[0, 60], [0, 74], [0, 88], [180, 78], [180, 62], [180, 44], [180, 26], [180, 8]].map(([a, e]) => { const tp = on(a, e + (a ? -4 : 6), 1.72 - (a && e < 40 ? 0.22 : 0)); return [[on(a, e - 13, 1), tp, on(a, e + 13, 1)], [on(a - 13 / max(0.3, cos(e * D)), e, 1), tp, on(a + 13 / max(0.3, cos(e * D)), e, 1)]]; }).flat();
      above(edge, k, '#' + [1, 3, 5].map((i) => Math.round(lerp(parseInt(skin.slice(i, i + 2), 16), parseInt(hairC.slice(i, i + 2), 16), 0.55)).toString(16).padStart(2, '0')).join('')); for (const c of fins) { path(c); ink(); } for (const c of fins) { path(c); fill(hairC); }
    }
    if (style === 'tousled' && !hatOn) for (const [a, e, l] of [[10, 62, 1.3], [-50, 66, 1.27], [70, 66, 1.3], [160, 60, 1.28], [-150, 58, 1.26]]) { const b1 = on(a - 34, e - 12, 1), b2 = on(a + 34, e - 4, 1), tp = on(a + 22, e + 2, l); path([b1, tp, b2]); ink(); fill(hairC); }
    if (style === 'curls') { above(edge, 1.04, hairDark, false); above((a) => edge(a) + 4, k, hairC, false); }
    else if (style !== 'mohawk' || hatOn) above(edge, k, hairC);
    if (style === 'spiky' && !hatOn) { ctx.lineWidth = 1.1; ctx.strokeStyle = hairDark; for (const [a, e] of [[28, 44], [-28, 44], [0, 58], [90, 48], [-90, 48], [180, 34], [150, 60], [-150, 60]]) { const b1 = on(a - 9, e, 1.06), b2 = on(a + 9, e, 1.06), tp = on(a, e + 15, 1.12); if (tp[2] > 0.1) { ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(tp[0], tp[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke(); } } }
    // a shine across the crown, and a parting where there is one
    if (style === 'mohawk' && !hatOn) return; ctx.beginPath(); let onp = false; for (let a = -60; a <= 60; a += 6) { const p = on(a, 62 - abs(a) * 0.12, k); if (p[2] > 0.1) { ctx[onp ? 'lineTo' : 'moveTo'](p[0], p[1]); onp = true; } } ctx.lineWidth = 2.4; ctx.strokeStyle = hairLight; ctx.globalAlpha = 0.7; ctx.stroke(); ctx.globalAlpha = 1;
    if (style === 'bob') for (const a of [-34, -12, 12, 34]) { const p = on(a, 24, k), q = on(a, 40, k); if (p[2] > 0.1) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineWidth = 1; ctx.strokeStyle = hairDark; ctx.stroke(); } }
    if (style === 'plaits' || style === 'puffs' || style === 'spacebuns') { ctx.beginPath(); let q0 = false; for (let e = 44; e <= 130; e += 8) { const p = e <= 90 ? on(0, e, k) : on(180, 180 - e, k); if (p[2] > 0) { ctx[q0 ? 'lineTo' : 'moveTo'](p[0], p[1]); q0 = true; } } ctx.lineWidth = 1.1; ctx.strokeStyle = hairDark; ctx.stroke(); }
    if (style === 'curls') { ctx.lineWidth = 1.1; ctx.strokeStyle = hairDark; for (let a = -170; a < 180; a += 34) for (const e of [36, 60]) { const p = on(a + e, e + 6, k); if (p[2] > 0.15 && e > edge(a + e > 180 ? a + e - 360 : a + e)) { ctx.beginPath(); ctx.arc(p[0], p[1], 2.6, a, a + 4); ctx.stroke(); } } }
  }
  function headAll() {
    if (style === 'curls') { const c = on(180, 28, 0.36); headSpace(() => { ctx.save(); ctx.translate(0, 0); cloud([c[0], c[1]], 28, 13); ctx.restore(); }); }
    for (const [q, fn] of loose) if (q.z <= 0) fn(q);
    headSpace(() => {
      disc(1); ink(); fill(skin); ears(); face();
      hairOver();
    });
    for (const [q, fn] of loose) if (q.z > 0) fn(q);
    headSpace(hats);
  }

  function wings() {
    const flap = 0.5 + 0.5 * sin(t * (o.air ? 26 : 5)) * (o.air ? 1 : 0.35), b = add(J.chest, J.front, -7);
    for (const s2 of [-1, 1]) for (const [ox, uy, len, w, c] of [[-0.55 - flap * 0.35, 0.75, 44, 15, '#bfe8f5'], [-0.6 - flap * 0.3, -0.45, 30, 11, '#e7cdf3']]) {
      const d = norm(add(add([J.front[0] * ox, J.front[1] * ox, J.front[2] * ox], J.side, s2), J.u2, uy)), pd = norm(cross(d, J.front)), pts = [];
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * 2 * PI, u = (1 - cos(a)) / 2, v = sin(a) * w * Math.pow(u, 0.6); pts.push(P(add(add(b, d, u * len), pd, v))); }
      ctx.globalAlpha = 0.88; smooth(pts); ink(0.8); fill(c); ctx.globalAlpha = 1; const m = P(add(b, d, len * 0.85)), r = P(b); ctx.beginPath(); ctx.moveTo(...r); ctx.lineTo(...m); ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
  }
  function scarf() {
    const c = ['#e0493f', '#fff3dc'], n = P(add(J.neck, J.u2, 1.5));
    const tail = (() => { const root = add(add(J.neck, J.side, -5), J.front, 4); const f = norm(add(add(add([0, -1, 0], [1, 0, 0], -0.25 - (o.wind || 0) * 1.6), J.side, -droop * 1.8), [0, 1, 0], (o.lift || 0) * 0.8)); const q = []; for (let i = 0; i <= 8; i++) q.push(P(add(add(root, f, i * 4.2), J.front, sin(t * 6 + i) * 0.8))); return q; })();
    for (let i = 0; i < 8; i++) { capsule(tail[i], 4, tail[i + 1], 4); ink(); } for (let i = 0; i < 8; i++) { capsule(tail[i], 4, tail[i + 1], 4); fill(c[(i >> 1) % 2]); }
    const a = atan2(V(J.u2)[0], -V(J.u2)[1]); ctx.save(); ctx.translate(n[0], n[1]); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, 10, 5.6, 0, 0, 7); ink(); fill(c[0]); ctx.save(); ctx.clip(); ctx.fillStyle = c[1]; for (const x of [-8, -1, 6]) ctx.fillRect(x, -7, 3.4, 14); ctx.restore(); ctx.restore();
  }

  // ---------- in order, from the back ----------
  if (only === 'skates') { drawSkate('L', 0.1); drawSkate('R', 0); }
  else {
    const backToUs = V(J.front)[2] < 0;
    if (!backToUs) { cape(); if (extra === 'wings' && !only) wings(); hood(); }
    const armZ = (k) => (P(J['e' + k])[2] + P(J['w' + k])[2]) / 2 - P(J.chest)[2], behind = ['L', 'R'].filter((k) => armZ(k) < -5), infront = ['L', 'R'].filter((k) => armZ(k) >= -5).sort((a, b) => armZ(a) - armZ(b));
    const legZ = (k) => (P(J['k' + k])[2] * 2 + P(J['a' + k])[2]), order = legZ('L') < legZ('R') ? ['L', 'R'] : ['R', 'L'];
    behind.forEach((k) => drawArm(k, true));
    if (V(J.front)[2] > -0.35) spikes();
    skirt(false);
    const gap = Math.round(clamp((legZ(order[1]) - legZ(order[0])) / 36, 0, 1) * 7) * 0.02;   // the far leg is darker
    drawLeg(order[0], gap); drawLeg(order[1], 0);
    if (!only) { const high = V(J.u2)[2] < -0.3; if (high) headAll(); neck(); torso(); leaves(); if (V(J.front)[2] <= -0.35) spikes(); skirt(true); if (top.neck === 'collar') neck(); if (extra === 'scarf') scarf(); if (backToUs) { hood(); cape(); if (extra === 'wings') wings(); } if (!high) headAll(); }
    else { torso(); skirt(true); neck(); leaves(); }
    infront.forEach((k) => drawArm(k, false));
  }
  ctx.restore();
  return { J, P };
}

// Standing still with the arms a little out, for the shop previews.
export const STAND = { lean: 0, roll: 0, arch: 0, twist: 0, hp: 0, ht: 0, aL: [0, 14, 8, 12], aR: [0, 14, 8, 12], lL: [2, 4, -2, 3, 0], lR: [2, 4, -2, 3, 0] };
