// The computer player. It only ever presses the same buttons a person has. It sees the other fighter a fraction of a second
// late, misjudges things, and thinks in short plans; the difficulty sets how late, how often and how long.
// pace is how long each fighter dawdles between plans: Anton is restless, Dotto takes his time.
import { B } from './fight.js';
import { RULES } from './moves.js';

export const LEVELS = [
  { name: 'Easy', late: 27, block: 0.30, low: 0.35, punish: 0.18, air: 0.12, combo: 0.22, tech: 0.05, sup: 0.25, rest: [26, 62], busy: 0.52, pace: { anton: 0.78, dotto: 1.14 } },
  { name: 'Medium', late: 18, block: 0.55, low: 0.80, punish: 0.45, air: 0.45, combo: 0.78, tech: 0.25, sup: 0.6, rest: [14, 38], busy: 0.78, pace: { anton: 0.72, dotto: 1.17 } },
  { name: 'Hard', late: 11, block: 0.82, low: 0.84, punish: 0.86, air: 0.70, combo: 0.9, tech: 0.5, sup: 0.65, rest: [9, 24], busy: 0.94, pace: { anton: 0.87, dotto: 1.09 } },
];
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Plans are written as lists of [buttons, frames]. f forwards, b back, u up, d down, then P K S, T for throw, X for super.
const TAP = 3, PLANS = {
  in: [['f', 16]], out: [['b', 18]], wait: [['', 10]], dash: [['f', 3], ['', 3], ['f', 3], ['', 8]], hop: [['b', 3], ['', 3], ['b', 3], ['', 18]],
  jab: [['P', TAP]], kick: [['K', TAP]], heavy: [['fP', TAP]], sweep: [['dK', TAP]], poke: [['dP', TAP]], grab: [['T', TAP]], grabIn: [['f', 9], ['T', TAP]],
  special: [['S', TAP]], fwd: [['fS', TAP]], low: [['dS', TAP]], super: [['X', TAP]], lowIn: [['f', 8], ['dS', TAP]],
  leapK: [['uf', 5], ['', 20], ['K', TAP], ['', 12]], leapP: [['uf', 5], ['', 24], ['P', TAP], ['', 10]], up: [['u', 5], ['', 18], ['K', TAP]], guard: [['b', 16]], lowGuard: [['db', 20]],
};
// what each one likes to do at a distance, as weights
const TASTE = {
  anton: {
    far: { in: 26, dash: 14, special: 30, wait: 10, leapK: 6, out: 5 }, mid: { in: 18, dash: 12, leapK: 15, leapP: 6, heavy: 14, special: 9, out: 10, wait: 6, kick: 8, hop: 4 },
    near: { jab: 30, kick: 11, sweep: 13, poke: 9, grab: 12, low: 9, fwd: 6, heavy: 6, hop: 5, lowGuard: 6, guard: 4, up: 2 },
  },
  dotto: {
    far: { in: 34, special: 20, fwd: 14, dash: 10, wait: 10, leapK: 4 }, mid: { in: 22, heavy: 18, special: 11, fwd: 11, leapK: 9, kick: 10, dash: 8, wait: 6, guard: 5 },
    near: { jab: 28, kick: 11, sweep: 13, poke: 8, grab: 17, heavy: 9, low: 7, hop: 4, lowGuard: 6, guard: 4 },
  },
};
// follow-ups once a move has landed: [button plan, weight]
const NEXT = {
  anton: { p: { jab: 7, kick: 1, fwd: 1 }, p2: { kick: 4, fwd: 5, special: 1, jab: 2 }, k: { fwd: 5, special: 3 }, cp: { sweep: 3, fwd: 4, poke: 1 } },
  dotto: { p: { jab: 8, kick: 1 }, p2: { kick: 7, jab: 2 }, k: { low: 2, special: 2 }, cp: { sweep: 6 } },
};

export class Brain {
  constructor(fight, side, level = 1, seed = 1) { this.F = fight; this.side = side; this.L = typeof level === 'number' ? LEVELS[level] : level; this.r = rng(seed); this.past = []; this.q = []; this.serial = 0; this.lastT = 0; this.judged = -1; this.guard = 0; this.idle = 20; this.did = -1; this.my = 0; this.myT = 0; }
  pick(w) { let s = 0; for (const k in w) s += w[k]; let x = this.r() * s; for (const k in w) if ((x -= w[k]) <= 0) return k; return Object.keys(w)[0]; }
  chance(p) { return this.r() < p; }
  plan(n) { this.q = PLANS[n].map(([m, t]) => [m, t]); this.name = n; }
  mask(s, me) { const f = me.face > 0; let m = 0; for (const c of s) m |= c === 'f' ? (f ? B.R : B.L) : c === 'b' ? (f ? B.L : B.R) : { u: B.U, d: B.D, P: B.P, K: B.K, S: B.S, T: B.T, X: B.X }[c] || 0; return m; }
  step() {
    const F = this.F, me = F.f[this.side], o = F.f[1 - this.side], L = this.L; if (F.phase !== 'fight') { this.q = []; this.past = []; return F.phase === 'finish' && F.winner === this.side && F.pt > 96 && F.pt % 8 < 3 ? B.S : 0; }
    if (o.t < this.lastT || o.state !== this.lastS) this.serial++; this.lastT = o.t; this.lastS = o.state; if (me.t < this.myT || me.move !== this.myM) this.my++; this.myT = me.t; this.myM = me.move;
    this.past.push({ state: o.state, move: o.move, t: o.t, x: o.x, y: o.y, id: this.serial, hit: o.hit }); if (this.past.length > L.late) this.past.shift(); const seen = this.past[0], gap = Math.abs(o.x - me.x);
    if (F.freeze > 0 && F.star !== this.side) { if (this.judged !== 'super') { this.judged = 'super'; if (this.chance(L.block)) this.guard = F.tick + 170; } return this.mask('b', me); }
    if (me.state === 'held') { if (me.t === 4 && this.chance(L.tech)) return B.T; return 0; }
    if (['hit', 'fall', 'down', 'rise'].includes(me.state)) { this.q = []; this.idle = me.state === 'rise' ? 2 : 0; return me.state === 'rise' && this.chance(L.block) ? this.mask('db', me) : 0; }
    // something is coming: notice it, late, and decide once whether to deal with it
    if (seen.state === 'attack' && seen.id !== this.judged) {
      this.judged = seen.id; const m = o.moves[seen.move], left = m.s + m.a - seen.t - L.late; if (m && !m.grab && !m.counter && gap < 3.4 && left > -14 && this.chance(L.block)) { this.guard = F.tick + Math.max(6, left + 8) + (m.shot ? 40 : 0); this.lowG = m.lv === 'low' ? this.chance(L.low) : m.lv === 'high' ? !this.chance(L.low) : this.chance(0.35); }
      if (m?.grab && this.chance(L.tech)) this.plan('up');
    }
    if (F.shots.some((s) => s.side !== this.side && s.kind !== 'pool' && (o.x - me.x) * (s.x - me.x) > 0 && Math.abs(s.x - me.x) < 1.5) && this.guard < F.tick && this.shotT !== F.tick - 1 && this.chance(L.block * 0.5)) this.guard = F.tick + 24; this.shotT = F.tick;
    if (seen.state === 'air' && seen.y > 0.4 && gap < 2.1 && seen.id !== this.airJ) { this.airJ = seen.id; if (this.chance(L.air)) { if (me.who === 'anton') this.plan(this.chance(0.75) ? 'fwd' : 'guard'); else this.plan(this.chance(0.45) ? 'low' : this.chance(0.6) ? 'heavy' : 'guard'); } else if (this.chance(L.block)) { this.guard = F.tick + 24; this.lowG = false; } }
    if (me.state === 'guard') { this.guard = Math.max(this.guard, F.tick + 3); this.q = []; }
    if (this.guard > F.tick && !this.q.length && me.state !== 'attack') return this.mask(this.lowG ? 'db' : 'b', me);
    // my own hit has landed: carry on the combo, or stop there
    if (me.state === 'attack' && me.hit && this.did !== this.my) { this.did = this.my; const w = NEXT[me.who][me.move]; if (w && this.chance(me.hit === 2 ? L.combo : L.combo * 0.35)) { if (me.meter >= RULES.meter && me.hit === 2 && this.chance(L.sup * 0.6)) this.plan('super'); else this.plan(this.pick(w)); } }
    if (this.q.length) { const [m, n] = this.q[0]; if (n <= 1) this.q.shift(); else this.q[0][1]--; return this.mask(m, me); }
    if (me.state === 'attack' || F.stop > 0) return 0; if (this.idle > 0) { this.idle--; return this.drift ? this.mask(this.drift, me) : 0; }
    // they missed something and are stuck: hit them for it
    if (seen.state === 'attack' && !seen.hit && gap < 1.75 && seen.id !== this.pun) { const m = o.moves[seen.move]; this.pun = seen.id; if (m && seen.t > m.s + m.a - 2 && this.chance(L.punish)) { this.plan(gap < 1.35 ? (this.chance(0.3) && me.who === 'anton' ? 'low' : 'jab') : 'heavy'); return 0; } }
    if (o.state === 'down' || o.state === 'rise') { this.idle = 6; this.drift = gap > 1.5 ? 'f' : ''; return 0; }
    this.drift = ''; const T = TASTE[me.who]; if (!this.chance(L.busy)) { this.idle = Math.floor(L.pace[me.who] * (10 + this.r() * 26)); this.drift = this.chance(0.4) ? 'b' : this.chance(0.4) ? 'f' : ''; return 0; }
    if (me.meter >= RULES.meter && gap < (me.who === 'anton' ? 2.4 : 1.7) && this.chance(L.sup * 0.18)) { this.plan('super'); return 0; }
    this.plan(this.pick(gap > 2.5 ? T.far : gap > 1.42 ? T.mid : T.near)); this.idle = Math.floor(L.pace[me.who] * (L.rest[0] + this.r() * (L.rest[1] - L.rest[0]))); return 0;
  }
}
