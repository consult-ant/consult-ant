// The drawn half of the look. Eyes are painted by the shader on big compound domes, from a few numbers per expression, so
// they can blink, squint and swirl smoothly. Mouths are 2D art, painted once at load and swapped on the 3D muzzle.
import * as THREE from 'three';

const TAU = Math.PI * 2, MW = 512, MH = 352, VIEW = 64;      // one mouth picture is 64 drawing units wide, with 0,0 at the lip line
export const MOUTHS = ['smirk', 'grit', 'shout', 'flat', 'ouch', 'grin', 'wobble', 'ooh'];

// Eyes: lid [upper, lower, slant, arch]. Upper and lower are how far each lid is open (1 is fully), a positive slant scowls.
// Then pupil size, gaze [away from nose, up] and kind. `far` is the right eye when the two differ.
const KIND = { eye: 0, happy: 1, hurt: 2, dizzy: 3, star: 4 };
const EXPR = {
  calm: { lid: [0.74, 1.1, 0.02, 0.12], pupil: 0.36 },
  fierce: { lid: [0.36, 0.80, 0.58, 0.02], pupil: 0.27 },
  smug: { lid: [0.16, 0.92, -0.02, 0.10], far: [0.40, 1.0, -0.10, 0.22], pupil: 0.33 },
  shock: { lid: [1.4, 1.4, 0, 0], pupil: 0.15 },
  hurt: { lid: [1.4, 1.4, 0, 0], kind: 'hurt' },
  happy: { lid: [1.4, 1.4, 0, 0], kind: 'happy' },
  blink: { lid: [-0.42, 0.50, 0.04, -0.10], pupil: 0.36 },
  dizzy: { lid: [1.0, 1.1, -0.12, 0.05], kind: 'dizzy' },
  star: { lid: [1.4, 1.4, 0, 0], pupil: 0.62, kind: 'star' },
  shout: { lid: [0.62, 1.05, 0.52, 0], pupil: 0.22 },
};
export const EYES = Object.keys(EXPR);

// how each fighter is drawn
export const FACES = {
  anton: { iris: ['#0a3a4c', '#16c8c0', '#d8ff7a'], ink: '#1c0c1a', lid: '#c4600f', lash: 0, line: '#4a1a1c', mw: 1.0 },
  dotto: { iris: ['#0c3f2a', '#2fce62', '#fdf58a'], ink: '#12060f', lid: '#8a2f9e', lash: 1, line: '#3c1220', mw: 1.12 },
};

function taper(g, pts, w, col) {               // a brush stroke through points, thin at both ends
  g.fillStyle = col; const n = 26, P = [], q = (t) => { const s = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(s)), f = s - i, p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; return [0, 1].map((k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f ** 3)); };
  for (let i = 0; i <= n; i++) P.push(q(i / n)); const A = [], B = [];
  P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = w(i / n), nx = -(b[1] - a[1]) / d * k / 2, ny = (b[0] - a[0]) / d * k / 2; A.push([p[0] + nx, p[1] + ny]); B.unshift([p[0] - nx, p[1] - ny]); });
  g.beginPath(); [...A, ...B].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill();
}
function hole(g, F, pts, { top = 0, low = 0, tongue = true } = {}) {   // an open mouth: serrated edges above and below, like real mouthparts
  const path = () => { g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 3) g.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]); g.closePath(); };
  g.save(); path(); g.clip(); const d = g.createLinearGradient(0, 14, 0, -24); d.addColorStop(0, '#2c0716'); d.addColorStop(1, '#8a1b34'); g.fillStyle = d; g.fillRect(-60, -60, 120, 120);
  if (tongue) { g.fillStyle = '#ff6d7c'; g.beginPath(); g.ellipse(1, -20, 13, 9, 0, 0, TAU); g.fill(); }
  g.fillStyle = '#fff3dc'; const saw = (y, h, s) => { g.beginPath(); g.moveTo(-40, y + s * 30); for (let x = -40; x <= 40; x += 8) { g.lineTo(x, y); g.lineTo(x + 4, y - s * h); } g.lineTo(40, y + s * 30); g.fill(); };
  if (top) saw(top, 5, 1); if (low) saw(low, 5, -1); g.restore(); path(); g.strokeStyle = F.line; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke();
}
function mouth(g, F, name) {
  g.scale(F.mw, 1); const line = (pts, w = 3.6) => taper(g, pts, (t) => w * (0.35 + 0.65 * Math.sin(Math.PI * t)), F.line);
  if (name === 'smirk') { line([[-17, -2], [-4, -4.2], [10, -0.6], [21, 7]], 4.2); line([[18, 10], [23, 7], [22.5, 2]], 2.4); }
  if (name === 'flat') line([[-15, 0], [0, 1.6], [15, -0.4]]);
  if (name === 'grit') { hole(g, F, [[-21, 1], [-15, 9], [13, 9.5], [22, 3.5], [23, -5], [16, -11], [2, -10.5], [-13, -10.5], [-22, -7], [-21, 1]], { tongue: false }); g.fillStyle = '#fff3dc'; g.beginPath(); g.ellipse(0.5, -0.6, 19.5, 8, 0.05, 0, TAU); g.fill(); g.strokeStyle = F.line; g.lineWidth = 1.7; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(-18.5 + i * 3.15, (i % 2 ? 2.7 : -3.1) + (i - 6) * 0.12); g.stroke(); }
  if (name === 'shout') hole(g, F, [[-19, 6], [-9, 13], [10, 13], [20, 7], [22, -7], [13, -25], [0, -25], [-13, -25], [-22, -7], [-19, 6]], { top: 7 });
  if (name === 'ouch') hole(g, F, [[-13, -2], [-8, 10], [9, 11], [14, 0], [13, -13], [7, -16], [0, -15], [-9, -15], [-14, -11], [-13, -2]], { top: 6 });
  if (name === 'grin') { hole(g, F, [[-24, 7], [-11, 2], [11, 2], [24, 8], [21, -10], [10, -18], [0, -18], [-11, -18], [-21, -10], [-24, 7]], { top: -1.5 }); line([[21, 11.5], [26, 8.5], [25.5, 4]], 2.4); line([[-21, 10.5], [-26, 7.5], [-25.5, 3]], 2.4); }
  if (name === 'wobble') line([[-17, -2], [-10, 3], [-3.4, -2.4], [3.4, 3], [10, -2.4], [17, 2]]);
  if (name === 'ooh') hole(g, F, [[-8, 0], [-7, 9], [7, 9], [8, 0], [8, -10], [4.5, -13], [0, -13], [-4.5, -13], [-8, -10], [-8, 0]], {});
}

const V4 = (a) => new THREE.Vector4(...a), P = (e) => [V4(e.lid), V4(e.far || e.lid), V4([...(e.gaze || [-0.24, 0]), e.pupil || 0.34, 0])];
export class Face {
  constructor(who, scale = 1) {
    const F = FACES[who], c = document.createElement('canvas'), W = 4 * MW, H = 2 * MH, k = MW / VIEW; c.width = W * scale; c.height = H * scale; const g = c.getContext('2d'); g.scale(scale, scale); g.lineCap = 'round'; this.cells = {};
    MOUTHS.forEach((n, i) => { const x = (i % 4) * MW, y = Math.floor(i / 4) * MH; g.save(); g.beginPath(); g.rect(x, y, MW, MH); g.clip(); g.translate(x + MW / 2, y + MH / 2 - 6 * k); g.scale(k, -k); mouth(g, F, n); g.restore(); this.cells[n] = new THREE.Vector4(x / W, 1 - (y + MH) / H, MW / W, MH / H); });
    const t = this.tex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; this.canvas = c;
    const col = (h) => ({ value: new THREE.Color(h) });
    this.uniforms = { uFace: { value: t }, uMouth: { value: new THREE.Vector4() }, uLidL: { value: V4([1, 1, 0, 0]) }, uLidR: { value: V4([1, 1, 0, 0]) }, uGaze: { value: V4([0, 0, 0.34, 0]) }, uSpin: { value: 0 }, uIrisA: col(F.iris[0]), uIrisB: col(F.iris[1]), uIrisC: col(F.iris[2]), uInk: col(F.ink), uLidC: col(F.lid), uLash: { value: F.lash } };
    this.goal = P(EXPR.calm); this.set('calm', 'flat');
  }
  // change expression; ease with tick(), or leave `soft` off to snap straight there
  set(e, m, soft = false) { if (e) { const x = EXPR[e]; this.goal = P(x); this.uniforms.uGaze.value.w = KIND[x.kind || 'eye']; if (!soft) this.tick(1); } if (m) this.uniforms.uMouth.value.copy(this.cells[m]); }
  tick(k) { const u = this.uniforms, w = u.uGaze.value.w; u.uLidL.value.lerp(this.goal[0], k); u.uLidR.value.lerp(this.goal[1], k); u.uGaze.value.lerp(this.goal[2], k); u.uGaze.value.w = w; }
}
