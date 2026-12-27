// Ant-em-up: joins the rules, the picture, the sound and the screens, and keeps time.
import { Fight, B } from './fight.js';
import { Brain, LEVELS } from './ai.js';
import { Show } from './show.js';
import { Input, DEFAULT_KEYS, ACTIONS } from './input.js';
import * as A from './audio.js';
import { Ui } from './ui.js';
import { POSES } from './clips.js';

const KEY = 'ant-em-up-save', STEP = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), INTRO = 178, READY = 112;
const HEAVY = new Set(['fp', 'pk', 'k', 'ck', 'jk', 'throw']);

export class Game {
  constructor() { this.S = this.read(); this.mode = 'load'; this.reduced = matchMedia('(prefers-reduced-motion: reduce)'); this.slow = []; this.speed = 1; this.acc = 0; this.pos = [[0, 0], [0, 0]]; this.was = [[0, 0], [0, 0]]; this.solo = true; }
  // settings and wins, checked before they are believed
  read() {
    const S = { quality: 'auto', calm: null, level: 0, played: 0, wins: [0, 0, 0], keys: structuredClone(DEFAULT_KEYS) }; try { const o = JSON.parse(localStorage.getItem(KEY)) || {}; if (o.quality === 'auto' || [0, 1, 2, 3].includes(o.quality)) S.quality = o.quality; if (typeof o.calm === 'boolean') S.calm = o.calm; if ([0, 1, 2].includes(o.level)) S.level = o.level; if (Number.isFinite(o.played)) S.played = o.played; if (Array.isArray(o.wins)) S.wins = [0, 1, 2].map((i) => (Number.isFinite(o.wins[i]) ? Math.max(0, Math.floor(o.wins[i])) : 0));
      const good = (v) => Array.isArray(v) && v.length && v.every((c) => typeof c === 'string' && c.length < 24); for (const p of ['p1', 'p2']) for (const a of ACTIONS) if (good(o.keys?.[p]?.[a])) S.keys[p][a] = o.keys[p][a]; if (good(o.keys?.pause)) S.keys.pause = o.keys.pause; } catch { /* a fresh start */ } return S;
  }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.S)); } catch { /* not remembered */ } }
  get calm() { return this.S.calm ?? this.reduced.matches; }

  async boot(step) {
    const c = this.canvas = document.getElementById('c'); await step(0.04, 'Finding the rooftop'); await Promise.race([Promise.all(['700 34px "Barlow Condensed"', '400 60px "Dela Gothic One"'].map((f) => document.fonts.load(f))).catch(() => {}), new Promise((r) => { setTimeout(r, 2500); })]);
    this.touchy = matchMedia('(pointer: coarse)').matches; const show = this.show = new Show(c); await show.load('./', (p) => step(p * 0.9, p < 0.45 ? 'Lighting the city' : 'Waking the fighters')); this.input = new Input(this.S, (n, a) => this.control(n, a)); this.ui = new Ui(this, A); this.applyMotion(); this.level = this.S.quality === 'auto' ? (this.touchy ? 0 : 1) : this.S.quality; show.setLevel(this.level); await step(0.93, 'Finding the rooftop seats');
    ['anton', 'dotto'].forEach((w, i) => show.portrait(w, this.ui.side[i].face, i ? -1 : 1, i ? ['smug', 'grin'] : ['fierce', 'smirk'], POSES[w].stance)); addEventListener('resize', () => { show.resize(); this.still = true; }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); }); addEventListener('blur', () => { if (!document.hasFocus()) this.pause(); }); for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { if (!document.fullscreenElement && !document.webkitFullscreenElement) this.pause(); }); this.reduced.addEventListener('change', () => this.applyMotion()); c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; this.ui.broken(); });
    this.title(true); this.tick(0.016); show.warm(); show.draw(); await step(1, 'Ready'); this.last = performance.now(); requestAnimationFrame((n) => this.frame(n));
  }
  applyMotion() { this.show.setCalm(this.calm); this.ui.calm(this.calm); document.body.classList.toggle('calm', this.calm); }
  setQuality(q) { this.S.quality = q; this.store(); this.slow = []; this.raises = 0; this.show.scale = 1; this.level = q === 'auto' ? (this.touchy ? 0 : 1) : q; this.show.setLevel(this.level); this.still = true; }

  // ---------- screens ----------
  title(first) {
    this.mode = 'title'; this.paused = false; this.input.active = false; this.input.clear(); this.speed = 1; A.dip(1); A.music('menu'); const F = this.F = new Fight('anton', 'dotto', { ready: 1e9 }); const tall = innerWidth < innerHeight * 0.9; F.f[0].x = tall ? -1.0 : -1.62; F.f[1].x = tall ? 0.95 : 1.68; F.events = []; this.brain = null; this.show.mode = 'title'; this.show.meet(F); this.snap(); this.ui.title(first);
  }
  play(o) {
    this.opts = o; this.solo = o.level !== null; const F = this.F = new Fight('anton', 'dotto', { ready: INTRO }), seed = (Math.random() * 1e9) | 0; if (this.solo) { this.S.level = o.level; this.S.played++; this.store(); } this.brain = this.solo ? new Brain(F, 1, o.level, seed) : null; this.mode = 'play'; this.paused = false; this.speed = 1; this.acc = 0; this.stats = [0, 1].map(() => ({ combo: 0, dmg: 0 })); this.secs = 0; this.cardN = 0; this.done = 0; this.heat = 0; this.cine = undefined;
    this.input.solo = this.solo; this.input.active = true; this.input.clear(); this.show.mode = 'fight'; this.show.meet(F); this.snap(); this.ui.closeAll(); this.names = ['Anton', 'Dotto']; this.ui.start(F, this.names, this.solo ? ['', LEVELS[o.level].name] : ['Player 1', 'Player 2']); A.dip(1); A.music('fight'); this.slow = []; this.events(F.events.splice(0)); this.canvas.focus({ preventScroll: true });
  }
  snap() { this.F.f.forEach((f, i) => { this.pos[i] = [f.x, f.y]; this.was[i] = [f.x, f.y]; }); }
  pause() { if (this.mode !== 'play' || this.paused || this.done) return; this.paused = true; this.input.active = false; this.input.clear(); A.dip(0.35); this.ui.paused(); }
  resume() { if (this.mode !== 'play' || !this.paused) return; this.paused = false; this.input.active = true; this.last = performance.now(); A.dip(1); this.canvas.focus({ preventScroll: true }); }
  finish() {
    const F = this.F, w = F.champion, [a, b] = F.f.map((f) => f.wins), S = this.stats, L = this.solo ? this.opts.level : null; this.mode = 'result'; this.input.active = false; this.input.clear(); if (this.solo && w === 0) { this.S.wins[L]++; this.store(); } A.music('menu'); const n = (v) => `${v} ${v === 1 ? 'hit' : 'hits'}`;
    this.ui.result({ winner: w, names: this.names, line: w === null ? 'Both took two rounds.' : `${Math.max(a, b)} rounds to ${Math.min(a, b)}${this.solo ? `, on ${LEVELS[L].name}` : ''}.`, next: !this.solo ? null : w === 0 ? (L < 2 ? L + 1 : null) : L > 0 ? L - 1 : null, rows: [['Longest combo', `Anton ${n(S[0].combo)}, Dotto ${n(S[1].combo)}`], ['Damage', `Anton ${S[0].dmg}, Dotto ${S[1].dmg}`], ['Time', `${Math.round(this.secs)} seconds`]] });
  }
  control(n, a) {
    if (n === 'pause') { if (this.mode === 'play') this.pause(); } else if (n === 'unpause') { if (this.paused && this.ui.top()?.id === 'pause') { a.preventDefault(); this.ui.top().close(); } } else if (n === 'mode') this.ui?.hints(); else if (n === 'padstart') { if (this.paused) { if (this.ui.top()?.id === 'pause') this.ui.top().close(); } else if (this.mode === 'title') this.ui.move(0, true); } else if (n === 'nav') this.ui.move(a & (B.D | B.R) ? 1 : a & (B.U | B.L) ? -1 : 0, !!(a & (B.K | B.P)), !!(a & B.S));
  }

  // ---------- what the rules report ----------
  events(L) {
    const F = this.F, U = this.ui; for (const e of L) {
      this.show.event(e, F); const f = e.who === undefined ? null : F.f[e.who], o = f ? F.f[1 - e.who] : null, x = e.x ?? f?.x ?? 0;
      if (e.type === 'round') { if (e.n > 1) { F.o.ready = READY; this.speed = 1; this.snap(); this.show.cut = true; this.roundCall(); this.heat = 0; A.push(0); } }
      else if (e.type === 'fight') { U.call('Fight!', 760); U.say('Fight!'); A.sfx('fight'); A.cheer(0.7); }
      else if (e.type === 'swing') { const m = f.moves[e.move], k = HEAVY.has(e.move) ? 0.7 : 0.25; if (m.sp !== 2) A.sfx('swing', { x, k }); if (m.heavy || m.sp === 1 || e.move === 'pk') A.voice(f.who, 'effort', x, m.sp ? 0.8 : 0.4); if (e.move === 'roll') A.sfx('roll', { x }); }
      else if (e.type === 'special') U.tag(e.who, e.label);
      else if (e.type === 'super') { U.cut(e.who, e.label); U.say(`${this.names[e.who]}: ${e.label}`); A.sfx('super'); A.voice(f.who, 'big', x); A.dip(0.3); this.dipT = 1.1; }
      else if (e.type === 'jump') A.sfx('jump', { x }); else if (e.type === 'thud') A.sfx('thud', { x, k: e.hard ? 1 : 0.4 }); else if (e.type === 'wings') A.sfx('wings', { x }); else if (e.type === 'slam') A.sfx('slam', { x }); else if (e.type === 'shoot') A.sfx({ acid: 'acid', swarm: 'swarm', twister: 'twister' }[e.kind], { x }); else if (e.type === 'splash') A.sfx('splash', { x }); else if (e.type === 'fizz' || e.type === 'sizzle' || e.type === 'absorb') A.sfx('sizzle', { x }); else if (e.type === 'grab') A.sfx('grab', { x }); else if (e.type === 'tech') { A.sfx('tech', { x }); U.call('Broken!', 620); } else if (e.type === 'counter') { A.sfx('counter', { x }); A.sfx('burst', { x }); }
      else if (e.type === 'hit') { const k = clamp(e.power / 130, 0.1, 1); A.sfx(e.multi ? 'multi' : 'hit', { x, k }); if (!e.multi || e.combo % 3 === 0) A.voice(o.who, 'hurt', x, k); if (k > 0.5 && !e.multi) A.cheer(k * 0.8); U.combo(e.who, Math.max(e.combo || 0, 1)); this.stats[e.who].combo = Math.max(this.stats[e.who].combo, e.combo || 1); }
      else if (e.type === 'block') A.sfx('block', { x });
      else if (e.type === 'finish') { const k = U.prompt(e.who); U.call(`Finish him!`, 1700, true); U.say(k ? `Finish him! Press ${k}.` : 'Finish him!'); A.sfx('finish'); A.cheer(1); A.dip(0.12); this.dipT = 0; }
      else if (e.type === 'spared') { U.prompt(null); A.dip(1); }
      else if (e.type === 'finisher') { U.prompt(null); U.cut(e.who, e.label); U.say(`${this.names[e.who]}: ${e.label}`); A.sfx('super'); A.voice(f.who, 'big', x); document.body.classList.add('cine'); }
      else if (e.type === 'beat') { if (e.n === 'pose') { this.winner(); A.dip(1); } else A.sfx({ grab: 'grab', whirl: 'whirl', launch: 'launch', splat: 'splat', lift: 'wings', dive: 'dive', crash: 'crash', land: 'thud' }[e.n], { x: 0 }); if (e.n === 'launch' || e.n === 'dive') A.voice(o.who, 'down', 0); if (e.n === 'whirl' || e.n === 'lift') A.voice(f.who, 'effort', 0, 1); if (e.n === 'splat' || e.n === 'crash') A.cheer(1.4); }
      else if (e.type === 'over') this.over(e); else if (e.type === 'done') this.done = 0.35;
    }
  }
  roundCall() { const n = this.F.round, last = this.F.f.every((f) => f.wins === 1); const t = n > 1 && last ? 'Last round' : `Round ${n}`; this.ui.call(t, 1000, true); this.ui.say(t); A.sfx('round'); }
  over(e) { const U = this.ui, w = e.winner, t = e.how === 'time' ? 'Time' : w === null ? 'Double K.O.' : 'K.O.'; U.call(t, 1500); if (e.how === 'ko') { A.sfx('ko'); A.cheer(1.3); this.slowT = this.calm ? 0 : 0.95; if (w !== null) A.voice(this.F.f[1 - w].who, 'down', this.F.f[1 - w].x); } else A.sfx('time'); A.dip(0.35); this.dipT = 1.6; this.after = { t: w === null ? 'Draw' : e.perfect ? 'Perfect!' : `${this.names[w]} wins`, w }; U.say(`${t.replace('K.O.', 'Knockout')}. ${this.after.t}`); }

  // ---------- every frame ----------
  frame(now) {
    requestAnimationFrame((n) => this.frame(n)); const raw = (now - this.last) / 1000; this.last = now; if (document.hidden || this.dead) return; this.input.poll(); if (this.paused) { if (this.still) { this.still = false; this.show.draw(); } return; } this.tick(clamp(raw, 0.0005, 0.07)); this.show.draw(); if (this.S.quality === 'auto') this.adapt(raw);
  }
  tick(real) {
    const F = this.F, play = this.mode === 'play'; if (this.slowT > 0) { this.slowT -= real; this.speed = this.slowT > 0.3 ? 0.28 : 0.28 + 0.72 * (1 - Math.max(0, this.slowT) / 0.3); } else this.speed = 1; if (this.dipT > 0 && (this.dipT -= real) <= 0 && play) A.dip(1);
    this.acc = Math.min(this.acc + real * this.speed, STEP * 5); let hurt = null; while (this.acc >= STEP) {
      this.acc -= STEP; F.f.forEach((f, i) => { this.was[i][0] = f.x; this.was[i][1] = f.y; }); if (F.phase === 'done') { for (const f of F.f) f.t++; if (F.fin) F.fin.t++; continue; } let a = 0, b = 0; if (play) { [a, b] = this.input.read(); if (this.brain) b = this.brain.step(); hurt = F.f.map((f) => f.hp); if (F.round === 1 && F.phase === 'ready' && F.pt > 12 && F.pt < 118 && (a | (this.solo ? 0 : b)) & (B.P | B.K | B.S)) F.pt = 118; }
      const L = F.step(a, b); if (!play) continue; F.f.forEach((f, i) => { const d = hurt[i] - f.hp; if (d > 0) this.stats[1 - i].dmg += d; }); this.events(L); if (F.phase === 'fight') this.secs += STEP; this.beats(F);
    }
    if (this.done > 0 && (this.done -= real) <= 0) this.finish();
    const k = this.acc / STEP; F.f.forEach((f, i) => { const w = this.was[i], far = Math.abs(f.x - w[0]) > 0.6; this.pos[i][0] = far ? f.x : w[0] + (f.x - w[0]) * k; this.pos[i][1] = far ? f.y : w[1] + (f.y - w[1]) * k; }); const held = F.stop > 0 || F.freeze > 0; if (F.fin) F.fin.k = held ? 1 : k; this.show.beat(this.calm ? 0.3 : A.beat(performance.now() / 1000)); this.show.update(held ? 0 : real * this.speed, real, F, this.pos); if (play) this.ui.bars(F, real);
  }
  winner() { const a = this.after, F = this.F; if (!a) return; this.after = null; this.ui.call(a.t, 1700, true, !!F.fin); if (a.w !== null) { A.sfx(this.solo && a.w === 1 ? 'lose' : 'win'); A.voice(F.f[a.w].who, 'big', F.f[a.w].x); A.cheer(1); } }
  // things that happen at set times: name cards, the round call, the winner's name, the last ten seconds
  beats(F) {
    const p = F.pt; if (F.phase === 'ready' && F.round === 1) { const cine = p < 118 && !this.calm; if (cine !== this.cine) { this.cine = cine; document.body.classList.toggle('cine', cine); } if (this.cardN === 0 && p >= 3) { this.cardN = 1; this.ui.card(0, 'anton'); A.voice('anton', 'big', -2); } if (this.cardN === 1 && p >= 62 && p < 116) { this.cardN = 2; this.ui.card(1, 'dotto'); A.voice('dotto', 'big', 2); } if (this.cardN < 3 && p >= 118) { this.cardN = 3; document.getElementById('card').getAnimations().forEach((a) => a.cancel()); this.roundCall(); } } else if (this.cine) { this.cine = false; document.body.classList.remove('cine'); }
    if (F.phase === 'over' && p === 78 && !F.fatal()) this.winner(); if (F.phase === 'finish' && p % 52 === 40) A.sfx('heart');
    if (F.phase === 'fight') { if (F.clock <= 600 && F.clock > 0 && F.clock % 60 === 0) A.sfx('tock'); const hot = F.clock < 900 || F.f.some((f) => f.hp < f.body.hp * 0.25) ? 1 : 0; if (hot !== this.heat) { this.heat = hot; A.push(hot); } }
  }
  // keeps the picture as sharp as this device can manage without dropping pictures. Lowers at once, raises only between rounds
  adapt(raw) {
    if (raw > 0.25) return; const s = this.slow, g = this.show; s.push(raw); if (s.length < 90) return; this.slow = []; const ms = (s.reduce((a, b) => a + b, 0) / s.length) * 1000, late = s.filter((x) => x > 0.024).length / s.length, [bad, fine] = this.touchy ? [22, 18.4] : [18.1, 17.2];
    if (ms > bad) { this.good = 0; if (this.raised) { this.raises = 9; this.raised = false; } if (g.scale > 0.62) { g.scale = Math.max(0.6, g.scale * clamp(Math.sqrt(16.7 / ms), 0.7, 0.92)); g.resize(); } else if (this.level > 0) { this.level--; g.scale = 0.85; g.setLevel(this.level); this.raises = 9; } return; }
    if (ms < fine && late < 0.03) this.good = (this.good || 0) + 1; else this.good = 0; if (this.good < 4 || (this.raises || 0) >= 5 || this.F.phase === 'fight') return;
    this.good = 0; const top = g.scale >= 0.98; if (top && this.level >= (this.touchy ? 1 : 2)) return; this.raises = (this.raises || 0) + 1; this.raised = true; if (!top) { g.scale = Math.min(1, g.scale * 1.12); g.resize(); } else { this.level++; g.scale = 0.9; g.setLevel(this.level); }
  }
}
export async function start(step) { const g = new Game(); await g.boot(step); return g; }
