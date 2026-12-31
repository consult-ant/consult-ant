// Ice Rink: screens, saving, the main loop and the timing game. The rules are in rules.js, the
// data in catalogue.js, and the drawing in skater.js, moves.js and rinks.js.
import { TRICKS, TRICK, MAX_SET, SKIN, EYES, STARTER, HAIRCOL, OUTFITS, HAIR, SKATES, EXTRAS, SLOTS, TRAILS, RINKS, ROOM, LATEST, SHOP, byId } from './catalogue.js';
import { drawSkater, STAND } from './skater.js';
import { POSES, blend, ease, skating, standing, trickFrame, afterFrame, timing, poster } from './moves.js';
import { drawRink, drawWeather, drawDressingRoom, forgetStrips, rinkCard, roomCard } from './rinks.js';
import { widths, grade, overall, starsFor, comboTimes, judge, judgeTotal, judgeBonus } from './rules.js';
import { drawJudge } from './judges.js';
import { sfx, music, hush, audience, isOn, setOn } from './audio.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) e.append(k); return e; };
const attr = (e, o) => { for (const k in o) e.setAttribute(k, o[k]); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const INK = '#3a2136', FONT = 'Grandstander, "Trebuchet MS", sans-serif';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const plural = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;
const say = (t) => { $('say').textContent = ''; setTimeout(() => { $('say').textContent = t; }, 30); };

// ---------- the saved skater ----------
const KEY = 'ice-rink-save', SHOW_TIME = 60;
const START = {
  girl: { hair: 'ponytail', outfit: 'dress', skates: 'white', hairCol: 'h3', starter: 'c1' },
  boy: { hair: 'tousled', outfit: 'jacket', skates: 'black', hairCol: 'h2', starter: 'c2' },
};
const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
const free = (list) => list.filter((x) => !x.price).map((x) => x.id);
const fresh = (who = 'girl') => ({ v: 1, name: '', who, stars: 0, look: { skin: 's2', eyes: 'e1', head: null, face: null, extra: null, trail: 'frost', ...START[who] }, room: Object.fromEntries(Object.entries(ROOM).map(([k, [, list]]) => [k, list[0].id])), own: Object.fromEntries(Object.keys(SHOP).map((k) => [k, []])), set: free(TRICKS), rink: 'local', shows: 0, best: 0, tries: 0 });
// Rebuild from what was stored, keeping only things that make sense.
function restore(raw) {
  let d; try { d = JSON.parse(raw); } catch { return null; }
  if (!d || typeof d !== 'object' || d.v !== 1 || !cleanName(d.name)) return null;
  const s = fresh(d.who === 'boy' ? 'boy' : 'girl'), num = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
  s.name = cleanName(d.name); s.stars = num(d.stars); s.shows = num(d.shows); s.best = Math.min(40, Number.isFinite(d.best) ? Math.max(0, d.best) : 0); s.tries = num(d.tries);
  for (const k in SHOP) if (Array.isArray(d.own?.[k])) s.own[k] = SHOP[k].filter((x) => x.price && d.own[k].includes(x.id)).map((x) => x.id);
  const l = d.look || {}, has = (k, list, id) => list.some((x) => x.id === id && (!x.price || s.own[k].includes(id)));
  for (const [f, k, list] of [['hair', 'hair', HAIR], ['hairCol', 'hairCol', HAIRCOL], ['outfit', 'outfit', OUTFITS], ['skates', 'skates', SKATES], ['trail', 'trail', TRAILS]]) if (has(k, list, l[f])) s.look[f] = l[f];
  for (const [f, list] of [['skin', SKIN], ['eyes', EYES], ['starter', STARTER]]) if (list.some((x) => x.id === l[f])) s.look[f] = l[f];
  for (const f of SLOTS) for (const id of [l[f], l.extra]) if (!s.look[f] && has('extra', EXTRAS.filter((x) => x.slot === f), id)) s.look[f] = id;   // glasses were kept under extra in v1.0
  for (const k in ROOM) if (has(k, SHOP[k], d.room?.[k])) s.room[k] = d.room[k];
  if (Array.isArray(d.set)) { const set = [...new Set(d.set)].filter((id) => has('trick', TRICKS, id)).slice(0, MAX_SET); if (set.length) s.set = set; }
  if (has('rink', RINKS, d.rink)) s.rink = d.rink;
  return s;
}
let S = null; try { S = restore(localStorage.getItem(KEY)); } catch { /* storage blocked: play without saving */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* not saved */ } };
const owns = (kind, x) => !x.price || S.own[kind].includes(x.id);

// ---------- the view ----------
const canvas = $('scene'), ctx = canvas.getContext('2d'), buf = document.createElement('canvas'), bctx = buf.getContext('2d');
const V = { W: 0, H: 0, dpr: 1, wide: true }, GROW = 1.75;     // the closing ring starts this much bigger than the target
let mode = 'title', T = 0, lastNow = 0;
function layout() {
  V.W = innerWidth; V.H = innerHeight; V.dpr = Math.min(devicePixelRatio || 1, 2); V.wide = V.W >= V.H;
  canvas.width = Math.round(V.W * V.dpr); canvas.height = Math.round(V.H * V.dpr);
  const low = V.H < 520, bar = V.wide ? (low ? 92 : 146) : 224;
  // on the ice: leave room for the trick buttons
  const rh = V.H - (mode === 'title' && V.wide ? 40 : mode === 'title' ? 250 : bar);
  V.u = clamp(rh / (V.wide ? 560 : 640), 0.42, 1.7); V.s = V.u * (V.wide ? 1.36 : mode === 'title' ? 1.42 : 1.2); V.ground = V.H - (mode === 'title' ? (V.wide ? 90 : 330) : bar) - 16 * V.u;
  // the timing ring sits to the right of the skater: r is its target size, out its size when it opens
  const r = Math.min(70 * V.u, V.W * 0.118), out = r * GROW + 7 * V.u, reach = 112 * V.s;
  V.x = mode === 'title' ? V.W * (V.wide ? 0.68 : 0.55) : V.wide ? Math.min(V.W * 0.4, V.W - 8 - 2 * out - reach) : V.W * 0.31;
  V.ring = { r, out, x: Math.min(V.x + reach + out, V.W - 8 - out), y: V.ground - 105 * V.s };
  // in the dressing room: beside or above the panel
  const p = V.wide ? $('room').querySelector('.panel').offsetWidth || $('makerf').offsetWidth || V.W * 0.5 : 0, sceneH = V.wide ? V.H : V.H * 0.43;
  V.room = { W: V.W - p, H: sceneH, x: (V.W - p) / 2, u: clamp(Math.min(sceneH / (V.wide ? 470 : 440), (V.W - p) / 330), 0.4, 1.75) }; V.room.ground = sceneH - (V.wide ? Math.max(36, (sceneH - 400 * V.room.u) * 0.42) : 26 * V.room.u);
  buf.width = Math.ceil(520 * V.s * V.dpr); buf.height = Math.ceil(470 * V.s * V.dpr);
}
addEventListener('resize', layout);

function go(next) {
  mode = next; for (const id of ['title', 'maker', 'room', 'ice']) $(id).hidden = id !== next;
  layout(); act = null; queued = null; pop = null; bits.length = 0; trail.length = 0;
  audience(next === 'ice' && show);
}

// ---------- on the ice ----------
let act = null, queued = null, show = null, pop = null, cam = 0, strokeT = 0, lastPose = POSES.idle, speed = 1, cheer = 0, streak = { id: null, n: 0 }, demo = { i: 0, wait: 1.2 };
const bits = [], trail = [];

// seconds from the last frame to the moment of the press itself, so a slow device does not make a tap count as late
const sinceFrame = (e) => { const now = performance.now(), at = e && e.timeStamp <= now && e.timeStamp > now - 300 ? e.timeStamp : now; return clamp((at - lastNow) / 1000, -0.2, 0.1); };
function startTrick(id, late = 0) {          // late: how far into the current frame the button was pressed
  const m = timing(id); act = { id, t: -late, marks: m.marks, ring: m.ring, end: m.end, i: 0, grades: [], res: null, after: -1, from: lastPose, flash: null, lifted: false };
  if (mode === 'ice') { S.tries++; paintMoves(); sfx('go'); }
}
function press(id, e) {                         // a trick button
  if (mode !== 'ice' || (show && show.phase !== 'on')) return;
  if (act && !act.res) return tap(e);
  if (act) { queued = id; return; }
  startTrick(id, sinceFrame(e));
}
function tap(e) {
  if (!act || act.res || mode !== 'ice') return;
  const t = act.t + sinceFrame(e), mark = act.marks[act.i];
  if (t < mark - Math.max(0.34, act.ring * 0.45)) return;     // too soon to mean it, such as a double tap
  settle(grade(act.id, (t - mark) * 1000), t);
}
function settle(g, t) {
  act.grades.push(g); act.flash = { g, t: 0, r: ringSize(act.marks[act.i], t) }; act.i++;
  if (act.i < act.marks.length) sfx(g ? 'tick' : 'no'); else act.res = overall(act.grades);
}
function land() {                            // the trick is over: count it
  const { id, res } = act, inShow = !!show; act.after = 0;
  streak = streak.id === id ? { id, n: streak.n + 1 } : { id, n: 1 };
  let combo = 0; if (inShow) { if (res === 'fall') show.combo = 0; else show.combo = streak.n === 1 ? show.combo + 1 : 1; combo = show.combo; }
  const n = starsFor(id, res, { inARow: streak.n, show: inShow, combo }); S.stars += n; if (inShow) { show.list.push({ id, result: res }); show.earned += n; }
  save(); paintHud(); sfx(res); if (TRICK[id].kind === 'jump' && res !== 'fall') sfx('land'); for (let i = 0; i < Math.min(n, 6); i++) sfx('star', i);
  const word = { perfect: 'Perfect!', good: 'Good!', wobble: 'Wobbly', fall: 'Oops!' }[res], bored = n === 1 && streak.n >= 3 && res !== 'wobble';
  pop = { t: 0, word, sub: bored ? 'Mix up your tricks for more stars' : n ? `${TRICK[id].name}  +${n}` : 'Up you get', n, res };
  say(`${TRICK[id].name}: ${word} ${n ? plural(n) : 'No stars'}.${bored ? ' Mix up your tricks for more stars.' : ''}`);
  cheer = Math.max(cheer, { perfect: 1, good: 0.6, wobble: 0.25, fall: 0 }[res]);
  const jump = TRICK[id].kind === 'jump', count = still.matches ? 0 : res === 'fall' ? 26 : jump ? 16 : 6;
  for (let i = 0; i < count; i++) bits.push({ k: 'ice', x: (Math.random() - 0.5) * 30, y: 0, vx: -60 - Math.random() * 190, vy: 60 + Math.random() * 190, t: 0, life: 0.6 });
  for (let i = 0; i < Math.min(n, 9); i++) bits.push({ k: 'star', x: (Math.random() - 0.5) * 60, y: 90 + Math.random() * 60, t: -i * 0.07, life: 0.75 });
  if (res === 'perfect' && inShow && !still.matches) for (let i = 0; i < 44; i++) bits.push({ k: 'paper', x: (Math.random() - 0.5) * 520, y: 330 + Math.random() * 110, vx: (Math.random() - 0.5) * 60, vy: -70 - Math.random() * 70, a: Math.random() * 6, c: ['#ee6352', '#f0b32c', '#3c9ad6', '#5fb48a', '#f08aa8'][i % 5], t: 0, life: 2.4 });
}
const ringSize = (mark, t) => Math.max(0.35, 1 + ((mark - t) / act.ring) * GROW);

function startShow() { show = { phase: 'intro', t: 0, left: SHOW_TIME, list: [], earned: 0, combo: 0, said: 0 }; }
function enterIce(withShow) {
  tryOn = null; show = null; if (withShow) startShow(); streak = { id: null, n: 0 }; cheer = 0; strokeT = 0; hush(1); music(S.rink); go('ice'); paintHud(); paintMoves(); $('iceh').focus();
  say(withShow ? `${S.name} at the ${byId(RINKS, S.rink).name}. The show starts in three seconds.` : 'Free skate. Pick a trick, then press again when the ring closes.');
}
function updateShow(dt) {
  show.t += dt;
  if (show.phase === 'intro') { const n = Math.floor(show.t); if (n >= show.said && n <= 3) { show.said = n + 1; if (n < 3) sfx('count', false); } if (show.t >= 3) { show.phase = 'on'; show.t = 0; sfx('count', true); paintMoves(); } }
  else if (show.phase === 'on') { const was = Math.ceil(show.left); show.left = Math.max(0, show.left - dt); const now = Math.ceil(show.left); if (now !== was) { paintClock(); if (now === 10) say('Ten seconds left'); if (now <= 5 && now > 0) sfx('tick'); } if (!show.left && !act) { show.phase = 'out'; show.t = 0; queued = null; paintMoves(); sfx('crowd'); cheer = 1; hush(0.35); } }
  else if (show.phase === 'out') { cheer = 1; if (show.t > 2.4) { show.phase = 'done'; results(); } }
}

function update(dt) {
  T += dt; cheer = Math.max(0, cheer - dt * 0.45);
  if (mode === 'ice' && show) updateShow(dt);
  if (mode === 'title' && !act) { demo.wait -= dt; if (demo.wait < 0) { const ids = ['bunny', 'eagle', 'waltz', 'biellmann', 'salchow', 'bauer', 'splitjump', 'layback', 'axel', 'camel']; startTrick(ids[demo.i++ % ids.length]); demo.wait = 1.6; } }
  let f;
  if (act) {
    act.t += dt; if (act.flash) act.flash.t += dt;
    const jumpAt = act.end - 0.6; if (mode === 'ice' && !act.lifted && TRICK[act.id].kind === 'jump' && act.t > jumpAt) { act.lifted = true; sfx('jump'); }
    if (mode === 'title') { if (!act.res && act.t >= act.end) act.res = 'perfect'; if (act.res && act.after < 0) act.after = 0; }
    else { const late = widths(act.id).wobble / 1000; if (!act.res && act.t > act.marks[act.i] + late) settle(0, act.t); if (act.res && act.after < 0 && act.t >= act.end) land(); }
    if (act.after >= 0) { f = afterFrame(act.id, act.res, act.after); act.after += dt; if (!f) { act = null; strokeT = 0; if (mode === 'ice') { const q = queued; queued = null; if (q && (!show || (show.phase === 'on' && show.left > 0))) startTrick(q); else paintMoves(); } } }
    else f = trickFrame(act.id, act.t, still.matches);
    if (act && f && act.after < 0 && act.t < 0.16) f = { ...f, pose: blend(act.from, f.pose, ease(act.t / 0.16)) };
  }
  if (!f) {
    strokeT += dt; f = skating(strokeT, 1);
    if (mode === 'ice' && show) {
      if (show.phase === 'intro') { const k = ease((show.t - 0.4) / 0.6) * (1 - ease((show.t - 2.5) / 0.5)); f = { ...f, pose: blend(f.pose, POSES.joy, k), yaw: f.yaw - 40 * k, speed: 1 - k * 0.8, mood: 'open' }; strokeT = show.t < 2.5 ? 0 : strokeT; }
      if (show.phase === 'out' || show.phase === 'done') { const t = show.t, k = ease(t / 0.4), b = show.phase === 'done' ? 0 : ease((t - 0.9) / 0.4) * (1 - ease((t - 1.9) / 0.4)); f = { ...f, pose: blend(blend(f.pose, POSES.joy, k), POSES.bow, b), yaw: f.yaw - 34 * k, speed: 1 - k, mood: 'joy' }; }
    }
  }
  speed += (f.speed - speed) * Math.min(1, dt * 6); const gone = speed * dt * (still.matches ? 120 : 250); cam += gone; f.go = gone;
  lastPose = f.pose; sk = f;
  trail.push({ at: cam, up: f.air > 2 || f.seat }); if (trail.length > 110) trail.shift();
  for (const b of bits) { b.t += dt; if (b.t < 0) continue; if (b.k === 'ice') { b.x += b.vx * dt; b.y = Math.max(0, b.y + b.vy * dt); b.vy -= 620 * dt; } if (b.k === 'paper') { b.x += b.vx * dt - gone * 0.5; b.y += b.vy * dt; b.a += dt * 5; } }
  for (let i = bits.length; i--;) if (bits[i].t > bits[i].life) bits.splice(i, 1);
  if (pop) { pop.t += dt; if (pop.t > 1.35) pop = null; }
}
let sk = { pose: POSES.idle, yaw: -32, air: 0, flip: 0, spin: 0, mood: 'smile' };
const blinkAt = (t) => (t * 0.9) % 3.4 < 0.12;

// Paint the skater once, off to one side, so the ice can show a reflection of the same picture.
function skaterPicture(look, f, s) {
  const w = buf.width / V.dpr, h = buf.height / V.dpr, y0 = h - 60 * s; bctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); bctx.clearRect(0, 0, w, h);
  drawSkater(bctx, look, f.pose, { ...f, air: 0, x: w / 2, y: y0, s, t: T, wind: clamp(speed * 0.5, 0, 0.6) * (f.spin ? 0.2 : 1), blink: blinkAt(T), calm: still.matches }); return { w, h, y0 };
}
const titleLook = { skin: 's4', eyes: 'e3', hair: 'puffs', hairCol: 'h1', outfit: 'sunset', skates: 'gold', starter: 'c1', head: null, face: null, extra: null, trail: 'golden' };
function drawIce() {
  const { W, H, u, s, ground, x, dpr } = V, rink = S ? S.rink : 'local', calm = still.matches, v = { W, H, u, ground, cam, t: T, calm, cheer, dpr, x };
  drawRink(ctx, rink, v);
  // the line the blade has cut
  drawTrail(byId(TRAILS, (S ? S.look : titleLook).trail).id);
  // low gravity on the moon; a small screen flattens the highest jumps so the skater stays in view
  const float = byId(RINKS, rink).float || 1, room = clamp((ground / s - 212) / (94 * float), 0.3, 1);
  const f = sk, air = (f.air || 0) * float * room * s, look = S ? S.look : titleLook, b = skaterPicture(look, f, s);
  ctx.globalAlpha = 0.2; ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(x, ground + 3 * u, Math.max(18, 44 - f.air * 0.22) * s, Math.max(3.5, 7.5 - f.air * 0.035) * s, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.globalAlpha = 0.17; ctx.beginPath(); ctx.rect(0, ground, W, H); ctx.clip(); ctx.translate(x - b.w / 2, ground + b.y0 * 0.8 + air * 0.8 + 3 * u); ctx.scale(1, -0.8); ctx.drawImage(buf, 0, 0, b.w, b.h); ctx.restore();
  ctx.globalAlpha = 1; ctx.drawImage(buf, x - b.w / 2, ground - b.y0 - air, b.w, b.h);
  drawBits(); drawWeather(ctx, rink, v);
  if (mode === 'ice') { drawRing(); drawPop(); if (show && show.phase === 'intro') drawIntro(); }
}
function drawTrail(id) {
  const { u, x, ground } = V, y = ground + 1.5 * u, cut = (dy, w, c) => { ctx.lineCap = 'round'; ctx.lineWidth = w * u; ctx.strokeStyle = c; ctx.beginPath(); let on = false; for (const p of trail) { const px = x - (cam - p.at) * u; if (p.up) { on = false; continue; } ctx[on ? 'lineTo' : 'moveTo'](px, y + dy * u); on = true; } ctx.stroke(); };
  if (id === 'rainbow') { ['#ee6352', '#f3a83b', '#5fb48a', '#3c9ad6', '#8658b8'].forEach((c, i) => cut(i * 2.8 - 1.4, 3, c)); return; }
  if (id === 'golden') { cut(0, 6, '#f0b32c'); cut(-0.6, 2, '#fff1b8'); return; }
  if (id === 'rose') { cut(0, 6, '#ff6fa5'); cut(-0.6, 2, '#ffe0ec'); return; }
  if (id !== 'stardust') return cut(0, 2.6, 'rgba(255,255,255,.95)');
  cut(0, 5, 'rgba(183,155,255,.75)'); cut(0, 1.8, '#ffffff');
  // a star every so often along the cut, fixed to the ice
  const gap = 26; for (const [i, p] of trail.entries()) { const q = trail[i - 1]; if (!q || p.up || q.up || Math.floor(p.at / gap) === Math.floor(q.at / gap)) continue; const n = Math.floor(p.at / gap), k = still.matches ? 0.8 : 0.6 + 0.4 * Math.sin(T * 6 + n * 2.1); starShape(x - (cam - n * gap) * u, y + ((n * 7) % 5 - 2.5) * 3 * u, (4.5 + (n * 5) % 4) * k * u, n % 2 ? '#ffe37a' : '#ffffff'); }
}
function starShape(x, y, r, fill, line = 0) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * Math.PI - Math.PI / 2, q = i % 2 ? r * 0.46 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); if (line) { ctx.lineJoin = 'round'; ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke(); } ctx.fillStyle = fill; ctx.fill(); }
function drawBits() {
  const { u, x, ground, s } = V;
  for (const b of bits) {
    if (b.t < 0) continue; const k = b.t / b.life;
    if (b.k === 'ice') { ctx.globalAlpha = 1 - k; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + b.x * u, ground - b.y * u, 3.2 * u, 0, 7); ctx.fill(); }
    if (b.k === 'paper') { ctx.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1; ctx.save(); ctx.translate(x + b.x * u, ground - b.y * u); ctx.rotate(b.a); ctx.fillStyle = b.c; ctx.fillRect(-5 * u, -3 * u * Math.abs(Math.cos(b.a * 1.3)), 10 * u, 6 * u * Math.abs(Math.cos(b.a * 1.3)) + 1); ctx.restore(); }
    if (b.k === 'star') { const e = k * k, sx = x + b.x * s, sy = ground - b.y * s, px = sx + (92 - sx) * e, py = sy + (34 - sy) * e - Math.sin(k * Math.PI) * 40 * u; starShape(px, py, (15 - 5 * k) * u, '#f0b32c', 4 * u); }
  }
  ctx.globalAlpha = 1;
}
function text(t, x, y, size, fill, line = 0.24) { ctx.font = `800 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; if (line) { ctx.lineWidth = size * line; ctx.strokeStyle = INK; ctx.strokeText(t, x, y); } ctx.fillStyle = fill; ctx.fillText(t, x, y); }
function drawRing() {
  if (!act || act.after >= 0) return; const { u } = V, { x, y: cy, r: r0, out } = V.ring, w = widths(act.id), perMs = (r0 * GROW) / (act.ring * 1000);
  const circle = (r, lw, c) => { ctx.beginPath(); ctx.arc(x, cy, Math.max(1, r), 0, 7); ctx.lineWidth = lw; ctx.strokeStyle = c; ctx.stroke(); };
  const waiting = act.i < act.marks.length;
  if (waiting) { const band = Math.max(9 * u, w.good * perMs * 1.15); circle(r0, band + 5 * u, 'rgba(58,33,54,.4)'); circle(r0, band, 'rgba(255,246,230,.55)'); circle(r0, Math.max(5 * u, w.perfect * perMs * 1.1), '#f0b32c'); }
  for (let i = act.i; i < act.marks.length; i++) { const until = act.marks[i] - act.t; if (until > act.ring) break; const k = ringSize(act.marks[i], act.t), hot = Math.abs(until * 1000) < w.good && i === act.i; circle(r0 * k, 13 * u, INK); circle(r0 * k, 7.5 * u, hot ? '#ffe37a' : i === act.i ? '#ffffff' : 'rgba(255,255,255,.55)'); }
  if (act.flash && act.flash.t < 0.35) { const k = act.flash.t / 0.35, c = ['#e4574c', '#f0a43c', '#8fe0b4', '#ffe37a'][act.flash.g]; ctx.globalAlpha = 1 - k; circle(r0 * act.flash.r * (1 + k * 0.5), 12 * u * (1 - k) + 3, c); ctx.globalAlpha = 1; }
  if (act.marks.length > 1) for (let i = 0; i < 3; i++) { const g = act.grades[i], px = x + (i - 1) * 30 * u, py = cy + out + 16 * u; ctx.beginPath(); ctx.arc(px, py, 10 * u, 0, 7); ctx.fillStyle = g === undefined ? '#fff6e6' : ['#e4574c', '#f0a43c', '#6fcf9a', '#f0b32c'][g]; ctx.fill(); ctx.lineWidth = 3 * u; ctx.strokeStyle = INK; ctx.stroke(); }
  if (S.tries <= 4 && waiting) { const size = clamp(26 * u, 19, 34), y = cy - out - size * 0.8, tx = fit(x, wideAt('the rings meet!', size)); text('Tap when', tx, y - size * 1.12, size, '#fff6e6'); text('the rings meet!', tx, y, size, '#fff6e6'); }
}
// the nearest place to x where words this wide stay on the screen
const fit = (x, wide) => clamp(x, wide / 2 + 14, Math.max(wide / 2 + 14, V.W - wide / 2 - 14));
const wideAt = (t, size) => { ctx.font = `800 ${size}px ${FONT}`; return ctx.measureText(t).width; };
function drawPop() {
  if (!pop) return; const { ground, u, s } = V, big = clamp(58 * u, 34, 76), x = fit(V.x, Math.max(wideAt(pop.word, big), wideAt(pop.sub, clamp(24 * u, 18, 30)) + 60)), k = still.matches ? 1 : clamp(pop.t / 0.16, 0, 1), rise = still.matches ? 0 : pop.t * 16 * u, y = Math.max(ground - 262 * s - rise, 128), c = { perfect: '#ffd34d', good: '#a9ecc8', wobble: '#ffc58f', fall: '#ffb3a8' }[pop.res];
  ctx.globalAlpha = clamp((1.35 - pop.t) * 4, 0, 1); text(pop.word, x, y, big * (0.7 + 0.3 * k + Math.sin(k * Math.PI) * 0.15), c); const size = clamp(24 * u, 18, 30), ty = y + clamp(46 * u, 30, 60); text(pop.sub, x, ty, size, '#fff6e6'); if (pop.n && !pop.sub.startsWith('Mix')) { ctx.font = `800 ${size}px ${FONT}`; starShape(x + ctx.measureText(pop.sub).width / 2 + size * 0.75, ty - size * 0.08, size * 0.52, '#f0b32c', size * 0.2); } ctx.globalAlpha = 1;
}
function drawIntro() {
  const { W, u, ground, s, x } = V, n = 3 - Math.floor(show.t), y = Math.max(ground - 285 * s, 150); let size = clamp(64 * u, 34, 84); ctx.font = `800 ${size}px ${FONT}`; const w = ctx.measureText(S.name).width; size *= Math.min(1, (W * 0.86) / w);
  text(S.name, fit(x, wideAt(S.name, size)), y, size, '#ffd34d'); if (n > 0) text(String(n), x + 118 * s, ground - 110 * s, clamp(96 * u, 60, 130), '#fff6e6');
}

function paintMoves() {
  const box = $('moves'), busy = !!act; box.classList.toggle('busy', busy);
  if (box.dataset.key !== S.set.join() + JSON.stringify(S.look)) {
    box.dataset.key = S.set.join() + JSON.stringify(S.look); box.dataset.n = S.set.length; box.style.setProperty('--n', S.set.length); box.replaceChildren();
    S.set.forEach((id, i) => { const t = TRICK[id], c = el('canvas'), b = el('button', { type: 'button', className: 'move' }, c, attr(el('kbd', { textContent: i + 1 }), { 'aria-hidden': 'true' }), t.name), pips = attr(el('span', { className: 'pips' }), { 'aria-hidden': 'true' }); for (let k = 0; k < t.tier; k++) pips.append(el('i')); b.append(pips); b.dataset.id = id; box.append(b); trickPic(c, id, 88, 84, 0.39, false); });
  }
  for (const b of box.children) { b.classList.toggle('now', busy && act.id === b.dataset.id); b.disabled = !!show && show.phase !== 'on'; }
}
function paintClock() { const c = $('clock'); c.hidden = !show; if (show) { c.textContent = Math.ceil(show.left) + 's'; c.classList.toggle('low', show.left <= 10); } }
function paintHud() { $('wallet').textContent = $('purse').textContent = S.stars; paintClock(); const m = show ? comboTimes(show.combo) : 1, c = $('combo'); c.hidden = !show || show.combo < 2; if (!c.hidden) c.textContent = m > 1 ? `Combo ${show.combo}: stars ×${m}` : `Combo ${show.combo}`; $('leave').textContent = show ? 'Leave show' : 'Dressing room'; }

$('moves').addEventListener('pointerdown', (e) => { if (e.button) return; const b = e.target.closest('.move'); e.stopPropagation(); if (b && !b.disabled) press(b.dataset.id, e); else tap(e); });
$('moves').addEventListener('click', (e) => { const b = e.target.closest('.move'); if (b && e.detail === 0) press(b.dataset.id); });   // keyboard and assistive tech
canvas.addEventListener('pointerdown', (e) => { if (mode === 'ice' && !e.button) tap(e); });
addEventListener('keydown', (e) => {
  if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === 'm' || e.key === 'M') return $('snd').click();
  if (mode !== 'ice') return;
  if (act && !act.res && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) tap(e); return; }
  const n = Number(e.key); if (n >= 1 && n <= S.set.length && !e.repeat) { e.preventDefault(); press(S.set[n - 1], e); }
});
$('leave').addEventListener('click', () => { sfx('tap'); openRoom(); });

// ---------- after a show ----------
const JUDGES = [['timing', 'Timing'], ['flow', 'Flow'], ['difficulty', 'Difficulty'], ['variety', 'Variety']];
const TIPS = { timing: 'Tap just as the white ring meets the gold one.', flow: 'Land eight tricks in a row, never the same one twice running, for full marks on flow.', variety: 'Land six different tricks for full marks on variety.', difficulty: 'Learn harder tricks to impress the difficulty judge.' };
function results() {
  const m = judge(show.list), bonus = judgeBonus(m), total = judgeTotal(m), record = total > S.best && S.shows > 0;
  S.stars += bonus; S.shows++; S.best = Math.max(S.best, total); save(); paintHud();
  $('resh').textContent = total >= 33 ? `They are on their feet, ${S.name}!` : total >= 23 ? `Lovely skating, ${S.name}!` : total >= 12 ? `Good going, ${S.name}!` : `A brave start, ${S.name}!`;
  $('judges').replaceChildren(...JUDGES.map(([k, name], i) => { const c = attr(el('canvas'), { 'aria-hidden': 'true' }); drawJudge(c, i); if (!still.matches) setTimeout(() => sfx('score', i), 200 + i * 350); return el('li', {}, c, el('span', { className: 'sc', textContent: m[k] }), el('b', { textContent: name })); }));
  const low = JUDGES.map(([k]) => k).sort((a, b) => m[a] - m[b])[0], row = (a, b, cls = '') => [el('dt', { textContent: a, className: cls }), el('dd', { textContent: b, className: cls })];
  $('sum').replaceChildren(...row('Tricks landed', `${show.list.filter((x) => x.result !== 'fall').length} of ${show.list.length}`), ...row('Judges’ total', `${total} out of 40${record ? ' (your best yet)' : ''}`), ...row('Stars from tricks', show.earned), ...row('Stars from the judges', bonus), ...row('Stars this show', `${show.earned + bonus} ★`, 'tot'));
  let tip = $('tip'); if (!tip) { tip = el('p', { id: 'tip' }); tip.style.margin = '12px 0 0'; $('sum').after(tip); } tip.textContent = show.list.length < 8 ? 'Tip: Fit in eight tricks or more. The judges like a busy routine.' : m[low] < 9 ? `Tip: ${TIPS[low]}` : ''; tip.hidden = !tip.textContent;
  $('results').showModal();
}
$('again').addEventListener('click', () => { $('results').close('again'); });
$('toroom').addEventListener('click', () => { $('results').close('room'); });
$('results').addEventListener('close', () => { if ($('results').returnValue === 'again') enterIce(true); else openRoom(); $('results').returnValue = ''; });

// ---------- pictures for buttons ----------
function pic(c, w, h) { const d = Math.min(devicePixelRatio || 1, 2); c.width = w * d; c.height = h * d; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return g; }
const viewLook = () => ({ ...S.look, ...(tryOn || {}) });
function trickPic(c, id, w, h, s, badge = true) {
  const g = pic(c, w, h), f = poster(id), t = TRICK[id];
  if (badge) { const col = { jump: '#ee8a6b', spin: '#7db7e0', glide: '#8ccaa4' }[t.kind]; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 8, 0, 7); g.setLineDash([5, 4]); g.lineWidth = 2; g.strokeStyle = '#fff6e6'; g.stroke(); g.setLineDash([]); }
  const tall = { sit: 105, lunge: 150, camel: 150, spiral: 160, layback: 155, backflip: 130, swizzle: 185, eagle: 190, bauer: 175, hydro: 92, splitjump: 118, biellmann: 214, flipjump: 172, salchow: 175, toeloop: 172, loop: 168, lutz: 170 }[id] || 200, dx = { layback: 16, camel: 14, spiral: 12, lunge: 4, sit: -22, hydro: 8, bauer: 14 }[id] || 0;
  drawSkater(g, S ? S.look : titleLook, f.pose, { ...f, air: 0, tucked: id === 'backflip' ? 1 : 0, x: w / 2 + dx * s, y: h / 2 + (tall / 2) * s, s, t: 1 });
  if (badge && t.rot) { g.font = `800 17px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = INK; const n = { 0.5: '½', 1: '1', 1.5: '1½', 2.5: '2½', 3.5: '3½' }[t.rot]; g.strokeText(n, 19, 24); g.fillStyle = '#ffe37a'; g.fillText(n, 19, 24); }
}
function itemPic(c, kind, x) {
  if (kind === 'trick') return trickPic(c, x.id, 100, 100, 0.4);
  if (kind === 'rink') { c.width = 480; c.height = 276; return rinkCard(c, x.id); }
  const g = pic(c, 112, 136), look = { ...S.look };
  if (ROOM[kind]) return roomCard(g, kind, x.id, S.room, 112, 136);
  if (kind === 'outfit') {
    const long = !x.skirt, s = long ? 0.66 : 0.9, y0 = 36 + 150 * s; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#6b4129'; g.beginPath(); g.arc(56, 12, 6, Math.PI * 0.9, Math.PI * 2.4); g.lineTo(56, 27); g.moveTo(56, 27); g.lineTo(56 - 14 * s, 27 + 15 * s); g.moveTo(56, 27); g.lineTo(56 + 14 * s, 27 + 15 * s); g.stroke();
    drawSkater(g, { ...look, outfit: x.id }, { ...STAND, aL: [6, 24, 10, 20], aR: [6, 24, 10, 20] }, { x: 56, y: y0, s, yaw: -76, only: 'outfit', t: 1 });
  } else if (kind === 'skates') drawSkater(g, { ...look, skates: x.id }, { ...STAND, lL: [16, 4, 2, 3, 0], lR: [-6, 4, -8, 3, 0] }, { x: 45, y: 126, s: 1.75, yaw: -26, only: 'skates', t: 1 });
  else {
    const face = kind === 'hair' || x.slot !== 'extra', low = x.id === 'warmers', s = face ? 1.12 : low ? 1.1 : 0.74, y0 = low ? 122 : face ? (['tophat', 'unicorn', 'bow'].includes(x.id) ? 80 : 64) + 174 * s : 26 + 200 * s; g.beginPath(); g.ellipse(56, 68, 48, 62, 0, 0, 7); g.fillStyle = '#d7edf0'; g.fill(); g.save(); g.clip();
    drawSkater(g, { ...look, extra: null, head: null, face: null, ...(kind === 'hair' ? { hair: x.id } : { [x.slot]: x.id }) }, POSES.idle, { x: 56, y: y0, s, yaw: face ? -62 : x.id === 'cape' ? 70 : -70, t: 1 }); g.restore(); g.beginPath(); g.ellipse(56, 68, 48, 62, 0, 0, 7); g.lineWidth = 5; g.strokeStyle = '#8a5a3c'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#e4b57d'; g.stroke();
  }
}

// ---------- the dressing room ----------
const TABS = [['outfit', 'Outfits', 'hang'], ['hair', 'Hair', 'mirrors'], ['skates', 'Skates', 'shelf'], ['extra', 'Extras', 'mirrors'], ['room', 'Room', 'mirrors'], ['trick', 'Tricks', 'badges'], ['rink', 'Rinks', 'posters'], ['me', 'Me', '']];
let tab = 'outfit', sel = null, tryOn = null, turn = 0, demoT = 0;
const wearing = (kind, x) => (kind === 'trick' ? S.set.includes(x.id) : kind === 'rink' ? S.rink === x.id : kind === 'extra' ? S.look[x.slot] === x.id : home(kind)[kind] === x.id);
const home = (kind) => (ROOM[kind] ? S.room : S.look);    // where a choice is kept
function openRoom() { show = null; hush(1); music('room'); go('room'); paintHud(); setTab(tab, false); $('roomh').focus(); say('Dressing room'); }
function setTab(id, focus = true) {
  tab = id; sel = null; tryOn = null; const btns = $('tabs');
  if (!btns.children.length) { for (const [k, name] of TABS) { const b = attr(el('button', { type: 'button', id: 'tab-' + k, textContent: name, onclick: () => { sfx('tap'); setTab(k); } }), { role: 'tab', 'aria-controls': 'shelf' }); btns.append(b); } btns.addEventListener('keydown', (e) => { const i = TABS.findIndex((t) => t[0] === tab), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key]; if (n === undefined) return; e.preventDefault(); setTab(TABS[(n + TABS.length) % TABS.length][0]); }); }
  for (const b of btns.children) { const on = b.id === 'tab-' + id; attr(b, { 'aria-selected': on }); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); if (on) btns.scrollTo({ left: b.offsetLeft - 60 }); }
  attr($('shelf'), { 'aria-labelledby': 'tab-' + id }); $('shelf').scrollTop = 0; paintShelf(); paintBar();
}
const DYES = ['hairCol', 'trail'];                // shown as pots of colour
function itemButton(kind, x) {
  const c = attr(el('canvas'), { 'aria-hidden': 'true' }), nm = el('span', { className: 'nm', textContent: x.name }), b = el('button', { type: 'button', className: DYES.includes(kind) ? 'dye' : 'item' }); b.dataset.id = x.id; b.dataset.kind = kind;
  if (DYES.includes(kind)) { const d = el('span', { className: 'dot' }); d.style.setProperty('--c', x.css || x.c); b.append(d); b.title = x.name; }
  else { b.append(c, nm); if (kind === 'rink') nm.append(el('small', { textContent: x.desc })); itemPic(c, kind, x); }
  b.addEventListener('click', () => choose(kind, x)); return b;
}
function paintShelf() {
  const box = $('shelf'); box.replaceChildren(); if (tab === 'me') return paintMe(box);
  if (tab === 'room') { for (const [k, [title, list]] of Object.entries(ROOM)) { const r = el('div', { className: 'rail mirrors' }); for (const x of list) r.append(itemButton(k, x)); box.append(attr(el('div', {}, attr(el('h3', { className: 'part', textContent: title }), { id: 'part-' + k }), r), { role: 'group', 'aria-labelledby': 'part-' + k })); } return paintTags(); }
  const pots = { hair: ['hairCol', 'Colour', HAIRCOL], skates: ['trail', 'Trail on the ice', TRAILS] }[tab];
  if (pots) { const d = el('div', { className: 'dyes' }, el('span', { className: 'lab', textContent: pots[1] })), r = el('div', { className: 'row' }); for (const x of pots[2]) r.append(itemButton(pots[0], x)); d.append(r); box.append(d); }
  if (tab === 'trick') box.append(el('p', { className: 'setline', id: 'setline' }));
  const rail = el('div', { className: 'rail ' + TABS.find((t) => t[0] === tab)[2] }); for (const x of SHOP[tab]) rail.append(itemButton(tab, x)); box.append(rail); paintTags();
}
function paintTags() {                       // prices, "On" ribbons and pressed states
  for (const b of $('shelf').querySelectorAll('[data-kind]')) {
    const kind = b.dataset.kind, x = SHOP[kind].find((q) => q.id === b.dataset.id), own = owns(kind, x), on = own && wearing(kind, x); attr(b, { 'aria-pressed': on }); b.classList.toggle('sel', !!sel && sel.x === x);
    const label = own ? (on ? (kind === 'trick' ? 'in your six' : kind === 'rink' ? 'skating here' : ROOM[kind] ? 'in your room' : kind === 'trail' ? 'on your blades' : 'wearing') : 'yours') : plural(x.price); attr(b, { 'aria-label': `${x.name}, ${label}${!own && x.added === LATEST ? ', new' : ''}` });
    if (DYES.includes(kind)) { b.querySelector('.pr')?.remove(); if (!own) b.append(el('span', { className: 'pr', textContent: `${x.price}★` })); continue; }
    b.querySelector('.new')?.remove(); if (!own && x.added === LATEST) b.append(el('span', { className: 'new', textContent: 'New' }));
    b.querySelector('.tag')?.remove(); if (!own || on) b.append(el('span', { className: 'tag' + (own ? ' on' : S.stars >= x.price ? ' can' : ''), textContent: own ? (kind === 'trick' ? 'In' : 'On') : `${x.price} ★` }));
  }
  const l = $('setline'); if (l) l.textContent = `You can take ${MAX_SET} tricks onto the ice. In your six: ${S.set.map((id) => TRICK[id].name).join(', ')}.`;
}
function choose(kind, x) {
  sel = { kind, x }; demoT = 0; turn = 0;
  if (kind === 'trick' || kind === 'rink') { sfx('tap'); if (kind === 'rink' && owns(kind, x)) wear(); }
  else if (owns(kind, x)) { tryOn = null; wear(); } else { tryOn = { [kind === 'extra' ? x.slot : kind]: x.id }; sfx('wear'); }
  paintTags(); paintBar(); if (!owns(kind, x)) say(`${x.name}. ${x.desc || ''} ${plural(x.price)}. ${S.stars >= x.price ? 'You can afford this.' : `You need ${x.price - S.stars} more.`}`);
}
function wear() {
  const { kind, x } = sel; if (kind === 'extra') S.look[x.slot] = S.look[x.slot] === x.id ? null : x.id; else if (kind === 'rink') S.rink = x.id; else home(kind)[kind] = x.id;
  save(); if (kind !== 'rink') sfx('wear'); say(`${x.name}: ${wearing(kind, x) ? 'on' : 'off'}`);
}
function buy() {
  const { kind, x } = sel; if (owns(kind, x) || S.stars < x.price) return sfx('no');
  S.stars -= x.price; S.own[kind].push(x.id); tryOn = null; sfx('buy');
  if (kind === 'trick') { if (S.set.length < MAX_SET) S.set.push(x.id); } else if (kind === 'extra') S.look[x.slot] = x.id; else if (kind === 'rink') S.rink = x.id; else home(kind)[kind] = x.id;
  save(); paintHud(); paintTags(); paintBar(true); say(`${x.name} is yours. ${plural(S.stars)} left.`);
}
function toggleTrick() {
  const id = sel.x.id, i = S.set.indexOf(id); if (i >= 0) { if (S.set.length === 1) return; S.set.splice(i, 1); } else { if (S.set.length >= MAX_SET) return; S.set.push(id); S.set.sort((a, b) => TRICKS.indexOf(TRICK[a]) - TRICKS.indexOf(TRICK[b])); }
  sfx('wear'); save(); paintTags(); paintBar(true); say(`${sel.x.name} ${i >= 0 ? 'taken out of' : 'added to'} your six`);
}
function paintBar(focus = false) {
  const bar = $('bar'), words = el('div'), acts = el('div', { className: 'acts' }); bar.replaceChildren(words, acts); bar.hidden = tab === 'me'; if (bar.hidden) return;
  if (!sel) { words.append(el('b', { textContent: { outfit: 'Try something on', hair: 'Pick a new style', skates: 'Choose your boots', extra: 'Finishing touches', room: 'Make it yours', trick: 'Learn a new trick', rink: 'Where will you skate?' }[tab] }), el('p', { textContent: { trick: 'Tap a badge to watch it. The number is how many turns a jump has.', rink: 'Tap a poster to skate there.', room: 'Tap anything to see it in place. You only pay if you keep it.' }[tab] || 'Tap anything to see it in the mirror. You only pay if you keep it.' })); return; }
  const { kind, x } = sel, own = owns(kind, x), btn = (t, fn, cls = '', off = false) => { const b = el('button', { type: 'button', className: 'btn small ' + cls, textContent: t, onclick: fn, disabled: off }); acts.append(b); return b; }; let first;
  words.append(el('b', { textContent: x.name }), el('p', { textContent: kind === 'hairCol' ? 'Hair colour' : kind === 'trail' ? 'The line your blades leave behind you' : x.desc }));
  if (!own) { const short = x.price - S.stars; first = short > 0 ? btn(`${short} more ★ needed`, null, '', true) : btn(`${kind === 'trick' ? 'Learn' : kind === 'rink' ? 'Unlock' : 'Buy'} for ${x.price} ★`, buy); if (tryOn) btn('Put it back', () => { tryOn = null; sel = null; sfx('tap'); paintTags(); paintBar(); }, 'plain'); }
  else if (kind === 'trick') { const inSet = S.set.includes(x.id), full = !inSet && S.set.length >= MAX_SET; first = btn(inSet ? 'Take out' : full ? 'Your six are full' : 'Add to my six', toggleTrick, inSet ? 'plain' : '', full || (inSet && S.set.length === 1)); }
  else if (kind === 'extra') first = btn(wearing(kind, x) ? 'Take off' : 'Put on', () => { wear(); paintTags(); paintBar(true); }, 'plain');
  if (focus && first && !first.disabled) first.focus();
}

// ---------- colours, name and starting again ----------
function swatches(title, list, now, pickIt, group) {
  const f = el('fieldset', {}, el('legend', { textContent: title })), r = el('div', { className: 'row' });
  for (const x of list) { const i = el('input', { type: 'radio', name: group, checked: now === x.id }); attr(i, { 'aria-label': x.name }); i.addEventListener('change', () => { sfx('tap'); pickIt(x.id); }); const d = el('span', { className: 'dot' }); d.style.setProperty('--c', x.c); r.append(el('label', { className: 'pick', title: x.name }, i, d)); }
  f.append(r); return f;
}
function paintMe(box) {
  const pad = el('div', { className: 'pad' }), input = attr(el('input', { className: 'namebox', id: 'rename', maxLength: 12, value: S.name, autocomplete: 'off', spellcheck: false }), {}), lab = attr(el('label', { className: 'lab', textContent: 'Name' }), { for: 'rename' });
  input.addEventListener('change', () => { const n = cleanName(input.value); if (n) { S.name = n; save(); } input.value = S.name; });
  const set = (k) => (id) => { S.look[k] = id; save(); }; pad.append(el('fieldset', {}, lab, input), swatches('Skin tone', SKIN, S.look.skin, set('skin'), 'me-skin'), swatches('Eye colour', EYES, S.look.eyes, set('eyes'), 'me-eyes'), swatches('Practice outfit colour', STARTER, S.look.starter, set('starter'), 'me-start'));
  const facts = el('p', { textContent: S.shows ? `Shows skated: ${S.shows}. Best score: ${S.best} out of 40.` : 'No shows yet. The judges are waiting.' }), b = el('button', { type: 'button', className: 'btn small plain', textContent: 'Start again with a new skater' });
  b.addEventListener('click', () => { $('suret').textContent = `${S.name}, ${plural(S.stars)} and everything you have unlocked will be gone for good.`; $('sure').showModal(); $('sureno').focus(); }); pad.append(facts, b); box.append(pad);
}
$('sureno').addEventListener('click', () => $('sure').close());
$('sureyes').addEventListener('click', () => { $('sure').close(); try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } S = null; tab = 'outfit'; openMaker(); });
$('turn').addEventListener('click', () => { turn += 45; });
let drag = null; canvas.addEventListener('pointerdown', (e) => { if (mode === 'room' || mode === 'maker') { drag = { x: e.clientX, turn }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', (e) => { if (drag) turn = drag.turn - (e.clientX - drag.x) * 0.9; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
$('free').addEventListener('click', () => { sfx('tap'); enterIce(false); });
$('show').addEventListener('click', () => { sfx('tap'); enterIce(true); });

// ---------- making a skater ----------
let made = null;
function openMaker() {
  made = fresh('girl'); show = null; turn = 0; music('room'); go('maker'); $('name').value = ''; paintMaker(); $('makerh').focus();
}
function paintMaker() {
  const who = $('who'); who.replaceChildren();
  for (const [k, name] of [['girl', 'Girl'], ['boy', 'Boy']]) { const c = attr(el('canvas'), { 'aria-hidden': 'true' }), i = el('input', { type: 'radio', name: 'who', checked: made.who === k }); i.addEventListener('change', () => { made.who = k; Object.assign(made.look, { hair: START[k].hair, outfit: START[k].outfit, skates: START[k].skates }); sfx('wear'); paintWho(); }); const l = el('label', { className: 'pick' }, i, el('span', { className: 'who' }, c, name)); l.dataset.k = k; who.append(l); }
  const set = (k) => (id) => { made.look[k] = id; paintWho(); };
  $('looks').replaceChildren(swatches('Skin tone', SKIN, made.look.skin, set('skin'), 'mk-skin'), swatches('Hair colour', HAIRCOL.filter((x) => !x.price), made.look.hairCol, set('hairCol'), 'mk-hair'), swatches('Eye colour', EYES, made.look.eyes, set('eyes'), 'mk-eyes'), swatches('First outfit colour', STARTER, made.look.starter, set('starter'), 'mk-start')); paintWho();
}
function paintWho() { for (const l of $('who').children) { const g = pic(l.querySelector('canvas'), 112, 104), k = l.dataset.k; drawSkater(g, { ...made.look, ...{ hair: START[k].hair, outfit: START[k].outfit } }, POSES.idle, { x: 56, y: 252, s: 1.14, yaw: -66, t: 1 }); } }
$('name').addEventListener('input', () => { $('name').removeAttribute('aria-invalid'); $('nameerr')?.remove(); });
$('makerf').addEventListener('submit', (e) => {
  e.preventDefault(); const n = cleanName($('name').value);
  if (!n) { sfx('no'); if (!$('nameerr')) { const p = attr(el('p', { id: 'nameerr', textContent: 'Your skater needs a name for the announcer.' }), { role: 'alert' }); p.style.cssText = 'margin:7px 0 0;color:#a32a26;font-weight:700'; $('name').after(p); } attr($('name'), { 'aria-invalid': 'true', 'aria-describedby': 'nameerr' }); $('name').focus(); return; }
  S = { ...made, name: n }; save(); sfx('buy'); openRoom();
});

function drawRoom() {
  const r = V.room, calm = still.matches, look = mode === 'maker' ? made.look : viewLook(), s = r.u * 1.36, v = { ...r, t: T, calm, dpr: V.dpr, room: S && mode === 'room' ? { ...S.room, ...(tryOn || {}) } : undefined };
  let f = standing(calm ? 0 : T);
  if (mode === 'room' && sel && sel.kind === 'trick') { const id = sel.x.id, m = timing(id), a = demoT - m.end, loop = m.end + 1.9; f = a < 0 ? trickFrame(id, demoT, calm) : afterFrame(id, 'perfect', a) || f; f = { ...f, air: (f.air || 0) * 0.8 }; if (demoT > loop) demoT = 0; } else f = { ...f, yaw: f.yaw - turn, mood: tryOn ? 'open' : 'smile' };
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, r.W, r.H + 2); ctx.clip();
  drawDressingRoom(ctx, v, () => drawSkater(ctx, look, f.pose, { ...f, x: r.x + 62 * r.u, y: r.ground - 26 * r.u, s: s * 0.86, air: f.air || 0, yaw: 180 - f.yaw, t: T, calm: still.matches }));
  drawSkater(ctx, look, f.pose, { ...f, x: r.x - 26 * r.u, y: r.ground, s, t: T, blink: blinkAt(T), calm: still.matches }); ctx.restore();
}

// ---------- title, sound and the loop ----------
$('start').addEventListener('click', () => { sfx('tap'); if (S) openRoom(); else openMaker(); });
function paintSound() { attr($('snd'), { 'aria-pressed': isOn() }); $('snd').title = isOn() ? 'Sound on (M)' : 'Sound off (M)'; }
$('snd').addEventListener('click', () => { setOn(!isOn()); paintSound(); });
document.addEventListener('pointerdown', () => { if (mode === 'title') music(S ? S.rink : 'local'); }, { once: true });

function frame(now) {
  const dt = clamp((now - lastNow) / 1000, 0, 0.1); lastNow = now; demoT += dt;
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  if (mode === 'room' || mode === 'maker') { T += dt; drawRoom(); } else { if (!$('results').open) update(dt); drawIce(); }
  requestAnimationFrame(frame);
}
if (S) { $('lead').textContent = `Welcome back, ${S.name}. You have ${plural(S.stars)} to spend.`; $('start').textContent = `Skate as ${S.name}`; }
paintSound(); go('title'); lastNow = performance.now(); requestAnimationFrame(frame);
document.fonts?.load(`800 30px Grandstander`).then(forgetStrips).catch(() => {});

