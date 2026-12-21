// The rules of Ant Alert: no drawing, no DOM. Runs at a fixed 20 steps a second from a seed, so
// tools/ant-alert/match.mjs can play whole matches in Node. People and computer colonies both act
// only through command().
import { SIZE, TICK, BUILDINGS, UNITS, QUEUES, START_SUGAR, BASE_STORAGE, STORE_STORAGE, BUILD_RADIUS, UNIT_CAP, WING_SLOTS, LENS, buildTime } from './data.js';
import { buildMap, rng } from './map.js';
import { Paths } from './path.js';

const DT = 1 / TICK, HB = 48; // hash buckets are 2 tiles wide
const GATHER = 32, UNLOAD = 0.8;
const MELEE = { bite: 1, ram: 1, horn: 1 };
const PADS = [[-0.88, -0.3], [0.02, -0.42], [0.86, -0.28], [0.36, 0.34]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const angleTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class Sim {
  constructor({ seed = 1, players }) {
    this.map = buildMap(); this.rand = rng(seed); this.tick = 0; this.nextId = 1;
    this.paths = new Paths(this.map.solid); this.sugar = Float32Array.from(this.map.sugar); this.sugarMax = this.map.sugar;
    this.ents = new Map(); this.units = []; this.buildings = []; this.shots = []; this.beams = []; this.events = [];
    this.hash = Array.from({ length: HB * HB }, () => []); this.claims = new Map(); this.over = false; this.winner = null;
    this.fields = this.map.sources.map((s) => { const cells = []; for (let i = 0; i < SIZE * SIZE; i++) if (this.sugarMax[i] > 0 && Math.hypot(i % SIZE - s.x, ((i / SIZE) | 0) - s.y) < 6) cells.push(i); return { x: s.x + 0.5, y: s.y + 0.5, cells }; });
    this.players = players.map((p, id) => ({
      id, colony: p.colony, human: !!p.human, level: p.level, style: p.style, alive: true, sugar: START_SUGAR, storage: BASE_STORAGE,
      foodUp: 0, foodDown: 0, low: false, start: this.map.starts[p.start], danger: [], lastHit: null, alertAt: -999, workerAlertAt: -999,
      queues: Object.fromEntries(QUEUES.map((q) => [q, { items: [], progress: 0, ready: false, stall: null }])),
      vis: new Uint8Array(SIZE * SIZE), explored: new Uint8Array(SIZE * SIZE),
      stats: { gathered: 0, spent: 0, raised: 0, dug: 0, kills: 0, lost: 0, razed: 0, buildingsLost: 0 },
    }));
    for (const p of this.players) {
      const { x, y } = p.start; this.addBuilding(p, 'queen', x - 1, y - 1);
      const cx = x < 48 ? 1 : -1, cy = y < 48 ? 1 : -1;
      this.addUnit(p, 'soldier', x + 0.5 + cx * 3, y + 0.5 + cy * 2); this.addUnit(p, 'soldier', x + 0.5 + cx * 2, y + 0.5 + cy * 3); this.addUnit(p, 'spitter', x + 0.5 + cx * 3, y + 0.5 + cy * 3);
      this.reveal(p, x + 0.5, y + 0.5, 14);
    }
    this.buildHash(); this.see();
  }
  emit(type, o = {}) { this.events.push({ type, tick: this.tick, ...o }); }
  owns(p, type) { return this.buildings.some((b) => b.owner === p.id && b.type === type); }
  count(p, type) { let n = 0; for (const b of this.buildings) if (b.owner === p.id && b.type === type) n++; return n; }
  unitCount(p, type) { let n = 0; for (const u of this.units) if (u.owner === p.id && (!type || u.type === type)) n++; return n; }

  // ---------- making things ----------
  addBuilding(p, type, x, y) {
    const d = BUILDINGS[type], b = { id: this.nextId++, kind: 'building', type, owner: p.id, tx: x, ty: y, w: d.w, h: d.h, x: x + d.w / 2, y: y + d.h / 2, r: Math.min(d.w, d.h) / 2, hp: d.hp, max: d.hp, born: this.tick, seen: 1 << p.id, dir: p.start.x < 48 ? 0.8 : 2.3, cool: 0, fireT: -99, target: 0, repair: false, rally: null, charge: 0, hitT: -999 };
    if (type === 'lens') b.charge = LENS.charge - LENS.first;
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) this.paths.occ[(y + j) * SIZE + x + i] = 1;
    this.paths.refresh(); this.ents.set(b.id, b); this.buildings.push(b); this.tally(p);
    if (type === 'store') { const e = this.exit(b); if (e) this.addUnit(p, 'worker', e[0], e[1]); }
    return b;
  }
  addUnit(p, type, x, y) {
    const d = UNITS[type], u = { id: this.nextId++, kind: 'unit', type, owner: p.id, x, y, px: x, py: y, r: d.r, hp: d.hp, max: d.hp, dir: 1.2, order: type === 'worker' ? 'gather' : 'idle', gx: x, gy: y, hx: x, hy: y, target: 0, forced: false, cool: 0, fireT: -99, hitT: -999, wx: x, wy: y, wait: 0, moving: false, walk: 0, stuck: 0, sx: x, sy: y, load: 0, tile: -1, job: 'seek', timer: 0, field: null, alt: 0, air: false, landed: false, ammo: d.ammo || 0, pad: null, run: 0, resume: 0, vis: 0 };
    if (d.flies) { u.air = true; u.alt = 0.2; }
    this.ents.set(u.id, u); this.units.push(u); p.stats.raised++; return u;
  }
  exit(b) { // a free tile just outside a building, trying the front first
    for (let r = 1; r < 5; r++) for (const [i, j] of [[0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, -1]]) { const x = b.x + i * (b.w / 2 + r - 0.5), y = b.y + j * (b.h / 2 + r - 0.5); if (this.paths.open(x, y)) return [x, y]; }
    return this.paths.nearest(b.x, b.y, 10);
  }
  tally(p) {
    let up = 0, down = 0, st = 0;
    for (const b of this.buildings) if (b.owner === p.id) { const f = BUILDINGS[b.type].food; if (f > 0) up += f * (0.35 + 0.65 * b.hp / b.max); else down -= f; if (b.type === 'store') st++; }
    p.foodUp = Math.round(up); p.foodDown = down; p.storage = BASE_STORAGE + st * STORE_STORAGE;
    const low = down > p.foodUp; if (low && !p.low) this.emit('lowFood', { p: p.id }); p.low = low;
  }
  // Why something can't be made yet, or null if it can
  missing(p, type) {
    const d = BUILDINGS[type] || UNITS[type], need = BUILDINGS[type] ? ['queen', ...d.need] : [d.from, ...d.need];
    const lack = need.filter((n) => !this.owns(p, n)); if (lack.length) return 'Needs ' + [...new Set(lack)].map((n) => BUILDINGS[n].name).join(' and ');
    if (d.limit && this.count(p, type) >= d.limit) return 'You can only have one';
    return null;
  }
  canPlace(p, type, x, y) {
    const d = BUILDINGS[type]; let near = false;
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) if (!this.freeTile(p, x + i, y + j)) return false;
    for (const b of this.buildings) if (b.owner === p.id) { const gx = Math.max(b.tx - (x + d.w), x - (b.tx + b.w), 0), gy = Math.max(b.ty - (y + d.h), y - (b.ty + b.h), 0); if (Math.max(gx, gy) <= BUILD_RADIUS) { near = true; break; } }
    if (!near) return false;
    for (const u of this.units) if (u.owner !== p.id && !u.air && u.x > x - 0.2 && u.x < x + d.w + 0.2 && u.y > y - 0.2 && u.y < y + d.h + 0.2) return false;
    return true;
  }
  freeTile(p, x, y) { if (x < 1 || y < 1 || x >= SIZE - 1 || y >= SIZE - 1) return false; const i = y * SIZE + x; return !!this.map.buildable[i] && !this.paths.occ[i] && this.sugar[i] <= 0 && !!p.explored[i]; }

  // ---------- commands ----------
  command(pid, c) {
    const p = this.players[pid]; if (!p.alive || this.over) return false;
    const mine = (id, kind) => { const e = this.ents.get(id); return e && e.owner === pid && (!kind || e.kind === kind) ? e : null; };
    switch (c.type) {
      case 'start': {
        if (this.missing(p, c.item)) return false;
        const d = BUILDINGS[c.item] || UNITS[c.item], q = p.queues[d.queue];
        if (BUILDINGS[c.item]) { if (q.items.length) return false; } else if (q.items.length >= 12) return false;
        if (d.flies && this.unitCount(p, c.item) + q.items.length >= this.count(p, 'flight') * WING_SLOTS) { this.emit('note', { p: pid, text: 'Every flower pad is taken. Dig another Flight Mound.' }); return false; }
        q.items.push(c.item); return true;
      }
      case 'cancel': {
        const d = BUILDINGS[c.item] || UNITS[c.item], q = p.queues[d.queue], i = q.items.lastIndexOf(c.item); if (i < 0) return false;
        if (i === 0) { p.sugar += Math.round(d.cost * (q.ready ? 1 : q.progress)); q.progress = 0; q.ready = false; }
        q.items.splice(i, 1); return true;
      }
      case 'place': {
        const q = p.queues.dig; if (!q.ready || q.items[0] !== c.item || !this.canPlace(p, c.item, c.x, c.y)) return false;
        q.items.shift(); q.progress = 0; q.ready = false; const b = this.addBuilding(p, c.item, c.x, c.y); p.stats.dug++;
        for (const u of this.units) if (!u.air && !this.paths.open(u.x, u.y)) this.free(u);
        this.emit('placed', { p: pid, id: b.id, x: b.x, y: b.y, item: c.item }); if (c.item === 'lens') this.emit('lensBuilt', { p: pid });
        return true;
      }
      case 'sell': { const b = mine(c.id, 'building'); if (!b || b.type === 'queen') return false; p.sugar = Math.min(p.storage, p.sugar + Math.round(BUILDINGS[b.type].cost * 0.5 * b.hp / b.max)); this.emit('sold', { p: pid, x: b.x, y: b.y }); this.removeBuilding(b); return true; }
      case 'repair': { const b = mine(c.id, 'building'); if (!b) return false; b.repair = c.on ?? !b.repair; if (b.hp >= b.max) b.repair = false; return true; }
      case 'rally': { const b = mine(c.id, 'building'); if (!b) return false; b.rally = { x: c.x, y: c.y }; return true; }
      case 'order': return this.order(p, c.ids.map((i) => mine(i, 'unit')).filter(Boolean), c);
      case 'beam': {
        const b = this.buildings.find((b) => b.owner === pid && b.type === 'lens' && b.charge >= LENS.charge); if (!b || p.low) return false;
        b.charge = 0; this.beams.push({ owner: pid, lens: b.id, x: c.x, y: c.y, tx: c.x, ty: c.y, t: -LENS.warn }); this.emit('beam', { p: pid, x: c.x, y: c.y }); return true;
      }
      case 'aim': { let n = 0; for (const b of this.beams) if (b.owner === pid) { b.tx = c.x; b.ty = c.y; n++; } return n > 0; }
    }
    return false;
  }
  order(p, us, c) {
    if (!us.length) return false;
    const set = (u, order) => { u.order = order; u.target = 0; u.forced = false; u.stuck = 0; u.wait = 0; u.resume = 0; u.job = 'seek'; if (u.landed && order !== 'idle') this.takeOff(u); };
    if (c.kind === 'stop') { for (const u of us) { set(u, 'idle'); u.hx = u.x; u.hy = u.y; } return true; }
    if (c.kind === 'attack') {
      const t = this.ents.get(c.target); if (!t) return false;
      for (const u of us) { if (u.type === 'worker' || !this.canHit(u, t)) { continue; } set(u, 'attack'); u.target = t.id; u.forced = true; } return true;
    }
    if (c.kind === 'gather') { const ws = us.filter((u) => u.type === 'worker'), i = Math.floor(c.y) * SIZE + Math.floor(c.x); for (const u of ws) { set(u, 'gather'); u.tile = this.sugar[i] > 0 ? i : -1; u.job = 'seek'; } us = us.filter((u) => u.type !== 'worker'); if (!us.length) return true; }
    if (c.kind === 'home') { for (const u of us) if (u.air) { set(u, 'home'); } else if (u.type === 'worker') { set(u, 'gather'); u.job = 'store'; } return true; }
    // move or attack-move: everyone gets their own spot round the goal
    const g = this.paths.nearest(clamp(c.x, 0.5, SIZE - 0.5), clamp(c.y, 0.5, SIZE - 0.5)) || [c.x, c.y], ground = us.filter((u) => !u.air), air = us.filter((u) => u.air);
    const key = Math.floor(g[1]) * SIZE + Math.floor(g[0]);
    const lay = (list, cx, cy, ok) => {
      if (!list.length) return; const s = Math.max(...list.map((u) => u.r)) * 2 + 0.14, spots = [], R = Math.ceil(Math.sqrt(list.length)) + 3;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = cx + (i + (j & 1) * 0.5) * s, y = cy + j * s * 0.87; if (ok(x, y)) spots.push([x, y, (x - cx) ** 2 + (y - cy) ** 2]); }
      spots.sort((a, b) => a[2] - b[2]); list.sort((a, b) => (a.x - cx) ** 2 + (a.y - cy) ** 2 - (b.x - cx) ** 2 - (b.y - cy) ** 2);
      list.forEach((u, i) => { const q = spots[i] || [cx, cy]; set(u, c.kind === 'amove' && u.type !== 'worker' ? 'amove' : 'move'); u.gx = q[0]; u.gy = q[1]; u.field = key; });
    };
    lay(ground, g[0], g[1], (x, y) => this.paths.open(x, y) && this.paths.clear(g[0], g[1], x, y, 0.1)); lay(air, clamp(c.x, 1, SIZE - 1), clamp(c.y, 1, SIZE - 1), () => true);
    return true;
  }

  // ---------- one step ----------
  step() {
    this.tick++; const k = this.tick;
    for (const u of this.units) { u.px = u.x; u.py = u.y; }
    if (k % 5 === 0) this.see();
    for (const p of this.players) if (p.alive) { if (k % 10 === p.id) this.tally(p); this.produce(p); }
    this.buildHash();
    for (const u of [...this.units]) if (this.ents.has(u.id)) this.stepUnit(u);
    this.separate();
    for (const b of [...this.buildings]) if (this.ents.has(b.id)) this.stepBuilding(b);
    this.stepShots(); this.stepBeams();
    if (k % TICK === 0) for (const f of this.fields) for (let i = 0; i < 2; i++) { const c = f.cells[Math.floor(this.rand() * f.cells.length)]; if (c !== undefined && !this.paths.occ[c]) this.sugar[c] = Math.min(this.sugarMax[c], this.sugar[c] + 5); }
  }
  reveal(p, x, y, r) { const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(SIZE - 1, Math.floor(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(SIZE - 1, Math.floor(y + r)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r) { p.vis[j * SIZE + i] = 1; p.explored[j * SIZE + i] = 1; } }
  see() {
    for (const p of this.players) p.vis.fill(0);
    for (const u of this.units) this.reveal(this.players[u.owner], u.x, u.y, UNITS[u.type].sight + 0.5);
    for (const b of this.buildings) this.reveal(this.players[b.owner], b.x, b.y, BUILDINGS[b.type].sight + 0.5);
    for (const b of this.buildings) for (const p of this.players) if (!(b.seen >> p.id & 1) && this.visible(p, b)) b.seen |= 1 << p.id;
  }
  visible(p, e) {
    if (e.owner === p.id) return true;
    if (e.kind === 'unit') return !!p.vis[clamp(Math.floor(e.y), 0, SIZE - 1) * SIZE + clamp(Math.floor(e.x), 0, SIZE - 1)];
    for (let j = 0; j < e.h; j++) for (let i = 0; i < e.w; i++) if (p.vis[(e.ty + j) * SIZE + e.tx + i]) return true;
    return false;
  }
  produce(p) {
    for (const qn of QUEUES) {
      const q = p.queues[qn], type = q.items[0]; q.stall = null; if (!type || q.ready) continue;
      const isB = !!BUILDINGS[type], d = BUILDINGS[type] || UNITS[type], from = isB ? 'queen' : d.from, n = this.count(p, from);
      if (!n || this.missing(p, type)) { p.sugar += Math.round(d.cost * q.progress); q.items = q.items.filter((t) => t !== type); q.progress = 0; continue; }
      if (q.progress < 1) {
        const speed = (1 + 0.5 * (n - 1)) * (p.low ? clamp(p.foodUp / p.foodDown, 0.35, 0.8) : 1), dp = Math.min(1 - q.progress, DT / buildTime(d) * speed), pay = d.cost * dp;
        if (p.sugar < pay) { q.stall = 'sugar'; continue; }
        p.sugar -= pay; p.stats.spent += pay; q.progress = q.progress + dp > 0.99999 ? 1 : q.progress + dp;
      }
      if (q.progress >= 1) {
        if (isB) { q.ready = true; this.emit('ready', { p: p.id, item: type }); continue; }
        if (this.unitCount(p) >= UNIT_CAP) { q.stall = 'cap'; continue; }
        const src = this.buildings.filter((b) => b.owner === p.id && b.type === from), b = src.find((s) => s.rally) || src[p.stats.raised % src.length], e = this.exit(b);
        if (!e) { q.stall = 'exit'; continue; }
        const u = this.addUnit(p, type, d.flies ? b.x : e[0], d.flies ? b.y : e[1]); q.items.shift(); q.progress = 0;
        if (d.flies) u.order = 'home'; else if (b.rally) { const s = Math.floor(b.rally.y) * SIZE + Math.floor(b.rally.x); this.order(p, [u], type === 'worker' ? { kind: this.sugar[s] > 0 ? 'gather' : 'move', x: b.rally.x, y: b.rally.y } : { kind: 'amove', x: b.rally.x + (this.rand() - 0.5) * 3, y: b.rally.y + (this.rand() - 0.5) * 3 }); }
        this.emit('raised', { p: p.id, id: u.id, item: type });
      }
    }
  }
  buildHash() { for (const h of this.hash) h.length = 0; for (const u of this.units) this.hash[clamp(u.y >> 1, 0, HB - 1) * HB + clamp(u.x >> 1, 0, HB - 1)].push(u); }
  near(x, y, r, fn) { const x0 = clamp((x - r) >> 1, 0, HB - 1), x1 = clamp((x + r) >> 1, 0, HB - 1), y0 = clamp((y - r) >> 1, 0, HB - 1), y1 = clamp((y + r) >> 1, 0, HB - 1); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) for (const u of this.hash[j * HB + i]) if (u.hp > 0) fn(u); }

  // ---------- fighting ----------
  armour(e) { return e.kind === 'building' ? 'building' : e.air && !e.landed ? 'air' : e.air ? 'ant' : UNITS[e.type].armour; }
  weapon(e) { return (e.kind === 'building' ? BUILDINGS : UNITS)[e.type].weapon; }
  canHit(u, t) { const w = this.weapon(u); return !!w && w.mult[this.armour(t)] > 0; }
  gap(u, t) { // distance from the edge of u to the edge of t
    if (t.kind === 'building') return Math.hypot(Math.max(t.tx - u.x, u.x - t.tx - t.w, 0), Math.max(t.ty - u.y, u.y - t.ty - t.h, 0)) - (u.kind === 'building' ? 0 : u.r);
    return Math.hypot(t.x - u.x, t.y - u.y) - t.r - (u.kind === 'building' ? 0 : u.r);
  }
  // The best enemy in reach: threats first, then workers, then buildings
  acquire(u, reach, onlyThreats) {
    const p = this.players[u.owner], w = this.weapon(u); let best = null, bs = 1e9;
    this.near(u.x, u.y, reach + 1, (t) => {
      if (t.owner === u.owner || !(w.mult[this.armour(t)] > 0)) return; const d = this.gap(u, t); if (d > reach || (w.min && d < w.min) || !this.visible(p, t)) return;
      const s = d + (t.type === 'worker' ? 2.5 : 0) - w.mult[this.armour(t)] * 1.2 + (t.id === u.target ? -0.8 : 0); if (s < bs) { bs = s; best = t; }
    });
    for (const b of this.buildings) {
      if (b.owner === u.owner || !(w.mult.building > 0)) continue; const armed = b.type === 'turret'; if (onlyThreats && !armed) continue;
      const d = this.gap(u, b); if (d > reach || (w.min && d < w.min) || !this.visible(p, b)) continue;
      const s = d + (armed ? 0.5 : 6) - w.mult.building; if (s < bs) { bs = s; best = b; }
    }
    return best;
  }
  hurt(e, amount, by, src) {
    if (e.hp <= 0) return; e.hp -= amount; e.hitT = this.tick;
    const p = this.players[e.owner];
    if (by !== e.owner) {
      p.lastHit = { x: e.x, y: e.y, tick: this.tick, by, what: e.kind === 'building' ? 'building' : e.type };
      if (e.kind === 'building' && this.tick - p.alertAt > 14 * TICK) { p.alertAt = this.tick; this.emit('attacked', { p: e.owner, x: e.x, y: e.y }); }
      if (e.type === 'worker') {
        if (this.tick - p.workerAlertAt > 14 * TICK) { p.workerAlertAt = this.tick; this.emit('workerAttacked', { p: e.owner, x: e.x, y: e.y }); }
        if (e.order === 'gather' && e.job !== 'store' && e.job !== 'unload' && this.count(p, 'store')) { p.danger = p.danger.filter((d) => d.until > this.tick); p.danger.push({ x: e.x, y: e.y, until: this.tick + 25 * TICK }); e.job = 'store'; e.tile = -1; }
      } else if (e.kind === 'unit' && src && src.hp > 0 && !e.target && (e.order === 'idle' || e.order === 'amove') && this.canHit(e, src)) e.target = src.id;
    }
    if (e.hp <= 0) this.kill(e, by);
  }
  kill(e, by) {
    const p = this.players[e.owner], q = this.players[by]; e.hp = 0;
    if (e.kind === 'building') { p.stats.buildingsLost++; if (q && q !== p) q.stats.razed++; this.emit('razed', { p: e.owner, by, x: e.x, y: e.y, w: e.w, h: e.h, item: e.type, seen: e.seen }); this.removeBuilding(e); }
    else { p.stats.lost++; if (q && q !== p) q.stats.kills++; this.emit('died', { p: e.owner, by, x: e.x, y: e.y, alt: e.alt, item: e.type }); this.removeUnit(e); }
  }
  removeUnit(u) { u.hp = 0; this.ents.delete(u.id); this.units.splice(this.units.indexOf(u), 1); if (u.tile >= 0) this.claims.delete(u.tile); }
  removeBuilding(b) {
    b.hp = 0; this.ents.delete(b.id); this.buildings.splice(this.buildings.indexOf(b), 1);
    for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) this.paths.occ[(b.ty + j) * SIZE + b.tx + i] = 0;
    this.paths.refresh(); const p = this.players[b.owner]; this.tally(p); p.sugar = Math.min(p.sugar, p.storage);
    if (!this.buildings.some((o) => o.owner === p.id)) {
      p.alive = false; for (const u of this.units.filter((u) => u.owner === p.id)) { this.emit('died', { p: u.owner, x: u.x, y: u.y, alt: u.alt, item: u.type }); this.removeUnit(u); }
      this.emit('beaten', { p: p.id }); const left = this.players.filter((q) => q.alive); if (left.length <= 1) { this.over = true; this.winner = left[0] ? left[0].id : null; this.emit('over', { winner: this.winner }); }
    }
  }
  fire(u, t) {
    const w = this.weapon(u); u.cool = w.rate; u.fireT = this.tick; u.dir = Math.atan2(t.y - u.y, t.x - u.x);
    const arm = this.armour(t);
    this.emit('fire', { x: u.x, y: u.y, kind: w.kind, by: u.type });
    if (MELEE[w.kind]) { const tx = t.x, ty = t.y; this.hurt(t, w.dmg * w.mult[arm], u.owner, u); if (w.splash) this.near(tx, ty, w.splash + 0.6, (o) => { if (o !== t && o.owner !== u.owner && !(o.air && !o.landed) && Math.hypot(o.x - tx, o.y - ty) < w.splash + o.r) this.hurt(o, w.dmg * 0.55 * w.mult[this.armour(o)], u.owner, u); }); return; }
    const flat = w.kind === 'mortar' || w.kind === 'drop', d = Math.hypot(t.x - u.x, t.y - u.y);
    const tx = t.kind === 'building' ? clamp(u.x, t.tx + 0.4, t.tx + t.w - 0.4) * 0.5 + t.x * 0.5 : t.x, ty = t.kind === 'building' ? clamp(u.y, t.ty + 0.4, t.ty + t.h - 0.4) * 0.5 + t.y * 0.5 : t.y;
    this.shots.push({ kind: w.kind, w, owner: u.owner, src: u.id, sx: u.x + Math.cos(u.dir) * 0.35, sy: u.y + Math.sin(u.dir) * 0.35, sz: u.kind === 'building' ? 0.7 : u.alt > 0.5 ? 1.6 : 0.4, tx: tx + (flat ? (this.rand() - 0.5) * 0.4 : 0), ty: ty + (flat ? (this.rand() - 0.5) * 0.4 : 0), tz: t.alt > 0.5 ? 1.6 : 0.25, target: flat ? 0 : t.id, t: 0, dur: w.kind === 'drop' ? 0.35 : Math.max(0.12, d / w.speed) });
  }
  stepShots() {
    let n = 0;
    for (const s of this.shots) {
      const t = s.target ? this.ents.get(s.target) : null; if (t && t.kind === 'unit') { s.tx = t.x; s.ty = t.y; }
      s.t += DT; if (s.t < s.dur) { this.shots[n++] = s; continue; }
      const src = this.ents.get(s.src); this.emit('land', { x: s.tx, y: s.ty, z: s.tz, kind: s.kind });
      if (!s.w.splash) { if (t) this.hurt(t, s.w.dmg * s.w.mult[this.armour(t)], s.owner, src); continue; }
      const hits = []; this.near(s.tx, s.ty, s.w.splash + 0.6, (o) => { if (o.owner !== s.owner) { const d = Math.hypot(o.x - s.tx, o.y - s.ty) - o.r; if (d < s.w.splash) hits.push([o, d]); } });
      for (const b of this.buildings) if (b.owner !== s.owner) { const d = this.gap({ kind: 'building', x: s.tx, y: s.ty }, b); if (d < s.w.splash * 0.6) hits.push([b, d]); }
      for (const [o, d] of hits) this.hurt(o, s.w.dmg * s.w.mult[this.armour(o)] * (1 - 0.5 * Math.max(0, d) / s.w.splash), s.owner, src);
    }
    this.shots.length = n;
  }
  stepBeams() {
    this.beams = this.beams.filter((b) => {
      b.t += DT; if (b.t < 0) return true; const d = Math.hypot(b.tx - b.x, b.ty - b.y), s = LENS.speed * DT; if (d > s) { b.x += (b.tx - b.x) / d * s; b.y += (b.ty - b.y) / d * s; } else { b.x = b.tx; b.y = b.ty; }
      const hits = []; this.near(b.x, b.y, LENS.radius + 0.6, (o) => { const g = Math.hypot(o.x - b.x, o.y - b.y) - o.r; if (g < LENS.radius) hits.push([o, g]); });
      for (const o of this.buildings) { const g = this.gap({ kind: 'building', x: b.x, y: b.y }, o); if (g < LENS.radius * 0.8) hits.push([o, g]); }
      for (const [o, g] of hits) this.hurt(o, LENS.dps * DT * (1 - 0.55 * Math.max(0, g) / LENS.radius), b.owner, null);
      return b.t < LENS.burn;
    });
  }
  stepBuilding(b) {
    const p = this.players[b.owner], d = BUILDINGS[b.type];
    if (b.repair) { const add = b.max * 0.03 * DT, cost = Math.max(d.cost, 600) * 0.3 * 0.03 * DT; if (b.hp >= b.max) b.repair = false; else if (p.sugar >= cost) { p.sugar -= cost; p.stats.spent += cost; b.hp = Math.min(b.max, b.hp + add); } }
    if (b.type === 'lens' && !p.low && b.charge < LENS.charge) { b.charge += DT; if (b.charge >= LENS.charge) this.emit('lensReady', { p: p.id }); }
    if (d.weapon && !p.low && this.tick - b.born > 20) {
      b.cool -= DT; let t = this.ents.get(b.target); if (!t || this.gap(b, t) > d.weapon.range || !this.visible(p, t)) { t = null; if ((this.tick + b.id) % 6 === 0) t = this.acquire(b, d.weapon.range, true); b.target = t ? t.id : 0; }
      if (t) { b.dir += clamp(angleTo(b.dir, Math.atan2(t.y - b.y, t.x - b.x)), -0.35, 0.35); if (b.cool <= 0 && Math.abs(angleTo(b.dir, Math.atan2(t.y - b.y, t.x - b.x))) < 0.4) this.fire(b, t); }
    }
  }

  // ---------- moving ----------
  shift(u, dx, dy) {
    const m = 0.2; let nx = clamp(u.x + dx, 0.3, SIZE - 0.3), ny = clamp(u.y + dy, 0.3, SIZE - 0.3);
    if (!this.paths.open(nx + Math.sign(dx) * m, u.y)) nx = u.x; if (!this.paths.open(nx, ny + Math.sign(dy) * m)) ny = u.y;
    u.x = nx; u.y = ny;
  }
  free(u) { const q = this.paths.nearest(u.x, u.y); if (q) { u.x = u.px = q[0]; u.y = u.py = q[1]; u.wait = 0; } }
  // Walk towards (x, y); getField gives the shared route when it is not in plain sight.
  walkTo(u, x, y, getField) {
    if (!this.paths.open(u.x, u.y)) this.free(u);
    const d = Math.hypot(x - u.x, y - u.y), sp = UNITS[u.type].speed * DT;
    if (--u.wait <= 0 || (u.wx - u.x) ** 2 + (u.wy - u.y) ** 2 < 0.04) {
      if (d < 9 && this.paths.clear(u.x, u.y, x, y, u.r)) { u.wx = x; u.wy = y; } else { const w = this.paths.ahead(getField(), u.x, u.y, u.r); if (w) { u.wx = w[0]; u.wy = w[1]; } else { u.wx = x; u.wy = y; } }
      u.wait = 4 + (u.id & 3);
    }
    const dx = u.wx - u.x, dy = u.wy - u.y, L = Math.hypot(dx, dy); if (L < 1e-4) return;
    const a = Math.atan2(dy, dx), off = Math.abs(angleTo(u.dir, a)); u.dir += clamp(angleTo(u.dir, a), -0.32, 0.32);
    const s = Math.min(L, sp * (off > 1.6 ? 0.45 : 1)); this.shift(u, dx / L * s, dy / L * s); u.moving = true; u.walk += s;
    if ((this.tick + u.id) % 20 === 0) { // jammed?
      if (Math.hypot(u.x - u.sx, u.y - u.sy) < sp * 20 * 0.2) { u.stuck++; const an = a + (this.rand() < 0.5 ? 1 : -1) * (0.9 + this.rand() * 0.9); u.wx = u.x + Math.cos(an) * 0.9; u.wy = u.y + Math.sin(an) * 0.9; u.wait = 7; } else if (u.stuck) u.stuck--;
      u.sx = u.x; u.sy = u.y;
    }
  }
  cellField(i) { return () => this.paths.field('c' + i, [i]); }
  buildingField(b) { return () => { const s = []; for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) s.push((b.ty + j) * SIZE + b.tx + i); return this.paths.field('b' + b.id, s); }; }
  walkToBuilding(u, b) { const x = clamp(u.x, b.tx - 0.3, b.tx + b.w + 0.3), y = clamp(u.y, b.ty - 0.3, b.ty + b.h + 0.3); this.walkTo(u, x, y, this.buildingField(b)); }
  fight(u, t) {
    const w = this.weapon(u), g = this.gap(u, t);
    if (g <= w.range && !(w.min && g < w.min)) { u.moving = false; u.stuck = 0; const a = Math.atan2(t.y - u.y, t.x - u.x); u.dir += clamp(angleTo(u.dir, a), -0.4, 0.4); if (u.cool <= 0) this.fire(u, t); return; }
    if (w.min && g < w.min) return; // too close for a mortar
    if (t.kind === 'building') this.walkToBuilding(u, t); else this.walkTo(u, t.x, t.y, this.cellField(clamp(Math.floor(t.y), 0, SIZE - 1) * SIZE + clamp(Math.floor(t.x), 0, SIZE - 1)));
  }
  stepUnit(u) {
    u.cool -= DT; u.moving = false;
    if (UNITS[u.type].flies) return this.stepWing(u);
    if (u.order === 'gather') return this.stepWorker(u);
    const w = this.weapon(u), p = this.players[u.owner];
    let t = u.target ? this.ents.get(u.target) : null; if (t && (!this.canHit(u, t) || (!u.forced && !this.visible(p, t)))) t = null; if (!t) u.target = 0;
    if (u.order === 'attack') { if (!t) { u.order = 'idle'; u.hx = u.x; u.hy = u.y; } else return this.fight(u, t); }
    if (w && (u.order === 'idle' || u.order === 'amove') && (this.tick + u.id) % 8 === 0) {
      const out = t && this.gap(u, t) > w.range; if (!t || out || (t.kind === 'building' && t.type !== 'turret')) { const n = this.acquire(u, Math.max(w.range + 1.5, 6), u.order === 'idle'); if (n) { t = n; u.target = n.id; } }
    }
    if (t && u.order === 'idle' && Math.hypot(u.x - u.hx, u.y - u.hy) > 9 && this.gap(u, t) > w.range) { t = null; u.target = 0; } // don't be lured away
    if (t) return this.fight(u, t);
    if (u.order === 'move' || u.order === 'amove') {
      const d = Math.hypot(u.gx - u.x, u.gy - u.y);
      if (d < 0.15 || (u.stuck >= 2 && d < 3) || u.stuck >= 9) { u.order = 'idle'; u.hx = u.x; u.hy = u.y; u.stuck = 0; return; }
      return this.walkTo(u, u.gx, u.gy, this.cellField(u.field));
    }
    if (u.order === 'idle') { const d = Math.hypot(u.x - u.hx, u.y - u.hy); if (d > 2.5) { this.walkTo(u, u.hx, u.hy, this.cellField(Math.floor(u.hy) * SIZE + Math.floor(u.hx))); if (u.stuck > 3) { u.hx = u.x; u.hy = u.y; u.stuck = 0; } } }
  }
  findSugar(u, near = 0) {
    const p = this.players[u.owner]; let best = -1, bs = 1e9, st = null, sd = 1e9;
    for (const b of this.buildings) if (b.owner === p.id && b.type === 'store') { const d = Math.hypot(b.x - u.x, b.y - u.y); if (d < sd) { sd = d; st = b; } }
    for (const f of this.fields) for (const i of f.cells) {
      if (this.sugar[i] < 8 || !p.explored[i]) continue; const x = i % SIZE + 0.5, y = ((i / SIZE) | 0) + 0.5, d = Math.hypot(x - u.x, y - u.y); if (near && d > near) continue;
      const c = this.claims.get(i); let s = d + (st ? Math.hypot(x - st.x, y - st.y) * 0.9 : 0) - Math.min(this.sugar[i], 150) * 0.008 + (c && c !== u.id && this.ents.has(c) ? 4 : 0);
      for (const g of p.danger) if (g.until > this.tick && Math.hypot(g.x - x, g.y - y) < 8) s += 30; if (s < bs) { bs = s; best = i; }
    }
    return best;
  }
  stepWorker(u) {
    const p = this.players[u.owner], cap = UNITS.worker.carry;
    if (u.job === 'seek') {
      if (u.load >= cap) { u.job = 'store'; return; }
      if (u.tile < 0 || this.sugar[u.tile] < 1) { if (u.timer > 0) { u.timer -= DT; return; } if (this.claims.get(u.tile) === u.id) this.claims.delete(u.tile); u.tile = this.findSugar(u); if (u.tile < 0) { if (u.load > 0) u.job = 'store'; else u.timer = 2; return; } this.claims.set(u.tile, u.id); }
      const x = u.tile % SIZE + 0.5, y = ((u.tile / SIZE) | 0) + 0.5, d = Math.hypot(x - u.x, y - u.y);
      if (d < 0.35 || (d < 1.3 && u.stuck >= 1)) { u.job = 'gather'; u.stuck = 0; return; }
      if (u.stuck > 6) { u.tile = -1; u.stuck = 0; return; }
      return this.walkTo(u, x, y, this.cellField(u.tile));
    }
    if (u.job === 'gather') {
      const got = Math.min(GATHER * DT, this.sugar[u.tile], cap - u.load); this.sugar[u.tile] -= got; u.load += got; u.timer = 0;
      if (u.load >= cap - 0.01) { u.job = 'store'; return; }
      if (this.sugar[u.tile] < 1) { this.claims.delete(u.tile); u.tile = this.findSugar(u, 9); if (u.tile >= 0) this.claims.set(u.tile, u.id); u.job = u.tile < 0 && u.load > 0 ? 'store' : 'seek'; }
      return;
    }
    let b = null, bd = 1e9; for (const o of this.buildings) if (o.owner === u.owner && o.type === 'store') { const d = Math.hypot(o.x - u.x, o.y - u.y); if (d < bd) { bd = d; b = o; } }
    if (!b) return;
    if (u.job === 'store') { if (this.gap(u, b) < 0.45) { u.job = 'unload'; u.timer = UNLOAD; u.stuck = 0; } else this.walkToBuilding(u, b); return; }
    u.timer -= DT; if (u.timer > 0) return;
    const room = p.storage - p.sugar, put = Math.max(0, Math.min(room, u.load)); p.sugar += put; p.stats.gathered += put; if (put < u.load - 1) this.emit('full', { p: p.id }); if (put > 0) this.emit('banked', { p: p.id, x: b.x, y: b.y, n: Math.round(put) });
    u.load = 0; u.job = 'seek'; u.timer = 0;
  }
  takeOff(u) { u.landed = false; u.pad = null; }
  stepWing(u) {
    const p = this.players[u.owner], d = UNITS.wing, sp = d.speed * DT; u.alt = clamp(u.alt + (u.landed ? -0.09 : 0.07), 0, 1);
    const fly = (x, y, near) => { const dx = x - u.x, dy = y - u.y, L = Math.hypot(dx, dy); if (L < near) return true; const a = Math.atan2(dy, dx); u.dir += clamp(angleTo(u.dir, a), -0.28, 0.28); const s = Math.min(L, sp, Math.max(0.03, L * 0.16)); u.x += dx / L * s; u.y += dy / L * s; u.moving = true; return false; };
    if (u.landed) {
      const b = this.ents.get(u.pad.b); if (!b) { this.takeOff(u); return; }
      if (u.ammo < d.ammo) { u.timer += DT; if (u.timer > 2.6) { u.timer = 0; u.ammo++; } return; }
      if (u.resume) { const t = this.ents.get(u.resume); if (t && (t.kind === 'building' || this.visible(p, t))) { u.order = 'attack'; u.target = t.id; this.takeOff(u); } u.resume = 0; }
      return;
    }
    let t = u.target ? this.ents.get(u.target) : null; if (t && !this.canHit(u, t)) t = null; if (!t) u.target = 0;
    if (u.order === 'amove' && !t && u.ammo && (this.tick + u.id) % 8 === 0) { t = this.acquire(u, 6, false); if (t) u.target = t.id; }
    if (u.order === 'attack' && !t) { u.order = u.ammo ? 'idle' : 'home'; u.timer = 0; }
    if (t && (u.order === 'attack' || u.order === 'amove')) {
      if (!u.ammo) { u.resume = t.id; u.target = 0; u.order = 'home'; return; }
      const a = Math.atan2(t.y - u.y, t.x - u.x), g = this.gap(u, t);
      if (u.run > 0) u.run -= DT; else u.dir += clamp(angleTo(u.dir, a), -0.2, 0.2);
      u.x = clamp(u.x + Math.cos(u.dir) * sp, 0.5, SIZE - 0.5); u.y = clamp(u.y + Math.sin(u.dir) * sp, 0.5, SIZE - 0.5); u.moving = true;
      if (u.run <= 0 && g < 0.2 && u.cool <= 0) { const h = u.dir; this.fire(u, t); u.dir = h; u.ammo--; u.run = 0.75; } else if (u.run <= 0 && g < 2 && Math.abs(angleTo(u.dir, a)) > 1.2) u.run = 0.45;
      return;
    }
    if (u.order === 'move' || u.order === 'amove') { if (fly(u.gx, u.gy, 0.15)) { u.order = 'idle'; u.timer = 0; } return; }
    if (u.order === 'idle') { u.timer += DT; if (u.timer > 4 || !u.ammo) u.order = 'home'; return; }
    // home: a free flower pad, or hover by the Queen
    if (!u.pad || !this.ents.has(u.pad.b)) { u.pad = null; let bd = 1e9; for (const b of this.buildings) if (b.owner === u.owner && b.type === 'flight') { const used = this.units.filter((o) => o !== u && o.pad && o.pad.b === b.id).map((o) => o.pad.s), s = [0, 1, 2, 3].find((i) => !used.includes(i)), q = Math.hypot(b.x - u.x, b.y - u.y); if (s !== undefined && q < bd) { bd = q; u.pad = { b: b.id, s }; } } }
    if (!u.pad) { const b = this.buildings.find((b) => b.owner === u.owner); if (b) fly(b.x + Math.cos(u.id) * 3, b.y + Math.sin(u.id) * 3, 0.3); return; }
    const b = this.ents.get(u.pad.b), q = PADS[u.pad.s]; if (fly(b.x + q[0], b.y + q[1], 0.06)) { u.landed = true; u.order = 'idle'; u.timer = 0; }
  }
  separate() {
    this.buildHash(); const us = this.units;
    for (const u of us) {
      if (u.landed) continue; const mu = u.r * u.r * (u.moving ? 1 : 1.7);
      this.near(u.x, u.y, u.r + 0.6, (o) => {
        if (o.id <= u.id || o.landed || o.air !== u.air) return; const dx = o.x - u.x, dy = o.y - u.y; let R = u.r + o.r; if (u.type === 'worker' && o.type === 'worker' && u.owner === o.owner) R *= 0.6;
        const d2 = dx * dx + dy * dy; if (d2 >= R * R) return; const d = Math.sqrt(d2) || 0.001, push = (R - d) * 0.45, mo = o.r * o.r * (o.moving ? 1 : 1.7), a = d2 ? dx / d : Math.cos(u.id), b = d2 ? dy / d : Math.sin(u.id), k = mo / (mu + mo);
        if (u.air) { u.x -= a * push * k; u.y -= b * push * k; o.x += a * push * (1 - k); o.y += b * push * (1 - k); } else { this.shift(u, -a * push * k, -b * push * k); this.shift(o, a * push * (1 - k), b * push * (1 - k)); }
      });
    }
  }
}
