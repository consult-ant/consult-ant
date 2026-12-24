import { BEES } from './bees-data.js';
import { drawBee, lookOf, INK } from './bees-art.js';
import { axis, fitSwarm, cluster } from './swarm-layout.js';

const $ = s => document.querySelector(s);
const bees = BEES.map((b, i) => ({ ...b, i }));
const N = bees.length;
const HONEY = bees.findIndex(b => b.sp === 'Apis mellifera');
const POPPY = '#b32a1c';
const MONO = '"DM Mono", Consolas, monospace', DISPLAY = 'Caprasimo, "Cooper Black", Georgia, serif';

// ---------- Words ----------
const LIVES = { solitary: 'Alone', colony: 'In a colony', cuckoo: 'As a cuckoo', varies: 'Varies, or not recorded' };
const lives = b => LIVES[b.soc];
const nests = b => b.home === 'soil' ? 'Soil' : b.home === 'other' ? b.nest[0].toUpperCase() + b.nest.slice(1)
  : b.home === 'cuckoo' ? (b.host ? 'Other bees’ nests: ' + b.host : 'Other bees’ nests') : 'Not in the database';
const pollen = b => b.diet === 'picky' ? (b.plant ? 'Only from ' + b.plant : 'Only a narrow group of plants')
  : b.diet === 'wide' ? 'Many kinds of plant' : b.diet === 'none' ? 'Collects none' : 'Not in the database';
const mm = b => b.mm.toFixed(2) + ' mm';
function versus(b) {
  if (b.i === HONEY) return 'the honeybee itself';
  const r = b.mm / bees[HONEY].mm;
  return Math.abs(r - 1) < .015 ? 'the same as a honeybee' : `${Math.round(Math.abs(r - 1) * 100)}% ${r < 1 ? 'narrower' : 'wider'} than a honeybee`;
}

// ---------- Stage ----------
const stage = $('[data-stage]'), canvas = $('[data-canvas]'), ctx = canvas.getContext('2d');
const picker = $('[data-picker]'), tip = $('[data-tip]');
let W = 0, H = 0, X0 = 0, cam = 0, cloudTop = 0, dpr = 1, k = 1, wide = true, frame, scenes = {}, sprites = [];
const small = matchMedia('(max-width: 959px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let paused = calm.matches, step = 'cloud', time = 0;
const state = bees.map((b, i) => ({ x: 0, y: 0, vx: 0, vy: 0, speed: 0, a: 0, alpha: 1, wait: 0, r1: Math.random(), r2: Math.random(), r3: Math.random() }));

// Boxes for each group, as fractions of the chart area: [x, y, w, h] wide, then tall
const GROUPS = {
  soc: [
    { of: b => b.soc === 'solitary', name: 'Live alone', wide: [0, 0, .52, 1], tall: [0, 0, 1, .42] },
    { of: b => b.soc === 'colony', name: 'Live in colonies', wide: [.54, 0, .46, .4], tall: [0, .43, .56, .39] },
    { of: b => b.soc === 'cuckoo', name: 'Cuckoos', wide: [.54, .4, .46, .4], tall: [.56, .43, .44, .39], red: 1 },
    { of: b => b.soc === 'varies', name: 'Varies', wide: [.54, .8, .46, .2], tall: [0, .84, 1, .16] },
  ],
  home: [
    { of: b => b.home === 'other' || b.home === 'unknown', name: 'Stems, wood, walls and more', short: 'Elsewhere', wide: [0, 0, .54, .48], tall: [0, 0, .56, .47] },
    { of: b => b.home === 'cuckoo', name: 'Another bee’s nest', short: 'Cuckoos', wide: [.56, 0, .44, .48], tall: [.56, 0, .44, .47], red: 1 },
    { of: b => b.home === 'soil', name: 'Soil', wide: [0, .53, 1, .47], tall: [0, .52, 1, .48] },
  ],
  diet: [
    { of: b => b.diet === 'wide', name: 'Not fussy', wide: [0, 0, .54, 1], tall: [0, 0, 1, .5] },
    { of: b => b.diet === 'picky', name: 'Picky', wide: [.56, 0, .44, .5], tall: [0, .52, .52, .48] },
    { of: b => b.diet === 'none' || b.diet === 'unknown', name: 'Cuckoos and one unknown', short: 'Cuckoos, 1 unknown', wide: [.56, .5, .44, .5], tall: [.52, .52, .48, .48], red: 1 },
  ],
};

// On a phone the story cards cover the bottom of the chart: the lowest y that stays in view
const clear = (...names) => Math.max(300, H - 34 - Math.max(...names.map(n => {
  const card = $(`[data-step="${n}"] .card`), r = card.getBoundingClientRect();
  return r.bottom - Math.min(r.top, ...[...card.querySelectorAll('.stat, .comb')].filter(e => e.clientWidth).map(e => e.getBoundingClientRect().top));
})));

const heroEnd = () => $('.hero-copy').offsetHeight + 92;

// On a phone the chart fits around the text, which can change height when the web fonts arrive
const textMoved = () => !wide && (Math.abs(heroEnd() - cloudTop) > 2 || Math.abs(clear('swarm', 'honey') - frame.end) > 2);

const parts = {}; // groups already gathered, so the work can be spread over quiet moments
function part(name, n) {
  const g = GROUPS[name][n], key = name + n;
  if (parts[key]) return parts[key];
  const area = chartArea(name), [x, y, w, h] = wide ? g.wide : g.tall, room = wide ? 40 : 24, list = bees.filter(g.of);
  const box = { x: area.x + x * area.w, y: area.y + y * area.h + room, w: w * area.w, h: h * area.h - room - 6 };
  return parts[key] = { list, box, ...cluster(list, k, box) };
}
const chartArea = name => wide ? { x: X0 + 30, y: 70, w: W - X0 - 70, h: H - 110 } : { x: 12, y: 66, w: W - 24, h: clear(name) - 66 };

function buildScene(name) {
  if (scenes[name]) return scenes[name];
  if (name === 'honey' || name === 'explore') return scenes[name] = scenes.swarm;
  if (name === 'cloud' && !wide) return scenes.cloud = cluster(bees, k, { x: 12, y: heroEnd(), w: W - 24, h: H - heroEnd() - 12 });
  const area = chartArea(name);
  if (name === 'cloud') return scenes.cloud = cluster(bees, k, area);
  const pos = [], labels = [];
  GROUPS[name].forEach((g, n) => {
    const c = part(name, n), { list, box } = c;
    list.forEach(b => { pos[b.i] = c.pos[b.i]; });
    labels.push({ x: box.x + box.w / 2, y: Math.max(box.y - 8, c.top - (wide ? 14 : 7)), text: wide ? g.name : g.short || g.name, n: list.length, red: g.red });
  });
  const s = { pos, labels };
  if (name === 'home') s.ground = area.y + (wide ? .5 : .49) * area.h;
  return scenes[name] = s;
}

function resize() {
  const r = stage.getBoundingClientRect();
  if (!r.width || (r.width === W && Math.abs(r.height - H) < 2 && !textMoved())) return;
  const first = !W;
  W = r.width; H = r.height; wide = !small.matches; dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  X0 = wide ? $('.steps').offsetWidth : 0; cloudTop = heroEnd();
  frame = wide ? { start: X0 + 34, end: W - 50, from: 66, to: H - 74 } : { start: 82, end: clear('swarm', 'honey'), from: 40, to: W - 8, down: true };
  scenes = {}; for (const key in parts) delete parts[key];
  scenes.swarm = fitSwarm(bees, frame, 13); k = scenes.swarm.k;
  // Two pictures of each bee: wings folded, wings out
  sprites = bees.map(b => [.08, .8].map(spread => {
    const u = b.mm * k, s = Math.ceil(u * (spread > .5 ? 5 : 4.9) * dpr), c = document.createElement('canvas');
    c.width = c.height = s;
    const x = c.getContext('2d'); x.scale(dpr, dpr); x.translate(s / dpr / 2, s / dpr / 2);
    drawBee(x, b.sp, u, spread);
    return c;
  }));
  if (first) bees.forEach((b, i) => { const s = state[i], a = s.r1 * 6.28; s.x = W / 2 + Math.cos(a) * W; s.y = H / 2 + Math.sin(a) * H; });
  if (paused) jump();
  wake();
  // The other arrangements are worked out in quiet moments, before the reader reaches them
  const todo = Object.keys(GROUPS).flatMap(name => GROUPS[name].map((g, n) => [name, n])), idle = window.requestIdleCallback || (f => setTimeout(f, 60));
  const now = scenes; const next = () => { if (scenes !== now || !todo.length) return; part(...todo.shift()); idle(next); };
  idle(next);
}

// ---------- Movement ----------
const target = (i, s) => {
  if (step !== 'cloud' || paused) return buildScene(step).pos[i];
  const cx = wide ? (X0 + W) / 2 + 20 : W * .5, cy = wide ? H * .53 : (cloudTop + H) / 2, R = wide ? Math.min(W - X0, H) * .42 : Math.min(W * .42, (H - cloudTop) * .44);
  const w = (.25 + s.r1 * .5) * (s.r2 < .5 ? -1 : 1), t = time * w + s.r3 * 6.28, rr = R * (.12 + .92 * Math.sqrt(s.r2 * 2 % 1));
  return { x: cx + Math.cos(t) * rr * (wide ? 1.12 : 1) + Math.sin(time * .5 + s.r1 * 9) * 16, y: cy + Math.sin(t) * rr * .94 + Math.cos(time * .6 + s.r3 * 9) * 16, cap: null };
};
function alphaFor(b) {
  if (step === 'honey') return b.mm <= bees[HONEY].mm ? 1 : .3;
  return 1;
}
// Puts every bee straight into its place, for reduced motion and pausing
function jump() {
  bees.forEach((b, i) => { const s = state[i], t = target(i, s); Object.assign(s, { x: t.x, y: t.y, vx: 0, vy: 0, a: t.cap ? t.cap.angle : s.a, alpha: alphaFor(b), wait: 0 }); });
}
const turn = (a, b, f) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * f; };

const pointer = { x: -999, y: -999, speed: 0, inside: false };
function move(dt) {
  let sum = 0;
  pointer.speed *= Math.exp(-dt * 7);
  bees.forEach((b, i) => {
    const s = state[i], t = target(i, s);
    if (s.wait > 0) { s.wait -= dt; }
    else {
      const dx = t.x - s.x, dy = t.y - s.y, far = Math.hypot(dx, dy), pull = t.cap ? 15 : 7, swirl = Math.min(far, 200) * 2.6 * (s.r1 < .5 ? -1 : 1);
      const n = far || 1;
      let ax = dx * pull - s.vx * 6.4, ay = dy * pull - s.vy * 6.4;
      if (far > 30) { ax += -dy / n * swirl; ay += dx / n * swirl; }
      if (pointer.inside && pointer.speed > 260 && i !== picked) { // a fast cursor scatters bees, a slow one doesn't
        const px = s.x - pointer.x, py = s.y - cam - pointer.y, d = Math.hypot(px, py) || 1;
        if (d < 78) { const f = (1 - d / 78) * Math.min(pointer.speed, 1600) * 2.6; ax += px / d * f; ay += py / d * f; }
      }
      s.vx += ax * dt; s.vy += ay * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    }
    const v = Math.hypot(s.vx, s.vy);
    sum += v;
    s.speed = v;
    s.a = turn(s.a, v > 45 || !t.cap ? Math.atan2(s.vx, -s.vy) : t.cap.angle, 1 - Math.exp(-dt * (v > 45 ? 9 : 6)));
    s.alpha += (alphaFor(b) - s.alpha) * (1 - Math.exp(-dt * 6));
  });
  buzz(sum / N);
}

// ---------- Drawing ----------
// A flat-topped honeycomb cell; stretch makes it longer without changing its height
function cell(x, y, r, stretch = 0) {
  const h = r * .866;
  ctx.beginPath();
  ctx.moveTo(x - r - stretch, y); ctx.lineTo(x - r / 2 - stretch, y - h); ctx.lineTo(x + r / 2 + stretch, y - h);
  ctx.lineTo(x + r + stretch, y); ctx.lineTo(x + r / 2 + stretch, y + h); ctx.lineTo(x - r / 2 - stretch, y + h); ctx.closePath();
}
const show = { axis: 0, honey: 0, ends: 0, home: 0, soc: 0, diet: 0 };
const wanted = () => ({ axis: +['swarm', 'honey', 'explore'].includes(step), honey: +(step === 'honey'), ends: +(step === 'swarm'), home: +(step === 'home'), soc: +(step === 'soc'), diet: +(step === 'diet') });

function text(str, x, y, { font = `500 13px ${MONO}`, align = 'left', colour = INK, halo = true } = {}) {
  ctx.font = font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (halo) { ctx.strokeStyle = '#d9ecf7'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}
const line = (x1, y1, x2, y2, w = 1.5, dash = []) => { ctx.beginPath(); ctx.setLineDash(dash); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.stroke(); ctx.setLineDash([]); };

function drawAxis() {
  const at = v => axis(v, frame.start, frame.end);
  if (wide) {
    const y = H - 48;
    line(frame.start, y, frame.end, y, 2);
    for (let v = 1; v <= 7; v++) { line(at(v), y, at(v), y + 8, 2); text(String(v), at(v), y + 25, { align: 'center', halo: false }); }
    text('mm between the wing bases', frame.end, y - 10, { align: 'right' });
  } else {
    line(27, frame.start, 27, frame.end, 2);
    for (let v = 1; v <= 7; v++) { line(21, at(v), 27, at(v), 2); text(String(v), 9, at(v) + 4.5, { halo: false }); }
    text('mm', 9, frame.start - 8, { halo: false });
  }
}
function drawHoney() {
  const p = axis(bees[HONEY].mm, frame.start, frame.end);
  if (wide) line(p, frame.from - 14, p, H - 48, 1.5, [2, 6]); else line(27, p, W - 8, p, 1.5, [2, 6]);
}
function ringHoney() {
  const s = state[HONEY], u = bees[HONEY].mm * k;
  cell(s.x - Math.sin(s.a) * u * .6, s.y + Math.cos(s.a) * u * .6, u * 2.35);
  ctx.fillStyle = '#f7b928'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
}
function honeyWords() {
  const p = axis(bees[HONEY].mm, frame.start, frame.end), font = `400 ${wide ? 21 : 17}px ${DISPLAY}`;
  if (wide) { text('214 smaller', p - 14, frame.from - 2, { font, align: 'right' }); text('48 bigger', p + 14, frame.from - 2, { font }); }
  else [['214 smaller', p - 56], ['48 bigger', p + 28]].forEach(([str, y]) => {
    ctx.font = font; const w = ctx.measureText(str).width + 32, r = 16.2;
    ctx.fillStyle = INK; cell(W - 6 - w / 2, y + 14, r, w / 2 - r); ctx.fill();
    text(str, W - 22, y + 20, { font, align: 'right', colour: '#eaf5fc', halo: false });
  });
}
function drawEnds() {
  for (const i of [0, N - 1]) {
    const s = state[i], u = bees[i].mm * k, name = bees[i].en, words = mm(bees[i]);
    if (wide) {
      const last = i > 0, y = last ? s.y + u * 2.5 + 46 : s.y - u * 2 - 56, x = last ? W - 22 : s.x - 6;
      if (last) line(s.x, y - 20, s.x, s.y + u * 2.6, 1.5); else line(s.x, y + 24, s.x, s.y - u * 2.2, 1.5);
      text(name, x, y, { font: `400 17px ${DISPLAY}`, align: last ? 'right' : 'left' }); text(words, x, y + 17, { align: last ? 'right' : 'left' });
    } else {
      const align = i ? 'right' : 'left', x = i ? s.x - u * 2.7 : s.x + u * 3 + 8;
      const [first, ...rest] = name.split(' '), rows = i ? [first, rest.join(' ')] : [name]; // two rows keep clear of the axis
      rows.forEach((row, n) => text(row, x, s.y + 1 + (n - rows.length + 1) * 15, { font: `400 14px ${DISPLAY}`, align }));
      text(words, x, s.y + 16, { font: `500 12px ${MONO}`, align });
    }
  }
}
function drawGround(y) {
  ctx.fillStyle = '#ecd3a0'; ctx.fillRect(0, y, W, H - y);
  ctx.fillStyle = 'rgba(20,38,74,.2)';
  for (let i = 0; i < W * (H - y) / 2600; i++) {
    const a = Math.sin(i * 12.99) * 43758.5, b = Math.sin(i * 78.23) * 12543.1;
    ctx.beginPath(); ctx.ellipse((a - Math.floor(a)) * W, y + 12 + (b - Math.floor(b)) * (H - y), 1 + i % 3, 1.2, 0, 0, 7); ctx.fill();
  }
  line(0, y, W, y, 2.5);
  ctx.beginPath();
  for (let x = 6; x < W; x += 13) { const h = 5 + (x * 7 % 11); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 1, y - h * .6, x + 4 - x % 7, y - h); }
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
}
function groupLabels(scene, ground) {
  for (const l of scene.labels) {
    const big = `400 ${wide ? 24 : 16}px ${DISPLAY}`, num = `500 ${wide ? 17 : 13}px ${MONO}`, inSoil = ground && l.y > ground;
    ctx.font = big; const a = ctx.measureText(l.text).width; ctx.font = num; const b = ctx.measureText(String(l.n)).width, full = a + 9 + b, x = Math.min(W - 8 - full, l.x - full / 2);
    const colour = l.red ? POPPY : INK;
    text(l.text, x, l.y, { font: big, colour, halo: !inSoil }); text(String(l.n), x + a + 9, l.y, { font: num, colour, halo: !inSoil });
  }
}

const order = bees.map(b => b.i).reverse(); // big bees first, so small ones stay visible on top
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.translate(0, -cam);
  const layer = (a, f) => { if (a > .01) { ctx.globalAlpha = a; f(); ctx.globalAlpha = 1; } };
  if (scenes.home) layer(show.home, () => drawGround(scenes.home.ground));
  layer(show.axis, drawAxis);
  layer(show.honey, drawHoney);
  const one = i => {
    const s = state[i], u = bees[i].mm * k, moving = !paused;
    const flying = moving && s.speed > 60, flutter = moving && Math.sin(time * .7 + s.r1 * 40) > .94;
    const open = (flying || flutter) && Math.floor(time * 13 + s.r2 * 9) % 2 === 0;
    const pic = sprites[i][open ? 1 : 0], size = pic.width / dpr, bob = moving ? Math.min(1.5, u * .07) : 0;
    const a = s.a + (moving ? Math.sin(time * .9 + s.r3 * 20) * .035 : 0), c = Math.cos(a) * dpr, n = Math.sin(a) * dpr;
    ctx.globalAlpha = s.alpha;
    ctx.setTransform(c, n, -n, c, (s.x + Math.sin(time * 1.3 + s.r1 * 20) * bob) * dpr, (s.y - cam + Math.cos(time * 1.1 + s.r2 * 20) * bob) * dpr);
    ctx.drawImage(pic, -size / 2, -size / 2, size, size);
  };
  const level = () => ctx.setTransform(dpr, 0, 0, dpr, 0, -cam * dpr);
  const chosen = hovered >= 0 ? hovered : picked;
  for (const i of order) if (i !== chosen) one(i);
  level();
  if (chosen >= 0 && (step !== 'cloud' || hovered >= 0)) {
    const s = state[chosen], u = bees[chosen].mm * k, a = s.a, r = Math.max(13, u * 2);
    ctx.globalAlpha = 1; cell(s.x - Math.sin(a) * u * .6, s.y + Math.cos(a) * u * .6, r);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill(); ctx.strokeStyle = POPPY; ctx.lineWidth = 3; ctx.stroke();
  }
  if (chosen >= 0) { one(chosen); level(); }
  if (show.honey > .01) { layer(show.honey, ringHoney); one(HONEY); level(); }
  ctx.globalAlpha = 1;
  layer(show.honey, honeyWords);
  layer(show.ends, drawEnds);
  for (const g of Object.keys(GROUPS)) if (scenes[g]) layer(show[g], () => groupLabels(scenes[g], g === 'home' && scenes[g].ground));
}

let raf = 0, last = 0, onScreen = true;
function tick(now) {
  raf = 0;
  const dt = Math.min(.034, (now - last) / 1000 || .016); last = now;
  const want = wanted();
  if (paused) Object.assign(show, want);
  else {
    time += dt; move(dt);
    if (pointer.inside) hover();
    for (const n in show) show[n] += (want[n] - show[n]) * (1 - Math.exp(-dt * (want[n] ? 3.4 : 9)));
  }
  // On a phone, slide the swarm up so that the chosen bee clears the explore card
  const view = !wide && step === 'explore' && picked >= 0 ? Math.max(0, Math.min(frame.end + 30 - clear('explore'), buildScene('explore').pos[picked].y - (66 + clear('explore')) / 2)) : 0;
  cam = paused ? view : cam + (view - cam) * (1 - Math.exp(-dt * 6));
  draw(); placeTip();
  if (!paused && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
}
const wake = () => { if (!raf) { raf = requestAnimationFrame(tick); } };

function go(name) {
  if (name === step || !scenes.swarm) return;
  step = name;
  if (paused) jump();
  else state.forEach(s => { s.wait = s.r3 * .45; });
  hovered = -1; pointer.stale = true;
  if (step === 'explore') pick(shownInCard); else unpick();
  wake();
}

// ---------- Choosing a bee ----------
// pinned: the label stays on the chosen bee. Only for touch and arrow keys, which can't hover
let hovered = -1, picked = -1, shownInCard = -1, pinned = false;
function placeTip() {
  const i = hovered >= 0 ? hovered : pinned && step !== 'explore' ? picked : -1;
  tip.hidden = i < 0;
  if (i < 0) return;
  if (tip.dataset.i !== String(i)) {
    const b = bees[i]; tip.dataset.i = i;
    tip.innerHTML = `<strong>${b.en}</strong><span>${mm(b)}, ${versus(b)}</span>`;
  }
  const s = state[i], sy = s.y - cam, u = bees[i].mm * k, w = tip.offsetWidth, h = tip.offsetHeight, off = Math.max(16, u * 2.3);
  tip.style.left = Math.max(8, Math.min(W - w - 8, s.x - w / 2)) + 'px';
  tip.style.top = (sy - off - h > 60 ? sy - off - h : sy + off + u) + 'px';
}
// The bee under the mouse now, checked every frame because the bees move too. Bees in full flight don't count,
// and after the swarm regroups no label shows until the mouse next moves.
function hover() {
  const i = pointer.inside && !pointer.stale && (paused || pointer.speed <= 900) ? beeAt(pointer.x, pointer.y, 7) : -1;
  hovered = i >= 0 && !paused && state[i].speed > 90 ? -1 : i;
  picker.classList.toggle('on-bee', hovered >= 0);
}
function beeAt(x, y, slack) {
  y += cam;
  let best = -1, d = slack;
  bees.forEach((b, i) => {
    const s = state[i], u = b.mm * k, len = lookOf(b.sp).al, sx = Math.sin(s.a), cy = -Math.cos(s.a);
    for (const f of [.7, 0, -.7, -(.4 + len * .75)]) { const q = Math.hypot(s.x + sx * f * u - x, s.y + cy * f * u - y) - u * .6; if (q < d) { d = q; best = i; } }
  });
  return best;
}
function pick(i) {
  picked = (i + N) % N;
  const b = bees[picked];
  picker.setAttribute('aria-valuenow', picked + 1);
  picker.setAttribute('aria-valuetext', `${b.en}, ${mm(b)}, lives ${lives(b).toLowerCase()}`);
  fillCard(b); wake();
}
function unpick() { picked = -1; pinned = false; picker.setAttribute('aria-valuetext', 'None chosen'); wake(); }
function fillCard(b) {
  if (shownInCard === b.i) return;
  shownInCard = b.i;
  $('[data-name]').textContent = b.en; $('[data-latin]').textContent = b.sp;
  $('[data-size]').textContent = `${mm(b)}, ${versus(b)}`;
  const who = b.n === 1 ? { females: 'female', workers: 'worker' }[b.by] : b.by;
  $('[data-facts]').innerHTML = [['Lives', lives(b)], ['Nests in', nests(b)], ['Pollen', pollen(b)], ['Measured', `${b.n} ${who}`]].map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('');
  const c = $('[data-portrait]'), x = c.getContext('2d'), look = lookOf(b.sp), u = 280 / (4.3 + look.al * .95);
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 280, 242);
  x.beginPath(); [[4, 121], [72, 3], [208, 3], [276, 121], [208, 239], [72, 239]].forEach(([a, b]) => x.lineTo(a, b)); x.closePath();
  x.fillStyle = '#cfe7f5'; x.fill(); x.strokeStyle = INK; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke();
  x.translate(140, 121 - (look.al - 1.1) * u / 2 + u * .1); drawBee(x, b.sp, u, .3);
}

picker.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, dt = Math.max(8, e.timeStamp - (pointer.at || 0));
  if (pointer.inside) pointer.speed = pointer.speed * .6 + Math.hypot(x - pointer.x, y - pointer.y) / dt * 1000 * .4;
  Object.assign(pointer, { x, y, at: e.timeStamp, inside: true, touch: false });
  pointer.cx = e.clientX; pointer.cy = e.clientY; pointer.stale = pinned = false;
  hover(); wake();
});
picker.addEventListener('pointerleave', () => { pointer.inside = false; hover(); wake(); });
// Scrolling can slide a story card under a cursor that hasn't moved
addEventListener('scroll', () => {
  if (pointer.inside && document.elementFromPoint(pointer.cx, pointer.cy) !== picker) { pointer.inside = false; hover(); wake(); }
}, { passive: true });
picker.addEventListener('blur', () => { if (!pointer.touch) { pinned = false; wake(); } });
// Not every browser gives a click a pointerType, so it is noted when the press starts
picker.addEventListener('pointerdown', e => { pointer.touch = e.pointerType === 'touch'; });
picker.addEventListener('click', e => {
  const r = stage.getBoundingClientRect();
  const i = beeAt(e.clientX - r.left, e.clientY - r.top, pointer.touch ? 24 : 9);
  hovered = -1;
  if (i >= 0) { pick(i); pinned = pointer.touch; } else unpick();
});
picker.addEventListener('keydown', e => {
  const jumpTo = { ArrowRight: picked + 1, ArrowUp: picked + 1, ArrowLeft: picked - 1, ArrowDown: picked - 1, PageUp: picked + 10, PageDown: picked - 10, Home: 0, End: N - 1 }[e.key];
  if (e.key === 'Escape') unpick();
  if (jumpTo === undefined) return;
  e.preventDefault(); hovered = -1; pointer.inside = pointer.touch = false; pinned = true;
  pick(picked < 0 ? (e.key === 'End' ? N - 1 : 0) : Math.max(0, Math.min(N - 1, jumpTo)));
});
$('[data-prev]').onclick = () => pick(Math.max(0, (picked < 0 ? shownInCard : picked) - 1));
$('[data-next]').onclick = () => pick(Math.min(N - 1, (picked < 0 ? shownInCard : picked) + 1));
$('[data-random]').onclick = () => { let i; do i = Math.floor(Math.random() * N); while (i === shownInCard); pick(i); };

// ---------- Search ----------
const input = $('#bee-search'), options = $('#bee-options');
const plain = s => s.toLowerCase().replace(/[’']/g, '').replace(/-/g, ' ');
let found = [], active = -1;
function closeList() { options.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
function openList() {
  const q = plain(input.value.trim());
  if (!q) return closeList();
  found = bees.filter(b => plain(b.en).includes(q) || plain(b.sp).includes(q))
    .sort((a, b) => !plain(a.en).startsWith(q) - !plain(b.en).startsWith(q) || a.en.localeCompare(b.en));
  options.innerHTML = found.length ? found.map((b, n) => `<li role="option" id="bee-opt-${n}" data-i="${b.i}" aria-selected="false">${b.en} <i>${b.sp}</i></li>`).join('')
    : '<li class="none" role="option" aria-disabled="true" aria-selected="false">No bee by that name here</li>';
  options.hidden = false; options.scrollTop = 0; active = -1; input.setAttribute('aria-expanded', 'true'); input.removeAttribute('aria-activedescendant');
}
function choose(i) { input.value = ''; closeList(); hovered = -1; pick(i); }
input.addEventListener('input', openList);
input.addEventListener('blur', () => setTimeout(closeList, 150));
input.addEventListener('keydown', e => {
  if (e.key === 'Escape') { input.value = ''; closeList(); }
  if (e.key === 'Enter' && !options.hidden && found.length) { e.preventDefault(); choose(found[Math.max(0, active)].i); }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !options.hidden && found.length) {
    e.preventDefault();
    options.children[active]?.setAttribute('aria-selected', 'false');
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
    const li = options.children[active]; li.setAttribute('aria-selected', 'true'); li.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', li.id);
  }
});
options.addEventListener('mousedown', e => e.preventDefault()); // keeps the cursor in the search box
options.addEventListener('click', e => { const li = e.target.closest('[data-i]'); if (li) choose(+li.dataset.i); });

// ---------- Sound ----------
// Two public-domain recordings: a real swarm for the background, and one bee in flight played as
// several bees that drift past at different pitches. Both rise as the swarm on screen moves.
// The files are only fetched when the sound is first switched on.
const LOOPS = { 'bee-swarm.mp3': 8, 'bee-flight.mp3': 15 }, LEAD = .1; // seconds in the loop; each file has a little spare at both ends
const VOICES = 9;
let audio = null, soundOn = false, soundTimer = 0, bustle = 0;
const soundButton = $('[data-sound]'), motionButton = $('[data-motion]');

async function loadSound() {
  const ac = new (window.AudioContext || window.webkitAudioContext)(), master = ac.createGain(), limit = ac.createDynamicsCompressor();
  master.gain.value = 0; limit.threshold.value = -14; limit.ratio.value = 8;
  master.connect(limit).connect(ac.destination);
  audio = { ac, master, voices: [] };
  const [swarmSound, flight] = await Promise.all(Object.keys(LOOPS).map(async name => {
    const r = await fetch(new URL(name, import.meta.url));
    if (!r.ok) throw new Error(name + ' did not load');
    const bytes = await r.arrayBuffer();
    return { length: LOOPS[name], buffer: await new Promise((yes, no) => ac.decodeAudioData(bytes, yes, no)) };
  }));
  const play = (sound, rate) => {
    const src = ac.createBufferSource(), gain = ac.createGain();
    Object.assign(src, { buffer: sound.buffer, loop: true, loopStart: LEAD, loopEnd: LEAD + sound.length });
    src.playbackRate.value = rate; gain.gain.value = 0;
    src.connect(gain); src.start(0, LEAD + Math.random() * sound.length);
    return { src, gain, rate };
  };
  audio.bed = play(swarmSound, 1); audio.bed.gain.connect(master);
  for (let n = 0; n < VOICES; n++) {
    const v = play(flight, .74 * 1.075 ** n), pan = ac.createStereoPanner?.();
    if (pan) v.gain.connect(pan).connect(master); else v.gain.connect(master);
    audio.voices.push(Object.assign(v, { pan, pace: .16 + Math.random() * .2, from: Math.random() * 6.28 }));
  }
}
const buzz = speed => { bustle = speed; };
function mix() {
  if (!audio?.bed) return;
  const { ac, master, bed, voices } = audio, now = ac.currentTime, heard = soundOn && onScreen && !document.hidden;
  const busy = paused ? 0 : Math.min(1, bustle / 260);
  master.gain.setTargetAtTime(heard ? .7 + busy * .3 : 0, now, heard ? .35 : .08);
  bed.gain.gain.setTargetAtTime(.3 + busy * .2, now, .4);
  bed.src.playbackRate.setTargetAtTime(1 + busy * .06, now, .4);
  for (const v of voices) {
    const t = now * v.pace * (1 + busy * .8) + v.from, near = Math.max(0, Math.sin(t)) ** 3; // each bee comes close, then goes
    v.gain.gain.setTargetAtTime((.05 + near * .95) * (.6 + busy * .4), now, .18);
    v.pan?.pan.setTargetAtTime(-Math.cos(t) * .85, now, .18);
    v.src.playbackRate.setTargetAtTime(v.rate * (1 + Math.cos(t) * .025 + busy * .07), now, .2); // pitch falls as it passes
  }
}
function setSound(on) {
  soundOn = on;
  soundButton.setAttribute('aria-pressed', on); soundButton.textContent = on ? 'Buzz: on' : 'Buzz: off';
  clearInterval(soundTimer);
  if (on) { audio.ac.resume(); soundTimer = setInterval(mix, 100); }
  else setTimeout(() => { if (!soundOn) audio?.ac.suspend(); }, 500);
  mix();
}
soundButton.onclick = () => {
  if (!audio) loadSound().catch(() => { setSound(false); audio?.ac.close(); audio = null; soundButton.textContent = 'No sound'; });
  setSound(!soundOn);
};
function setPaused(p) {
  paused = p;
  motionButton.textContent = p ? 'Move bees' : 'Pause bees';
  if (p && scenes.swarm) jump();
  buzz(0); wake();
}
motionButton.removeAttribute('aria-pressed');
motionButton.onclick = () => setPaused(!paused);
calm.addEventListener('change', () => setPaused(calm.matches));

// ---------- Start ----------
$('[data-table] tbody').innerHTML = bees.map(b => `<tr><th scope="row">${b.en}</th><td>${b.sp}</td><td>${b.mm.toFixed(2)}</td><td>${lives(b)}</td><td>${nests(b)}</td><td>${pollen(b)}</td></tr>`).join('');
fillCard(bees[HONEY]);
if (paused) setPaused(true);
resize();
new ResizeObserver(resize).observe(stage);
document.fonts?.ready.then(() => { resize(); wake(); });
const steps = [...document.querySelectorAll('[data-step]')];
let watch;
function watchSteps() { // the line a step has to cross is lower down on a phone
  watch?.disconnect();
  watch = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) go(e.target.dataset.step); }, { rootMargin: small.matches ? '-70% 0px -30% 0px' : '-50% 0px -50% 0px' });
  steps.forEach(s => watch.observe(s));
}
watchSteps();
small.addEventListener('change', watchSteps);
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; mix(); if (onScreen) wake(); }).observe(stage);
document.addEventListener('visibilitychange', () => { mix(); if (!document.hidden) wake(); });
