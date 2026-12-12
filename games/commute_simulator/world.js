// Scenes for Commute Simulator: the platform view, the carriage interior and the
// lineside scenery that streams past the windows, plus sky and weather.
import * as THREE from 'three';
import { mesh, mat, makeAnt, makeTrain, tree, house, block, mast, lamp, bench, nameBoard, sign, pick, geo, rmesh, texMat, SEAT_TOP } from './models.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- sky and light ----------
export function makeSky(scene) {
  const hemi = new THREE.HemisphereLight('#dfeaff', '#4a4038', 1.6);
  const sun = new THREE.DirectionalLight('#fff3dc', 1.6); sun.position.set(-8, 14, 10);
  scene.add(hemi, sun);
  scene.fog = new THREE.Fog('#9fc6e6', 30, 260);
  scene.background = new THREE.Color('#9fc6e6');
  return { hemi, sun };
}
const SKY = { night: new THREE.Color('#0c1430'), dusk: new THREE.Color('#e89a72'), day: new THREE.Color('#93c6ec'), grey: new THREE.Color('#a7b0ba'), snow: new THREE.Color('#c9d1da'), fog: new THREE.Color('#b9bec4') };
// day: 0 night .. 1 full day; twilight: 0..1 peak at sunrise/sunset
export function applySky(scene, sky, { day, twilight, weather, underground, tunnel, fogNear = 30, fogFar = 260 }) {
  const c = new THREE.Color();
  if (underground || tunnel) {
    c.set(underground ? '#1c1f26' : '#0b0b0d');
    sky.hemi.intensity = underground ? 1.5 : 1.25; sky.sun.intensity = underground ? 0.5 : 0.35;
    sky.hemi.color.set('#fff4e0'); sky.hemi.groundColor.set('#3a3530');
    scene.background = c; scene.fog.color.copy(c); scene.fog.near = 14; scene.fog.far = 60; return c;
  }
  const base = weather === 'rain' || weather === 'cloudy' ? SKY.grey : weather === 'snow' ? SKY.snow : weather === 'fog' ? SKY.fog : SKY.day;
  c.copy(SKY.night).lerp(base, day);
  c.lerp(SKY.dusk, twilight * (weather === 'sunny' ? 0.55 : 0.25));
  scene.background = c.clone(); scene.fog.color.copy(c);
  const murk = weather === 'fog' ? 0.25 : weather === 'snow' ? 0.6 : weather === 'rain' ? 0.75 : 1;
  scene.fog.near = (day < 0.5 ? 10 : fogNear) * murk; scene.fog.far = (day < 0.5 ? 70 : fogFar) * murk;
  sky.hemi.intensity = 0.55 + day * 1.15; sky.sun.intensity = weather === 'sunny' ? 0.2 + day * 1.6 : 0.15 + day * 0.6;
  sky.hemi.color.set(day > 0.4 ? '#e6efff' : '#8aa0d8'); sky.sun.color.set(twilight > 0.3 ? '#ffc79a' : '#fff3dc');
  return c;
}

// ---------- weather particles ----------
export function makeWeather(scene, box) {
  const N = 900;
  const rain = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#cfd8e6', transparent: true, opacity: 0.55, fog: false }));
  rain.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  const snow = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.9, fog: false }));
  snow.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const P = Array.from({ length: N }, () => [rnd(box.x0, box.x1), rnd(box.y0, box.y1), rnd(box.z0, box.z1), rnd(0.7, 1.3)]);
  rain.frustumCulled = snow.frustumCulled = false;
  scene.add(rain, snow);
  const w = { kind: 'sunny', density: 1, wind: 0 };
  w.set = (k, density = 1) => { w.kind = k; w.density = density; rain.visible = k === 'rain'; snow.visible = k === 'snow'; };
  w.update = (dt, drift = 0) => {
    if (w.kind !== 'rain' && w.kind !== 'snow') return;
    const n = Math.floor(N * w.density), isRain = w.kind === 'rain';
    const fall = isRain ? 16 : 1.4, sx = (isRain ? -2 : 0.4) + drift + w.wind;
    const pr = rain.geometry.attributes.position.array, ps = snow.geometry.attributes.position.array;
    const len = isRain ? 0.5 : 0, k = Math.hypot(sx, fall);
    for (let i = 0; i < N; i++) {
      const p = P[i];
      if (i >= n) { pr.fill(0, i * 6, i * 6 + 6); ps[i * 3 + 1] = -99; continue; }
      p[1] -= fall * p[3] * dt; p[0] += sx * dt + (isRain ? 0 : Math.sin(p[1] * 2 + i) * dt * 0.3);
      if (p[1] < box.y0) { p[1] = box.y1; p[0] = rnd(box.x0, box.x1); }
      if (p[0] > box.x1) p[0] -= box.x1 - box.x0; if (p[0] < box.x0) p[0] += box.x1 - box.x0;
      if (isRain) { pr[i * 6] = p[0]; pr[i * 6 + 1] = p[1]; pr[i * 6 + 2] = p[2]; pr[i * 6 + 3] = p[0] - sx / k * len; pr[i * 6 + 4] = p[1] + fall / k * len; pr[i * 6 + 5] = p[2]; }
      else { ps[i * 3] = p[0]; ps[i * 3 + 1] = p[1]; ps[i * 3 + 2] = p[2]; }
    }
    rain.geometry.attributes.position.needsUpdate = true; snow.geometry.attributes.position.needsUpdate = true;
  };
  w.set('sunny');
  return w;
}

// ---------- track ----------
function track(g, z, x0 = -90, x1 = 90, snowy) {
  g.add(mesh('box', snowy ? '#d9dde2' : '#7c7269', x1 - x0, 0.2, 3.2, (x0 + x1) / 2, -1.2, z));
  const n = Math.floor((x1 - x0) / 0.75);
  const sl = new THREE.InstancedMesh(geo.box, mat('#5c5048'), n), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { m.compose(new THREE.Vector3(x0 + i * 0.75, -1.06, z), new THREE.Quaternion(), new THREE.Vector3(0.28, 0.1, 2.5)); sl.setMatrixAt(i, m); }
  g.add(sl);
  for (const dz of [-0.7, 0.7]) g.add(mesh('box', '#a8a39e', x1 - x0, 0.12, 0.08, (x0 + x1) / 2, -0.95, z + dz));
}

// ---------- platform view ----------
// Camera looks across the near platform at track 1 (z = TRACK1), with track 2 and a far
// platform or tunnel wall behind.
export const TRACK1 = -2.95, TRACK2 = -7.4;
export function buildPlatformScene(st, { snowy, night } = {}) {
  const scene = new THREE.Scene(), sky = makeSky(scene), g = new THREE.Group(); scene.add(g);
  const under = st.style === 'underground';
  const slab = snowy && !under ? '#eef1f4' : under ? '#9a958d' : '#b8b2a8';
  g.add(mesh('box', slab, 180, 1.2, 8.4, 0, -0.6, 3.0));
  g.add(mesh('box', '#e9e6df', 180, 0.06, 0.3, 0, 0.0, -1.05));
  g.add(mesh('box', '#f2c200', 180, 0.02, 0.1, 0, 0.02, -0.72));
  g.add(mesh('box', '#d6c38f', 180, 0.02, 0.4, 0, 0.015, -0.45));
  track(g, TRACK1, -90, 90, snowy && !under);
  // near platform furniture
  const props = [[bench(), -5.5, 3.6], [bench(), 9.5, 3.6], [lamp(night), -12, 5.2], [lamp(night), 2.5, 5.6], [lamp(night), 15, 5.2]];
  for (const [o, x, z] of props) { o.position.set(x, 0, z); g.add(o); }
  g.add(mesh('cyl', '#2a6a3c', 0.25, 0.8, 0.25, 7.6, 0.4, 4.8));
  if (under) {
    // tunnel box: back wall with name boards, ceiling with light strips
    g.add(mesh('box', st.code === 'STP' ? '#d4d8de' : '#e3ddd0', 180, 6.5, 0.4, 0, 2, -5.4));
    g.add(mesh('box', '#2b2f5e', 180, 0.5, 0.42, 0, 1.0, -5.38));
    g.add(mesh('box', '#3a3f48', 180, 0.4, 14, 0, 4.8, 1));
    for (let x = -60; x <= 60; x += 6) g.add(mesh('box', '#fff6dc', 3.6, 0.05, 0.3, x, 4.58, 1.6, { glow: true }), mesh('box', '#fff6dc', 3.6, 0.05, 0.3, x, 4.58, -2.6, { glow: true }));
    for (const x of [-21, 0, 21]) { const b = nameBoard(st.name, 4.6, false); b.position.set(x, 2.6, -5.15); g.add(b); }
    for (const x of [-30, 12, 36]) g.add(mesh('box', pick(['#d6007f', '#00a3da', '#f1cf1d', '#2f855a']), 2.4, 1.6, 0.05, x, 2.3, -5.15));
  } else {
    track(g, TRACK2, -90, 90, snowy);
    // far platform, canopy and station building
    g.add(mesh('box', slab, 180, 1.2, 5, 0, -0.6, -11.5));
    g.add(mesh('box', '#e9e6df', 180, 0.06, 0.3, 0, 0.0, -9.15));
    g.add(mesh('box', '#f2c200', 180, 0.02, 0.1, 0, 0.02, -9.5));
    for (let x = -28; x <= 28; x += 7) g.add(mesh('cyl', '#3d5a40', 0.1, 3.6, 0.1, x, 1.8, -12.4));
    g.add(mesh('box', snowy ? '#f4f6f8' : '#7d6a5c', 60, 0.25, 4.6, 0, 3.75, -11.6).rotateX(-0.08));
    g.add(mesh('box', '#efe6cf', 60, 0.5, 0.06, 0, 3.4, -9.3));
    const brick = st.brick || '#9a4b32';
    const sb = house({ w: 26, h: 5.5, d: 6, brick, roof: '#4a3a34', floors: 1 }); sb.position.set(0, 0, -17); g.add(sb);
    if (st.modern) { g.add(mesh('box', '#c9ccd2', 30, 7, 6, 18, 3.5, -18)); }
    const nb = nameBoard(st.name, 5.2); nb.position.set(-14, 0, -10.2); g.add(nb);
    const nb2 = nameBoard(st.name, 5.2); nb2.position.set(22, 0, -10.2); g.add(nb2);
    // footbridge
    for (const z of [0.2, -12.5]) g.add(mesh('box', '#3d5a40', 2.2, 7, 2.2, -32, 3.2, z));
    g.add(mesh('box', '#3d5a40', 2.2, 1.4, 14, -32, 6.4, -6.2));
    // backdrop
    g.add(mesh('box', snowy ? '#e8ecef' : '#5e7a45', 400, 0.2, 200, 0, -1.35, -110));
    for (let i = 0; i < 26; i++) { const t = tree(pick(['oak', 'oak', 'pine', 'bare']), rnd(1.2, 2.2)); t.position.set(rnd(-90, 90), -1.3, rnd(-24, -45)); g.add(t); }
    for (let i = 0; i < 10; i++) { const h = house(); h.position.set(-80 + i * 17 + rnd(-3, 3), -1.3, rnd(-48, -60)); g.add(h); }
    for (let i = 0; i < 5; i++) g.add(mesh('lowSphere', '#6d8a68', rnd(40, 70), rnd(10, 18), 20, -150 + i * 75, -6, -160));
    for (let i = 0; i < 6; i++) g.add(mesh('lowSphere', '#ffffff', rnd(8, 16), rnd(2, 3.5), 4, rnd(-90, 90), rnd(18, 30), -140, { opacity: 0.85 }));
  }
  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 600);
  camera.position.set(0, 2.5, 11.5); camera.lookAt(0, 1.3, -3);
  return { scene, sky, camera, root: g, under };
}

// ---------- carriage interior ----------
// The camera looks through a cut-away near side at the far side of the carriage. The train
// runs towards -x, so the scenery streams to the right.
export const DOOR_X = -3.6, SEAT_WIN = -1.12, SEAT_AISLE = -0.58, WALL_Z = -1.5;
// Floor an ant can stand on: the aisle (z from AISLE_Z0 to AISLE_Z1, clear of the seats) and the
// vestibule by the door (within VEST of DOOR_X, from VEST_Z0 just inside the door).
export const DOOR_HW = 0.75, AISLE_Z0 = 0, AISLE_Z1 = 0.6, VEST = 1.0, VEST_Z0 = WALL_Z + 0.32;
const lampOff = () => mat('#6b5524'), lampOn = () => mat('#ffb330', { glow: true });
// Speckled vinyl for the carriage floor.
function floorTexture(base) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), n = parseInt(base.slice(1), 16), rgb = [n >> 16, (n >> 8) & 255, n & 255];
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const k = 0.72 + Math.random() * 0.56; x.fillStyle = `rgb(${rgb.map((v) => Math.min(255, Math.round(v * k))).join()})`;
    x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random(), 1 + Math.random());
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 2.3); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function buildInterior(scene, cfg) {
  const I = cfg.interior, L = cfg.livery, g = new THREE.Group(); scene.add(g);
  const X0 = -18, X1 = 18, D0 = DOOR_X - DOOR_HW, D1 = DOOR_X + DOOR_HW, K0 = DOOR_X - 1.6, K1 = DOOR_X + 1.6;
  const run = (col, a, b, h, d, y, z, o) => { const m = mesh('box', col, b - a, h, d, (a + b) / 2, y, z, o); g.add(m); return m; };
  // floor (running out under the door sill) and the cut-away near side
  const floor = new THREE.Mesh(geo.box, texMat(floorTexture(I.floor))); floor.scale.set(X1 - X0, 0.12, 2.75); floor.position.set(0, -0.06, -0.175); g.add(floor);
  g.add(mesh('box', L.lower, X1 - X0, 0.75, 0.14, 0, -0.45, 1.2));
  g.add(mesh('box', L.stripe, X1 - X0, 0.1, 0.02, 0, -0.2, 1.28));
  g.add(mesh('box', L.body, X1 - X0, 0.08, 0.14, 0, 0.0, 1.2));
  // far wall. Nothing crosses the doorway below the door, so the way out is clear down to the floor.
  for (const [a, b] of [[X0, D0], [D1, X1]]) run(I.wall, a, b, 0.55, 0.1, 0.275, WALL_Z);
  run(I.wall, X0, X1, 0.45, 0.1, 2.33, WALL_Z);
  // door pockets: solid wall each side of the doorway, which the door leaves slide away behind
  for (const [a, b] of [[K0, D0], [D1, K1]]) run(I.wall, a, b, 1.56, 0.1, 1.33, WALL_Z);
  for (let x = X0; x <= X1; x += 2.25) if (x < K0 - 0.2 || x > K1 + 0.2) g.add(mesh('box', I.wall, 0.3, 1.6, 0.1, x, 1.3, WALL_Z));
  const glass = [];
  for (const [a, b] of [[X0, K0], [K1, X1]]) {
    glass.push(run('#bcd6e6', a, b, 1.56, 0.02, 1.33, WALL_Z - 0.02, { basic: true, opacity: 0.12 }));
    run('#d3d7df', a, b, 0.04, 0.1, 0.57, WALL_Z + 0.08); // window ledge
    run('#59606e', a, b, 0.03, 0.03, 2.105, WALL_Z + 0.06); // seal along the top of the glass
  }
  // the doorway: frame, sill and yellow edge, the two leaves (outside the wall, so they slide away
  // into the pockets) and a light above that shows when the doors are open
  for (const s of [-1, 1]) g.add(mesh('box', '#4a5060', 0.07, 2.14, 0.16, DOOR_X + s * (DOOR_HW + 0.035), 1.07, WALL_Z + 0.01));
  g.add(mesh('box', '#4a5060', 2 * DOOR_HW + 0.14, 0.07, 0.16, DOOR_X, 2.135, WALL_Z + 0.01));
  g.add(mesh('box', '#9aa1ad', 2 * DOOR_HW, 0.024, 0.24, DOOR_X, 0, WALL_Z - 0.03));
  g.add(mesh('box', '#f1cf1d', 2 * DOOR_HW, 0.012, 0.07, DOOR_X, 0.004, WALL_Z + 0.15));
  const leaves = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.add(mesh('box', L.body, DOOR_HW, 2.1, 0.05)); p.add(mesh('box', '#bcd6e6', 0.4, 0.9, 0.02, -s * 0.06, 0.35, 0.03, { basic: true, opacity: 0.3 })); p.add(mesh('box', L.stripe, DOOR_HW, 0.06, 0.02, 0, -0.85, 0.03));
    p.position.set(DOOR_X + s * DOOR_HW / 2, 1.05, WALL_Z - 0.09); g.add(p); leaves.push(p);
  }
  const lamp = mesh('box', lampOff(), 0.34, 0.06, 0.04, DOOR_X, 2.22, WALL_Z + 0.07); g.add(lamp);
  // ceiling, lights, racks, poles
  g.add(mesh('box', I.ceiling, X1 - X0, 0.1, 1.9, 0, 2.6, -0.6));
  // roof section of the cut-away, so the carriage reads as a slice of a train
  g.add(mesh('box', L.body, X1 - X0, 1.9, 2.95, 0, 3.6, -0.2));
  g.add(mesh('box', L.lower, X1 - X0, 0.1, 0.04, 0, 2.7, 1.28));
  g.add(mesh('box', '#c9ccd3', X1 - X0, 0.35, 0.04, 0, 4.3, 1.28));
  for (let x = X0 + 1; x < X1; x += 2.25) g.add(mesh('box', '#fffbea', 1.6, 0.03, 0.18, x, 2.54, -0.95, { glow: true }));
  for (const [a, b] of [[X0, K0 - 0.1], [K1 + 0.1, X1]]) {
    run('#c7ccd6', a, b, 0.04, 0.32, 2.18, WALL_Z + 0.16); // luggage rack, with a rail along the front
    g.add(mesh('cyl', '#9ea5b1', 0.018, b - a, 0.018, (a + b) / 2, 2.21, WALL_Z + 0.32).rotateZ(Math.PI / 2));
  }
  // grab poles by the doors and between back-to-back seats; ants keep clear of them
  const poles = [[DOOR_X - 1.15, -0.25, 0.03], [DOOR_X + 1.15, -0.25, 0.03], [-7.05, -0.3, 0.025], [4.15, -0.3, 0.025], [6.3, -0.3, 0.025]];
  for (const [x, z, r] of poles) g.add(mesh('cyl', I.pole, r, 2.6, r, x, 1.3, z));
  // seats: rows facing back (+x) or forward (-x), two per row (window and aisle)
  const rows = [];
  for (const [x0, n] of [[DOOR_X + 1.65, 10], [DOOR_X - 1.65, -10]]) {
    const dir = Math.sign(n); let x = x0;
    for (let i = 0; i < Math.abs(n); i++) {
      // bays: a pair facing each other, then back-to-back with the next pair
      const face = (i % 2 === 0) ? dir : -dir; rows.push({ x, face }); x += dir * (i % 2 === 0 ? 1.45 : 0.7);
    }
  }
  const seats = [], frame = '#3a3f4c';
  for (const r of rows) {
    const pair = [];
    for (const z of [SEAT_WIN, SEAT_AISLE]) {
      // a deep cushion with its top at SEAT_TOP, a back and a headrest cover
      g.add(rmesh(I.seat, 0.56, 0.13, 0.48, 0.045, r.x + r.face * 0.035, SEAT_TOP - 0.065, z));
      g.add(rmesh(I.seat, 0.12, 0.82, 0.48, 0.045, r.x - r.face * 0.28, 0.85, z));
      g.add(rmesh(I.headrest, 0.135, 0.18, 0.44, 0.04, r.x - r.face * 0.285, 1.16, z));
      const s = { x: r.x, z, face: r.face, ant: null, row: r, win: z === SEAT_WIN }; seats.push(s); pair.push(s);
    }
    pair[0].partner = pair[1]; pair[1].partner = pair[0];
    // cantilevered from the wall, with one leg at the aisle end and a grab handle on the aisle seat
    g.add(mesh('box', frame, 0.42, 0.05, 1.1, r.x + r.face * 0.03, 0.315, WALL_Z + 0.6));
    g.add(mesh('box', frame, 0.06, 0.3, 0.06, r.x + r.face * 0.03, 0.15, SEAT_AISLE + 0.14));
    g.add(mesh('ring', '#aeb4bf', 0.07, 0.07, 0.12, r.x - r.face * 0.28, 1.27, SEAT_AISLE + 0.16).rotateY(Math.PI / 2));
  }
  // tables in facing bays, fixed to the wall
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    if (a.face === -b.face && Math.abs(a.x - b.x) > 1.2 && a.face === Math.sign(b.x - a.x)) {
      const mx = (a.x + b.x) / 2;
      g.add(rmesh('#c8ccd4', 0.54, 0.045, 0.46, 0.02, mx, 0.72, WALL_Z + 0.28));
      g.add(mesh('box', frame, 0.07, 0.2, 0.05, mx, 0.6, WALL_Z + 0.075));
    }
  }
  // next-stop screens
  const pis = [];
  for (const x of [-2.2]) {
    const s = sign(['', ''], 1.5, 0.36, { w: 640, h: 154, bg: '#0d0f16', fg: '#ffb330', font: '600 44px system-ui, sans-serif' });
    s.position.set(x, 2.28, 0.15); g.add(s); g.add(mesh('box', '#2a2d36', 1.6, 0.44, 0.06, x, 2.28, 0.11)); pis.push(s);
  }
  return { group: g, seats, leaves, pis, glass, lamp, poles };
}
// k: 0 closed .. 1 open. The leaves slide out of the doorway into the wall either side.
export function setInteriorDoors(I, k) {
  const o = DOOR_HW / 2 + (DOOR_HW + 0.08) * k;
  I.leaves[0].position.x = DOOR_X - o; I.leaves[1].position.x = DOOR_X + o;
  I.lamp.material = k > 0.02 ? lampOn() : lampOff();
}

// ---------- lineside scenery stream ----------
// Objects live in "chunks" with local x in [-len/2, len/2]. A chunk at stream position c sits at
// world x = c + V, where V is the visual distance travelled. Chunks are made ahead of the
// train (left) and dropped once they leave the right side of the view.
const LAYERS = [
  { name: 'near', z: -3.7, len: 30 },
  { name: 'mid', z: -11, len: 30 },
  { name: 'far', z: -32, len: 60 },
  { name: 'horizon', z: -120, len: 240 },
];
export class Outside {
  constructor(scene, camera, zoneAt) {
    this.scene = scene; this.camera = camera; this.zoneAt = zoneAt; this.group = new THREE.Group(); scene.add(this.group);
    this.layers = LAYERS.map(l => ({ ...l, items: [], next: null }));
    this.specials = [];
    this.opts = { snowy: false, night: 0 };
  }
  halfW(z) { const c = this.camera; return (c.position.z - z) * Math.tan(THREE.MathUtils.degToRad(c.fov / 2)) * c.aspect + 8; }
  reset() { for (const l of this.layers) { for (const it of l.items) this.group.remove(it.obj); l.items = []; l.next = null; } for (const s of this.specials) this.group.remove(s.obj); this.specials = []; }
  // D: true distance along the route (m); V: visual distance (m)
  update(D, V) {
    for (const l of this.layers) {
      const hw = this.halfW(l.z);
      if (l.next === null) l.next = hw - V;
      while (l.next + V > -hw) {
        const c = l.next - l.len / 2;
        const km = (D - (c + V)) / 1000, kmPrev = km - l.len / 1000, kmNext = km + l.len / 1000;
        const obj = this.chunk(l, this.zoneAt(km), this.zoneAt(kmPrev), this.zoneAt(kmNext), km);
        obj.position.z = l.z; this.group.add(obj);
        l.items.push({ c, obj }); l.next -= l.len;
      }
      for (let i = l.items.length - 1; i >= 0; i--) {
        const it = l.items[i]; it.obj.position.x = it.c + V;
        if (it.c + V - l.len / 2 > hw) { this.group.remove(it.obj); l.items.splice(i, 1); }
      }
    }
    for (let i = this.specials.length - 1; i >= 0; i--) {
      const s = this.specials[i]; s.obj.position.x = s.c + V;
      if (s.c + V - s.len / 2 > this.halfW(-4) + 10) { this.group.remove(s.obj); this.specials.splice(i, 1); }
    }
  }
  addSpecial(obj, c, len) { this.group.add(obj); const s = { obj, c, len }; this.specials.push(s); return s; }
  chunk(l, zone, prev, next, km) {
    const g = new THREE.Group(), L = l.len, snowy = this.opts.snowy;
    const type = zone.type, grass = snowy ? '#e9edf0' : type === 'city' ? '#6e6a62' : '#5f7b45';
    const ground = (y = -1.3, d = 10, col = grass, dz = 0) => g.add(mesh('box', col, L + 0.05, 0.2, d, 0, y, dz));
    const rx = () => rnd(-L / 2, L / 2);
    if (l.name === 'near') {
      if (type === 'tunnel') {
        g.add(mesh('box', '#34312e', L + 0.05, 9, 0.4, 0, 3, 1.3));
        g.add(mesh('box', '#ffcf7a', 0.25, 0.15, 0.05, rx(), 1.6, 1.52, { glow: true }));
        g.add(mesh('box', '#555', L, 0.12, 0.1, 0, 0.2, 1.48));
        if (prev.type !== 'tunnel') g.add(mesh('box', '#7a4a36', 0.6, 14, 12, L / 2, 4, -4));
        if (next.type !== 'tunnel') g.add(mesh('box', '#7a4a36', 0.6, 14, 12, -L / 2, 4, -4));
        return g;
      }
      if (type === 'viaduct') { g.add(mesh('box', '#9a5a40', L + 0.05, 0.7, 0.4, 0, -0.6, 1.6)); return g; }
      ground(-1.3, 4.4, snowy ? '#dfe3e6' : '#7c7269', 0);
      if (type === 'cutting') { g.add(mesh('box', snowy ? '#e4e8ea' : '#567040', L + 0.05, 0.4, 14, 0, 2.6, -5).rotateX(0.55)); }
      if (Math.floor(km * 1000 / L) % 2 === 0) { const m = mast(); m.position.set(rx() * 0.6, 0, 0.3); g.add(m); }
      if (Math.random() < 0.15) g.add(mesh('box', '#b9b9b0', 0.25, 1.6, 0.25, rx(), -0.4, 0.8)); // mileposts and cabinets
      if (type === 'town' || type === 'suburb' || type === 'city') { g.add(mesh('box', '#4b5a4d', L + 0.05, 1.9, 0.08, 0, -0.35, -1.8)); }
      return g;
    }
    if (type === 'tunnel') return g;
    if (type === 'viaduct') {
      g.add(mesh('box', snowy ? '#e9edf0' : '#4f6b3a', L + 0.05, 0.2, l.name === 'horizon' ? 60 : 24, 0, l.name === 'mid' ? -30 : -30, 0));
      if (l.name !== 'horizon') for (let i = 0; i < (l.name === 'mid' ? 4 : 6); i++) { const t = tree('oak', rnd(2.4, 3.6)); t.position.set(rx(), -30, rnd(-6, 6)); g.add(t); }
      if (l.name === 'far') g.add(mesh('box', '#6f8fa8', L, 0.1, 3, 0, -29.8, 2));
      if (l.name === 'horizon') g.add(mesh('lowSphere', '#6d8a68', 120, 30, 40, rx(), -18, -20));
      return g;
    }
    const valley = 0;
    if (l.name === 'horizon') {
      if (type === 'city' || type === 'suburb') {
        for (let i = 0; i < (type === 'city' ? 7 : 3); i++) { const b = block({ w: rnd(14, 26), h: type === 'city' ? rnd(25, 80) : rnd(10, 25), d: 14, color: pick(['#8d96a3', '#a3a9b2', '#7c8694', '#b8bcc4']) }); b.position.set(rx(), -4, rnd(-10, 10)); g.add(b); }
      } else {
        g.add(mesh('lowSphere', pick(['#6d8a68', '#7a9a70', '#62805e']), rnd(80, 140), rnd(14, 26), 40, rx(), -9, 0));
      }
      if (Math.random() < 0.6) g.add(mesh('lowSphere', '#ffffff', rnd(10, 22), rnd(2.5, 4), 5, rx(), rnd(16, 30), -20, { opacity: 0.85 }));
      return g;
    }
    const mid = l.name === 'mid';
    ground(-1.3 + valley, mid ? 10 : 32, grass, 0);
    if (type === 'cutting') { if (mid) for (let i = 0; i < 3; i++) { const t = tree('oak', rnd(1.2, 1.8)); t.position.set(rx(), 5.5, rnd(-2, 3)); g.add(t); } return g; }
    if (type === 'country') {
      if (mid) {
        g.add(mesh('box', snowy ? '#cfd8cf' : '#3f5a30', L * rnd(0.5, 0.95), rnd(1.2, 2), 1.2, rx() * 0.2, -0.6, 3.5));
        if (Math.random() < 0.6) { const t = tree(pick(['oak', 'bare']), rnd(1, 1.6)); t.position.set(rx(), -1.3, rnd(-3, 2)); g.add(t); }
        for (let i = 0; i < Math.floor(rnd(0, 4)); i++) { const s = new THREE.Group(); s.add(mesh('sphere', '#f2f0ea', 0.5, 0.38, 0.38, 0, 0.45, 0), mesh('sphere', '#2a2522', 0.16, 0.18, 0.18, 0.52, 0.55, 0)); s.position.set(rx(), -1.3, rnd(-4, 0)); g.add(s); }
      } else {
        for (let i = 0; i < 3; i++) g.add(mesh('box', snowy ? pick(['#f1f3f5', '#e3e8ec']) : pick(['#7d9650', '#a7a05a', '#6b8a47', '#8b7a52']), L / 3 + 0.05, 0.22, 26, -L / 2 + L / 6 + i * L / 3, -1.25, 0));
        for (let i = 0; i < 3; i++) { const t = tree(pick(['oak', 'oak', 'bare', 'pine']), rnd(1.4, 2.4)); t.position.set(rx(), -1.3, rnd(-12, 12)); g.add(t); }
        if (Math.random() < 0.18) { const h = house({ w: 9, h: 5, d: 7, brick: '#e8e0d0' }); h.position.set(rx() * 0.6, -1.3, rnd(-8, 4)); g.add(h); }
      }
      return g;
    }
    if (type === 'woods') {
      for (let i = 0; i < (mid ? 5 : 8); i++) { const t = tree(pick(['oak', 'pine', 'bare']), rnd(1.2, 2.2) * (mid ? 1 : 1.4)); t.position.set(rx(), -1.3, rnd(-4, 4) * (mid ? 1 : 3)); g.add(t); }
      return g;
    }
    if (type === 'town' || type === 'suburb') {
      const n = mid ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const w = rnd(6, 9), h = house({ w, h: rnd(4.6, 6), d: rnd(6, 8) });
        h.position.set(-L / 2 + L * (i + 0.5) / n, -1.3, mid ? rnd(-3, -1) : rnd(-8, 8)); 
        g.add(h);
        if (mid) { g.add(mesh('box', '#6b4f3a', L / n * 0.95, 1.4, 0.08, h.position.x, -0.6, 2.8)); if (Math.random() < 0.4) g.add(mesh('box', '#7a6a50', 1.6, 1.8, 1.4, h.position.x + rnd(-2, 2), -0.4, 1.5)); }
      }
      if (Math.random() < 0.5) { const t = tree('oak', rnd(1, 1.6)); t.position.set(rx(), -1.3, mid ? 1.5 : 10); g.add(t); }
      if (mid && Math.random() < 0.3) g.add(lampPost(rx()));
      return g;
    }
    if (type === 'city') {
      const n = mid ? 2 : 3;
      for (let i = 0; i < n; i++) { const b = block({ w: rnd(9, 16), h: mid ? rnd(5, 12) : rnd(12, 36), d: 9 }); b.position.set(-L / 2 + L * (i + 0.5) / n, -1.3, mid ? -2 : rnd(-8, 8)); g.add(b); }
      if (mid) { g.add(mesh('box', pick(['#8a4b3a', '#6b6b6b', '#9a6a4a']), L + 0.05, 2.4, 0.3, 0, -0.1, 3.6)); if (Math.random() < 0.6) g.add(mesh('box', pick(['#d6007f', '#00a3da', '#f1cf1d', '#2f855a', '#e05d2a']), rnd(2, 5), rnd(0.6, 1.4), 0.05, rx(), 0.2, 3.8)); }
      if (!mid && Math.random() < 0.25) { const c = new THREE.Group(); c.add(mesh('box', '#e5b42a', 0.6, 40, 0.6, 0, 20, 0), mesh('box', '#e5b42a', 24, 0.6, 0.6, 6, 40, 0)); c.position.set(rx(), -1.3, -6); g.add(c); }
      return g;
    }
    return g;
  }
}
function lampPost(x) { const l = lamp(true); l.position.set(x, -1.3, 2); return l; }

// A station platform as seen from the train, centred on local x = 0. Returns the waiting ants.
export function stationOutside(st, snowy) {
  const g = new THREE.Group(), under = st.style === 'underground', ants = [], posts = [];
  const len = 170;
  g.add(mesh('box', snowy && !under ? '#eef1f4' : '#b8b2a8', len, 1.2, 4.4, 0, -0.6, -4.0));
  g.add(mesh('box', '#f2c200', len, 0.02, 0.1, 0, 0.02, -2.15));
  g.add(mesh('box', '#e9e6df', len, 0.06, 0.25, 0, 0.0, -1.92));
  if (under) {
    g.add(mesh('box', '#e3ddd0', len, 6, 0.3, 0, 2.5, -6.4), mesh('box', '#2b2f5e', len, 0.5, 0.32, 0, 1.1, -6.38));
    g.add(mesh('box', '#3a3f48', len, 0.3, 5, 0, 3.9, -4.2));
    for (let x = -80; x <= 80; x += 6) g.add(mesh('box', '#fff6dc', 3.4, 0.05, 0.3, x, 3.72, -3.5, { glow: true }));
  } else {
    for (let x = -60; x <= 60; x += 8) { g.add(mesh('cyl', '#3d5a40', 0.09, 3.4, 0.09, x, 1.7, -4.6)); posts.push([x, -4.6, 0.09]); }
    g.add(mesh('box', snowy ? '#f4f6f8' : '#6c5a4c', 130, 0.22, 3.8, 0, 3.5, -4.4));
    g.add(mesh('box', '#efe6cf', 130, 0.45, 0.05, 0, 3.2, -2.55));
    g.add(mesh('box', '#5f7b45', 220, 0.2, 40, 0, -1.3, -26));
  }
  for (const x of [-48, -16, 16, 48]) { const b = nameBoard(st.name, 4.2, !under); b.position.set(x, under ? 2.3 : 0, under ? -6.2 : -5.5); g.add(b); }
  for (const x of [-30, 34]) { const b = bench(); b.position.set(x, 0, -5); g.add(b); }
  g.userData.posts = posts; // canopy columns that people on the platform walk round
  return { group: g, ants, len, posts };
}
export { makeAnt, makeTrain };
