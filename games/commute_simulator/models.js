// Low-poly toon models for Commute Simulator: chibi ants, trains, stations and lineside scenery.
// Everything is built from a handful of shared unit geometries, scaled, so it stays light.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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

// A box with rounded edges, for upholstery and fittings. One geometry per size, shared.
const rgeo = new Map();
export function rmesh(color, w, h, d, r, x = 0, y = 0, z = 0, o) {
  const key = [w, h, d, r].join();
  if (!rgeo.has(key)) rgeo.set(key, new RoundedBoxGeometry(w, h, d, 2, r));
  const m = new THREE.Mesh(rgeo.get(key), color instanceof THREE.Material ? color : mat(color, o));
  m.position.set(x, y, z); return m;
}
// Toon material with a texture, for patterned surfaces such as the carriage floor.
export const texMat = (map) => new THREE.MeshToonMaterial({ color: '#ffffff', map, gradientMap: tones });
// Train window glass in the livery's tint: lighter towards the top, with a soft diagonal sheen.
const glass = new Map();
function glassMat(col) {
  if (!glass.has(col)) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), base = new THREE.Color(col), tint = (k) => '#' + base.clone().lerp(new THREE.Color('#8fa4ba'), k).getHexString();
    const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, tint(0.32)); gr.addColorStop(0.6, tint(0.08)); gr.addColorStop(1, tint(0));
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    for (const [a, w, k] of [[8, 13, 0.1], [29, 4, 0.07]]) { x.fillStyle = `rgba(255,255,255,${k})`; x.beginPath(); x.moveTo(a, 64); x.lineTo(a + 22, 0); x.lineTo(a + 22 + w, 0); x.lineTo(a + w, 64); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    glass.set(col, texMat(t));
  }
  return glass.get(col);
}

// Soft contact shadow under each ant: one shared radial-gradient texture on a flat plane.
const shadowMat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(24,18,34,1)'); gr.addColorStop(0.45, 'rgba(24,18,34,0.75)'); gr.addColorStop(1, 'rgba(24,18,34,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
})();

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
  // the gaster hangs off a pivot at the waist, so a sitting ant can tip it back against the seat
  P.gaster = new THREE.Group(); P.gaster.position.set(0, 0.42, -0.06);
  P.abd = outline(mesh('sphere', body, 0.21, 0.19, 0.25, 0, -0.02, -0.18)); P.gaster.add(P.abd);
  P.thorax = outline(mesh('sphere', body, 0.15, 0.17, 0.14, 0, 0.42, 0));
  root.add(P.gaster, P.thorax);
  P.shadow = new THREE.Mesh(geo.plane, shadowMat); P.shadow.rotation.x = -Math.PI / 2; P.shadow.position.set(0, 0.02, -0.08); P.shadow.renderOrder = 1; g.add(P.shadow);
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
  if (hat === 'phones') addPhones(P.head, cloth);
  if (o.glasses || (o.glasses === undefined && r() < 0.2)) for (const s of [-1, 1]) P.head.add(mesh('ring', '#222', 0.1, 0.1, 0.1, s * 0.13, 0, 0.31));
  // held props: phone, coffee, newspaper, briefcase, umbrella, guitar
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
  // an acoustic guitar slung across the front, neck up to the left, for a busker
  P.props.guitar = new THREE.Group();
  P.props.guitar.add(outline(mesh('sphere', '#c8893e', 0.17, 0.15, 0.05)), outline(mesh('sphere', '#c8893e', 0.13, 0.12, 0.05, 0, 0.15, 0)));
  P.props.guitar.add(mesh('cyl', '#3b2414', 0.05, 0.01, 0.05, 0, 0.07, 0.048).rotateX(Math.PI / 2));
  P.props.guitar.add(mesh('box', '#5a3a1e', 0.05, 0.42, 0.03, 0, 0.44, 0), mesh('box', '#3b2414', 0.08, 0.1, 0.035, 0, 0.69, 0));
  P.props.guitar.add(mesh('box', '#ece6d8', 0.028, 0.6, 0.005, 0, 0.32, 0.05, { basic: true }), mesh('box', '#3b2414', 0.09, 0.02, 0.01, 0, -0.06, 0.05));
  P.props.guitar.position.set(0.05, 0.36, 0.2); P.props.guitar.rotation.z = 1.0; root.add(P.props.guitar);
  for (const k in P.props) P.props[k].visible = false;

  const ant = {
    group: g, root, P, body, pose: 'stand', hold: null, t: r() * 10, blinkAt: 1 + r() * 3, speed: 1.4 + r() * 0.4, main: !!o.main,
    setHold(what) { this.hold = what; for (const k in P.props) P.props[k].visible = k === what; },
    setUmbrella(on) { P.props.umbrella.visible = on; },
    look: 0, // extra head turn
    hat,
    // Headphones on, for someone who wasn't wearing a hat; false if there's a hat in the way.
    putOnPhones() { if (this.hat === 'phones') return true; if (this.hat !== 'none') return false; addPhones(P.head, cloth); this.hat = 'phones'; return true; },
  };
  g.userData.ant = ant;
  if (o.hold) ant.setHold(o.hold);
  return ant;
}

function addPhones(head, cloth) {
  head.add(mesh('ring', '#1f1f28', 0.33, 0.33, 0.6, 0, 0.04, 0));
  for (const s of [-1, 1]) head.add(mesh('cyl', cloth, 0.08, 0.06, 0.08, s * 0.33, -0.02, 0).rotateZ(Math.PI / 2));
}

// Sitting: the body rises so the ant rests on top of the cushion (whose top is SEAT_TOP), legs
// out over the front edge and gaster tipped back against the seat back.
export const SEAT_TOP = 0.47, SIT_Y = 0.24;

// Per-frame animation. dt in real seconds. `walk` speed or pose decides the limbs.
// `sitK` (0 standing to 1 sitting) blends into the sitting pose; `lift` raises the body for a hop.
export function animateAnt(a, dt, calm) {
  a.t += dt;
  const P = a.P, t = a.t, k = a.sitK ?? (a.pose === 'sit' ? 1 : 0);
  // blink
  a.blinkAt -= dt;
  const blink = a.blinkAt < 0 && a.blinkAt > -0.12;
  if (a.blinkAt < -0.12) a.blinkAt = 2 + Math.random() * 4;
  for (const e of P.eyes) e.scale.y = blink ? 0.15 : 1;
  const sway = calm ? 0 : 1, walking = a.pose === 'walk';
  P.ant[0].rotation.x = Math.sin(t * 2.1) * 0.12 * sway; P.ant[1].rotation.x = Math.sin(t * 2.1 + 1) * 0.12 * sway;
  P.head.rotation.y = a.look + Math.sin(t * 0.5) * 0.08 * sway;
  let armX = [0, 0], legX = [0, 0], bob;
  if (walking) {
    const w = Math.sin(t * 11);
    legX = [w * 0.7, -w * 0.7]; armX = [-w * 0.6, w * 0.6]; bob = Math.abs(Math.cos(t * 11)) * 0.04;
  } else bob = Math.sin(t * 1.8) * 0.01 * sway * (1 - k) + Math.sin(t * 1.6) * 0.006 * k;
  for (let i = 0; i < 2; i++) { legX[i] = legX[i] * (1 - k) - 1.15 * k; armX[i] = armX[i] * (1 - k) - 0.5 * k; }
  if (a.hold === 'phone') armX[1] = -1.2;
  if (a.hold === 'paper') { armX[0] = -1.25; armX[1] = -1.25; }
  if (a.hold === 'coffee') armX[0] = walking ? -0.5 : -0.9;
  if (a.hold === 'guitar') { armX[0] = -1.3; armX[1] = -0.7 + (a.strum && !calm ? Math.sin(t * 14) * 0.25 : 0); }
  if (a.P.props.umbrella.visible) armX[1] = -0.5;
  if (a.wave) { armX[1] = -2.6 + Math.sin(t * 9) * 0.3; }
  if (a.hop) bob += Math.abs(Math.sin(t * 8)) * 0.12;
  // nodding along to music only they should be able to hear
  P.head.rotation.x = a.groove && !calm ? Math.max(0, Math.sin(t * 8.4)) * 0.16 : 0;
  // limbs ease towards their pose instead of snapping
  const ease = Math.min(1, dt * (walking ? 30 : 12));
  for (let i = 0; i < 2; i++) { P.arms[i].rotation.x += (armX[i] - P.arms[i].rotation.x) * ease; P.legs[i].rotation.x += (legX[i] - P.legs[i].rotation.x) * ease; }
  P.gaster.rotation.x = 0.8 * Math.min(1, k * 1.5);
  const lift = a.lift || 0;
  a.root.position.y = SIT_Y * k + lift + bob;
  // the shadow lies on the floor, or on the cushion once seated, and shrinks during a hop
  const s = (1 - 0.45 * k) * (1 - Math.min(0.5, lift * 1.2));
  P.shadow.position.y = 0.02 + (SEAT_TOP - 0.005) * k; P.shadow.scale.set(0.8 * s, 0.98 * s, 1);
}

// ---------- trains ----------
// Front cab at local x = 0, cars run towards +x. Floor level is y = 0; z = 0 is the centre line.
// A `hollow` train (one that stops for you) has real doorways: open doors show the lit vestibule
// with its floor level with the platform, so passengers step straight in.
export const TRAIN_DOOR = { halfWidth: 0.725, height: 2.075 };
export function makeTrain(cfg, { cars = cfg.cars, side = 1, label = cfg.label ?? 'thameslink', hollow = false } = {}) {
  const L = cfg.livery, I = cfg.interior || {}, g = new THREE.Group(), doors = [];
  const CAR = 20, W = 2.8, hz = side * W / 2; // hz: the side facing the camera
  const DW = TRAIN_DOOR.halfWidth, DH = TRAIN_DOOR.height, TOP = 2.995, sk = hz - side * 0.04;
  for (let i = 0; i < cars; i++) {
    const c = new THREE.Group(); c.position.x = i * CAR; g.add(c);
    const len = CAR - 0.35, cx = CAR / 2;
    const dxs = [5, 15];
    if (hollow) {
      // underframe, then the near side as panels between the doorways, and the rest of the shell
      c.add(mesh('box', L.lower, len, 0.51, W, cx, -0.295, 0));
      for (const [a, b] of [[0, dxs[0] - DW], [dxs[0] + DW, dxs[1] - DW], [dxs[1] + DW, len]]) {
        const w = b - a, m = (a + b) / 2;
        c.add(mesh('box', L.lower, w, 0.29, 0.08, m, 0.105, sk));
        c.add(mesh('box', L.body, w, TOP - 0.25, 0.08, m, (TOP + 0.25) / 2, sk));
        c.add(mesh('box', L.stripe, w, 0.16, 0.02, m, 0.33, hz));
        c.add(mesh('box', L.accent, w, 0.05, 0.02, m, 0.45, hz));
      }
      c.add(mesh('box', I.wall || '#e9ebf0', len, TOP, 0.08, cx, TOP / 2, -sk));
      c.add(mesh('box', I.ceiling || '#f7f8fa', len, 0.1, W, cx, TOP - 0.05, 0));
      c.add(mesh('box', I.floor || '#59627a', len, 0.04, W - 0.1, cx, -0.02, 0));
      for (const x of [0.04, len - 0.04]) c.add(mesh('box', L.body, 0.08, TOP, W, x, TOP / 2, 0));
    } else {
      c.add(mesh('box', L.lower, len, 0.8, W, cx, -0.15, 0));
      c.add(mesh('box', L.body, len, 2.75, W, cx, 1.62, 0));
      c.add(mesh('box', L.stripe, len, 0.16, 0.02, cx, 0.33, hz));
      c.add(mesh('box', L.accent, len, 0.05, 0.02, cx, 0.45, hz));
    }
    c.add(mesh('box', '#c9ccd3', len - 0.4, 0.3, W - 0.4, cx, 3.1, 0));
    // flexible gangway to the next car
    if (i < cars - 1) c.add(mesh('box', '#2a2d36', 0.5, 2.7, W - 0.5, len + 0.175, 1.4, 0));
    // bogies
    for (const bx of [3, CAR - 3]) { c.add(mesh('box', '#2a2a30', 2.6, 0.45, W - 0.5, bx, -0.75, 0)); for (const wx of [-0.8, 0.8]) c.add(mesh('cyl', '#3a3a42', 0.42, 0.1, 0.42, bx + wx, -0.85, hz * 0.8).rotateX(Math.PI / 2)); }
    // windows between and beyond the doors
    const spans = [[0.8, dxs[0] - 1.25], [dxs[0] + 1.25, dxs[1] - 1.25], [dxs[1] + 1.25, CAR - 0.8]];
    if (i === 0) spans[0][0] = 4.6;
    for (const [a, b] of spans) {
      const n = Math.max(1, Math.round((b - a) / 2.3)), ww = (b - a) / n;
      for (let k = 0; k < n; k++) c.add(mesh('box', glassMat(L.window), ww - 0.25, 1.05, 0.04, a + ww * (k + 0.5), 1.72, hz));
    }
    for (const dx of dxs) {
      if (hollow) {
        c.add(mesh('box', L.body, 2 * DW, TOP - DH, 0.08, dx, (TOP + DH) / 2, sk));
        // frame: two posts and a header, so the opening runs right down to the floor
        for (const s of [-1, 1]) c.add(mesh('box', L.doorEdge, 0.125, DH + 0.17, 0.03, dx + s * (DW + 0.0625), (DH + 0.17) / 2 - 0.005, hz));
        c.add(mesh('box', L.doorEdge, 2 * DW + 0.25, 0.17, 0.03, dx, DH + 0.08, hz));
        // the vestibule: ceiling light, grab poles, the far-side door and a yellow edge at the step
        c.add(mesh('box', '#fffbea', 1.1, 0.03, 0.3, dx, TOP - 0.115, 0, { glow: true }));
        for (const s of [-1, 1]) c.add(mesh('cyl', I.pole || '#f1cf1d', 0.03, TOP - 0.1, 0.03, dx + s * 0.55, (TOP - 0.1) / 2, hz - side * 1.1));
        c.add(mesh('box', '#c3c8d2', 2 * DW, DH - 0.03, 0.02, dx, DH / 2, -sk + side * 0.05));
        for (const s of [-1, 1]) c.add(mesh('box', '#8fa4ba', 0.34, 0.7, 0.02, dx + s * 0.36, 1.4, -sk + side * 0.065));
        c.add(mesh('box', '#f1cf1d', 2 * DW, 0.012, 0.1, dx, 0.006, hz - side * 0.12));
      } else {
        c.add(mesh('box', L.doorEdge, 1.7, 2.25, 0.03, dx, 1.12, hz));
        c.add(mesh('box', '#1d2130', 1.45, 2.05, 0.035, dx, 1.05, hz));
      }
      const lv = [], panel = (s) => { const p = new THREE.Group(); p.add(mesh('box', L.body, 0.72, 2.02, 0.05)); p.add(mesh('box', glassMat(L.window), 0.34, 0.75, 0.02, -s * 0.08, 0.45, 0.03)); p.add(mesh('box', L.stripe, 0.72, 0.08, 0.02, 0, -0.72, 0.03)); p.position.set(dx + s * 0.37, 1.05, hz + side * 0.04); c.add(p); return p; };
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
