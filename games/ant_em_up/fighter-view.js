// Shows one fighter: reads the rules' state, picks and blends the clip, and adds everything that wobbles by itself.
// Poses change thirty times a second, not sixty, for a drawn-animation feel; the fighter still slides smoothly.
import { CLIPS, mix, pick, plus } from './clips.js';
import { mirror } from './puppet.js';
import { Vector3 } from 'three';

const _v = new Vector3(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), D = Math.PI / 180;
class Spring { constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0; } to(goal, dt) { const n = Math.max(1, Math.ceil(dt / 0.012)); for (let i = 0; i < n; i++) { const h = dt / n; this.v += ((goal - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; } }

export class FighterView {
  constructor(puppet, f) {
    this.p = puppet; this.clips = CLIPS[puppet.who]; this.who = puppet.who; this.group = puppet.group; this.T = Math.random() * 60; this.yaw = f ? f.face * 90 : 90; this.name = ''; this.k = 1; this.blend = 1; this.step = -1; this.shake = 0; this.glow = 0; this.look = ''; this.blinkT = 2; this.S = { nod: new Spring(150, 7), sway: new Spring(120, 6), tail: new Spring(90, 6), tailY: new Spring(80, 6), sag: new Spring(200, 12) }; this.px = 0; this.py = 0; this.pn = 0; this.py0 = 0; this.mid = 0.90; this.z = 0; this.calm = false;
  }
  flash(k, col) { this.glow = k; this.p.flash(k, col); }
  // f: the fighter, F: the fight, dt: seconds since the last picture, x and y: where to draw it
  // o: a finisher's directions, which overrule all of that
  update(f, F, dt, x = f.x, y = f.y, o = null) {
    this.T += dt * 60; const [name, t, blend] = o ? [o.clip, o.clip === 'dizzy' ? this.T : o.t, o.blend] : pick(f, F, this.T), face = this.face = o ? o.face : f.face; if (o) { x = o.x; y = o.y; } const fresh = name !== this.name || (t < this.t && !['idle', 'crouch', 'ready'].includes(name)); if (fresh) { this.from = this.pose; this.name = name; this.k = this.from ? 0 : 1; this.blend = Math.max(1, blend); } else this.k = Math.min(1, this.k + dt * 60 / this.blend); this.t = t;
    const st = Math.floor(this.T / 2); if (fresh && blend <= 2) this.k = Math.max(this.k, 1 / this.blend); const redraw = fresh || st !== this.step || this.k < 1; this.step = st;
    // facing: swing round through the camera's side
    const goal = face * 90; if (o) this.yaw = o.yaw; else { if (Math.abs(this.yaw) > 180) this.yaw = goal; this.yaw += clamp(goal - this.yaw, -dt * 1300, dt * 1300); }
    if (redraw) this.draw(f, t, dt * 2, x, y);
    // an impact shivers through whoever was hit
    let jx = 0, jy = 0; if (F && F.stop > 0 && !this.calm && (f.state === 'hit' || f.state === 'fall' || f.state === 'guard')) { jx = (F.stop % 2 ? 1 : -1) * 0.028 * Math.min(1, F.stop / 6); } const G = this.group; if (!o && G.scale.x !== 1) G.scale.setScalar(1); const front = f.state === 'attack' && !f.grab ? 0.16 : f.state === 'hit' || f.state === 'fall' || f.state === 'held' ? -0.12 : 0; this.z += clamp(front - this.z, -dt * 3, dt * 3); G.rotation.set(0, this.yaw * D, 0);
    if (o) { const c = this.mid, k = o.s || 1, a = (o.spin || 0) * D; G.scale.setScalar(k); G.rotation.set(a, this.yaw * D, (o.roll || 0) * D, 'YXZ'); _v.set(0, c * k, 0).applyEuler(G.rotation); G.position.set(x - _v.x, y + c * k - _v.y, o.z - _v.z); }
    else if (this.spin) { const a = this.spin * D, c = this.mid; G.rotation.order = 'YXZ'; G.rotation.x = a; const dz = -Math.sin(a) * c, dy = 0.72 - Math.cos(a) * c; G.position.set(x + jx + Math.sin(this.yaw * D) * dz, y + dy, this.z + Math.cos(this.yaw * D) * dz); } else G.position.set(x + jx, y + jy, this.z);
    if (this.glow > 0) { this.glow = Math.max(0, this.glow - dt * 7); this.p.flash(this.glow); }
    const u = this.p.face.uniforms; u.uSpin.value = (this.T / 40) % 1; this.p.face.tick(1 - Math.exp(-dt * 22));
  }
  draw(f, t, dt, x, y) {
    const C = this.clips[this.name] || this.clips.idle, now = C(t, f); let p = this.k < 1 && this.from ? mix(this.from, now, 1 - (1 - this.k) ** 2) : now; this.pose = p; this.spin = p.spin || 0;
    // loose parts lag behind: antennae, abdomen, wing cases
    const S = this.S, h = Math.max(0.004, dt), vx = clamp((x - this.px) * this.face / h, -9, 9), vy = clamp((y - this.py) / h, -9, 9), nod = (p.hips?.[0] || 0) + (p.chest?.[0] || 0) + (p.head?.[0] || 0) * 0.6, dn = clamp((nod - this.pn) / h, -900, 900), dy = clamp(((p.hips?.[1] || 0) - this.py0) / h, -900, 900); this.px = x; this.py = y; this.pn = nod; this.py0 = p.hips?.[1] || 0;
    const a = clamp(S.nod.to(-vx * 6 - vy * 3 - dn * 0.045, h), -46, 46), b = clamp(S.sway.to(-dy * 0.03, h), -26, 26), c = clamp(S.tail.to(vy * 5 - vx * 2.5 + dn * 0.03, h), -34, 34), e = clamp(S.tailY.to(-dy * 0.05, h), -40, 40), w = this.T / 60, idle = Math.sin(w * 3.1) * 3, tw = Math.sin(w * 7.3) > 0.93 ? 9 : 0;
    const X = { ant1_L: [a * 0.6 + idle, b, 0], ant1_R: [a * 0.6 - idle, b, 0], ant2_L: [a * 0.7 + idle + tw, b * 0.5, 0], ant2_R: [a * 0.7 - idle, b * 0.5, 0] }; if (this.who === 'anton') { X.abd1 = [c * 0.5, e * 0.35, 0]; X.abd2 = [c * 0.4 + Math.sin(w * 2.2) * 2, e * 0.35, 0]; X.abd3 = [c * 0.4, e * 0.3, 0]; } else { X.palp_L = [a * 0.4, 0, idle]; X.palp_R = [a * 0.4, 0, -idle]; const o = clamp(Math.abs(S.sag.to(vy < 0 ? -vy * 4 : 0, h)), 0, 14); X.shell_L = [0, 0, o]; X.shell_R = [0, 0, -o]; if (p.wings) { const fl = y > 0.05 ? Math.sin(this.T * 2.3) * 24 : Math.sin(this.T * 0.21) * 6; X.wing_L = [0, 0, fl]; X.wing_R = [0, 0, -fl]; } }
    p = plus(p, X); this.p.wings(!!p.wings);
    // blinking, when there is nothing better to do with the eyes
    this.blinkT -= dt; let face = p.face; if (this.blinkT < 0) { if (this.blinkT < -0.1) this.blinkT = 1.6 + Math.random() * 3; if (/idle|walk|crouch|ready|win/.test(this.name) && !['happy', 'star', 'hurt'].includes(face[0])) face = ['blink', face[1]]; } if (this.mood) face = this.mood; const look = face.join(); delete p.face; if (look !== this.look) { const soft = this.look.split(',')[0] !== face[0] && ['calm', 'fierce', 'smug', 'blink', 'shout'].includes(face[0]) && !/^(hurt|happy|star|dizzy|shock)/.test(this.look); this.look = look; this.p.face.set(face[0], face[1], soft); }
    this.p.pose(this.face < 0 ? mirror(p) : p);
  }
}
