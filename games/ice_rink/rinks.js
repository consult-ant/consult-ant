// The three rinks and the dressing room. Each rink is a few wide strips painted once, then slid
// past at different speeds; the crowd, snow and spotlights are drawn live on top.
// Sizes are in units of `u`, so a rink looks the same on a phone and on a big screen.

const TW = 1600;                              // width of a repeating strip, in units
const INK = '#3a2136';
const { sin, cos, PI, floor, abs, max, min } = Math;
const seeded = (n) => () => { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; };
const pick = (r, a) => a[floor(r() * a.length)];


// ---------- little drawing helpers ----------
const box = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const round = (c, x, y, w, h, r, f) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); };
const disc = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); };
const poly = (c, pts, f) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fillStyle = f; c.fill(); };
const words = (c, t, x, y, size, f, w = 800) => { c.font = `${w} ${size}px Grandstander, "Trebuchet MS", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = f; c.fillText(t, x, y); };
const star = (c, x, y, r, f) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI - PI / 2, q = i % 2 ? r * 0.45 : r; c.lineTo(x + cos(a) * q, y + sin(a) * q); } c.closePath(); c.fillStyle = f; c.fill(); };
function swag(c, x0, x1, y, sag, fn, n) { for (let i = 0; i <= n; i++) { const k = i / n; fn(x0 + (x1 - x0) * k, y + sag * 4 * k * (1 - k), i); } }

// Someone watching: head, hair or hat, and shoulders. (x, y) is the chin.
const SKINS = ['#f3cba9', '#dba274', '#b97a4c', '#8a5434', '#5d3626', '#f9dcc8'], HAIRS = ['#2b2430', '#4d3024', '#7e4a2b', '#c9652a', '#e6bd62', '#b9bcc6'];
function person(c, r, x, y, k, cols) {
  const skin = pick(r, SKINS), hair = pick(r, HAIRS), coat = pick(r, cols), hat = r(), hc = pick(r, cols);
  c.save(); c.translate(x, y); c.scale(k, k);
  round(c, -21, 5, 42, 70, 16, coat);
  if (hat > 0.75) round(c, -12, 2, 24, 9, 4, hc);
  box(c, -5, -4, 10, 12, skin);
  if (hat < 0.3) round(c, -16, -28, 32, 34, 12, hair);
  c.beginPath(); c.ellipse(0, -13, 13, 15, 0, 0, 7); c.fillStyle = skin; c.fill();
  c.beginPath(); c.arc(0, -16, 14, PI, 0); c.closePath(); c.fillStyle = hat > 0.5 ? hc : hair; c.fill();
  if (hat > 0.5) { round(c, -15, -19, 30, 6, 3, '#fff6e6'); disc(c, 0, -32, 5, '#fff6e6'); }
  disc(c, -4.6, -11, 1.5, INK); disc(c, 4.6, -11, 1.5, INK);
  c.beginPath(); c.arc(0, -8, 4.5, 0.35, PI - 0.35); c.lineWidth = 1.6; c.strokeStyle = '#7a2338'; c.stroke();
  if (r() > 0.8) { c.lineWidth = 7; c.lineCap = 'round'; c.strokeStyle = coat; c.beginPath(); c.moveTo(17, 14); c.lineTo(27, -16); c.stroke(); disc(c, 28, -21, 4.6, skin); }
  c.restore();
}
function crowd(seed, cols, step, k, y) {
  return (c, half) => { const r = seeded(seed); for (let x = step / 2, i = 0; x < TW; x += step, i++) { const j = (r() - 0.5) * step * 0.3, s = k * (0.92 + r() * 0.2), dy = r() * 8, skip = r() < 0.1; const go = i % 2 === half && !skip; if (go) person(c, r, x + j, y - dy, s, cols); else r(); } };
}

// ---------- the rinks ----------
// y runs up from the back edge of the ice: 0 is where the barrier meets it.
const RINKS = {
  local: {
    ice: ['#f4fbff', '#d3ebf7', '#b7dcef'], line: '#5fb0dc', scratch: 'rgba(255,255,255,.85)', sky: '#fbeed6',
    far(c) {
      box(c, 0, -620, TW, 620, '#fbeed6'); box(c, 0, -620, TW, 150, '#f6e0bd');
      for (let x = 0; x < TW; x += 40) box(c, x, -470, 2, 470, '#f4e3c4');
      for (let i = 0; i < 4; i++) {           // big arched windows over the town
        const x = 60 + i * 400, w = 280;
        const arch = (m) => { c.beginPath(); c.moveTo(x - m, -130); c.lineTo(x - m, -330); c.arc(x + w / 2, -330, w / 2 + m, PI, 0); c.lineTo(x + w + m, -130); c.closePath(); };
        arch(14); c.fillStyle = '#ffffff'; c.fill(); c.save(); arch(0); c.clip();
        const g = c.createLinearGradient(0, -470, 0, -130); g.addColorStop(0, '#7cc4ea'); g.addColorStop(1, '#d9f1fb'); c.fillStyle = g; c.fillRect(x, -480, w, 360);
        const r = seeded(50 + i); for (let j = 0; j < 3; j++) { const cx = x + r() * w, cy = -400 + r() * 90; for (const [a, b, q] of [[0, 0, 22], [24, 6, 16], [-24, 7, 15]]) disc(c, cx + a, cy + b, q, '#ffffff'); }
        for (let j = 0; j < 6; j++) { const hx = x - 20 + j * 54, hh = 40 + r() * 46; box(c, hx, -130 - hh, 50, hh, pick(r, ['#f2a98f', '#f6cf96', '#e8867a', '#f3dfc0'])); poly(c, [[hx - 6, -130 - hh], [hx + 25, -160 - hh], [hx + 56, -130 - hh]], pick(r, ['#a34c46', '#7f5a72', '#b8653f'])); box(c, hx + 18, -120 - hh, 13, 16, '#fff8e8'); }
        for (let j = 0; j < 5; j++) disc(c, x + 20 + j * 66, -128, 26, j % 2 ? '#6fb27a' : '#5a9f6c');
        c.restore(); c.lineWidth = 8; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x + w / 2, -470); c.lineTo(x + w / 2, -130); c.moveTo(x, -330); c.lineTo(x + w, -330); c.moveTo(x, -232); c.lineTo(x + w, -232); c.stroke();
        box(c, x - 26, -130, w + 52, 14, '#ffffff'); box(c, x - 26, -116, w + 52, 5, '#e3cda6');
      }
    },
    mid(c) {
      for (let k = 0; k < 4; k++) {           // bunting
        const cols = ['#ee6352', '#3c9ad6', '#f0b32c', '#5fb48a', '#ffffff'];
        c.lineWidth = 2.5; c.strokeStyle = '#8b5f58'; c.beginPath(); swag(c, k * 400, k * 400 + 400, -455, 52, (x, y, i) => c[i ? 'lineTo' : 'moveTo'](x, y), 24); c.stroke();
        swag(c, k * 400, k * 400 + 400, -455, 52, (x, y, i) => { if (i % 2) poly(c, [[x - 15, y], [x + 15, y], [x, y + 32]], cols[((i >> 1) + k * 2) % 5]); }, 20);
      }
      const sign = (x, y, w, t, f, g) => { round(c, x + 4, y + 5, w, 52, 8, 'rgba(58,33,54,.18)'); round(c, x, y, w, 52, 8, f); c.lineWidth = 3; c.strokeStyle = g; c.beginPath(); c.roundRect(x + 5, y + 5, w - 10, 42, 5); c.stroke(); words(c, t, x + w / 2, y + 28, 25, g); };
      sign(350, -345, 190, 'SKATE HIRE', '#3c78b4', '#fff6e6'); sign(1140, -345, 210, 'HOT CHOCOLATE', '#a8473f', '#fff6e6');
      disc(c, 820 - 30, -330, 38, '#fff'); c.lineWidth = 7; c.strokeStyle = '#ee6352'; c.beginPath(); c.arc(790, -330, 38, 0, 7); c.stroke(); c.lineWidth = 4; c.strokeStyle = INK; c.lineCap = 'round'; c.beginPath(); c.moveTo(790, -330); c.lineTo(790, -352); c.moveTo(790, -330); c.lineTo(805, -322); c.stroke();
    },
    crowd: crowd(11, ['#ee6352', '#3c9ad6', '#f0b32c', '#5fb48a', '#8658b8', '#f08aa8'], 84, 1.15, -92),
    near(c) {
      box(c, 0, -84, TW, 84, '#fffaf0'); box(c, 0, -90, TW, 13, '#ee6352'); box(c, 0, -77, TW, 4, '#c94b45'); box(c, 0, -20, TW, 20, '#3c9ad6'); box(c, 0, -20, TW, 4, '#2f80b8');
      for (let x = 0; x < TW; x += 200) { box(c, x - 2, -73, 4, 53, '#e6d9c2'); disc(c, x + 10, -66, 2, '#cdbfa6'); disc(c, x + 10, -28, 2, '#cdbfa6'); }
      for (const [x, t, f] of [[100, 'BE KIND', '#3c78b4'], [500, 'BEND YOUR KNEES', '#a8473f'], [1100, 'ONE WAY ROUND', '#3f7f5f']]) words(c, t, x + (t.length > 8 ? 100 : 0), -45, 25, f);
      for (const x of [300, 900, 1500]) { star(c, x, -46, 19, '#f0b32c'); }

    },
  },
  square: {
    ice: ['#e4eefb', '#b5cbe9', '#8fa9d3'], line: '#f3ddb4', scratch: 'rgba(255,255,255,.7)', sky: '#2c3766',
    far(c) {
      const g = c.createLinearGradient(0, -640, 0, -120); g.addColorStop(0, '#232c5a'); g.addColorStop(0.45, '#58508c'); g.addColorStop(0.78, '#c97b8c'); g.addColorStop(1, '#f7b983'); c.fillStyle = g; c.fillRect(0, -640, TW, 640);
      const r = seeded(9); for (let i = 0; i < 70; i++) disc(c, r() * TW, -630 + r() * 260, 0.8 + r() * 1.5, 'rgba(255,248,226,.85)');
      disc(c, 1180, -500, 34, '#fff1cf'); disc(c, 1194, -508, 29, '#373a70');
      c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= TW; x += 20) c.lineTo(x, -205 - 34 * sin((x / TW) * 4 * PI) - 14 * sin((x / TW) * 10 * PI)); c.lineTo(TW, 0); c.fillStyle = '#6d6799'; c.fill();
      const h = seeded(31), cols = ['#4b4a80', '#5a4a7c', '#434775', '#64507f'];
      for (let i = 0; i < 16; i++) { const x = i * 100, hh = 130 + h() * 90, w = 96; box(c, x, -hh, w, hh, cols[i % 4]); poly(c, [[x - 5, -hh], [x + w / 2, -hh - 52], [x + w + 5, -hh]], '#e9eefb'); poly(c, [[x + 7, -hh], [x + w / 2, -hh - 38], [x + w - 7, -hh]], cols[(i + 1) % 4]); box(c, x + 66, -hh - 52, 13, 34, cols[i % 4]); box(c, x + 63, -hh - 56, 19, 7, '#fff'); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const lit = h() > 0.25; round(c, x + 17 + a * 38, -hh + 18 + b * 48, 22, 30, 3, lit ? '#ffd27a' : '#363765'); if (lit) { box(c, x + 27 + a * 38, -hh + 18 + b * 48, 2, 30, '#b9794c'); box(c, x + 17 + a * 38, -hh + 32 + b * 48, 22, 2, '#b9794c'); } } }
    },
    mid(c) {
      const cols = ['#ffd98a', '#ffb36b', '#fff0c4'];
      for (let k = 0; k < 4; k++) { box(c, k * 400 - 4, -440, 8, 440, '#3d3150'); if (k === 0) box(c, TW - 4, -440, 4, 440, '#3d3150'); c.lineWidth = 2; c.strokeStyle = '#3d3150'; c.beginPath(); swag(c, k * 400, k * 400 + 400, -432, 58, (x, y, i) => c[i ? 'lineTo' : 'moveTo'](x, y), 24); c.stroke(); swag(c, k * 400, k * 400 + 400, -426, 58, (x, y, i) => { if (i && i < 11) { disc(c, x, y, 17, 'rgba(255,205,120,.22)'); disc(c, x, y, 7, cols[i % 3]); } }, 11); }
      const pine = (x, k, lights) => { box(c, x - 7 * k, -70, 14 * k, 70, '#5b3b3c'); for (let i = 0; i < 5; i++) { const w = (96 - i * 17) * k, y = -60 - i * 46 * k; poly(c, [[x - w, y], [x, y - 82 * k], [x + w, y]], i % 2 ? '#2c5f55' : '#275349'); poly(c, [[x - w, y], [x - w * 0.72, y - 24 * k], [x - w * 0.42, y - 4], [x, y - 14 * k], [x + w * 0.42, y - 4], [x + w * 0.72, y - 24 * k], [x + w, y]], 'rgba(236,243,255,.9)'); }
        if (lights) { const r = seeded(77); for (let i = 0; i < 44; i++) { const v = r(), w = (92 - v * 84) * k, lx = x + (r() * 2 - 1) * w * 0.86, ly = -64 - v * 235 * k; const col = pick(r, ['#ffd257', '#ff7a6b', '#8fe0ff', '#fff1c7']); disc(c, lx, ly, 8, col + '40'); disc(c, lx, ly, 3.4, col); } star(c, x, -68 - 266 * k, 24, '#ffd257'); } };
      pine(330, 0.72); pine(1420, 0.8); pine(800, 1.22, true);
      const stall = (x, t, a, b) => { box(c, x, -170, 210, 170, '#6d4540'); box(c, x + 12, -150, 186, 74, '#ffd98f'); for (let i = 0; i < 5; i++) { round(c, x + 24 + i * 36, -112, 24, 36, 5, ['#c94b45', '#5f8f6a', '#e9a13b', '#7f5a9c', '#3c78b4'][i]); } for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(x - 14 + i * 34, -212); c.lineTo(x + 20 + i * 34, -212); c.lineTo(x + 20 + i * 34, -168); c.arc(x + 3 + i * 34, -168, 17, 0, PI); c.closePath(); c.fillStyle = i % 2 ? '#fff6e6' : a; c.fill(); } round(c, x - 20, -222, 250, 14, 7, '#f4f8ff'); round(c, x + 32, -262, 146, 38, 7, b); words(c, t, x + 105, -242, 21, '#fff1d0'); };
      stall(60, 'ROAST NUTS', '#c94b45', '#7c3a45'); stall(1090, 'MITTENS', '#3c78b4', '#2e4a7d'); stall(480, 'COCOA', '#5f8f6a', '#3b5f50');
    },
    crowd: crowd(23, ['#c94b45', '#3c5f8f', '#5f8f6a', '#d99a3f', '#7f4f7f', '#e7d6bd'], 92, 1.12, -88),
    near(c) {
      box(c, 0, -82, TW, 82, '#8b5a45'); for (let y = -76; y < -8; y += 24) { box(c, 0, y, TW, 20, '#a56c50'); box(c, 0, y + 17, TW, 3, '#8b5a45'); }
      for (let x = 0; x < TW; x += 160) { box(c, x, -88, 16, 88, '#7a4b3c'); round(c, x - 5, -98, 26, 13, 6, '#f7faff'); }
      round(c, 0, -91, TW, 10, 0, '#f7faff'); const r = seeded(5);
      for (let k = 0; k < 5; k++) { swag(c, k * 320 + 8, k * 320 + 328, -80, 30, (x, y, i) => { for (let j = 0; j < 3; j++) disc(c, x + (r() - 0.5) * 10, y + (r() - 0.5) * 10, 7, j % 2 ? '#2f6a58' : '#3a7d66'); if (i % 5 === 2) { disc(c, x, y, 9, 'rgba(255,214,122,.4)'); disc(c, x, y, 4.4, i % 2 ? '#ffd257' : '#ff7a6b'); } }, 32); }
      box(c, 0, -9, TW, 9, '#f7faff');
    },
  },
  arena: {
    ice: ['#e5fbf1', '#b5ead6', '#7fc9b6'], line: '#f2c14b', scratch: 'rgba(255,255,255,.75)', sky: '#2e1433',
    far(c) {
      const g = c.createLinearGradient(0, -640, 0, 0); g.addColorStop(0, '#210d28'); g.addColorStop(1, '#5c2352'); c.fillStyle = g; c.fillRect(0, -640, TW, 640);
      const r = seeded(3), cols = ['#8d3f6d', '#6f2f63', '#a14c6a', '#7b3a78', '#b45a62'];
      for (let row = 11; row >= 0; row--) { const y = -142 - row * 38; box(c, 0, y + 20, TW, 40, row % 2 ? '#4a1b47' : '#421741'); for (let x = 10; x < TW; x += 25) { const coat = pick(r, cols), skin = pick(r, ['#c98f74', '#a56b52', '#7d4a40', '#d9a98c']); for (const px of [x + (row % 2) * 12, x + (row % 2) * 12 - TW]) { round(c, px - 9, y + 6, 18, 22, 8, coat); disc(c, px, y, 7.4, skin); } } }
      for (let x = 0; x < TW; x += 400) poly(c, [[x + 180, -130], [x + 196, -430], [x + 224, -430], [x + 240, -130]], '#33112f');
    },
    mid(c) {
      const curtain = (x, w) => { for (let i = 0; i < w / 20; i++) box(c, x + i * 20, -330, 21, 330, i % 2 ? '#a8274f' : '#c23560'); box(c, x - 8, -346, w + 16, 22, '#f2c14b'); for (let i = 0; i < w / 40; i++) { c.beginPath(); c.arc(x + 20 + i * 40, -324, 20, 0, PI); c.fillStyle = '#d8a336'; c.fill(); } };
      curtain(620, 360);
      round(c, 636, -520, 328, 150, 14, '#1d0b22'); c.lineWidth = 7; c.strokeStyle = '#f2c14b'; c.beginPath(); c.roundRect(636, -520, 328, 150, 14); c.stroke(); words(c, 'ICE SHOW', 800, -446, 50, '#ffe2a6'); star(c, 800, -396, 13, '#ff8fb0'); star(c, 762, -396, 9, '#8ff0cf'); star(c, 838, -396, 9, '#8ff0cf');
      for (let i = 0; i < 9; i++) { disc(c, 652 + i * 37, -512, 4, '#fff1c7'); disc(c, 652 + i * 37, -378, 4, '#fff1c7'); }
      box(c, 0, -560, TW, 12, '#170819'); for (let x = 40; x < TW; x += 160) { box(c, x - 3, -560, 6, 26, '#170819'); poly(c, [[x - 15, -520], [x - 9, -540], [x + 9, -540], [x + 15, -520]], '#33203a'); disc(c, x, -519, 11, '#ffe9b0'); }
      for (const x of [200, 1300]) { poly(c, [[x, -480], [x + 90, -480], [x + 90, -300], [x + 45, -330], [x, -300]], '#c23560'); star(c, x + 45, -405, 30, '#f2c14b'); }
    },
    crowd: crowd(41, ['#c23560', '#5b3a8c', '#e0893c', '#2f7f86', '#8d3f6d', '#d9b14a'], 80, 1.15, -90),
    near(c) {
      box(c, 0, -84, TW, 84, '#8f1f48'); box(c, 0, -90, TW, 11, '#f2c14b'); box(c, 0, -79, TW, 3, '#b8842a');
      for (let x = 0; x <= TW; x += 100) { c.beginPath(); c.arc(x + 50, -79, 44, 0, PI); c.fillStyle = '#ad2a58'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#f2c14b'; c.stroke(); disc(c, x, -72, 6, '#ffe9b0'); star(c, x + 50, -56, 11, '#f2c14b'); }
      box(c, 0, -14, TW, 14, '#5c1233'); for (let x = 25; x < TW; x += 50) { disc(c, x, -7, 9, 'rgba(255,226,166,.3)'); disc(c, x, -7, 4, '#ffe2a6'); }
    },
  },
};

// ---------- painting and sliding the strips ----------
let strips = null, stripKey = '';
const TOP = 640;
function paintStrips(id, u, dpr) {
  const key = `${id}|${u.toFixed(3)}|${dpr}`; if (key === stripKey) return strips;
  const q = min(u * dpr, 3600 / TW), R = RINKS[id], make = (h, fn) => { const c = document.createElement('canvas'); c.width = Math.round(TW * q); c.height = Math.round(h * q); const g = c.getContext('2d'); g.scale(c.width / TW, q); g.translate(0, h); fn(g); return { c, h }; };
  strips = { far: make(TOP, R.far), mid: make(590, R.mid), a: make(175, (g) => R.crowd(g, 0)), b: make(175, (g) => R.crowd(g, 1)), near: make(104, R.near) };
  stripKey = key; return strips;
}
export function forgetStrips() { stripKey = ''; }   // after the lettering font arrives

const flakes = Array.from({ length: 90 }, (_, i) => { const r = seeded(i * 97 + 13); r(); return [r(), r(), 0.5 + r(), r() * 6]; });
const marks = Array.from({ length: 26 }, (_, i) => { const r = seeded(i * 31 + 7); r(); return [r() * TW, r(), 40 + r() * 150, (r() - 0.5) * 30, r() > 0.5]; });

// v: { W, H, ground (ice level under the skater), u, cam (how far along), t, calm, cheer (0 to 1), dpr, x (skater) }
export function drawRink(ctx, id, v) {
  const R = RINKS[id], { W, H, u, cam, t, calm } = v, edge = v.ground - 92 * u, S = paintStrips(id, u, v.dpr);
  ctx.fillStyle = R.sky; ctx.fillRect(0, 0, W, edge + 2);
  const slide = (s, k, dy = 0) => { const px = (n) => Math.round(n * v.dpr) / v.dpr, w = px(TW * u), h = s.h * u; for (let x = -px((cam * k * u) % w); x < W; x += w) ctx.drawImage(s.c, x, edge - h + dy, w, h); };   // whole pixels, so strips meet without a seam
  slide(S.far, 0.18);
  if (id === 'arena') {                       // camera flashes and sweeping beams
    if (!calm) for (let i = 0; i < 7; i++) { const k = (t * 0.55 + i * 0.37) % 1; if (k < 0.12) { const x = ((i * 397 + floor(t * 0.55 + i * 0.37) * 211) % 1000) / 1000 * W, y = edge - (170 + ((i * 83 + floor(t * 0.55 + i * 0.37) * 57) % 200)) * u; ctx.globalAlpha = 0.5 * (1 - k / 0.12); disc(ctx, x, y, 7 * u, '#fff6dd'); ctx.globalAlpha = 1; } }
  }
  slide(S.mid, 0.42);
  const beat = calm ? 0 : t * (4 + (v.cheer || 0) * 5), hop = calm ? 0 : 3 + (v.cheer || 0) * 13;
  slide(S.a, 0.66, -abs(sin(beat)) * hop * u); slide(S.b, 0.66, -abs(sin(beat + 1.3)) * hop * u);
  slide(S.near, 0.86);

  // the ice, with the barrier mirrored faintly in it
  const g = ctx.createLinearGradient(0, edge, 0, H); g.addColorStop(0, R.ice[0]); g.addColorStop(0.4, R.ice[1]); g.addColorStop(1, R.ice[2]); ctx.fillStyle = g; ctx.fillRect(0, edge, W, H - edge);
  ctx.save(); ctx.beginPath(); ctx.rect(0, edge, W, H - edge); ctx.clip();
  ctx.save(); ctx.globalAlpha = 0.17; ctx.translate(0, edge * 2); ctx.scale(1, -1); slide(S.near, 0.86); ctx.globalAlpha = 0.045; slide(S.a, 0.66); slide(S.b, 0.66); ctx.restore();
  const depth = H - edge;
  // painted lines and circles, then the scratches of everyone who skated today
  ctx.lineWidth = 7 * u; ctx.strokeStyle = R.line; ctx.globalAlpha = 0.45;
  for (let x = 500 - (cam % 1100); x < W / u + 700; x += 1100) { ctx.beginPath(); ctx.ellipse(x * u, v.ground + 26 * u, 250 * u, 62 * u, 0, 0, 7); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.strokeStyle = R.scratch; ctx.lineCap = 'round';
  for (const [mx, my, l, b, up] of marks) { const y = edge + 14 * u + my * my * (depth - 20 * u), k = 0.86 + 0.5 * (y - edge) / (200 * u), span = max(TW, W / u + 400); let x = ((mx - cam * k) % span); if (x < -200) x += span; ctx.lineWidth = (0.8 + my * 1.6) * u; ctx.beginPath(); ctx.moveTo(x * u, y); ctx.quadraticCurveTo((x + l / 2) * u, y + b * my * u * (up ? 1 : -1), (x + l) * u, y); ctx.stroke(); }
  if (id === 'arena') { const x = v.x, y = v.ground + 4 * u, sg = ctx.createRadialGradient(0, 0, 10, 0, 0, 210 * u); sg.addColorStop(0, 'rgba(255,248,222,.85)'); sg.addColorStop(0.7, 'rgba(255,244,205,.45)'); sg.addColorStop(1, 'rgba(255,244,205,0)'); ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.24); ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 210 * u, 0, 7); ctx.fill(); ctx.restore(); }
  ctx.restore();
  if (id === 'arena') {                       // spotlights from the rig down to the skater
    const y0 = edge - 520 * u; for (const [k, c0] of [[-0.42, '255,214,140'], [0.42, '255,170,196'], [0, '255,248,222']]) { const sw = calm ? 0 : sin(t * 0.7 + k * 5) * 40 * u, x0 = v.x + k * W, tx = v.x + (k ? sw : 0); const lg = ctx.createLinearGradient(0, y0, 0, v.ground); lg.addColorStop(0, `rgba(${c0},.4)`); lg.addColorStop(1, `rgba(${c0},.05)`); ctx.beginPath(); ctx.moveTo(x0 - 8 * u, y0); ctx.lineTo(x0 + 8 * u, y0); ctx.lineTo(tx + 120 * u, v.ground); ctx.lineTo(tx - 120 * u, v.ground); ctx.closePath(); ctx.fillStyle = lg; ctx.fill(); }
  }
}
export function drawWeather(ctx, id, v) {
  if (id !== 'square') return; const { W, H, u, cam, t, calm } = v; ctx.fillStyle = '#fff';
  for (const [a, b, r, ph] of flakes) { const tt = calm ? 0 : t, x = (((a * W * 1.2 - cam * 0.5 * r * u + sin(tt * 0.8 + ph) * 22 * u) % (W * 1.1)) + W * 1.1) % (W * 1.1) - 10, y = ((b + tt * 0.055 * r) % 1) * (H + 20) - 10; ctx.globalAlpha = 0.45 + r * 0.3; ctx.beginPath(); ctx.arc(x, y, (1.4 + r * 1.9) * u, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
}
// A ticket-sized picture of a rink for the dressing room.
export function rinkCard(canvas, id) {
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, u = H / 560, R = RINKS[id], edge = H * 0.8; c.save(); c.scale(1, 1); c.fillStyle = R.sky; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2 - 800 * u, edge); c.scale(u, u); R.far(c); R.mid(c); R.crowd(c, 0); R.crowd(c, 1); R.near(c); c.restore();
  const g = c.createLinearGradient(0, edge, 0, H); g.addColorStop(0, R.ice[0]); g.addColorStop(1, R.ice[2]); c.fillStyle = g; c.fillRect(0, edge, W, H - edge); c.restore();
}

// ---------- the dressing room ----------
// v: { W, H, x (skater), ground, u, t }. Leaves the mirror's rectangle for the reflection.
export function dressingMirror(v) { const w = 250 * v.u, h = 318 * v.u; return { x: v.x - w / 2, y: v.ground - 372 * v.u, w, h }; }
export function drawDressingRoom(ctx, v, reflect) {
  const { W, H, u, x, ground, t } = v, floor0 = ground - 34 * u;
  ctx.fillStyle = '#a9cfc0'; ctx.fillRect(0, 0, W, floor0);
  ctx.fillStyle = '#9cc5b5'; for (let i = -Math.ceil(x / (56 * u)); i * 56 * u + x < W; i++) ctx.fillRect(x + i * 56 * u - 14 * u, 0, 28 * u, floor0);
  ctx.fillStyle = '#6d3a5b'; ctx.fillRect(0, floor0 - 92 * u, W, 92 * u); ctx.fillStyle = '#8a4d72'; ctx.fillRect(0, floor0 - 98 * u, W, 11 * u);
  ctx.fillStyle = '#5b2e4c'; for (let i = -Math.ceil(x / (90 * u)); i * 90 * u + x < W; i++) { ctx.beginPath(); ctx.roundRect(x + i * 90 * u + 8 * u, floor0 - 74 * u, 74 * u, 56 * u, 5 * u); ctx.fill(); }
  ctx.fillStyle = '#d99a63'; ctx.fillRect(0, floor0, W, H - floor0); ctx.fillStyle = '#c98853'; for (let y = floor0, k = 0; y < H; y += 26 * u * (1 + k * 0.35), k++) ctx.fillRect(0, y, W, 2.5 * u);
  // rug
  ctx.beginPath(); ctx.ellipse(x, ground + 6 * u, 178 * u, 32 * u, 0, 0, 7); ctx.fillStyle = '#c94b61'; ctx.fill(); ctx.beginPath(); ctx.ellipse(x, ground + 6 * u, 160 * u, 27 * u, 0, 0, 7); ctx.lineWidth = 4 * u; ctx.strokeStyle = '#ffe2b0'; ctx.stroke();
  // mirror with bulbs round it
  const m = dressingMirror(v), r = 20 * u; ctx.fillStyle = 'rgba(58,33,54,.2)'; ctx.beginPath(); ctx.roundRect(m.x - 18 * u, m.y - 12 * u, m.w + 44 * u, m.h + 40 * u, r + 14 * u); ctx.fill();
  ctx.beginPath(); ctx.roundRect(m.x - 22 * u, m.y - 22 * u, m.w + 44 * u, m.h + 44 * u, r + 16 * u); ctx.fillStyle = '#f0b32c'; ctx.fill(); ctx.lineWidth = 2.5 * u; ctx.strokeStyle = INK; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, r); ctx.fillStyle = '#d7edf0'; ctx.fill(); ctx.stroke(); ctx.clip();
  ctx.fillStyle = '#c4e0e4'; ctx.fillRect(m.x, m.y + m.h * 0.72, m.w, m.h); if (reflect) reflect(m);
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; for (const [a, w] of [[0.06, 26], [0.2, 10]]) { ctx.beginPath(); ctx.moveTo(m.x + m.w * a + 90 * u, m.y); ctx.lineTo(m.x + m.w * a + (90 + w) * u, m.y); ctx.lineTo(m.x + m.w * a + (w - 60) * u, m.y + m.h); ctx.lineTo(m.x + m.w * a - 60 * u, m.y + m.h); ctx.fill(); } ctx.globalAlpha = 1; ctx.restore();
  const bulbs = []; for (let i = 0; i < 6; i++) { const y = m.y + (i + 0.5) / 6 * m.h; bulbs.push([m.x - 11 * u, y], [m.x + m.w + 11 * u, y]); } for (let i = 0; i < 5; i++) bulbs.push([m.x + (i + 0.5) / 5 * m.w, m.y - 11 * u]);
  bulbs.forEach(([bx, by], i) => { const k = v.calm ? 1 : 0.85 + 0.15 * sin(t * 2 + i); ctx.globalAlpha = 0.35 * k; disc(ctx, bx, by, 15 * u, '#fff3c4'); ctx.globalAlpha = 1; disc(ctx, bx, by, 6.4 * u, '#fffbe8'); });
  // pennants on the wall and a kit bag on the floor, where there is room
  const left = m.x - 60 * u; if (left > 90 * u) { const px = left - 70 * u; ctx.lineWidth = 2 * u; ctx.strokeStyle = INK; for (const [dy, c, s] of [[36, '#ee6352', 'YES!'], [118, '#3c78b4', 'GO!']]) { ctx.beginPath(); ctx.moveTo(px - 46 * u, m.y + dy * u); ctx.lineTo(px + 56 * u, m.y + (dy + 26) * u); ctx.lineTo(px - 46 * u, m.y + (dy + 52) * u); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.stroke(); words(ctx, s, px - 16 * u, m.y + (dy + 27) * u, 19 * u, '#fff6e6'); } }
  const bx = m.x + m.w + 96 * u; if (bx < W - 60 * u) { ctx.lineWidth = 2.5 * u; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(bx, ground - 46 * u, 24 * u, PI, 0); ctx.stroke(); ctx.beginPath(); ctx.roundRect(bx - 48 * u, ground - 46 * u, 96 * u, 50 * u, 14 * u); ctx.fillStyle = '#3c78b4'; ctx.fill(); ctx.stroke(); star(ctx, bx, ground - 21 * u, 13 * u, '#f0b32c'); }
}
