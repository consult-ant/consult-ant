// How the queen flies, lands, walks and bumps into things, and the camera that follows her.
import * as THREE from 'three';
import { clamp, lerp, smooth, damp, angDiff, V3, vnoise, TAU } from './util.js';
import { U, swayAt } from './gfx.js';
import { groundAt, grassAt, inPond, POND, HALF, BBQ } from './world.js';

export const R = 0.62, STEP = 1 / 120, TOP = 150;
const tmpQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const f = V3(), up = V3(), want = V3(), air = V3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), tmp = V3(), sw = { x: 0, z: 0 };

export class Ant {
  constructor(world, ev) { this.W = world; this.C = world.C; this.ev = ev; this.pos = V3(); this.prev = V3(); this.vel = V3(); this.q = new THREE.Quaternion(); this.thermals = [{ x: BBQ.x, z: BBQ.z, r: 70, top: 900, up: 95 }, { x: 1690, z: -40, r: 230, top: 1100, up: 34 }, { x: 420, z: -120, r: 150, top: 1200, up: 30 }, { x: -640, z: -500, r: 150, top: 1000, up: 28 }]; this.pilot = false; this.place(V3(0, 20, 0), 0); }
  place(p, yaw = 0, landed = false) { this.pos.copy(p); this.prev.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.roll = 0; this.yawV = 0; this.speed = 0; this.q.setFromAxisAngle(AY, yaw); this.power = landed ? 0 : 0.5; this.sugar = this.sugar ?? 100; this.wet = 0; this.load = 0; this.spin = 0; this.state = landed ? 'land' : 'fly'; this.on = null; this.held = 0; this.air = 0; this.settle = false; this.target = null; this.grade = 0; this.stall = 0; this.frozen = false; this.t = 0; this.skim = 0; this.hurtT = 0; this.off = V3(); this.releaseNeeded = true; this.walk = 0; this.grace = 0.5; if (landed) this.snap(); }
  forward(o = f) { return o.set(0, 0, 1).applyQuaternion(this.q); }
  get height() { return this.pos.y - groundAt(this.pos.x, this.pos.z); }
  snap() { let best = null, bd = 9; for (const o of this.C.pads) { const w = this.C.padAt(o), d = Math.hypot(w.x - this.pos.x, w.z - this.pos.z); if (d < o.r && Math.abs(w.y - this.pos.y) < bd) { bd = Math.abs(w.y - this.pos.y); best = o; } } if (best) this.attach(best); else { this.on = null; this.pos.y = groundAt(this.pos.x, this.pos.z) + R; } }
  attach(o) { this.on = o; if (o.t === 3) { const w = this.C.padAt(o); this.off.set(this.pos.x - w.x, 0, this.pos.z - w.z); this.pos.y = w.y + R; } else if (o.t === 2 && o.moving) this.off.set(this.pos.x - o.x, 0, this.pos.z - o.z); }

  airAt(p, t, o) { // wind, gusts, warm air rising, and the soft wall round the garden
    const W = U.uWind.value, h = Math.max(0, p.y - groundAt(p.x, p.z)), lee = lerp(0.12, 1, smooth(8, 210, h)) * (1 + 0.8 * smooth(250, 900, h)), g = 0.55 + 0.9 * vnoise(p.x * 0.006 - t * 0.45, p.z * 0.006 + t * 0.2), indoors = this.indoor ? 0 : 1; o.set(W.x, 0, W.y).multiplyScalar(W.z * 24 * lee * g * indoors); o.y = (vnoise(p.x * 0.012 + t * 0.6, p.z * 0.012) - 0.5) * W.z * 16 * lee * indoors;
    let lift = 0; for (const T of this.thermals) { const d = Math.hypot(p.x - T.x, p.z - T.z); if (d < T.r * 1.4 && p.y < T.top) { const k = Math.exp(-Math.pow(d / (T.r * 0.7), 2)) * smooth(T.top, T.top * 0.8, p.y) * smooth(2, 30, h); lift += T.up * k * (this.thermalK ?? 1); } } o.y += lift; this.lift = lift;
    const ex = HALF.x + 40, ez = HALF.z + 40; o.x += (p.x > HALF.x - 10 ? -160 * smooth(HALF.x - 10, ex + 120, p.x) : p.x < -ex ? 160 * smooth(ex, ex + 160, -p.x) : 0); o.z += (p.z > ez ? -160 * smooth(ez, ez + 160, p.z) : p.z < -ez ? 160 * smooth(ez, ez + 160, -p.z) : 0); if (p.y > 1500) o.y -= 110 * smooth(1500, 1750, p.y); this.edge = Math.abs(p.x) > HALF.x + 60 || Math.abs(p.z) > HALF.z + 60; return o; }

  step(dt, I) {
    this.t += dt; this.prev.copy(this.pos); this.grace = Math.max(0, this.grace - dt); this.hurtT = Math.max(0, this.hurtT - dt); if (this.frozen) return; if (!I.action) this.releaseNeeded = false; const act = I.action && !this.releaseNeeded;
    if (I.throttle != null) this.power = damp(this.power, I.throttle, 8, dt); else this.power = clamp(this.power + I.up * 0.95 * dt, 0, 1);
    if (this.state === 'land') return this.stand(dt, I, act); if (this.state === 'water') return this.swim(dt, I, act);
    this.air += dt; let p = this.power; if (this.sugar <= 0) p = Math.min(p, 0.42); this.effort = p;
    this.sugar = clamp(this.sugar - (p < 0.1 ? 0.05 : 0.22 + 1.15 * p * p * p + this.load * 0.35 * p) * (this.thrift ?? 1) * dt, 0, 100);
    // steering
    const H = act && this.hold && this.state === 'fly' ? this.pos.distanceTo(this.hold) : 99; this.clinging = H < 22; this.settle = act && this.state === 'fly' && !this.clinging; if (this.clinging) this.effort = 0; let ix = I.x, iy = I.y; const sp = this.vel.length();
    if (this.state === 'tumble') { this.spin -= dt; this.roll += 13 * dt; this.pitch = Math.sin(this.t * 9) * 0.7; ix = iy = 0; p *= 0.35; if (this.spin <= 0) { this.state = 'fly'; this.roll = angDiff(0, this.roll) % TAU; this.pitch = 0; } }
    if (this.pilot && this.state === 'fly' && !this.settle) {
      q1.setFromAxisAngle(AX, -iy * 2.1 * dt); q2.setFromAxisAngle(AZ, ix * 3.3 * dt); this.q.multiply(q1).multiply(q2); e1.setFromQuaternion(this.q); const bank = e1.z, pt = -e1.x; this.q.premultiply(q1.setFromAxisAngle(AY, -Math.sin(bank) * 2.2 * clamp(sp / 80, 0.6, 1.15) * Math.cos(pt) * dt));
      if (sp < 34 && pt > 0.55 && p < 0.8) this.stall = 0.7; if (this.stall > 0) { this.stall -= dt; this.q.multiply(q1.setFromAxisAngle(AX, 2.4 * dt)); p *= 0.3; } this.q.normalize(); e1.setFromQuaternion(this.q); this.yaw = e1.y; this.pitch = -e1.x; this.roll = e1.z;
    } else {
      this.yawV = damp(this.yawV, -ix * lerp(2.5, 1.65, clamp(sp / 140)), 7, dt); this.yaw += this.yawV * dt; if (this.state === 'fly') { this.pitch = damp(this.pitch, this.settle ? 0.12 : iy * (iy > 0 ? 0.92 : 1.02), 5.5, dt); this.roll = damp(this.roll, clamp(-this.yawV * (0.16 + sp * 0.0032), -0.95, 0.95), 7, dt); } this.q.setFromEuler(e1.set(-this.pitch, this.yaw, this.roll, 'YXZ'));
    }
    if (this.assist && !this.pilot && this.state === 'fly') { tmp.copy(this.assist).sub(this.pos); const D = tmp.length(), ey = angDiff(this.yaw, Math.atan2(tmp.x, tmp.z)), ep = Math.asin(clamp(tmp.y / (D || 1), -1, 1)) - this.pitch; if (D < 75 && D > 2 && Math.abs(ey) < 0.5 && Math.abs(ep) < 0.6) { this.yaw += ey * 2.2 * dt; this.pitch += ep * 3.4 * dt; this.q.setFromEuler(e1.set(-this.pitch, this.yaw, this.roll, 'YXZ')); } }
    // speed through the air: power gives thrust, diving adds and climbing costs
    this.forward(f); this.airAt(this.pos, this.t, air); const lift = clamp((p - 0.04) / 0.1), heavy = 1 - 0.36 * this.load - 0.35 * this.wet; let S = p < 0.12 ? 0 : TOP * Math.pow((p - 0.12) / 0.88, 1.2) * heavy; S = S * (1 - 0.3 * Math.max(0, f.y)) + (this.pilot ? 85 : 55) * Math.max(0, -f.y); if (p < 0.12) S = Math.max(S, 52);
    want.copy(f).multiplyScalar(S).add(air); want.y -= lerp(this.pilot ? 62 : 46, 0, lift) + 13 * this.load * (1 - p * 0.6) + 34 * this.wet; if (p >= 0.12 && p < 0.35 && lift) want.y += Math.sin(this.t * 5) * 1.6;
    const gh = this.height, gr = grassAt(this.pos.x, this.pos.z) * 6.2; this.inGrass = !this.indoor && gr > 1.5 && gh < gr * 0.85 && gh > -1; if (this.inGrass) want.multiplyScalar(0.5);
    if (this.clinging) want.copy(this.hold).sub(this.pos).multiplyScalar(5).clampLength(0, 46);
    if (this.settle) this.settleTo(want, dt); else this.target = null;
    const k = (this.state === 'tumble' ? 0.9 : lerp(3.4, 2.2, this.load)) * (this.inGrass ? 1.6 : 1); this.vel.lerp(want, 1 - Math.exp(-k * dt)); this.speed = this.vel.length(); this.pos.addScaledVector(this.vel, dt); if (this.pushed) { this.pos.add(this.pushed.multiplyScalar(dt)); this.pushed = null; }
    this.collide(dt, act); this.wet = Math.max(0, this.wet - dt * (this.dry ?? 0.05));
  }
  settleTo(v, dt) { // hold to settle: glides down onto the nearest perch, or the ground
    this.jam = this.speed < 4 ? (this.jam || 0) + dt : 0; if (this.jam > 0.5) { this.jam = 0; this.skip = this.target; this.skipT = 3; this.vel.y += 20; } this.skipT = (this.skipT || 0) - dt; if (this.skipT < 0) this.skip = null; if (!this.target || this.target === this.skip || this.air % 0.4 < dt) this.target = this.C.bestPad(this.pos, Math.sin(this.yaw), Math.cos(this.yaw), 42, this.skip); let tx, ty, tz; if (this.target) { const w = this.C.padAt(this.target), dx = this.pos.x - w.x, dz = this.pos.z - w.z, d = Math.hypot(dx, dz), k = d > this.target.r * 0.7 ? (this.target.r * 0.7) / d : 1; tx = w.x + dx * k; tz = w.z + dz * k; ty = w.y + R; } else { tx = this.pos.x + Math.sin(this.yaw) * 8; tz = this.pos.z + Math.cos(this.yaw) * 8; ty = this.pos.y - 30; } tmp.set(tx - this.pos.x, ty - this.pos.y, tz - this.pos.z); const h = Math.hypot(tmp.x, tmp.z); if (this.target && tmp.y < -2 && h > 5) tmp.y *= 0.35; const L = tmp.length() || 1; v.copy(tmp).multiplyScalar(clamp(L * 2.6, 15, 62) / L); if (h > 3 && this.target) this.yaw += clamp(angDiff(this.yaw, Math.atan2(tmp.x, tmp.z)), -1, 1) * 3 * dt; }

  collide(dt, act) {
    const p = this.pos, C = this.C; let landOn, best = 0; const g = groundAt(p.x, p.z), pond = !this.indoor && p.y < 3 && inPond(p.x, p.z); this.touching = null;
    const bump = (nx, ny, nz, dep, o) => {
      const into = this.vel.x * nx + this.vel.y * ny + this.vel.z * nz; if (o?.web) { this.ev('web', o); return; } if (o?.hot && this.hurtT <= 0) { this.hurtT = 1; this.ev('hot', o); }
      p.x += nx * dep; p.y += ny * dep; p.z += nz * dep; this.touching = o || 'ground'; if (into >= 0) { if (ny > 0.6 && (act || this.speed < 9) && this.state === 'fly' && this.air > 0.35) { landOn = o || 'ground'; best = 0; } return; } const hit = -into, flat = Math.hypot(this.vel.x, this.vel.z);
      if (ny > 0.6 && this.state === 'fly' && this.air > 0.25 && !o?.soft && (act || (flat < 62 && hit < 60))) { landOn = o || 'ground'; best = hit; this.landV = [hit, flat]; return; }
      const soft = o?.soft ? 0.3 : o?.thin ? 0.55 : 1; this.vel.x -= nx * into * 1.35; this.vel.y -= ny * into * 1.35; this.vel.z -= nz * into * 1.35; if (hit * soft > 66 && this.state === 'fly' && this.grace <= 0) this.tumble(hit, o); else if (hit > 14) this.ev('bump', hit, o);
      if (!this.pilot && Math.abs(ny) < 0.7 && hit > 3) { const s = Math.sin(this.yaw) * nz - Math.cos(this.yaw) * nx; this.yaw += Math.sign(s || 1) * Math.min(hit, 60) * 0.0032 * (soft + 0.2); }
    };
    C.test(p, R, bump); if (!pond && p.y < g + R) bump(0, 1, 0, g + R - p.y, null); else if (pond && p.y < POND.y + R + 0.2) { let onPad = false; C.test(p, R + 0.6, (a, b, c, d, o) => { if (o.kind === 'lily pad') onPad = true; }); if (!onPad) { this.state = 'water'; this.held = 0; this.vel.multiplyScalar(0.1); this.wet = 0.9; this.ev('splash'); return; } }
    if (landOn && this.state === 'fly') this.land(landOn);
  }
  land(o) { const [v, h] = this.landV || [this.speed, 0], s = clamp(100 - Math.max(0, v - 6) * 1.1 - Math.max(0, h - 14) * 0.7 - Math.abs(this.roll) * 25 - Math.max(0, -this.pitch - 0.25) * 30, 5, 100); this.landV = null; this.grade = this.settle ? Math.min(s, 88) : s; this.state = 'land'; this.vel.set(0, 0, 0); this.speed = 0; this.on = null; this.stall = 0; if (o !== 'ground') this.attach(o); this.releaseNeeded = true; this.power = 0; this.settle = false; this.landT = 0; this.ev('land', this.grade, this.on); }
  takeoff(k = 1) { this.state = 'fly'; this.on = null; this.air = 0; this.vel.set(0, 58 * k, 0).addScaledVector(this.forward(f), 22); this.power = Math.max(this.power, 0.52); this.pitch = 0.3; this.grace = 0.6; this.releaseNeeded = true; this.pos.y += 0.3; this.ev('takeoff'); }
  stand(dt, I, act) {
    this.landT = (this.landT || 0) + dt; this.speed = 0; this.vel.set(0, 0, 0); this.effort = 0; this.air = 0; this.yaw += -I.x * 2.6 * dt; const w = this.busy ? 0 : clamp(I.y * (this.stick ? -1 : 1), -0.6, 1) * 11 * (1 - 0.4 * this.load); this.walk = damp(this.walk, w, 9, dt); const dx = Math.sin(this.yaw) * this.walk * dt, dz = Math.cos(this.yaw) * this.walk * dt; const o = this.on;
    if (o && o.t === 3) { this.off.x += dx; this.off.z += dz; const d = Math.hypot(this.off.x, this.off.z), m = o.r * 0.94; if (d > m) { this.off.x *= m / d; this.off.z *= m / d; } const q = this.C.padAt(o); this.pos.set(q.x + this.off.x, q.y + R, q.z + this.off.z); }
    else { this.pos.x += dx; this.pos.z += dz; const y0 = this.pos.y; this.pos.y -= 0.5; let held = false; this.C.test(this.pos, R, (nx, ny, nz, d, c) => { this.pos.x += nx * d; this.pos.y += ny * d; this.pos.z += nz * d; if (ny > 0.5) held = true; }); const g = groundAt(this.pos.x, this.pos.z) + R; if (this.pos.y <= g) { this.pos.y = g; held = true; } if (held) this.pos.y = damp(y0, this.pos.y, 20, dt); else { this.miss = (this.miss || 0) + dt; if (this.miss > 0.25) { this.state = 'fly'; this.power = 0.3; this.miss = 0; } } if (held) this.miss = 0; }
    this.pitch = damp(this.pitch, 0, 8, dt); this.roll = damp(this.roll, 0, 8, dt); this.q.setFromEuler(e1.set(-this.pitch, this.yaw, this.roll, 'YXZ')); this.wet = Math.max(0, this.wet - dt * (this.dry ?? 0.05) * 3); this.sugar = clamp(this.sugar + 1.6 * dt, 0, 100);
    if (o?.nectar && !this.busy) { o.juice = o.juice ?? 1; if (o.juice > 0 && this.sugar < 100) { this.sugar = clamp(this.sugar + 24 * dt, 0, 100); o.juice -= dt / 4; this.drinking = 0.2; } } this.drinking = Math.max(0, (this.drinking || 0) - dt);
    if (this.landT > 0.3 && !this.busy && (I.up > 0.3 || (I.throttle != null && I.throttle > 0.35) || act)) { if (act && this.noHop) return; this.takeoff(); }
  }
  swim(dt, I, act) { this.vel.set(0, 0, 0); this.speed = 0; this.effort = 0.8; this.pos.y = POND.y + 0.35 + Math.sin(this.t * 4) * 0.12; this.roll = Math.sin(this.t * 7) * 0.3; this.yaw += -I.x * dt; this.q.setFromEuler(e1.set(0.1, this.yaw, this.roll, 'YXZ')); this.held += dt * (act || I.up > 0 || I.throttle > 0.5 ? 1 : -0.4); this.held = Math.max(0, this.held); if (this.held > 1.1) { this.state = 'fly'; this.pos.y += 1.6; this.vel.set(0, 52, 0); this.power = 0.7; this.sugar = Math.max(6, this.sugar - 10); this.air = 0; this.releaseNeeded = true; this.ev('escape'); } }
  tumble(hit, o) { this.state = 'tumble'; this.spin = 0.85; this.sugar = Math.max(4, this.sugar - 5); this.stall = 0; this.ev('tumble', hit, o); }
}

// ---------- camera ----------
export class Cam {
  constructor(camera, C) { this.c = camera; this.C = C; this.mode = 0; this.yaw = 0; this.oy = 0; this.ox = 0; this.idle = 9; this.pos = V3(); this.look = V3(); this.shake = 0; this.dist = 6.4; this.roll = 0; this.calm = false; this.h = 0; this.k = 1; this.fresh = true; this.fov = 62; }
  drag(dx, dy) { this.oy -= dx * 0.0055; this.ox = clamp(this.ox + dy * 0.0045, -1.1, 1.25); this.idle = 0; }
  next() { this.mode = (this.mode + 1) % 3; this.oy = this.ox = 0; this.fresh = true; return ['Chase', 'First person', 'Free look'][this.mode]; }
  update(dt, a, Q) {
    this.idle += dt; if (this.mode !== 2 && this.idle > 1.4) { this.oy = damp(this.oy, 0, 2.5, dt); this.ox = damp(this.ox, 0, 2.5, dt); } this.shake = Math.max(0, this.shake - dt * 2.4); const c = this.c, first = this.mode === 1, landed = a.state === 'land';
    Q.body.visible = !first; if (first) { q1.setFromEuler(e1.set(this.ox - (this.calm ? 0 : 0), this.oy, 0, 'YXZ')); q2.copy(a.q); if (this.calm) q2.setFromEuler(e1.set(-a.pitch, a.yaw, 0, 'YXZ')); f.set(0, 0.42, 0.95).applyQuaternion(a.q); c.position.copy(a.pos).add(f); c.quaternion.copy(q2).multiply(q1).multiply(tmpQ); this.fov = damp(this.fov, 78, 5, dt); if (c.fov !== this.fov) { c.fov = this.fov; c.updateProjectionMatrix(); } this.pos.copy(c.position); this.fresh = true; return; }
    if (this.fresh) this.yaw = a.yaw; this.yaw += angDiff(this.yaw, a.yaw) * (1 - Math.exp(-(landed ? 2.2 : 4.6) * dt)); this.h = damp(this.h, landed ? 0.1 : clamp(-a.pitch * 0.62, -0.5, 0.6), 3.4, dt); const y = this.yaw + this.oy, el = clamp(0.2 + this.h + this.ox, -0.55, 1.45); const D = (this.dist + (this.calm ? 0 : a.speed * 0.016) + (a.load ? 1 : 0)) * (this.zoom || 1);
    want.set(-Math.sin(y) * Math.cos(el), Math.sin(el), -Math.cos(y) * Math.cos(el)); tmp.copy(a.pos); tmp.y += 0.9; let k = 1; for (let i = 4; i <= 8; i++) { const s = (i / 8) * D; up.copy(tmp).addScaledVector(want, s); let hit = up.y < groundAt(up.x, up.z) + 0.5; if (!hit) this.C.test(up, 0.45, (n1, n2, n3, d, o) => { if (!o.thin && !o.soft) hit = true; }); if (hit) { k = Math.max(0.36, (i - 1) / 8); break; } } this.k = damp(this.k, k, k < this.k ? 16 : 3, dt); up.copy(tmp).addScaledVector(want, D * this.k); const gy = groundAt(up.x, up.z) + 0.6; if (up.y < gy) up.y = gy;
    if (this.fresh) { this.pos.copy(up); this.fresh = false; } else { this.pos.addScaledVector(a.vel, dt * 0.9); this.pos.lerp(up, 1 - Math.exp(-13 * dt)); } c.position.copy(this.pos); if (this.shake > 0 && !this.calm) { const s = this.shake * 0.5; c.position.x += Math.sin(a.t * 71) * s; c.position.y += Math.sin(a.t * 83) * s; }
    a.forward(f); this.look.copy(a.pos).addScaledVector(f, this.calm ? 1 : 2.2); this.lookUp = damp(this.lookUp ?? 0.9, (landed ? 0.25 : 0.95) - (c.aspect < 0.8 ? (landed ? 1.6 : 0.75) + clamp((760 - innerHeight) / 165, 0, 1.2) : innerHeight < (c.aspect > 2 ? 560 : 440) ? 0.3 + clamp((410 - innerHeight) / 130, 0, 1) : 0), 3, dt); this.look.y += this.lookUp; c.up.set(0, 1, 0); c.lookAt(this.look); this.roll = damp(this.roll, this.calm || landed ? 0 : a.pilot ? clamp(a.roll, -1.2, 1.2) * 0.5 : a.roll * 0.34, 4, dt); if (this.roll) c.rotateZ(this.roll); const fv = this.calm ? 62 : 60 + 13 * smooth(50, 160, a.speed); this.fov = damp(this.fov, fv, 3, dt); if (Math.abs(c.fov - this.fov) > 0.02) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}

