// Draws the game: baked ground, sprites sorted front to back, effects and the unexplored dark.
import { SIZE, TICK, BUILDINGS, UNITS, COLONIES, LENS, DIRS } from './data.js';
import { T } from './map.js';
import { SHEETS, PX } from './sprites/sprites.js';

export const FLAT = 0.75, RISE = 0.661; // screen height of one tile of ground, and of one tile of height
const TAU = Math.PI * 2, CHUNK = 24, AIR = 1.5;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const base = new URL('./sprites/', import.meta.url).href;
const FPS = { soldier: 7, spitter: 7, worker: 7, ladybird: 5, stag: 5, bombardier: 5 };

export const art = { img: {}, mask: {}, tint: {}, shrink: 1 };
function image(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load ' + src)); i.src = base + src; }); }
export async function loadArt(progress) {
  // small touch screens get half-size sheets, to keep memory down
  art.shrink = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900 ? 0.6 : 1;
  const jobs = []; for (const k in SHEETS) { jobs.push([art.img, k, k + '.webp']); if (SHEETS[k].mask) jobs.push([art.mask, k, k + '-mask.webp']); }
  if (!SHEETS.icons) throw new Error('No icons'); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) jobs.push([art.img, `g${x}${y}`, `ground-${x}${y}.webp`]); jobs.push([art.img, 'mini', 'mini.webp']);
  let n = 0; await Promise.all(jobs.map(async ([to, k, f]) => { to[k] = await image(f); progress(++n / jobs.length); }));
}
export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
// A sheet in a colony's colour, made the first time it is needed
export function tinted(k, colony) {
  const id = k + colony; if (art.tint[id]) return art.tint[id];
  const im = art.img[k], s = k === 'icons' ? 1 : art.shrink, c = makeCanvas(im.width * s, im.height * s), x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
  if (art.mask[k]) { const m = makeCanvas(c.width, c.height), y = m.getContext('2d'); y.drawImage(art.mask[k], 0, 0, m.width, m.height); y.globalCompositeOperation = 'source-in'; y.fillStyle = COLONIES[colony].colour; y.fillRect(0, 0, m.width, m.height); x.globalCompositeOperation = 'multiply'; x.drawImage(m, 0, 0); }
  return (art.tint[id] = c);
}

// Fog of war: solid grey where nobody has been, a see-through grey veil (alpha out of 255) where nobody is looking now
const FOG = { rgb: [92, 91, 88], unwatched: 150 };

export class Renderer {
  constructor(canvas, sim, me) {
    this.c = canvas; this.g = canvas.getContext('2d', { alpha: false }); this.s = sim; this.me = me; this.cam = { x: 48, y: 48, z: 48 }; this.parts = []; this.decals = []; this.bodies = []; this.marks = []; this.shake = 0; this.time = 0; this.sel = new Set(); this.hover = 0;
    this.fog = makeCanvas(SIZE, SIZE); this.fogA = new Float32Array(SIZE * SIZE).fill(255); this.fogD = this.fog.getContext('2d').createImageData(SIZE, SIZE); for (let i = 0; i < SIZE * SIZE; i++) this.fogD.data.set([...FOG.rgb, 255], i * 4); this.fogTick = 0;
    this.props = sim.map.props.map((p, i) => ({ ...p, cx: p.x + p.w / 2, cy: p.y + p.w / 2, v: Math.floor(hash(p.x, p.y) * (SHEETS[p.kind].n)), sort: p.kind === 'sandwich' ? p.y + 1 : p.y + p.w / 2 + p.w * 0.2 }));
    this.water = []; for (let i = 0; i < SIZE * SIZE; i++) if (sim.map.terrain[i] === T.WATER) this.water.push(i);
    this.updateFog(true); this.resize();
  }
  resize() { const r = this.c.getBoundingClientRect(); this.dpr = Math.min(devicePixelRatio || 1, 2) * (this.scale || 1); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.c.width = Math.round(this.w * this.dpr); this.c.height = Math.round(this.h * this.dpr); this.clampCam(); }
  clampCam() { const c = this.cam; c.z = clamp(c.z, 26, 92); const hx = this.w / 2 / c.z, hy = this.h / 2 / c.z / FLAT, m = 2; c.x = hx * 2 > SIZE + 2 * m ? SIZE / 2 : clamp(c.x, hx - m, SIZE - hx + m); c.y = hy * 2 > SIZE + 2 * m ? SIZE / 2 : clamp(c.y, hy - m, SIZE - hy + m); }
  sx(x) { return (x - this.cam.x) * this.cam.z + this.w / 2; }
  sy(y, z = 0) { return (y - this.cam.y) * this.cam.z * FLAT + this.h / 2 - z * this.cam.z * RISE; }
  world(px, py) { return [(px - this.w / 2) / this.cam.z + this.cam.x, (py - this.h / 2) / this.cam.z / FLAT + this.cam.y]; }
  zoomAt(px, py, k) { const [x, y] = this.world(px, py); this.cam.z = clamp(this.cam.z * k, 26, 92); this.cam.x = x - (px - this.w / 2) / this.cam.z; this.cam.y = y - (py - this.h / 2) / this.cam.z / FLAT; this.clampCam(); }

  updateFog(now) {
    const p = this.s.players[this.me], a = this.fogA, d = this.fogD.data, k = now ? 1 : reduce.matches ? 1 : 0.22; const all = this.s.over;
    for (let i = 0; i < a.length; i++) { const t = all ? 0 : p.vis[i] ? 0 : p.explored[i] ? FOG.unwatched : 255; if (a[i] !== t) { a[i] += (t - a[i]) * k; if (Math.abs(t - a[i]) < 2) a[i] = t; d[i * 4 + 3] = a[i]; } }
    this.fog.getContext('2d').putImageData(this.fogD, 0, 0);
  }
  sprite(k, colony, f, x, y, o = 1, flip = false) {
    const s = SHEETS[k], im = s.mask ? tinted(k, colony) : art.img[k], r = im.width / art.img[k].width, z = this.cam.z / PX, g = this.g, w = s.w * z, h = s.h * z; const X = x - s.ax * z, Y = y - s.ay * z; if (X > this.w || Y > this.h || X + w < 0 || Y + h < 0) return;
    if (o !== 1) g.globalAlpha = o; const sx = (f % s.cols) * s.w * r, sy = Math.floor(f / s.cols) * s.h * r;
    if (flip) { g.save(); g.translate(x, y - 0.2 * this.cam.z); g.scale(1, -1); g.drawImage(im, sx, sy, s.w * r, s.h * r, -s.ax * z, -s.ay * z + 0.15 * this.cam.z, w, h); g.restore(); } else g.drawImage(im, sx, sy, s.w * r, s.h * r, X, Y, w, h);
    if (o !== 1) g.globalAlpha = 1;
  }
  oval(x, y, r, fill, stroke, w = 1.5) { const g = this.g; g.beginPath(); g.ellipse(x, y, r, r * FLAT, 0, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } }
  seen(x, y) { if (this.s.over) return true; const p = this.s.players[this.me]; return !!p.vis[clamp(Math.floor(y), 0, SIZE - 1) * SIZE + clamp(Math.floor(x), 0, SIZE - 1)]; }
  shown(e) { return this.s.over || (e.kind === 'building' ? !!(e.seen >> this.me & 1) : this.s.visible(this.s.players[this.me], e)); }

  // ---------- effects ----------
  puff(x, y, n, o = {}) { if (this.parts.length > 420) return; for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(0.2, 1) * (o.v ?? 1.6); this.parts.push({ x: x + rnd(-1, 1) * (o.r ?? 0.1), y: y + rnd(-1, 1) * (o.r ?? 0.1), z: (o.z ?? 0.2) + rnd(0, 0.15), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(0.2, 1) * (o.up ?? 2.2), g: o.g ?? 6, t: 0, life: rnd(0.6, 1.1) * (o.life ?? 0.6), size: rnd(0.6, 1.2) * (o.size ?? 0.07), grow: o.grow ?? 0, c: Array.isArray(o.c) ? o.c[Math.floor(Math.random() * o.c.length)] : o.c ?? '#a87848', soft: o.soft }); } }
  event(e) {
    if (e.type === 'fire' && this.seen(e.x, e.y)) { if (e.kind === 'mortar') this.puff(e.x, e.y, 7, { c: ['#fff0c8', '#e8b45a', '#cfc3ae'], z: 0.8, v: 0.8, up: 1.4, g: -0.6, size: 0.13, grow: 0.3, life: 0.7, soft: true }); }
    else if (e.type === 'land' && this.seen(e.x, e.y)) { if (e.kind === 'acid') this.puff(e.x, e.y, 6, { c: ['#b6f25a', '#7ec62e', '#e2ffa0'], z: e.z, v: 1.3, up: 1.6, size: 0.055, life: 0.45 }); else { this.puff(e.x, e.y, 16, { c: ['#8a5a34', '#6b4426', '#b98148'], v: 2.4, up: 3.6, size: 0.08, life: 0.8 }); this.puff(e.x, e.y, 7, { c: ['#ffd27a', '#ff9a3c', '#d8c8ae'], v: 0.9, up: 0.8, g: -0.8, size: 0.2, grow: 0.5, life: 0.5, soft: true }); this.scorch(e.x, e.y, 0.7); this.jolt(1.5, e.x, e.y); } }
    else if (e.type === 'died' && this.seen(e.x, e.y)) { this.puff(e.x, e.y, e.item === 'stag' ? 16 : 9, { c: [COLONIES[this.s.players[e.p].colony].colour, '#cfc3ae', '#8a6a4a'], v: 1.5, up: 2.2, size: 0.07, life: 0.7, z: 0.2 + e.alt * AIR }); this.bodies.push({ k: e.item, c: this.s.players[e.p].colony, x: e.x, y: e.y, t: 0, d: Math.floor(Math.random() * 16), z: e.alt * AIR }); }
    else if (e.type === 'razed' && (this.seen(e.x, e.y) || e.p === this.me)) { for (let i = 0; i < 3 + e.w * 2; i++) this.puff(e.x + rnd(-0.5, 0.5) * e.w, e.y + rnd(-0.5, 0.5) * e.h, 10, { c: ['#8a5a34', '#5e3c24', '#b98148', '#d8b48a'], v: 2.6, up: 4.6, size: 0.12, life: 1.1 }); this.puff(e.x, e.y, 16, { c: ['#bfa583', '#9a7c58'], v: 1.4, up: 1, g: -0.5, size: 0.4, grow: 0.9, life: 1.5, r: e.w / 2.5, soft: true }); this.scorch(e.x, e.y, e.w * 0.8, 60); this.jolt(7, e.x, e.y); }
    else if (e.type === 'placed' && (e.p === this.me || this.seen(e.x, e.y))) this.puff(e.x, e.y, 22, { c: ['#a87848', '#8a5a34', '#c9a06c'], v: 2, up: 1.6, size: 0.12, life: 0.9, r: 1 });
  }
  scorch(x, y, r, life = 25) { this.decals.push({ x, y, r, t: 0, life }); if (this.decals.length > 90) this.decals.shift(); }
  jolt(n, x, y) { if (!reduce.matches && Math.abs(this.sx(x) - this.w / 2) < this.w * 0.6 && Math.abs(this.sy(y) - this.h / 2) < this.h * 0.6) this.shake = Math.max(this.shake, n); }
  mark(x, y, c) { this.marks.push({ x, y, c, t: 0 }); }

  // ---------- one frame ----------
  draw(dt, alpha, ui) {
    const g = this.g, s = this.s, z = this.cam.z, me = s.players[this.me]; this.time += dt; const now = this.time;
    if (++this.fogTick % 2 === 0) this.updateFog();
    let jx = 0, jy = 0; if (this.shake > 0.2) { jx = rnd(-1, 1) * this.shake; jy = rnd(-1, 1) * this.shake; this.shake *= Math.exp(-dt * 9); }
    g.setTransform(this.dpr, 0, 0, this.dpr, jx * this.dpr, jy * this.dpr); g.imageSmoothingEnabled = true; g.fillStyle = '#140d08'; g.fillRect(-20, -20, this.w + 40, this.h + 40);
    const [x0, y0] = this.world(0, 0), [x1, y1] = this.world(this.w, this.h), inView = (x, y, m = 2) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m + 2;
    // ground
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) { const X = cx * CHUNK, Y = cy * CHUNK; if (X > x1 || Y > y1 || X + CHUNK < x0 || Y + CHUNK < y0) continue; const a = Math.floor(this.sx(X)), b = Math.floor(this.sy(Y)); g.drawImage(art.img[`g${cx}${cy}`], a, b, Math.ceil(this.sx(X + CHUNK)) - a + 0.5, Math.ceil(this.sy(Y + CHUNK)) - b + 0.5); }
    if (!reduce.matches) { g.fillStyle = '#eafcff'; for (let i = 0; i < this.water.length; i += 3) { const c = this.water[i], x = c % SIZE, y = (c / SIZE) | 0; if (!inView(x, y, 1)) continue; const h = hash(x, y), k = Math.sin(now * (0.7 + h) + h * 40); if (k > 0.72) { g.globalAlpha = (k - 0.72) * 1.6; g.fillRect(this.sx(x + h), this.sy(y + hash(y, x)), z * 0.3 * k, Math.max(1, z * 0.025)); } } g.globalAlpha = 1; }
    this.decals = this.decals.filter((d) => { d.t += dt; if (d.t > d.life) return false; if (inView(d.x, d.y)) { g.globalAlpha = 0.5 * Math.min(1, (d.life - d.t) / 6); this.oval(this.sx(d.x), this.sy(d.y), d.r * z, '#2a1a0e'); g.globalAlpha = 0.35 * Math.min(1, (d.life - d.t) / 6); this.oval(this.sx(d.x), this.sy(d.y), d.r * z * 0.6, '#0e0804'); g.globalAlpha = 1; } return true; });
    // sugar
    for (let y = Math.max(0, Math.floor(y0) - 1); y <= Math.min(SIZE - 1, y1 + 1); y++) for (let x = Math.max(0, Math.floor(x0) - 1); x <= Math.min(SIZE - 1, x1 + 1); x++) { const i = y * SIZE + x, n = s.sugar[i]; if (n < 5 || !me.explored[i]) continue; this.sprite('sugar', 0, (n < 70 ? 0 : n < 160 ? 1 : n < 300 ? 2 : 3) * 4 + Math.floor(hash(x, y) * 4), this.sx(x + 0.5), this.sy(y + 0.5)); }
    // belly-up casualties
    this.bodies = this.bodies.filter((b) => { b.t += dt; if (b.t > 3) return false; const fall = Math.max(0, b.z - b.t * 5); if (inView(b.x, b.y)) { const n = SHEETS[b.k].n / DIRS; this.sprite(b.k, b.c, b.d * n, this.sx(b.x), this.sy(b.y, fall), Math.min(1, (3 - b.t) * 0.6), true); } return true; });
    // rings under selected things, and order marks
    for (const id of this.sel) { const e = s.ents.get(id); if (!e) continue; const col = e.owner === this.me ? '#f6e9cf' : '#ff6a4d'; if (e.kind === 'unit') { const x = e.px + (e.x - e.px) * alpha, y = e.py + (e.y - e.py) * alpha; this.oval(this.sx(x), this.sy(y), (e.r + 0.16) * z, 'rgba(246,233,207,.14)', col, 1.6); } else this.frame(e, col); }
    this.marks = this.marks.filter((m) => { m.t += dt; if (m.t > 0.6) return false; const k = m.t / 0.6; g.globalAlpha = 1 - k; this.oval(this.sx(m.x), this.sy(m.y), z * (0.75 - k * 0.5), null, m.c, 2.5); g.globalAlpha = 1; return true; });
    for (const id of this.sel) { const b = s.ents.get(id); if (b && b.rally && b.owner === this.me) { g.setLineDash([6, 5]); g.strokeStyle = 'rgba(246,233,207,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.sx(b.x), this.sy(b.y)); g.lineTo(this.sx(b.rally.x), this.sy(b.rally.y)); g.stroke(); g.setLineDash([]); this.oval(this.sx(b.rally.x), this.sy(b.rally.y), z * 0.22, '#e2402b', '#f6e9cf', 2); } }
    // everything standing on the ground, back to front
    const list = [];
    for (const p of this.props) if (inView(p.cx, p.cy, p.w + 1)) list.push([p.sort, 0, p]);
    for (const b of s.buildings) if (inView(b.x, b.y, 4) && this.shown(b)) list.push([b.y + b.h * 0.22, 1, b]);
    const flying = [];
    for (const u of s.units) { if (!inView(u.x, u.y, 3) || !this.shown(u)) continue; if (u.air && (u.alt > 0.05 || u.landed)) flying.push(u); else list.push([u.py + (u.y - u.py) * alpha, 2, u]); }
    list.sort((a, b) => a[0] - b[0]);
    for (const [, k, e] of list) { if (k === 0) this.sprite(e.kind, 0, e.v, this.sx(e.cx), this.sy(e.cy)); else if (k === 1) this.building(e, now); else this.unit(e, alpha, now); }
    this.shots(now);
    for (const u of flying) { const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha; g.globalAlpha = 0.3; this.oval(this.sx(x + u.alt * 0.5), this.sy(y + u.alt * 0.2), z * 0.34, '#120a05'); g.globalAlpha = 1; }
    for (const u of flying) this.unit(u, alpha, now);
    this.particles(dt); this.beams(now, dt);
    g.imageSmoothingQuality = 'high'; g.drawImage(this.fog, this.sx(0), this.sy(0), SIZE * z, SIZE * z * FLAT);
    this.overlay(alpha, now, ui);
  }
  frame(b, c) { const g = this.g, z = this.cam.z, x = this.sx(b.tx) - 3, y = this.sy(b.ty) - 3, w = b.w * z + 6, h = b.h * z * FLAT + 6, L = Math.min(w, h) * 0.28; g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); for (const [px, py, ax, ay] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.moveTo(px + ax * L, py); g.lineTo(px, py); g.lineTo(px, py + ay * L); } g.stroke(); }
  unit(u, alpha, now) {
    const col = this.s.players[u.owner].colony, x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha, n = SHEETS[u.type].n / DIRS, d = ((Math.round(u.dir / TAU * DIRS) % DIRS) + DIRS) % DIRS; let f = 0;
    if (u.type === 'wing') f = (u.landed ? 0 : Math.floor(now * 15 + u.id) % 4) + (u.ammo ? 0 : 4);
    else { const since = (this.s.tick - u.fireT) / TICK; f = u.moving ? Math.floor(u.walk * FPS[u.type]) % 4 : 0; if (u.type === 'worker') { if (u.job === 'gather' && u.order === 'gather') f = Math.floor(now * 6 + u.id) % 4; if (u.load > 40) f += 4; } else if (since < 0.13) f = 4; else if (since < 0.28) f = 5; }
    const h = u.air ? (u.landed ? 0.42 : 0.42 + u.alt * (AIR - 0.42) + Math.sin(now * 5 + u.id) * 0.05) : 0; this.sprite(u.type, col, d * n + f, this.sx(x), this.sy(y, h));
  }
  building(b, now) {
    const g = this.g, z = this.cam.z, p = this.s.players[b.owner], age = (this.s.tick - b.born) / TICK, X = this.sx(b.x), Y = this.sy(b.y); let f = 0; if (b.type === 'turret') { const d = ((Math.round(b.dir / TAU * DIRS) % DIRS) + DIRS) % DIRS; f = d * 2 + ((this.s.tick - b.fireT) / TICK < 0.15 ? 1 : 0); }
    if (age < 0.8 && b.type !== 'queen') { const k = 1 - (1 - age / 0.8) ** 2; g.save(); g.beginPath(); g.rect(X - 4 * z, Y - 6 * z, 8 * z, 6 * z + b.h / 2 * z * FLAT + 4); g.clip(); this.sprite(b.type, p.colony, f, X, Y + (1 - k) * z * 1.6); g.restore(); } else this.sprite(b.type, p.colony, f, X, Y);
    const hurt = b.hp / b.max; if (hurt < 0.55 && Math.random() < (hurt < 0.28 ? 0.35 : 0.12)) this.puff(b.x + rnd(-0.35, 0.35) * b.w, b.y - 0.2, 1, { c: hurt < 0.28 && Math.random() < 0.45 ? ['#ffb14a', '#ff7a2a'] : ['#4a3f36', '#6a5c4e'], v: 0.2, up: 1.6, g: -0.7, size: 0.16, grow: 0.35, life: 1.4, z: 0.6, soft: true });
    if (b.type === 'lens' && b.charge >= LENS.charge && !reduce.matches) { const k = 0.5 + 0.5 * Math.sin(now * 4); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(X + z * 0.1, this.sy(b.y, 1.9), 0, X + z * 0.1, this.sy(b.y, 1.9), z * 0.8); q.addColorStop(0, `rgba(255,240,170,${0.45 + k * 0.3})`); q.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = q; g.fillRect(X - z, this.sy(b.y, 3.2), z * 2.2, z * 2); g.globalCompositeOperation = 'source-over'; }
  }
  shots(now) {
    const g = this.g, z = this.cam.z; for (const s of this.s.shots) {
      const k = Math.min(1, s.t / s.dur), x = s.sx + (s.tx - s.sx) * k, y = s.sy + (s.ty - s.sy) * k; if (!this.seen(x, y)) continue;
      if (s.kind === 'acid') { const h = s.sz + (s.tz - s.sz) * k + Math.sin(k * Math.PI) * 0.25; for (let i = 3; i >= 0; i--) { const q = Math.max(0, k - i * 0.045), a = s.sx + (s.tx - s.sx) * q, b = s.sy + (s.ty - s.sy) * q; g.globalAlpha = 1 - i * 0.24; g.fillStyle = i ? '#8fd43a' : '#d6ff7a'; g.beginPath(); g.arc(this.sx(a), this.sy(b, h), z * (0.085 - i * 0.012), 0, TAU); g.fill(); } g.globalAlpha = 1; }
      else { const h = s.kind === 'drop' ? s.sz * (1 - k * k) : 0.7 * (1 - k) + Math.sin(k * Math.PI) * 2.6; g.globalAlpha = 0.3; this.oval(this.sx(x), this.sy(y), z * 0.12, '#120a05'); g.globalAlpha = 1; g.save(); g.translate(this.sx(x), this.sy(y, h)); g.rotate(now * 9); g.fillStyle = '#6b3f1e'; g.beginPath(); g.ellipse(0, 0, z * 0.15, z * 0.11, 0, 0, TAU); g.fill(); g.fillStyle = '#c98c4a'; g.beginPath(); g.ellipse(-z * 0.03, -z * 0.03, z * 0.07, z * 0.045, 0, 0, TAU); g.fill(); g.restore(); }
    }
  }
  particles(dt) {
    const g = this.g, z = this.cam.z; let n = 0; for (const p of this.parts) { p.t += dt; if (p.t >= p.life) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt; if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; } const k = p.t / p.life; g.globalAlpha = p.soft ? 0.55 * (1 - k) : 1 - k * k; g.fillStyle = p.c; g.beginPath(); g.arc(this.sx(p.x), this.sy(p.y, p.z), Math.max(0.5, (p.size + p.grow * k) * z), 0, TAU); g.fill(); this.parts[n++] = p; } this.parts.length = n; g.globalAlpha = 1;
  }
  beams(now, dt) {
    const g = this.g, z = this.cam.z; for (const b of this.s.beams) {
      const x = this.sx(b.x), y = this.sy(b.y), R = LENS.radius * z;
      if (b.t < 0) { const k = -b.t / LENS.warn; g.globalAlpha = 0.9; this.oval(x, y, R * (1 + k * 1.6), `rgba(255,236,150,${0.12 + (1 - k) * 0.2})`, '#fff1a8', 2.5); g.globalAlpha = 1; continue; }
      const fade = Math.min(1, b.t * 3, (LENS.burn - b.t) * 2), fl = reduce.matches ? 1 : 0.92 + Math.random() * 0.08; g.save(); g.globalCompositeOperation = 'lighter';
      const top = y - this.h * 1.3, off = this.h * 0.35, sh = g.createLinearGradient(0, top, 0, y); sh.addColorStop(0, 'rgba(255,244,190,0)'); sh.addColorStop(1, `rgba(255,232,140,${0.085 * fade * fl})`); g.fillStyle = sh; for (let k = 1; k <= 6; k++) { const f = k / 6; g.beginPath(); g.moveTo(x - off - R * 4 * f, top); g.lineTo(x - off + R * 4 * f, top); g.lineTo(x + R * 0.85 * f, y); g.lineTo(x - R * 0.85 * f, y); g.fill(); } // nested cones, so the edge is soft
      g.translate(x, y); g.scale(1, FLAT); const q = g.createRadialGradient(0, 0, 0, 0, 0, R * 1.25); q.addColorStop(0, `rgba(255,255,240,${fade * fl})`); q.addColorStop(0.35, `rgba(255,225,120,${0.85 * fade})`); q.addColorStop(0.75, `rgba(255,140,30,${0.35 * fade})`); q.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, R * 1.25, 0, TAU); g.fill(); g.restore();
      if (Math.random() < 0.6) this.puff(b.x, b.y, 2, { c: ['#5a4a3c', '#ffb84a', '#ff7a2a', '#7a6a58'], r: 1, v: 0.5, up: 2.2, g: -1.2, size: 0.14, grow: 0.4, life: 1.3, soft: true });
      this.burnT = (this.burnT || 0) - dt; if (this.burnT <= 0) { this.burnT = 0.18; this.scorch(b.x, b.y, 1.05, 40); } this.jolt(1.6, b.x, b.y);
    }
  }
  bar(x, y, w, k, c) { const g = this.g; g.fillStyle = 'rgba(20,12,6,.85)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 6); g.fillStyle = c || (k > 0.6 ? '#9bd34a' : k > 0.3 ? '#f0ac1f' : '#ff5a3a'); g.fillRect(x - w / 2, y, w * clamp(k, 0, 1), 4); }
  overlay(alpha, now, ui) {
    const g = this.g, s = this.s, z = this.cam.z, me = s.players[this.me]; g.imageSmoothingQuality = 'low';
    for (const u of s.units) { const on = this.sel.has(u.id) || this.hover === u.id; if ((!on && s.tick - u.hitT > 50) || !this.shown(u)) continue; const x = this.sx(u.px + (u.x - u.px) * alpha), y = this.sy(u.py + (u.y - u.py) * alpha, u.air ? 0.8 + u.alt : 0.85); this.bar(x, y, z * (0.5 + u.r), u.hp / u.max); if (on && u.owner === this.me) { if (u.type === 'worker' && u.load > 1) this.bar(x, y + 6, z * (0.5 + u.r), u.load / UNITS.worker.carry, '#fffaf0'); if (u.air) this.bar(x, y + 6, z * (0.5 + u.r), u.ammo / UNITS.wing.ammo, '#7ec8ff'); const gr = ui.groupOf(u.id); if (gr) { g.fillStyle = '#f6e9cf'; g.font = '700 11px "Saira Condensed", sans-serif'; g.fillText(gr, x - z * (0.25 + u.r / 2) - 9, y + 6); } } }
    for (const b of s.buildings) { if (!this.shown(b)) continue; const x = this.sx(b.x), y = this.sy(b.ty) - z * 0.55; if (this.sel.has(b.id) || this.hover === b.id || s.tick - b.hitT < 60) this.bar(x, y, b.w * z * 0.85, b.hp / b.max); if (b.owner === this.me && b.type === 'lens' && (this.sel.has(b.id) || this.hover === b.id)) this.bar(x, y + 6, b.w * z * 0.85, b.charge / LENS.charge, '#ffe27a');
      if (b.owner === this.me && (b.repair || (me.low && b.type === 'turret')) && (now * 1.6 % 1 < 0.6 || reduce.matches)) { const Y = this.sy(b.y, 0.6); g.fillStyle = b.repair ? '#f6e9cf' : '#e2402b'; g.beginPath(); g.arc(x, Y, 11, 0, TAU); g.fill(); g.fillStyle = b.repair ? '#2b6b2a' : '#fff'; if (b.repair) { g.fillRect(x - 6, Y - 2, 12, 4); g.fillRect(x - 2, Y - 6, 4, 12); } else { g.fillRect(x - 2, Y - 6, 4, 8); g.fillRect(x - 2, Y + 4, 4, 3); } } }
    if (ui.placing && ui.at) { const d = BUILDINGS[ui.placing], [tx, ty] = ui.spot(ui.placing), ok = s.canPlace(me, ui.placing, tx, ty); for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) { const free = s.freeTile(me, tx + i, ty + j); g.fillStyle = ok ? 'rgba(155,211,74,.5)' : free ? 'rgba(240,172,31,.45)' : 'rgba(226,64,43,.6)'; g.fillRect(this.sx(tx + i) + 1, this.sy(ty + j) + 1, z - 2, z * FLAT - 2); } this.sprite(ui.placing, me.colony, ui.placing === 'turret' ? 2 : 0, this.sx(tx + d.w / 2), this.sy(ty + d.h / 2), 0.7); if (BUILDINGS[ui.placing].weapon) { g.setLineDash([5, 6]); this.oval(this.sx(tx + 0.5), this.sy(ty + 0.5), BUILDINGS[ui.placing].weapon.range * z, null, 'rgba(246,233,207,.7)', 1.5); g.setLineDash([]); } }
    if (ui.mode === 'beam' && ui.at) { this.oval(this.sx(ui.at[0]), this.sy(ui.at[1]), LENS.radius * z, 'rgba(255,226,122,.28)', '#ffe27a', 2.5); }
    if (ui.box) { const [a, b, c, d] = ui.box; g.fillStyle = 'rgba(246,233,207,.12)'; g.strokeStyle = '#f6e9cf'; g.lineWidth = 1.5; g.fillRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)); g.strokeRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)); }
  }
}
// The corner map: 4:3, to match the way the ground is drawn
export function drawMinimap(cv, r, on) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, s = r.s; g.imageSmoothingEnabled = true; g.fillStyle = '#140d08'; g.fillRect(0, 0, W, H); if (!on) return;
  g.drawImage(art.img.mini, 0, 0, W, H); const kx = W / SIZE, ky = H / SIZE, me = s.players[r.me]; g.fillStyle = '#fffaf0'; for (let i = 0; i < SIZE * SIZE; i++) if (s.sugar[i] > 20 && me.explored[i]) g.fillRect((i % SIZE) * kx, ((i / SIZE) | 0) * ky, kx, ky);
  g.drawImage(r.fog, 0, 0, W, H); const col = (o) => COLONIES[s.players[o].colony].colour;
  g.strokeStyle = 'rgba(20,12,6,.9)'; g.lineWidth = 1;
  for (const b of s.buildings) if (r.shown(b)) { g.fillStyle = col(b.owner); g.fillRect(b.tx * kx, b.ty * ky, b.w * kx + 1, b.h * ky + 1); g.strokeRect(b.tx * kx - 0.5, b.ty * ky - 0.5, b.w * kx + 2, b.h * ky + 2); }
  for (const u of s.units) if (r.shown(u)) { g.fillStyle = '#140d08'; g.fillRect(u.x * kx - 2.5, u.y * ky - 2.5, 5, 5); g.fillStyle = col(u.owner); g.fillRect(u.x * kx - 1.5, u.y * ky - 1.5, 3, 3); }
  for (const b of s.beams) { g.fillStyle = '#fff1a8'; g.beginPath(); g.arc(b.x * kx, b.y * ky, 5, 0, TAU); g.fill(); }
  const [x0, y0] = r.world(0, 0), [x1, y1] = r.world(r.w, r.h); g.strokeStyle = '#f6e9cf'; g.lineWidth = 2; g.strokeRect(x0 * kx, y0 * ky, (x1 - x0) * kx, (y1 - y0) * ky);
}
