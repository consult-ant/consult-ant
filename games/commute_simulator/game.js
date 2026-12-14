// Commute Simulator: ride a real timetable as a chibi ant.
// Modes: menu (platform preview) → platform (wait, board) → ride (carriage interior) → platform (alight) → summary.
import * as THREE from 'three';
import { ROUTES } from './routes.js';
import { makeAnt, animateAnt, makeTrain, setDoors, setNight, mesh, mat } from './models.js';
import { buildPlatformScene, buildInterior, setInteriorDoors, Outside, stationOutside, makeWeather, applySky, makeSky, TRACK1, TRACK2, DOOR_X, SEAT_AISLE, WALL_Z, VEST, VEST_Z0, AISLE_Z0, AISLE_Z1 } from './world.js';
import { sound } from './audio.js';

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
  route: ROUTES[0], dir: 1, mode: 'menu', clock: 8 * 3600, mult: 1, paused: false, autoSlow: true, key: false,
  weather: 'sunny', weatherPick: 'random', level: 'normal', svc: new Map(), log: [], stats: null, date: new Date(), stock: null, pick: null,
};
const LEVEL = { off: 0, normal: 1, chaos: 2.4 };
const stationsOf = (r) => r.stations;
function parseTrains(r) {
  return r.timetables.weekday.map((t, i) => {
    let prev = 0;
    const calls = t.calls.split(',').map((c) => { const [code, a, d] = c.split(' '); let arr = toSec(a), dep = toSec(d); if (arr < prev - 6 * 3600) { arr += 86400; dep += 86400; } if (dep < arr) dep += 86400; prev = dep; return { code, arr, dep }; });
    return { id: 'd0-' + i, origin: t.origin, destination: t.destination, operator: t.operator || r.operator, calls };
  });
}
let TRAINS = parseTrains(G.route);
const shifted = (t, day) => ({ ...t, id: `d${day}-` + t.id.split('-')[1], calls: t.calls.map((c) => ({ ...c, arr: c.arr + day * 86400, dep: c.dep + day * 86400 })) });
const ci = (t, code) => t.calls.findIndex((c) => c.code === code);
// The first n trains calling at `from` then `to`, departing `from` at or after `time`, in the order
// they leave `from` (a stopping train can leave before a fast one that started earlier), and only
// those `ok` accepts.
function trainsFrom(from, to, time, n = 4, ok = () => true) {
  const out = [];
  for (const day of [0, 1, 2]) {
    const list = [];
    for (const t0 of TRAINS) {
      const a = ci(t0, from), b = ci(t0, to);
      if (a >= 0 && b > a && t0.calls[a].dep + day * 86400 >= time) list.push(day ? shifted(t0, day) : t0);
    }
    list.sort((x, y) => x.calls[ci(x, from)].dep - y.calls[ci(y, from)].dep);
    for (const t of list) if (ok(t)) { out.push(t); if (out.length >= n) return out; }
  }
  return out;
}
// The train for a service: its operator's own (from the route's fleet) or the route's.
const stockOf = (t) => (t && G.route.fleet?.[t.operator]) || G.route.train;
const stock = () => G.stock || G.route.train; // the train you are on, or last got off
const st = (code) => G.route.stations[code];
const shortName = (code) => st(code).short || st(code).name;
// Positions along the journey grow in the direction of travel: G.dir is 1 for a journey the
// way the line's km run (towards Brighton) and -1 the other way, so the ride, the scenery and
// the journey strip work the same both ways. zoneAt takes such a position, in km.
const posM = (code) => G.dir * st(code).km * 1000;
function zoneAt(x) {
  const km = G.dir * x;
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
let bannerTimer = 0, bannerAuto = false;
// On narrow screens the board and the announcement banner fold into icon buttons (CSS hides them until .open).
const boardBtn = $('board-btn'), annBtn = $('ann-btn'), narrow = matchMedia('(max-width: 760px)');
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not remembered */ } } };
// Pop-up announcements (on by default): each new one shows for a few seconds, on phones too.
// Off: they go to the journey log and, on phones, light up the "!" button to open them by hand.
const annPop = $('ann-pop'); annPop.checked = store.get('commute-announcements', 'on') !== 'off';
annPop.addEventListener('change', () => { store.set('commute-announcements', annPop.checked ? 'on' : 'off'); if (!annPop.checked && bannerAuto) { bannerAuto = false; openPanel(ui.banner, annBtn, false); ui.banner.hidden = true; } });
function openPanel(el, btn, open) {
  el.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open));
  if (el === ui.banner) { if (open) { ui.banner.hidden = false; annBtn.classList.remove('new'); annBtn.setAttribute('aria-label', 'Announcement'); } else { bannerAuto = false; if (bannerTimer <= 0 || !annPop.checked) ui.banner.hidden = true; } }
}
const anyOpen = () => ui.board.classList.contains('open') || ui.banner.classList.contains('open');
function closePanels() { openPanel(ui.board, boardBtn, false); openPanel(ui.banner, annBtn, false); }
boardBtn.addEventListener('click', () => { const o = !ui.board.classList.contains('open'); closePanels(); openPanel(ui.board, boardBtn, o); });
annBtn.addEventListener('click', () => { const o = !ui.banner.classList.contains('open') || bannerAuto; closePanels(); openPanel(ui.banner, annBtn, o); });
$('board-close').addEventListener('click', () => { closePanels(); boardBtn.focus(); });
$('ann-close').addEventListener('click', () => { const back = !annBtn.hidden && narrow.matches; bannerTimer = 0; closePanels(); ui.banner.hidden = true; if (back) annBtn.focus(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && anyOpen()) { const btn = ui.board.classList.contains('open') ? boardBtn : annBtn; closePanels(); if (narrow.matches) btn.focus(); } });
// a tap anywhere else closes an open pop-up on a phone
addEventListener('pointerdown', (e) => { if (narrow.matches && anyOpen() && !e.target.closest('#board, #announce, .hud-btns, dialog, .site-info')) closePanels(); });
// keep the phone pop-ups clear of the clock, however many lines its status wraps to
new ResizeObserver(() => { const r = ui.hud.querySelector('.clockbox').getBoundingClientRect(); if (r.height) document.documentElement.style.setProperty('--hud-bottom', Math.round(r.bottom) + 'px'); }).observe(ui.hud.querySelector('.clockbox'));
function announce(text, kind = 'announce') {
  ui.banner.querySelector('p').textContent = text; ui.banner.dataset.kind = kind;
  bannerTimer = Math.max(6, text.length / 14);
  annBtn.hidden = false; annBtn.dataset.kind = kind;
  if (annPop.checked) {
    ui.banner.hidden = false;
    // on a phone it pops up by itself unless the departure board is open
    if (!ui.board.classList.contains('open') && !ui.banner.classList.contains('open')) { openPanel(ui.banner, annBtn, true); bannerAuto = true; }
  }
  if (!ui.banner.classList.contains('open')) { annBtn.classList.add('new'); annBtn.setAttribute('aria-label', 'Announcement (new)'); }
  ui.live.textContent = text;
  sound.announce(text, kind, G.mode === 'ride' ? 'train' : 'station');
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
function bubble(ant, text, secs = 3.5, quiet = false) {
  const b = document.createElement('div'); b.className = 'bubble'; b.textContent = text; ui.bubbles.append(b);
  const item = { ant, el: b, life: secs }; bubbles.push(item);
  if (!quiet) speak(ant, text);
  return item;
}
// Speech bubbles are spoken too, in a voice of the ant's own, from where it stands.
const wp = new THREE.Vector3();
function speak(ant, text) {
  if (!sound.on) return;
  ant.voice ??= ant.main ? 330 : rnd(210, 440);
  ant.group.getWorldPosition(wp);
  sound.say(text, { pitch: ant.voice, pan: clamp(wp.x / 12, -0.85, 0.85) });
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
function youMarker(a) { const b = bubble(a, 'You', 4.5, true); b.el.classList.add('you'); }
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
// Walk through waypoints [[x, z], ...]. `tol` lets the last one count as reached from that far
// away, for spots where being exact doesn't matter (such as stepping out of sight inside a train).
function walk(a, pts, done, after = 'stand', tol = 0) {
  a.path = pts.map((p) => p.slice()); a.done = done; a.after = after; a.pose = 'walk'; a.tol = tol;
  a.home = null; a.lastD = undefined; a.stuck = 0; a.queued = 0; a.chk = 0;
}
const walking = (a) => !!(a.path && a.path.length);
function stepAnt(a, dt) {
  const g = a.group.position;
  if (a.climb) {
    // hopping into or out of a seat: an arc from the aisle, blending between standing and sitting
    const c = a.climb; c.t = Math.min(1, c.t + dt / c.dur);
    const u = c.t, e = u * u * (3 - 2 * u);
    g.x = c.x0 + (c.x1 - c.x0) * e; g.z = c.z0 + (c.z1 - c.z0) * e;
    a.lift = Math.sin(Math.PI * u) * c.h; a.sitK = c.sit ? e : 1 - e;
    if (u >= 1) { a.climb = null; a.lift = 0; c.done(); }
  } else if (walking(a)) {
    const [tx, tz] = a.path[0], dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz), s = a.speed * dt;
    // a waypoint on the way counts as reached nearby, or a little further off once the crowd is in the way
    if (d <= s || d <= (a.path.length === 1 ? a.tol : a.stuck >= 0.5 ? 0.5 : 0.14)) {
      if (d <= s) { g.x = tx; g.z = tz; }
      a.path.shift(); a.lastD = undefined; a.stuck = 0;
      if (!a.path.length) { a.pose = a.after; a.home = [g.x, g.z]; const f = a.done; a.done = null; f && f(a); }
    } else {
      // head for the waypoint, sidestepping whoever is in the way (see steer) unless shouldering through
      const ghost = a.ghost > 0, br = ghost ? 1 : a.brake ?? 1, av = ghost ? 0 : a.avoid || 0;
      let vx = (dx / d) * br - (dz / d) * av * 0.8, vz = (dz / d) * br + (dx / d) * av * 0.8;
      const vm = Math.hypot(vx, vz); if (vm > 1) { vx /= vm; vz /= vm; }
      g.x += vx * s; g.z += vz * s;
      a.pose = vm > 0.2 ? 'walk' : 'stand';
      if (vm > 0.2) a.yaw = Math.atan2(vx, vz);
      // a walker that makes no headway for a second (other than by queueing behind someone going
      // its way) shoulders through instead, so nobody stays stuck; so does one in a queue that
      // hasn't moved at all for four
      a.chk += dt;
      if (a.chk >= 0.5) {
        const still = a.lastD !== undefined && a.lastD - d < 0.1;
        a.stuck = still && br > 0.5 ? a.stuck + a.chk : 0;
        a.queued = still && br <= 0.5 ? (a.queued || 0) + a.chk : 0;
        a.lastD = d; a.chk = 0;
        if (a.stuck >= 1 || a.queued >= 4) { a.ghost = 1.5; a.stuck = 0; a.queued = 0; }
      }
    }
  }
  if (a.ghost > 0) a.ghost -= dt;
  if (a.yaw !== undefined) { let d = a.yaw - a.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); a.group.rotation.y += d * Math.min(1, dt * 8); }
  animateAnt(a, dt, reduceMotion.matches);
}

// ---------- crowd: nobody walks through anybody ----------
// Ants on their feet are discs on the floor. A walker steers round whoever is in its way, keeping
// to one side so two walkers pass each other, and queues behind someone going its way. Standing
// ants shuffle aside for it and drift back to their spot afterwards. Overlaps left over are pushed
// apart, the walker yielding least (one shouldering through hardly at all), and two walkers meeting
// head-on slide round each other. W gives static posts ([x, z, r]) and a bounds(a, pos) clamp.
const BODY_R = 0.31, LOOK = 1.3, SLIP = 0.7;
const radius = (a) => (a.P.props.umbrella.visible ? 0.55 : BODY_R);
const give = (a) => (a.ghost > 0 ? 0.05 : walking(a) ? (a.main ? 0.12 : 0.3) : a.main ? 0.4 : 1);
// Unit heading of a walker, or null.
function heading(a) {
  if (!walking(a)) return null;
  const p = a.group.position, [x, z] = a.path[0], d = Math.hypot(x - p.x, z - p.z);
  return d > 0.01 ? [(x - p.x) / d, (z - p.z) / d] : null;
}
const afoot = (a) => a.group.visible && a.group.parent && !a.climb && !a.seated;
function steer(act) {
  for (const a of act) {
    a.avoid = 0; a.brake = 1;
    if (!walking(a) || a.ghost > 0) continue;
    const p = a.group.position, [tx, tz] = a.path[0], dist = Math.hypot(tx - p.x, tz - p.z);
    if (dist < 0.01) continue;
    const fx = (tx - p.x) / dist, fz = (tz - p.z) / dist;
    let side = 0;
    for (const b of act) {
      if (b === a) continue;
      const q = b.group.position, rx = q.x - p.x, rz = q.z - p.z, along = rx * fx + rz * fz, gap = radius(a) + radius(b);
      if (along < 0.05 || along > LOOK || along > dist + gap) continue;
      const lat = rz * fx - rx * fz; // > 0: on the walker's left
      if (Math.abs(lat) >= gap) continue;
      const w = 1 - along / LOOK, s = lat < -0.02 ? -1 : 1;
      if (walking(b)) {
        const [bx, bz] = b.path[0], bd = Math.hypot(bx - q.x, bz - q.z) || 1;
        // same way: follow, except that of two closing in on the same spot side by side (each ahead
        // of the other), the one nearer its waypoint goes first, or neither would move
        if (((bx - q.x) * fx + (bz - q.z) * fz) / bd > 0.3 && (rx * (bx - q.x) + rz * (bz - q.z) > 0 || bd < dist)) { a.brake = Math.min(a.brake, clamp((along - gap) / 0.3, 0, 1)); continue; }
      } else { b.nx = (b.nx || 0) - fz * s * w * 1.4; b.nz = (b.nz || 0) + fx * s * w * 1.4; } // standing: step aside
      side -= s * w;
    }
    a.avoid = clamp(side * 1.5, -1, 1);
  }
}
function pushOut(p, x, z, r) {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
  if (d >= r) return; if (d < 1e-4) { p.x = x + r; return; }
  p.x = x + (dx / d) * r; p.z = z + (dz / d) * r;
}
function crowdStep(list, dt, W) {
  const act = list.filter(afoot);
  steer(act);
  for (const a of list) stepAnt(a, dt);
  const live = list.filter(afoot), claims = list.filter((a) => a.claim);
  for (const a of live) {
    const p = a.group.position, x0 = p.x, z0 = p.z;
    if (a.nx || a.nz) { const m = Math.hypot(a.nx, a.nz), k = (Math.min(m, 1.1) / m) * dt; p.x += a.nx * k; p.z += a.nz * k; a.nx = a.nz = 0; a.nudged = 0.6; }
    else if (a.nudged > 0) a.nudged -= dt;
    else if (!walking(a) && a.home) {
      // drift back to where it was standing, unless someone else has taken the spot
      const dx = a.home[0] - p.x, dz = a.home[1] - p.z, d = Math.hypot(dx, dz);
      if (d > 0.02) {
        if (live.some((b) => b !== a && Math.hypot(b.group.position.x - a.home[0], b.group.position.z - a.home[1]) < radius(a) + radius(b))) a.home = [p.x, p.z];
        else { const k = Math.min(d, 0.45 * dt) / d; p.x += dx * k; p.z += dz * k; }
      }
    }
    a.x0 = x0; a.z0 = z0;
  }
  // push apart whatever still overlaps, and out of posts, and keep everyone on the floor
  const head = new Map(live.map((a) => [a, heading(a)]));
  for (let it = 0; it < 2; it++) {
    for (let i = 0; i < live.length; i++) {
      const a = live[i], pa = a.group.position, ga = give(a), ha = head.get(a);
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j], pb = b.group.position, m = radius(a) + radius(b);
        let dx = pb.x - pa.x, dz = pb.z - pa.z; const d2 = dx * dx + dz * dz;
        if (d2 >= m * m) continue;
        const gb = give(b), sum = ga + gb, hb = head.get(b);
        let d = Math.sqrt(d2); if (d < 1e-4) { dx = 0.7; dz = 0.7; d = 1; }
        // head-on: turn the push so each slides past on the side it steers to
        if (ha && hb && ha[0] * hb[0] + ha[1] * hb[1] < -0.3) { const c = Math.cos(SLIP), s = Math.sin(SLIP); [dx, dz] = [dx * c - dz * s, dx * s + dz * c]; }
        const o = (m - d) / d / sum;
        pa.x -= dx * o * ga; pa.z -= dz * o * ga; pb.x += dx * o * gb; pb.z += dz * o * gb;
      }
    }
    for (const a of live) {
      const p = a.group.position, x1 = p.x, z1 = p.z;
      for (const [x, z, r] of W.posts) pushOut(p, x, z, r + radius(a));
      for (const c of claims) if (c !== a) pushOut(p, c.claim[0], c.claim[1], radius(a) + BODY_R);
      W.bounds(a, p);
      a.pin = Math.abs(p.x - x1) + Math.abs(p.z - z1) > 1e-3;
    }
  }
  // Someone a wall, a pole or a claimed spot has just pushed back can't give way, so whoever they
  // still overlap moves the whole distance instead (left alone when shouldering through).
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (a.pin === b.pin || a.ghost > 0 || b.ghost > 0) continue;
      const [s, t] = a.pin ? [a, b] : [b, a], ps = s.group.position, pt = t.group.position, m = radius(a) + radius(b);
      let dx = pt.x - ps.x, dz = pt.z - ps.z, d = Math.hypot(dx, dz);
      if (d >= m) continue;
      if (d < 1e-4) { dx = 0.7; dz = 0.7; d = Math.hypot(dx, dz); }
      pt.x = ps.x + (dx / d) * m; pt.z = ps.z + (dz / d) * m;
      for (const [x, z, r] of W.posts) pushOut(pt, x, z, r + radius(t));
      W.bounds(t, pt);
    }
  }
  // standing ants that got shoved shuffle their feet
  for (const a of live) {
    if (walking(a)) continue;
    if (Math.hypot(a.group.position.x - a.x0, a.group.position.z - a.z0) > 0.15 * dt) a.shuffle = 0.25;
    if (a.shuffle > 0) { a.shuffle -= dt; a.pose = a.shuffle > 0 ? 'walk' : 'stand'; }
  }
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
  const main = makeMain(); main.group.position.set(0, 0, 1.2); main.yaw = 0.35; main.home = [0, 1.2]; P.main = main; built.scene.add(main.group);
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
// Somewhere free to stand: tries random spots and keeps the first one nobody has claimed.
// `gen` makes a candidate [x, z]; `others` are the ants already there.
function freeSpot(gen, others, posts = [], room = 2 * BODY_R + 0.1) {
  const used = others.filter((b) => b && b.group.visible).map((b) => b.spot || b.home || (walking(b) ? b.path[b.path.length - 1] : [b.group.position.x, b.group.position.z]));
  let c;
  for (let k = 0; k < 40; k++) {
    c = gen(); if (!c) continue;
    if (used.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < room)) continue;
    if (posts.some(([x, z, r]) => Math.hypot(x - c[0], z - c[1]) < r + BODY_R + 0.05)) continue;
    return c;
  }
  return c || gen();
}
const platformWorld = { posts: [], bounds(a, p) { if (!walking(a)) { p.x = clamp(p.x, -17, 17); p.z = clamp(p.z, a.edge ? -0.95 : -0.35, 3.0); } } };
function addPlatformAnt(fromSide) {
  const a = crowdAnt();
  // keep the main ant's way to the door clear
  const [x, z] = freeSpot(() => { const x = rnd(-13, 13), z = rnd(0.2, 2.9); return Math.abs(x) < 1.4 && z < 2.6 ? null : [x, z]; }, [P.main, ...P.ants], [], G.weather === 'rain' && !P.under ? 1.15 : undefined);
  if (fromSide) { a.group.position.set(Math.sign(Math.random() - 0.5) * 18, 0, z); walk(a, [[x, z]]); }
  else { a.group.position.set(x, 0, z); a.home = [x, z]; a.yaw = rnd(-1.3, 1.3); a.group.rotation.y = a.yaw; }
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
// General reasons, some naming a station on this line, plus any the route adds of its own.
const DELAY_REASONS = () => {
  const r = G.route, near = () => shortName(pick(Object.keys(r.stations)));
  return [
    'a fault with the signalling system', 'a shortage of train crew', 'a late-running train in front of this one', `a points failure near ${near()}`,
    `a broken-down train near ${near()}`, 'an earlier trespass incident', 'a passenger taken ill on an earlier train', `a signalling fault at ${near()}`,
    ...(r.delayReasons || []),
    ...(G.weather === 'snow' ? ['the wrong kind of snow', 'frozen points'] : []), ...(G.weather === 'rain' ? ['flooding on the line', ...(r.delayReasonsRain || [])] : []),
    ...([9, 10].includes(G.date.getMonth()) ? ['leaves on the line'] : []),
  ];
};
// Upcoming services from this platform to the destination
// A delayed train stays on the board until its expected time, a cancelled one until its booked time.
// On the first platform, when you picked a later train (opts.pick, leaving at opts.pickDep), the ones
// leaving before it or in the same minute are not yours.
function upcoming(n = 3) {
  const base = P.boardFrom ?? G.clock - 60, { pick, pickDep } = P.opts;
  return trainsFrom(P.code, G.journey.to, base - 3 * 3600, n + 4, (t) => {
    const dep = t.calls[ci(t, P.code)].dep;
    if (t.id === P.excludeId || (pick && t.id !== pick && dep <= pickDep)) return false;
    return dep + (svcFor(t).cancelled ? 0 : svcFor(t).delay) >= base;
  }).map((t) => ({ t, s: svcFor(t), i: ci(t, P.code) }));
}
function currentService() {
  const list = upcoming(6);
  for (const x of list) { if (x.s.cancelled) { if (!x.s.announced && G.clock > x.t.calls[x.i].dep - 15 * 60) { x.s.announced = true; announce(`We are sorry to announce that the ${fmt(x.t.calls[x.i].dep)} ${x.t.operator} service to ${x.t.destination} has been cancelled. This is due to ${x.s.reason}.`, 'bad'); G.stats && G.stats.cancelled++; onCancelled(); } continue; } return x; }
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
  crowdStep([...P.ants, P.main], dt, platformWorld);
  if (P.phase === 'preview') return;
  G.key = false; G.lock = ['doors', 'board', 'alight', 'leaving'].includes(P.phase);
  if (P.phase === 'wait') {
    const x = currentService();
    if (!x) return;
    if (P.svc !== x) {
      P.svc = x;
      const dep = x.t.calls[x.i].dep;
      if (x.s.delay && !x.s.announced) { x.s.announced = true; announce(`We are sorry to announce that the ${fmt(dep)} ${x.t.operator} service to ${x.t.destination} is delayed by approximately ${mins(x.s.delay)} minutes. This is due to ${x.s.reason}.`, 'warn');
        // a long delay lets the platform fill up behind it
        if (x.s.delay >= 10 * 60) { G.backlog = (G.backlog || 0) + 0.5; grumble(['Delayed. Of course it is.', 'Ten minutes?! It’s never ten minutes.', 'Should’ve got the bus.'], 1); }
      }
    }
    const arr = trainArrives(x);
    // a train that does not stop, sometimes
    if (P.expressAt === null) P.expressAt = !P.under && arr - G.clock > 200 && Math.random() < 0.55 ? rnd(G.clock + 30, arr - 120) : -1;
    if (P.expressAt > 0 && G.clock >= P.expressAt && !P.express) { P.expressAt = -1; startExpress(); }
    // everyday moments while you wait
    P.moments ??= rollPlatformMoments(arr);
    for (const m of P.moments) {
      if (m.done || G.clock < m.at) continue;
      m.done = true;
      if (arr - G.clock > P.approachT + 20) { platformMoment(m.k, x); break; } // not with the train pulling in
    }
    // trickle of new passengers
    if (Math.random() < dts * (0.4 + crowd()) / 40 && P.ants.length < Math.min(28, 10 + crowd() * 10)) addPlatformAnt(true);
    if (G.clock >= arr - P.approachT - 25) G.key = true;
    if (G.clock >= arr - P.approachT) startApproach(x, arr);
    else if (!P.called && G.clock >= arr - 120) { P.called = true; announce(`The next train at platform ${P.station.platform || '1'} is the ${fmt(x.t.calls[x.i].dep)} ${x.t.operator} service to ${x.t.destination}. Calling at ${callingList(x.t, x.i)}. This train has ${stockOf(x.t).cars} coaches.`); }
  }
  if (P.express) updateExpress(dt);
  if (P.extra) for (const f of [...P.extra]) f(dt);
  if (P.phase === 'approach') {
    G.key = true;
    const u = clamp((G.clock - (P.arr - P.approachT)) / P.approachT, 0, 1);
    P.train.group.position.x = P.stopX + 90 * (1 - u) * (1 - u);
    if (u >= 1) { P.phase = 'doors'; P.doorT = 0; P.ants.forEach((a) => (a.yaw = Math.PI)); sound.doors(true, { far: true }); }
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
  // a train that runs on past the end of this line: say where it is going
  const end = names[names.length - 1], beyond = !end.includes(t.destination) && !t.destination.includes(end);
  if (beyond) return names.join(', ') + ', and on to ' + t.destination;
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + end : end;
}
function startApproach(x, arr) {
  const tr = makeTrain(stockOf(x.t), { hollow: true }); P.train = tr; tr.group.position.z = TRACK1;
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
    const p = P;
    setTimeout(() => P === p && walkAboard(a, dx), rnd(200, 1600));
  }
  P.main.setUmbrella(false);
  const p = P;
  setTimeout(() => P === p && walkAboard(P.main, 0, boardMain), 900);
}
// Seen from the platform, the inside of a doorway. Ants step out of sight behind the bodywork on
// the side towards the middle of the view, so they never vanish in plain sight.
const hideSide = (dx) => (dx < -0.5 ? 1 : dx > 0.5 ? -1 : pick([-1, 1]));
const insideTrain = (dx, side) => [dx + side * rnd(1.4, 1.6), TRACK1 + rnd(0.35, 0.65)];
function walkAboard(a, dx, then) {
  const j = rnd(-0.3, 0.3);
  walk(a, [[dx + j, -0.75], [dx + j * 0.4, TRACK1 + 1.1], insideTrain(dx, hideSide(dx))], (b) => { b.group.visible = false; then && then(); }, 'stand', 0.3);
}
function boardMain() {
  const x = P.svc; G.stats.trains.push({ dep: x.t.calls[x.i].dep, from: P.code, dest: x.t.destination, delay: x.s.delay });
  const depart = Math.max(x.t.calls[x.i].dep + x.s.delay, G.clock + 30);
  fade(() => { G.mode = 'ride'; enterRide(x.t, x.i, depart); });
}
function startExpress() {
  const tr = makeTrain({ cars: 8, livery: { body: '#e6e7ea', lower: '#4b4f58', stripe: '#7a7f8a', accent: '#c9ccd2', window: '#1a1f28', doorEdge: '#4b4f58', cab: '#3b3f48' } }, { label: null });
  tr.group.position.set(-200, 0, TRACK2); P.scene.add(tr.group); P.express = { tr, x: -200 };
  sound.horn({ pan: -0.8, level: 0.8 });
  announce(`The train now approaching platform 2 does not stop here. Please stand well back from the platform edge.`, 'warn');
}
function updateExpress(dt) {
  const e = P.express; e.x += 42 * dt; e.tr.group.position.x = e.x;
  const near = e.x > -170 && e.x < 20;
  for (const a of P.ants) { a.P.ant.forEach((s) => (s.rotation.z += near ? (Math.random() - 0.5) * 0.06 : 0)); }
  if (near && !e.gust && e.x > -150) { e.gust = true; const a = pick(P.ants); if (a) bubble(a, pick(['Whoa!', 'My antennae!', 'Hold on to your hat!'])); }
  if (e.x > 120) { P.scene.remove(e.tr.group); P.express = null; }
}

// ---------- platform moments ----------
// One to three small happenings spread over the wait, none once the train is due in.
function rollPlatformMoments(arr) {
  const t0 = G.clock + 15, t1 = arr - P.approachT - 40, span = t1 - t0;
  if (span < 30) return [];
  const pool = ['change', 'bag', 'pigeon', 'runner', 'yellow', 'app', 'tourist', ...(G.weather === 'rain' && !P.under ? ['umbrella'] : [])];
  const kinds = pool.sort(() => Math.random() - 0.5).slice(0, span > 600 ? 3 : span > 180 ? 2 : 1);
  return kinds.map((k, n) => ({ k, at: t0 + span * (n + rnd(0.2, 0.8)) / kinds.length, done: false }));
}
function makePigeon() {
  const pg = new THREE.Group();
  pg.add(mesh('sphere', '#8a8f9c', 0.2, 0.17, 0.26, 0, 0.2, 0), mesh('sphere', '#6b7080', 0.11, 0.11, 0.11, 0, 0.38, 0.17), mesh('cone', '#e3a33a', 0.03, 0.08, 0.03, 0, 0.37, 0.29).rotateX(Math.PI / 2), mesh('sphere', '#5a8a70', 0.12, 0.05, 0.1, 0, 0.3, 0.1));
  return pg;
}
// Someone standing about in view, not already caught up in something else.
function idleOnPlatform() {
  const s = P.ants.filter((a) => a.group.visible && !walking(a) && !a.busy && Math.abs(a.group.position.x) < 8 && a.group.position.z > -0.4);
  return s.length ? pick(s) : null;
}
// The nearest other person standing on the platform (your ant if nobody is close).
function nearOnPlatform(a) {
  const p = a.group.position, d = (b) => Math.hypot(b.group.position.x - p.x, b.group.position.z - p.z);
  const c = P.ants.filter((b) => b !== a && b.group.visible && !b.busy).sort((x, y) => d(x) - d(y));
  return c.length && d(c[0]) < 4 ? c[0] : P.main;
}
// Someone new hurrying on from the end of the platform.
function arrivingAnt(o, x, z) {
  const a = crowdAnt(o); a.group.position.set(x, 0, z); P.scene.add(a.group); P.ants.push(a);
  if (G.weather === 'rain' && !P.under) a.setUmbrella(true);
  return a;
}
function platformMoment(k, x) {
  const p = P, main = P.main, dep = fmt(x.t.calls[x.i].dep), plat = P.station.platform || '1';
  const later = (s, fn) => setTimeout(() => P === p && P.phase === 'wait' && fn(), s * 1000);
  if (k === 'change') {
    // a platform alteration, half the platform sets off, and then it's changed back
    const other = plat === '1' ? '2' : '1';
    announce(`Platform alteration. The ${dep} ${x.t.operator} service to ${x.t.destination} will now depart from platform ${other}.`, 'warn');
    note('Platform change! Half the platform picks up its bags.', 'fun');
    const movers = P.ants.filter((a) => a.group.visible && !walking(a) && !a.busy).sort(() => Math.random() - 0.5).slice(0, 4);
    movers.forEach((a, n) => {
      const home = [a.group.position.x, a.group.position.z], dir = home[0] < 0 ? -1 : 1; a.busy = true;
      setTimeout(() => { if (P !== p) return; walk(a, [[home[0] + dir * rnd(4, 7), clamp(home[1] + rnd(-0.5, 0.5), 0.2, 2.9)]]); if (n === 0) bubble(a, pick(['Here we go again.', 'Typical!', 'Come on, quick!']), 2.5); }, 400 + n * 500);
      later(7 + n * 0.4, () => walk(a, [home], (b) => { b.busy = false; b.yaw = rnd(-1, 1); }));
    });
    later(6, () => { announce(`Correction: the ${dep} to ${x.t.destination} will depart from platform ${plat} as normal. Sorry for any confusion.`); note('No platform change after all. Everyone shuffles back.', 'fun'); });
    later(8.5, () => movers.length && bubble(movers[0], pick(['You’re joking.', 'Make your mind up!', 'I give up.']), 2.5));
    later(11, () => bubble(main, 'Glad I didn’t move.', 2.5));
  }
  if (k === 'bag') {
    // a bag left on its own, an announcement, and its owner running back for it
    const [bx, bz] = freeSpot(() => [pick([-1, 1]) * rnd(2, 5.5), rnd(0.3, 1.0)], [main, ...P.ants]);
    const bag = new THREE.Group(); bag.add(mesh('box', pick(['#2f3e5c', '#5b3a24', '#3c6e47', '#6b2f3a']), 0.46, 0.32, 0.22, 0, 0.16, 0), mesh('torus', '#222', 0.1, 0.1, 0.1, 0, 0.36, 0));
    bag.position.set(bx, 0, bz); bag.rotation.y = rnd(-0.5, 0.5); P.scene.add(bag);
    note('A bag has been left on its own. Everyone is staring at it.', 'fun');
    later(2, () => { const a = nearOnPlatform({ group: bag }); if (a) bubble(a, pick(['Whose bag is that?', 'Is that anyone’s?', 'Hello? Anyone?']), 3); });
    later(4.5, () => announce('Please keep your personal belongings with you at all times. Unattended items may be removed or destroyed.', 'warn'));
    later(9, () => {
      const side = bx < 0 ? -18 : 18, a = arrivingAnt({ hold: 'coffee' }, side, bz), speed = a.speed; a.busy = true; a.speed *= 2.2;
      bubble(a, 'Wait! That’s mine!', 2.5);
      walk(a, [[bx + Math.sign(side) * 0.45, bz]], (b) => {
        if (P !== p) return;
        P.scene.remove(bag); b.setHold('case'); b.speed = speed; b.busy = false; b.yaw = 0;
        bubble(b, pick(['Sorry! Sorry! Just popped to get a coffee.', 'Sorry, everyone!']), 3);
        note('Its owner has come running back for it. Panic over.', 'fun');
      });
    });
    later(40, () => P.scene.remove(bag)); // nobody came for it in the end: staff take it away
  }
  if (k === 'pigeon') {
    // a pigeon working the platform for crumbs, shooed away, and off it flies
    const pg = makePigeon(), r0 = [rnd(-5, 5), rnd(0.6, 2.6)]; pg.position.set(r0[0], 0, r0[1]); P.scene.add(pg);
    let t = 0, to = r0, fly = 0, shooed = false;
    const f = (dt) => {
      t += dt;
      if (fly) { fly += dt; pg.position.y += dt * 2.5; pg.position.x += dt * 4; if (fly > 4) { P.scene.remove(pg); P.extra = P.extra.filter((g) => g !== f); } return; }
      const dx = to[0] - pg.position.x, dz = to[1] - pg.position.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { to = [clamp(pg.position.x + rnd(-2, 2), -8, 8), clamp(pg.position.z + rnd(-1, 1), 0.3, 2.9)]; }
      else { const s = Math.min(d, dt * 0.9); pg.position.x += (dx / d) * s; pg.position.z += (dz / d) * s; pg.rotation.y = Math.atan2(dx, dz); }
      pg.rotation.x = Math.sin(t * 7) > 0.6 ? 0.5 : 0; // pecking
      pg.position.y = Math.abs(Math.sin(t * 9)) * 0.04;
      if (!shooed && t > 6) { shooed = true; const a = nearOnPlatform({ group: pg }); a.hop = !reduceMotion.matches; bubble(a, pick(['Shoo!', 'Get away from my croissant!', 'Go on, shoo!']), 2.5); setTimeout(() => (a.hop = false), 900); }
      if (t > 8.5) fly = 0.01;
    };
    (P.extra ||= []).push(f);
    note('A pigeon is patrolling the platform for crumbs.', 'fun');
  }
  if (k === 'runner') {
    // someone sprints on, sure they've missed it
    const side = pick([-18, 18]), spot = freeSpot(() => [rnd(-5, 5), rnd(0.6, 2.6)], [main, ...P.ants]), a = arrivingAnt({ hold: pick(['coffee', 'case']) }, side, spot[1]), speed = a.speed;
    a.busy = true; a.speed *= 2.4;
    note('Someone has sprinted onto the platform, convinced they’re late.', 'fun');
    walk(a, [spot], (b) => {
      if (P !== p) return;
      b.speed = speed; b.yaw = 0; bubble(b, `*pant* Have I missed the ${dep}?!`, 3);
      const c = nearOnPlatform(b), late = x.s.delay > 0;
      later(2.8, () => bubble(c, late ? 'Nope. It’s delayed.' : 'No, it’s not here yet.', 2.5));
      later(5.4, () => { bubble(b, late ? 'Of course it is.' : 'Ran all that way for nothing.', 2.5); b.busy = false; });
    });
  }
  if (k === 'yellow') {
    // someone over the yellow line, peering down the track for the train
    const a = idleOnPlatform(); if (!a) return;
    const home = [a.group.position.x, a.group.position.z]; a.busy = true; a.edge = true;
    walk(a, [[home[0], -0.9]], (b) => { b.yaw = Math.PI / 2; b.look = 0.4; });
    note('Someone has wandered over the yellow line to look for the train.', 'fun');
    later(3, () => announce('Please stand behind the yellow line.', 'warn'));
    later(7, () => { bubble(a, 'Sorry!', 2); a.look = 0; walk(a, [home], (b) => { b.edge = false; b.busy = false; b.yaw = rnd(-1, 1); }); });
  }
  if (k === 'app') {
    // the app against the departure board
    const a = idleOnPlatform(); if (!a) return; const b = nearOnPlatform(a); a.busy = true; a.setHold('phone');
    const late = x.s.delay > 0;
    note('The train app and the departure board do not agree.', 'fun');
    bubble(a, late ? 'The app says it’s on time.' : 'My app says it’s cancelled!', 3);
    later(2.8, () => bubble(b, late ? `The board says ${mins(x.s.delay)} minutes late.` : 'The board says it’s on time...', 3));
    later(5.6, () => { bubble(a, late ? 'Who do we believe?' : '*refreshes the app*', 2.5); a.busy = false; });
  }
  if (k === 'tourist') {
    // someone with a suitcase checking with you that this is the right train
    const codes = Object.keys(G.route.stations).filter((c) => c !== P.code), code = pick(codes), place = st(code).name;
    const yes = x.t.calls.slice(x.i + 1).some((c) => c.code === code);
    const spot = [rnd(0.9, 1.6) * pick([-1, 1]), rnd(1.4, 2.2)], a = arrivingAnt({ hold: 'case', hat: 'cap' }, spot[0] < 0 ? -18 : 18, spot[1]); a.busy = true;
    note('Someone with a big suitcase is checking they’re on the right platform.', 'fun');
    walk(a, [spot], (b) => {
      if (P !== p) return;
      lookAt(b, main); bubble(b, `Excuse me, does the next train stop at ${place}?`, 3);
      later(2.8, () => { lookAt(main, b); bubble(main, yes ? 'Yes, this is the one!' : 'Not this one, I’m afraid.', 2.5); });
      later(5.4, () => { bubble(b, yes ? 'Thank you!' : 'Oh no...', 2.5); b.busy = false; main.yaw = 0.35; });
    });
  }
  if (k === 'umbrella') {
    // a gust, and an umbrella turned inside out
    const a = P.ants.filter((b) => b.group.visible && b.P.props.umbrella.visible && Math.abs(b.group.position.x) < 8).sort((p, q) => Math.abs(p.group.position.x) - Math.abs(q.group.position.x))[0]; if (!a) return;
    const canopy = a.P.props.umbrella.children[1]; canopy.scale.y = -1; canopy.position.y = 1.0;
    bubble(a, pick(['Oh, COME ON!', 'My umbrella!', 'Brilliant. Just brilliant.']), 2.5);
    note('A gust of wind has turned someone’s umbrella inside out.', 'fun');
    later(5, () => { canopy.scale.y = 1; canopy.position.y = 1.12; bubble(a, '*fixes umbrella*', 2, true); });
  }
}

// Arriving at a platform off a train (destination or a failed train).
function startAlight({ final, failed }) {
  const tr = makeTrain(stock(), { hollow: true }); P.train = tr; tr.group.position.set(-(3 * 20 + 5), 0, TRACK1); P.scene.add(tr.group); setDoors(tr, 1);
  P.phase = 'alight'; P.final = final; P.failed = failed; P.alightT = 0;
  if (failed) G.backlog = (G.backlog || 0) + 1.5; // a whole trainload now wants the next train
  const [mx, mz] = insideTrain(0, 1);
  P.main.group.position.set(mx, 0, mz); P.main.yaw = -Math.PI / 2; P.main.group.rotation.y = P.main.yaw; P.main.setHold(failed ? null : 'coffee');
  walk(P.main, [[0.1, TRACK1 + 1.1], [0, -0.6], [0.6, 1.4]], () => { P.main.yaw = 0.2; if (final) { P.main.hop = true; setTimeout(() => (P.main.hop = false), 1600); } });
  // passengers getting off: on a failed train everyone gets off and waits
  const doors = tr.doors.map((d) => d.x - 65).filter((x) => Math.abs(x) < 16);
  const n = failed ? 14 : 8;
  if (!failed) for (const a of P.ants) a.group.visible = false;
  for (let i = 0; i < n; i++) {
    const a = crowdAnt(); const dx = pick(doors), [x, z] = insideTrain(dx, hideSide(dx)); a.group.position.set(x, 0, z); a.group.visible = false; P.scene.add(a.group); P.ants.push(a);
    const out = failed ? freeSpot(() => [dx + rnd(-3, 3), rnd(0.4, 2.9)], [P.main, ...P.ants]) : [dx + rnd(-2, 2), rnd(0.5, 2.9)];
    setTimeout(() => { a.group.visible = true; walk(a, failed ? [[dx, TRACK1 + 1.1], [dx, -0.6], out] : [[dx, TRACK1 + 1.1], [dx, -0.6], out, [Math.sign(dx || 1) * 22, rnd(0.5, 2.9)]], (b) => { if (failed) { b.yaw = rnd(-1, 1); if (Math.random() < 0.4) bubble(b, pick(['Typical.', 'Not again!', 'Every week...', 'I’ll be late for my meeting', 'Shall we get a coffee?'])); } else { b.group.visible = false; } }); }, rnd(300, 2600));
  }
}
function updateAlight(dt) {
  P.alightT += dt;
  // the doors close once everyone is off (or after a while, whatever happens)
  const aboard = [P.main, ...P.ants].some((a) => a.group.visible && a.group.position.z < -1.3);
  if (P.phase === 'alight' && P.alightT > 5.5 && (!aboard || P.alightT > 14)) { P.phase = 'leaving'; P.leaveT = 0; setDoors(P.train, 0); sound.doors(false, { far: true }); if (P.failed) announce('The train at platform 1 is not in service. Please do not board this train.', 'warn'); }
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
function buildRideScene(cfg) {
  const scene = new THREE.Scene(); const sky = makeSky(scene);
  const ambient = new THREE.AmbientLight('#ffffff', 0.55); scene.add(ambient);
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 900); camera.userData.fov = 40;
  camera.position.set(0, 1.6, 6.2); camera.lookAt(0, 1.25, -1.5);
  const interior = buildInterior(scene, cfg);
  const outside = new Outside(scene, camera, zoneAt);
  const weather = makeWeather(scene, { x0: -30, x1: 30, y0: -1.5, y1: 10, z0: -26, z1: -2.2 });
  const bag = mesh('box', '#2b2f5e', 0.34, 0.3, 0.2, 0, 0.6, SEAT_AISLE); scene.add(bag);
  Object.assign(ride, { scene, camera, sky, interior, outside, weather, ambient, bag, cfg });
}
function enterRide(train, idx, departAt) {
  clearBubbles();
  // a carriage of this train's own kind (a route can run more than one)
  G.stock = stockOf(train);
  if (!ride.scene || ride.cfg !== G.stock) buildRideScene(G.stock);
  cams.clear(); cams.add(ride.camera); fitCam(ride.camera);
  const I = ride.interior;
  for (const s of I.seats) { s.ant = null; s.reserved = false; }
  clearRide();
  ride.outside.reset(); ride.outside.opts.snowy = G.weather === 'snow';
  const to = ci(train, G.journey.to);
  R = { train, idx, startIdx: idx, doorDir: 1, to, phase: 'dwell', D: posM(train.calls[idx].code), V: 0, v: 0, dwellUntil: departAt, dwellT: 0, holdT: 0, doorK: 1, ants: [], standing: [], outside: [], plats: [], waits: [], exch: new Set(), boardQ: [], props: [], music: [], calls: new Set(), events: rollRideEvents(train, idx, to), flavour: [], t: 0 };
  // main ant takes a backward-facing window seat in the middle of the view
  const seat = I.seats.reduce((b, s) => (s.win && s.face > 0 && Math.abs(s.x) < Math.abs(b.x) ? s : b), { x: 99 });
  const main = makeMain(); main.setHold(null); R.main = main; R.mainSeat = seat;
  // keep the aisle seats in front of the main ant clear so you can see it
  const aisle = seat.partner; aisle.reserved = true; R.bagSeat = aisle;
  for (const s of I.seats) if (!s.win && Math.abs(s.x - seat.x) < 0.8) s.reserved = true;
  ride.bag.visible = false;
  // in from the platform, along the aisle and up into the seat
  addInside(main, DOOR_X, WALL_Z - 0.35); seat.ant = main; main.seat = seat; R.exch.add(main);
  const r = R;
  walk(main, [[DOOR_X, -0.95]], () => {
    r.exch.delete(main);
    walk(main, route(main.group.position, [seatX(seat), WALK_Z]), () => climbIn(main, seat, () => youMarker(main)));
  });
  // passengers already on board
  const c = crowd(), occ = clamp(0.08 + c * 0.6 + (idx > 2 ? 0.1 : 0), 0.06, 0.97);
  for (const s of I.seats) if (!s.ant && !s.reserved && Math.random() < occ) { const a = crowdAnt(); if (Math.random() < 0.15) a.sleep = true; addInside(a); sitAnt(a, s); }
  // and standing, when it's busy
  const standers = c > 0.8 ? Math.min(MAX_STAND - 4, Math.round((c - 0.8) * 16 + rnd(0, 2))) : 0;
  for (let k = 0; k < standers; k++) { const a = crowdAnt(); const [x, z] = standSpot(); a.spot = [x, z]; addInside(a, x, z); a.home = [x, z]; a.yaw = rnd(-0.8, 0.8); a.group.rotation.y = a.yaw; R.standing.push(a); }
  G.stats.maxStand = Math.max(G.stats.maxStand || 0, R.standing.length); R.toldBusy = standers > 4;
  note(c < 0.35 ? 'Plenty of seats. Pick any one you like.' : c < 0.8 ? 'A fair few people on board, but you get a seat.' : c < 1.2 ? 'It’s rush hour: the train is busy and ants are standing.' : G.backlog > 0 ? 'After the earlier disruption this train is absolutely rammed.' : 'Rush-hour crush. Sardines would ask for more room.', 'fun');
  stationStop(idx, true);
  setInteriorDoors(I, 1);
  setWeatherFx();
  drawPIS('This is', st(train.calls[idx].code).name);
  ui.board.hidden = true;
}
// ---------- seats ----------
// A sitting ant perches SIT_DX forward of the seat's centre (so its gaster clears the seat back),
// turned a little towards the camera. Ants get in and out with a hop from WALK_Z, their line along
// the aisle; for a window seat the hop goes over the aisle seat, so that one must be empty. a.seat
// is the seat an ant has claimed and a.seated says it is sitting in it.
const SIT_DX = 0.2, WALK_Z = 0.12;
const seatX = (s) => s.x + s.face * SIT_DX;
const sitYaw = (s) => Math.sign(s.face) * (Math.PI / 2 - 0.5);
// Free to take: an aisle seat once its window neighbour is settled; a window seat only with the aisle seat empty.
const claimable = (s, reserved = false) => !s.ant && (reserved || !s.reserved) && (s.win ? !s.partner.ant : !(s.partner.ant && (!s.partner.ant.seated || s.partner.ant.leaving)));
function addInside(a, x, z) {
  if (x !== undefined) { a.group.position.set(x, 0, z); ride.scene.add(a.group); } else if (!a.group.parent) ride.scene.add(a.group);
  if (!R.ants.includes(a)) R.ants.push(a);
}
function sitAnt(a, s) {
  a.group.position.set(seatX(s), 0, s.z); a.yaw = sitYaw(s); a.group.rotation.y = a.yaw;
  a.pose = 'sit'; a.sitK = 1; a.lift = 0; a.climb = null; a.path = null; a.home = null; a.seat = s; a.seated = true; s.ant = a;
  if (a.sleep) { a.setHold(null); }
}
const hop = (s) => (s.win ? { dur: 0.8, h: 0.45 } : { dur: 0.5, h: 0.2 }); // high enough to clear the aisle cushion
function climbIn(a, s, then) {
  const p = a.group.position; a.path = null; a.pose = 'stand'; a.yaw = sitYaw(s); a.home = null;
  a.climb = { x0: p.x, z0: p.z, x1: seatX(s), z1: s.z, t: 0, ...hop(s), sit: true, done: () => { sitAnt(a, s); then && then(a); } };
}
// Out of the seat: wait (briefly) for a clear spot in the aisle, then hop down into it. The spot
// stays claimed until the ant has landed. `keep` holds on to the seat, for someone stepping out to
// let their neighbour past.
function climbOut(a, then, keep) {
  const s = a.seat, spot = [seatX(s), WALK_Z], r = R;
  a.claim = spot;
  waitFor(() => !r.ants.some((b) => b !== a && afoot(b) && Math.hypot(b.group.position.x - spot[0], b.group.position.z - spot[1]) < 2 * BODY_R), () => {
    a.seated = false; a.pose = 'stand';
    a.climb = { x0: a.group.position.x, z0: a.group.position.z, x1: spot[0], z1: spot[1], t: 0, ...hop(s), sit: false, done: () => {
      a.claim = null; a.sitK = 0; a.home = spot.slice();
      if (!keep) release(a);
      then && then(a);
    } };
  }, 2);
}
const release = (a) => { const s = a.seat; if (s && s.ant === a) s.ant = null; a.seat = null; };
// Leaving: out of the seat if there is one, then `then(a)` with the ant on its feet. From a window
// seat, whoever is in the aisle seat gets up to let you out first.
function leaveSeat(a, then) {
  if (!R || a.leaving) return;
  a.leaving = true;
  if (a.sleep) { a.sleep = false; a.P.head.rotation.z = 0; }
  if (a.makingWay) { a.wantOff = then; return; } // stepping aside for a neighbour: goes from there
  const r = R;
  waitFor(() => !a.climb, () => R === r && offSeat(a, then), 5);
}
function offSeat(a, then, tries = 0) {
  const s = a.seat;
  if (!s || !a.seated) { release(a); then(a); return; } // standing, or never got as far as sitting down
  const b = s.win ? s.partner.ant : null;
  if (b && b !== a && tries < 2) {
    if (b.seated && !b.leaving && !b.makingWay && !b.claim) { makeWay(b, a, () => climbOut(a, then)); return; }
    // the neighbour is busy getting in or out: wait for them to finish
    const r = R;
    waitFor(() => s.partner.ant !== b || (b.seated && !b.climb && !b.claim && !b.leaving), () => R === r && offSeat(a, then, tries + 1), 12);
    return;
  }
  climbOut(a, then);
}
// b steps out of the aisle seat (away from the door) to let its window neighbour a out, then sits
// back down. b.makingWay holds the "go ahead" call; if b's own stop comes up meanwhile (b.wantOff),
// it lets a out first and then leaves too.
function makeWay(b, a, next) {
  const s = b.seat, away = Math.sign(s.x - DOOR_X) || 1, spot = [seatX(s), WALK_Z], r = R;
  let told = false; const go = () => { if (!told) { told = true; next(); } };
  const quit = () => { if (!b.wantOff) return false; release(b); afterWay(b); return true; };
  b.makingWay = go;
  climbOut(b, () => walk(b, [[spot[0] + away * 0.8, WALK_Z + 0.36]], () => {
    go(); if (quit()) return;
    // back in once the neighbour has gone past
    waitFor(() => b.wantOff || (!a.seated && !a.climb && !a.claim && !r.ants.some((c) => c !== b && afoot(c) && Math.hypot(c.group.position.x - spot[0], c.group.position.z - spot[1]) < 0.75)), () => {
      if (R !== r || quit()) return;
      walk(b, [spot], () => { if (!quit()) climbIn(b, s, () => afterWay(b)); });
    }, 10);
  }), true);
}
function afterWay(b) {
  b.makingWay = false;
  const f = b.wantOff; if (f) { b.wantOff = null; b.leaving = false; leaveSeat(b, f); }
}
// Conditions checked every frame of the ride; `fn` runs once `cond` holds, or after `max` seconds.
function waitFor(cond, fn, max = 8) { R.waits.push({ cond, fn, t: 0, max }); }
// Inside the carriage an ant on its feet stays on the floor: the aisle, and the vestibule by the door.
const inRegion = (x, z) => z <= AISLE_Z1 + 0.01 && (z >= AISLE_Z0 - 0.01 || (Math.abs(x - DOOR_X) <= VEST + 0.01 && z >= VEST_Z0 - 0.01));
function clampInside(p) {
  if (p.z > AISLE_Z1) p.z = AISLE_Z1;
  if (p.z < AISLE_Z0) {
    const off = Math.abs(p.x - DOOR_X);
    if (off > VEST) { if (p.z >= VEST_Z0 && off - VEST < AISLE_Z0 - p.z) p.x = DOOR_X + Math.sign(p.x - DOOR_X) * VEST; else p.z = AISLE_Z0; }
    if (p.z < VEST_Z0) p.z = VEST_Z0;
  }
}
// (Walkers heading through the doorway, or coming in from it, are left alone until they are on the floor.)
const insideWorld = { get posts() { return ride.interior.poles; }, bounds(a, p) { if (walking(a)) { const [tx, tz] = a.path[0]; if (!inRegion(p.x, p.z) || !inRegion(tx, tz)) return; } clampInside(p); } };
// On a platform: those waiting stay behind the yellow line (unless next on, at the door), and nobody is
// pushed over the edge or into the train.
const platBounds = (a, p) => { if (!walking(a) && !a.toDoor) p.z = clamp(p.z, -5.7, -2.55); else p.z = clamp(p.z, -6, -1.7); };
// Waypoints from p to `to` inside the carriage: straight there when that stays on the floor,
// otherwise by way of the aisle in front of the door.
function route(p, to) {
  const [x, z] = to, inA = (pz) => pz >= AISLE_Z0 - 0.01, inV = (px) => Math.abs(px - DOOR_X) <= VEST;
  if ((inA(p.z) && inA(z)) || (inV(p.x) && inV(x))) return [to];
  const far = inA(p.z) ? p.x : x; // whichever end is out along the aisle
  return [[DOOR_X + clamp(far - DOOR_X, -0.5, 0.5), WALK_Z], to];
}
const lookAt = (a, b) => { const p = a.group.position, q = b.group.position; a.yaw = Math.atan2(q.x - p.x, q.z - p.z); };
// Off the floor of the old ride: its ants and props, before a new ride or a return to the platform.
function clearRide() {
  if (!R) return;
  for (const a of R.ants) a.group.parent && a.group.parent.remove(a.group);
  for (const o of R.props) o.parent && o.parent.remove(o);
  for (const m of R.music) m.level(0);
  R.waits.length = 0;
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
  // somebody realising, as the doors close, that this is their stop (in total chaos, at about half the stops)
  const chaos = G.level === 'chaos';
  ev.late = chaos ? mids.filter(() => Math.random() < 0.5) : mids.length && Math.random() < 0.5 ? [pick(mids)] : [];
  // everyday moments, spread over the trip (a loud phone call can happen more than once). Total
  // chaos packs in two or three times as many, with some wilder ones of its own.
  const c = crowd(), busy = c > 0.85 ? ['rucksack', 'armpit', 'suitcase', 'lurch'].sort(() => Math.random() - 0.5).slice(0, c > 1.2 ? 2 : 1) : c < 0.35 ? [pick(['feet', 'legroom'])] : [];
  const wild = chaos ? ['party', 'spill', 'row', 'row', 'wrongtrain', 'proposal', 'busker', 'flock', 'phone', 'music', 'snack', ...(c > 0.85 ? ['lurch'] : [])].sort(() => Math.random() - 0.5).slice(0, 6) : [];
  const kinds = [...busy, ...wild, ...['phone', 'phone', 'music', 'snack', 'inspector', 'pigeon', 'nap', 'seat', 'sunbeam', 'weather', 'snorer', 'seeit', 'heating'].filter((k) => !(c > 1.1 && ['seat', 'inspector', 'pigeon'].includes(k))).sort(() => Math.random() - 0.5)]
    .slice(0, (chaos ? 9 : 3) + (Math.random() < 0.6 ? 1 : 0) + (Math.random() < 0.3 ? 1 : 0)).sort(() => Math.random() - 0.5);
  ev.moments = kinds.map((k, n) => ({ k, at: (n + rnd(0.2, 0.8)) / kinds.length, done: false }));
  return ev;
}
const VMAX_MAIN = 44.7, VMAX_CORE = 22, ACC = 0.75;
function planMove(L, Tsched, core) {
  const vcap = core ? VMAX_CORE : stock().vmax || VMAX_MAIN, Tmin = L / vcap + vcap / ACC;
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
  // people waiting on the platform, each with a spot of their own
  const n = clamp(Math.round((3 + crowd() * 7) * (code === 'FPK' || code === 'STP' ? 1.5 : 1) * rnd(0.6, 1.3)), 2, 18);
  const rain = G.weather === 'rain' && s.style !== 'underground';
  R.plats = [];
  for (let k = 0; k < n; k++) {
    const a = crowdAnt(), [x, z] = freeSpot(() => [rnd(-14, 12), rnd(-2.7, -5)], R.plats, plat.posts, rain ? 1.15 : undefined);
    a.group.position.set(x, 0, z); a.home = [x, z]; a.yaw = rnd(-1, 1); a.group.rotation.y = a.yaw;
    plat.group.add(a.group); R.plats.push(a); if (rain) a.setUmbrella(true);
  }
  R.platGroup = plat.group; R.platRain = rain;
  // keep whoever is still walking off the last platform, while it is in sight
  R.outside = R.outside.filter((a) => a.group.parent && a.group.parent.parent).concat(R.plats);
}
function arriveStation() {
  R.idx++; R.phase = 'dwell'; R.v = 0; R.doorK = 0; R.doorDir = 1; R.dwellT = 0; R.shouted = false; R.dashTried = false; R.holdT = 0; R.boardQ = [];
  const c = R.train.calls[R.idx], s = st(c.code), last = R.idx === R.to;
  drawPIS('This is', s.name); sound.doors(true);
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
// Off the train: your ant (its aisle neighbour stepping out to let it past if need be) and, when the
// train is being taken out of service, everyone else too.
function leaveTrain(final) {
  if (!R || R.leaving) return; R.leaving = true;
  const m = R.main, r = R;
  ride.bag.visible = false;
  leaveSeat(m, () => {
    m.setHold('coffee');
    walk(m, [...route(m.group.position, [DOOR_X + 0.05, -1.05]), [DOOR_X, WALL_Z - 0.4]], () => {
      if (R !== r) return;
      const code = R.train.calls[R.idx].code;
      if (!final) G.journey.failedAt = code;
      G.journey.lastOffAt = G.clock;
      fade(() => { G.mode = 'platform'; enterPlatform(code, { alight: { final, failed: !final, trainId: R.train.id } }); clearRide(); R = null; });
    });
  });
  if (!final) {
    stopBoarding();
    // everyone off: those standing first, nearest the door first, and the window seats last
    const order = (a) => (a.seat ? (a.seat.win ? 200 : 100) : 0) + Math.abs(a.group.position.x - DOOR_X);
    R.ants.filter((a) => a !== m && !a.leaving).sort((p, q) => order(p) - order(q)).forEach((a, k) => {
      a.getOff = true; R.exch.add(a);
      setTimeout(() => { if (R === r && R.ants.includes(a)) leaveSeat(a, walkOut); }, 300 + k * 220);
    });
    R.standing = [];
  }
}
// Along the aisle to the door and out onto the platform, if the doors are still open.
function walkOut(a) {
  if (!R) return;
  if (R.phase !== 'dwell' || R.doorDir !== 1) { missedStop(a); return; }
  a.leaving = true; a.getOff = true; R.exch.add(a); R.standing = R.standing.filter((b) => b !== a);
  const j = rnd(-0.1, 0.1), side = Math.sign(a.group.position.x - DOOR_X) || 1, r = R;
  const out = () => walk(a, [[DOOR_X + j, -1.1], [DOOR_X + j * 0.8, WALL_Z - 0.4]], stepOff, 'stand', 0.2);
  walk(a, route(a.group.position, [DOOR_X + j, -0.95]), () => {
    if (!steppingIn()) { out(); return; }
    // someone is stepping in through the doorway: wait to one side until they're past
    walk(a, [[DOOR_X + side * 0.55, -0.9]], () => waitFor(() => !steppingIn(), () => R === r && out(), 5), 'stand', 0.3);
  }, 'stand', 0.3);
}
// The doorway works one way at a time. Those getting off go first: the queue to get on waits while
// anyone is on their way out near the door or has only just stepped off, and someone getting off
// waits in the vestibule while a boarder is already coming through, from the moment they set off
// for the door (the two are on different sides of the gap, so they would not otherwise see each other).
// A boarder steps in only once nobody on the train side is in the doorway.
const steppingIn = () => [...R.exch].some((b) => b.boarding && (b.group.parent === ride.scene ? walking(b) && b.group.position.z < -0.85 : b.toDoor));
const doorwayClear = () => !R.ants.some((b) => afoot(b) && b.group.position.z < -1.3 && Math.abs(b.group.position.x - DOOR_X) < 1);
const goingOut = () => R.ants.some((b) => b.getOff && walking(b) && b.group.position.z < -0.85);
const gettingOff = () => R.ants.some((b) => b.getOff && b.leaving && Math.abs(b.group.position.x - DOOR_X) < 2.6) || R.outside.some((b) => R.t - (b.offAt ?? -9) < 0.9);
// Over the gap: the same ant now belongs to the platform, and heads off along it.
function stepOff(a) {
  if (!R) return;
  R.exch.delete(a); a.getOff = false; a.leaving = false; a.offAt = R.t;
  if (a.lateRush) { a.lateRush = false; bubble(a, pick(['Made it!', 'Phew!']), 2.5); note('They made it off, just. Somebody held the doors.', 'fun'); }
  R.ants = R.ants.filter((b) => b !== a);
  if (!R.platGroup || !R.platGroup.parent) { a.group.parent && a.group.parent.remove(a.group); return; }
  R.platGroup.attach(a.group); R.outside.push(a);
  const p = a.group.position, dir = Math.random() < 0.5 ? -1 : 1, rain = R.platRain;
  // straight out between the people waiting either side of the door, then away along the platform
  walk(a, [[p.x + rnd(-0.25, 0.25), rnd(-2.9, -3.4)]], (b) => {
    if (rain) b.setUmbrella(true);
    walk(b, [[b.group.position.x + dir * rnd(12, 20), rnd(-3.4, -4.4)]], (c) => c.group.parent && c.group.parent.remove(c.group));
  });
}
// The same ant steps from the platform into the carriage.
function stepIn(a) {
  ride.scene.attach(a.group); a.spot = null; a.toDoor = false;
  R.outside = R.outside.filter((b) => b !== a); R.plats = R.plats.filter((b) => b !== a);
  addInside(a);
}
function dwellExchange() {
  // some get off, people on the platform get on
  const r = R, code = R.train.calls[R.idx].code, inLondon = !!st(code).london, morning = G.clock % 86400 < 12 * 3600;
  const offP = inLondon ? (morning ? 0.45 : 0.2) : 0.12;
  // seated passengers getting off: aisle seats first; a window seat's neighbour may have to let them out
  for (const a of R.ants.filter((a) => a !== R.main && a.seated && !a.leaving && !a.makingWay && (a.offNext || Math.random() < offP))) {
    a.getOff = true; R.exch.add(a);
    setTimeout(() => { if (R === r && R.ants.includes(a) && a.getOff) leaveSeat(a, walkOut); }, rnd(0, 1800) + (a.seat.win ? 700 : 0));
  }
  const wasPacked = R.standing.length > 6;
  let excused = false;
  for (const a of R.standing.filter((b) => b.offNext || Math.random() < offP * 1.5)) {
    walkOut(a);
    if (wasPacked && !excused) { excused = true; bubble(a, pick(['Excuse me, this is my stop!', 'Sorry! Sorry! Sorry!', 'Coming through!']), 2.5); }
  }
  // people on the platform near the door, as many as will fit, wait either side of it to get on
  const d = DOOR_X - R.plat.obj.position.x;
  const want = Math.round(2 + crowd() * 7 + (inLondon && !morning ? 4 : 0));
  const room = Math.max(0, MAX_STAND - R.standing.length) + ride.interior.seats.filter((s) => claimable(s)).length;
  const near = R.plats.filter((a) => a.group.parent === R.platGroup && !a.boarding && Math.abs(a.group.position.x - d) < 16)
    .sort((p, q) => Math.abs(p.group.position.x - d) - Math.abs(q.group.position.x - d));
  const boarders = near.slice(0, Math.min(want, room));
  if (want > room && near.length > boarders.length) { const a = near[boarders.length]; setTimeout(() => a.group.parent && bubble(a, pick(['I’ll wait for the next one...', 'Not a hope.', 'Is the next one cancelled too?']), 3), 2500); }
  R.doorLocal = d; R.boardQ = boarders.slice(); R.boardT = 0.6;
  for (const a of boarders) {
    a.boarding = true; R.exch.add(a); a.setUmbrella(false);
    const side = Math.sign(a.group.position.x - d) || pick([-1, 1]);
    const spot = freeSpot(() => [d + side * rnd(0.8, 2.1), rnd(-2.6, -3.2)], boarders.filter((b) => b.spot), R.platGroup.userData.posts, 0.66);
    a.spot = spot;
    walk(a, [spot], (b) => { b.yaw = Math.atan2(d - spot[0], -1.8 - spot[1]); });
  }
}
// The next one in the queue steps up to the door and on.
function goAboard(a) {
  if (!a || !a.boarding || a.group.parent !== R.platGroup) return;
  const d = R.doorLocal, r = R;
  a.toDoor = true;
  const on = () => {
    if (R !== r || !a.boarding || a.group.parent !== R.platGroup) return; // told to wait for the next train meanwhile
    if (Math.hypot(a.group.position.x - d, a.group.position.z + 1.72) > 0.4) { approach([]); return; } // jostled away from the door
    stepIn(a);
    walk(a, [[DOOR_X + rnd(-0.12, 0.12), -1.0]], () => { if (R !== r) return; R.exch.delete(a); a.boarding = false; boardInside(a); }, 'stand', 0.3);
  };
  // up to the door, then on as soon as the doorway is clear (whoever went before has moved in)
  const approach = (via) => walk(a, [...via, [d + rnd(-0.06, 0.06), -1.72]], () => {
    if (R !== r) return;
    if (doorwayClear()) on(); else waitFor(doorwayClear, on, 3);
  }, 'stand', 0.25);
  approach([[d + rnd(-0.12, 0.12), -2.3]]);
}
// Boarders still on the platform give up and wait there instead.
function stopBoarding() {
  R.boardQ = [];
  for (const a of [...R.exch]) if (a.boarding && a.group.parent !== ride.scene) {
    R.exch.delete(a); a.boarding = false; a.spot = null; a.toDoor = false;
    const p = a.group.position; walk(a, [[p.x + rnd(-0.6, 0.6), rnd(-2.7, -3.3)]], (b) => { b.yaw = rnd(-1, 1); });
  }
}
// The doors are closing (it has taken far too long): boarders still on the platform stay there, and
// anyone not yet in the doorway on the way out has missed their stop. Those still getting out of a
// seat find out when they reach the aisle (see walkOut).
function abandonExchange() {
  stopBoarding();
  for (const a of [...R.exch]) {
    R.exch.delete(a);
    if (a.group.parent !== ride.scene || a === R.main || a.boarding) continue; // through the door: carries on in
    if (a.group.position.z < WALL_Z + 0.05) continue; // as good as off
    a.getOff = false; // a pending leaver stays in its seat
    if (a.leaving && walking(a) && !a.seat) missedStop(a);
  }
}
function missedStop(a, line) {
  if (a.rushSpeed) { a.speed = a.rushSpeed; a.rushSpeed = 0; }
  // held doors for a late rusher that closed before they got there (lateRealise): off at the next stop
  if (a.lateRush) { a.offNext = true; note('Too late: the doors closed in their face. Next stop, then back again.', 'fun'); }
  a.leaving = false; a.getOff = false; a.lateRush = false; R.exch.delete(a); release(a);
  const spot = standSpot(); a.spot = spot; if (!R.standing.includes(a)) R.standing.push(a);
  walk(a, route(a.group.position, spot), (b) => { b.yaw = rnd(-0.6, 0.6); });
  if (line !== '') bubble(a, line || pick(['Wait! That was my stop!', 'Oh no. Oh no no no.', 'Can you open the doors, please?!']), 3);
}
function boardInside(a) {
  if (!R) return;
  let free = ride.interior.seats.filter((s) => claimable(s) && Math.abs(s.x) < 14);
  if (!free.length && R.standing.length >= MAX_STAND) free = ride.interior.seats.filter((s) => claimable(s, true) && s !== R.bagSeat);
  if (free.length) {
    // one of the seats nearest the door
    const s = pick(free.sort((p, q) => Math.abs(p.x - DOOR_X) - Math.abs(q.x - DOOR_X)).slice(0, 7)); s.ant = a; a.seat = s;
    walk(a, route(a.group.position, [seatX(s), WALK_Z]), () => { if (a.seat === s && !a.leaving) climbIn(a, s); });
    return;
  }
  const spot = standSpot(); a.spot = spot; R.standing.push(a);
  walk(a, route(a.group.position, spot), (b) => { b.yaw = rnd(-0.6, 0.6); });
  G.stats.maxStand = Math.max(G.stats.maxStand || 0, R.standing.length);
  if (!R.toldBusy && R.standing.length > 4) { R.toldBusy = true; note('It’s standing room only now.'); }
  // the classic: someone squeezing on at the door shouts at everyone further in
  if (!R.shouted && R.standing.length >= 5) {
    R.shouted = true; bubble(a, pick(MOVE_DOWN), 3);
    const r = R;
    setTimeout(() => {
      if (R !== r) return;
      const far = R.standing.filter((b) => b !== a && Math.abs(b.group.position.x - DOOR_X) > 3);
      if (far.length) bubble(pick(far), pick(MOVE_REPLY), 3);
      if (R.standing.length > 12 && Math.random() < 0.5) announce('Customers boarding, please move right down inside the carriage and use all the available space. Please do not obstruct the doors.', 'warn');
    }, 2600);
  }
}
// Somewhere to stand: along the aisle or either side of the doorway (its middle stays clear for
// people getting on and off), never right in front of your ant, clear of poles and everyone else.
function standSpot() {
  const mx = seatX(R.mainSeat), poles = ride.interior.poles;
  const taken = R.ants.filter((b) => b !== R.main && !b.seat).map((b) => b.spot || b.home || [b.group.position.x, b.group.position.z]);
  const aisle = () => [pick([rnd(-8, mx - 1), rnd(mx + 1, 8)]), rnd(AISLE_Z0 + 0.06, AISLE_Z1 - 0.06)];
  for (let k = 0; k < 40; k++) {
    const c = Math.random() < 0.3 ? [DOOR_X + pick([-1, 1]) * rnd(0.45, VEST - 0.12), rnd(VEST_Z0 + 0.08, AISLE_Z0 + 0.3)] : aisle();
    if (Math.abs(c[0] - mx) < 0.95 || (Math.abs(c[0] - DOOR_X) < 0.55 && c[1] > AISLE_Z0)) continue;
    if (poles.some(([x, z, r]) => Math.hypot(x - c[0], z - c[1]) < r + BODY_R + 0.04)) continue;
    if (taken.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 2 * BODY_R + 0.04)) continue;
    return c;
  }
  return aisle();
}
// When the doors are about to close on a packed train, somebody always makes a dash for it.
function lastMinuteDash() {
  if (!R || R.dashTried || R.idx === R.startIdx) return false;
  R.dashTried = true;
  if (R.standing.length < (G.level === 'chaos' ? 3 : 7) || R.standing.length >= MAX_STAND + 2) return false;
  const d = DOOR_X - R.plat.obj.position.x, r = R;
  const cand = R.plats.filter((a) => a.group.parent === R.platGroup && !a.boarding && !walking(a) && Math.abs(a.group.position.x - d) > 2.5 && Math.abs(a.group.position.x - d) < 9);
  if (!cand.length) return false;
  const a = pick(cand), speed = a.speed; a.boarding = true; a.speed *= 1.8; a.setUmbrella(false); R.exch.add(a);
  bubble(a, pick(['Hold the doors!', 'Wait! I can fit!', 'Breathe in, everyone!']), 2.5);
  walk(a, [[d + rnd(-0.1, 0.1), -2.3], [d, -1.72]], () => {
    if (R !== r) return;
    stepIn(a);
    const spot = [DOOR_X + rnd(-0.3, 0.3), VEST_Z0 + rnd(0.04, 0.16)]; a.spot = spot; R.standing.push(a);
    walk(a, [spot], () => { R.exch.delete(a); a.boarding = false; a.speed = speed; a.yaw = Math.PI; }, 'stand', 0.15);
    setTimeout(() => { if (R !== r) return; const b = R.standing.find((x) => x !== a && Math.abs(x.group.position.x - DOOR_X) < 2) || pick(R.standing.filter((x) => x !== a)); if (b) bubble(b, pick(['Oof! My coffee!', 'You did NOT fit.', 'There’s another one in four minutes, you know!']), 3); }, 1800);
  }, 'stand', 0.25);
  return true;
}
// The doors start to beep and somebody looks up from their phone (or wakes with a start): this is
// their stop! About half make it, with the doors held while they squeeze out. The rest reach the
// doors just as they shut, and get off at the next stop to come back again. Returns whether the
// doors are being held.
function lateRealise() {
  if (!R || R.lateTried === R.idx || !R.events.late.includes(R.idx)) return false;
  R.lateTried = R.idx;
  const cand = R.ants.filter((a) => a !== R.main && a.seated && !a.leaving && !a.getOff && !a.makingWay && !a.claim && Math.abs(a.group.position.x) < 7);
  if (!cand.length) return false;
  const sleepers = cand.filter((a) => a.sleep), a = pick(sleepers.length && Math.random() < 0.7 ? sleepers : cand), r = R;
  const here = shortName(R.train.calls[R.idx].code), dozed = a.sleep, made = Math.random() < 0.5;
  a.rushSpeed = a.speed; a.speed *= 1.8;
  bubble(a, dozed ? pick(['Huh? Wha—? MY STOP!', `Is this ${here}?! IT IS!`]) : pick([`Wait, is this ${here}?!`, 'Oh! That’s my stop!', 'Sorry! Sorry! This is me!']), 2.5);
  note(dozed ? `Someone has just woken up and realised this is ${here}, their stop.` : `Someone has just looked up from their phone and realised this is ${here}, their stop.`, 'fun');
  if (made) {
    a.getOff = true; a.lateRush = true; R.exch.add(a);
    leaveSeat(a, walkOut);
    return true;
  }
  // too late: the doors shut while they are still on their way, and the train pulls out
  const idx = R.idx; let missed = false;
  const miss = () => {
    if (missed || R !== r) return; missed = true; a.offNext = true;
    const line = pick(['Noooo! Open the doors!', '*presses the door button. Repeatedly.*', 'You have GOT to be kidding me.']);
    if (!a.seated && !a.climb && !a.makingWay) missedStop(a, line); else bubble(a, line, 3); // still getting out of the seat: stands once out (below)
    note('Too late: the doors closed in their face. Next stop, then back again.', 'fun');
    setTimeout(() => R === r && R.ants.includes(a) && bubble(a, pick(['Right. I’ll just go back one, then.', 'Every. Single. Time.']), 3), 4500);
  };
  leaveSeat(a, () => {
    if (R !== r) return;
    if (missed) { missedStop(a, ''); return; }
    walk(a, route(a.group.position, [DOOR_X + rnd(-0.1, 0.1), -0.95]), miss, 'stand', 0.3);
  });
  waitFor(() => R.idx !== idx || R.phase !== 'dwell', miss, 1e6);
  return false;
}
function updateRide(dt, dts) {
  R.t += dt;
  const capMult = Math.min(G.paused ? 0 : effMult(), 3);
  G.key = false; G.lock = !!R.leaving;
  if (R.phase === 'dwell') {
    G.key = true;
    R.dwellT = (R.dwellT || 0) + dt;
    if (R.doorDir === 1) { R.doorK = Math.min(1, R.doorK + dt / 1.2); setInteriorDoors(ride.interior, R.doorK); if (R.doorK >= 1 && !R.exchanged) { R.exchanged = true; if (R.idx !== R.startIdx) dwellExchange(); } }
    // boarders step up one at a time, once those getting off by the door are out (or it's taking far too long)
    if (R.boardQ.length && (R.boardT -= dt) <= 0 && [...R.exch].filter((b) => b.toDoor).length < 2 && !goingOut() && (R.dwellT > 25 || !gettingOff())) { R.boardT = 0.55; goAboard(R.boardQ.shift()); }
    if (G.clock >= R.dwellUntil && !R.leaving) {
      if (R.doorDir === 1) {
        // the doors stay open while anyone is still getting on or off (within reason), and then
        // somebody makes a dash for it
        if (R.exch.size && R.holdT < 30) { R.holdT += dt; G.clock = R.dwellUntil; }
        else if (!R.exch.size && lastMinuteDash()) G.clock = R.dwellUntil;
        else if (!R.exch.size && lateRealise()) G.clock = R.dwellUntil;
        else { abandonExchange(); R.doorDir = -1; sound.doors(false); }
      }
      if (R.doorDir === -1) {
        R.doorK = Math.max(0, R.doorK - dt / 1.2); setInteriorDoors(ride.interior, R.doorK);
        if (R.doorK <= 0) { R.exchanged = false; R.doorDir = 1; G.clock = Math.max(G.clock, R.dwellUntil); const nx = R.train.calls[R.idx + 1]; drawPIS('Next stop', st(nx.code).name); startSegment(); }
        else G.clock = Math.min(G.clock, R.dwellUntil + 2);
      }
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
  // passengers in the carriage, then those on the platforms outside (each platform its own crowd)
  R.ants = R.ants.filter((a) => a.group.parent === ride.scene);
  crowdStep(R.ants, dt, insideWorld);
  for (let i = R.waits.length - 1; i >= 0; i--) { const w = R.waits[i]; w.t += dt; if (w.t >= w.max || w.cond()) { R.waits.splice(i, 1); w.fn(); } }
  R.outside = R.outside.filter((a) => a.group.parent && a.group.parent.parent);
  const plats = new Map();
  for (const a of R.outside) { const g = a.group.parent; if (!plats.has(g)) plats.set(g, []); plats.get(g).push(a); }
  for (const [g, list] of plats) crowdStep(list, dt, { posts: g.userData.posts || [], bounds: platBounds });
  for (const a of R.ants) if (a.sleep && a.seated) { a.P.eyes.forEach((e) => (e.scale.y = 0.15)); a.P.head.rotation.z = 0.25; }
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
    if (m.done || p < m.at || R.phase === 'hold' || (m.k === 'lurch' && R.phase !== 'run')) continue;
    m.done = true; moment(m.k);
  }
}
// Someone seated in view who is awake and isn't already busy with music or a phone call.
function randomSeated() { const s = R.ants.filter((a) => a !== R.main && a.seated && !a.leaving && !a.getOff && !a.sleep && !a.groove && !a.onCall && Math.abs(a.group.position.x) < 6); return s.length ? pick(s) : null; }
// People who turn up mid-journey come along the aisle from out of sight.
function fromAisle(a, x, z = WALK_Z + 0.2) { addInside(a, x < 0 ? -9.5 : 9.5, z); return a; }
// The nearest other passenger to `a` (your ant if nobody else is around), to answer back.
function neighbour(a) {
  const p = a.group.position, d = (b) => Math.hypot(b.group.position.x - p.x, b.group.position.z - p.z);
  const c = R.ants.filter((b) => b !== a && b !== R.main && !b.leaving && !b.sleep && b.group.parent === ride.scene).sort((x, y) => d(x) - d(y));
  return c.length && d(c[0]) < 5 ? c[0] : R.main;
}
// Loud phone calls, one side of the conversation for the whole carriage: c is the caller, m your
// ant and o whoever is sitting nearest.
const CALLS = [
  { note: 'Someone is having a very loud phone call.', script: (here) => [['c', 'HELLO? I’M ON THE TRAIN!'], ['c', 'No, the TRAIN. T-R-A-I-N.'], ['c', `We’re just leaving ${here}...`], ['c', 'You’re breaking up!'], ['m', '...']] },
  { note: 'A business call is happening. Loudly. The whole carriage is now in the meeting.', script: () => [['c', 'Yeah, let’s take that offline.'], ['c', 'Can we circle back on the Q3 numbers?'], ['o', '*tuts*'], ['c', 'Love that. I’ll action it when I land.'], ['m', 'When you LAND? This is a train!']] },
  { note: 'Someone is on a video call. On speaker. The whole carriage has met their mum.', speaker: true, script: () => [['c', 'MUM? CAN YOU SEE ME?'], ['c', 'No, you’re upside down.'], ['c', 'Mum, you’re on mute.'], ['c', 'MUM. YOU’RE. ON. MUTE.'], ['m', 'Headphones exist...']] },
  { note: 'Someone is chatting on the phone in the quiet coach.', script: () => [['c', 'Hiya! Yeah, I’m on the train!'], ['c', 'Nothing really, just bored.'], ['o', 'Excuse me, this is the quiet coach.'], ['c', 'Oh! I’ll be quick.'], ['c', 'ANYWAY, as I was saying...'], ['o', '*tuts*']] },
  { note: 'Some top-quality gossip is being shared with the whole carriage.', script: () => [['c', 'And THEN she said...'], ['c', 'No, she did NOT!'], ['c', 'In front of everyone!'], ['c', 'Anyway, what are you having for tea?'], ['m', 'Wait, what did she SAY?!']] },
  { note: 'Someone on the phone is promising to be somewhere very soon. They will not be.', ok: (left) => left > 9, script: (here, left) => [['c', 'Yeah, nearly there!'], ['c', 'Five minutes, tops.'], ['c', 'I’m literally round the corner.'], ['m', `We’re ${left} minutes away...`]] },
  { note: 'Someone’s phone call keeps dropping out.', script: () => [['c', 'Hello? Hello?'], ['c', 'I said I’M ON THE—'], ['c', 'Can you hear me now?'], ['c', 'HELLO?'], ['o', 'We can all hear you.']] },
];
// Smelly or noisy food: what the eater says, what someone says back, and the note.
const SNACKS = [
  ['Mmm, egg sandwich', 'What is that smell?!', 'An egg sandwich has been opened. The whole carriage knows.'],
  ['Burger and chips!', 'Now I’m starving.', 'Someone has opened a hot burger and chips. The smell has reached every seat.'],
  ['*CRUNCH* *CRUNCH*', 'How loud are those crisps?!', 'Someone is eating the loudest packet of crisps ever made.'],
  ['Cold tuna pasta, lovely.', 'Tuna. On a train. Why?', 'A tub of tuna pasta has been opened. Bold.'],
];
function moment(k) {
  const main = R.main, r = R, mx = seatX(R.mainSeat);
  if (k === 'phone') {
    const a = randomSeated(); if (!a) return;
    const left = mins(R.train.calls[R.to].arr - G.clock), here = st(R.train.calls[R.idx].code).name;
    const ok = CALLS.map((c, i) => i).filter((i) => !R.calls.has(i) && (!CALLS[i].ok || CALLS[i].ok(left))); if (!ok.length) return;
    const n = pick(ok), call = CALLS[n], arm = a.P.arms[1], z0 = arm.rotation.z; R.calls.add(n);
    a.setHold('phone'); if (!call.speaker) arm.rotation.z = -1;
    const o = neighbour(a), who = { c: a, m: main, o };
    a.onCall = true;
    call.script(here, left).forEach(([w, l], i) => setTimeout(() => R === r && R.ants.includes(a) && !a.leaving && R.ants.includes(who[w]) && bubble(who[w], l, 2.8), i * 3000));
    setTimeout(() => { arm.rotation.z = z0; a.onCall = false; }, call.script(here, left).length * 3000);
    note(call.note, 'fun');
  }
  if (k === 'snack') {
    const a = randomSeated(); if (!a) return;
    const [say, reply, text] = pick(SNACKS); a.setHold('paper'); bubble(a, say, 3);
    setTimeout(() => { if (R !== r) return; bubble(Math.random() < 0.6 ? main : neighbour(a), reply, 3); }, 2500);
    note(text, 'fun');
  }
  if (k === 'music') {
    // tinny music leaking from someone's headphones, or played out loud from a phone, and a polite request
    const speaker = Math.random() < 0.3;
    const pool = R.ants.filter((a) => a !== main && a.seated && !a.leaving && !a.getOff && !a.sleep && !a.onCall && !a.groove && Math.abs(a.group.position.x) < 6 && (speaker || a.hat === 'phones' || a.hat === 'none'));
    const worn = pool.filter((a) => a.hat === 'phones'), a = pool.length ? pick(worn.length && !speaker ? worn : pool) : null; if (!a) return;
    if (speaker) a.setHold('phone'); else a.putOnPhones();
    a.groove = true;
    const tune = sound.leak(28, { pan: clamp(a.group.position.x / 12, -0.85, 0.85), level: speaker ? 0.8 : 0.45, speaker }); R.music.push(tune);
    bubble(a, speaker ? '♪ BOOM tss BOOM tss ♪' : '♪ tss tss tss ♪', 3, true);
    note(speaker ? 'Someone is playing music out loud from their phone. No headphones. Just vibes.' : 'Tinny music is leaking out of someone’s headphones. Tss tss tss.', 'fun');
    const asker = Math.random() < 0.5 ? main : neighbour(a), how = pick(['sorry', 'sorry', 'what', 'up']);
    const at = (s, fn) => setTimeout(() => R === r && R.ants.includes(a) && fn(), s * 1000);
    const stop = (v = 0) => { tune.level(v); if (!v) a.groove = false; };
    waitFor(() => !R.ants.includes(a), () => stop(), 1e6); // off at their stop, music and all
    at(4.5, () => bubble(asker, speaker ? 'Could you use headphones, please?' : 'Excuse me, could you turn that down, please?', 3));
    if (how === 'sorry') at(7.5, () => { bubble(a, pick(['Oh! Sorry!', 'Sorry, I didn’t realise!', 'Oops. Sorry!']), 2.5); stop(); note('The music has been turned off. Peace returns.', 'fun'); });
    if (how === 'what') {
      at(7.5, () => bubble(a, 'WHAT?', 2));
      at(10, () => bubble(asker, speaker ? 'HEADPHONES. PLEASE.' : 'COULD. YOU. TURN. IT. DOWN?!', 3));
      at(13, () => { bubble(a, 'Oh! Sorry!', 2.5); stop(0.2); note('After a second, louder request, the music has been turned down. A bit.', 'fun'); });
    }
    if (how === 'up') {
      at(7.5, () => { bubble(a, '*turns it up*', 2.5, true); tune.level(1.6); });
      at(10, () => bubble(asker, '*tuts*', 2.5));
      at(10, () => note('Asked to turn the music down, they have turned it up.', 'fun'));
      at(12.5, () => bubble(main, 'Unbelievable.', 2.5));
    }
    setTimeout(() => stop(), 28000);
  }
  if (k === 'snorer') {
    const a = randomSeated(); if (!a) return;
    a.sleep = true; a.setHold(null);
    note('Someone has dozed off and is snoring. Loudly.', 'fun');
    [0, 3, 6].forEach((d, i) => setTimeout(() => R === r && a.sleep && a.group.parent && bubble(a, i === 2 ? 'ZZZZZZ' : 'Zzz', 2.6), d * 1000));
    setTimeout(() => R === r && bubble(Math.random() < 0.5 ? main : neighbour(a), pick(['Are they… snoring?', 'Someone give them a nudge!', 'Like a chainsaw...']), 3), 4500);
    setTimeout(() => { if (R !== r || !a.sleep || a.leaving) return; a.sleep = false; a.P.head.rotation.z = 0; bubble(a, pick(['Snrk! I wasn’t asleep!', 'Huh? Where are we?']), 3); }, 10500);
  }
  if (k === 'seeit') {
    announce('If you see something on this train that doesn’t look right, speak to staff or text the British Transport Police on 61016. We’ll sort it. See it. Say it. Sorted.');
    setTimeout(() => { if (R !== r) return; bubble(main, 'See it. Say it. Sorted.', 3, true); note('Your ant knows every word of the announcement by now.', 'fun'); }, 6000);
  }
  if (k === 'heating') {
    if (G.weather === 'snow' || Math.random() < 0.4) { note('The heating has given up. You can see your breath.', 'fun'); bubble(main, 'Brrr! Is the heating even on?', 3); }
    else { note('The heating is stuck on full blast. Coats are coming off all over the carriage.', 'fun'); bubble(main, 'It’s like a sauna in here!', 3); }
  }
  if (k === 'lurch') {
    // a sudden jolt, and somebody standing loses their footing
    const s = R.standing.filter((b) => !walking(b) && b.group.parent === ride.scene && Math.abs(b.group.position.x) < 7); if (!s.length) return;
    const a = pick(s); a.hop = !reduceMotion.matches; bubble(a, pick(['Whoa!', 'Sorry! Sorry!', 'Oof!']), 2);
    setTimeout(() => (a.hop = false), 900);
    setTimeout(() => { if (R !== r) return; const b = neighbour(a); bubble(b, pick(['Mind my coffee!', 'That was my foot!', 'Hold on to something!']), 3); }, 1600);
    note('The train lurched. A standing passenger briefly became everyone else’s problem.', 'fun');
  }
  if (k === 'nap') { main.sleep = true; note('Your ant has dozed off...', 'fun'); bubble(main, 'Zzz', 4); setTimeout(() => { if (R !== r || !main.sleep) return; main.sleep = false; main.P.head.rotation.z = 0; bubble(main, 'Wha—? Where are we?!', 3); }, 9000); }
  if (k === 'sunbeam') { const { day } = daylight(G.clock); if (day > 0.5 && G.weather === 'sunny') note('Low winter sun streams through the windows.', 'fun'); else note('Someone has put their bag on the seat next to them. Bold.', 'fun'); }
  if (k === 'weather') changeWeather();
  // busy-train moments
  if (k === 'rucksack') {
    const a = fromAisle(crowdAnt({ backpack: pick(['#3c6e47', '#b5452f', '#e0a000']) }), 1);
    const spot = [mx + 0.95, AISLE_Z0 + 0.1]; a.spot = spot; R.standing.push(a);
    walk(a, [spot], () => {
      a.yaw = Math.PI / 2; bubble(main, 'Your rucksack is in my face!', 3);
      setTimeout(() => R === r && bubble(a, pick(['Sorry, nowhere to put it!', 'What rucksack?', 'Sorry! Sorry!']), 3), 2600);
    });
    note('A rucksack has parked itself right next to your face.', 'fun');
  }
  if (k === 'armpit') {
    const near = R.standing.filter((b) => !walking(b) && Math.abs(b.group.position.x - mx) < 3.5);
    const a = near.length ? pick(near) : R.standing.length ? pick(R.standing) : null; if (!a) return;
    const arm = a.P.arms[1], z0 = arm.rotation.z; arm.rotation.z = -2.2; bubble(a, 'Sorry, just grabbing the rail...', 3);
    setTimeout(() => R === r && bubble(main, 'Personal space, anyone?', 3), 2800);
    setTimeout(() => { arm.rotation.z = z0; }, 8000);
    note('You are now very familiar with a stranger’s armpit.', 'fun');
  }
  if (k === 'suitcase') {
    const spot = standSpot(), a = fromAisle(crowdAnt({ hold: 'case' }), spot[0]); a.spot = spot; R.standing.push(a);
    walk(a, route(a.group.position, spot), () => {
      // off to the airport, or asking about a stop along the line (one this train calls at, or one it has passed)
      const airport = G.route.stations.GTW, place = airport ? 'Gatwick' : shortName(pick(R.train.calls.map((c) => c.code)));
      const yes = R.train.calls.slice(R.idx + 1).some((c) => (airport ? c.code === 'GTW' : shortName(c.code) === place));
      a.yaw = 0; bubble(a, airport ? 'Excuse me, is this the train to Gatwick?' : `Excuse me, does this train stop at ${place}?`, 3);
      setTimeout(() => { if (R !== r) return; const b = pick(R.standing.filter((x) => x !== a)); if (b) bubble(b, yes ? (airport ? 'It is! Good luck with that suitcase.' : 'It does! Good luck with that suitcase.') : airport ? 'Wrong way, I’m afraid!' : 'We’ve been through there already, I’m afraid!', 3); }, 2800);
    });
    note('Someone has brought a giant suitcase onto a rush-hour train.', 'fun');
  }
  // quiet-train moments
  if (k === 'feet') {
    const a = randomSeated(); if (!a) return;
    bubble(a, '*puts feet up on the seat*', 3);
    setTimeout(() => R === r && bubble(main, 'Feet. Off. The. Seat.', 3), 2600);
    note('The train is so empty that someone has put their feet up.', 'fun');
  }
  if (k === 'legroom') { bubble(main, 'A whole bay to myself!', 3); note('A whole bay to yourself. Legs: stretched. Bag: on its own seat.', 'fun'); }
  if (k === 'seat') {
    const s = R.bagSeat; if (!s || s.ant) return;
    const a = fromAisle(crowdAnt(), 1); s.ant = a; a.seat = s;
    walk(a, [[mx + 0.55, WALK_Z + 0.05]], () => {
      lookAt(a, main); bubble(a, 'Is anyone sitting here?', 3);
      setTimeout(() => {
        if (R !== r || s.ant !== a || a.leaving) return;
        bubble(main, 'No, go ahead!', 3); s.reserved = false;
        walk(a, [[seatX(s), WALK_Z]], () => { if (s.ant === a && !a.leaving) climbIn(a, s); });
      }, 2500);
    });
    note('Someone would like the seat next to you.', 'fun');
  }
  if (k === 'inspector') {
    const a = fromAisle(makeAnt({ hat: 'cap', cloth: stock().livery.lower, tie: stock().livery.stripe, body: '#4a3a33' }), 1, WALK_Z + 0.1);
    note('A ticket inspector is working through the train.', 'fun');
    walk(a, [[mx + 0.8, WALK_Z + 0.1]], () => {
      lookAt(a, main); bubble(a, `Tickets from ${shortName(G.journey.from)}, please!`, 3);
      setTimeout(() => { if (R !== r) return; main.setHold('phone'); bubble(main, 'Here you go!', 2.5); }, 2200);
      const leave = () => { if (R !== r) return; main.setHold(null); walk(a, [[-16, WALK_Z + 0.1]], () => ride.scene.remove(a.group)); };
      setTimeout(() => { if (R !== r) return; bubble(a, 'Thank you. Have a good day.', 2.5); if (G.level !== 'chaos') leave(); }, 5200);
      if (G.level !== 'chaos') return;
      // in total chaos, somebody nearby has no ticket at all
      setTimeout(() => { if (R !== r) return; const b = neighbour(a); if (b === main) { leave(); return; } bubble(a, 'And yours, please?', 2.5);
        setTimeout(() => R === r && R.ants.includes(b) && bubble(b, pick(['Ticket? I thought this was a bus.', '*pretends to be asleep*', 'I… left it in my other coat.', 'My dog ate it.']), 3), 2400);
        setTimeout(() => { if (R !== r) return; bubble(a, 'That’ll be a penalty fare, then.', 3); note('Someone without a ticket has been caught. Penalty fare issued.', 'fun'); }, 5200);
        setTimeout(leave, 8000);
      }, 7600);
    });
  }
  if (k === 'pigeon') {
    addPigeon(); note('A pigeon has boarded the train. It does not have a ticket.', 'fun');
    setTimeout(() => { if (R !== r) return; const a = randomSeated(); if (a) { a.hop = true; bubble(a, 'Eek!', 2); setTimeout(() => (a.hop = false), 1500); } }, 2000);
  }
  // ---- total chaos only ----
  if (k === 'flock') {
    // a whole family of pigeons, flapping up and down the carriage
    addPigeon(4, 0.6); addPigeon(1, 0.75, 2); addPigeon(6, 0.5, 4);
    note('Three pigeons have boarded. They seem to know exactly where they are going.', 'fun');
    const ants = R.ants.filter((a) => a !== main && a.group.parent === ride.scene && !a.sleep && Math.abs(a.group.position.x) < 7).sort(() => Math.random() - 0.5).slice(0, 3);
    ants.forEach((a, i) => setTimeout(() => { if (R !== r || !a.group.parent) return; a.hop = !reduceMotion.matches; bubble(a, pick(['Eek!', 'Get it OFF me!', 'Not in my hair!', 'Shoo! SHOO!']), 2, i > 0); setTimeout(() => (a.hop = false), 1200); }, 1500 + i * 1300));
    setTimeout(() => R === r && bubble(main, 'Is that… a whole family of pigeons?', 3), 5500);
  }
  if (k === 'party') {
    // a party in full voice, all the way along the aisle
    const xmas = G.date.getMonth() === 11, n = 3 + Math.floor(Math.random() * 3), side = pick([-1, 1]);
    const songs = xmas ? ['♪ Jingle bells! Jingle bells! ♪', '♪ We wish you a merry Christmas! ♪', '♪ Deck the halls! Fa la la la la! ♪', '♪ Oh what fun it is to ride! ♪'] : ['♪ La la la! ♪', '♪ Here we go, here we go! ♪', '♪ Ole, ole ole ole! ♪'];
    const party = Array.from({ length: n }, (_, i) => { const a = makeAnt({ hat: xmas ? 'santa' : pick(['cap', 'beanie', 'bowler']), hold: i % 2 ? 'coffee' : null }); addInside(a, side * (9.5 + i * 0.9), WALK_Z + rnd(0.1, 0.3)); a.speed *= 0.75; return a; });
    for (const a of party) walk(a, [[-side * 16, WALK_Z + 0.2]], () => ride.scene.remove(a.group), 'stand', 0.5);
    setTimeout(() => { for (const a of party) if (a.group.parent === ride.scene && R === r) ride.scene.remove(a.group); }, 45000); // don't let them get stuck in a crowd for ever
    for (let i = 0; i < 6; i++) setTimeout(() => { const a = party[i % n]; if (R === r && a.group.parent) bubble(a, pick(songs), 2.4, i % 2 === 1); }, 800 + i * 2400);
    setTimeout(() => R === r && bubble(main, G.clock % 86400 < 12 * 3600 ? 'It’s not even lunchtime...' : 'Some of us have work tomorrow.', 3), 6500);
    note(xmas ? 'An office Christmas party has spilled into the carriage, in full voice. They have clearly been going since last night.' : 'A hen party is parading down the carriage, singing. Nobody asked.', 'fun');
  }
  if (k === 'spill') {
    const pool = R.ants.filter((a) => a !== main && a.group.parent === ride.scene && !a.leaving && !a.getOff && !a.sleep && !a.onCall && !walking(a) && !a.climb && Math.abs(a.group.position.x) < 6);
    const a = pool.length ? pick(pool) : null; if (!a) return;
    a.setHold('coffee'); a.hop = !reduceMotion.matches; setTimeout(() => (a.hop = false), 700);
    bubble(a, pick(['NOOO! My flat white!', 'Whoops! Hot hot HOT!', 'That was a five-pound coffee!']), 2.8);
    setTimeout(() => { if (R !== r) return; bubble(neighbour(a), pick(['It’s all over my shoes!', 'My trousers! My WORK trousers!', 'Napkin, anyone? Anyone?']), 3); }, 2200);
    setTimeout(() => R === r && a.group.parent && a.setHold(null), 2600);
    note(pick(['A coffee has gone flying. The floor is now a latte.', 'Someone’s coffee has escaped. Three people are now wearing it.']), 'fun');
  }
  if (k === 'row') {
    // two passengers fall out over something very small, as loudly as possible
    const a = randomSeated(); if (!a) return; const b = neighbour(a); if (b === main) return;
    const [text, lines] = pick(ROWS), who = { a, b, m: main };
    lines.forEach(([w, l], i) => setTimeout(() => R === r && R.ants.includes(who[w]) && bubble(who[w], l, 2.8, l.startsWith('*')), i * 2800));
    note(text, 'fun');
  }
  if (k === 'wrongtrain') {
    const a = randomSeated(); if (!a) return; const b = neighbour(a);
    const names = R.train.calls.map((c) => st(c.code).name), place = pick(['Penzance', 'Aberdeen', 'Paris', 'the seaside', 'Holyhead', 'Skegness'].filter((p) => !names.some((n) => n.includes(p))));
    bubble(a, `This train goes to ${place}, right?`, 3);
    setTimeout(() => R === r && R.ants.includes(b) && bubble(b, pick(['No. Very much no.', `It goes to ${R.train.destination}.`, 'Not even slightly.']), 3), 2600);
    setTimeout(() => { if (R !== r || !R.ants.includes(a)) return; bubble(a, pick(['*quietly panics*', 'I’ve been on here for AN HOUR.', 'Oh no. Oh no no no.']), 3, true); a.offNext = true; }, 5400);
    note(`Someone has just found out that this train does not go to ${place}.`, 'fun');
  }
  if (k === 'proposal') {
    const a = randomSeated(); if (!a) return; const b = neighbour(a); if (b === main) return;
    const yes = Math.random() < 0.75;
    note('Someone is getting down on one knee in the aisle...', 'fun');
    bubble(a, '*gets down on one knee*', 2.6, true);
    setTimeout(() => R === r && R.ants.includes(a) && bubble(a, 'Will you… marry me?', 3), 2600);
    setTimeout(() => { if (R !== r || !R.ants.includes(b)) return; bubble(b, yes ? 'YES! Yes yes yes!' : 'We’ve been on two dates!', 3); if (yes) { a.hop = b.hop = !reduceMotion.matches; setTimeout(() => (a.hop = b.hop = false), 1600); } }, 5400);
    setTimeout(() => {
      if (R !== r) return;
      if (!yes) { bubble(main, 'Awkward...', 3); note('It was a no. Everyone else stares very hard at their phones.', 'fun'); return; }
      const fans = R.ants.filter((x) => x !== a && x !== b && x !== main && x.group.parent === ride.scene && !x.sleep && Math.abs(x.group.position.x) < 7).sort(() => Math.random() - 0.5).slice(0, 3);
      fans.forEach((x, i) => setTimeout(() => R === r && x.group.parent && bubble(x, pick(['*applause*', 'Aww!', 'Congratulations!', '*whoops*']), 2.5, i > 0), i * 500));
      bubble(main, 'Aww! That’s lovely.', 3); note('They said yes! The whole carriage is applauding.', 'fun');
    }, 8200);
  }
  if (k === 'busker') {
    const side = pick([-1, 1]), a = fromAisle(crowdAnt({ hold: 'guitar', hat: 'beanie' }), side), spot = [mx + side * 1.1, WALK_Z + 0.25];
    note('A busker has boarded, with a guitar and an optimistic smile.', 'fun');
    walk(a, [spot], () => {
      if (R !== r) return;
      lookAt(a, main); a.strum = true;
      const tune = sound.leak(13, { pan: clamp(spot[0] / 12, -0.85, 0.85), level: 0.9, speaker: true }); R.music.push(tune);
      const at = (s, fn) => setTimeout(() => R === r && a.group.parent && fn(), s * 1000);
      bubble(a, '♪ *strums the only three chords they know* ♪', 3.5, true);
      at(4, () => bubble(a, '♪ Ohhh, baaaby... ♪', 3));
      at(8, () => { tune.level(0); a.strum = false; bubble(a, 'Any spare change? I take cards!', 3); });
      at(10.5, () => bubble(main, 'I literally only have a train ticket.', 3));
      at(13, () => { bubble(a, 'Your loss!', 2.5); walk(a, [[-side * 16, WALK_Z + 0.2]], () => ride.scene.remove(a.group), 'stand', 0.5); });
    }, 'stand', 0.3);
  }
}
// Arguments over very small things: the note, then who says what (a and b, with m your ant).
const ROWS = [
  ['An argument has broken out over the armrest. Nobody is making eye contact.', [['a', 'That’s my armrest.'], ['b', 'Says who?'], ['a', 'Says the elbow that was here first.'], ['b', '*elbow shove*'], ['a', '*elbow shove back*'], ['m', '*stares very hard out of the window*']]],
  ['A war has broken out over the window blind.', [['a', '*pulls the blind down*'], ['b', '*pulls it back up*'], ['a', 'The sun is in my eyes!'], ['b', 'I want to see the view!'], ['a', '*pulls it down again*'], ['m', 'This could go on all day.']]],
  ['Two passengers are arguing about who gets the plug socket.', [['a', 'You’ve been charging that for an hour.'], ['b', 'It’s on four percent!'], ['a', 'I’m on TWO percent!'], ['b', '*unplugs it, plugs it back in*'], ['m', 'Mine died an hour ago. I’ve made my peace.']]],
  ['Someone has opened the window. Someone else has closed it. This will go on.', [['a', '*opens the window*'], ['b', 'It’s freezing out there!'], ['a', 'It’s stuffy in here!'], ['b', '*closes the window*'], ['a', '*opens it again*'], ['m', 'I can’t feel my ears.']]],
];
// A pigeon pottering about the carriage floor and flapping up now and then: from x0 metres past
// the door, at speed `sp`, `ph` seconds into its wander.
function addPigeon(x0 = 4, sp = 0.6, ph = 0) {
  const pg = makePigeon(), r = R;
  pg.position.set(DOOR_X, 0, -0.2 + rnd(-0.1, 0.25)); ride.scene.add(pg); R.props.push(pg);
  let t = ph; const f = (dt) => { t += dt; pg.position.x = DOOR_X + Math.sin(t * sp) * 5 + x0; pg.position.y = Math.abs(Math.sin(t * 6)) * 0.15 + (Math.sin(t * 0.9) > 0.85 ? 1.2 : 0); pg.rotation.y = Math.cos(t * sp) > 0 ? Math.PI / 2 : -Math.PI / 2; if (t > 25 + ph) { ride.scene.remove(pg); r.extra = r.extra.filter((x) => x !== f); } };
  (R.extra ||= []).push(f);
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
  // the journey strip and status follow a journey only while one is under way (not in the menu)
  if (!G.journey || (G.mode !== 'platform' && G.mode !== 'ride')) return;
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
  // on a long journey only every few stops is named (always the first and last), so the names fit
  // (the strip is at most 760px wide less its margins, as in #hud and #strip, and may still be hidden)
  const width = ui.strip.clientWidth || Math.min(760, innerWidth - 128) - 38;
  const i0 = ci(t, J.from), i1 = ci(t, J.to), every = Math.max(1, Math.ceil((i1 - i0) * 95 / Math.max(280, width)));
  for (let i = i0; i <= i1; i++) {
    const c = t.calls[i], el = document.createElement('div'); el.className = 'strip-stop';
    el.style.left = ((i - i0) / (i1 - i0) * 100).toFixed(2) + '%';
    const named = i === i0 || i === i1 || ((i - i0) % every === 0 && i1 - i >= every);
    el.innerHTML = `<span class="dot"></span>${named ? `<span class="lbl">${shortName(c.code)}</span>` : ''}`;
    ui.strip.append(el);
  }
  const m = document.createElement('div'); m.className = 'strip-train'; m.setAttribute('aria-hidden', 'true'); ui.strip.append(m); lastStrip = '';
}
let boardKey = '';
function updateBoard() {
  if (!P || P.phase !== 'wait' && P.phase !== 'approach' && P.phase !== 'doors') { ui.board.hidden = true; if (ui.board.classList.contains('open')) openPanel(ui.board, boardBtn, false); return; }
  const list = upcoming(3).slice(0, 3), key = list.map((x) => x.t.id + x.s.delay + x.s.cancelled).join() + Math.floor(G.clock / 30);
  ui.board.hidden = false;
  if (key === boardKey) return; boardKey = key;
  const rows = list.map((x, n) => {
    const dep = x.t.calls[x.i].dep, exp = x.s.cancelled ? 'Cancelled' : x.s.delay ? 'Exp ' + fmt(dep + x.s.delay) : 'On time';
    return `<li class="${x.s.cancelled ? 'cx' : x.s.delay ? 'late' : ''}"><span>${['1st', '2nd', '3rd'][n]}</span><span>${fmt(dep)}</span><span>${x.t.destination}</span><span>${exp}</span></li>`;
  }).join('');
  const first = list.find((x) => !x.s.cancelled);
  $('board-body').innerHTML = `<h2>${st(P.code).name}${P.station.platform ? ' · Platform ' + P.station.platform : ''}</h2><ol>${rows}</ol>` + (first ? `<p class="calling"><span>Calling at:</span> ${callingList(first.t, first.i)}</p>` : '');
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); // first, so that one bad frame cannot stop the game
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
  trainSounds(dt);
  if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) { if (bannerAuto) openPanel(ui.banner, annBtn, false); if (!ui.banner.classList.contains('open')) ui.banner.hidden = true; } }
  updateHUD();
}
// The running sound of the train you're on, and of trains seen from the platform: the one that
// stops (heard coming before it's in sight, then braking, standing and pulling away) and any that
// doesn't. All fade out while paused.
function trainSounds(dt) {
  let onboard = null, stop = null, express = null;
  if (!G.paused && G.mode === 'ride' && R) {
    const m = R.move, acc = R.phase !== 'run' || !m ? 0 : R.braking ? -1 : G.clock - m.t0 < m.ta ? 1 : 0;
    onboard = { v: R.v, roll: R.v * Math.min(effMult(), 3), acc, tunnel: R.inTunnel, hum: 0.6 };
  } else if (!G.paused && G.mode === 'platform' && P) {
    const near = (x, len) => clamp(0, x, x + len); // the nearest bit of a train to the camera
    if (P.train) {
      const n = near(P.train.group.position.x, P.train.length), approach = P.phase === 'approach', leaving = P.phase === 'leaving';
      const v = approach ? 180 * (1 - clamp((G.clock - (P.arr - P.approachT)) / P.approachT, 0, 1)) / P.approachT : leaving ? 1.8 * P.leaveT : 0;
      stop = { v, roll: v * (approach ? Math.min(effMult(), 3) : 1), acc: approach ? -1 : leaving ? 1 : 0, level: 1 / (1 + (n / 30) ** 2), pan: clamp(n / 40, -1, 1), hum: 0.5 };
    } else if (P.phase === 'wait' && P.svc) {
      const lead = trainArrives(P.svc) - P.approachT - G.clock;
      if (lead > 0 && lead < 10) stop = { v: 13, roll: 13, level: 0.5 * (1 - lead / 10), pan: 0.85 };
    }
    if (P.express) {
      const e = P.express, n = near(e.x, e.tr.length);
      express = { v: 42, roll: 42, level: 1.3 / (1 + (Math.hypot(n, 8) / 30) ** 2), pan: clamp(n / 40, -1, 1), doppler: n < 0 ? 1.07 : n > 0 ? 0.94 : 1 };
    }
  }
  sound.train('ride', onboard, dt); sound.train('stop', stop, dt); sound.train('express', express, dt);
}

// ---------- menu, start, summary ----------
const form = $('menu-form');
function fillMenu() {
  const r = G.route;
  $('route').innerHTML = ROUTES.map((x, i) => `<option value="${i}"${x === r ? ' selected' : ''}>${x.name}</option>`).join('');
  const all = Object.keys(r.stations).sort((a, b) => st(a).km - st(b).km);
  $('from').innerHTML = all.filter((c) => reach(c).length).map((c) => `<option value="${c}"${c === r.defaultFrom ? ' selected' : ''}>${st(c).name}</option>`).join('');
  fillTo(r.defaultTo);
  $('timetable').textContent = r.timetableLabel;
  const now = new Date(), t = now.getHours() * 3600 + now.getMinutes() * 60;
  const start = t > 5 * 3600 && t < 21 * 3600 ? t : 7.75 * 3600;
  if (!$('start').value) $('start').value = fmt(start); // a new route keeps the time already chosen
  previewTrain();
}
// Stations a direct train goes to from `from`, in line order.
function reach(from) {
  const out = new Set();
  for (const t of TRAINS) { const a = ci(t, from); if (a >= 0) for (const c of t.calls.slice(a + 1)) out.add(c.code); }
  return [...out].sort((a, b) => st(a).km - st(b).km);
}
// The To menu offers the stations a train goes to from From, grouped by direction, keeping the
// station `want` when given, otherwise the current choice when it still fits, otherwise the far end of the line.
function fillTo(want) {
  const r = G.route, from = $('from').value, km = st(from).km, keep = $('to').value, opts = reach(from);
  const south = opts.filter((c) => st(c).km > km), north = opts.filter((c) => st(c).km < km).reverse();
  const sel = [want, keep, south[south.length - 1], north[north.length - 1]].find((c) => opts.includes(c));
  const group = (label, list) => list.length ? `<optgroup label="${label}">${list.map((c) => `<option value="${c}"${c === sel ? ' selected' : ''}>${st(c).name}</option>`).join('')}</optgroup>` : '';
  const ends = Object.keys(r.stations).sort((a, b) => st(a).km - st(b).km);
  $('to').innerHTML = group(`Towards ${st(ends[ends.length - 1]).name}`, south) + group(`Towards ${st(ends[0]).name}`, north);
}
// The next few trains from the chosen time, to pick from: a fast one or a stopping one.
// The pick (G.pick, a train id) stays chosen while it is still on the list.
const NEXT_TRAINS = 4;
const menuTrains = () => trainsFrom($('from').value, $('to').value, toSec($('start').value || '08:00'), NEXT_TRAINS);
function previewTrain() {
  const from = $('from').value, to = $('to').value, list = menuTrains();
  const out = $('next-train');
  if (!list.length) { G.pick = null; out.innerHTML = '<p class="next">No trains found.</p>'; return; }
  if (!list.some((t) => t.id === G.pick)) G.pick = list[0].id;
  const multi = new Set(list.map((t) => t.operator)).size > 1;
  out.innerHTML = list.map((t) => {
    const a = t.calls[ci(t, from)], b = t.calls[ci(t, to)], n = ci(t, to) - ci(t, from) - 1;
    const stops = n === 0 ? 'non-stop' : n === 1 ? '1 stop' : `${n} stops`;
    return `<label><input type="radio" name="train" value="${t.id}"${t.id === G.pick ? ' checked' : ''}>`
      + `<span><strong>${fmt(a.dep)}</strong> to ${t.destination}${multi ? ` · ${t.operator}` : ''}</span>`
      + `<span class="sub">Arrives ${shortName(to)} ${fmt(b.arr)}${a.dep >= 86400 ? ' (tomorrow)' : ''} · ${mins(b.arr - a.dep)} min · ${stops}</span></label>`;
  }).join('');
}
function pickWeather() {
  const v = $('weather').value; if (v !== 'random') return v;
  const m = G.date.getMonth(), winter = m === 11 || m < 2;
  const bag = winter ? ['sunny', 'sunny', 'cloudy', 'cloudy', 'cloudy', 'rain', 'rain', 'rain', 'snow', 'fog'] : ['sunny', 'sunny', 'sunny', 'cloudy', 'cloudy', 'rain', 'rain', 'fog'];
  return pick(bag);
}
function startGame() {
  const from = $('from').value, to = $('to').value, start = toSec($('start').value || '08:00');
  const list = menuTrains(), picked = Math.max(0, list.findIndex((t) => t.id === G.pick)), train = list[picked]; if (!train) return;
  const dep = train.calls[ci(train, from)].dep;
  sound.unlock(); // always from a click or key press, as browsers require before any sound
  G.dir = st(to).km > st(from).km ? 1 : -1;
  G.level = form.elements.level.value; G.weather = pickWeather(); G.svc.clear(); G.hadBreakdown = false; G.stock = null;
  // a later train than the first: arrive at most ten minutes before it, and let the earlier ones go
  G.clock = picked ? Math.min(Math.max(start, dep - 10 * 60), dep - 60) : Math.min(start, dep - 60);
  G.journey = { from, to, train, plannedArr: train.calls[ci(train, to)].arr, plannedDep: train.calls[ci(train, from)].dep };
  G.stats = { events: [], trains: [], cancelled: 0, actualArr: null, weather: G.weather, maxStand: 0 };
  // trains cancelled in the last 45 minutes have left their passengers on the platform
  G.backlog = 0;
  const gone = trainsFrom(from, to, G.clock - 45 * 60, 6).filter((t) => t.calls[ci(t, from)].dep < G.clock && svcFor(t).cancelled);
  for (const t of gone) { svcFor(t).announced = true; G.backlog++; }
  ui.log.innerHTML = ''; buildStrip(); setSpeed(G.mult); setPaused(false);
  ui.menu.hidden = true; ui.summary.hidden = true; ui.hud.hidden = false; ui.controls.hidden = false;
  fade(() => {
    G.mode = 'platform'; clearRide(); R = null; enterPlatform(from, picked ? { pick: train.id, pickDep: dep } : {});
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
  ui.summary.hidden = false; ui.controls.hidden = true; ui.board.hidden = true; ui.banner.hidden = true; closePanels(); annBtn.hidden = true; $('again').focus({ preventScroll: true }); ui.summary.querySelector('.card').scrollTop = 0;
}

// ---------- wiring ----------
for (const m of SPEEDS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'speed'; b.dataset.speed = m; b.textContent = m + '×'; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => setSpeed(m)); $('speeds').append(b); }
ui.pause.addEventListener('click', () => setPaused(!G.paused));
ui.skip.addEventListener('click', skip);
$('autoslow').addEventListener('change', (e) => (G.autoSlow = e.target.checked));
const soundBox = $('sound'); soundBox.checked = sound.on;
// The control panel folds away to a single button (remembered between visits).
const ctlToggle = $('ctl-toggle');
function setControls(open, save = true) {
  ui.controls.classList.toggle('collapsed', !open); ctlToggle.setAttribute('aria-expanded', String(open));
  const label = open ? 'Hide controls' : 'Show controls'; ctlToggle.setAttribute('aria-label', label); ctlToggle.title = label + ' (C)';
  if (save) store.set('commute-controls', open ? 'open' : 'closed');
}
setControls(store.get('commute-controls', 'open') !== 'closed', false);
ctlToggle.addEventListener('click', () => setControls(ui.controls.classList.contains('collapsed')));
soundBox.addEventListener('change', () => sound.setOn(soundBox.checked));
form.addEventListener('submit', (e) => { e.preventDefault(); startGame(); });
for (const id of ['from', 'to', 'start']) $(id).addEventListener('input', previewTrain);
$('next-train').addEventListener('change', (e) => { if (e.target.name === 'train') G.pick = e.target.value; });
// a new starting station: its own platform behind the menu, and only later stations to go to
$('from').addEventListener('change', () => { fillTo(); previewTrain(); if (G.mode === 'menu') { clearBubbles(); enterPlatform($('from').value, { preview: true }); P.phase = 'preview'; } });
// another line: its own trains, stations and carriage (the ride scene is built afresh for it)
$('route').addEventListener('change', (e) => { G.route = ROUTES[+e.target.value]; TRAINS = parseTrains(G.route); G.svc.clear(); G.journey = null; G.stock = null; G.pick = null; ride.scene = null; fillMenu(); showMenu(); });
$('again').addEventListener('click', () => { startGame(); });
$('change').addEventListener('click', () => { ui.summary.hidden = true; ui.hud.hidden = true; ui.controls.hidden = true; G.mode = 'menu'; showMenu(); });
$('menu-btn').addEventListener('click', () => { if (confirm('Leave this journey and go back to the start screen?')) { G.mode = 'menu'; ui.hud.hidden = true; ui.controls.hidden = true; ui.summary.hidden = true; ui.board.hidden = true; clearRide(); R = null; showMenu(); } });
addEventListener('keydown', (e) => {
  if (G.mode === 'menu' || e.target.closest('input, select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); setPaused(!G.paused); }
  const n = '123456'.indexOf(e.key); if (n >= 0) setSpeed(SPEEDS[n]);
  if (e.key === 's' || e.key === 'S') skip();
  if (e.key === 'c' || e.key === 'C') setControls(ui.controls.classList.contains('collapsed'));
  if (e.key === 'm' || e.key === 'M') { soundBox.checked = !soundBox.checked; sound.setOn(soundBox.checked); }
  if (e.key === '+' || e.key === '=') setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(G.mult) + 1)]);
  if (e.key === '-') setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(G.mult) - 1)]);
});
function showMenu() {
  clearBubbles();
  G.clock = toSec($('start').value || '08:00'); G.weather = 'sunny'; G.backlog = 0;
  enterPlatform($('from').value, { preview: true }); P.phase = 'preview';
  ui.menu.hidden = false; ui.board.hidden = true; ui.banner.hidden = true; closePanels(); annBtn.hidden = true; annBtn.classList.remove('new'); ui.log.innerHTML = ''; $('start-btn').focus();
}

fillMenu();
resize();
showMenu();
$('loading').hidden = true;
requestAnimationFrame(frame);
window.__commute = { G, get P() { return P; }, get R() { return R; }, ride, skip, setSpeed };
