// Low-poly toon models for Commute Simulator: chibi ants, trains, stations and lineside scenery.
// Everything is built from a handful of shared unit geometries, scaled, so it stays light.
import * as THREE from 'three';

const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 20, 14),
  lowSphere: new THREE.SphereGeometry(1, 10, 7),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 12),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  umbrella: new THREE.ConeGeometry(1, 1, 8, 1, true),
  torus: new THREE.TorusGeometry(1, 0.32, 8, 20),
  ring: new THREE.TorusGeometry(1, 0.12, 6, 18),
  plane: new THREE.PlaneGeometry(1, 1),
};
// A triangular prism for pitched roofs: ridge along x.
geo.roof = (() => {
  const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.lineTo(-0.5, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5); g.rotateY(Math.PI / 2); return g;
})();

const tones = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat);
tones.minFilter = tones.magFilter = THREE.NearestFilter; tones.needsUpdate = true;

const mats = new Map();
// Shared toon material. `glow` materials ignore fog and light (lamps, lit windows, signals).
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  let m = mats.get(key);
  if (!m) {
    if (o.glow) m = new THREE.MeshBasicMaterial({ color, fog: false, transparent: !!o.opacity, opacity: o.opacity ?? 1 });
    else if (o.basic) m = new THREE.MeshBasicMaterial({ color, side: o.side ?? THREE.FrontSide, transparent: !!o.opacity, opacity: o.opacity ?? 1, depthWrite: o.opacity ? false : true });
    else m = new THREE.MeshToonMaterial({ color, gradientMap: tones, transparent: !!o.opacity, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, depthWrite: o.opacity ? false : true });
    mats.set(key, m);
  }
  return m;
}
// House windows that light up after dark: one shared material, switched by setNight().
export const litWindow = new THREE.MeshBasicMaterial({ color: '#2a3446', fog: true });
export function setNight(n) { litWindow.color.set(n > 0.5 ? '#ffd27a' : '#3a4658'); litWindow.fog = n <= 0.5; litWindow.needsUpdate = true; }

const outlineMat = new THREE.MeshBasicMaterial({ color: '#221a24', side: THREE.BackSide });

export function mesh(g, color, sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(geo[g], color instanceof THREE.Material ? color : mat(color, o));
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m;
}
const outline = (m, k = 1.07) => { const o = new THREE.Mesh(m.geometry, outlineMat); o.scale.setScalar(k); m.add(o); return m; };

// ---------- text labels (signs, screens) ----------
export function labelTexture(lines, { w = 512, h = 128, bg = '#262b5c', fg = '#ffffff', font = '600 56px system-ui, sans-serif', align = 'center', pad = 24 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.draw = (ls) => {
    const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    const arr = Array.isArray(ls) ? ls : [ls];
    arr.forEach((l, i) => {
      const L = typeof l === 'string' ? { text: l } : l;
      x.font = L.font || font; x.fillStyle = L.color || fg; x.textAlign = L.align || align; x.textBaseline = 'middle';
      const tx = (L.align || align) === 'left' ? pad : (L.align || align) === 'right' ? w - pad : w / 2;
      let size = L.text; while (x.measureText(size).width > w - pad * 2 && x.font.match(/(\d+)px/)) { const px = +x.font.match(/(\d+)px/)[1] - 2; x.font = x.font.replace(/\d+px/, px + 'px'); }
      x.fillText(L.text, tx, L.y ?? h * (i + 0.5) / arr.length);
    });
    t.needsUpdate = true;
  };
  t.userData.draw(lines); return t;
}
export function sign(text, w, h, o) {
  const t = labelTexture(text, o);
  const m = new THREE.Mesh(geo.plane, new THREE.MeshBasicMaterial({ map: t }));
  m.scale.set(w, h, 1); m.userData.tex = t; return m;
}

// ---------- chibi ants ----------
const ANT_COLOURS = ['#b7472a', '#3b2a26', '#8a4b2a', '#c26a2e', '#5a3a2e', '#2f2a35', '#9b3b3b', '#6b4a3a', '#a85d38', '#423033'];
const CLOTHES = ['#2b6cb0', '#c53030', '#2f855a', '#d69e2e', '#6b46c1', '#dd6b20', '#319795', '#4a5568', '#b83280', '#2c5282'];
const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];

export function makeAnt(o = {}) {
  const r = Math.random;
  const body = o.body || pick(ANT_COLOURS), dark = new THREE.Color(body).multiplyScalar(0.6).getStyle();
  const g = new THREE.Group(), root = new THREE.Group(); g.add(root);
  const P = {}; // parts
  P.abd = outline(mesh('sphere', body, 0.21, 0.19, 0.25, 0, 0.4, -0.24));
  P.thorax = outline(mesh('sphere', body, 0.15, 0.17, 0.14, 0, 0.42, 0));
  root.add(P.abd, P.thorax);
  // head
  P.head = new THREE.Group(); P.head.position.set(0, 0.86, 0.02); root.add(P.head);
  P.head.add(outline(mesh('sphere', body, 0.35, 0.32, 0.32), 1.05));
  P.eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * 0.13, 0.0, 0.27); P.head.add(e);
    e.add(mesh('sphere', '#16121c', 0.085, 0.1, 0.05));
    e.add(mesh('sphere', '#ffffff', 0.03, 0.03, 0.02, s * 0.02 + 0.015, 0.035, 0.04, { basic: true }));
    e.add(mesh('sphere', '#ffffff', 0.014, 0.014, 0.01, -0.02, -0.03, 0.045, { basic: true }));
    P.eyes.push(e);
    P.head.add(mesh('sphere', '#f08aa0', 0.05, 0.03, 0.01, s * 0.22, -0.1, 0.255, { opacity: 0.75 }));
  }
  P.mouth = mesh('sphere', '#2a1a1e', 0.035, 0.016, 0.01, 0, -0.11, 0.315); P.head.add(P.mouth);
  P.ant = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.12, 0.25, 0.02); a.rotation.z = -s * 0.35; P.head.add(a);
    a.add(mesh('cyl', dark, 0.018, 0.26, 0.018, 0, 0.13, 0));
    const b = new THREE.Group(); b.position.y = 0.26; b.rotation.x = 0.7; a.add(b);
    b.add(mesh('cyl', dark, 0.016, 0.2, 0.016, 0, 0.1, 0));
    b.add(mesh('sphere', dark, 0.045, 0.045, 0.045, 0, 0.21, 0));
    P.ant.push(a);
  }
  // arms (pivot at shoulder), stubby middle legs, legs (pivot at hip)
  P.arms = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.14, 0.5, 0.02); a.rotation.z = s * 0.25; root.add(a);
    a.add(mesh('cyl', dark, 0.04, 0.24, 0.04, 0, -0.12, 0));
    a.add(mesh('sphere', dark, 0.06, 0.06, 0.06, 0, -0.26, 0));
    P.arms.push(a);
    root.add(mesh('cyl', dark, 0.025, 0.14, 0.025, s * 0.17, 0.36, -0.06).rotateZ(s * 1.1));
  }
  P.legs = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 0.08, 0.3, 0); root.add(l);
    l.add(mesh('cyl', dark, 0.045, 0.2, 0.045, 0, -0.12, 0));
    l.add(mesh('sphere', dark, 0.07, 0.045, 0.1, 0, -0.26, 0.03));
    P.legs.push(l);
  }
  // outfit
  const cloth = o.cloth || pick(CLOTHES);
  const extras = new THREE.Group(); root.add(extras);
  if (o.scarf) { extras.add(mesh('torus', o.scarf, 0.14, 0.14, 0.16, 0, 0.6, 0.01).rotateX(Math.PI / 2)); extras.add(mesh('box', o.scarf, 0.07, 0.2, 0.03, 0.07, 0.5, 0.15).rotateZ(0.2)); }
  else if (o.tie || (o.tie === undefined && r() < 0.3)) { extras.add(mesh('cone4', o.tie || cloth, 0.04, 0.16, 0.02, 0, 0.44, 0.145).rotateX(Math.PI)); }
  if (o.backpack) extras.add(outline(mesh('box', o.backpack, 0.24, 0.26, 0.12, 0, 0.5, -0.15)));
  const hat = o.hat ?? (r() < 0.45 ? pick(['beanie', 'cap', 'bowler', 'phones', 'santa', 'none']) : 'none');
  if (hat === 'beanie') { P.head.add(mesh('sphere', cloth, 0.3, 0.2, 0.3, 0, 0.15, -0.01)); P.head.add(mesh('sphere', '#ffffff', 0.07, 0.07, 0.07, 0, 0.36, 0)); }
  if (hat === 'santa') { P.head.add(mesh('cone', '#c8102e', 0.27, 0.42, 0.27, 0, 0.35, -0.03).rotateZ(0.25)); P.head.add(mesh('torus', '#ffffff', 0.25, 0.25, 0.25, 0, 0.17, -0.01).rotateX(Math.PI / 2)); P.head.add(mesh('sphere', '#ffffff', 0.07, 0.07, 0.07, -0.13, 0.52, -0.03)); }
  if (hat === 'cap') { P.head.add(mesh('sphere', cloth, 0.3, 0.17, 0.3, 0, 0.17, 0)); P.head.add(mesh('box', cloth, 0.26, 0.02, 0.2, 0, 0.18, 0.28)); }
  if (hat === 'bowler') { P.head.add(mesh('cyl', '#1d1b22', 0.38, 0.02, 0.38, 0, 0.2, 0)); P.head.add(mesh('sphere', '#1d1b22', 0.22, 0.17, 0.22, 0, 0.21, 0)); }
  if (hat === 'phones') { P.head.add(mesh('ring', '#1f1f28', 0.33, 0.33, 0.6, 0, 0.04, 0)); for (const s of [-1, 1]) P.head.add(mesh('cyl', cloth, 0.08, 0.06, 0.08, s * 0.33, -0.02, 0).rotateZ(Math.PI / 2)); }
  if (o.glasses || (o.glasses === undefined && r() < 0.2)) for (const s of [-1, 1]) P.head.add(mesh('ring', '#222', 0.1, 0.1, 0.1, s * 0.13, 0, 0.31));
  // held props: phone, coffee, newspaper, briefcase, umbrella
  P.props = {};
  const hand = (i) => P.arms[i];
  P.props.phone = mesh('box', '#22232b', 0.09, 0.14, 0.02, 0, -0.3, 0.04); hand(1).add(P.props.phone);
  P.props.coffee = new THREE.Group(); P.props.coffee.add(mesh('cyl', '#f4efe6', 0.05, 0.12, 0.05), mesh('cyl', o.cupLid || '#2e7d5b', 0.052, 0.025, 0.052, 0, 0.07, 0)); P.props.coffee.position.set(0, -0.3, 0.05); hand(0).add(P.props.coffee);
  P.props.paper = mesh('box', '#e9e4d6', 0.32, 0.22, 0.01, 0.12, -0.3, 0.1); hand(0).add(P.props.paper);
  P.props.case = new THREE.Group(); P.props.case.add(outline(mesh('box', '#5b3a24', 0.24, 0.17, 0.07, 0, -0.38, 0))); hand(0).add(P.props.case);
  P.props.umbrella = new THREE.Group();
  P.props.umbrella.add(mesh('cyl', '#333', 0.012, 1.15, 0.012, 0, 0.5, 0));
  P.props.umbrella.add(mesh('umbrella', o.brolly || pick(['#1f4e9a', '#c53030', '#222831', '#2f855a', '#d69e2e', '#b83280']), 0.62, 0.28, 0.62, 0, 1.12, 0, { side: THREE.DoubleSide }));
  P.props.umbrella.position.set(0.16, 0.5, 0.08); root.add(P.props.umbrella);
  for (const k in P.props) P.props[k].visible = false;

  const ant = {
    group: g, root, P, body, pose: 'stand', hold: null, t: r() * 10, blinkAt: 1 + r() * 3, speed: 1.4 + r() * 0.4, main: !!o.main,
    setHold(what) { this.hold = what; for (const k in P.props) P.props[k].visible = k === what; },
    setUmbrella(on) { P.props.umbrella.visible = on; },
    look: 0, // extra head turn
  };
  g.userData.ant = ant;
  if (o.hold) ant.setHold(o.hold);
  return ant;
}

// Per-frame animation. dt in real seconds. `walk` speed or pose decides the limbs.
export function animateAnt(a, dt, calm) {
  a.t += dt;
  const P = a.P, t = a.t;
  // blink
  a.blinkAt -= dt;
  const blink = a.blinkAt < 0 && a.blinkAt > -0.12;
  if (a.blinkAt < -0.12) a.blinkAt = 2 + Math.random() * 4;
  for (const e of P.eyes) e.scale.y = blink ? 0.15 : 1;
  const sway = calm ? 0 : 1;
  P.ant[0].rotation.x = Math.sin(t * 2.1) * 0.12 * sway; P.ant[1].rotation.x = Math.sin(t * 2.1 + 1) * 0.12 * sway;
  P.head.rotation.y = a.look + Math.sin(t * 0.5) * 0.08 * sway;
  let armX = [0, 0], legX = [0, 0], bob = 0, rootY = 0;
  if (a.pose === 'walk') {
    const w = Math.sin(t * 11);
    legX = [w * 0.7, -w * 0.7]; armX = [-w * 0.6, w * 0.6]; bob = Math.abs(Math.cos(t * 11)) * 0.04;
  } else if (a.pose === 'sit') {
    legX = [-1.35, -1.35]; rootY = 0.15; bob = Math.sin(t * 1.6) * 0.006;
  } else { bob = Math.sin(t * 1.8) * 0.01 * sway; }
  if (a.hold === 'phone') armX[1] = -1.2;
  if (a.hold === 'paper') { armX[0] = -1.25; armX[1] = -1.25; }
  if (a.hold === 'coffee') armX[0] = a.pose === 'walk' ? -0.5 : -0.9;
  if (a.P.props.umbrella.visible) armX[1] = -0.5;
  if (a.wave) { armX[1] = -2.6 + Math.sin(t * 9) * 0.3; }
  if (a.hop) bob += Math.abs(Math.sin(t * 8)) * 0.12;
  P.arms[0].rotation.x = armX[0]; P.arms[1].rotation.x = armX[1];
  P.legs[0].rotation.x = legX[0]; P.legs[1].rotation.x = legX[1];
  a.root.position.y = rootY + bob;
}

// ---------- trains ----------
// Front cab at local x = 0, cars run towards +x. Floor level is y = 0; z = 0 is the centre line.
export function makeTrain(cfg, { cars = cfg.cars, side = 1, label = 'thameslink' } = {}) {
  const L = cfg.livery, g = new THREE.Group(), doors = [];
  const CAR = 20, W = 2.8, hz = side * W / 2; // hz: the side facing the camera
  for (let i = 0; i < cars; i++) {
    const c = new THREE.Group(); c.position.x = i * CAR; g.add(c);
    const len = CAR - 0.35, cx = CAR / 2;
    c.add(mesh('box', L.lower, len, 0.8, W, cx, -0.15, 0));
    c.add(mesh('box', L.body, len, 2.75, W, cx, 1.62, 0));
    c.add(mesh('box', '#c9ccd3', len - 0.4, 0.3, W - 0.4, cx, 3.1, 0));
    c.add(mesh('box', L.stripe, len, 0.16, 0.02, cx, 0.33, hz));
    c.add(mesh('box', L.accent, len, 0.05, 0.02, cx, 0.45, hz));
    // bogies
    for (const bx of [3, CAR - 3]) { c.add(mesh('box', '#2a2a30', 2.6, 0.45, W - 0.5, bx, -0.75, 0)); for (const wx of [-0.8, 0.8]) c.add(mesh('cyl', '#3a3a42', 0.42, 0.1, 0.42, bx + wx, -0.85, hz * 0.8).rotateX(Math.PI / 2)); }
    // windows between and beyond the doors
    const dxs = [5, 15];
    const spans = [[0.8, dxs[0] - 1.25], [dxs[0] + 1.25, dxs[1] - 1.25], [dxs[1] + 1.25, CAR - 0.8]];
    if (i === 0) spans[0][0] = 4.6;
    for (const [a, b] of spans) {
      const n = Math.max(1, Math.round((b - a) / 2.3)), ww = (b - a) / n;
      for (let k = 0; k < n; k++) c.add(mesh('box', L.window, ww - 0.25, 1.05, 0.04, a + ww * (k + 0.5), 1.72, hz));
    }
    for (const dx of dxs) {
      c.add(mesh('box', L.doorEdge, 1.7, 2.25, 0.03, dx, 1.12, hz));
      c.add(mesh('box', '#1d2130', 1.45, 2.05, 0.035, dx, 1.05, hz));
      const lv = [], panel = (s) => { const p = new THREE.Group(); p.add(mesh('box', L.body, 0.72, 2.02, 0.05)); p.add(mesh('box', L.window, 0.34, 0.75, 0.02, -s * 0.08, 0.45, 0.03)); p.add(mesh('box', L.stripe, 0.72, 0.08, 0.02, 0, -0.72, 0.03)); p.position.set(dx + s * 0.37, 1.05, hz + side * 0.04); c.add(p); return p; };
      lv.push(panel(-1), panel(1));
      c.add(mesh('cyl', '#3ee07a', 0.05, 0.02, 0.05, dx + 0.95, 1.1, hz + side * 0.03, { glow: true }).rotateX(Math.PI / 2));
      doors.push({ x: i * CAR + dx, leaves: lv, open: 0 });
    }
    if (i % 3 === 1 && label) { const s = sign([{ text: label, font: '700 64px system-ui, sans-serif' }], 2.8, 0.42, { w: 512, h: 80, bg: L.body, fg: L.lower }); s.position.set(10, 2.62, hz + side * 0.03); if (side < 0) s.rotation.y = Math.PI; c.add(s); }
    if (i === 2) { const p = new THREE.Group(); p.add(mesh('box', '#555', 0.1, 0.7, 0.1, 0, 0.35, 0).rotateZ(0.6), mesh('box', '#555', 0.1, 0.7, 0.1, 0.38, 0.35, 0).rotateZ(-0.6), mesh('box', '#333', 0.2, 0.05, 1.4, 0.2, 0.62, 0)); p.position.set(10, 3.25, 0); c.add(p); }
  }
  // cab noses
  const nose = (x, dir) => {
    const n = new THREE.Group(); n.position.x = x; g.add(n);
    n.add(mesh('box', L.cab, 1.6, 2.4, W - 0.15, -dir * 0.1, 1.2, 0));
    n.add(mesh('box', L.cab, 1.4, 1.2, W - 0.3, -dir * 0.6, 2.5, 0).rotateZ(dir * 0.45));
    n.add(mesh('box', '#0e1018', 1.2, 0.75, W - 0.4, -dir * 0.75, 2.35, 0).rotateZ(dir * 0.45));
    n.add(mesh('box', '#f0d200', 0.1, 0.9, 1.4, -dir * 0.9, 0.75, 0));
    for (const s of [-0.85, 0.85]) n.add(mesh('sphere', dir > 0 ? '#fffbe0' : '#ff3030', 0.12, 0.1, 0.12, -dir * 0.92, 0.25, s, { glow: true }));
  };
  nose(0, 1); nose(cars * CAR - 0.35, -1);
  g.userData = { doors, length: cars * CAR };
  return { group: g, doors, length: cars * CAR };
}
export function setDoors(train, k) { for (const d of train.doors) { d.open = k; d.leaves[0].position.x = d.x % 20 - 0.37 - 0.72 * k; d.leaves[1].position.x = d.x % 20 + 0.37 + 0.72 * k; } }

// ---------- people-free props ----------
export function tree(kind = 'oak', s = 1, winter = true) {
  const g = new THREE.Group();
  const green = winter ? pick(['#4f6b3a', '#5b7340', '#3f5a34']) : pick(['#3f7d3a', '#4d8a3c', '#2f6b34']);
  if (kind === 'pine') { g.add(mesh('cyl', '#5a3d2b', 0.18 * s, 1.2 * s, 0.18 * s, 0, 0.6 * s, 0)); g.add(mesh('cone', '#2e4f36', 1.1 * s, 3.2 * s, 1.1 * s, 0, 2.6 * s, 0)); }
  else if (kind === 'bare') { g.add(mesh('cyl', '#5e4636', 0.2 * s, 3 * s, 0.2 * s, 0, 1.5 * s, 0)); for (const a of [-0.7, 0.5, 1.6]) g.add(mesh('cyl', '#5e4636', 0.08 * s, 1.6 * s, 0.08 * s, Math.cos(a) * 0.5 * s, 2.8 * s, Math.sin(a) * 0.3 * s).rotateZ(Math.cos(a) * 0.6)); g.add(mesh('lowSphere', '#6d5a4a', 1.4 * s, 1.1 * s, 1.2 * s, 0, 3.4 * s, 0, { opacity: 0.35 })); }
  else { g.add(mesh('cyl', '#5a3d2b', 0.22 * s, 1.8 * s, 0.22 * s, 0, 0.9 * s, 0)); g.add(mesh('lowSphere', green, 1.4 * s, 1.25 * s, 1.3 * s, 0, 2.5 * s, 0)); g.add(mesh('lowSphere', green, 0.9 * s, 0.8 * s, 0.9 * s, 0.7 * s, 3.1 * s, 0.2)); }
  return g;
}
const BRICKS = ['#9a4b32', '#a5583c', '#8a5a44', '#b06a48', '#7d4a37', '#c9b79c', '#e8e0d0'];
export function house({ w = 6, h = 5, d = 6, brick = pick(BRICKS), roof = pick(['#5b3b33', '#3f3b45', '#6d4234', '#4a4a52']), floors = 2 } = {}) {
  const g = new THREE.Group();
  g.add(mesh('box', brick, w, h, d, 0, h / 2, 0));
  g.add(mesh('roof', roof, w + 0.3, h * 0.5, d + 0.5, 0, h, 0));
  for (let f = 0; f < floors; f++) for (let k = 0; k < Math.max(1, Math.round(w / 2.6)); k++) {
    const n = Math.max(1, Math.round(w / 2.6)), x = -w / 2 + w * (k + 0.5) / n;
    const m = new THREE.Mesh(geo.box, litWindow); m.scale.set(0.9, 1, 0.05); m.position.set(x, h * (f + 0.55) / floors, d / 2 + 0.02); g.add(m);
  }
  g.add(mesh('box', '#5a4a44', 0.5, 1.2, 0.5, w * 0.3, h + h * 0.4, 0));
  return g;
}
export function block({ w = 14, h = 20, d = 10, color = pick(['#8d8a86', '#b4aea4', '#6f7884', '#a3685a', '#d5d0c6', '#55606e']) } = {}) {
  const g = new THREE.Group(); g.add(mesh('box', color, w, h, d, 0, h / 2, 0));
  const cols = Math.max(2, Math.round(w / 3)), rows = Math.max(2, Math.round(h / 3.4));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (Math.random() < 0.8) { const m = new THREE.Mesh(geo.box, litWindow); m.scale.set(w / cols * 0.55, 1.4, 0.05); m.position.set(-w / 2 + w * (c + 0.5) / cols, h * (r + 0.5) / rows, d / 2 + 0.02); g.add(m); }
  return g;
}
export function mast(h = 6.5) {
  const g = new THREE.Group();
  g.add(mesh('box', '#6f757d', 0.22, h, 0.22, 0, h / 2 - 1.2, 0));
  g.add(mesh('box', '#6f757d', 0.08, 0.08, 3.6, 0, h - 1.6, 1.6));
  g.add(mesh('box', '#6f757d', 0.08, 0.08, 3.6, 0, h - 2.2, 1.6).rotateX(-0.12));
  return g;
}
export function lamp(on) {
  const g = new THREE.Group();
  g.add(mesh('cyl', '#2b2f3a', 0.07, 3.6, 0.07, 0, 1.8, 0));
  g.add(mesh('box', '#2b2f3a', 0.7, 0.12, 0.3, 0.25, 3.6, 0));
  g.add(mesh('box', on ? '#fff1c4' : '#dfe3e8', 0.55, 0.05, 0.22, 0.25, 3.53, 0, on ? { glow: true } : undefined));
  return g;
}
export function bench() {
  const g = new THREE.Group();
  g.add(mesh('box', '#2b2f5e', 1.8, 0.08, 0.45, 0, 0.45, 0), mesh('box', '#2b2f5e', 1.8, 0.4, 0.06, 0, 0.72, -0.2));
  for (const s of [-0.75, 0.75]) g.add(mesh('box', '#555', 0.06, 0.45, 0.4, s, 0.22, 0));
  return g;
}
// A station name board on two posts. Faces +z.
export function nameBoard(text, w = 4.2, onPosts = true) {
  const g = new THREE.Group();
  const s = sign([{ text, font: '600 60px system-ui, sans-serif' }], w, 0.62, { w: 1024, h: 150, bg: '#262b5c', fg: '#ffffff' }); s.position.y = onPosts ? 2.4 : 0; g.add(s);
  g.add(mesh('box', '#1b1e40', w + 0.12, 0.74, 0.05, 0, s.position.y, -0.03));
  if (onPosts) for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) g.add(mesh('box', '#1b1e40', 0.1, 2.4, 0.1, x, 1.2, -0.06));
  return g;
}
export { geo, pick };
