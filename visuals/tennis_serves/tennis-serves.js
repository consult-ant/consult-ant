import { COURT, SURFACES, buildRun, stateAt, orientationAt, quatRotate, seamPoints, netHeight } from './serve-physics.js';
import { SERVES, CONTACT, STUDY } from './serves-data.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const SURFACE_COLOURS = {
  grass: { court: '#5b8a3c', edge: '#3f6a28' },
  hard: { court: '#3f6f9e', edge: '#2d5378' },
  clay: { court: '#c4673f', edge: '#9c4b2a' },
};
const INK = '#1e2b24';
const ACCENT = '#ffd230';
const FAINT = '#cfc3e3';
const SEAM = seamPoints(140);

// ---------- State ----------
const state = {
  serveId: 'flat',
  hand: 1,
  surface: 'hard',
  speed: 0.125,
  others: 1,
  t: 0,
  playing: !reduceMotion,
  holdUntil: 0,
  runs: {},
};
const listeners = new Set();
function serve() { return SERVES.find((s) => s.id === state.serveId); }
function run() { return state.runs[state.serveId]; }

function recompute() {
  const surf = SURFACES[state.surface];
  for (const s of SERVES) state.runs[s.id] = buildRun(s, state.hand, surf, CONTACT);
}

function set(patch, { restart = true } = {}) {
  const physicsChanged = 'hand' in patch || 'surface' in patch;
  Object.assign(state, patch);
  if (physicsChanged) recompute();
  if (restart) {
    state.t = reduceMotion ? run().bounce.t : 0;
    state.playing = !reduceMotion;
    state.holdUntil = 0;
  }
  syncControls();
  updatePanel();
  listeners.forEach((fn) => fn(state));
}

// ---------- Formatting ----------
const fmt = (n, d = 0) => n.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const kmh = (v) => Math.hypot(v[0], v[1], v[2]) * 3.6;
const side = (y, hand) => (y * hand > 0 ? 'left' : 'right');

function stats(r, s) {
  const b = r.bounce;
  const base = r.pts.find((p) => p.p[0] >= COURT.length);
  const after = r.pts.filter((p) => p.t > b.t && p.t <= r.tEnd);
  const peak = after.length ? Math.max(...after.map((p) => p.p[2])) : 0;
  const inAng = Math.atan2(b.vIn[1], b.vIn[0]);
  const outAng = Math.atan2(b.vOut[1], b.vOut[0]);
  const deflect = ((outAng - inAng) * 180) / Math.PI;
  const upIn = (Math.atan2(-b.vIn[2], Math.hypot(b.vIn[0], b.vIn[1])) * 180) / Math.PI;
  const upOut = (Math.atan2(b.vOut[2], Math.hypot(b.vOut[0], b.vOut[1])) * 180) / Math.PI;
  return {
    speed: s.speedKmh,
    rpm: s.spin.rpm,
    clearance: r.net.clearance,
    bounceIn: kmh(b.vIn),
    bounceOut: kmh(b.vOut),
    baseHeight: base ? base.p[2] : null,
    peak,
    deflect,
    upIn, upOut,
    tBounce: b.t,
    elev: (r.angles.elev * 180) / Math.PI,
  };
}

// ---------- Controls ----------
function buildServePicker() {
  const field = $('[data-serve-picker]');
  for (const s of SERVES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'serve-btn';
    b.dataset.serve = s.id;
    b.style.setProperty('--c', s.color);
    b.innerHTML = `<span class="dot" aria-hidden="true"></span>${s.name}`;
    b.addEventListener('click', () => set({ serveId: s.id }));
    field.append(b);
  }
  const p3 = $('[data-serve-picker-3d]');
  for (const s of SERVES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.serve = s.id;
    b.textContent = s.name;
    b.addEventListener('click', () => set({ serveId: s.id }));
    p3.append(b);
  }
}

function bindOptions() {
  for (const fs of $$('[data-option]')) {
    const key = fs.dataset.option;
    for (const b of $$('button', fs)) {
      b.addEventListener('click', () => {
        const raw = b.dataset.value;
        const val = key === 'surface' ? raw : Number(raw);
        set({ [key]: val }, { restart: key !== 'speed' && key !== 'others' });
      });
    }
  }
  $('[data-play]').addEventListener('click', togglePlay);
  $('[data-play-3d]').addEventListener('click', togglePlay);
  for (const scrub of $$('[data-scrub]')) {
    scrub.addEventListener('input', () => {
      state.playing = false;
      state.t = (scrub.value / 1000) * run().tEnd;
      syncPlay();
    });
  }
}

function togglePlay() {
  if (!state.playing && state.t >= run().tEnd - 1e-6) state.t = 0;
  state.playing = !state.playing;
  state.holdUntil = 0;
  syncPlay();
}

function syncPlay() {
  for (const b of [$('[data-play]'), $('[data-play-3d]')]) {
    b.setAttribute('aria-label', state.playing ? 'Pause' : state.t >= run().tEnd - 1e-6 ? 'Replay' : 'Play');
    b.firstElementChild.textContent = state.playing ? '❚❚' : state.t >= run().tEnd - 1e-6 ? '↺' : '▶';
  }
}

function syncControls() {
  for (const b of $$('[data-serve]')) b.setAttribute('aria-pressed', String(b.dataset.serve === state.serveId));
  for (const fs of $$('[data-option]')) {
    const key = fs.dataset.option;
    for (const b of $$('button', fs)) b.setAttribute('aria-pressed', String(String(state[key]) === b.dataset.value));
  }
  syncPlay();
}

// ---------- Side panel ----------
function updatePanel() {
  const s = serve();
  const r = run();
  const st = stats(r, s);
  $('[data-name]').textContent = s.name;
  $('[data-nick]').textContent = s.nickname;
  $('[data-blurb]').textContent = s.blurb;
  $('[data-3d-name]').textContent = `· ${s.name}`;
  const turnsPerSec = s.spin.rpm / 60;
  $('[data-spin-note]').textContent =
    `${fmt(s.spin.rpm)} rpm is ${fmt(turnsPerSec)} turns a second. At ${speedLabel()} you see ${fmt(turnsPerSec * state.speed, turnsPerSec * state.speed < 10 ? 1 : 0)}.`;
  const kick = Math.abs(st.deflect) < 0.5
    ? 'barely'
    : `${fmt(Math.abs(st.deflect), 1)}° ${side(st.deflect, 1)}`;
  const rows = [
    ['Off the racket', `${fmt(st.speed)} km/h`],
    ['Spin', `${fmt(st.rpm)} rpm`],
    ['Launch angle', `${st.elev >= 0 ? '+' : '−'}${fmt(Math.abs(st.elev), 1)}°`],
    ['Clears the net by', `${fmt(st.clearance * 100)} cm`],
    ['Lands', `${s.targetLabel}, ${fmt(st.tBounce, 2)} s`],
    ['Speed at the bounce', `${fmt(st.bounceIn)} → ${fmt(st.bounceOut)} km/h`],
    ['Comes in / leaves at', `${fmt(st.upIn)}° / ${fmt(st.upOut)}°`],
    ['Bounce kicks', kick],
    st.baseHeight != null
      ? ['Height at the far baseline', `${fmt(st.baseHeight, 2)} m`]
      : ['Bounces up to', `${fmt(st.peak, 2)} m`],
  ];
  $('[data-facts]').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const handWord = state.hand === 1 ? 'right-handed' : 'left-handed';
  const summary = `${s.name} serve, ${handWord}, on ${SURFACES[state.surface].label.toLowerCase()}: ${fmt(st.speed)} km/h with ${fmt(st.rpm)} rpm. It clears the net by ${fmt(st.clearance * 100)} centimetres, lands ${s.targetLabel} after ${fmt(st.tBounce, 2)} seconds and leaves the court at ${fmt(st.bounceOut)} km/h.`;
  $('[data-summary]').textContent = summary;
  $('#side-view').setAttribute('aria-label', `Side view. ${summary}`);
  $('#top-view').setAttribute('aria-label', `Top view: the ${s.name.toLowerCase()} serve lands ${s.targetLabel} and kicks ${kick === 'barely' ? 'barely sideways' : `${kick}, as the server sees it,`} off the bounce.`);
  for (const c of $$('.gcard')) c.setAttribute('aria-pressed', String(c.dataset.serve === state.serveId));
}
function speedLabel() {
  return state.speed === 1 ? 'real speed' : `1/${Math.round(1 / state.speed)} speed`;
}

// ---------- Canvas helpers ----------
function fitCanvas(c) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

// Draw the ball with its seam. project(v) maps a unit-sphere point to [x, y, depth] (depth > 0 = facing us).
function drawBall(ctx, cx, cy, R, q, project, blur = 1, axis = null) {
  ctx.save();
  const g = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, '#f2f78a');
  g.addColorStop(0.65, '#d7e13a');
  g.addColorStop(1, '#a9b51f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  const passes = Array.isArray(q) && Array.isArray(q[0]) ? q : [q];
  const alpha = passes.length > 1 ? 1.6 / passes.length : 1;
  for (const qq of passes) {
    const pts = SEAM.map((p) => project(quatRotate(qq, p)));
    ctx.lineCap = 'round';
    for (const [lw, col] of [[Math.max(2, R * 0.16), `rgba(30,43,36,${0.55 * alpha})`], [Math.max(1.2, R * 0.09), `rgba(255,255,255,${alpha})`]]) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = col;
      ctx.beginPath();
      let pen = false;
      for (const p of pts) {
        if (p[2] > -0.02) {
          if (!pen) { ctx.moveTo(cx + p[0] * R, cy - p[1] * R); pen = true; }
          else ctx.lineTo(cx + p[0] * R, cy - p[1] * R);
        } else pen = false;
      }
      ctx.stroke();
    }
  }
  ctx.lineWidth = Math.max(1.5, R * 0.06);
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  if (axis) {
    const a = project(axis);
    const L = R * 1.55;
    const n = Math.hypot(a[0], a[1]);
    if (n > 0.08) {
      const ux = a[0] / n, uy = -a[1] / n;
      const len = L * Math.max(n, 0.35);
      ctx.strokeStyle = '#c8102e';
      ctx.fillStyle = '#c8102e';
      ctx.lineWidth = Math.max(2, R * 0.05);
      ctx.setLineDash([R * 0.12, R * 0.08]);
      ctx.beginPath();
      ctx.moveTo(cx - ux * len, cy - uy * len);
      ctx.lineTo(cx + ux * len, cy + uy * len);
      ctx.stroke();
      ctx.setLineDash([]);
      const hx = cx + ux * len, hy = cy + uy * len, hs = R * 0.18;
      ctx.beginPath();
      ctx.moveTo(hx + ux * hs, hy + uy * hs);
      ctx.lineTo(hx - uy * hs * 0.7, hy + ux * hs * 0.7);
      ctx.lineTo(hx + uy * hs * 0.7, hy - ux * hs * 0.7);
      ctx.closePath();
      ctx.fill();
    } else {
      // axis points (nearly) at or away from us: draw a dot or a cross
      ctx.fillStyle = '#c8102e';
      ctx.strokeStyle = '#c8102e';
      ctx.lineWidth = 3;
      if (a[2] > 0) { ctx.beginPath(); ctx.arc(cx, cy, R * 0.1, 0, Math.PI * 2); ctx.fill(); }
      else { const k = R * 0.12; ctx.beginPath(); ctx.moveTo(cx - k, cy - k); ctx.lineTo(cx + k, cy + k); ctx.moveTo(cx + k, cy - k); ctx.lineTo(cx - k, cy + k); ctx.stroke(); }
    }
  }
  ctx.restore();
}

// Viewed from the server's right (looking towards +y): screen x = x, screen up = z, facing us = −y.
const projSide = (v) => [v[0], v[2], -v[1]];
// Viewed from behind the server (looking towards +x): screen x = −y, screen up = z, facing us = −x.
const projBack = (v) => [-v[1], v[2], -v[0]];

// Orientation samples for motion blur when the spin is too quick to follow frame by frame.
let lastFrameDt = 1 / 60;
function ballQuats(r, t) {
  const st = stateAt(r, t);
  const w = Math.hypot(...st.w);
  const perFrame = w * lastFrameDt * state.speed; // radians per frame on screen
  if (!state.playing || perFrame < 1.2) return orientationAt(r, t);
  const n = 6;
  const span = lastFrameDt * state.speed;
  return Array.from({ length: n }, (_, i) => orientationAt(r, t - span * (i / n)));
}

// ---------- Side view ----------
const X0 = -1.8, X1 = 26.2, ZMAX = 3.4;
function sideGeom(w, h) {
  const padL = 34, padR = 10, padT = 12, padB = 30;
  const ppm = (w - padL - padR) / (X1 - X0);
  const ex = (h - padT - padB) / ZMAX / ppm;
  const ground = h - padB;
  return { ppm, ex, sx: (x) => padL + (x - X0) * ppm, sz: (z) => ground - z * ppm * ex, ground, padL, w, h };
}

function drawSide() {
  const c = $('#side-view');
  const { ctx, w, h } = fitCanvas(c);
  const G = sideGeom(w, h);
  $('[data-exag]').textContent = `heights stretched ${fmt(G.ex, 1)}×`;
  ctx.clearRect(0, 0, w, h);
  const col = SURFACE_COLOURS[state.surface];

  // height grid
  ctx.font = '600 13px "Barlow Condensed", sans-serif';
  ctx.textBaseline = 'middle';
  for (let m = 1; m <= 3; m++) {
    const y = G.sz(m);
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(G.padL, y); ctx.lineTo(w - 8, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = FAINT;
    ctx.textAlign = 'right';
    ctx.fillText(`${m} m`, G.padL - 5, y);
  }

  // court strip
  ctx.fillStyle = col.court;
  ctx.fillRect(G.sx(0), G.ground, G.sx(COURT.length) - G.sx(0), 7);
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  ctx.fillRect(G.sx(X0), G.ground, G.sx(0) - G.sx(X0), 7);
  ctx.fillRect(G.sx(COURT.length), G.ground, G.sx(X1) - G.sx(COURT.length), 7);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(G.sx(X0), G.ground); ctx.lineTo(G.sx(X1), G.ground); ctx.stroke();

  // line labels
  const marks = [[0, 'Baseline'], [COURT.net - COURT.serviceLine + COURT.net, 'Service line'], [COURT.net, 'Net'], [COURT.serviceLine, 'Service line'], [COURT.length, 'Baseline']];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = FAINT;
  for (const [x, label] of marks) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(G.sx(x) - 1.5, G.ground, 3, 7);
    if (w < 520 && label === 'Service line') continue;
    ctx.fillStyle = FAINT;
    ctx.fillText(label, G.sx(x), G.ground + 11);
  }

  // target box shading (the service box the serve must land in)
  ctx.fillStyle = 'rgba(255,210,48,.55)';
  ctx.fillRect(G.sx(COURT.net), G.ground - 4, G.sx(COURT.serviceLine) - G.sx(COURT.net), 4);

  // net
  const nx = G.sx(COURT.net);
  const s = serve();
  const r = run();
  const netY = r.net ? netHeight(r.net.y) : COURT.netCentre;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(nx, G.ground); ctx.lineTo(nx, G.sz(COURT.netPost)); ctx.stroke();
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1;
  for (let z = 0.08; z < netY; z += 0.12) { ctx.beginPath(); ctx.moveTo(nx - 4, G.sz(z)); ctx.lineTo(nx + 4, G.sz(z)); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.fillRect(nx - 5, G.sz(netY) - 3, 10, 5); ctx.strokeRect(nx - 5, G.sz(netY) - 3, 10, 5);

  // racket at contact
  const c0 = r.pts[0].p;
  drawRacket(ctx, G.sx(c0[0]) - 2, G.sz(c0[2]), s.id === 'underarm');

  // comparison ghosts
  for (const other of SERVES) {
    if (other.id === state.serveId || !state.others) continue;
    const ro = state.runs[other.id];
    ctx.strokeStyle = other.color;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    pathSide(ctx, G, ro, ro.tEnd);
    ctx.globalAlpha = 1;
  }

  // full path ahead, dashed
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = 'rgba(255,255,255,.4)';
  ctx.lineWidth = 1.5;
  pathSide(ctx, G, r, r.tEnd);
  ctx.setLineDash([]);
  // travelled path
  ctx.strokeStyle = s.color;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  pathSide(ctx, G, r, state.t);

  // net clearance callout
  let netLabel = null;
  if (r.net && state.t >= r.net.t) {
    const top = G.sz(r.net.z), bot = G.sz(netY);
    ctx.strokeStyle = ACCENT; ctx.fillStyle = ACCENT; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(nx + 9, bot); ctx.lineTo(nx + 9, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(nx + 5, top); ctx.lineTo(nx + 13, top); ctx.moveTo(nx + 5, bot); ctx.lineTo(nx + 13, bot); ctx.stroke();
    ctx.font = '700 14px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const text = `+${fmt(r.net.clearance * 100)} cm`;
    label(ctx, text, nx + 16, (top + bot) / 2);
    netLabel = { x0: nx + 13, x1: nx + 19 + ctx.measureText(text).width, y: (top + bot) / 2 };
  }
  // bounce burst
  if (r.bounce && state.t >= r.bounce.t) {
    const bx = G.sx(r.bounce.p[0]), by = G.ground;
    ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i / 4) * Math.PI;
      ctx.beginPath(); ctx.moveTo(bx + Math.cos(a) * 6, by + Math.sin(a) * 6); ctx.lineTo(bx + Math.cos(a) * 12, by + Math.sin(a) * 12); ctx.stroke();
    }
    ctx.font = '700 14px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const text = `${fmt(kmh(r.bounce.vIn))} → ${fmt(kmh(r.bounce.vOut))} km/h`;
    const half = ctx.measureText(text).width / 2 + 3;
    let ly = by - 16;
    // keep clear of the net label when the bounce is close to the net
    if (netLabel && bx - half < netLabel.x1 && bx + half > netLabel.x0 && Math.abs(ly - 7 - netLabel.y) < 18) ly = netLabel.y - 20;
    label(ctx, text, bx, ly);
  }

  // ball
  const st = stateAt(r, state.t);
  const R = Math.max(7, Math.min(13, w / 75));
  drawBall(ctx, G.sx(st.p[0]), G.sz(st.p[2]) - R * 0.0, R, ballQuats(r, state.t), projSide);
}

function label(ctx, text, x, y) {
  const m = ctx.measureText(text);
  const pad = 3;
  let bx = x - pad;
  if (ctx.textAlign === 'center') bx = x - m.width / 2 - pad;
  const by = ctx.textBaseline === 'bottom' ? y - 15 : y - 8;
  ctx.save();
  ctx.fillStyle = 'rgba(30,10,52,.92)';
  ctx.fillRect(bx, by, m.width + pad * 2, 16);
  ctx.restore();
  ctx.fillText(text, x, y);
}

function pathSide(ctx, G, r, tMax) {
  ctx.beginPath();
  let first = true;
  for (const p of r.pts) {
    if (p.t > tMax) break;
    const x = G.sx(p.p[0]), y = G.sz(p.p[2]);
    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
  }
  if (tMax < r.tEnd && tMax > 0) { const st = stateAt(r, tMax); ctx.lineTo(G.sx(st.p[0]), G.sz(st.p[2])); }
  ctx.stroke();
}

function drawRacket(ctx, x, y, under) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(under ? 0.5 : -0.2);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  ctx.beginPath(); ctx.ellipse(-4, 0, 5, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, under ? -12 : 12); ctx.lineTo(-4, under ? -28 : 28); ctx.lineWidth = 3.5; ctx.stroke();
  ctx.restore();
}

// ---------- Top view ----------
function topGeom(w, h) {
  const padL = 34, padR = 10;
  const ppm = (w - padL - padR) / (X1 - X0);
  const YMAX = 6.6;
  const sq = Math.min(1, (h - 12) / (2 * YMAX) / ppm);
  const cy = h / 2;
  return { ppm, sq, sx: (x) => padL + (x - X0) * ppm, sy: (y) => cy - y * ppm * sq };
}

function drawTop() {
  const c = $('#top-view');
  const { ctx, w, h } = fitCanvas(c);
  const G = topGeom(w, h);
  $('[data-squeeze]').textContent = G.sq < 0.99 ? `width squeezed to ${fmt(G.sq * 100)}%` : 'to scale';
  ctx.clearRect(0, 0, w, h);
  const col = SURFACE_COLOURS[state.surface];
  const L = COURT.length, D = COURT.doublesHalf, S = COURT.singlesHalf;
  ctx.fillStyle = col.edge;
  ctx.fillRect(G.sx(-1.4), G.sy(D + 1.0), G.sx(L + 1.4) - G.sx(-1.4), G.sy(-D - 1.0) - G.sy(D + 1.0));
  ctx.fillStyle = col.court;
  ctx.fillRect(G.sx(0), G.sy(D), G.sx(L) - G.sx(0), G.sy(-D) - G.sy(D));
  // target service box
  const hand = state.hand;
  const r = run();
  const targetIsAd = hand < 0;
  const y0 = targetIsAd ? -S : 0, y1 = targetIsAd ? 0 : S;
  ctx.fillStyle = 'rgba(255,210,48,.4)';
  ctx.fillRect(G.sx(COURT.net), G.sy(y1), G.sx(COURT.serviceLine) - G.sx(COURT.net), G.sy(y0) - G.sy(y1));
  // lines
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  const line = (x1, y1_, x2, y2) => { ctx.beginPath(); ctx.moveTo(G.sx(x1), G.sy(y1_)); ctx.lineTo(G.sx(x2), G.sy(y2)); ctx.stroke(); };
  ctx.strokeRect(G.sx(0), G.sy(D), G.sx(L) - G.sx(0), G.sy(-D) - G.sy(D));
  line(0, S, L, S); line(0, -S, L, -S);
  const sl1 = COURT.net - (COURT.serviceLine - COURT.net);
  line(sl1, S, sl1, -S); line(COURT.serviceLine, S, COURT.serviceLine, -S);
  line(sl1, 0, COURT.serviceLine, 0);
  line(0, 0, 0.3, 0); line(L, 0, L - 0.3, 0);
  // net
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
  line(COURT.net, COURT.postHalf, COURT.net, -COURT.postHalf);

  // other serves
  for (const other of SERVES) {
    if (other.id === state.serveId || !state.others) continue;
    const ro = state.runs[other.id];
    ctx.strokeStyle = other.color; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.5;
    pathTop(ctx, G, ro, ro.tEnd);
    ctx.globalAlpha = 1;
  }
  const s = serve();
  ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5;
  pathTop(ctx, G, r, r.tEnd);
  ctx.setLineDash([]);
  ctx.strokeStyle = INK; ctx.lineWidth = 5.5; pathTop(ctx, G, r, state.t);
  ctx.strokeStyle = s.color; ctx.lineWidth = 3; pathTop(ctx, G, r, state.t);
  if (r.bounce && state.t >= r.bounce.t) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(G.sx(r.bounce.p[0]), G.sy(r.bounce.p[1]), 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // server's spot
  const c0 = r.pts[0].p;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(G.sx(c0[0] - 0.4), G.sy(c0[1]), 5, 0, Math.PI * 2); ctx.fill();
  const st = stateAt(r, state.t);
  const R = Math.max(5, Math.min(8, w / 120));
  ctx.fillStyle = '#d7e13a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(G.sx(st.p[0]), G.sy(st.p[1]), R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function pathTop(ctx, G, r, tMax) {
  ctx.beginPath();
  let first = true;
  for (const p of r.pts) {
    if (p.t > tMax) break;
    const x = G.sx(p.p[0]), y = G.sy(p.p[1]);
    if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
  }
  if (tMax < r.tEnd && tMax > 0) { const st = stateAt(r, tMax); ctx.lineTo(G.sx(st.p[0]), G.sy(st.p[1])); }
  ctx.stroke();
}

// ---------- Ball cams ----------
function drawCams() {
  const r = run();
  const st = stateAt(r, state.t);
  const q = ballQuats(r, state.t);
  const w = st.w;
  const n = Math.hypot(...w) || 1;
  const axis = [w[0] / n, w[1] / n, w[2] / n];
  for (const [id, proj] of [['#cam-side', projSide], ['#cam-back', projBack]]) {
    const c = $(id);
    const { ctx, w: cw, h: ch } = fitCanvas(c);
    ctx.clearRect(0, 0, cw, ch);
    drawBall(ctx, cw / 2, ch / 2, cw * 0.3, q, proj, 1, axis);
  }
  $('[data-live-speed]').textContent = `${fmt(kmh(st.v))} km/h`;
  $('[data-live-height]').textContent = `${fmt(Math.max(st.p[2] - 0.0335, 0), 2)} m`;
}

// ---------- Field guide & measured chart ----------
function axisIcon(s) {
  // the spin axis seen from behind the server, for a right-hander
  const n = Math.hypot(s.spin.top, s.spin.side, s.spin.rifle);
  const ax = [s.spin.rifle / n, s.spin.top / n, s.spin.side / n];
  const p = projBack(ax);
  const len = Math.hypot(p[0], p[1]);
  const ux = len > 0.05 ? p[0] / len : 0, uy = len > 0.05 ? -p[1] / len : 0;
  const L = 33 * Math.max(len, 0.4);
  const x1 = 37 - ux * L, y1 = 37 - uy * L, x2 = 37 + ux * L, y2 = 37 + uy * L;
  return `<svg viewBox="0 0 74 74" aria-hidden="true">
    <circle cx="37" cy="37" r="22" fill="#d7e13a" stroke="${INK}" stroke-width="2.5"/>
    <path d="M22 24 C32 34, 32 40, 22 50 M52 24 C42 34, 42 40, 52 50" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#c8102e" stroke-width="2.5" stroke-dasharray="4 3"/>
    <circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="3.5" fill="#c8102e"/>
  </svg>`;
}

function buildGuide() {
  const wrap = $('[data-guide]');
  const hard = SURFACES.hard;
  for (const s of SERVES) {
    const r = buildRun(s, 1, hard, CONTACT);
    const st = stats(r, s);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gcard';
    b.dataset.serve = s.id;
    b.style.setProperty('--c', s.color);
    b.innerHTML = `
      <span><h3>${s.name}</h3><span class="nick">${s.nickname}</span></span>
      ${axisIcon(s)}
      <span class="stats">
        <span><b>${fmt(s.speedKmh)}</b> km/h</span>
        <span><b>${fmt(s.spin.rpm)}</b> rpm</span>
        <span><b>${fmt(st.clearance * 100)}</b> cm over the net</span>
        <span class="tag${s.measured ? ' tag-m' : ''}">${s.measured ? 'Measured average' : 'Estimate'}</span>
      </span>
      <p>${s.blurb}</p>`;
    b.setAttribute('aria-label', `${s.name}: ${fmt(s.speedKmh)} km/h, ${fmt(s.spin.rpm)} rpm, clears the net by ${fmt(st.clearance * 100)} cm. Load into the simulator.`);
    b.addEventListener('click', () => {
      set({ serveId: s.id });
      $('.stage').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
    wrap.append(b);
  }
}

function buildMeasured() {
  const wrap = $('[data-measured]');
  const RPM = 60 / (2 * Math.PI);
  const metrics = [
    { key: 'spin', label: 'Spin', unit: 'rpm', max: 4000, conv: (v) => v * RPM, dp: 0 },
    { key: 'speed', label: 'Speed', unit: 'km/h', max: 200, conv: (v) => v * 3.6, dp: 0 },
  ];
  wrap.innerHTML = STUDY.rows.map((row) => {
    const s = SERVES.find((x) => x.id === row.id);
    const bars = metrics.map((m) => {
      const mean = m.conv(row[m.key][0]), sd = m.conv(row[m.key][1]);
      const pc = (v) => `${Math.max(0, Math.min(100, (v / m.max) * 100)).toFixed(1)}%`;
      const text = `${fmt(mean, m.dp)} ${m.unit}`;
      return `<div class="mbar" role="img" aria-label="${s.name} ${m.label.toLowerCase()}: ${text}, plus or minus ${fmt(sd, m.dp)}">
          <span class="mlabel">${m.label}</span>
          <span class="mtrack">
            <span class="mfill" style="width:${pc(mean)};--c:${s.color}"></span>
            <span class="msd" style="left:${pc(mean - sd)};width:${pc(2 * sd)}"></span>
          </span>
          <span class="mval">${text}<small>± ${fmt(sd, m.dp)}</small></span>
        </div>`;
    }).join('');
    return `<div class="mrow"><div class="mname" style="--c:${s.color}">${s.name}</div>${bars}</div>`;
  }).join('');
  const st = (id) => stats(buildRun(SERVES.find((x) => x.id === id), 1, SURFACES.hard, CONTACT), SERVES.find((x) => x.id === id));
  $('[data-clr-kick]').textContent = `${fmt(st('kick').clearance * 100)} cm`;
  $('[data-clr-flat]').textContent = `${fmt(st('flat').clearance * 100)} cm`;
}

// ---------- Loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  lastFrameDt = dt || 1 / 60;
  const r = run();
  if (state.playing) {
    state.t += dt * state.speed;
    if (state.t >= r.tEnd) {
      state.t = r.tEnd;
      state.playing = false;
      syncPlay();
    }
  }
  for (const s of $$('[data-scrub]')) s.value = String(Math.round((state.t / r.tEnd) * 1000));
  for (const c of $$('[data-clock]')) c.textContent = `${fmt(state.t, 3)} s`;
  if (!court3d?.open) {
    drawSide();
    drawTop();
    drawCams();
  } else if (view3d) {
    view3d.update(state, r);
  }
  requestAnimationFrame(frame);
}

// ---------- 3D ----------
let court3d = null;
let view3d = null;
async function open3d() {
  court3d.showModal();
  if (!view3d) {
    try {
      const mod = await import('./serve-3d.js');
      view3d = mod.createCourt3D($('[data-3d-mount]'), { SERVES, COURT, SURFACE_COLOURS, orientationAt, stateAt, reduceMotion });
      $('[data-3d-status]').remove();
    } catch (err) {
      $('[data-3d-status]').textContent = 'The 3D court could not load. Check your connection and try again.';
      console.error(err);
      return;
    }
  }
  view3d.setScene(state);
  view3d.resize();
}

function init() {
  recompute();
  buildServePicker();
  bindOptions();
  buildGuide();
  buildMeasured();
  court3d = $('#court3d');
  $('[data-open-3d]').addEventListener('click', open3d);
  for (const b of $$('[data-cam]')) b.addEventListener('click', () => view3d?.setCamera(b.dataset.cam));
  listeners.add((s) => { if (court3d.open && view3d) view3d.setScene(s); });
  window.addEventListener('resize', () => view3d?.resize());
  set({}, { restart: true });
  requestAnimationFrame(frame);
}

init();
