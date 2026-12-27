// Flying Ant Simulator: joins the garden, the queen, the animals, the missions and the screens together.
import * as THREE from 'three';
import { clamp, damp, lerp, smooth, V3, TAU, rng } from './util.js';
import { Gfx, U, SKIES, LEVELS, flutterAt } from './gfx.js';
import { buildWorld, groundAt, SHED, NEST } from './world.js';
import { hosta } from './plants.js';
import { makeQueen, animateQueen, standOn } from './insects.js';
import { Ant, Cam, R } from './flight.js';
import { Input, DEFAULT_KEYS } from './input.js';
import { Cast, Fx } from './creatures.js';
import { Hud } from './hud.js';
import { Run, MISSIONS, FREE } from './missions.js';
import * as A from './audio.js';
import { Ui } from './ui.js';

const KEY = 'flying-ant-save', v = V3(), w = V3(), right = V3(), UP = V3(0, 1, 0), tilt = new THREE.Quaternion();
const CAUGHT = { frog: 'The frog was quicker.', mower: 'The mower does not brake for ants.', boot: 'Trodden on. She squeezed out between the treads.', spider: 'The spider caught up with you.', swift: 'A swift snapped you up, then spat you out. Ants taste of vinegar.', wasp: 'Three stings is enough.', web: 'Caught in the web.', rain: 'Too wet to fly.', lost: 'Too far from home.' };

export class Game {
  constructor() {
    this.S = this.read(); this.mode = 'load'; this.t = 0; this.skyName = ''; this.target = null; this.jaw = 0; this.strain = 0; this.digging = 0; this.slow = []; this.I = { x: 0, y: 0, up: 0, throttle: null, action: false };
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
  }
  read() { const d = { pilot: false, invert: false, sens: 1, quality: 'auto', calm: null, keys: structuredClone(DEFAULT_KEYS), save: { missions: {}, trinkets: [], trials: {} } }; try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['pilot', 'invert', 'calm']) if (typeof s[k] === 'boolean') d[k] = s[k]; if (s.sens >= 0.5 && s.sens <= 1.5) d.sens = s.sens; if (['auto', 0, 1, 2, 3].includes(s.quality)) d.quality = s.quality; for (const k in d.keys) if (Array.isArray(s.keys?.[k]) && s.keys[k].every((c) => typeof c === 'string') && s.keys[k].length) d.keys[k] = s.keys[k]; const q = s.save || {}; for (const m of MISSIONS) { const b = q.missions?.[m.id]; if (b && b.medal >= 1 && b.medal <= 3) d.save.missions[m.id] = { medal: b.medal, time: +b.time || 0 }; } if (Array.isArray(q.trinkets)) d.save.trinkets = [...new Set(q.trinkets.filter((x) => typeof x === 'string'))].slice(0, 12); for (const k in q.trials || {}) if (+q.trials[k] > 0) d.save.trials[k] = +q.trials[k]; } catch { /* start afresh */ } return d; }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.S)); } catch { /* storage blocked: progress lasts until the page closes */ } }
  get calm() { return this.S.calm ?? this.reduced.matches; }

  async boot(step) {
    const canvas = document.getElementById('c'), touch = matchMedia('(pointer: coarse)').matches; this.touchy = touch; if (touch) document.body.classList.add('touching'); await step(0.05, 'Unrolling the garden'); const g = this.gfx = new Gfx(canvas); this.scene = g.scene; await step(0.1, 'Mixing the colours');
    const W = this.W = await buildWorld(this.scene, step); await step(0.93, 'Waking the insects'); this.fx = new Fx(this.scene); this.cast = new Cast(this); this.ant = new Ant(W, (n, ...a) => this.event(n, ...a)); this.Q = makeQueen(); this.scene.add(this.Q.group); this.cam = new Cam(g.camera, W.C); this.applyMotion(); this.input = new Input(canvas, this.S, (n, a, b) => this.control(n, a, b)); this.hud = new Hud(this); this.ui = new Ui(this, A);
    this.level = this.S.quality === 'auto' ? (touch ? 0 : 1) : this.S.quality; g.setLevel(this.level); this.density(); await step(0.97, 'Waiting for the sun'); this.sky('golden'); addEventListener('resize', () => { g.resize(); this.hud.size(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); }); addEventListener('blur', () => { if (!document.hasFocus()) this.pause(); }); for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) this.pause(); }); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.broken(); }); this.menu(true); this.tick(0.016); this.draw(); await step(1, 'Ready'); this.last = performance.now(); requestAnimationFrame((n) => this.frame(n));
  }
  density() { this.W.grass.density(LEVELS[this.level].grass); this.W.lod = [0.6, 0.85, 1.05, 1.4][this.level]; }
  applyMotion() { this.cam.calm = this.calm; document.body.classList.toggle('calm', this.calm); }
  setQuality(q) { this.S.quality = q; this.store(); this.gfx.scale = 1; this.slow = []; this.raises = 0; this.level = q === 'auto' ? (this.touchy ? 0 : 1) : q; this.gfx.setLevel(this.level); this.density(); this.gfx.bakeFar(); }
  sky(n) { if (this.skyName !== n) { this.skyName = n; this.gfx.setSky(n); this.W.setShafts(); U.uWet.value = n === 'rain' ? 0.85 : 0; } this.windK = 1; U.uWind.value.z = SKIES[n].wind; }
  wind(k) { this.windK = k; }

  // ---------- screens ----------
  clean() { this.run?.free(); this.run = null; this.cast.clear(); this.load(null, 0); this.target = null; this.threat = null; this.noise = null; this.webs = null; this.onRespawn = this.dodge = this.bugOff = this.sting = null; this.film(null); this.jaw = this.strain = this.digging = 0; this.jobsAt = null; this.dying = 0; this.ant.hold = this.ant.assist = null; this.ant.busy = false; this.ant.dry = undefined; this.ant.told = false; this.Q.group.visible = true; this.Q.shed = 0; for (const x of this.Q.wings) x.gone = false; for (const p of this.W.C.pads) p.juice = 1; this.hud.say('', 0); this.hud.fade(false); this.gfx.post.grade.wash.value.w = 0; }
  menu(first) {
    this.clean(); this.mode = 'menu'; this.paused = false; this.input.active = false; this.input.clear(); A.quiet(); this.sky('golden'); this.wind(1.2); const D = this.pick('daisy', 1196, -1083); this.perch = D; this.at(V3(D.x, D.y + 0.7, D.z), 2.95, true); this.ant.on = D; this.ant.off.set(0, 0, 0); this.ant.sugar = 100; this.film((t) => { const a = (this.shotA ?? 2.4) + (this.calm ? 0 : Math.sin(t * 0.09) * 0.42), wide = innerWidth > 820, r = wide ? 6.6 : 8.2, p = this.ant.pos; right.set(Math.cos(a), 0, -Math.sin(a)); const s = wide ? -2.3 : 0, d = wide ? -0.5 : -1.7; return { p: v.set(p.x + Math.sin(a) * r, p.y + 1.35, p.z + Math.cos(a) * r).addScaledVector(right, s).clone(), l: w.copy(p).addScaledVector(right, s).add(V3(0, d, 0)).clone(), fov: 46 }; }); this.cam.fresh = true; A.music('menu'); document.body.dataset.mode = 'menu'; this.hud.el.hud.hidden = true; this.ui.menu(first);
  }
  play(def, sky) {
    this.clean(); this.def = def; this.mode = 'play'; this.paused = false; this.sky(sky || def.sky); this.ant.sugar = 100; this.ant.pilot = this.S.pilot; this.ant.landedOnce = false; this.cam.mode = 0; this.cam.oy = this.cam.ox = 0; this.cam.zoom = 1; this.hud.el.hud.hidden = false; this.hud.count(''); this.hud.size(); this.run = new Run(this, def); document.body.dataset.mode = 'play'; this.input.active = true; this.input.clear(); this.input.setPow(0); this.input.mode = document.body.classList.contains('touching') ? 'touch' : 'keys'; A.music(def.music); this.cam.fresh = true; this.ui.close(); this.slow = []; document.getElementById('c').focus({ preventScroll: true });
  }
  pause() { if (this.mode !== 'play' || this.paused) return; this.paused = true; this.input.active = false; this.input.clear(); A.quiet(); this.ui.pause(); }
  resume() { if (this.mode !== 'play' || !this.paused) return; this.paused = false; this.input.active = true; this.last = performance.now(); document.getElementById('c').focus({ preventScroll: true }); }
  finish(run) { const m = run.def.medal(run), old = this.S.save.missions[run.def.id], best = !old || m > old.medal || (m === old.medal && run.time < old.time); if (best) { this.S.save.missions[run.def.id] = { medal: m, time: Math.round(run.time * 10) / 10 }; this.store(); } this.mode = 'result'; this.input.active = false; this.input.clear(); A.quiet(); A.sfx('win'); this.target = null; this.ui.result(run, m, best && !!old); }

  // ---------- what the missions call ----------
  at(p, yaw, landed = false) { this.ant.place(p, yaw, landed); this.ant.load = this.loadW || 0; this.cam.fresh = true; this.Q.group.position.copy(this.ant.pos); }
  spawnNest(yaw) { const n = this.W.spots.nest, p = V3(n.x, n.y + 0.7, n.z); this.at(p, yaw, true); this.check = { p, yaw, landed: true }; }
  pick(name, x, z) { let b = null, bd = 1e9; for (const p of this.W.C.pads) if (p.name === name && p.r >= 3.3 && p.y > 40) { const d = Math.hypot(p.x - x, p.z - z) - p.y * 1.5; if (d < bd) { bd = d; b = p; } } return b; }
  reach(p, r, max = 400) { const a = this.ant; return a.state !== 'caught' && a.pos.distanceTo(p) < r && a.vel.length() < max; }
  hold(p) { this.ant.hold = p; }
  load(m, k) { this.cargo = m; this.loadW = k; this.ant.load = k; }
  film(f) { this.filming = f; document.body.classList.toggle('film', !!f); this.cam.fresh = true; }
  puffAt(p, c) { this.fx.puff(p, 14, c, 26, 0.7, 0.45, 0.6, 12); }
  dock(i) { return (this.docks ||= {})[i % 2] ||= hosta(rng(60 + (i % 2)), ['#2f6a35', '#6f9f4a']); }
  beam() { return this.beamM ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; void main(){ gl_FragColor=vec4(vec3(1.7,1.05,.35)*pow(1.-vU.y,1.6)*.5,1.); }' }); }
  shedWing(n) { const q = this.Q; q.shed = n; q.wings.slice(0, n).forEach((x) => { x.gone = true; }); v.copy(this.ant.pos); v.y += 0.5; this.fx.puff(v, 7, '#fff8e6', 11, 1.2, 0.5, 0.8, 10); }
  hurt() { this.wash = 0.7; }

  // ---------- what the animals call ----------
  say(t, s) { this.hud.say(t, s); }
  warn(t, p) { if (this.mode !== 'play') return; this.hud.warn(t, p); A.sfx('warn'); }
  sfx(n, a) { if (this.mode !== 'menu') A.sfx(n, a); }
  hum(id, d, x, z, k = 1) { let pan = 0; if (x !== undefined && d > 0.1) { const c = this.gfx.camera; right.set(1, 0, 0).applyQuaternion(c.quaternion); pan = ((x - c.position.x) * right.x + (z - c.position.z) * right.z) / (Math.hypot(x - c.position.x, z - c.position.z) + 1); } A.hum(id, this.mode === 'play' && !this.paused ? d : 1e5, pan, k); }
  soak(k) { const a = this.ant; a.wet = Math.min(1, a.wet + k); this.dripT = (this.dripT || 0) - 0.016; if (this.dripT <= 0) { this.dripT = 0.25; this.sfx('drip'); this.fx.puff(a.pos, 5, '#dff2fa', 24, 0.4, 0.3); } }
  drop(s) { const a = this.ant; if (a.state === 'caught') return; a.wet = Math.min(1, a.wet + 0.19 * s); if (a.state === 'fly') a.vel.y -= 75 * s; this.cam.shake = Math.max(this.cam.shake, 0.35); this.sfx('drip'); this.fx.puff(a.pos, 12, '#dff2fa', 34, 0.45, 0.35); }
  stomp(p) { const d = p.distanceTo(this.ant.pos), k = clamp(1 - d / 520); if (k > 0) { A.sfx('stomp', k * k); this.cam.shake = Math.max(this.cam.shake, k * k * 0.9); } this.fx.puff(v.set(p.x, groundAt(p.x, p.z) + 1, p.z), 14, '#b9a06a', 40, 0.7, 1.2, 0.2); }
  caught(kind) { if (this.mode !== 'play' || this.ant.state === 'caught' || this.safe) return; const a = this.ant; a.state = 'caught'; a.frozen = true; a.vel.set(0, 0, 0); this.run.falls++; this.dying = 1.7; A.sfx('bad'); this.hurt(); this.hud.fade(true, `${CAUGHT[kind] || 'Caught.'}${this.def.free ? '' : ' Ten seconds lost.'}`); }
  respawn() { const c = this.check; this.at(c.p, c.yaw, c.landed); this.ant.sugar = Math.max(this.ant.sugar, 65); if (!this.def.free) this.run.time += this.run.stopClock ? 0 : 10; this.safe = 2.5; this.input.clear(); this.input.setPow(c.landed ? 0 : 0.55); this.onRespawn?.(); this.hud.fade(false); }

  event(n, a, b) {
    const ant = this.ant, S = this.cam; if (this.mode !== 'play') return;
    if (n === 'land') { this.sfx('land', a); if (a < 45) S.shake = Math.max(S.shake, 0.5); this.run.landings.push(a); const word = a > 92 ? 'Feather-light' : a > 75 ? 'Good landing' : a > 50 ? 'Firm landing' : 'Thump'; if (this.run.landings.length < 40 && !ant.busy) this.hud.say(`${word}: ${Math.round(a)}%${b?.nectar && b.juice > 0 && ant.sugar < 97 ? '. Drinking nectar' : ''}`, 2); v.copy(ant.pos); v.y -= 0.5; if (!b) this.fx.puff(v, 5, '#b9a06a', 12, 0.5, 0.3); }
    else if (n === 'takeoff') this.sfx('takeoff'); else if (n === 'bump') { this.sfx('bump', a); S.shake = Math.max(S.shake, clamp(a / 160, 0, 0.6)); } else if (n === 'tumble') { this.sfx('bump', 180); S.shake = 1; this.hurt(); this.fx.puff(ant.pos, 10, '#fff0c8', 26, 0.5, 0.35); }
    else if (n === 'splash') { this.sfx('splash'); this.fx.puff(ant.pos, 26, '#e4f4f8', 46, 0.7, 0.5, 1.2, 90); this.hud.say(`${this.hud.how('act')} to break free of the water.`, 5); } else if (n === 'escape') { this.sfx('takeoff'); this.fx.puff(ant.pos, 16, '#e4f4f8', 36, 0.6, 0.4, 1, 90); } else if (n === 'hot') { this.hud.warn('Hot!'); ant.tumble(70); ant.vel.y = 70; }
  }
  control(n, x, y) { if (n === 'pause') { if (this.mode === 'play' && !this.paused) this.pause(); } else if (this.mode !== 'play' || this.paused) return; else if (n === 'camera') { const m = this.cam.next(); this.hud.say(`${m} camera`, 1.4); } else if (n === 'look') this.cam.drag(x, y); else if (n === 'zoom') this.cam.zoom = clamp((this.cam.zoom || 1) * (1 + y * 0.0009), 0.6, 2.6); }

  // ---------- every frame ----------
  frame(now) {
    requestAnimationFrame((n) => this.frame(n)); const raw = (now - this.last) / 1000; this.last = now; if (document.hidden) return; if (this.paused) { if (this.dirty) { this.dirty = false; this.draw(); } return; } this.tick(clamp(raw, 0.001, 0.05)); this.draw(); if (this.S.quality === 'auto') this.adapt(raw);
  }
  adapt(raw) { // keeps the picture as sharp as this device can manage
    if (raw > 0.25) return; const s = this.slow; s.push(raw); if (s.length < 70) return; const m = s.slice().sort((a, b) => a - b)[Math.floor(s.length * 0.6)] * 1000; this.slow = []; const g = this.gfx, T = this.touchy ? 31 : 20; if (m > T * 1.08) { this.good = 0; const k = clamp(Math.sqrt(T / m), 0.7, 0.93); if (g.scale > 0.6) { g.scale = Math.max(0.58, g.scale * k); g.resize(); } else if (this.level > 0) { this.level--; g.scale = 0.85; g.setLevel(this.level); this.density(); this.raises = 9; } if (this.raised) { this.raises = 9; this.raised = false; } } else if (m < T * 0.93 && (this.raises || 0) < 5) { this.good = (this.good || 0) + 1; if (this.good >= 4) { this.good = 0; this.raises = (this.raises || 0) + 1; this.raised = true; if (g.scale < 0.98) { g.scale = Math.min(1, g.scale * 1.12); g.resize(); } else if (this.level < (this.touchy ? 1 : 2)) { this.level++; g.scale = 0.9; g.setLevel(this.level); this.density(); } } } }
  tick(dt) {
    const a = this.ant, play = this.mode === 'play', Q = this.Q; this.t += dt; U.uTime.value += dt; const t = U.uTime.value; if (this.safe) { this.safe = Math.max(0, this.safe - dt) || 0; } this.threat = null;
    const I = this.I = play && a.state !== 'caught' ? (this.bot ? this.bot(dt, a) : this.input.read(dt, a)) : { x: 0, y: 0, up: 0, throttle: null, action: false }; const inS = (p) => Math.abs(p.x - SHED.x) < SHED.w / 2 - 1 && Math.abs(p.z - SHED.z) < SHED.d / 2 - 1 && p.y < SHED.h + 50; a.indoor = inS(a.pos); this.jaw = Math.max(0, this.jaw - dt * 4);
    const from = v.copy(a.pos).clone(), n = Math.max(1, Math.ceil(dt * 120)); if (play || this.mode === 'result') { for (let i = 0; i < n; i++) a.step(dt / n, I); } else if (this.mode === 'menu') a.step(dt, I); a.prev.copy(from);
    if (play) { if (this.webs && a.state === 'fly') for (const W of this.webs) { const s = (p) => (p.x - W.x) * W.nx + (p.z - W.z) * W.nz, s0 = s(a.prev), s1 = s(a.pos); if (s0 * s1 <= 0 && s0 !== s1) { const h = Math.hypot(a.pos.y - W.y, (a.pos.x - W.x) * W.nz - (a.pos.z - W.z) * W.nx); if (h < W.R - 1 && h > W.hole + 0.6) this.caught('web'); else if (h <= W.hole + 0.6) { this.sfx('whoosh'); this.fx.puff(a.pos, 6, '#ffffff', 20, 0.5, 0.25); } } } if (a.edge && (this.edgeT = (this.edgeT || 0) + dt) > 1.2) { this.edgeT = -4; this.hud.say('The wind over the fence is too strong. Turn back to the garden.', 3); } else if (!a.edge) this.edgeT = 0; if (a.sugar < 20 && !this.lowTold && a.state === 'fly') { this.lowTold = true; this.hud.say('Low on sugar. Land and rest, or drink from a flower.', 5); this.sfx('warn'); } if (a.sugar > 45) this.lowTold = false; if (this.dying > 0 && (this.dying -= dt) <= 0) this.respawn(); if (this.run && a.state !== 'caught') this.run.tick(dt, t); }
    this.cast.update(dt, t, a); this.fx.update(dt); this.warm(dt, a); const wn = U.uWind.value, base = SKIES[this.skyName].wind; wn.z = damp(wn.z, base * this.windK * (0.75 + 0.45 * Math.sin(t * 0.31) + 0.25 * Math.sin(t * 0.83)), 1.4, dt); { const an = 0.65 + Math.sin(t * 0.05) * 0.9; wn.x = Math.cos(an); wn.y = Math.sin(an); }
    // the queen
    const land = a.state === 'land' ? 1 : 0, G_ = Q.group; G_.position.copy(a.pos); let sit = a.on?.kind === 'flower' ? -0.5 : -0.4, floor = null; if (land && a.on?.crown) { const o = a.on, K = G_.scale.x, s = Math.sin(a.yaw), c = Math.cos(a.yaw), top = (x, z) => (this.W.C.crown(o, Math.hypot(a.off.x + (x * c + z * s) * K, a.off.z + (z * c - x * s) * K)) - R) / K, up = standOn(top); sit = up * K; floor = (x, z) => top(x, z) - up; } this.sit = damp(this.sit ?? sit, sit, 14, dt); const ride = this.ride = damp(this.ride || 0, land && a.on?.k ? 1 : 0, 14, dt); flutterAt(a.pos.x, a.pos.z, w).multiplyScalar(ride); // on a flower she bobs and tips with it
    const lift = w.y + Q.leg * (this.sit + (a.on?.kind === 'flower' ? 0.5 : 0.4)); G_.position.y += w.y + Q.leg * this.sit; if (this.digging) G_.position.y -= this.digging * 0.8; G_.quaternion.copy(a.q).premultiply(tilt.setFromUnitVectors(UP, w.set(-w.x, 1, -w.z).normalize())); if (this.digging) { G_.rotateX(this.digging * 0.7); G_.rotateZ(Math.sin(t * 14) * 0.05); } G_.updateMatrixWorld(); const fly = a.state === 'fly' || a.state === 'tumble'; animateQueen(Q, dt, { flap: fly ? 0.25 + a.power * 0.75 : a.state === 'water' ? 0.5 : this.strain ? 0.2 : 0, fold: this.mode === 'menu' ? 0.74 : land && !this.strain ? 1 : 0, raise: this.mode === 'menu' ? 0.62 + Math.sin(t * 0.9) * 0.1 : 0, land, walk: Math.abs(a.walk) * 0.12 * (a.walk < 0 ? -1 : 1), walkAmp: land && Math.abs(a.walk) > 0.6 ? 1 : this.digging ? 0.7 : 0, lookX: -I.x, lookY: -I.y, bend: fly ? a.pitch * 0.12 + 0.05 : this.strain ? Math.sin(t * 9) * 0.25 : 0, jaw: this.jaw || (a.drinking > 0 ? 0.6 + Math.sin(t * 9) * 0.4 : 0), calm: this.calm, floor });
    if (this.cargo) { v.set(0, -0.35, 1.0).applyQuaternion(a.q).add(a.pos); v.y += lift; this.cargo.position.copy(v); this.cargo.quaternion.copy(a.q); } const k = a.busy ? 2.4 : a.inGrass ? 1 : fly ? 0.35 * (1 - smooth(4, 16, a.height)) : 0.5; U.uAnt.value.set(a.pos.x, a.pos.y, a.pos.z, damp(U.uAnt.value.w, k, 6, dt)); if (fly && a.inGrass && Math.random() < dt * 8) this.fx.puff(a.pos, 1, '#9cc65a', 16, 0.5, 0.3);
    // the camera
    const c = this.gfx.camera; if (this.filming) { const F = this.filming(this.t); this.focus = F.focus || 0; c.up.set(0, 1, 0); c.position.copy(F.p); c.lookAt(F.l); const fv = F.fov || 50; if (c.fov !== fv) { c.fov = fv; c.updateProjectionMatrix(); } this.cam.fov = fv; Q.body.visible = true; this.cam.pos.copy(c.position); } else if (a.state !== 'caught') this.cam.update(dt, a, Q); c.updateMatrixWorld(); U.uIndoor.value = inS(c.position) ? 1 : 0; const P = this.gfx.post, fd = c.position.distanceTo(a.pos), menu = this.mode === 'menu'; if (this.cam.mode === 1 && !this.filming) P.foc.set(40, 1500, 0.2, 0); else P.foc.set(this.filming && this.focus ? this.focus : fd, menu ? 90 : 1500, menu ? 1 : 0.3, menu ? 1 : 0.7); this.wash = Math.max(0, (this.wash || 0) - dt * 1.4); P.grade.wash.value.set(0.85, 0.25, 0.08, this.wash * 0.55); this.W.update(dt, t, c.position);
    if (play) { const sp = a.state === 'caught' ? 0 : a.speed, st = this.cast.get('rain'); A.flightSound({ flying: fly && !a.clinging, power: a.power, tumble: a.state === 'tumble' ? 1 : 0, speed: sp, wind: a.indoor ? 0 : wn.z, rain: st ? (st.st.roof ? 0.55 : 1) * (st.st.k ?? 1) : 0, birds: this.skyName === 'rain' || a.indoor ? 0 : 1 }); this.hud.update(dt, t); this.gripLabel(a); } else A.flightSound({ flying: false, power: 0, tumble: 0, speed: 0, wind: 0.2, rain: 0, birds: 1 });
  }
  gripLabel(a) { const e = this.hud.el.act, t = a.busy ? 'Dig' : a.state === 'land' ? 'Fly' : a.hold && a.pos.distanceTo(a.hold) < 20 ? 'Grip' : a.state === 'water' ? 'Kick' : 'Land'; if (e.textContent !== t) e.textContent = t; }
  warm(dt, a) { if (this.skyName === 'rain' || Math.random() > dt * 26) return; for (const T of a.thermals) { const d = Math.hypot(a.pos.x - T.x, a.pos.z - T.z); if (d < 520) { const q = Math.random() * TAU, r = Math.sqrt(Math.random()) * T.r * 0.6, y = clamp(a.pos.y + (Math.random() - 0.55) * 200, 6, T.top); v.set(T.x + Math.cos(q) * r, groundAt(T.x, T.z) + y, T.z + Math.sin(q) * r); this.fx.puff(v, 1, '#fff3cf', 6, 2.6, 0.9, 0.5, -26); } } }
  draw() { const c = this.gfx.camera; w.set(0, 0, -1).applyQuaternion(c.quaternion).multiplyScalar(U.uNear.value.w * 0.42).add(this.ant.pos); this.gfx.aimSun(w); this.gfx.render(); }
}
export async function start(step) { const g = new Game(); await g.boot(step); return g; }
