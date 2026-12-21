// Ant Alert: setup screen, controls, sidebar and the main loop.
import { SIZE, TICK, BUILDINGS, UNITS, COLONIES, BUILD_ORDER, UNIT_ORDER, STYLES, LENS, LEVELS } from './data.js';
import { Sim } from './sim.js';
import { AI } from './ai.js';
import { Renderer, loadArt, art, tinted, makeCanvas, drawMinimap } from './render.js';
import { SHEETS } from './sprites/sprites.js';
import { sound } from './audio.js';

const $ = (id) => document.getElementById(id), view = $('view'), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } } };
let G = null; // the match being played: { sim, ais, r, me, ... }

// What the renderer needs to know about the player's hands
const ui = { placing: null, mode: null, at: null, box: null, groups: {}, spot: (t) => [Math.round(ui.at[0] - BUILDINGS[t].w / 2), Math.round(ui.at[1] - BUILDINGS[t].h / 2)], groupOf: (id) => { for (const k in ui.groups) if (ui.groups[k].has(id)) return k; return ''; } };

// ---------- setup ----------
const form = $('start');
loadArt((p) => { $('go').textContent = `Loading ${Math.round(p * 100)}%`; }).then(() => { $('go').textContent = 'To the picnic'; $('go').disabled = false; }).catch((e) => { console.error(e); $('go').textContent = 'Could not load. Refresh to retry'; });
form.addEventListener('submit', (e) => { e.preventDefault(); if ($('go').disabled) return; const f = new FormData(form); begin({ foes: +f.get('foes'), level: f.get('level'), colony: +f.get('colony') }); });

function begin(opt) {
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const seed = opt.seed ?? Math.floor(Math.random() * 1e9), mine = opt.start ?? Math.floor(Math.random() * 4), spots = opt.foes === 1 ? [(mine + 2) % 4] : shuffle([1, 2, 3].map((k) => (mine + k) % 4)), cols = shuffle([0, 1, 2, 3].filter((c) => c !== opt.colony)), styles = shuffle(Object.keys(STYLES));
  const players = [{ colony: opt.colony, human: true, start: mine }]; for (let i = 0; i < opt.foes; i++) players.push({ colony: cols[i], level: opt.level, style: styles[i], start: spots[i] });
  $('setup').hidden = true; $('game').hidden = false; document.body.classList.add('playing');
  const sim = new Sim({ seed, players }), r = new Renderer(view, sim, 0);
  G = { opt, sim, r, me: 0, p: sim.players[0], ais: sim.players.slice(1).map((p) => new AI(sim, p.id, seed)), acc: 0, paused: false, speed: G ? G.speed : 1, alert: null, guide: store.get('ant-alert-guide') === 'done' ? -1 : 0, shown: 0, done: false };
  Object.assign(ui, { placing: null, mode: null, box: null, at: null, groups: {} }); $('log').replaceChildren(); $('ended').close?.();
  const s = G.p.start; r.cam.x = s.x + 0.5; r.cam.y = s.y + 0.5; r.cam.z = innerHeight < 520 ? 34 : 48; r.clampCam();
  buildShop(); refresh(true); setMode(null); view.focus({ preventScroll: true }); sound.unlock(); sound.music(true);
  say(opt.foes === 1 ? `A rival colony has reached the picnic: the ${COLONIES[cols[0]].name}` : `${opt.foes} rival colonies have reached the picnic`);
}
function leave() { sound.music(false); G = null; $('game').hidden = true; $('setup').hidden = false; document.body.classList.remove('playing'); for (const d of ['paused', 'ended']) if ($(d).open) $(d).close(); $('go').focus(); }

// ---------- messages ----------
function say(text, kind = '') { const li = document.createElement('li'); li.textContent = text; li.className = kind; const l = $('log'); l.append(li); while (l.children.length > 4) l.firstChild.remove(); setTimeout(() => li.remove(), 6500); }
const place = (x, y) => { const r = G.r, dx = (r.sx(x) - r.w / 2) / (r.w / 2), dy = (r.sy(y) - r.h / 2) / (r.h / 2), d = Math.max(Math.abs(dx), Math.abs(dy)); return { pan: dx * 0.7, vol: d < 1.05 ? 1 : Math.max(0, 0.5 - (d - 1) * 0.6) }; };
function onEvent(e) {
  G.r.event(e); const me = e.p === G.me, name = (id) => COLONIES[G.sim.players[id].colony].name;
  const heard = e.x !== undefined && G.r.seen(e.x, e.y) ? place(e.x, e.y) : null;
  switch (e.type) {
    case 'fire': if (heard) sound.play(e.kind, heard); break;
    case 'land': if (heard) sound.play(e.kind === 'acid' ? 'splat' : 'boom', heard); break;
    case 'died': if (heard) sound.play('die', heard); break;
    case 'razed': if (heard || me) sound.play('raze', heard || place(e.x, e.y)); if (me) { say(`Lost: ${BUILDINGS[e.item].name}`, 'bad'); G.alert = e; } else if (e.by === G.me) say(`Destroyed: ${name(e.p).replace(' ants', '')} ${BUILDINGS[e.item].name}`, 'good'); break;
    case 'banked': if (me && heard) sound.play('sugar', heard); break;
    case 'full': if (me && G.sim.tick - (G.fullAt ?? -999) > 400) { G.fullAt = G.sim.tick; say('Sugar stores are full. Spend some or dig another Sugar Store', 'bad'); } break;
    case 'ready': if (me) { say(`${BUILDINGS[e.item].name} ready to place`, 'good'); sound.play('ready'); } break;
    case 'placed': if (me) sound.play('dig'); break;
    case 'raised': if (me) sound.play('raised', { vol: 0.6 }); break;
    case 'note': if (me) { say(e.text, 'bad'); sound.play('deny'); } break;
    case 'lowFood': if (me) { say('Food is short. Digging slows and turrets stop: dig a Fungus Garden', 'bad'); sound.play('alarm'); } break;
    case 'attacked': if (me) { say('Your colony is under attack', 'bad'); sound.play('alarm'); G.alert = e; } break;
    case 'workerAttacked': if (me) { say('Your Workers are under attack', 'bad'); sound.play('alarm'); G.alert = e; } break;
    case 'lensBuilt': if (!me) { say(`The ${name(e.p)} have a Magnifying Glass`, 'bad'); sound.play('alarm'); } else say('Magnifying Glass warming up', 'good'); break;
    case 'lensReady': if (me) { say('Magnifying Glass ready', 'good'); sound.play('ready'); } else say(`The ${name(e.p)}’ Magnifying Glass is ready`, 'bad'); break;
    case 'beam': sound.play('beam'); if (!me) { say('Magnifying Glass focusing', 'bad'); if (G.r.seen(e.x, e.y)) G.alert = e; } break;
    case 'beaten': if (!me) say(`The ${name(e.p)} are beaten`, 'good'); break;
  }
}

// ---------- the sidebar ----------
const items = {};
function buildShop() {
  const sh = SHEETS.icons, icons = tinted('icons', G.p.colony);
  for (const [box, list] of [['dig', BUILD_ORDER], ['raise', UNIT_ORDER]]) {
    $(box).replaceChildren(...list.map((k) => {
      const d = BUILDINGS[k] || UNITS[k], w = document.createElement('div'), b = document.createElement('button'), i = sh.names.indexOf(k), c = makeCanvas(sh.w, sh.h); w.className = 'item'; b.type = 'button';
      c.getContext('2d').drawImage(icons, (i % sh.cols) * sh.w, Math.floor(i / sh.cols) * sh.h, sh.w, sh.h, 0, 0, sh.w, sh.h); c.setAttribute('aria-hidden', 'true');
      const span = (cl, t = '') => { const s = document.createElement('span'); s.className = cl; s.textContent = t; return s; }; const st = span('state'), n = span('n'); b.append(c, span('wipe'), span('cost', d.cost), n, st, span('nm', d.name));
      const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', `Cancel ${d.name}`); w.append(b, x);
      b.addEventListener('click', (e) => { buy(k); if (e.detail) b.blur(); }); const cancel = (e) => { e.preventDefault(); if (G.sim.command(G.me, { type: 'cancel', item: k })) { sound.play('click'); if (ui.placing === k) { ui.placing = null; prompt(); } } refresh(true); }; x.addEventListener('click', cancel); w.addEventListener('contextmenu', cancel);
      const show = () => tip(k, w); w.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && show()); w.addEventListener('pointerleave', () => { $('tip').hidden = true; }); b.addEventListener('focus', () => b.matches(':focus-visible') && show()); b.addEventListener('blur', () => { $('tip').hidden = true; });
      items[k] = { w, b, st, n, d, sig: '' }; return w;
    }));
  }
}
function tip(k, el) {
  const d = BUILDINGS[k] || UNITS[k], t = $('tip'), add = (tag, text, c) => { const e = document.createElement(tag); e.textContent = text; if (c) e.className = c; t.append(e); }; t.replaceChildren(); add('b', d.name); add('p', d.blurb + '.');
  add('p', `${d.cost} sugar` + (d.food ? `, ${d.food > 0 ? 'grows' : 'eats'} ${Math.abs(d.food)} food` : '')); const why = G.sim.missing(G.p, k); if (why) add('p', why, 'need'); t.hidden = false;
  const r = el.getBoundingClientRect(), s = $('side').getBoundingClientRect(); t.style.left = `${s.left - 250}px`; t.style.top = `${clamp(r.top, 8, innerHeight - t.offsetHeight - 12)}px`;
}
function buy(k) {
  const isB = !!BUILDINGS[k], q = G.p.queues[(BUILDINGS[k] || UNITS[k]).queue]; sound.unlock();
  if (isB && q.ready && q.items[0] === k) { ui.placing = ui.placing === k ? null : k; setMode(null, true); sound.play('click'); prompt(); return; }
  const why = G.sim.missing(G.p, k); if (why) { say(`${(BUILDINGS[k] || UNITS[k]).name}: ${why.charAt(0).toLowerCase() + why.slice(1)}`, 'bad'); sound.play('deny'); return; }
  if (isB && q.items.length) { say(q.ready ? `Place the ${BUILDINGS[q.items[0]].name} first` : `Still digging the ${BUILDINGS[q.items[0]].name}`, 'bad'); sound.play('deny'); return; }
  if (G.sim.command(G.me, { type: 'start', item: k })) sound.play('click'); refresh(true);
}
let shownSugar = 0;
function refresh(force) {
  const p = G.p, s = G.sim; shownSugar = force ? p.sugar : shownSugar + (p.sugar - shownSugar) * 0.35; $('sugar').textContent = Math.round(shownSugar); $('cap').textContent = `of ${p.storage}`;
  const top = Math.max(100, p.foodUp, p.foodDown) * 1.1; $('meter-up').style.width = `${p.foodUp / top * 100}%`; $('meter-down').style.width = `${p.foodDown / top * 100}%`; $('food').textContent = `${p.foodDown} / ${p.foodUp}`; $('meter').setAttribute('aria-label', `Food: ${p.foodDown} eaten of ${p.foodUp} grown`); $('meter').parentElement.classList.toggle('low', p.low);
  for (const k in items) {
    const it = items[k], q = p.queues[it.d.queue], n = q.items.filter((t) => t === k).length, first = q.items[0] === k, why = s.missing(p, k), busy = first && !q.ready, ready = first && q.ready, state = ready ? 'READY' : busy && q.stall === 'sugar' ? 'No sugar' : busy && q.stall === 'cap' ? 'Full colony' : '';
    if (busy) it.w.style.setProperty('--p', `${(q.progress * 100).toFixed(1)}%`); const sig = [n, busy, ready, !!why, state].join(); if (sig === it.sig) continue; it.sig = sig;
    it.w.className = 'item' + (busy ? ' busy' : '') + (ready ? ' ready' : '') + (why && !n ? ' locked' : '') + (n > 1 || (n && !first) ? ' many' : ''); it.n.textContent = n; it.st.textContent = state; it.b.setAttribute('aria-disabled', why ? 'true' : 'false'); it.b.setAttribute('aria-label', `${it.d.name}, ${it.d.cost} sugar${ready ? ', ready to place' : n ? `, ${n} queued` : ''}${why ? `. ${why}` : ''}`);
  }
  const radar = s.owns(p, 'lookout'), on = (radar && !p.low) || s.over; $('nomap').hidden = on; if (!on) $('nomap').textContent = radar ? 'Food is short, so the lookout has gone to forage' : 'Dig a Lookout Stem to see the map'; drawMinimap($('mini'), G.r, on); G.radar = on;
  // every Magnifying Glass counts down in public
  const box = $('lenses'), lens = s.buildings.filter((b) => b.type === 'lens'), sig = lens.map((b) => b.id + (b.owner === G.me && b.charge >= LENS.charge && !p.low ? 'r' : '')).join(); if (box.dataset.sig !== sig) { box.dataset.sig = sig; box.replaceChildren(...lens.map((b) => { const go = b.owner === G.me && b.charge >= LENS.charge && !p.low, e = document.createElement(go ? 'button' : 'div'); e.className = 'lens'; e.style.setProperty('--c', COLONIES[s.players[b.owner].colony].colour); if (go) { e.type = 'button'; e.textContent = 'Burn with the Magnifying Glass'; e.addEventListener('click', () => { setMode('beam'); view.focus({ preventScroll: true }); }); } return e; })); }
  lens.forEach((b, i) => { const e = box.children[i]; if (e.tagName === 'DIV') { const who = b.owner === G.me ? 'Your' : COLONIES[s.players[b.owner].colony].name + '’'; e.textContent = `${who} Magnifying Glass ${b.charge >= LENS.charge ? (s.players[b.owner].low ? 'has no food' : 'ready') : mmss(LENS.charge - b.charge)}`; } });
  picked(); guide();
}
function picked() {
  const el = $('picked'), es = [...G.r.sel].map((i) => G.sim.ents.get(i)).filter(Boolean); G.r.sel = new Set(es.map((e) => e.id)); el.hidden = !es.length; if (!es.length) { el.dataset.sig = ''; return; }
  const one = es[0], d = BUILDINGS[one.type] || UNITS[one.type], n = {}; for (const e of es) n[e.type] = (n[e.type] || 0) + 1; const owner = one.owner !== G.me ? `${COLONIES[G.sim.players[one.owner].colony].name}: ` : '';
  const head = es.length === 1 ? owner + d.name : `${es.length} selected`; let text = es.length === 1 ? `${Math.ceil(one.hp)} of ${one.max} health. ${d.blurb}.` : Object.keys(n).map((k) => `${n[k]} ${(UNITS[k] || BUILDINGS[k]).name}${n[k] > 1 ? 's' : ''}`).join(', '); if (es.length === 1 && one.owner === G.me && ['nursery', 'pen'].includes(one.type)) text += one.rally ? ' New recruits go to the flag.' : ' Give an order on the map to set where recruits go.';
  const sig = head + text; if (el.dataset.sig === sig) return; el.dataset.sig = sig; const b = document.createElement('b'), t = document.createElement('p'); b.textContent = head; t.textContent = text; el.replaceChildren(b, t);
}

// ---------- first match guide ----------
const has = (t) => G.sim.owns(G.p, t), STEPS = [
  ['Grow some food', 'Press Fungus Garden in the sidebar. When it says READY, press it again and place it near your Queen.', () => has('fungus')],
  ['Bank some sugar', 'Dig a Sugar Store beside the white sugar. A Worker comes with it and starts gathering.', () => has('store')],
  ['Raise an army', 'Dig a Nursery, then raise five Soldiers or Spitters.', () => has('nursery') && G.sim.units.filter((u) => u.owner === G.me && (u.type === 'soldier' || u.type === 'spitter')).length >= 7],
  ['Gather faster', 'Dig a Beetle Pen and raise two more Workers. Keep eating less food than you grow.', () => G.sim.unitCount(G.p, 'worker') >= 3],
  ['Keep watch', 'Dig a Lookout Stem for the map and an Acid Turret on the side facing the picnic.', () => has('lookout') && has('turret')],
  ['Find your rivals', 'Press All army, then Advance, then the map towards another corner. Destroy every chamber to win.', () => G.sim.players[0].stats.razed > 0],
];
function guide() {
  const el = $('guide'); if (G.guide >= 0) { while (G.guide < STEPS.length && STEPS[G.guide][2]()) G.guide++; if (G.guide >= STEPS.length) { G.guide = -1; store.set('ant-alert-guide', 'done'); } }
  el.hidden = G.guide < 0 || G.sim.over; if (!el.hidden && el.dataset.n !== String(G.guide)) { el.dataset.n = G.guide; $('guide-step').textContent = `${G.guide + 1}. ${STEPS[G.guide][0]}`; $('guide-text').textContent = STEPS[G.guide][1]; }
}
$('guide-off').addEventListener('click', () => { G.guide = -1; store.set('ant-alert-guide', 'done'); $('guide').hidden = true; });

// ---------- orders ----------
const PROMPTS = { amove: 'Advance to where?', repair: 'Pick a chamber to repair it', sell: 'Pick a chamber to sell it for half its sugar', beam: 'Where should it burn? Steer the beam with the pointer', box: 'Drag a box round your ants' };
function prompt() { const t = ui.placing ? `Place the ${BUILDINGS[ui.placing].name} near your colony` : PROMPTS[ui.mode]; $('prompt').hidden = !t; $('prompt').textContent = t || ''; }
function setMode(m, keep) { ui.mode = m; if (m && !keep) ui.placing = null; for (const [id, k] of [['repair', 'repair'], ['sell', 'sell']]) $(id).setAttribute('aria-pressed', m === k); for (const b of document.querySelectorAll('.keys [aria-pressed]')) b.setAttribute('aria-pressed', b.dataset.do === m); prompt(); }
const mine = () => [...G.r.sel].map((i) => G.sim.ents.get(i)).filter((e) => e && e.owner === G.me), myUnits = () => mine().filter((e) => e.kind === 'unit');
function pickAt(px, py) {
  const r = G.r, s = G.sim, z = r.cam.z, big = lastTouch ? 0.3 : 0.05; let best = null, bd = 1e9;
  for (const u of s.units) { if (!r.shown(u)) continue; const d = Math.hypot(px - r.sx(u.x), (py - r.sy(u.y, u.air ? 0.4 + u.alt * 1.1 : 0.25)) * 1.1) / z; if (d < u.r + 0.18 + big && d - (u.owner === G.me ? 0 : 0.1) < bd) { bd = d; best = u; } }
  if (best) return best; const [x, y] = r.world(px, py); return s.buildings.find((b) => r.shown(b) && x >= b.tx && x < b.tx + b.w && y >= b.ty - 0.6 && y < b.ty + b.h) || null;
}
function orderAt(x, y, e, attackMove) { // the sensible thing to do with the selection at this spot
  const s = G.sim, us = myUnits(), me = G.me;
  if (!us.length) { const b = mine().filter((b) => ['nursery', 'pen'].includes(b.type)); if (b.length) { for (const o of b) s.command(me, { type: 'rally', id: o.id, x, y }); G.r.mark(x, y, '#f6e9cf'); sound.play('order'); return true; } return false; }
  const ids = us.map((u) => u.id), i = clamp(Math.floor(y), 0, SIZE - 1) * SIZE + clamp(Math.floor(x), 0, SIZE - 1);
  if (e && e.owner !== me) { if (us.some((u) => u.type !== 'worker' && s.canHit(u, e))) { s.command(me, { type: 'order', kind: 'attack', ids, target: e.id }); G.r.mark(e.x, e.y, '#ff5a3a'); sound.play('attack'); return true; } if (us.some((u) => u.type !== 'worker')) { sound.play('deny'); say(e.air && !e.landed ? 'Only Spitters and Acid Turrets can hit fliers' : 'They can’t attack that', 'bad'); return true; } }
  if (e && e.owner === me && ((e.type === 'store' && us.some((u) => u.type === 'worker')) || (e.type === 'flight' && us.some((u) => u.air)))) { s.command(me, { type: 'order', kind: 'home', ids }); G.r.mark(e.x, e.y, '#9bd34a'); sound.play('order'); return true; }
  if (s.sugar[i] > 0 && G.p.explored[i] && us.some((u) => u.type === 'worker')) { s.command(me, { type: 'order', kind: 'gather', ids, x, y }); const rest = us.filter((u) => u.type !== 'worker').map((u) => u.id); if (rest.length) s.command(me, { type: 'order', kind: 'move', ids: rest, x, y }); G.r.mark(x, y, '#fffaf0'); sound.play('order'); return true; }
  s.command(me, { type: 'order', kind: attackMove ? 'amove' : 'move', ids, x, y }); G.r.mark(x, y, attackMove ? '#ff5a3a' : '#9bd34a'); sound.play(attackMove ? 'attack' : 'order'); return true;
}
function select(ids, add) { const s = add ? new Set(G.r.sel) : new Set(); for (const i of ids) if (add && s.has(i) && ids.length === 1) s.delete(i); else s.add(i); G.r.sel = s; if (ids.length) { const e = G.sim.ents.get(ids[0]); sound.play(e && e.owner === G.me && e.kind === 'unit' ? 'select' : 'click'); } picked(); }
function selectBox(a, b, c, d, add) { const r = G.r, x0 = Math.min(a, c), x1 = Math.max(a, c), y0 = Math.min(b, d), y1 = Math.max(b, d), got = G.sim.units.filter((u) => u.owner === G.me && ((X, Y) => X >= x0 && X <= x1 && Y >= y0 && Y <= y1)(r.sx(u.x), r.sy(u.y, u.air ? 1 : 0.2))); const fighters = got.filter((u) => u.type !== 'worker'); select((fighters.length ? fighters : got).map((u) => u.id), add); }
function click(px, py, { shift = false, twice = false, touch = false } = {}) {
  const [x, y] = G.r.world(px, py), e = pickAt(px, py), s = G.sim; ui.at = [x, y]; if (s.over) return;
  if (ui.placing) { const k = ui.placing, [tx, ty] = ui.spot(k); if (s.command(G.me, { type: 'place', item: k, x: tx, y: ty })) { ui.placing = null; prompt(); refresh(true); } else { sound.play('deny'); say('No room there. Pick clear ground close to your colony', 'bad'); } return; }
  if (ui.mode === 'beam') { if (s.command(G.me, { type: 'beam', x, y })) setMode(null); else sound.play('deny'); return; }
  if (s.beams.some((b) => b.owner === G.me) && touch) { s.command(G.me, { type: 'aim', x, y }); return; }
  if (ui.mode === 'repair' || ui.mode === 'sell') { if (e && e.kind === 'building' && e.owner === G.me) { if (ui.mode === 'repair') { s.command(G.me, { type: 'repair', id: e.id }); sound.play('click'); } else if (e.type === 'queen') { say('The Queen’s Chamber is not for sale', 'bad'); sound.play('deny'); } else { s.command(G.me, { type: 'sell', id: e.id }); sound.play('sugar'); } } else setMode(null); return; }
  if (ui.mode === 'amove') { orderAt(x, y, e && e.owner !== G.me ? e : null, true); if (!shift) setMode(null); return; }
  if (touch && mine().length && !(e && e.owner === G.me && !(e.type === 'store' && myUnits().some((u) => u.type === 'worker')))) { if (orderAt(x, y, e, true)) return; }
  if (!e) { if (!shift) select([]); return; }
  if (twice && e.owner === G.me && e.kind === 'unit') { select(G.sim.units.filter((u) => u.owner === G.me && u.type === e.type && G.r.sx(u.x) > 0 && G.r.sx(u.x) < G.r.w && G.r.sy(u.y) > 0 && G.r.sy(u.y) < G.r.h).map((u) => u.id), shift); return; }
  select([e.id], shift && e.owner === G.me);
}

// ---------- pointer ----------
const ptr = new Map(); let lastTouch = false, mouse = null, down = null, lastTap = { t: 0, x: 0, y: 0 }, pinch = null;
const local = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
view.addEventListener('pointerdown', (e) => {
  if (!G) return; sound.unlock(); lastTouch = e.pointerType !== 'mouse'; const [x, y] = local(e); ptr.set(e.pointerId, [x, y]); try { view.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  if (e.pointerType !== 'mouse' && ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; down = null; ui.box = null; return; }
  if (e.button === 1) { e.preventDefault(); down = { x, y, pan: true }; return; }
  if (e.button !== 0 || e.ctrlKey) return; down = { x, y, lx: x, ly: y, moved: false, touch: lastTouch, shift: e.shiftKey }; ui.at = G.r.world(x, y);
});
view.addEventListener('pointermove', (e) => {
  if (!G) return; const [x, y] = local(e), was = ptr.get(e.pointerId); if (e.pointerType === 'mouse') { mouse = [x, y]; lastTouch = false; } ui.at = G.r.world(x, y);
  if (was) ptr.set(e.pointerId, [x, y]);
  if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; G.r.cam.x -= (mx - pinch.x) / G.r.cam.z; G.r.cam.y -= (my - pinch.y) / G.r.cam.z / 0.75; if (pinch.d > 10) G.r.zoomAt(mx, my, d / pinch.d); G.r.clampCam(); pinch = { d, x: mx, y: my }; return; }
  if (!down) { if (e.pointerType === 'mouse') { const h = pickAt(x, y); G.r.hover = h ? h.id : 0; view.style.cursor = ui.mode || ui.placing ? 'crosshair' : h ? (h.owner !== G.me && myUnits().length ? 'crosshair' : 'pointer') : 'default'; } return; }
  if (!down.moved && Math.hypot(x - down.x, y - down.y) > (down.touch ? 12 : 5)) down.moved = true;
  if (down.pan || (down.touch && down.moved && ui.mode !== 'box' && !ui.placing && !beaming())) { const [px, py] = was || [x, y]; G.r.cam.x -= (x - px) / G.r.cam.z; G.r.cam.y -= (y - py) / G.r.cam.z / 0.75; G.r.clampCam(); } else if (down.moved && !ui.placing && (!ui.mode || ui.mode === 'box')) ui.box = [down.x, down.y, x, y];
});
const beaming = () => G.sim.beams.some((b) => b.owner === G.me);
function up(e) {
  if (!G) return; const [x, y] = local(e); ptr.delete(e.pointerId); if (pinch) { if (ptr.size < 2) pinch = null; down = null; return; } const d = down; if (!d || (e.pointerType === 'mouse' && e.button !== 0 && !d.pan)) return; down = null; const box = ui.box; ui.box = null; if (e.type === 'pointercancel' || d.pan) return;
  if (box) { selectBox(...box, d.shift); if (ui.mode === 'box') setMode(null); return; } if (d.touch && d.moved && !ui.placing) return;
  const now = performance.now(), twice = now - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 14; lastTap = { t: now, x, y }; click(x, y, { shift: d.shift, twice, touch: d.touch }); if (d.touch && ui.placing === null) G.r.hover = 0;
}
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up); view.addEventListener('pointerleave', () => { if (G) G.r.hover = 0; });
view.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!G || lastTouch || G.sim.over) return; if (ui.placing || ui.mode) { ui.placing = null; setMode(null); return; } const [x, y] = local(e); orderAt(...G.r.world(x, y), pickAt(x, y), false); });
view.addEventListener('wheel', (e) => { if (!G) return; e.preventDefault(); G.r.zoomAt(...local(e), Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0016)); }, { passive: false });
view.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
let edge = null; addEventListener('pointermove', (e) => { edge = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; }); document.documentElement.addEventListener('pointerleave', () => { edge = null; mouse = null; }); addEventListener('blur', () => { edge = null; keys.clear(); });
{ const mini = $('mini'), go = (e) => { if (!G || !G.radar) return; const r = mini.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * SIZE, y = (e.clientY - r.top) / r.height * SIZE; if (ui.mode === 'amove' && e.type === 'pointerdown') { orderAt(x, y, null, true); setMode(null); return; } if (e.buttons === 2) { if (e.type === 'pointerdown') orderAt(x, y, null, false); return; } G.r.cam.x = x; G.r.cam.y = y; G.r.clampCam(); }; mini.addEventListener('pointerdown', (e) => { mini.setPointerCapture(e.pointerId); go(e); }); mini.addEventListener('pointermove', (e) => e.buttons === 1 && go(e)); mini.addEventListener('contextmenu', (e) => e.preventDefault()); }

// ---------- keys and buttons ----------
const keys = new Set();
const ACT = {
  army: () => select(G.sim.units.filter((u) => u.owner === G.me && u.type !== 'worker').map((u) => u.id)), stop: () => { const u = myUnits(); if (u.length) { G.sim.command(G.me, { type: 'order', kind: 'stop', ids: u.map((q) => q.id) }); sound.play('click'); } }, none: () => { select([]); setMode(null); },
  amove: () => { if (myUnits().length) setMode(ui.mode === 'amove' ? null : 'amove'); else { say('Select some ants first', 'bad'); sound.play('deny'); } }, box: () => setMode(ui.mode === 'box' ? null : 'box'),
  queen: () => { const b = G.sim.buildings.find((b) => b.owner === G.me && b.type === 'queen') || G.sim.buildings.find((b) => b.owner === G.me); if (b) look(b.x, b.y); }, alert: () => { if (G.alert) look(G.alert.x, G.alert.y); }, repair: () => setMode(ui.mode === 'repair' ? null : 'repair'), sell: () => setMode(ui.mode === 'sell' ? null : 'sell'),
};
const look = (x, y) => { G.r.cam.x = x; G.r.cam.y = y; G.r.clampCam(); };
for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', (e) => { ACT[b.dataset.do](); if (e.detail) b.blur(); }); for (const k of ['repair', 'sell']) $(k).addEventListener('click', (e) => { ACT[k](); if (e.detail) e.currentTarget.blur(); });
addEventListener('keydown', (e) => {
  if (!G || G.done || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), onButton = e.target.closest?.('button');
  if (k.startsWith('arrow')) { keys.add(k); e.preventDefault(); return; }
  if (/^Digit[1-9]$/.test(e.code)) { const n = e.code[5]; e.preventDefault(); if (e.shiftKey) { const u = myUnits(); if (u.length) { for (const o of u) for (const g in ui.groups) ui.groups[g].delete(o.id); ui.groups[n] = new Set(u.map((o) => o.id)); say(`Group ${n}: ${u.length} ants`); } } else if (ui.groups[n]) { const ids = [...ui.groups[n]].filter((i) => G.sim.ents.has(i)); ui.groups[n] = new Set(ids); if (!ids.length) return; const now = performance.now(); if (G.lastGroup === n && now - G.groupAt < 400) { const u = ids.map((i) => G.sim.ents.get(i)); look(u.reduce((a, o) => a + o.x, 0) / u.length, u.reduce((a, o) => a + o.y, 0) / u.length); } G.lastGroup = n; G.groupAt = now; select(ids); } return; }
  if (e.repeat) return; if (k === ' ' && !onButton) { e.preventDefault(); ACT.alert(); return; }
  if (k === 'escape') { if (ui.placing || ui.mode) { ui.placing = null; setMode(null); } else if (G.r.sel.size) select([]); else pause(true); return; }
  const f = { a: ACT.amove, s: ACT.stop, e: ACT.army, h: ACT.queen, r: ACT.repair, x: ACT.sell, p: () => pause(true) }[k]; if (f) { e.preventDefault(); f(); }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
function soundLabel(k, on) { const b = $('t-' + k); b.textContent = `${k === 'sfx' ? 'Sound effects' : 'Music'}: ${on ? 'on' : 'off'}`; }
function pause(on) { if (!G || G.done) return; G.paused = on; if (on && !$('paused').open) { for (const k of ['music', 'sfx']) soundLabel(k, sound.on[k]); keys.clear(); $('paused').showModal(); } else if (!on && $('paused').open) $('paused').close(); }
$('pause').addEventListener('click', () => pause(true)); $('resume').addEventListener('click', () => pause(false)); $('paused').addEventListener('close', () => { if (G) { G.paused = false; view.focus({ preventScroll: true }); } }); $('quit').addEventListener('click', leave);
for (const k of ['music', 'sfx']) $('t-' + k).addEventListener('click', (e) => { sound.unlock(); soundLabel(k, sound.toggle(k)); }); for (const i of document.querySelectorAll('[name=speed]')) i.addEventListener('change', () => { if (G) G.speed = +i.value; });
$('again').addEventListener('click', () => { const o = G.opt; $('ended').close(); begin({ ...o, seed: undefined }); }); $('back-setup').addEventListener('click', leave); $('ended').addEventListener('cancel', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { sound.hush(document.hidden); if (document.hidden && G && !G.done) pause(true); }); addEventListener('resize', () => G && G.r.resize());

function finish(won) {
  G.done = true; sound.music(false); sound.play(won ? 'win' : 'lose'); setMode(null); ui.placing = null; prompt(); G.sim.over = true; const g = G;
  setTimeout(() => {
    if (G !== g) return; const s = G.sim; $('ended-title').textContent = won ? 'The picnic is yours' : 'Your colony has fallen'; $('ended-text').textContent = `${won ? 'Won' : 'Lost'} in ${mmss(s.tick / TICK)} against ${G.opt.foes === 1 ? 'one colony' : `${G.opt.foes} colonies`} on ${LEVELS[G.opt.level].name}.`;
    $('ended-rows').replaceChildren(...s.players.map((p) => { const tr = document.createElement('tr'), c = COLONIES[p.colony], th = document.createElement('td'), i = document.createElement('i'); i.style.background = c.colour; th.append(i, p.human ? `${c.name} (you)` : `${c.name}, ${STYLES[p.style].name.toLowerCase()}`); tr.append(th, ...[p.stats.gathered, p.stats.raised, p.stats.kills, p.stats.lost, p.stats.dug, p.stats.razed].map((v) => { const td = document.createElement('td'); td.textContent = Math.round(v).toLocaleString('en-GB'); return td; })); return tr; })); $('ended').showModal();
  }, 2200);
}

// ---------- main loop ----------
let prev = 0, uiT = 0, slow = 1 / 60, eased = 0; const upright = matchMedia('(max-width:760px) and (orientation:portrait) and (pointer:coarse)');
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (t - prev) / 1000); prev = t; if (!G) return; const s = G.sim, still = G.paused || G.done || upright.matches || !!document.querySelector('dialog[open]');
  if (!still) {
    G.acc += dt * G.speed; let n = 0; while (G.acc >= 1 / TICK && n++ < 5) { G.acc -= 1 / TICK; for (const a of G.ais) a.step(); s.step(); if (s.over || !G.p.alive) break; } if (n >= 5) G.acc = 0;
    const mx = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0), my = (keys.has('arrowdown') ? 1 : 0) - (keys.has('arrowup') ? 1 : 0); let ex = mx, ey = my; if (edge && !down) { const m = 10; if (edge[0] < m) ex = -1; if (edge[0] > innerWidth - m) ex = 1; if (edge[1] < m) ey = -1; if (edge[1] > innerHeight - m) ey = 1; }
    if (ex || ey) { const v = 950 * dt / G.r.cam.z; G.r.cam.x += ex * v; G.r.cam.y += ey * v / 0.75; G.r.clampCam(); if (mouse) ui.at = G.r.world(...mouse); }
    if (ui.at && beaming() && s.tick % 3 === 0) s.command(G.me, { type: 'aim', x: ui.at[0], y: ui.at[1] });
  }
  const ev = s.events; s.events = []; for (const e of ev) onEvent(e);
  G.r.draw(still && !G.done ? 0.0001 : dt, Math.min(1, G.acc * TICK), ui); uiT += dt; if (uiT > 0.1) { uiT = 0; refresh(false); }
  // a device that can't keep up gets a softer picture rather than a slower game
  if (!still && dt) { slow = slow * 0.98 + dt * 0.02; if (slow > 1 / 32 && t - eased > 3000 && (G.r.scale || 1) > 0.5) { G.r.scale = (G.r.scale || 1) * 0.8; G.r.resize(); eased = t; slow = 1 / 60; } }
  if (!G.done && (s.over || !G.p.alive)) finish(G.p.alive && s.winner === G.me);
}
requestAnimationFrame(frame);
window.antAlert = { get game() { return G; }, begin, ui, click }; // for the browser checks in tools/ant-alert
