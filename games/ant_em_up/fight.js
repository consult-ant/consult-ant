// The rules of the fight. No graphics, no clock and no randomness in here: it moves on one sixtieth of a second for every
// step(), and the same presses always give the same fight. That lets tools/ant_em_up/fight-test.mjs play thousands of them.
import { BODY, FINISH, MOVES, SPECIALS, RULES as R } from './moves.js';

export const B = { L: 1, R: 2, U: 4, D: 8, P: 16, K: 32, S: 64, T: 128, X: 256 };   // T and X: throw and super on one button
const BTN = ['U', 'P', 'K', 'S', 'T', 'X'], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CALM = new Set(['idle', 'walk', 'crouch', 'block']);      // free to do anything
export const SWARM = 6;                                          // how long the column of worker ants is
const hits = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const place = (f, b) => (f.face > 0 ? [f.x + b[0], f.y + b[1], f.x + b[2], f.y + b[3]] : [f.x - b[2], f.y + b[1], f.x - b[0], f.y + b[3]]);

function fighter(who, side) {
  return { who, side, body: BODY[who], moves: MOVES[who], hp: BODY[who].hp, meter: 0, wins: 0, ...fresh(side) };
}
function fresh(side) {
  const face = side ? -1 : 1;
  return { x: -face * R.start, y: 0, vx: 0, vy: 0, kx: 0, face, state: 'idle', t: 0, move: null, hit: 0, stun: 0, combo: 0, comboDmg: 0, scale: 1, jug: 0, slow: 0, safe: 0, low: false, dir: 0, spent: false, grab: null, in: 0, was: 0, buf: { U: 0, P: 0, K: 0, S: 0, T: 0, X: 0 }, at: { P: -99, K: -99, S: -99, L: -99, R: -99 }, tap: 0, air: '' };
}

export class Fight {
  constructor(a = 'anton', b = 'dotto', o = {}) {
    this.f = [fighter(a, 0), fighter(b, 1)]; this.o = { rounds: R.rounds, seconds: R.seconds, ready: R.ready, over: R.over, finish: true, ...o }; this.round = 0; this.fin = null; this.tick = 0; this.nextRound();
  }
  nextRound() {
    this.round++; for (const f of this.f) Object.assign(f, fresh(f.side), { hp: f.body.hp }); this.shots = []; this.clock = this.o.seconds * 60; this.stop = 0; this.freeze = 0; this.star = null; this.scored = false; this.phase = 'ready'; this.pt = 0; this.winner = null; this.events = []; this.emit('round', { n: this.round });
  }
  emit(type, d) { this.events.push({ type, ...d }); }

  // one sixtieth of a second. a and b are the buttons each player is holding
  step(a = 0, b = 0) {
    this.events = []; this.tick++; const F = this.f; if (this.phase === 'done') return this.events;
    F.forEach((f, i) => this.press(f, i ? b : a));
    if (this.freeze > 0) { this.freeze--; return this.events; }        // everything holds its breath for a super
    if (this.stop > 0) { this.stop--; return this.events; }            // and for an instant when a hit lands
    this.pt++;
    if (this.phase === 'ready' && this.pt >= this.o.ready) { this.phase = 'fight'; this.pt = 0; this.emit('fight'); }
    for (const f of F) this.face(f);
    for (const f of F) if (this.phase === 'fight') this.decide(f); else this.rest(f);
    for (const f of F) this.move(f);
    this.apart(); for (const s of this.shots) this.fly(s); this.shots = this.shots.filter((s) => !s.dead);
    if (this.phase === 'fight') { this.contact(); if (F.some((f) => f.hp <= 0)) this.knockout(); else if (--this.clock <= 0) this.timeUp(); }
    else if (this.phase === 'over') { if (this.fatal() && this.pt >= FINISH.call && this.offer()) return this.events; if (this.pt >= this.o.over) this.settle(); }
    else if (this.phase === 'finish') { if (this.pt >= FINISH.wait) this.spare(); }
    else if (this.phase === 'finisher') this.finishing();
    return this.events;
  }

  // ---------- buttons ----------
  press(f, now) {
    const T = this.tick, new_ = now & ~f.was; f.was = now; f.in = this.phase === 'fight' ? now : 0; if (this.phase === 'finish' && f.side === this.winner && this.pt > 24 && new_ & (B.S | B.X)) return this.finisher(f); if (this.stop <= 0 && this.freeze <= 0) for (const k of BTN) if (f.buf[k] > 0) f.buf[k]--;
    if (this.phase !== 'fight') return;
    for (const k of BTN) if (new_ & B[k]) { f.buf[k] = R.buffer; f.at[k] = T; }
    const near = (p, q) => (new_ & (B[p] | B[q])) && Math.abs(f.at[p] - f.at[q]) <= R.both;
    if (near('P', 'K')) f.buf.T = R.buffer; if (near('K', 'S') && f.meter >= R.meter) f.buf.X = R.buffer;
    for (const k of ['L', 'R']) if (new_ & B[k]) { f.tap = T - f.at[k] <= R.tap ? (k === 'R' ? 1 : -1) : 0; f.at[k] = f.tap ? -99 : T; f.tapAt = T; f.at[k === 'L' ? 'R' : 'L'] = -99; }
  }
  held(f, k) { return (f.in & B[k]) !== 0; }
  dir(f) { return ((f.in & B.R ? 1 : 0) - (f.in & B.L ? 1 : 0)) * f.face; }        // 1 towards the way they face, -1 away
  other(f) { return this.f[1 - f.side]; }
  face(f) { const o = this.other(f); if ((CALM.has(f.state) || (f.state === 'land' && f.t < 2)) && o.x !== f.x) f.face = o.x > f.x ? 1 : -1; }
  take(f, k) { if (f.buf[k] > 0) { f.buf[k] = 0; if (k === 'T') f.buf.P = f.buf.K = 0; if (k === 'X') f.buf.K = f.buf.S = 0; return true; } return false; }

  // ---------- what a fighter does next ----------
  set(f, state, d = {}) { f.state = state; f.t = 0; f.move = null; f.dir = 0; Object.assign(f, d); }
  begin(f, id) {
    const m = f.moves[id]; this.set(f, 'attack', { move: id, hit: 0, low: !!m.low, spent: false, vx: 0, grab: null }); if (m.air) f.air = id; if (id !== 'burstgo') this.emit('swing', { who: f.side, move: id });
    if (m.sp === 2) { f.meter = 0; this.freeze = 54; this.star = f.side; this.emit('super', { who: f.side, label: m.label }); } else if (m.label) this.emit('special', { who: f.side, move: id, label: m.label });
  }
  wants(f, cancel) {       // a special, throw or super asked for in the last few frames
    const s = SPECIALS[f.who], d = this.dir(f); if (f.meter >= R.meter && this.take(f, 'X')) return s.x; if (!cancel && this.take(f, 'T')) return 'throw';
    if (this.take(f, 'S')) return this.held(f, 'D') ? s.d : d > 0 ? s.f : s.n; return null;
  }
  decide(f) {
    const d = this.dir(f), down = this.held(f, 'D'), M = f.moves; if (f.safe > 0) f.safe--; if (f.slow > 0) f.slow--;
    if (f.state === 'attack') {
      const m = M[f.move], T = this.tick;
      if (f.t <= R.both && !f.grab && !m.air && m.sp !== 2 && f.move !== 'burstgo') { if (f.meter >= R.meter && this.take(f, 'X')) return this.begin(f, SPECIALS[f.who].x); if (!m.sp && !m.grab && this.take(f, 'T')) return this.begin(f, 'throw'); }     // two buttons rarely land on the same instant
      if (f.hit && !m.air && f.t <= m.s + m.a + 9) { if (m.next) for (const k of ['P', 'K']) if (m.next[k] && f.buf[k] > 0 && T - f.at[k] < 24) { this.take(f, k); return this.begin(f, m.next[k]); } if (m.cancel) { const w = this.wants(f, true); if (w) return this.begin(f, w); } }
      return;
    }
    if (f.state === 'air') { if (!f.air) { if (this.take(f, 'P')) this.begin(f, 'jp'); else if (this.take(f, 'K')) this.begin(f, 'jk'); } return; }
    if (f.state === 'dash' && f.t >= 5) { const w = this.wants(f); if (w) return this.begin(f, w); if (this.take(f, 'P')) return this.begin(f, 'fp'); if (this.take(f, 'K')) return this.begin(f, down ? 'ck' : 'k'); }
    const free = CALM.has(f.state) || (f.state === 'land' && f.t >= 2); if (!free) return;
    const w = this.wants(f); if (w) return this.begin(f, w);
    if (this.take(f, 'P')) return this.begin(f, down ? 'cp' : d > 0 ? 'fp' : 'p'); if (this.take(f, 'K')) return this.begin(f, down ? 'ck' : 'k'); if (f.state === 'land') return;
    if (f.buf.U > 0 || this.held(f, 'U')) { f.buf.U = 0; return this.set(f, 'squat', { dir: d }); }
    if (f.tap && this.tick - f.tapAt < 9) { const t = f.tap * f.face; f.tap = 0; if (!down) return this.set(f, t > 0 ? 'dash' : 'hop'); }
    if (d < 0 && this.danger(f)) { if (f.state !== 'block') this.set(f, 'block'); f.low = down; return; }
    if (down) { if (f.state !== 'crouch') this.set(f, 'crouch'); f.low = true; return; }
    f.low = false; if (d) { if (f.state !== 'walk' || f.dir !== d) this.set(f, 'walk', { dir: d }); } else if (f.state !== 'idle') this.set(f, 'idle');
  }
  rest(f) { if (CALM.has(f.state) && f.state !== 'idle') this.set(f, 'idle', { low: false }); if (this.phase === 'finish' && f.state === 'idle' && f.side !== this.winner) this.set(f, 'dizzy'); if (this.phase === 'over' && f.state === 'idle' && this.pt > 60 && !this.fatal()) { if (this.winner === f.side) this.set(f, 'win'); else if (this.winner !== null) this.set(f, 'lose'); } }
  danger(f) {              // is something coming that is worth raising a guard for?
    const o = this.other(f), gap = Math.abs(o.x - f.x); if (o.state === 'attack') { const m = o.moves[o.move]; if (!m.grab && !m.counter && o.t < m.s + m.a + 2 && gap < (m.sp ? 3.2 : 2.1)) return true; }
    return this.shots.some((s) => s.side !== f.side && Math.abs(s.x - f.x) < (s.kind === 'acid' ? 2.0 : 2.6) && s.kind !== 'pool');
  }

  // ---------- moving ----------
  move(f) {
    const S = f.body, slow = f.slow > 0 ? 0.6 : 1, on = f.state; f.t++; f.x += f.kx; f.kx *= 0.86; if (Math.abs(f.kx) < 0.002) f.kx = 0;
    if (on === 'walk') f.x += f.face * (f.dir > 0 ? S.walk : -S.back) * slow;
    else if (on === 'dash') { const k = f.t / R.dash; f.x += f.face * S.dash * slow * (k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45); if (f.t >= R.dash) this.set(f, 'idle'); }
    else if (on === 'hop') { const k = f.t / R.hop; f.x -= f.face * S.hop * slow * (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5); if (f.t >= R.hop) this.set(f, 'idle'); }
    else if (on === 'squat') { if (f.t >= R.squat) { const d = f.dir; this.set(f, 'air', { vy: S.jump, vx: d * f.face * S.fly * slow, air: '' }); f.jumpDir = d; this.emit('jump', { who: f.side }); } }
    else if (on === 'air') { if (this.drop(f)) this.set(f, 'land'); }
    else if (on === 'land') { if (f.t >= (f.air ? R.land + 3 : R.land)) this.set(f, 'idle', { air: '' }); }
    else if (on === 'attack') this.act(f, f.moves[f.move]);
    else if (on === 'hit' || on === 'guard') { if (--f.stun <= 0) { this.set(f, this.held(f, 'D') ? 'crouch' : 'idle'); this.freeCombo(f); } }
    else if (on === 'fall') { if (this.drop(f)) { this.emit('thud', { who: f.side, x: f.x, hard: f.vy < -0.1 }); f.vx *= 0.35; f.kx = f.vx; this.set(f, 'down', { vx: 0 }); this.freeCombo(f); } }
    else if (on === 'down') { if (f.t >= R.down && f.hp > 0 && (this.phase !== 'over' || f.side === this.winner)) this.set(f, 'rise', { low: false }); }
    else if (on === 'rise') { if (f.t >= R.rise) { this.set(f, 'idle'); f.safe = 9; f.jug = 0; } }
    else if (on === 'held') this.carried(f);
    f.x = clamp(f.x, -R.wall, R.wall);
  }
  freeCombo(f) { if (f.combo > 1) this.emit('combo', { who: 1 - f.side, n: f.combo, dmg: f.comboDmg }); f.combo = 0; f.comboDmg = 0; f.scale = 1; if (f.state !== 'down') f.jug = 0; }
  drop(f) { f.x += f.vx; f.y += f.vy; f.vy -= f.body.g; if (f.y <= 0 && f.vy < 0) { f.y = 0; return true; } return false; }

  // an attack, frame by frame
  act(f, m) {
    const t = f.t, end = m.s + m.a + m.r, o = this.other(f); if (m.go && t >= m.go[0] && t <= m.go[1]) f.x += f.face * m.go[2] * (f.slow ? 0.8 : 1);
    if (f.grab) return this.carry(f, m);
    if (m.air) { if (this.drop(f)) return this.set(f, 'land'); if (t >= end) this.set(f, 'air', { air: f.move || 'jp' }); return; }
    if (m.shot && t === m.s) this.shoot(f, m);
    if (m.rise) { if (t === m.rise[0]) { f.vy = m.rise[1]; f.vx = f.face * m.rise[2]; } if (t >= m.rise[0] && (f.y > 0 || f.vy > 0)) { if (this.drop(f)) { f.vy = f.vx = 0; f.y = 0; this.emit('thud', { who: f.side, x: f.x }); } if (t >= end - 6 && f.y > 0) return void f.t--; } }
    if (f.move === 'roll') {
      if (t > m.s && t <= m.s + m.a && !f.hit) { f.x += f.face * 0.112; if (Math.abs(f.x) >= R.wall) f.t = m.s + m.a; }
      if (f.hit === 1 && !f.spent) { f.spent = true; f.vx = -f.face * 0.045; f.vy = 0.075; f.y = 0.001; f.t = m.s + m.a - 6; } if (f.hit === 2 && !f.spent) { f.spent = true; f.t = Math.max(f.t, m.s + m.a); }
      if (f.y > 0) { if (this.drop(f)) f.vy = f.vx = 0; }
    }
    if (f.move === 'slam') {
      if (t === 8) { f.vy = 0.190; const gap = clamp((o.x - f.x) * f.face, 0.2, 2.5); f.vx = f.face * gap / 29; this.emit('wings', { who: f.side }); }
      if (t >= 8 && !f.spent) { if (t > 24 && t < 32) { f.vy = Math.min(f.vy, 0.01); f.vx *= 0.9; } if (t === 32) f.vy = -0.12; if (this.drop(f)) { f.spent = true; f.vy = f.vx = 0; f.t = m.s + m.a; this.emit('slam', { who: f.side, x: f.x }); } else if (t >= m.s + m.a - 1) f.t--; }
    }
    if (f.t >= end) { f.y = 0; this.set(f, this.held(f, 'D') ? 'crouch' : 'idle', { vy: 0, vx: 0 }); }
  }

  // ---------- throws ----------
  carry(f, m) {
    const o = this.other(f), g = f.grab; g.t++; f.t = m.s;
    if (m.grab === 'toss' && g.t <= R.tech && o.buf.T > 0) { o.buf.T = 0; f.grab = null; for (const p of [f, o]) { this.set(p, 'hit', { stun: 14, y: 0 }); p.kx = -p.face * 0.085; } this.emit('tech', { x: (f.x + o.x) / 2, y: 1.1 }); return; }
    if (g.t >= m.held) { f.grab = null; f.t = m.s + m.a + (m.grab === 'lift' ? 8 : 4); o.grab = null; const back = m.down[0] < 0; if (back) f.face = -f.face; const dir = f.face; this.set(o, 'fall', { vx: dir * Math.abs(m.down[0]), vy: m.down[1], face: -dir, jug: R.juggle }); o.y = Math.max(o.y, 0.35); this.harm(f, o, { dmg: m.dmg, stop: 10 }, true); this.emit('hit', { who: f.side, x: o.x, y: o.y + 0.9, power: m.dmg, move: f.move, down: true }); }
  }
  carried(o) {             // the other half of a throw: held at the thrower's side, or right over his head
    const f = this.other(o), g = f.grab; if (!g || f.state !== 'attack') { o.y = Math.max(0, o.y); this.set(o, 'fall', { vx: 0, vy: 0, jug: R.juggle }); return; }
    const m = f.moves[f.move], k = g.t / m.held, e = (a, b) => { const v = clamp((k - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, gap = f.body.half + o.body.half;
    if (m.grab === 'lift') { o.x = f.x + f.face * gap * (1 - e(0.12, 0.42)) + f.face * 0.5 * e(0.8, 1); o.y = 1.05 * e(0.12, 0.42); } else if (m.down[0] < 0) { o.x = f.x + f.face * gap * (1 - 1.7 * e(0.35, 1)); o.y = 0.55 * Math.sin(Math.PI * Math.min(1, e(0.3, 1) * 0.8)); } else { o.x = f.x + f.face * gap * (1 - 0.5 * e(0.1, 0.4) + 0.6 * e(0.6, 1)); o.y = 0.5 * e(0.15, 0.5); }
    o.x = clamp(o.x, -R.wall, R.wall); o.face = -f.face;
  }

  // ---------- things in flight ----------
  shoot(f, m) {
    const d = f.face, base = { side: f.side, t: 0, hits: 0, wait: 0, dir: d, kind: m.shot, who: f.who };
    if (m.shot === 'acid') this.shots.push({ ...base, x: f.x + d * 0.30, y: 1.42, vx: d * 0.070, vy: 0.056 });
    if (m.shot === 'swarm') this.shots.push({ ...base, x: f.x - d * 0.5, y: 0, vx: d * 0.15 }); if (m.shot === 'twister') this.shots.push({ ...base, x: f.x + d * 0.5, y: 0, vx: d * 0.052 });
    this.emit('shoot', { who: f.side, kind: m.shot, x: f.x, dir: d });
  }
  fly(s) {
    s.t++; s.x += s.vx || 0; if (s.wait > 0) s.wait--;
    if (s.kind === 'acid') { s.y += s.vy; s.vy -= 0.0042; if (s.y <= 0.05) { s.dead = true; if (Math.abs(s.x) < R.wall + 0.3) { this.shots.push({ kind: 'pool', side: s.side, x: s.x, y: 0, t: 0, wait: 0, dir: s.dir }); this.emit('splash', { x: s.x }); } } }
    if (s.kind === 'pool' && s.t > 110) s.dead = true; if (s.kind === 'swarm' && s.t > 110) s.dead = true; if (s.kind === 'twister') { s.vx *= s.t > 60 ? 0.96 : 1; if (s.t > 110) s.dead = true; }
  }
  box(s) { return s.kind === 'acid' ? [s.x - 0.2, s.y - 0.18, s.x + 0.2, s.y + 0.18] : s.kind === 'pool' ? [s.x - 0.42, 0, s.x + 0.42, 0.2] : s.kind === 'swarm' ? (s.dir > 0 ? [s.x - SWARM, 0, s.x, 0.85] : [s.x, 0, s.x + SWARM, 0.85]) : [s.x - 0.62, 0, s.x + 0.62, 2.7]; }

  // ---------- who touches whom ----------
  hurt(f) {
    if (f.state === 'down' || f.state === 'rise' || f.state === 'held' || f.grab) return null; const S = f.body, m = f.state === 'attack' ? f.moves[f.move] : null; let b = f.state === 'air' || f.state === 'fall' || (m && m.air) ? S.air : f.low || f.state === 'squat' ? S.crouch : S.stand;
    if (f.move === 'roll' && f.t > 8) b = [-0.5, 0, 0.5, 1.15]; else if (m && m.box && m.ext !== 0 && f.t > m.s - 3 && f.t < m.s + m.a + 6) b = [b[0], b[1], Math.max(b[2], b[2] + (m.box[2] - b[2]) * 0.45), b[3]]; return place(f, b);
  }
  immune(f, what) { const i = f.state === 'attack' && f.moves[f.move].inv; return !!(i && f.t >= i[0] && f.t <= i[1] && (i[2] === 'all' || i[2] === what)) || (f.state === 'hop' && f.t < 7 && what !== 'throw'); }
  contact() {
    const L = [];
    for (const f of this.f) {
      const o = this.other(f); if (f.state !== 'attack' || f.hit || f.grab) continue; const m = f.moves[f.move]; if (!m.box || f.t <= m.s || f.t > m.s + m.a) continue; if (f.move === 'slam' && (f.vy > 0 || f.spent)) continue;
      const h = this.hurt(o), b = place(f, m.box); if (!h || !hits(b, h)) continue;
      if (m.grab) { if (o.y > 0 || o.safe || ['hit', 'guard', 'fall', 'squat', 'air'].includes(o.state) || this.immune(o, 'throw')) continue; L.push([f, o, m, b, h, 'grab']); } else if (!this.immune(o, 'hit') && !(o.state === 'fall' && o.jug >= R.juggle)) L.push([f, o, { id: f.move, ...m }, b, h, 'hit']);
    }
    // two throws at once cancel out; otherwise a strike beats a throw, and two strikes both land
    if (L.length === 2 && L.every((x) => x[5] === 'grab')) { for (const [f] of L) { this.set(f, 'hit', { stun: 14 }); f.kx = -f.face * 0.085; } this.emit('tech', { x: (this.f[0].x + this.f[1].x) / 2, y: 1.1 }); return; }
    const hit = L.some((x) => x[5] === 'hit'); for (const [f, o, m, b, h, kind] of L) { if (kind === 'grab') { if (hit) continue; f.hit = 2; f.grab = { t: 0 }; this.set(o, 'held', { vx: 0, vy: 0 }); o.kx = 0; this.emit('grab', { who: f.side, move: f.move, x: (f.x + o.x) / 2, y: 1.1 }); } else { const x = clamp((Math.max(b[0], h[0]) + Math.min(b[2], h[2])) / 2, Math.min(f.x, o.x) - 0.2, Math.max(f.x, o.x) + 0.2), y = (Math.max(b[1], h[1]) + Math.min(b[3], h[3])) / 2; this.strike(f, o, m, x, y, f.x); } }
    for (const s of this.shots) this.graze(s);
  }
  graze(s) {
    const o = this.f[1 - s.side], f = this.f[s.side]; if (s.wait || s.dead) return; const h = this.hurt(o), b = this.box(s);
    if (!h || !hits(b, h)) return; if (this.immune(o, 'shot')) { if (s.kind === 'acid') { s.dead = true; this.emit('fizz', { x: s.x, y: s.y }); } return; } const x = clamp(s.x, h[0], h[2]);
    if (s.kind === 'pool') { if (o.y > 0 || o.state === 'fall') return; s.wait = 12; this.harm(f, o, { dmg: 5 }, true); this.emit('sizzle', { x: s.x, who: o.side }); return; }
    if (s.kind === 'acid') { s.dead = true; this.strike(f, o, { dmg: f.moves.spray.dmg, stun: 24, guard: 15, push: 0.075, stop: 7, chip: 0.12, shot: 1, id: 'spray' }, x, s.y, o.x - s.dir); return; }
    const n = 8; if (s.hits >= n) return; if (o.state === 'fall' && !s.hits && o.jug >= R.juggle) return; s.hits++; s.wait = s.kind === 'swarm' ? 5 : 9; const last = s.hits === n; if (s.kind === 'twister') s.vx *= 0.7;
    this.strike(f, o, { dmg: f.moves.super.dmg, stun: 22, guard: 18, push: s.kind === 'swarm' ? 0.03 : 0.002, stop: last ? 14 : 3, chip: 0.15, shot: 1, multi: 1, down: last ? [0.09, 0.115] : null, id: 'super' }, x, s.kind === 'swarm' ? 0.6 : 1.1, o.x - s.dir);
  }
  strike(f, o, m, x, y, from) {
    const id = m.id; if (!m.shot) f.hit = 2;
    const c = o.state === 'attack' && o.moves[o.move].counter; if (c && o.t > o.moves[o.move].s && o.t <= o.moves[o.move].s + o.moves[o.move].a) { if (m.shot) { this.emit('absorb', { who: o.side, x, y }); return; } f.hit = 1; this.stop = 14; this.emit('counter', { who: o.side, x, y }); o.face = f.x > o.x ? 1 : -1; this.begin(o, c); return; }
    // blocking: hold away from wherever the hit came from, at the right height
    const away = from < o.x ? B.R : B.L, can = (CALM.has(o.state) || o.state === 'guard' || (o.state === 'land' && o.t >= 2)) && o.y === 0, crouch = this.held(o, 'D');
    if (can && o.in & away && !(m.lv === 'low' && !crouch) && !(m.lv === 'high' && crouch)) {
      if (!m.shot) f.hit = 1; const d = Math.max(0, Math.round(m.dmg * (m.chip || 0))); o.hp = Math.max(1, o.hp - d); this.set(o, 'guard', { stun: m.guard, low: crouch }); this.shove(f, o, m, from, 0.85); f.meter = Math.min(R.meter, f.meter + m.dmg * R.gain * (m.multi ? 0 : 0.5)); o.meter = Math.min(R.meter, o.meter + m.dmg * R.take * 0.5); this.stop = Math.max(this.stop, Math.round((m.stop || 6) * 0.7)); this.emit('block', { who: f.side, x, y, power: m.dmg, move: id }); return;
    }
    const back = from < o.x ? 1 : -1, air = o.y > 0 || o.state === 'fall', counter = o.state === 'attack' && o.t <= (o.moves[o.move].s + o.moves[o.move].a) && !o.hit, tired = o.combo + 1 >= R.longest && !m.multi; if (o.state === 'fall') o.jug++;
    this.harm(f, o, m, false, counter); this.shove(f, o, m, from, 1); o.grab = null;
    if (o.hp <= 0) this.set(o, 'fall', { vx: back * Math.max(0.06, m.down?.[0] || 0), vy: Math.max(0.085, m.down?.[1] || 0), face: -back });
    else if (m.down || air || tired) this.set(o, 'fall', { vx: back * (m.down ? m.down[0] : 0.04), vy: (m.down ? m.down[1] : 0.07) * o.body.weight, face: -back, jug: m.down && !air ? 0 : o.jug });
    else this.set(o, 'hit', { stun: Math.max(8, m.stun + (counter ? 4 : 0) - Math.max(0, o.combo - 4) * 2), low: crouch && can, y: 0, high: y > 1.15 });
    if (m.slow) o.slow = m.slow; this.emit('hit', { who: f.side, x, y, power: m.dmg, move: id, counter, down: !!m.down, air, combo: o.combo, multi: m.multi });
  }
  shove(f, o, m, from, k) { const d = from < o.x ? 1 : -1, v = (m.push || 0) * k * (o.body.weight + 0.06); if (Math.abs(o.x + d * 0.25) >= R.wall && !m.shot && f.y === 0) f.kx = -d * v * 1.05; else o.kx = d * v; }
  harm(f, o, m, flat, counter) {
    const n = flat ? 1 : Math.max(R.least, R.scale ** Math.max(0, o.combo)); if (!flat || m.stop) o.combo++; const d = Math.round(m.dmg * (m.multi ? Math.max(0.6, n) : n) * (counter ? 1.12 : 1)); o.hp -= d; if (!flat || m.stop) o.comboDmg += d; if (m.stop) this.stop = Math.max(this.stop, m.stop);
    if (!m.multi && !(flat && !m.stop)) { f.meter = Math.min(R.meter, f.meter + d * R.gain); o.meter = Math.min(R.meter, o.meter + d * R.take); } if (flat && !m.stop) o.hp = Math.max(1, o.hp); o.hp = Math.max(0, o.hp);
  }

  // ---------- keeping them apart and on the stage ----------
  apart() {
    const [a, b] = this.f; if (a.state === 'held' || b.state === 'held') return; const lim = (a.x + b.x) / 2; if (Math.abs(a.x - b.x) > R.apart) for (const f of this.f) f.x = clamp(f.x, lim - R.apart / 2, lim + R.apart / 2);
    if (['down', 'fall'].includes(a.state) || ['down', 'fall'].includes(b.state)) return; const ha = place(a, a.y > 0 ? a.body.air : a.low ? a.body.crouch : a.body.stand), hb = place(b, b.y > 0 ? b.body.air : b.low ? b.body.crouch : b.body.stand); if (ha[1] >= hb[3] || hb[1] >= ha[3]) return;
    const need = a.body.half + b.body.half, gap = Math.abs(a.x - b.x); if (gap >= need) return; const dir = a.x === b.x ? -a.face : a.x < b.x ? -1 : 1, push = Math.min((need - gap) / 2, 0.09);
    a.x += dir * push; b.x -= dir * push; for (const [p, q, s] of [[a, b, -dir], [b, a, dir]]) if (Math.abs(p.x) > R.wall) { q.x += s * Math.min(Math.abs(p.x) - R.wall, 0.12); p.x = clamp(p.x, -R.wall, R.wall); }
    for (const f of this.f) f.x = clamp(f.x, -R.wall, R.wall);
  }

  // ---------- the round ----------
  knockout() { const [a, b] = this.f; this.end(a.hp <= 0 && b.hp <= 0 ? null : a.hp <= 0 ? 1 : 0, 'ko'); }
  timeUp() { const k = this.f.map((f) => f.hp / f.body.hp); this.end(Math.abs(k[0] - k[1]) < 0.001 ? null : k[0] > k[1] ? 0 : 1, 'time'); }
  end(w, how) { this.phase = 'over'; this.pt = 0; this.winner = w; this.how = how; this.shots = this.shots.filter((s) => s.kind !== 'acid'); this.emit('over', { winner: w, how, perfect: w !== null && this.f[w].hp === this.f[w].body.hp }); }
  // ---------- the finisher ----------
  // has that round won somebody the match, with the finisher still to come?
  fatal() { return this.o.finish && this.phase === 'over' && !this.scored && this.winner !== null && this.f[this.winner].wins + 1 >= this.o.rounds; }
  offer() { const w = this.f[this.winner], l = this.other(w); if (w.y > 0 || !['down', 'idle'].includes(l.state) || w.state !== 'idle') return false; this.score(); this.phase = 'finish'; this.pt = 0; this.shots = []; this.set(l, l.state === 'down' ? 'rise' : 'dizzy', { low: false }); this.emit('finish', { who: w.side }); return true; }
  finisher(w) { const l = this.other(w); this.phase = 'finisher'; this.pt = 0; this.fin = { side: w.side, t: 0 }; w.face = l.x === w.x ? w.face : l.x > w.x ? 1 : -1; l.face = -w.face; this.set(w, 'finisher'); this.set(l, 'doomed'); w.kx = l.kx = 0; this.freeze = 54; this.star = w.side; this.emit('finisher', { who: w.side, label: FINISH[w.who].label }); }
  finishing() { const f = this.fin, S = FINISH[this.f[f.side].who], n = S.beats[++f.t]; if (n) { this.emit('beat', { who: f.side, n }); if (n === 'launch') this.stop = 9; if (n === 'crash') this.stop = 11; } if (f.t >= S.end) this.settle(); }
  spare() { const l = this.f[1 - this.winner]; this.phase = 'over'; this.pt = 40; if (l.state !== 'fall') this.set(l, 'fall', { vx: -l.face * 0.02, vy: 0.045 }); l.hp = 0; this.emit('spared', { who: this.winner }); }
  score() { const F = this.f; if (this.scored) return; this.scored = true; if (this.winner === null) for (const f of F) f.wins++; else F[this.winner].wins++; }
  settle() {
    const F = this.f; this.score(); const top = this.o.rounds; if (F.some((f) => f.wins >= top)) { this.phase = 'done'; this.champion = F[0].wins >= top && F[1].wins >= top ? null : F[0].wins >= top ? 0 : 1; this.emit('done', { winner: this.champion }); } else this.nextRound();
  }
}
