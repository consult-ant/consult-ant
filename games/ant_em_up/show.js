// The whole picture: puts the stage, the fighters and the effects together, lights them and points the camera.
import * as THREE from 'three';
import { Post, LEVELS } from './gfx.js';
import { L, neonEnv } from './shade.js';
import { Puppet } from './puppet.js';
import { FighterView } from './fighter-view.js';
import { Stage, T } from './stage.js';
import { Fx, INK } from './fx.js';
import { act, MOON } from './finish.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (t) => t * t * (3 - 2 * t), FOV = 24, TAN = Math.tan(FOV * Math.PI / 360);
const MOVES_BIG = 78;

export class Show {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(1); r.info.autoReset = false; r.autoClear = true; this.canvas = canvas;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#12061c'); neonEnv(r); this.camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.4, 220); this.mirrorCam = new THREE.PerspectiveCamera(FOV, 1.6, 0.4, 220); this.post = new Post(r); this.scale = 1; this.level = 1; this.calm = false; this.mirror = null;
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 1); s.castShadow = true; Object.assign(s.shadow.camera, { left: -4.6, right: 4.6, top: 3.0, bottom: -2.4, near: 1, far: 18 }); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.014; s.shadow.radius = 3; this.scene.add(s, s.target);
    this.C = { x: 0, y: 1.1, d: 8, az: 0, el: 1, roll: 0, sy: 0, zoom: 1 }; this.goal = { ...this.C }; this.shake = 0; this.punch = 0; this.kick = 0; this.mode = 'title'; this.t = 0; this.cut = true; this.aber = 0; this.dim = 0; this.tone = new THREE.Vector3(1, 1, 1);
  }
  async load(base, step) {
    this.stage = await Stage.load(base + 'stage/', (k) => step(0.1 + k * 0.35)); this.scene.add(this.stage.group); const P = this.puppets = {}; let n = 0; await Promise.all(['anton', 'dotto'].map(async (w) => { P[w] = await Puppet.load(w, `${base}models/${w}.glb`); step(0.5 + 0.2 * ++n); this.scene.add(P[w].group); })); this.fx = new Fx(this.scene);
  }
  setCalm(v) { this.calm = this.fx.calm = v; this.views?.forEach((x) => { x.calm = v; }); }
  setLevel(i) { this.level = i; this.resize(); }
  resize(w = innerWidth, h = innerHeight) {
    const Q = LEVELS[this.level], dpr = Math.min(devicePixelRatio || 1, 2), want = w * h * dpr * dpr, k = dpr * Math.min(1, Math.sqrt(Q.px / want)) * this.scale, W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k)); this.w = W; this.h = H; this.asp = w / h; this.r.setSize(W, H, false); this.post.size(W, H, Q);
    this.mirror?.dispose(); this.mirror = Q.mirror ? new THREE.WebGLRenderTarget(Math.round(W * Q.mirror), Math.round(H * Q.mirror), { type: THREE.HalfFloatType, samples: 0 }) : null; this.stage.setMirror(this.mirror, W, H); const m = this.sun.shadow; if (m.mapSize.x !== Q.shadow) { m.mapSize.set(Q.shadow, Math.round(Q.shadow * 0.6)); m.map?.dispose(); m.map = null; } this.camera.aspect = this.asp; this.cut = true;
  }
  // a new match: fresh views for whoever is fighting
  meet(F) { this.F = F; this.views = F.f.map((f) => { const v = new FighterView(this.puppets[f.who], f); v.calm = this.calm; v.p.flash(0); return v; }); this.fx.clear(); this.stage.splat(false); this.film = null; this.shot = 0; this.cut = true; }

  // ---------- where the camera wants to be ----------
  wide() { return clamp(this.asp, 0.42, 2.4); }
  frame(F) {
    const A = this.asp, g = this.goal, [a, b] = F.f, tall = A < 0.9, mid = (a.x + b.x) / 2, gap = Math.abs(a.x - b.x), half = TAN * A, need = gap + (tall ? 1.55 : 2.35), top = Math.max(0, Math.max(a.y, b.y) - 0.35), d = clamp(need / (2 * half), tall ? 11 : 6.75, tall ? 26 : 12) + (tall ? 0 : Math.min(2.5, top * 1.15)); g.d = d; const lim = Math.max(0, 5.35 - half * d); g.x = clamp(mid, -lim, lim); const H = 2 * TAN * d; g.y = tall ? 1.15 : 1.0 + (H - 2.87) * 0.16 + top * 0.42; g.sy = tall ? -0.02 : -0.045; g.az = 0; g.el = 1.2; g.roll = 0; return top > 0.4 ? 8 : 5.5;
  }
  // one shot of a finisher. A moon shot looks from where the camera stands (x, y, z) towards the moon, or part of the way up to it
  filmed(s) {
    const g = this.goal, half = TAN * this.asp, new_ = s.id !== this.shot; this.shot = s.id; g.roll = 0; g.sy = 0; g.zoom = 1;
    if (s.moon) { const k = s.moon, ux = MOON.x - s.x, uy = (MOON.y - s.y) * k, uz = MOON.z - s.z, l = Math.hypot(ux, uy, uz), d = s.z / (-uz / l); g.x = s.x + ux / l * d; g.y = s.y + uy / l * d; g.d = d; g.az = Math.atan2(-ux, -uz) * 180 / Math.PI; g.el = Math.asin(-uy / l) * 180 / Math.PI; if (s.fit) g.zoom = 2 * (s.z - MOON.z) * TAN * Math.min(1, this.asp) / s.fit; }
    else { g.x = s.x; g.y = s.y; g.d = Math.max(s.w / (2 * half), s.h / (2 * TAN), s.d || 0); g.az = 0; g.el = s.el ?? 1; } return [s.k, new_ && !(s.whip && !this.calm)];
  }
  aimCamera(dt, real, F) {
    const g = this.goal; g.zoom = 1; const tall = this.asp < 0.9, half = TAN * this.asp; let k = 5.5, hold = false; const close = (x, y, w, h) => { g.x = x; g.y = y; g.d = Math.max(w / (2 * half), h / (2 * TAN), 2.4); };
    if (this.mode === 'title') { const w = Math.sin(this.t * 0.23), n = tall ? 3.7 : 6.1; g.d = clamp(n / (2 * half), 6.2, 26); g.x = this.calm ? 0 : w * 0.28; g.y = 1.12; g.az = this.calm ? 0 : w * 2.6; g.el = 1.5; g.sy = tall ? 0.10 : -0.06; g.roll = 0; k = 2; }
    else if (F && this.film) [k, hold] = this.filmed(this.film.shot);
    else if (F) {
      k = this.frame(F); if (F.phase === 'finish') { g.d *= 0.94 - (this.calm ? 0 : 0.06 * Math.min(1, F.pt / 200)); k = 3; } const s = F.star !== null ? F.f[F.star] : null, big = !this.calm;
      if (F.freeze > 0 && s && big) { const u = 1 - F.freeze / 54, e = ease(Math.min(1, u * 1.4)); close(s.x + s.face * 0.32, lerp(1.30, 1.16, e), lerp(2.0, 2.9, e), lerp(1.55, 2.0, e)); g.az = s.face * lerp(24, 7, e); g.el = lerp(-6, 2, e); g.roll = -s.face * lerp(5, 1, e); g.sy = 0; k = u < 0.06 ? 60 : 9; }
      else if (F.phase === 'over' && big && !(F.fatal() && F.pt > 60)) { const w = F.winner === null ? null : F.f[F.winner], l = w ? F.f[1 - F.winner] : null; if (w && F.pt > 72) { const u = ease(clamp((F.pt - 72) / 60, 0, 1)); close(w.x + w.face * 0.12, lerp(1.1, 1.12, u), lerp(3.4, 2.5, u), lerp(2.5, 2.15, u)); g.az = w.face * 12 * u; g.el = 1; g.sy = tall ? 0 : -0.06; k = 4; const lim = 6 - half * g.d; g.x = clamp(g.x, -Math.max(0, lim), Math.max(0, lim)); } else if (l && F.how === 'ko') { g.d *= 0.90; g.x = lerp(g.x, l.x, 0.3); k = 7; } }
      else if (F.phase === 'ready' && big && F.round === 1) { const u = F.pt; if (u >= 118) hold = u < 120; else if (u < 62) { const f = F.f[0]; close(f.x + 0.18, 1.12, 2.5, 1.9); g.az = 15 - u * 0.06; g.el = -1; g.sy = 0; hold = u < 2; k = 3; g.d -= u * 0.004; } else { const f = F.f[1]; close(f.x - 0.18, 1.24, 2.6, 2.1); g.az = -15 + (u - 62) * 0.06; g.el = -1; g.sy = 0; hold = u < 64; k = 3; g.d -= (u - 62) * 0.004; } }
    }
    const C = this.C, m = this.cut || hold ? 1 : 1 - Math.exp(-real * k); this.cut = false; for (const n in g) C[n] += (g[n] - C[n]) * m;
    this.shake = Math.max(0, this.shake - real * 3.4); this.punch += (0 - this.punch) * (1 - Math.exp(-real * 9)); const sh = this.calm ? 0 : this.shake * this.shake * 0.085, q = this.t * 60, sx = Math.sin(q * 1.31) * sh, sy = Math.cos(q * 1.73) * sh, d = C.d * (1 - (this.calm ? 0 : this.punch)), az = C.az * Math.PI / 180, el = C.el * Math.PI / 180, c = this.camera;
    c.position.set(C.x + sx + Math.sin(az) * Math.cos(el) * d, Math.max(0.12, C.y + sy + Math.sin(el) * d), Math.cos(az) * Math.cos(el) * d); c.up.set(0, 1, 0); c.lookAt(C.x + sx, C.y + sy, 0); c.zoom = C.zoom; c.rotateZ((C.roll + (this.calm ? 0 : Math.sin(q * 0.9) * sh * 14)) * Math.PI / 180); c.updateProjectionMatrix(); c.projectionMatrix.elements[9] = C.sy; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
    this.sun.target.position.set(C.x, 0.9, 0); this.sun.position.copy(L.uKeyDir.value).multiplyScalar(8).add(this.sun.target.position);
    if (F && this.stage.fore) this.stage.fore.visible = this.mode === 'fight' && F.freeze <= 0 && Math.abs(C.az) < 3 && C.d > 5.6 && C.zoom < 1.05 && !(this.film && this.film.shot.moon);
  }

  // ---------- what a moment looks like ----------
  // no more than two bright flashes a second, however fast the hits come
  event(e, F) {
    const lit = e.type === 'hit' || e.type === 'counter', bright = lit && !this.calm && this.t - (this.litAt ?? -9) > 0.5; if (bright) this.litAt = this.t; this.fx.event(e, F, bright); const c = !this.calm, V = this.views; if (e.type === 'hit' || e.type === 'counter') { const o = e.type === 'hit' ? 1 - e.who : e.who, p = e.multi ? 34 : e.power || 70, big = p >= MOVES_BIG || e.down; if (bright) V[o].flash(0.6, '#ffffff'); this.shake = Math.max(this.shake, clamp(p / 150, 0.18, 1)); if (big && !e.multi) { this.punch = Math.max(this.punch, 0.05); this.aber = 1; if (c && bright) this.fx.speed(0.62, e.x, e.y, this.camera); } this.stage.cheer(clamp(p / 130, 0.15, 1)); }
    if (e.type === 'block') this.shake = Math.max(this.shake, clamp(e.power / 260, 0.1, 0.45)); if (e.type === 'thud' && e.hard) this.shake = Math.max(this.shake, 0.55); if (e.type === 'slam') this.shake = 1;
    if (e.type === 'super') { V[e.who].flash(0.35, INK[F.f[e.who].who].back[0]); this.stage.cheer(0.8); const f = F.f[e.who]; if (c) this.fx.speed(0.8, f.x, 1.2, this.camera, INK[f.who].back[0]); }
    if (e.type === 'finish') this.stage.cheer(1.2); if (e.type === 'finisher') { this.fx.star(F.f[e.who], e.who, true); this.stage.cheer(1); }
    if (e.type === 'beat') { const A = act(F, F.fin.t, this.calm), w = A.who[e.who], l = A.who[1 - e.who]; this.fx.beat(e.n, w, l); if (e.n === 'splat') this.stage.splat(true); const k = { grab: 0.25, launch: 0.9, splat: 0.35, crash: 1, land: 0.4 }[e.n]; if (k) this.shake = Math.max(this.shake, k); if (e.n === 'launch' || e.n === 'crash') this.aber = 1.4; if (e.n === 'launch' && c) this.fx.speed(1, w.x, 1.8, this.camera); if (e.n === 'dive' && c) this.fx.speed(0.9, w.x, w.y, this.camera); if (['launch', 'splat', 'crash', 'pose'].includes(e.n)) this.stage.cheer(1.6); }
    if (e.type === 'over') { this.stage.cheer(1.6); if (e.how === 'ko' && c) { const l = F.f[1 - (e.winner ?? 0)]; this.fx.speed(1.1, l.x, l.y + 1, this.camera); this.aber = 1.6; } }
  }

  // dt: game time (0 while frozen), real: wall time, pos: where to draw each fighter
  update(dt, real, F, pos) {
    this.t += real; this.film = F && F.fin && !(F.freeze > 0) ? act(F, Math.max(0, F.fin.t - 1 + (F.fin.k ?? 1)), this.calm, this.asp < 0.9) : null; if (F && this.views) { this.views.forEach((v, i) => v.update(F.f[i], F, F.freeze > 0 && i === F.star ? real : dt, pos[i][0], pos[i][1], this.film?.who[i])); if (F.stop > 0 || F.freeze > 0) for (const v of this.views) if (v.glow > 0) { v.glow = Math.max(0, v.glow - real * 7); v.p.flash(v.glow); } } this.aimCamera(dt, real, F); this.fx.update(F && F.freeze > 0 ? real : F && F.stop > 0 ? real * 0.25 : dt, real, F, this.views, this.camera, this.asp, this.film); this.stage.update(real);
    const want = F && F.freeze > 0 ? 1 : F && F.star !== null && F.shots.some((s) => s.kind === 'swarm' || s.kind === 'twister') ? 0.5 : 0; this.dim += (want - this.dim) * (1 - Math.exp(-real * 7)); T.uDim.value = this.dim; this.aber = Math.max(0, this.aber - real * 5); this.post.grade.shift.value = this.calm ? 0 : this.aber * 0.006;
  }
  beat(v) { T.uBeat.value = v; }
  draw() {
    const r = this.r, c = this.camera, m = this.mirrorCam, S = this.stage; r.info.reset(); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true;
    if (this.mirror) { // the same view from under the floor, looking up
      const e = c.matrixWorld.elements, p = m.position.set(e[12], -e[13], e[14]); m.up.set(e[4], -e[5], e[6]).negate(); m.lookAt(p.x - e[8], p.y + e[9], p.z - e[10]); m.aspect = c.aspect; m.zoom = c.zoom; m.updateProjectionMatrix(); m.projectionMatrix.elements[9] = -c.projectionMatrix.elements[9]; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.updateMatrixWorld();
      const hide = [S.floor, S.fore, S.rain, this.fx.lines, ...this.fx.pools, this.fx.swarm.shade], was = hide.map((h) => h.visible); hide.forEach((h) => { h.visible = false; }); r.setRenderTarget(this.mirror); r.clear(); r.render(this.scene, m); hide.forEach((h, i) => { h.visible = was[i]; });
    }
    this.post.render(this.scene, c);
  }
  canvasCopy(from, to) { to.width = from.width; to.height = from.height; to.getContext('2d').drawImage(from, 0, 0); }
  warm() { const P = Object.values(this.puppets), S = [this.stage.fore, this.stage.rain], was = S.map((o) => [o.visible, o.frustumCulled]); this.fx.warm(true); for (const p of P) p.wings(true); for (const o of S) { o.visible = true; o.frustumCulled = false; } this.draw(); this.fx.warm(false); for (const p of P) p.wings(false); S.forEach((o, i) => { [o.visible, o.frustumCulled] = was[i]; }); }
  // a little head-and-shoulders picture for the health bars
  portrait(who, canvas, face, mood, pose) {
    const P = this.puppets[who], keep = [], w = 192, h = 192; for (const o of this.scene.children) { keep.push([o, o.visible]); o.visible = o === P.group || o === this.sun || o === this.sun.target; } const pos = P.group.position.clone(), rot = P.group.rotation.clone(); P.group.position.set(0, 0, 0); P.group.rotation.set(0, face * 0.85, 0); P.pose({ ...pose, face: mood }); P.group.updateMatrixWorld(true); const c = new THREE.PerspectiveCamera(20, 1, 0.1, 30), [px, y, d] = who === 'anton' ? [0.08, 1.45, 1.75] : [0.10, 1.60, 2.05]; c.position.set(face * px, y + 0.03, d); c.lookAt(face * px, y, 0); const bg = this.scene.background; this.scene.background = new THREE.Color(INK[who].back[1]); const a = this.asp, W = this.w, H = this.h, Q = LEVELS[this.level]; this.r.setSize(w, h, false); this.post.size(w, h, { msaa: 4 }); this.r.shadowMap.needsUpdate = true; this.post.render(this.scene, c); canvas.width = w; canvas.height = h; canvas.getContext('2d').drawImage(this.canvas, 0, 0); this.scene.background = bg; for (const [o, v] of keep) o.visible = v; P.group.position.copy(pos); P.group.rotation.copy(rot); this.asp = a; this.w = W; this.h = H; this.r.setSize(W, H, false); this.post.size(W, H, Q);
  }
}
