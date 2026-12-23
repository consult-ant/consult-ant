// The pannable 3D court. Loaded on demand from tennis-serves.js.
// Physics coordinates (x down court, y to the server's left, z up) map to three.js as
// (X, Y, Z) = (x, z, −y): a proper rotation, so spin vectors map the same way.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { seamPoints } from './serve-physics.js';

const BALL_R = 0.0335;
const BALL_SCALE = 3;
const toV3 = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
const toQuat = (q) => new THREE.Quaternion(q[1], q[3], -q[2], q[0]);

function ballTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#d3dd34';
  g.fillRect(0, 0, W, H);
  // felt speckle
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,200,.18)' : 'rgba(120,130,10,.14)';
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  const pts = seamPoints(800).map(([a, b, cc]) => {
    const X = a, Y = cc, Z = -b; // physics local → three local
    const theta = Math.acos(Math.max(-1, Math.min(1, Y)));
    let phi = Math.atan2(Z, -X);
    if (phi < 0) phi += Math.PI * 2;
    return [(phi / (Math.PI * 2)) * W, (theta / Math.PI) * H, theta];
  });
  g.lineCap = 'round';
  for (const [lw, col] of [[16, 'rgba(90,100,20,.5)'], [10, '#fbfbf2']]) {
    g.strokeStyle = col;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, th] = pts[i - 1];
      const [x1, y1] = pts[i];
      if (Math.abs(x1 - x0) > W / 2) continue;
      g.lineWidth = lw;
      // widen horizontally near the poles so the seam keeps an even width on the sphere
      const stretch = 1 / Math.max(Math.sin(th), 0.2);
      g.save();
      g.beginPath();
      g.moveTo(x0, y0); g.lineTo(x1, y1);
      g.lineWidth = lw * Math.min(stretch, 3);
      g.stroke();
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function netGeometry(COURT) {
  const half = COURT.postHalf;
  const n = 24;
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= n; i++) {
    const z = -half + (2 * half * i) / n;
    const h = COURT.netCentre + (COURT.netPost - COURT.netCentre) * Math.abs(z) / half;
    pos.push(COURT.net, 0, z, COURT.net, h, z);
    uv.push((z + half) / 1.2, 0, (z + half) / 1.2, h / 1.2);
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(25,30,28,.9)';
  g.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 8);
  return t;
}

export function createCourt3D(mount, { SERVES, COURT, SURFACE_COLOURS, orientationAt, stateAt, reduceMotion }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  mount.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', '3D tennis court showing the serve’s flight, bounce and spin axis');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a0f4a');
  scene.fog = new THREE.Fog('#2a0f4a', 55, 110);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 300);
  camera.position.set(-6, 3.4, 2.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reduceMotion;
  controls.target.set(14, 0.8, 0);
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.minDistance = 0.6;
  controls.maxDistance = 80;

  scene.add(new THREE.HemisphereLight('#fff8e6', '#5a6b55', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.6);
  sun.position.set(-10, 25, 12);
  scene.add(sun);

  // ground and court
  const L = COURT.length, D = COURT.doublesHalf, S = COURT.singlesHalf;
  const surround = new THREE.Mesh(new THREE.PlaneGeometry(L + 13, 2 * D + 9), new THREE.MeshLambertMaterial({ color: '#2d5378' }));
  surround.rotation.x = -Math.PI / 2;
  surround.position.set(L / 2, 0, 0);
  scene.add(surround);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(L, 2 * D), new THREE.MeshLambertMaterial({ color: '#3f6f9e' }));
  court.rotation.x = -Math.PI / 2;
  court.position.set(L / 2, 0.001, 0);
  scene.add(court);
  const lineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const addLine = (x1, z1, x2, z2, w = 0.05) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len + w, w), lineMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.atan2(z2 - z1, x2 - x1);
    m.position.set((x1 + x2) / 2, 0.003, (z1 + z2) / 2);
    scene.add(m);
  };
  const sl1 = COURT.net - (COURT.serviceLine - COURT.net);
  addLine(0, -D, 0, D, 0.1); addLine(L, -D, L, D, 0.1);
  addLine(0, D, L, D); addLine(0, -D, L, -D); addLine(0, S, L, S); addLine(0, -S, L, -S);
  addLine(sl1, -S, sl1, S); addLine(COURT.serviceLine, -S, COURT.serviceLine, S);
  addLine(sl1, 0, COURT.serviceLine, 0);
  addLine(0, 0, 0.2, 0); addLine(L - 0.2, 0, L, 0);

  // target box highlight
  const box = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT.serviceLine - COURT.net, S),
    new THREE.MeshBasicMaterial({ color: '#ffd230', transparent: true, opacity: 0.35, depthWrite: false }),
  );
  box.rotation.x = -Math.PI / 2;
  scene.add(box);

  // net, tape and posts
  const net = new THREE.Mesh(netGeometry(COURT), new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
  scene.add(net);
  const tapeMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  for (const sgn of [-1, 1]) {
    const dz = COURT.postHalf, dy = COURT.netPost - COURT.netCentre;
    const len = Math.hypot(dz, dy);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, len), tapeMat);
    tape.position.set(COURT.net, COURT.netCentre + dy / 2 - 0.03, sgn * dz / 2);
    tape.rotation.x = -sgn * Math.atan2(dy, dz); // rises from the centre to each post
    scene.add(tape);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, COURT.netPost + 0.04, 12), new THREE.MeshLambertMaterial({ color: '#1e2b24' }));
    post.position.set(COURT.net, (COURT.netPost + 0.04) / 2, sgn * COURT.postHalf);
    scene.add(post);
  }

  // racket
  const racket = new THREE.Group();
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 40), new THREE.MeshLambertMaterial({ color: '#f4f0fa' }));
  head.scale.set(0.78, 1, 1);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.125, 32), new THREE.MeshBasicMaterial({ color: '#fbf6ea', transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  strings.scale.set(0.78, 1, 1);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.34, 10), new THREE.MeshLambertMaterial({ color: '#4b1f7a' }));
  handle.position.y = -0.3;
  racket.add(head, strings, handle);
  scene.add(racket);

  // ball, shadow, spin axis
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * BALL_SCALE, 48, 32), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.95 }));
  scene.add(ball);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_R * BALL_SCALE, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const axisGroup = new THREE.Group();
  const axisMat = new THREE.MeshBasicMaterial({ color: '#c8102e' });
  const axisLen = 0.42;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, axisLen * 2, 8), axisMat);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 12), axisMat);
  tip.position.y = axisLen + 0.04;
  axisGroup.add(rod, tip);
  scene.add(axisGroup);

  let tube = null, tubeSegs = 1, cum = [], ghosts = [], currentKey = '', currentRun = null;
  const radial = 6;

  function buildTube(run, color) {
    const pts = run.pts.filter((p, i) => p.t <= run.tEnd && (i % 3 === 0 || p.bounce));
    const path = new THREE.CurvePath();
    cum = [{ t: 0, l: 0 }];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = toV3(pts[i - 1].p), b = toV3(pts[i].p);
      path.add(new THREE.LineCurve3(a, b));
      total += a.distanceTo(b);
      cum.push({ t: pts[i].t, l: total });
    }
    cum.forEach((c) => { c.f = c.l / total; });
    tubeSegs = Math.min(600, pts.length * 2);
    const geo = new THREE.TubeGeometry(path, tubeSegs, 0.022, radial, false);
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  }
  function fracAt(t) {
    if (t <= 0) return 0;
    for (let i = 1; i < cum.length; i++) {
      if (cum[i].t >= t) {
        const a = cum[i - 1], b = cum[i];
        return a.f + ((t - a.t) / ((b.t - a.t) || 1)) * (b.f - a.f);
      }
    }
    return 1;
  }

  function setScene(state) {
    const run = state.runs[state.serveId];
    const key = `${state.serveId}|${state.hand}|${state.surface}`;
    currentRun = run;
    if (key === currentKey) return;
    currentKey = key;
    const col = SURFACE_COLOURS[state.surface];
    court.material.color.set(col.court);
    surround.material.color.set(col.edge);
    // target box: deuce for right-handers, ad for left-handers (y > 0 is the server's left → Z < 0)
    box.position.set((COURT.net + COURT.serviceLine) / 2, 0.002, -state.hand * S / 2);
    if (tube) { scene.remove(tube); tube.geometry.dispose(); }
    const serve = SERVES.find((s) => s.id === state.serveId);
    tube = buildTube(run, serve.color);
    scene.add(tube);
    for (const g of ghosts) { scene.remove(g); g.geometry.dispose(); }
    ghosts = SERVES.filter((s) => s.id !== state.serveId).map((s) => {
      const r = state.runs[s.id];
      const geo = new THREE.BufferGeometry().setFromPoints(r.pts.filter((p) => p.t <= r.tEnd).map((p) => toV3(p.p)));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: s.color, transparent: true, opacity: 0.5 }));
      scene.add(line);
      return line;
    });
    const c0 = toV3(run.pts[0].p);
    racket.position.copy(c0).add(new THREE.Vector3(-0.09, 0, 0));
    racket.rotation.set(0, Math.PI / 2, serve.id === 'underarm' ? Math.PI * 0.85 : -0.15);
    for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', 'false');
    if (!camAnim && !userMoved) setCamera('server', true);
  }

  let camAnim = null, userMoved = false;
  controls.addEventListener('start', () => { userMoved = true; camAnim = null; for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', 'false'); });

  function presets() {
    const run = currentRun;
    const hand = run ? run.hand : 1;
    const land = run && run.bounce ? toV3(run.bounce.p) : new THREE.Vector3(17, 0, -hand);
    return {
      server: { pos: new THREE.Vector3(-3.6, 2.4, 2.0 * hand), target: new THREE.Vector3(13, 0.4, -0.6 * hand) },
      side: { pos: new THREE.Vector3(12.5, 3, 25), target: new THREE.Vector3(12.5, 1, 0) },
      receiver: { pos: new THREE.Vector3(L + 4.5, 2.2, land.z * 1.4 - 0.5 * hand), target: new THREE.Vector3(8, 1.3, 0) },
      above: { pos: new THREE.Vector3(L / 2, 30, 0.01), target: new THREE.Vector3(L / 2, 0, 0) },
    };
  }

  function setCamera(name, instant = false) {
    const p = presets()[name];
    if (!p) return;
    for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', String(b.dataset.cam === name));
    userMoved = false;
    if (instant || reduceMotion) {
      camera.position.copy(p.pos);
      controls.target.copy(p.target);
      camAnim = null;
      controls.update();
      return;
    }
    camAnim = { from: camera.position.clone(), fromT: controls.target.clone(), to: p.pos, toT: p.target, t0: performance.now() };
  }

  function resize() {
    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || window.innerHeight * 0.75;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const yAxis = new THREE.Vector3(0, 1, 0);
  function update(state, run) {
    if (!currentRun || currentRun !== run) setScene(state);
    for (const g of ghosts) g.visible = !!state.others;
    const st = stateAt(run, state.t);
    const pos = toV3(st.p);
    ball.position.copy(pos);
    ball.quaternion.copy(toQuat(orientationAt(run, state.t)));
    shadow.position.set(pos.x, 0.004, pos.z);
    const hgt = Math.max(pos.y, 0);
    shadow.scale.setScalar(1 + hgt * 0.6);
    shadow.material.opacity = Math.max(0.08, 0.4 - hgt * 0.1);
    const w = toV3(st.w).normalize();
    axisGroup.position.copy(pos);
    axisGroup.quaternion.setFromUnitVectors(yAxis, w);
    if (tube) {
      const n = Math.floor(fracAt(state.t) * tubeSegs) * radial * 6;
      tube.geometry.setDrawRange(0, n);
    }
    if (camAnim) {
      const k = Math.min((performance.now() - camAnim.t0) / 900, 1);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      camera.position.lerpVectors(camAnim.from, camAnim.to, e);
      controls.target.lerpVectors(camAnim.fromT, camAnim.toT, e);
      if (k >= 1) camAnim = null;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  resize();
  return { setScene, setCamera, resize, update };
}
