// Commute Simulator: ride a real timetable as a chibi ant.
// Modes: menu (platform preview) → platform (wait, board) → ride (carriage interior) → platform (alight) → summary.
import * as THREE from 'three';
import { ROUTES } from './routes.js';
import { makeAnt, animateAnt, makeTrain, setDoors, setNight, mesh, mat } from './models.js';
import { buildPlatformScene, buildInterior, setInteriorDoors, Outside, stationOutside, makeWeather, applySky, makeSky, TRACK1, TRACK2, DOOR_X, SEAT_WIN, SEAT_AISLE, WALL_Z } from './world.js';

const $ = (id) => document.getElementById(id);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad = (n) => String(n).padStart(2, '0');
const toSec = (s) => { const [h, m] = s.split(':').map(Number); return h * 3600 + m * 60; };
const fmt = (s, secs) => { s = ((Math.floor(s) % 86400) + 86400) % 86400; return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + (secs ? ':' + pad(s % 60) : ''); };
const mins = (s) => Math.round(s / 60);

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const cams = new Set();
function fitCam(cam) { const a = innerWidth / innerHeight; cam.aspect = a; cam.fov = a < 1.4 ? Math.min(74, cam.userData.fov * 1.45 / a) : cam.userData.fov; cam.updateProjectionMatrix(); }
function resize() { renderer.setSize(innerWidth, innerHeight, false); for (const c of cams) fitCam(c); }
addEventListener('resize', resize);

// ---------- route and timetable ----------
const G = {
  route: ROUTES[0], mode: 'menu', clock: 8 * 3600, mult: 1, paused: false, autoSlow: true, key: false,
  weather: 'sunny', weatherPick: 'random', level: 'normal', svc: new Map(), log: [], stats: null, date: new Date(),
};
const LEVEL = { off: 0, normal: 1, chaos: 2.4 };
const stationsOf = (r) => r.stations;
function parseTrains(r) {
  return r.timetables.weekday.map((t, i) => {
    let prev = 0;
    const calls = t.calls.split(',').map((c) => { const [code, a, d] = c.split(' '); let arr = toSec(a), dep = toSec(d); if (arr < prev - 6 * 3600) { arr += 86400; dep += 86400; } if (dep < arr) dep += 86400; prev = dep; return { code, arr, dep }; });
    return { id: 'd0-' + i, origin: t.origin, destination: t.destination, calls };
  });
}
let TRAINS = parseTrains(G.route);
const shifted = (t, day) => ({ ...t, id: `d${day}-` + t.id.split('-')[1], calls: t.calls.map((c) => ({ ...c, arr: c.arr + day * 86400, dep: c.dep + day * 86400 })) });
const ci = (t, code) => t.calls.findIndex((c) => c.code === code);
// trains calling at `from` then `to`, departing `from` at or after `time`
function trainsFrom(from, to, time, n = 4) {
  const out = [];
  for (const day of [0, 1, 2]) for (const t0 of TRAINS) {
    const t = day ? shifted(t0, day) : t0, a = ci(t, from), b = ci(t, to);
    if (a >= 0 && b > a && t.calls[a].dep >= time) out.push(t);
    if (out.length >= n) return out;
  }
  return out;
}
const st = (code) => G.route.stations[code];
const posM = (code) => st(code).km * 1000;
function zoneAt(km) {
  for (const z of G.route.zones) if (km >= z[0] && km < z[1]) return { type: z[2], label: z[3] };
  return { type: 'country' };
}

// ---------- daylight ----------
function solar(date) {
  const start = new Date(date.getFullYear(), 0, 0), N = Math.floor((date - start) / 864e5);
  const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (N + 10)) * Math.PI / 180, lat = 51.98 * Math.PI / 180;
  const w0 = Math.acos(clamp(-Math.tan(lat) * Math.tan(decl), -1, 1)) * 180 / Math.PI;
  const B = 2 * Math.PI * (N - 81) / 364, E = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const y = date.getFullYear(), lastSun = (m) => { const d = new Date(y, m + 1, 0); return d.getDate() - d.getDay(); };
  const bst = (date.getMonth() > 2 && date.getMonth() < 9) || (date.getMonth() === 2 && date.getDate() >= lastSun(2)) || (date.getMonth() === 9 && date.getDate() < lastSun(9));
  const noon = (12 + (bst ? 1 : 0) - E / 60 + 0.8 / 60) * 3600;
  return { rise: noon - (w0 / 15) * 3600, set: noon + (w0 / 15) * 3600 };
}
function daylight(t) {
  const { rise, set } = solar(G.date), s = ((t % 86400) + 86400) % 86400;
  const day = clamp((s - rise + 1500) / 3000, 0, 1) * clamp((set + 1500 - s) / 3000, 0, 1);
  const twilight = Math.max(0, 1 - Math.abs(s - rise) / 2700, 1 - Math.abs(s - set) / 2700);
  return { day, twilight };
}

// ---------- UI helpers ----------
const ui = {
  clock: $('clock'), status: $('status'), strip: $('strip'), board: $('board'), log: $('log'), banner: $('announce'), live: $('live'),
  menu: $('menu'), summary: $('summary'), hud: $('hud'), controls: $('controls'), fade: $('fade'), bubbles: $('bubbles'), pause: $('pause'), skip: $('skip'),
};
let bannerTimer = 0;
function announce(text, kind = 'announce') {
  ui.banner.querySelector('p').textContent = text; ui.banner.dataset.kind = kind; ui.banner.hidden = false;
  bannerTimer = Math.max(6, text.length / 14);
  ui.live.textContent = text;
  note(text, kind);
}
function note(text, kind = 'info') {
  G.log.unshift({ t: G.clock, text, kind }); G.log.length = Math.min(G.log.length, 40);
  const li = document.createElement('li'); li.dataset.kind = kind;
  const short = text.length > 110 ? text.split(/(?<=\.) /)[0] : text;
  li.innerHTML = `<time>${fmt(G.clock)}</time> `; li.append(short);
  ui.log.prepend(li); while (ui.log.children.length > 4) ui.log.lastChild.remove();
  if (G.stats && kind !== 'info' && kind !== 'announce') G.stats.events.push({ t: G.clock, text, kind });
}
function bubble(ant, text, secs = 3.5) {
  const b = document.createElement('div'); b.className = 'bubble'; b.textContent = text; ui.bubbles.append(b);
  const item = { ant, el: b, life: secs }; bubbles.push(item); return item;
}
const bubbles = [];
function updateBubbles(dt, cam) {
  const v = new THREE.Vector3();
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]; b.life -= dt;
    if (b.life <= 0 || !b.ant.group.parent) { b.el.remove(); bubbles.splice(i, 1); continue; }
    b.ant.P.head.getWorldPosition(v); v.y += 0.55; v.project(cam);
    b.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    b.el.style.opacity = Math.min(1, b.life * 2);
  }
}
function youMarker(a) { const b = bubble(a, 'You', 4.5); b.el.classList.add('you'); }
const clearBubbles = () => { for (const b of bubbles) b.el.remove(); bubbles.length = 0; };
async function fade(fn) {
  ui.fade.classList.add('on'); await new Promise((r) => setTimeout(r, reduceMotion.matches ? 60 : 450));
  await fn(); ui.fade.classList.remove('on');
}

// ---------- ants ----------
function crowdAnt(o = {}) {
  const santa = G.date.getMonth() === 11 && Math.random() < 0.18;
  const a = makeAnt({ hat: santa ? 'santa' : undefined, ...o });
  if (!o.hold) a.setHold(pick(['phone', 'phone', 'phone', 'coffee', 'paper', 'case', null, null]));
  return a;
}
function makeMain() {
  return makeAnt({ main: true, body: '#c0532f', scarf: '#1d9a8a', backpack: '#2b2f5e', hat: G.date.getMonth() === 11 ? 'beanie' : 'none', cloth: '#d6007f', tie: false, glasses: false, hold: 'coffee', cupLid: '#d6007f' });
}
function walk(a, pts, done, after = 'stand') { a.path = pts.map((p) => p.slice()); a.done = done; a.after = after; a.pose = 'walk'; }
function stepAnt(a, dt) {
  const g = a.group.position;
  if (a.path && a.path.length) {
    const [tx, tz] = a.path[0], dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz), s = a.speed * dt;
    if (d <= s) { g.x = tx; g.z = tz; a.path.shift(); if (!a.path.length) { a.pose = a.after; const f = a.done; a.done = null; f && f(a); } }
    else { g.x += (dx / d) * s; g.z += (dz / d) * s; a.yaw = Math.atan2(dx, dz); }
  }
  if (a.yaw !== undefined) { let d = a.yaw - a.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.group.rotation.y += d * Math.min(1, dt * 8); }
  animateAnt(a, dt, reduceMotion.matches);
}

// ---------- platform mode ----------
let P = null;
function enterPlatform(code, opts = {}) {
  clearBubbles();
  const station = { ...st(code), code };
  const snowy = G.weather === 'snow';
  const built = buildPlatformScene(station, { snowy, night: daylight(G.clock).day < 0.5 });
  built.camera.userData.fov = 36; cams.clear(); cams.add(built.camera); fitCam(built.camera);
  const weather = makeWeather(built.scene, { x0: -16, x1: 16, y0: -1, y1: 9, z0: -10, z1: 7 });
  P = { code, station, ...built, weather, ants: [], phase: 'wait', train: null, svc: null, approachT: 14, expressAt: null, express: null, t: 0, opts };
  // the main ant
  const main = makeMain(); main.group.position.set(0, 0, 1.2); main.yaw = 0.35; P.main = main; built.scene.add(main.group);
  if (!opts.preview) setTimeout(() => P && P.main === main && youMarker(main), 600);
  const busy = clamp(Math.round(4 + crowd() * 9), 4, 26);
  for (let i = 0; i < (opts.preview ? 9 : busy); i++) addPlatformAnt();
  if (opts.alight) startAlight(opts.alight);
  setWeatherFx();
  return P;
}
// ---------- crowding ----------
// How busy the trains are: a rush-hour curve over the day, plus a backlog of passengers left
// behind by cancelled, badly delayed or failed trains. 0 is empty, about 1 is a normal peak and
// anything well above 1 is a crush.
function rushLevel(t) {
  const h = (((t % 86400) + 86400) % 86400) / 3600;
  const bump = (c, w, k) => k * Math.exp(-(((h - c) / w) ** 2));
  return clamp(0.1 + bump(8.1, 0.85, 0.95) + bump(17.7, 1.0, 0.75) + bump(13, 1.8, 0.12), 0.05, 1.1);
}
function crowd(t = G.clock) { const r = rushLevel(t); return r + (G.backlog || 0) * (0.25 + 0.45 * r); }
const MAX_STAND = 22;
const MOVE_DOWN = ['Move down the carriage!', 'MOVE DOWN INSIDE, PLEASE!', 'There’s loads of room in the middle!', 'Can everyone just shuffle down a bit?'];
const MOVE_REPLY = ['There’s nowhere to move to!', 'Down WHERE, exactly?!', 'I’m already in someone’s armpit!', 'This IS down the carriage!', '*tuts loudly*'];
const CANCEL_GRUMBLE = ['Cancelled?! Again?!', 'Brilliant. Just brilliant.', 'I’m going to be SO late.', 'Classic.', 'Better text the boss...', 'Every single week!'];
function grumble(lines, n = 2) {
  const pool = P ? P.ants.filter((a) => a.group.visible) : [];
  for (let k = 0; k < Math.min(n, pool.length); k++) { const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; setTimeout(() => a.group.parent && bubble(a, pick(lines), 3), 600 + k * 1400); }
}
function addPlatformAnt(fromSide) {
  const a = crowdAnt();
  let x, z; do { x = rnd(-13, 13); z = rnd(0.2, 3.4); } while (Math.abs(x) < 1.4 && z < 2.6);
  if (fromSide) { a.group.position.set(Math.sign(Math.random() - 0.5) * 18, 0, z); walk(a, [[x, z]]); }
  else { a.group.position.set(x, 0, z); a.yaw = rnd(-1.3, 1.3); a.group.rotation.y = a.yaw; }
  P.scene.add(a.group); P.ants.push(a);
  if (G.weather === 'rain' && !P.under) a.setUmbrella(true);
  return a;
}
function svcFor(train) {
  if (!G.svc.has(train.id)) {
    const L = LEVEL[G.level];
    const cancelled = Math.random() < 0.06 * L;
    let delay = 0;
    if (!cancelled && Math.random() < 0.24 * L) delay = 60 * Math.round(rnd(2, 5 + 7 * L));
    if (!cancelled && G.weather === 'snow' && Math.random() < 0.5 * L) delay += 60 * Math.round(rnd(2, 8));
    G.svc.set(train.id, { cancelled, delay, reason: pick(DELAY_REASONS()), announced: false });
  }
  return G.svc.get(train.id);
}
const DELAY_REASONS = () => [
  'a fault with the signalling system', 'a shortage of train crew', 'a late-running train in front of this one', 'a points failure near Hitchin',
  'a broken-down train near Stevenage', 'an earlier trespass incident', 'a passenger taken ill on an earlier train', 'a goose on the line near Welwyn',
  ...(G.weather === 'snow' ? ['the wrong kind of snow', 'frozen points'] : []), ...(G.weather === 'rain' ? ['flooding near Hatfield'] : []),
  ...([9, 10].includes(G.date.getMonth()) ? ['leaves on the line'] : []),
];
// Upcoming services from this platform to the destination
// A delayed train stays on the board until its expected time, a cancelled one until its booked time.
function upcoming(n = 3) {
  const base = P.boardFrom ?? G.clock - 60;
  return trainsFrom(P.code, G.journey.to, base - 3 * 3600, n + 12).filter((t) => t.id !== P.excludeId)
    .map((t) => ({ t, s: svcFor(t), i: ci(t, P.code) }))
    .filter((x) => x.t.calls[x.i].dep + (x.s.cancelled ? 0 : x.s.delay) >= base).slice(0, n + 4);
}
function currentService() {
  const list = upcoming(6);
  for (const x of list) { if (x.s.cancelled) { if (!x.s.announced && G.clock > x.t.calls[x.i].dep - 15 * 60) { x.s.announced = true; announce(`We are sorry to announce that the ${fmt(x.t.calls[x.i].dep)} Thameslink service to ${x.t.destination} has been cancelled. This is due to ${x.s.reason}.`, 'bad'); G.stats && G.stats.cancelled++; onCancelled(); } continue; } return x; }
  return null;
}
// A cancelled train's passengers pile onto the platform and wait for the next one.
function onCancelled() {
  G.backlog = (G.backlog || 0) + 1;
  if (!P || P.phase !== 'wait') return;
  const wave = 3 + Math.round(crowd() * 3);
  for (let k = 0; k < wave && P.ants.length < 30; k++) setTimeout(() => P && P.phase === 'wait' && P.ants.length < 30 && addPlatformAnt(true), k * 500);
  grumble(CANCEL_GRUMBLE, 2);
  if (G.backlog >= 2) setTimeout(() => note('Two trains’ worth of passengers are now waiting on this platform.', 'fun'), 3000);
}
function trainArrives(x) { return x.t.calls[x.i].arr + x.s.delay - (x.i === 0 ? 60 : 0); }

function updatePlatform(dt, dts) {
  P.t += dt;
  if (P.weather) P.weather.update(dt, 0);
  const cam = P.camera;
  if (!reduceMotion.matches) cam.position.x = Math.sin(P.t * 0.15) * 0.25;
  for (const a of P.ants) stepAnt(a, dt);
  stepAnt(P.main, dt);
  if (P.phase === 'preview') return;
  G.key = false; G.lock = ['doors', 'board', 'alight', 'leaving'].includes(P.phase);
  if (P.phase === 'wait') {
    const x = currentService();
    if (!x) return;
    if (P.svc !== x) {
      P.svc = x;
      const dep = x.t.calls[x.i].dep;
      if (x.s.delay && !x.s.announced) { x.s.announced = true; announce(`We are sorry to announce that the ${fmt(dep)} Thameslink service to ${x.t.destination} is delayed by approximately ${mins(x.s.delay)} minutes. This is due to ${x.s.reason}.`, 'warn');
        // a long delay lets the platform fill up behind it
        if (x.s.delay >= 10 * 60) { G.backlog = (G.backlog || 0) + 0.5; grumble(['Delayed. Of course it is.', 'Ten minutes?! It’s never ten minutes.', 'Should’ve got the bus.'], 1); }
      }
    }
    const arr = trainArrives(x);
    // a train that does not stop, sometimes
    if (P.expressAt === null) P.expressAt = !P.under && arr - G.clock > 200 && Math.random() < 0.55 ? rnd(G.clock + 30, arr - 120) : -1;
    if (P.expressAt > 0 && G.clock >= P.expressAt && !P.express) { P.expressAt = -1; startExpress(); }
    // trickle of new passengers
    if (Math.random() < dts * (0.4 + crowd()) / 40 && P.ants.length < Math.min(28, 10 + crowd() * 10)) addPlatformAnt(true);
    if (G.clock >= arr - P.approachT - 25) G.key = true;
    if (G.clock >= arr - P.approachT) startApproach(x, arr);
    else if (!P.called && G.clock >= arr - 120) { P.called = true; announce(`The next train at platform ${P.station.platform || '1'} is the ${fmt(x.t.calls[x.i].dep)} Thameslink service to ${x.t.destination}. Calling at ${callingList(x.t, x.i)}. This train has 8 coaches.`); }
  }
  if (P.express) updateExpress(dt);
  if (P.phase === 'approach') {
    G.key = true;
    const u = clamp((G.clock - (P.arr - P.approachT)) / P.approachT, 0, 1);
    P.train.group.position.x = P.stopX + 90 * (1 - u) * (1 - u);
    if (u >= 1) { P.phase = 'doors'; P.doorT = 0; P.ants.forEach((a) => (a.yaw = Math.PI)); }
  }
  if (P.phase === 'doors') {
    G.key = true; P.doorT += dt; setDoors(P.train, clamp(P.doorT / 1.2, 0, 1));
    if (P.doorT > 1.2) { P.phase = 'board'; boardAll(); }
  }
  if (P.phase === 'board') { G.key = true; }
  if (P.phase === 'alight' || P.phase === 'leaving') updateAlight(dt);
}
function callingList(t, i) {
  const names = t.calls.slice(i + 1).map((c) => st(c.code).name);
  return names.join(', ') + ', and on to ' + t.destination;
}
function startApproach(x, arr) {
  const tr = makeTrain(G.route.train); P.train = tr; tr.group.position.z = TRACK1;
  P.stopX = -(3 * 20 + 5); P.arr = arr; P.phase = 'approach'; P.scene.add(tr.group); setDoors(tr, 0);
  tr.group.position.x = P.stopX + 90;
  note(`The ${fmt(x.t.calls[x.i].dep)} to ${x.t.destination} is arriving.`);
}
function boardAll() {
  const doorsW = P.train.doors.map((d) => d.x + P.train.group.position.x).filter((x) => Math.abs(x) < 20);
  // in a crush not everyone fits: the ones furthest from the doors give up
  const c = crowd(), fits = c > 1.15 ? Math.max(8, Math.round(P.ants.length * (1.7 - c * 0.45))) : P.ants.length;
  const byDist = [...P.ants].sort((a, b) => a.group.position.z - b.group.position.z);
  const left = new Set(byDist.slice(fits));
  if (c > 0.8 && P.ants.length) bubble(byDist[0], pick(['Let them off first!', 'Mind the gap!', 'Excuse me, coming through!']), 2.5);
  if (left.size) { const a = pick([...left]); setTimeout(() => a.group.parent && bubble(a, pick(['No chance. I’ll wait for the next one.', 'It’s RAMMED in there!', 'Is there any room?!']), 3), 700); note(`The train is so full that ${left.size === 1 ? 'one ant is' : left.size + ' ants are'} left on the platform.`, 'fun'); }
  for (const a of P.ants) {
    if (left.has(a)) { a.setUmbrella(false); a.yaw = rnd(-0.5, 0.5); continue; }
    const dx = doorsW.reduce((b, x) => (Math.abs(x - a.group.position.x) < Math.abs(b - a.group.position.x) ? x : b), doorsW[0]);
    a.setUmbrella(false);
    setTimeout(() => walk(a, [[dx + rnd(-0.3, 0.3), -0.7], [dx, -2.2]], (b) => { b.group.visible = false; }), rnd(200, 1600));
  }
  P.main.setUmbrella(false);
  setTimeout(() => walk(P.main, [[0, -0.7], [0, -2.2]], () => { P.main.group.visible = false; boardMain(); }), 900);
}
function boardMain() {
  const x = P.svc; G.stats.trains.push({ dep: x.t.calls[x.i].dep, from: P.code, dest: x.t.destination, delay: x.s.delay });
  const depart = Math.max(x.t.calls[x.i].dep + x.s.delay, G.clock + 30);
  fade(() => { G.mode = 'ride'; enterRide(x.t, x.i, depart); });
}
function startExpress() {
  const tr = makeTrain({ cars: 8, livery: { body: '#e6e7ea', lower: '#4b4f58', stripe: '#7a7f8a', accent: '#c9ccd2', window: '#1a1f28', doorEdge: '#4b4f58', cab: '#3b3f48' } }, { label: null });
  tr.group.position.set(-200, 0, TRACK2); P.scene.add(tr.group); P.express = { tr, x: -200 };
  announce(`The train now approaching platform 2 does not stop here. Please stand well back from the platform edge.`, 'warn');
}
function updateExpress(dt) {
  const e = P.express; e.x += 42 * dt; e.tr.group.position.x = e.x;
  const near = e.x > -170 && e.x < 20;
  for (const a of P.ants) { a.P.ant.forEach((s) => (s.rotation.z += near ? (Math.random() - 0.5) * 0.06 : 0)); }
  if (near && !e.gust && e.x > -150) { e.gust = true; const a = pick(P.ants); if (a) bubble(a, pick(['Whoa!', 'My antennae!', 'Hold on to your hat!'])); }
  if (e.x > 120) { P.scene.remove(e.tr.group); P.express = null; }
}

// Arriving at a platform off a train (destination or a failed train).
function startAlight({ final, failed }) {
  const tr = makeTrain(G.route.train); P.train = tr; tr.group.position.set(-(3 * 20 + 5), 0, TRACK1); P.scene.add(tr.group); setDoors(tr, 1);
  P.phase = 'alight'; P.final = final; P.failed = failed; P.alightT = 0;
  if (failed) G.backlog = (G.backlog || 0) + 1.5; // a whole trainload now wants the next train
  P.main.group.position.set(0, 0, -2.1); P.main.yaw = 0; P.main.setHold(failed ? null : 'coffee');
  walk(P.main, [[0, -0.6], [0.6, 1.4]], () => { P.main.yaw = 0.2; if (final) { P.main.hop = true; setTimeout(() => (P.main.hop = false), 1600); } });
  // passengers getting off: on a failed train everyone gets off and waits
  const doors = tr.doors.map((d) => d.x - 65).filter((x) => Math.abs(x) < 16);
  const n = failed ? 14 : 8;
  for (let i = 0; i < n; i++) {
    const a = crowdAnt(); const dx = pick(doors); a.group.position.set(dx, 0, -2.1); a.group.visible = false; P.scene.add(a.group); P.ants.push(a);
    setTimeout(() => { a.group.visible = true; walk(a, failed ? [[dx, -0.6], [dx + rnd(-3, 3), rnd(0.4, 3.2)]] : [[dx, -0.6], [dx + rnd(-2, 2), rnd(0.5, 3)], [Math.sign(dx || 1) * 22, rnd(0.5, 3)]], (b) => { if (failed) { b.yaw = rnd(-1, 1); if (Math.random() < 0.4) bubble(b, pick(['Typical.', 'Not again!', 'Every week...', 'I’ll be late for my meeting', 'Shall we get a coffee?'])); } else { b.group.visible = false; } }); }, rnd(300, 2600));
  }
  if (!failed) for (const a of P.ants.slice(0, -n)) a.group.visible = false;
}
function updateAlight(dt) {
  P.alightT += dt;
  if (P.phase === 'alight' && P.alightT > 5.5) { P.phase = 'leaving'; P.leaveT = 0; setDoors(P.train, 0); if (P.failed) announce('The train at platform 1 is not in service. Please do not board this train.', 'warn'); }
  if (P.phase === 'leaving') {
    P.leaveT += dt; P.train.group.position.x = -65 - 0.9 * P.leaveT * P.leaveT;
    if (P.train.group.position.x < -65 - P.train.length - 30) {
      P.scene.remove(P.train.group); P.train = null;
      if (P.final) { P.phase = 'done'; showSummary(); }
      else { P.phase = 'wait'; P.svc = null; P.called = false; P.expressAt = -1; P.boardFrom = G.clock + 60; P.excludeId = P.opts.alight.trainId; }
    }
  }
}

// ---------- ride mode ----------
let R = null;
const ride = { scene: null, camera: null, sky: null, interior: null, outside: null, weather: null, ambient: null };
function buildRideScene() {
  const scene = new THREE.Scene(); const sky = makeSky(scene);
  const ambient = new THREE.AmbientLight('#ffffff', 0.55); scene.add(ambient);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 900); camera.userData.fov = 40;
  camera.position.set(0, 1.6, 6.2); camera.lookAt(0, 1.25, -1.5);
  const interior = buildInterior(scene, G.route.train);
  const outside = new Outside(scene, camera, zoneAt);
  const weather = makeWeather(scene, { x0: -30, x1: 30, y0: -1.5, y1: 10, z0: -26, z1: -2.2 });
  const bag = mesh('box', '#2b2f5e', 0.34, 0.3, 0.2, 0, 0.6, SEAT_AISLE); scene.add(bag);
  Object.assign(ride, { scene, camera, sky, interior, outside, weather, ambient, bag });
}
function enterRide(train, idx, departAt) {
  clearBubbles();
  if (!ride.scene) buildRideScene();
  cams.clear(); cams.add(ride.camera); fitCam(ride.camera);
  const I = ride.interior;
  for (const s of I.seats) { if (s.ant) ride.scene.remove(s.ant.group); s.ant = null; s.reserved = false; }
  if (R) for (const a of R.standing) ride.scene.remove(a.group);
  ride.outside.reset(); ride.outside.opts.snowy = G.weather === 'snow';
  const to = ci(train, G.journey.to);
  R = { train, idx, startIdx: idx, doorDir: 1, to, phase: 'dwell', D: posM(train.calls[idx].code), V: 0, v: 0, dwellUntil: departAt, doorK: 1, standing: [], walkers: [], plats: [], events: rollRideEvents(train, idx, to), flavour: [], t: 0 };
  // main ant takes a backward-facing window seat in the middle of the view
  const seat = I.seats.reduce((b, s) => (s.z === SEAT_WIN && s.face > 0 && Math.abs(s.x) < Math.abs(b.x) ? s : b), { x: 99 });
  const main = makeMain(); main.setHold(null); R.main = main; R.mainSeat = seat;
  // keep the aisle seats in front of the main ant clear so you can see it
  const aisle = I.seats.find((s) => s.row === seat.row && s.z === SEAT_AISLE); aisle.reserved = true; R.bagSeat = aisle;
  for (const s of I.seats) if (s.z === SEAT_AISLE && Math.abs(s.x - seat.x) < 0.8) s.reserved = true;
  ride.bag.visible = false;
  main.group.position.set(DOOR_X, 0, WALL_Z + 0.2); ride.scene.add(main.group);
  walk(main, [[DOOR_X, -0.1], [seat.x - seat.face * 0.1, -0.1], [seat.x, seat.z]], () => { sitAnt(main, seat); youMarker(main); }, 'stand');
  seat.ant = main;
  // passengers already on board
  const c = crowd(), occ = clamp(0.08 + c * 0.6 + (idx > 2 ? 0.1 : 0), 0.06, 0.97);
  for (const s of I.seats) if (!s.ant && !s.reserved && Math.random() < occ) { const a = crowdAnt(); ride.scene.add(a.group); sitAnt(a, s); s.ant = a; if (Math.random() < 0.15) a.sleep = true; }
  // and standing, when it's busy
  const standers = c > 0.8 ? Math.min(MAX_STAND - 4, Math.round((c - 0.8) * 16 + rnd(0, 2))) : 0;
  for (let k = 0; k < standers; k++) { const a = crowdAnt(); const [x, z] = standSpot(); a.spot = [x, z]; a.group.position.set(x, 0, z); a.yaw = rnd(-0.8, 0.8); a.group.rotation.y = a.yaw; ride.scene.add(a.group); R.standing.push(a); }
  G.stats.maxStand = Math.max(G.stats.maxStand || 0, R.standing.length); R.toldBusy = standers > 4;
  note(c < 0.35 ? 'Plenty of seats. Pick any one you like.' : c < 0.8 ? 'A fair few people on board, but you get a seat.' : c < 1.2 ? 'It’s rush hour: the train is busy and ants are standing.' : G.backlog > 0 ? 'After the earlier disruption this train is absolutely rammed.' : 'Rush-hour crush. Sardines would ask for more room.', 'fun');
  stationStop(idx, true);
  setInteriorDoors(I, 1);
  setWeatherFx();
  drawPIS('This is', st(train.calls[idx].code).name);
  ui.board.hidden = true;
}
function sitAnt(a, s) {
  a.group.position.set(s.x + s.face * 0.03, 0, s.z); a.yaw = s.face > 0 ? Math.PI / 2 - 0.5 : -Math.PI / 2 + 0.5; a.group.rotation.y = a.yaw;
  a.pose = 'sit'; a.seat = s; a.path = null;
  if (a.sleep) { a.setHold(null); }
}
function rollRideEvents(train, from, to) {
  const L = LEVEL[G.level], ev = { seg: {}, breakdownAt: -1, illAt: -1 };
  for (let i = from; i < to; i++) {
    const len = posM(train.calls[i + 1].code) - posM(train.calls[i].code);
    const s = {};
    if (Math.random() < (len > 20000 ? 0.32 : 0.12) * L) s.signal = { f: rnd(0.3, 0.8), hold: 60 * rnd(1, 2.5 + 1.5 * L) };
    if (Math.random() < 0.07 * L && len > 3000) s.slow = { extra: 60 * rnd(1, 3.5) };
    ev.seg[i] = s;
  }
  const mids = []; for (let i = from + 1; i < to; i++) mids.push(i);
  if (!G.hadBreakdown && mids.length && Math.random() < 0.08 * L) ev.breakdownAt = pick(mids);
  if (mids.length && Math.random() < 0.05 * L) ev.illAt = pick(mids);
  // everyday moments, spread over the trip
  const c = crowd(), busy = c > 0.85 ? ['rucksack', 'armpit', 'suitcase'].sort(() => Math.random() - 0.5).slice(0, c > 1.2 ? 2 : 1) : c < 0.35 ? [pick(['feet', 'legroom'])] : [];
  const kinds = [...busy, ...['phone', 'snack', 'inspector', 'pigeon', 'nap', 'seat', 'sunbeam', 'weather'].filter((k) => !(c > 1.1 && ['seat', 'inspector', 'pigeon'].includes(k))).sort(() => Math.random() - 0.5)]
    .slice(0, 3 + (Math.random() < 0.5 ? 1 : 0)).sort(() => Math.random() - 0.5);
  ev.moments = kinds.map((k, n) => ({ k, at: (n + rnd(0.2, 0.8)) / kinds.length, done: false }));
  return ev;
}
const VMAX_MAIN = 44.7, VMAX_CORE = 22, ACC = 0.75;
function planMove(L, Tsched, core) {
  const vcap = core ? VMAX_CORE : VMAX_MAIN, Tmin = L / vcap + vcap / ACC;
  const T = Math.max(Tmin, Tsched);
  const disc = ACC * ACC * T * T - 4 * ACC * L;
  const vmax = disc > 0 ? (ACC * T - Math.sqrt(disc)) / 2 : Math.sqrt(ACC * L);
  return { L, T, vmax, ta: vmax / ACC };
}
function moveAt(m, tau) {
  const { L, T, vmax, ta } = m, a = ACC;
  if (tau <= 0) return [0, 0];
  if (tau >= T) return [L, 0];
  if (tau < ta) return [0.5 * a * tau * tau, a * tau];
  if (tau < T - ta) return [0.5 * a * ta * ta + vmax * (tau - ta), vmax];
  const r = T - tau; return [L - 0.5 * a * r * r, a * r];
}
function startSegment() {
  const i = R.idx, t = R.train, a = posM(t.calls[i].code), b = posM(t.calls[i + 1].code), core = st(t.calls[i + 1].code).style === 'underground' || st(t.calls[i].code).style === 'underground';
  const L = b - a, sched = t.calls[i + 1].arr - G.clock, ev = R.events.seg[i] || {};
  R.queue = [];
  if (ev.signal) { R.queue.push({ L: L * ev.signal.f, frac: ev.signal.f, stop: 'signal', hold: ev.signal.hold }); R.queue.push({ L: L * (1 - ev.signal.f), stop: 'station' }); }
  else R.queue.push({ L, frac: 1, stop: 'station' });
  if (ev.slow) R.queue[0].extra = ev.slow.extra;
  R.segStart = a; R.segL = L; R.core = core; R.schedArr = t.calls[i + 1].arr; R.nominal = t.calls[i + 1].arr - t.calls[i].dep;
  nextMove();
  if (ev.slow) announce(pick([`We are running at reduced speed because of ${G.weather === 'snow' ? 'snow and ice' : G.weather === 'rain' ? 'heavy rain' : [9, 10].includes(G.date.getMonth()) ? 'leaves on the line' : 'a temporary speed restriction'} ahead.`, 'Due to a speed restriction we will be travelling slowly for the next few minutes.']), 'warn');
}
function nextMove() {
  const q = R.queue.shift(); if (!q) return;
  // run to time, but a late train only claws back about a tenth of the booked running time
  const remain = R.schedArr - G.clock, floor = 0.9 * R.nominal * (q.L / R.segL);
  const Ts = Math.max(floor, q.stop === 'signal' ? remain * q.frac : remain) + (q.extra || 0);
  R.move = { ...planMove(q.L, Ts, R.core), t0: G.clock, D0: R.D, stop: q.stop, hold: q.hold };
  R.phase = 'run'; R.braking = false;
}
function stationStop(idx, initial) {
  // platform outside the windows, centred on the window view when the train stops here
  const code = R.train.calls[idx].code, s = { ...st(code), code };
  const plat = stationOutside(s, G.weather === 'snow');
  const c = initial ? -R.V : -(R.Vb + (R.move.L - R.move.db));
  R.plat = ride.outside.addSpecial(plat.group, c, plat.len);
  // people waiting on the platform
  const n = clamp(Math.round((3 + crowd() * 7) * (code === 'FPK' || code === 'STP' ? 1.5 : 1) * rnd(0.6, 1.3)), 2, 18);
  R.plats = [];
  for (let k = 0; k < n; k++) { const a = crowdAnt(); a.group.position.set(rnd(-14, 12), 0, rnd(-2.7, -5)); a.yaw = rnd(-1, 1); a.group.rotation.y = a.yaw; plat.group.add(a.group); R.plats.push(a); if (G.weather === 'rain' && s.style !== 'underground') a.setUmbrella(true); }
  R.platGroup = plat.group;
}
function arriveStation() {
  R.idx++; R.phase = 'dwell'; R.v = 0; R.doorK = 0; R.doorDir = 1; R.dwellT = 0; R.shouted = false; R.dashed = false;
  const c = R.train.calls[R.idx], s = st(c.code), last = R.idx === R.to;
  drawPIS('This is', s.name);
  const late = G.clock - c.arr;
  R.dwellUntil = Math.max(c.dep, G.clock + 40);
  if (last) { G.stats.actualArr = G.clock; announce(`This is ${s.name}. This train is for ${R.train.destination}. Please mind the gap between the train and the platform.`); R.dwellUntil = Infinity; setTimeout(() => leaveTrain(true), 2500); return; }
  announce(`This is ${s.name}. This train is for ${R.train.destination}.${late > 150 ? ` We are sorry this train is running ${mins(late)} minutes late.` : ''}`);
  if (R.events.illAt === R.idx) { R.dwellUntil += 60 * rnd(2.5, 5); setTimeout(() => announce('We are being held here while staff help a passenger who has been taken ill. Thank you for your patience.', 'warn'), 4000); }
  if (R.events.breakdownAt === R.idx) {
    G.hadBreakdown = true; R.dwellUntil = Infinity;
    setTimeout(() => announce(`Due to a fault with this train, it will terminate here at ${s.name}. Please take all your belongings and leave the train. We are sorry for the disruption to your journey.`, 'bad'), 3000);
    setTimeout(() => { if (R && R.phase === 'dwell') leaveTrain(false); }, 9000);
  }
}
function leaveTrain(final) {
  if (!R || R.leaving) return; R.leaving = true;
  const m = R.main; m.seat && (m.seat.ant = null); m.pose = 'stand'; m.seat = null;
  m.setHold('coffee'); ride.bag.visible = false; addWalker(m);
  walk(m, [[R.mainSeat.x, -0.1], [DOOR_X, -0.1], [DOOR_X, WALL_Z - 0.4]], () => {
    const code = R.train.calls[R.idx].code;
    if (!final) G.journey.failedAt = code;
    G.journey.lastOffAt = G.clock;
    fade(() => { G.mode = 'platform'; enterPlatform(code, { alight: { final, failed: !final, trainId: R.train.id } }); R = null; });
  });
  if (!final) for (const s of ride.interior.seats) if (s.ant && s.ant !== m) { const a = s.ant; s.ant = null; standUp(a, () => walkOut(a)); }
}
const addWalker = (a) => { if (R && !R.walkers.includes(a)) R.walkers.push(a); };
function standUp(a, then) { addWalker(a); a.pose = 'stand'; const s = a.seat; a.seat = null; a.group.position.x = s.x; walk(a, [[s.x, -0.1]], then); }
function walkOut(a) { walk(a, [[DOOR_X + rnd(-0.3, 0.3), -0.1], [DOOR_X, WALL_Z - 0.5]], () => { ride.scene.remove(a.group); }); addWalker(a); }
function dwellExchange() {
  // some get off, people on the platform get on
  const code = R.train.calls[R.idx].code, inLondon = ['FPK', 'STP', 'ZFD', 'CTK'].includes(code), morning = G.clock % 86400 < 12 * 3600;
  const offP = inLondon ? (morning ? 0.45 : 0.2) : 0.12;
  const seated = ride.interior.seats.filter((s) => s.ant && s.ant !== R.main);
  for (const s of seated) if (Math.random() < offP) { const a = s.ant; s.ant = null; setTimeout(() => standUp(a, () => walkOut(a)), rnd(0, 2500)); }
  const wasPacked = R.standing.length > 6;
  let excused = false;
  for (let i = R.standing.length - 1; i >= 0; i--) if (Math.random() < offP * 1.5) {
    const a = R.standing.splice(i, 1)[0]; walkOut(a);
    if (wasPacked && !excused) { excused = true; bubble(a, pick(['Excuse me, this is my stop!', 'Sorry! Sorry! Sorry!', 'Coming through!']), 2.5); }
  }
  // platform ants near the door walk on, as many as will fit
  const doorLocal = DOOR_X - R.plat.obj.position.x;
  const want = Math.round(2 + crowd() * 7 + (inLondon && !morning ? 4 : 0));
  const room = Math.max(0, MAX_STAND - R.standing.length) + ride.interior.seats.filter((s) => !s.ant && !s.reserved).length;
  const near = R.plats.filter((a) => Math.abs(a.group.position.x - doorLocal) < 16);
  const boarders = near.slice(0, Math.min(want, room));
  if (want > room && near.length > boarders.length) { const a = near[boarders.length]; setTimeout(() => a.group.parent && bubble(a, pick(['I’ll wait for the next one...', 'Not a hope.', 'Is the next one cancelled too?']), 3), 2500); }
  boarders.forEach((a, k) => {
    a.setUmbrella(false);
    setTimeout(() => walk(a, [[doorLocal + rnd(-0.3, 0.3), -2.3], [doorLocal, -1.9]], () => { a.group.parent && a.group.parent.remove(a.group); boardInside(); }), 400 + k * 700);
  });
}
function boardInside() {
  if (!R) return;
  const a = crowdAnt(); a.group.position.set(DOOR_X, 0, WALL_Z + 0.1); ride.scene.add(a.group);
  let free = ride.interior.seats.filter((s) => !s.ant && !s.reserved && Math.abs(s.x) < 14);
  if (!free.length && R.standing.length >= MAX_STAND) free = ride.interior.seats.filter((s) => !s.ant && s.reserved && s !== R.bagSeat);
  if (free.length) {
    const s = pick(free); s.ant = a;
    walk(a, [[DOOR_X, -0.1], [s.x - s.face * 0.05, -0.1], [s.x, s.z]], () => sitAnt(a, s));
  } else {
    const spot = standSpot(); a.spot = spot;
    walk(a, [[DOOR_X, -0.1], spot], () => { a.yaw = rnd(-0.6, 0.6); }); R.standing.push(a);
    G.stats.maxStand = Math.max(G.stats.maxStand || 0, R.standing.length);
    if (!R.toldBusy && R.standing.length > 4) { R.toldBusy = true; note('It’s standing room only now.'); }
    // the classic: someone squeezing on at the door shouts at everyone further in
    if (!R.shouted && R.standing.length >= 5) {
      R.shouted = true; bubble(a, pick(MOVE_DOWN), 3);
      setTimeout(() => {
        if (!R) return;
        const far = R.standing.filter((b) => b !== a && Math.abs(b.group.position.x - DOOR_X) > 3);
        if (far.length) bubble(pick(far), pick(MOVE_REPLY), 3);
        if (R.standing.length > 12 && Math.random() < 0.5) announce('Customers boarding, please move right down inside the carriage and use all the available space. Please do not obstruct the doors.', 'warn');
      }, 2600);
    }
  }
}
// A free spot to stand: in the aisle or crammed into the door area, never right in front of your ant.
function standSpot() {
  for (let k = 0; k < 20; k++) {
    const door = Math.random() < 0.3;
    const x = door ? DOOR_X + rnd(-0.85, 0.85) : rnd(-8, 8), z = door ? rnd(-0.9, 0.5) : rnd(-0.15, 0.55);
    if (!door && Math.abs(x - DOOR_X) < 1 && z < 0.1) continue; // keep the doorway itself clear
    if (Math.abs(x - R.mainSeat.x) < 0.9) continue;
    if (R.standing.some((b) => b.spot && Math.hypot(b.spot[0] - x, b.spot[1] - z) < 0.5)) continue;
    return [x, z];
  }
  return [pick([rnd(-8, -1.2), rnd(1.2, 8)]), rnd(-0.15, 0.55)];
}
// When the doors start closing on a packed train, somebody always tries to dive in.
function lastMinuteDash() {
  if (!R || R.dashed || R.standing.length < 7 || R.standing.length >= MAX_STAND + 2 || R.idx === R.startIdx) return;
  R.dashed = true;
  const a = crowdAnt(); a.speed = (a.speed || 1.5) * 1.8; a.group.position.set(DOOR_X, 0, WALL_Z - 0.3); ride.scene.add(a.group);
  const spot = [DOOR_X + rnd(-0.6, 0.6), rnd(-1.0, -0.6)]; a.spot = spot; R.standing.push(a);
  bubble(a, pick(['Hold the doors!', 'Wait! I can fit!', 'Breathe in, everyone!']), 2.5);
  walk(a, [spot], () => { a.yaw = Math.PI; });
  setTimeout(() => { if (!R) return; const b = R.standing.find((x) => x !== a && Math.abs(x.group.position.x - DOOR_X) < 2) || pick(R.standing.filter((x) => x !== a)); if (b) bubble(b, pick(['Oof! My coffee!', 'You did NOT fit.', 'There’s another one in four minutes, you know!']), 3); }, 2200);
}
function updateRide(dt, dts) {
  R.t += dt;
  const capMult = Math.min(G.paused ? 0 : effMult(), 3);
  G.key = false; G.lock = !!R.leaving;
  if (R.phase === 'dwell') {
    G.key = true;
    R.dwellT = (R.dwellT || 0) + dt;
    if (R.doorDir === 1) { R.doorK = Math.min(1, R.doorK + dt / 1.2); setInteriorDoors(ride.interior, R.doorK); if (R.doorK >= 1 && !R.exchanged) { R.exchanged = true; if (R.idx !== R.startIdx) dwellExchange(); } }
    if (G.clock >= R.dwellUntil && !R.leaving) {
      if (R.doorDir === 1) lastMinuteDash();
      R.doorDir = -1; R.doorK = Math.max(0, R.doorK - dt / 1.2); setInteriorDoors(ride.interior, R.doorK);
      if (R.doorK <= 0) { R.exchanged = false; R.doorDir = 1; G.clock = Math.max(G.clock, R.dwellUntil); const nx = R.train.calls[R.idx + 1]; drawPIS('Next stop', st(nx.code).name); startSegment(); }
      else G.clock = Math.min(G.clock, R.dwellUntil + 2);
    }
  } else if (R.phase === 'run') {
    const m = R.move, tau = G.clock - m.t0, [d, v] = moveAt(m, tau);
    R.v = v;
    const brakingNow = tau >= m.T - m.ta && m.ta > 0;
    if (brakingNow && !R.braking) {
      R.braking = true; R.Vb = R.V; R.move.db = d;
      if (m.stop === 'station') { stationStop(R.idx + 1); }
      else { addSignal(-(R.Vb + (m.L - d)) - 5); }
    }
    if (R.braking) { R.V = R.Vb + (d - m.db); G.key = G.key || (m.T - tau < 40); }
    else R.V += v * dt * capMult;
    R.D = m.D0 + d;
    if (tau >= m.T) {
      R.D = m.D0 + m.L;
      if (m.stop === 'signal') { R.phase = 'hold'; R.holdUntil = G.clock + m.hold; announce(pick(['We are being held at a red signal. We should be on the move again shortly.', 'Sorry for the delay, we are waiting for a red signal to clear. This is due to a train in front of us.', 'We’ve stopped at a red signal. I’ll let you know as soon as I have more information.']), 'warn'); }
      else arriveStation();
    }
  } else if (R.phase === 'hold') {
    if (G.clock >= R.holdUntil) { if (R.signal) setSignal(R.signal, true); nextMove(); }
  }
  // scenery, weather and passengers
  ride.outside.update(R.D, R.V);
  const zone = zoneAt(R.D / 1000), atUnder = R.phase === 'dwell' && st(R.train.calls[R.idx].code).style === 'underground';
  const inTunnel = zone.type === 'tunnel' || atUnder;
  if (zone.label !== R.zoneLabel && (!zone.label || (zone.type !== 'town' || !R.train.calls.some((c) => st(c.code).name.startsWith(zone.label))))) { R.zoneLabel = zone.label; if (zone.label && R.phase === 'run') note(zone.type === 'tunnel' ? `Into ${zone.label}.` : zone.type === 'viaduct' ? `Crossing ${zone.label}.` : `Passing ${zone.label}.`); }
  if (inTunnel !== R.inTunnel) { R.inTunnel = inTunnel; setWeatherFx(); if (inTunnel && Math.random() < 0.3 && R.phase === 'run') note('Wi-Fi signal lost. Again.'); }
  ride.weather.update(dt, Math.min(40, R.v * capMult * 0.25));
  for (const s of ride.interior.seats) if (s.ant) stepAnt(s.ant, dt);
  for (const a of R.standing) stepAnt(a, dt);
  for (const a of R.walkers) stepAnt(a, dt);
  R.walkers = R.walkers.filter((a) => a.group.parent);
  for (const a of R.plats) if (a.group.parent) stepAnt(a, dt);
  for (const s of ride.interior.seats) if (s.ant && s.ant.sleep) { s.ant.P.eyes.forEach((e) => (e.scale.y = 0.15)); s.ant.P.head.rotation.z = 0.25; }
  if (R.extra) for (const e of R.extra) e(dt);
  // gentle sway of the camera while moving
  if (!reduceMotion.matches) { const k = Math.min(1, R.v / 30); ride.camera.position.y = 1.6 + Math.sin(R.t * 7.3) * 0.006 * k; ride.camera.rotation.z = Math.sin(R.t * 1.1) * 0.002 * k; }
  runMoments();
}
function addSignal(c) {
  const g = new THREE.Group();
  g.add(mesh('box', '#2b2b2b', 0.15, 4.2, 0.15, 0, 0.8, 0)); g.add(mesh('box', '#111', 0.5, 1.1, 0.3, 0, 3.2, 0.1));
  const red = mesh('sphere', '#ff2a2a', 0.13, 0.13, 0.05, 0, 3.45, 0.27, { glow: true }), green = mesh('sphere', '#1d3a22', 0.13, 0.13, 0.05, 0, 2.95, 0.27);
  g.add(red, green); g.position.z = -3.0;
  R.signal = { red, green }; ride.outside.addSpecial(g, c, 2);
}
function setSignal(s, go) { if (go) { s.red.material = mat('#3a1515'); s.green.material = mat('#2cff6a', { glow: true }); } }
function drawPIS(a, b) { for (const s of ride.interior.pis) s.userData.tex.userData.draw([{ text: a, font: '500 34px system-ui, sans-serif', color: '#ffcf70' }, { text: b, font: '700 46px system-ui, sans-serif' }]); }
function progress() { const a = posM(G.journey.from), b = posM(G.journey.to); return clamp((R ? R.D - a : 0) / (b - a), 0, 1); }

// Small everyday moments on the train
function runMoments() {
  if (!R || R.leaving) return;
  const p = progress();
  for (const m of R.events.moments) {
    if (m.done || p < m.at || R.phase === 'hold') continue;
    m.done = true; moment(m.k);
  }
}
function randomSeated() { const s = ride.interior.seats.filter((s) => s.ant && s.ant !== R.main && Math.abs(s.x) < 6); return s.length ? pick(s).ant : null; }
function moment(k) {
  const main = R.main;
  if (k === 'phone') { const a = randomSeated(); if (!a) return; a.setHold('phone'); a.P.arms[1].rotation.z = -1; const lines = ['HELLO? I’M ON THE TRAIN!', 'No, the TRAIN. T-R-A-I-N.', 'We’re just leaving ' + st(R.train.calls[R.idx].code).name + '...', 'You’re breaking up!']; lines.forEach((l, i) => setTimeout(() => R && bubble(a, l, 3), i * 3200)); setTimeout(() => R && bubble(main, '...', 2), 13000); note('Someone is having a very loud phone call.', 'fun'); }
  if (k === 'snack') { const a = randomSeated(); if (!a) return; a.setHold('paper'); bubble(a, 'Mmm, egg sandwich', 3); setTimeout(() => { if (!R) return; bubble(main, 'What is that smell?!', 3); }, 2500); note('An egg sandwich has been opened. The whole carriage knows.', 'fun'); }
  if (k === 'nap') { main.sleep = true; note('Your ant has dozed off...', 'fun'); bubble(main, 'Zzz', 4); setTimeout(() => { if (!R) return; main.sleep = false; main.P.head.rotation.z = 0; bubble(main, 'Wha—? Where are we?!', 3); }, 9000); }
  if (k === 'sunbeam') { const { day } = daylight(G.clock); if (day > 0.5 && G.weather === 'sunny') note('Low winter sun streams through the windows.', 'fun'); else note('Someone has put their bag on the seat next to them. Bold.', 'fun'); }
  if (k === 'weather') changeWeather();
  // busy-train moments
  if (k === 'rucksack') {
    const a = crowdAnt({ backpack: pick(['#3c6e47', '#b5452f', '#e0a000']) }); a.group.position.set(DOOR_X, 0, -0.1); ride.scene.add(a.group); R.standing.push(a);
    const spot = [R.mainSeat.x + 1.0, 0.05]; a.spot = spot;
    walk(a, [spot], () => {
      a.yaw = Math.PI / 2; bubble(main, 'Your rucksack is in my face!', 3);
      setTimeout(() => R && bubble(a, pick(['Sorry, nowhere to put it!', 'What rucksack?', 'Sorry! Sorry!']), 3), 2600);
    });
    note('A rucksack has parked itself right next to your face.', 'fun');
  }
  if (k === 'armpit') {
    const a = R.standing.length ? pick(R.standing) : null; if (!a) return;
    a.P.arms[1].rotation.z = -2.2; bubble(a, 'Sorry, just grabbing the rail...', 3);
    setTimeout(() => R && bubble(main, 'Personal space, anyone?', 3), 2800);
    setTimeout(() => { a.P.arms[1].rotation.z = 0; }, 8000);
    note('You are now very familiar with a stranger’s armpit.', 'fun');
  }
  if (k === 'suitcase') {
    const a = crowdAnt({ hold: 'case' }); a.group.position.set(DOOR_X, 0, -0.1); ride.scene.add(a.group); R.standing.push(a);
    const spot = standSpot(); a.spot = spot;
    walk(a, [spot], () => {
      a.yaw = 0; bubble(a, 'Excuse me, is this the train to Gatwick?', 3);
      setTimeout(() => { if (!R) return; const b = pick(R.standing.filter((x) => x !== a)); if (b) bubble(b, 'It is! Good luck with that suitcase.', 3); }, 2800);
    });
    note('Someone has brought a giant suitcase onto a rush-hour train.', 'fun');
  }
  // quiet-train moments
  if (k === 'feet') {
    const a = randomSeated(); if (!a) return;
    bubble(a, '*puts feet up on the seat*', 3);
    setTimeout(() => R && bubble(main, 'Feet. Off. The. Seat.', 3), 2600);
    note('The train is so empty that someone has put their feet up.', 'fun');
  }
  if (k === 'legroom') { bubble(main, 'A whole bay to myself!', 3); note('A whole bay to yourself. Legs: stretched. Bag: on its own seat.', 'fun'); }
  if (k === 'seat') {
    if (!R.bagSeat || R.bagSeat.ant) return;
    const a = crowdAnt(); a.group.position.set(DOOR_X, 0, -0.1); ride.scene.add(a.group); R.walkers.push(a);
    walk(a, [[R.bagSeat.x - 0.4, 0.15]], () => {
      a.yaw = Math.PI * 0.9; bubble(a, 'Is anyone sitting here?', 3);
      setTimeout(() => { if (!R) return; bubble(main, 'No, go ahead!', 3); R.bagSeat.reserved = false; R.bagSeat.ant = a; R.walkers = R.walkers.filter((x) => x !== a); sitAnt(a, R.bagSeat); }, 2500);
    });
    note('Someone would like the seat next to you.', 'fun');
  }
  if (k === 'inspector') {
    const a = makeAnt({ hat: 'cap', cloth: '#2b2f5e', tie: '#d6007f', body: '#4a3a33' }); a.group.position.set(9, 0, 0.2); ride.scene.add(a.group); R.walkers.push(a);
    note('A ticket inspector is working through the train.', 'fun');
    walk(a, [[R.mainSeat.x + 0.8, 0.0]], () => {
      a.yaw = -Math.PI * 0.6; bubble(a, 'Tickets from Letchworth, please!'.replace('Letchworth', st(G.journey.from).name.split(' ')[0]), 3);
      setTimeout(() => { if (!R) return; main.setHold('phone'); bubble(main, 'Here you go!', 2.5); }, 2200);
      setTimeout(() => { if (!R) return; bubble(a, 'Thank you. Have a good day.', 2.5); main.setHold(null); walk(a, [[-16, 0.2]], () => ride.scene.remove(a.group)); }, 5200);
    });
  }
  if (k === 'pigeon') {
    const pg = new THREE.Group(); pg.add(mesh('sphere', '#8a8f9c', 0.2, 0.17, 0.26, 0, 0.2, 0), mesh('sphere', '#6b7080', 0.11, 0.11, 0.11, 0, 0.38, 0.17), mesh('cone', '#e3a33a', 0.03, 0.08, 0.03, 0, 0.37, 0.29).rotateX(Math.PI / 2), mesh('sphere', '#5a8a70', 0.12, 0.05, 0.1, 0, 0.3, 0.1));
    pg.position.set(DOOR_X, 0, -0.2); ride.scene.add(pg);
    let t = 0; const f = (dt) => { t += dt; pg.position.x = DOOR_X + Math.sin(t * 0.6) * 5 + 4; pg.position.y = Math.abs(Math.sin(t * 6)) * 0.15 + (Math.sin(t * 0.9) > 0.85 ? 1.2 : 0); pg.rotation.y = Math.cos(t * 0.6) > 0 ? Math.PI / 2 : -Math.PI / 2; if (t > 25) { ride.scene.remove(pg); R.extra = R.extra.filter((x) => x !== f); } };
    (R.extra ||= []).push(f); note('A pigeon has boarded the train. It does not have a ticket.', 'fun');
    setTimeout(() => { if (!R) return; const a = randomSeated(); if (a) { a.hop = true; bubble(a, 'Eek!', 2); setTimeout(() => (a.hop = false), 1500); } }, 2000);
  }
}
function changeWeather() {
  const next = G.weather === 'rain' ? pick(['cloudy', 'sunny']) : G.weather === 'snow' ? 'cloudy' : pick(['rain', 'rain', 'snow', 'fog']);
  G.weather = next; setWeatherFx();
  note({ rain: 'It has started to rain.', snow: 'It is starting to snow!', fog: 'Fog is rolling in.', cloudy: 'The weather is brightening up a little.', sunny: 'The sun has come out.' }[next], 'weather');
}
function setWeatherFx() {
  const w = G.weather, dens = reduceMotion.matches ? 0.35 : 1;
  if (G.mode === 'ride' && ride.weather) ride.weather.set(R && R.inTunnel ? 'none' : w, dens);
  if ((G.mode === 'platform' || G.mode === 'menu') && P) { P.weather.set(P.under ? 'none' : w, dens); for (const a of [...P.ants, P.main]) if (a.group.visible && P.phase !== 'board') a.setUmbrella(w === 'rain' && !P.under); }
}

// ---------- speed, HUD and loop ----------
const SPEEDS = [1, 2, 5, 10, 30, 60];
// Real-time animations (doors, boarding, getting off) run at no more than 1x; Slow down at stops caps the approach at 2x.
function effMult() { return G.lock ? 1 : G.autoSlow && G.key ? Math.min(G.mult, 2) : G.mult; }
function setSpeed(m) { G.mult = m; for (const b of document.querySelectorAll('[data-speed]')) b.setAttribute('aria-pressed', String(+b.dataset.speed === m)); }
function setPaused(p) { G.paused = p; ui.pause.setAttribute('aria-pressed', String(p)); ui.pause.textContent = p ? 'Resume' : 'Pause'; }
function skip() {
  if (G.mode === 'platform' && P && P.phase === 'wait') { const x = currentService(); if (x) G.clock = Math.max(G.clock, trainArrives(x) - P.approachT - 4); }
  else if (G.mode === 'ride' && R) {
    if (R.phase === 'run' && !R.braking) G.clock = Math.max(G.clock, R.move.t0 + R.move.T - R.move.ta - 4);
    else if (R.phase === 'hold') G.clock = Math.max(G.clock, R.holdUntil - 3);
  }
}
let lastStrip = '';
function updateHUD() {
  ui.clock.textContent = fmt(G.clock, true);
  if (!G.journey) return;
  const J = G.journey;
  let status = '';
  if (G.mode === 'platform' && P) {
    const x = P.svc;
    if (P.phase === 'done') status = `Arrived at ${st(P.code).name}`;
    else if (P.phase === 'alight' || P.phase === 'leaving') status = P.failed ? `Off the failed train at ${st(P.code).name}` : `Arrived at ${st(P.code).name}`;
    else if (x) { const arr = trainArrives(x), w = arr - G.clock; status = w > 0 ? `Waiting at ${st(P.code).name} · train in ${w > 90 ? mins(w) + ' min' : Math.ceil(w) + ' s'}` : 'Train arriving'; }
    updateBoard();
  } else if (G.mode === 'ride' && R) {
    const c = R.train.calls, nxt = c[Math.min(R.idx + 1, R.to)], late = expectedArrival() - G.journey.plannedArr;
    status = R.phase === 'dwell' ? `At ${st(c[R.idx].code).name}` : R.phase === 'hold' ? 'Held at a red signal' : `${Math.round(R.v * 2.237)} mph · next stop ${st(nxt.code).name}`;
    status += late > 90 ? ` · ${mins(late)} min late` : ' · on time';
  }
  if (ui.status.textContent !== status) ui.status.textContent = status;
  // journey strip
  const here = G.mode === 'ride' && R ? R.D : P ? posM(P.code) : posM(J.from);
  const codes = J.train.calls.slice(ci(J.train, J.from), ci(J.train, J.to) + 1).map((c) => posM(c.code));
  let f = 0; for (let k = 0; k < codes.length - 1; k++) if (here >= codes[k]) f = k + clamp((here - codes[k]) / (codes[k + 1] - codes[k]), 0, 1);
  const left = (f / (codes.length - 1) * 100).toFixed(2) + '%';
  if (left !== lastStrip) { lastStrip = left; const marker = ui.strip.querySelector('.strip-train'); if (marker) marker.style.left = left; }
}
function expectedArrival() {
  if (!R) return G.clock;
  const c = R.train.calls[R.to];
  const remainKm = (posM(c.code) - R.D) / 1000;
  return Math.max(c.arr, G.clock + remainKm * 1000 / 30 + (R.phase === 'hold' ? R.holdUntil - G.clock : 0));
}
function buildStrip() {
  const J = G.journey, t = J.train, a = posM(J.from), b = posM(J.to);
  ui.strip.innerHTML = '<div class="strip-line"></div>';
  for (let i = ci(t, J.from); i <= ci(t, J.to); i++) {
    const c = t.calls[i], el = document.createElement('div'); el.className = 'strip-stop';
    el.style.left = ((i - ci(t, J.from)) / (ci(t, J.to) - ci(t, J.from)) * 100).toFixed(2) + '%';
    el.innerHTML = `<span class="dot"></span><span class="lbl">${st(c.code).name.replace('St Pancras International', 'St Pancras').replace('Letchworth Garden City', 'Letchworth')}</span>`;
    ui.strip.append(el);
  }
  const m = document.createElement('div'); m.className = 'strip-train'; m.setAttribute('aria-hidden', 'true'); ui.strip.append(m); lastStrip = '';
}
let boardKey = '';
function updateBoard() {
  if (!P || P.phase !== 'wait' && P.phase !== 'approach' && P.phase !== 'doors') { ui.board.hidden = true; return; }
  const list = upcoming(3).slice(0, 3), key = list.map((x) => x.t.id + x.s.delay + x.s.cancelled).join() + Math.floor(G.clock / 30);
  ui.board.hidden = false;
  if (key === boardKey) return; boardKey = key;
  const rows = list.map((x, n) => {
    const dep = x.t.calls[x.i].dep, exp = x.s.cancelled ? 'Cancelled' : x.s.delay ? 'Exp ' + fmt(dep + x.s.delay) : 'On time';
    return `<li class="${x.s.cancelled ? 'cx' : x.s.delay ? 'late' : ''}"><span>${['1st', '2nd', '3rd'][n]}</span><span>${fmt(dep)}</span><span>${x.t.destination}</span><span>${exp}</span></li>`;
  }).join('');
  const first = list.find((x) => !x.s.cancelled);
  ui.board.innerHTML = `<h2>${st(P.code).name}${P.station.platform ? ' · Platform ' + P.station.platform : ''}</h2><ol>${rows}</ol>` + (first ? `<p class="calling"><span>Calling at:</span> ${callingList(first.t, first.i)}</p>` : '');
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const m = G.paused ? 0 : effMult();
  let dts = dt * m;
  if (G.mode === 'platform' || G.mode === 'ride') G.clock += dts;
  let scene, cam, under = false, tunnel = false;
  if ((G.mode === 'platform' || G.mode === 'menu') && P) { updatePlatform(dt, dts); scene = P.scene; cam = P.camera; under = P.under; }
  else if (G.mode === 'ride' && R) { updateRide(dt, dts); scene = ride.scene; cam = ride.camera; tunnel = R.inTunnel; under = R.phase === 'dwell' && st(R.train.calls[R.idx].code).style === 'underground'; }
  else if (G.mode === 'ride' && P) { scene = P.scene; cam = P.camera; }
  if (scene) {
    const { day, twilight } = daylight(G.clock); setNight(1 - day);
    const sk = scene === ride.scene ? ride.sky : P.sky;
    applySky(scene, sk, { day, twilight, weather: G.weather, underground: under, tunnel, fogNear: scene === ride.scene ? 40 : 30 });
    if (scene === ride.scene) ride.ambient.intensity = tunnel || day < 0.4 ? 0.9 : 0.45;
    renderer.render(scene, cam);
    updateBubbles(dt, cam);
  }
  if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) ui.banner.hidden = true; }
  updateHUD();
  requestAnimationFrame(frame);
}

// ---------- menu, start, summary ----------
const form = $('menu-form');
function fillMenu() {
  const r = G.route;
  $('route').innerHTML = ROUTES.map((x, i) => `<option value="${i}">${x.name}</option>`).join('');
  $('from').innerHTML = r.fromStations.map((c) => `<option value="${c}">${st(c).name}</option>`).join('');
  $('to').innerHTML = r.toStations.map((c) => `<option value="${c}">${st(c).name}</option>`).join('');
  $('timetable').textContent = r.timetableLabel;
  const now = new Date(), t = now.getHours() * 3600 + now.getMinutes() * 60;
  const start = t > 5 * 3600 && t < 21 * 3600 ? t : 7.75 * 3600;
  $('start').value = fmt(start);
  previewTrain();
}
function previewTrain() {
  const from = $('from').value, to = $('to').value, t = toSec($('start').value || '08:00');
  const [nx] = trainsFrom(from, to, t, 1);
  const out = $('next-train');
  if (!nx) { out.textContent = 'No trains found.'; return; }
  const a = nx.calls[ci(nx, from)], b = nx.calls[ci(nx, to)], tomorrow = a.dep >= 86400;
  out.innerHTML = `Next train: <strong>${fmt(a.dep)}</strong> to ${nx.destination}, arriving ${st(to).name} at <strong>${fmt(b.arr)}</strong>${tomorrow ? ' (tomorrow)' : ''} · ${mins(b.arr - a.dep)} min, ${ci(nx, to) - ci(nx, from) - 1} stops`;
}
function pickWeather() {
  const v = $('weather').value; if (v !== 'random') return v;
  const m = G.date.getMonth(), winter = m === 11 || m < 2;
  const bag = winter ? ['sunny', 'sunny', 'cloudy', 'cloudy', 'cloudy', 'rain', 'rain', 'rain', 'snow', 'fog'] : ['sunny', 'sunny', 'sunny', 'cloudy', 'cloudy', 'rain', 'rain', 'fog'];
  return pick(bag);
}
function startGame() {
  const from = $('from').value, to = $('to').value, start = toSec($('start').value || '08:00');
  const [train] = trainsFrom(from, to, start, 1); if (!train) return;
  G.level = form.elements.level.value; G.weather = pickWeather(); G.svc.clear(); G.hadBreakdown = false;
  G.clock = Math.min(start, train.calls[ci(train, from)].dep - 60);
  G.journey = { from, to, train, plannedArr: train.calls[ci(train, to)].arr, plannedDep: train.calls[ci(train, from)].dep };
  G.stats = { events: [], trains: [], cancelled: 0, actualArr: null, weather: G.weather, maxStand: 0 };
  // trains cancelled in the last 45 minutes have left their passengers on the platform
  G.backlog = 0;
  const gone = trainsFrom(from, to, G.clock - 45 * 60, 6).filter((t) => t.calls[ci(t, from)].dep < G.clock && svcFor(t).cancelled);
  for (const t of gone) { svcFor(t).announced = true; G.backlog++; }
  ui.log.innerHTML = ''; buildStrip(); setSpeed(G.mult); setPaused(false);
  ui.menu.hidden = true; ui.summary.hidden = true; ui.hud.hidden = false; ui.controls.hidden = false;
  fade(() => {
    G.mode = 'platform'; R = null; enterPlatform(from);
    note(`${fmt(G.clock)}: you arrive at ${st(from).name}. ${{ sunny: 'It’s a clear day.', cloudy: 'It’s grey and overcast.', rain: 'It’s raining. Umbrellas up!', snow: 'It’s snowing!', fog: 'It’s foggy.' }[G.weather]}`, 'weather');
    if (gone.length) { note(`The ${gone.map((t) => fmt(t.calls[ci(t, from)].dep)).join(' and the ')} ${gone.length > 1 ? 'were' : 'was'} cancelled, so the platform is packed.`, 'bad'); grumble(CANCEL_GRUMBLE, 2); }
    else if (rushLevel(G.clock) > 0.8) note('It’s rush hour. The platform is filling up fast.', 'info');
  });
  $('skip').focus();
}
function showSummary() {
  const J = G.journey, S = G.stats, late = S.actualArr - J.plannedArr;
  const stars = clamp(5 - Math.floor(Math.max(0, late) / 300) - S.cancelled - (J.failedAt ? 1 : 0), 1, 5);
  $('sum-title').textContent = `You made it to ${st(J.to).name}!`;
  $('sum-rows').innerHTML = [
    ['Planned train', `${fmt(J.plannedDep)} from ${st(J.from).name}`],
    ['Planned arrival', fmt(J.plannedArr)], ['Actual arrival', fmt(S.actualArr)],
    ['Delay', late > 60 ? `${mins(late)} min` : 'None, bang on time'],
    ['Trains taken', String(S.trains.length)], ['Weather', S.weather],
    ['Busiest carriage', !S.maxStand ? 'A seat for everyone' : `${S.maxStand} ants standing${S.maxStand >= 16 ? ' (sardines)' : ''}`],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('sum-rating').textContent = '★'.repeat(stars) + '☆'.repeat(5 - stars);
  $('sum-rating').setAttribute('aria-label', `Commute rating: ${stars} out of 5`);
  $('sum-verdict').textContent = late >= 15 * 60 ? 'More than 15 minutes late: time to claim Delay Repay.' : late > 120 ? 'A little late, but the coffee survived.' : 'A textbook commute. Smug face activated.';
  const ev = S.events.filter((e) => e.kind !== 'info');
  if (ev.length > 7) ev.splice(3, ev.length - 6, { t: ev[3].t, text: `…and ${ev.length - 6} more things` });
  $('sum-events').innerHTML = ev.length ? ev.map((e) => `<li><time>${fmt(e.t)}</time> ${e.text.replace(/</g, '&lt;')}</li>`).join('') : '<li>Nothing happened. Suspicious.</li>';
  ui.summary.hidden = false; ui.controls.hidden = true; ui.board.hidden = true; ui.banner.hidden = true; $('again').focus({ preventScroll: true }); ui.summary.querySelector('.card').scrollTop = 0;
}

// ---------- wiring ----------
for (const m of SPEEDS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'speed'; b.dataset.speed = m; b.textContent = m + '×'; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => setSpeed(m)); $('speeds').append(b); }
ui.pause.addEventListener('click', () => setPaused(!G.paused));
ui.skip.addEventListener('click', skip);
$('autoslow').addEventListener('change', (e) => (G.autoSlow = e.target.checked));
form.addEventListener('submit', (e) => { e.preventDefault(); startGame(); });
for (const id of ['from', 'to', 'start']) $(id).addEventListener('input', previewTrain);
$('route').addEventListener('change', (e) => { G.route = ROUTES[+e.target.value]; TRAINS = parseTrains(G.route); fillMenu(); });
$('again').addEventListener('click', () => { startGame(); });
$('change').addEventListener('click', () => { ui.summary.hidden = true; ui.hud.hidden = true; ui.controls.hidden = true; G.mode = 'menu'; showMenu(); });
$('menu-btn').addEventListener('click', () => { if (confirm('Leave this journey and go back to the start screen?')) { G.mode = 'menu'; ui.hud.hidden = true; ui.controls.hidden = true; ui.summary.hidden = true; ui.board.hidden = true; R = null; showMenu(); } });
addEventListener('keydown', (e) => {
  if (G.mode === 'menu' || e.target.closest('input, select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); setPaused(!G.paused); }
  const n = '123456'.indexOf(e.key); if (n >= 0) setSpeed(SPEEDS[n]);
  if (e.key === 's' || e.key === 'S') skip();
  if (e.key === '+' || e.key === '=') setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(G.mult) + 1)]);
  if (e.key === '-') setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(G.mult) - 1)]);
});
function showMenu() {
  clearBubbles();
  G.clock = toSec($('start').value || '08:00'); G.weather = 'sunny'; G.backlog = 0;
  enterPlatform($('from').value, { preview: true }); P.phase = 'preview';
  ui.menu.hidden = false; ui.board.hidden = true; ui.banner.hidden = true; ui.log.innerHTML = ''; $('start-btn').focus();
}

fillMenu();
resize();
showMenu();
$('loading').hidden = true;
requestAnimationFrame(frame);
window.__commute = { G, get P() { return P; }, get R() { return R; }, skip, setSpeed };
