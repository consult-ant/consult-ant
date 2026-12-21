// The computer colonies. Each acts only through sim.command() and only on what its own ants have
// seen, pays full price for everything, and gets no free sugar. Difficulty (LEVELS) sets how often it
// thinks and how well it plans; style (STYLES) sets what it likes to build.
import { SIZE, TICK, BUILDINGS, UNITS, LEVELS, STYLES, LENS, UNIT_CAP, WING_SLOTS } from './data.js';
import { rng } from './map.js';

export class AI {
  constructor(sim, pid, seed = 1) {
    this.s = sim; this.p = sim.players[pid]; this.L = LEVELS[this.p.level]; this.S = STYLES[this.p.style]; this.rand = rng(seed * 7919 + pid * 31 + 5);
    this.next = 20 + pid * 7; this.wave = new Set(); this.goal = null; this.waveAt = this.L.wave * this.S.wave; this.defending = 0; this.scout = 0; this.lastWave = 0; this.waveSize = 0;
    const q = this.p.start, c = SIZE / 2, d = Math.hypot(c - q.x, c - q.y); this.home = { x: q.x + 0.5, y: q.y + 0.5 }; this.front = { x: (c - q.x) / d, y: (c - q.y) / d }; // the way to the middle
  }
  cmd(c) { return this.s.command(this.p.id, c); }
  step() { if (this.p.alive && !this.s.over && this.s.tick >= this.next) { this.next = this.s.tick + Math.round(this.L.think * TICK * (0.85 + this.rand() * 0.3)); this.think(); } }
  think() {
    const s = this.s, p = this.p; this.mineB = s.buildings.filter((b) => b.owner === p.id); this.mineU = s.units.filter((u) => u.owner === p.id);
    this.army = this.mineU.filter((u) => u.type !== 'worker' && !u.air); this.wings = this.mineU.filter((u) => u.air); this.workers = this.mineU.filter((u) => u.type === 'worker');
    this.foes = s.players.filter((q) => q.alive && q !== p); if (!this.foes.length) return;
    this.dig(); this.raise(); this.mend(); this.defend(); this.fight(); this.air(); this.burn();
  }
  n(t) { return this.mineB.filter((b) => b.type === t).length; }

  // ---------- base ----------
  want() { // the next chamber to dig
    const p = this.p, n = (t) => this.n(t), S = this.S, L = this.L, spare = p.foodUp - p.foodDown;
    const ok = (t) => (spare + BUILDINGS[t].food < 0 ? 'fungus' : t);
    if (!n('fungus')) return 'fungus'; if (!n('store')) return ok('store'); if (!n('nursery')) return ok('nursery');
    if (p.low) return 'fungus';
    if (S === undefined) return null;
    if (p.style === 'defender' && n('turret') < 1) return ok('turret');
    if (n('turret') < 6 && p.lastHit && p.lastHit.what === 'building' && this.s.tick - p.lastHit.tick < 60 * TICK && n('turret') < S.turrets + 2 && n('pen')) return ok('turret'); // shore up after a raid
    if (!n('pen')) return ok('pen');
    if (this.workers.length < 2) return null; // raise workers first
    if (n('turret') < Math.min(S.turrets, 1)) return ok('turret');
    if (p.style === 'rusher' && n('nursery') < 2) return ok('nursery');
    if (!n('lookout')) return ok('lookout');
    if (n('store') < Math.min(2, L.stores)) return ok('store');
    if (S.wings && n('flight') < 1) return ok('flight');
    if (n('turret') < Math.min(S.turrets, 3)) return ok('turret');
    if (n('nursery') < 2 && p.sugar > 700) return ok('nursery');
    if (n('store') < L.stores) return ok('store');
    if (S.wings && n('flight') < Math.ceil(S.wings / WING_SLOTS)) return ok('flight');
    if (L.lens && s_time(this.s) > 420) { if (!n('flight')) return ok('flight'); if (!n('lens')) return ok('lens'); }
    if (n('turret') < S.turrets + Math.floor(s_time(this.s) / 300)) return ok('turret');
    if (n('pen') < 2 && p.sugar > 1600) return ok('pen');
    return null;
  }
  dig() {
    const q = this.p.queues.dig; if (!this.n('queen')) return;
    if (q.ready) { const at = this.site(q.items[0]); if (at) { this.cmd({ type: 'place', item: q.items[0], x: at[0], y: at[1] }); this.noSite = 0; } else if (++this.noSite > 6) { this.cmd({ type: 'cancel', item: q.items[0] }); this.noSite = 0; } return; }
    if (q.items.length) return; const w = this.want(); if (w && this.p.sugar > Math.min(BUILDINGS[w].cost, 600) * 0.6 + (this.n('pen') ? this.L.bank * 0.3 : 0)) this.cmd({ type: 'start', item: w });
  }
  site(type) {
    const s = this.s, d = BUILDINGS[type], h = this.home, f = this.front; let ax = h.x - f.x * 1.5, ay = h.y - f.y * 1.5, pull = 1;
    if (type === 'store') { // beside the nearest field that has no store yet
      let bs = 1e9; for (const g of s.fields) { const left = g.cells.reduce((a, i) => a + (this.p.explored[i] ? s.sugar[i] : 0), 0); if (left < 1200) continue; const dist = Math.hypot(g.x - h.x, g.y - h.y), taken = this.mineB.some((b) => b.type === 'store' && Math.hypot(b.x - g.x, b.y - g.y) < 8); const v = dist + (taken ? 14 : 0); if (v < bs) { bs = v; ax = g.x; ay = g.y; } }
      pull = 1.4;
    } else if (type === 'turret') { // fan out across the side facing the middle, or by an outlying store
      const k = this.n('turret'), out = this.mineB.filter((b) => b.type === 'store')[k % 3 === 2 ? 0 : 9]; const a = Math.atan2(f.y, f.x) + [0.05, 0.75, -0.75, 0.4, -0.4, 1.2, -1.2][k % 7]; ax = (out ? out.x : h.x) + Math.cos(a) * (out ? 3 : 8); ay = (out ? out.y : h.y) + Math.sin(a) * (out ? 3 : 8);
    } else if (type === 'nursery' || type === 'pen') { ax = h.x + f.x * 3; ay = h.y + f.y * 3; }
    let best = null, bs = 1e9; const R = 15, gap = d.w === 1 ? 0 : 1;
    for (let y = Math.floor(ay - R); y <= ay + R; y++) for (let x = Math.floor(ax - R); x <= ax + R; x++) {
      const v = Math.hypot(x + d.w / 2 - ax, y + d.h / 2 - ay) * pull + this.rand() * 0.8; if (v >= bs || !s.canPlace(this.p, type, x, y)) continue;
      let tight = false; for (const b of s.buildings) if (x - gap < b.tx + b.w && x + d.w + gap > b.tx && y - gap < b.ty + b.h && y + d.h + gap > b.ty) { tight = true; break; } // leave lanes to walk down
      if (!tight && gap) for (let i = -1; i <= d.w && !tight; i++) for (const j of [-1, d.h]) if (s.sugarMax[(y + j) * SIZE + x + i] > 0) tight = type !== 'store' ;
      if (!tight) { bs = v; best = [x, y]; }
    }
    return best;
  }
  mend() { for (const b of this.mineB) if (!b.repair && b.hp < b.max * 0.75 && this.p.sugar > 150) this.cmd({ type: 'repair', id: b.id, on: true }); }

  // ---------- raising ants ----------
  raise() {
    const p = this.p, stores = this.n('store'), wantW = Math.min(this.L.workers * Math.max(1, stores), 10), bq = p.queues.beetle, aq = p.queues.ant, vq = p.queues.air;
    if (this.n('pen') && this.workers.length + bq.items.filter((t) => t === 'worker').length < wantW && !bq.items.includes('worker')) { if (bq.items[0] && this.workers.length < 2) this.cmd({ type: 'cancel', item: bq.items[0] }); this.cmd({ type: 'start', item: 'worker' }); }
    const saving = p.queues.dig.items[0] && !p.queues.dig.ready && p.queues.dig.stall === 'sugar', broke = p.sugar < this.L.bank || (saving && this.army.length > 6) || (!stores && p.sugar < 1500) || (this.workers.length < 2 && this.n('pen') && p.sugar < 700); if (broke) return;
    if (this.mineU.length >= UNIT_CAP) return;
    const have = {}; for (const u of this.army) have[u.type] = (have[u.type] || 0) + 1; for (const t of [...aq.items, ...bq.items]) have[t] = (have[t] || 0) + 1;
    const mix = { ...this.S.mix }; if (this.L.focus || this.p.level === 'normal') { const seen = this.seen(); if (seen.wing) mix.spitter += 2; if (seen.stag > 1) mix.spitter += 2; if (seen.turret) { mix.bombardier += 1 + Math.min(3, seen.turret); mix.stag += 1; } if (seen.spitter > 4) { mix.soldier += 2; mix.ladybird += 1; } }
    const choose = (list) => list.filter((t) => mix[t] > 0 && !this.s.missing(p, t)).sort((a, b) => (have[a] || 0) / mix[a] - (have[b] || 0) / mix[b])[0];
    const next = choose(['soldier', 'spitter', 'ladybird', 'stag', 'bombardier']), hold = this.L.focus && this.army.length > 5 && this.p.sugar < 500 && next && UNITS[next].queue === 'beetle' && this.s.tick - (this.p.lastHit ? this.p.lastHit.tick : -9999) > 10 * TICK; // the best players save up for beetles
    if (!hold && aq.items.length < (this.L.focus ? 1 : 2)) { const t = choose(['soldier', 'spitter']); if (t) this.cmd({ type: 'start', item: t }); }
    if (bq.items.length < 1) { const t = choose(['ladybird', 'stag', 'bombardier']); if (t) this.cmd({ type: 'start', item: t }); }
    if (this.S.wings && this.n('flight') && !vq.items.length && this.wings.length < this.S.wings) this.cmd({ type: 'start', item: 'wing' });
  }
  seen() { const n = {}; for (const e of [...this.s.units, ...this.s.buildings]) if (e.owner !== this.p.id && this.s.visible(this.p, e)) n[e.type] = (n[e.type] || 0) + 1; for (const k in n) this.memo = { ...(this.memo || {}), [k]: Math.max(n[k], (this.memo || {})[k] || 0) }; return this.memo || {}; }

  // ---------- fighting ----------
  value(us) { return us.reduce((n, u) => n + UNITS[u.type].cost * (0.4 + 0.6 * u.hp / u.max), 0); }
  known(foe) { return this.s.buildings.filter((b) => b.owner === foe.id && (b.seen >> this.p.id & 1)); }
  defend() {
    const h = this.p.lastHit, s = this.s; if (!h || s.tick - h.tick > 4 * TICK || (h.what !== 'building' && h.what !== 'worker')) { if (this.defending && s.tick - this.defending > 8 * TICK) { this.defending = 0; this.muster(this.army.filter((u) => !this.wave.has(u.id))); } return; }
    const close = this.mineB.some((b) => Math.hypot(b.x - h.x, b.y - h.y) < 12); if (!close) return; this.defending = s.tick;
    const us = this.army.filter((u) => (!this.wave.has(u.id) || (this.L.focus && h.what === 'building' && Math.hypot(u.x - h.x, u.y - h.y) < 26)) && !u.target); if (us.length) this.cmd({ type: 'order', kind: 'amove', ids: us.map((u) => u.id), x: h.x, y: h.y });
  }
  muster(us) { const x = this.home.x + this.front.x * 9, y = this.home.y + this.front.y * 9, far = us.filter((u) => u.order === 'idle' && Math.hypot(u.x - x, u.y - y) > 5); if (far.length) this.cmd({ type: 'order', kind: 'amove', ids: far.map((u) => u.id), x, y }); }
  pickFoe() {
    let best = null, bs = 1e9; for (const f of this.foes) { const d = Math.hypot(f.start.x - this.p.start.x, f.start.y - this.p.start.y), k = this.known(f), weak = this.L.focus ? this.s.buildings.filter((b) => b.owner === f.id && (b.seen >> this.p.id & 1) && b.type === 'turret').length * 5 : 0; const v = d * 0.4 + weak + this.rand() * 45 - (k.length ? 8 : 0) - (this.p.lastHit && this.p.lastHit.by === f.id ? 14 : 0); if (v < bs) { bs = v; best = f; } } return best;
  }
  fight() {
    const s = this.s; for (const id of this.wave) { const u = s.ents.get(id); if (!u) this.wave.delete(id); }
    const home = this.army.filter((u) => !this.wave.has(u.id));
    if (!this.wave.size) {
      this.goal = null; if (!this.defending) this.muster(home);
      const v = this.value(home), early = s_time(s) < this.L.first * this.S.first; if (!early && (v >= this.waveAt || (this.mineU.length >= UNIT_CAP - 2 && home.length > 6) || (v > 400 && s_time(s) - this.lastWave > 260 && v > this.waveAt * 0.6))) {
        const f = this.pickFoe(); const stay = Math.floor(home.length * this.S.guard), go = home.slice().sort((a, b) => ((a.id * 7919) % 97) - ((b.id * 7919) % 97)).slice(stay); /* leave a guard at home */ this.wave = new Set(go.map((u) => u.id)); this.goal = { foe: f.id, x: 0, y: 0, stage: 0 }; this.waveSize = this.value(go); this.lastWave = s_time(s); this.waveAt = Math.min(this.waveAt * this.L.growth, 9000);
      }
      if (!this.wave.size) return;
    }
    if (!this.defending) this.muster(home);
    const g = this.goal, foe = s.players[g.foe], us = [...this.wave].map((i) => s.ents.get(i)).filter(Boolean); if (!us.length) return;
    if (!foe.alive) { this.wave.clear(); return; }
    if (this.p.level !== 'easy') { // remember how strong a defence this wave ran into, and bring more next time
      const seen = s.units.filter((u) => u.owner === foe.id && u.type !== 'worker' && s.visible(this.p, u)), guns = s.buildings.filter((b) => b.owner === foe.id && b.type === 'turret' && (b.seen >> this.p.id & 1)).length;
      this.waveAt = Math.min(9000, Math.max(this.waveAt, (this.value(seen) + guns * 350) * 1.35));
    }
    // the better players pull out of a lost fight
    if (this.p.level !== 'easy' && this.value(us) < this.waveSize * (this.L.focus ? 0.3 : 0.22) && us.length > 2) { this.wave.clear(); this.cmd({ type: 'order', kind: 'move', ids: us.map((u) => u.id), x: this.home.x + this.front.x * 7, y: this.home.y + this.front.y * 7 }); return; }
    const cx = us.reduce((n, u) => n + u.x, 0) / us.length, cy = us.reduce((n, u) => n + u.y, 0) / us.length, known = this.known(foe); let t;
    if (known.length) t = known.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0];
    else { const q = [[0, 0], [9, 0], [0, 9], [-9, 0], [0, -9], [12, 12]][g.stage % 6]; t = { x: Math.max(3, Math.min(SIZE - 3, foe.start.x + q[0])), y: Math.max(3, Math.min(SIZE - 3, foe.start.y + q[1])) }; if (Math.hypot(t.x - cx, t.y - cy) < 5) g.stage++; }
    // form up short of the target, so fast and slow ants arrive together
    if (!g.met && this.p.level !== 'easy') {
      if (!g.camp) g.camp = this.campNear(cx, cy, t);
      const c = g.camp, close = us.filter((u) => Math.hypot(u.x - c[0], u.y - c[1]) < 5.5).length / us.length; g.wait = (g.wait || 0) + this.L.think;
      if (close > 0.75 || g.wait > 75 || (known.length && Math.hypot(t.x - cx, t.y - cy) < 14)) g.met = true;
      else { const r = us.filter((u) => !u.target && (u.order === 'idle' ? Math.hypot(u.x - c[0], u.y - c[1]) > 5.5 : Math.hypot(u.gx - c[0], u.gy - c[1]) > 7)); if (r.length) this.cmd({ type: 'order', kind: 'amove', ids: r.map((u) => u.id), x: c[0], y: c[1] }); return; }
    }
    const idle = us.filter((u) => !u.target && (u.order === 'idle' || Math.hypot(u.gx - t.x, u.gy - t.y) > 7)); if (idle.length) this.cmd({ type: 'order', kind: 'amove', ids: idle.map((u) => u.id), x: t.x, y: t.y });
  }
  campNear(x, y, t) { // walk the route to the target and stop about 30 tiles short
    const s = this.s, q = s.paths.nearest(t.x, t.y) || [t.x, t.y], i = Math.floor(q[1]) * SIZE + Math.floor(q[0]), f = s.paths.field('c' + i, [i]); let at = s.paths.nearest(x, y) || [x, y];
    for (let k = 0; k < 60; k++) { if (f[Math.floor(at[1]) * SIZE + Math.floor(at[0])] < 340) break; const n = s.paths.ahead(f, at[0], at[1], 0.3); if (!n) break; at = n; }
    return at;
  }
  air() {
    const ready = this.wings.filter((u) => u.landed && u.ammo === UNITS.wing.ammo); if (ready.length < Math.max(1, Math.min(3, this.S.wings / 2))) return; const s = this.s; let best = null, bs = 1e9;
    const score = (e, v) => { const guns = s.buildings.filter((b) => b.type === 'turret' && b.owner === e.owner && (b.seen >> this.p.id & 1) && Math.hypot(b.x - e.x, b.y - e.y) < 8).length, d = Math.hypot(e.x - this.home.x, e.y - this.home.y) * 0.3 + guns * (this.L.focus ? 45 : 14) + (this.L.focus ? s.units.filter((u) => u.type === 'spitter' && u.owner !== this.p.id && s.visible(this.p, u) && Math.hypot(u.x - e.x, u.y - e.y) < 7).length * 9 : 0) - v; if (d < bs) { bs = d; best = e; } };
    for (const u of s.units) if (u.owner !== this.p.id && !u.air && s.visible(this.p, u)) score(u, u.type === 'worker' ? 22 : UNITS[u.type].armour === 'shell' ? 16 : 0);
    for (const b of s.buildings) if (b.owner !== this.p.id && (b.seen >> this.p.id & 1)) score(b, { store: 14, fungus: 12, lens: 26 }[b.type] || 5);
    if (best && this.L.focus && bs > 32) return; // too well guarded
    if (best) this.cmd({ type: 'order', kind: 'attack', ids: ready.map((u) => u.id), target: best.id });
    else { const f = this.pickFoe(); this.cmd({ type: 'order', kind: 'amove', ids: [ready[0].id], x: f.start.x, y: f.start.y }); } // have a look
  }
  burn() {
    const s = this.s, live = s.beams.find((b) => b.owner === this.p.id);
    const list = s.buildings.filter((b) => b.owner !== this.p.id && (b.seen >> this.p.id & 1)); if (!list.length) return;
    if (live) { const t = list.sort((a, b) => Math.hypot(a.x - live.x, a.y - live.y) - Math.hypot(b.x - live.x, b.y - live.y))[0]; this.cmd({ type: 'aim', x: t.x, y: t.y }); return; }
    const L = this.mineB.find((b) => b.type === 'lens'); if (!L || L.charge < LENS.charge) return; const worth = (b) => (BUILDINGS[b.type].cost || 2500) + list.filter((o) => o !== b && Math.hypot(o.x - b.x, o.y - b.y) < 6).length * 300;
    const t = list.sort((a, b) => worth(b) - worth(a))[0]; this.cmd({ type: 'beam', x: t.x, y: t.y });
  }
}
const s_time = (s) => s.tick / TICK;
