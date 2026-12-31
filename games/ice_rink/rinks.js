// The five rinks and the dressing room. Each rink is a few wide strips painted once, then slid
// past at different speeds; the crowd, snow and spotlights are drawn live on top.
// Sizes are in units of `u`, so a rink looks the same on a phone and on a big screen.

import { ROOM as DECOR, byId } from './catalogue.js';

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
// The reef's regulars. Same place and size as a person: (x, y) is the chin.
const peep = (c, x, y, r = 5) => { disc(c, x, y, r, '#fff'); disc(c, x + r * 0.15, y + r * 0.1, r * 0.55, INK); disc(c, x + r * 0.35, y - r * 0.25, r * 0.2, '#fff'); };
const grin = (c, x, y, r, col = '#7a2338') => { c.beginPath(); c.arc(x, y, r, 0.35, PI - 0.35); c.lineWidth = 2; c.lineCap = 'round'; c.strokeStyle = col; c.stroke(); };
function seaCreature(c, r, x, y, k, cols) {
  const a = pick(r, cols), kind = floor(r() * 5), dark = 'rgba(58,33,54,.22)'; c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round';
  if (kind === 0) {                           // octopus, waving
    c.lineWidth = 9; c.strokeStyle = a; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 14, 12); c.quadraticCurveTo(s * 34, 14, s * 30, -14 - r() * 12); c.stroke(); }
    round(c, -21, -4, 42, 76, 14, a); disc(c, 0, -12, 23, a); disc(c, -11, -24, 4, 'rgba(255,255,255,.4)'); for (const s of [-1, 1]) { peep(c, s * 8, -11, 5.4); disc(c, s * 15, -2, 3, '#ff9ab0'); } grin(c, 0, -5, 5);
  } else if (kind === 1) {                    // crab
    c.lineWidth = 6; c.strokeStyle = '#d8443c'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 22, 8); c.lineTo(s * 31, -10); c.stroke(); c.beginPath(); c.arc(s * 31, -20, 11, -PI / 2 + 0.5, 1.5 * PI - 0.5); c.lineTo(s * 31, -20); c.closePath(); c.fillStyle = '#ee5a4a'; c.fill(); c.lineWidth = 4; c.beginPath(); c.moveTo(s * 8, -4); c.lineTo(s * 9, -22); c.stroke(); c.lineWidth = 6; peep(c, s * 9, -25, 5.6); }
    c.beginPath(); c.ellipse(0, 10, 29, 19, 0, 0, 7); c.fillStyle = '#ee5a4a'; c.fill(); round(c, -20, 20, 40, 50, 10, '#d8443c'); grin(c, 0, 6, 7);
  } else if (kind === 2) {                    // a fish, face on
    poly(c, [[-6, -28], [0, -46], [8, -28]], '#ffd257'); for (const s of [-1, 1]) poly(c, [[s * 17, -2], [s * 34, -14], [s * 31, 12]], '#ffd257'); round(c, -12, 10, 24, 60, 8, a); c.beginPath(); c.ellipse(0, -6, 20, 26, 0, 0, 7); c.fillStyle = a; c.fill(); for (const v of [4, 14]) { c.beginPath(); c.ellipse(0, v, 17 - v * 0.4, 3, 0, 0, 7); c.fillStyle = '#fff6e6'; c.fill(); }
    for (const s of [-1, 1]) peep(c, s * 10, -13, 6); c.beginPath(); c.ellipse(0, -3, 5, 3.4, 0, 0, 7); c.fillStyle = '#ff8f9f'; c.fill();
  } else if (kind === 3) {                    // turtle
    c.beginPath(); c.ellipse(0, 26, 34, 34, 0, 0, 7); c.fillStyle = '#7b5a3a'; c.fill(); for (const [u, v] of [[-14, 14], [14, 14], [0, 4]]) disc(c, u, v, 8, '#97734c'); round(c, -9, -4, 18, 24, 8, '#8fbf5c'); disc(c, 0, -14, 17, '#9ccc66'); for (const s of [-1, 1]) peep(c, s * 7, -17, 4.8); grin(c, 0, -10, 6);
  } else {                                    // puffer fish
    for (let i = 0; i < 16; i++) { const t = (i / 16) * 2 * PI; poly(c, [[cos(t - 0.14) * 24, -8 + sin(t - 0.14) * 24], [cos(t) * 34, -8 + sin(t) * 34], [cos(t + 0.14) * 24, -8 + sin(t + 0.14) * 24]], '#d99a2b'); } round(c, -8, 12, 16, 60, 6, '#d99a2b'); disc(c, 0, -8, 26, '#f7c948'); c.beginPath(); c.arc(0, -8, 26, 0.25, PI - 0.25); c.closePath(); c.fillStyle = '#fff3cf'; c.fill(); for (const s of [-1, 1]) peep(c, s * 11, -14, 6.4); disc(c, 0, -2, 3.6, '#c2584f');
  }
  c.beginPath(); c.ellipse(0, 62, 30, 14, 0, 0, 7); c.fillStyle = dark; c.fill(); c.restore();
}
// Moon Base: astronauts, robots and the neighbours.
function moonFolk(c, r, x, y, k, cols) {
  const kind = r(), a = pick(r, cols); c.save(); c.translate(x, y); c.scale(k, k); c.lineCap = 'round';
  if (kind < 0.32) {                          // astronaut
    const skin = pick(r, SKINS); round(c, -23, 4, 46, 72, 15, '#eceff6'); round(c, -11, 18, 22, 14, 4, a); disc(c, 0, -13, 22, '#f6f8fc'); c.beginPath(); c.ellipse(0, -12, 16.5, 14.5, 0, 0, 7); c.fillStyle = skin; c.fill(); disc(c, -5, -12, 1.7, INK); disc(c, 5, -12, 1.7, INK); grin(c, 0, -9, 5); c.beginPath(); c.ellipse(0, -12, 16.5, 14.5, 0, 0, 7); c.fillStyle = 'rgba(150,215,255,.25)'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#aeb8cc'; c.stroke(); c.beginPath(); c.arc(-5, -15, 8, PI, 1.4 * PI); c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.stroke();
  } else if (kind < 0.5) {                    // robot
    round(c, -20, 6, 40, 68, 6, '#8e9ab5'); c.lineWidth = 3; c.strokeStyle = '#c4cde0'; c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -42); c.stroke(); disc(c, 0, -44, 4.5, '#ff6f61'); round(c, -19, -30, 38, 32, 7, '#c4cde0'); round(c, -14, -24, 28, 13, 6, '#25304f'); for (const s of [-1, 1]) disc(c, s * 6.5, -17.5, 3.6, '#6ff2e0'); round(c, -8, -7, 16, 4, 2, '#25304f');
  } else {                                    // aliens: one, two or three eyes
    const n = 1 + floor(r() * 3), wide = 17 + r() * 6; c.lineWidth = 3.4; c.strokeStyle = a; for (const s of n === 1 ? [0] : [-1, 1]) { c.beginPath(); c.moveTo(s * 7, -28); c.quadraticCurveTo(s * 9, -40, s * 14, -44); c.stroke(); disc(c, s * 14, -45, 4.6, '#ffe37a'); }
    round(c, -wide, 0, wide * 2, 74, 15, a); c.beginPath(); c.ellipse(0, -13, wide, 21, 0, 0, 7); c.fillStyle = a; c.fill(); for (let i = 0; i < n; i++) peep(c, (i - (n - 1) / 2) * 11.5, -17 - (n === 3 && i === 1 ? 6 : 0), n === 1 ? 9 : 5.6); grin(c, 0, -5, 7, '#33204a'); if (r() > 0.5) { c.lineWidth = 7; c.strokeStyle = a; c.beginPath(); c.moveTo(wide - 3, 14); c.quadraticCurveTo(wide + 14, 8, wide + 10, -16); c.stroke(); }
  }
  c.restore();
}
function crowd(seed, cols, step, k, y, who = person) {
  return (c, half) => { const r = seeded(seed); for (let x = step / 2, i = 0; x < TW; x += step, i++) { const j = (r() - 0.5) * step * 0.3, s = k * (0.92 + r() * 0.2), dy = r() * 8, skip = r() < 0.1; const go = i % 2 === half && !skip; if (go) who(c, r, x + j, y - dy, s, cols); else r(); } };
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
  reef: {
    ice: ['#fff6f4', '#f7d6e0', '#cda6d6'], line: '#ff8f7a', scratch: 'rgba(255,255,255,.9)', sky: '#0f6f93',
    far(c) {
      const g = c.createLinearGradient(0, -640, 0, 0); g.addColorStop(0, '#8fe6e0'); g.addColorStop(0.3, '#35b3c4'); g.addColorStop(0.7, '#127f9f'); g.addColorStop(1, '#0c5f84'); c.fillStyle = g; c.fillRect(0, -640, TW, 640);
      for (let i = 0; i < 8; i++) { const x = 60 + i * 200, w = 34 + (i % 3) * 22, l = c.createLinearGradient(0, -640, 0, -150); l.addColorStop(0, 'rgba(235,255,240,.42)'); l.addColorStop(1, 'rgba(235,255,240,0)'); poly(c, [[x, -640], [x + w, -640], [x + w * 2 - 70, -150], [x - 90, -150]], l); }   // sunlight from the surface
      const hill = (base, h, n, f) => { c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= TW; x += 20) c.lineTo(x, base - h * sin((x / TW) * n * 2 * PI) - h * 0.5 * sin((x / TW) * n * 6 * PI + 1) + h * 0.5 * sin(1)); c.lineTo(TW, 0); c.closePath(); c.fillStyle = f; c.fill(); };
      hill(-230, 34, 2, '#1b8fa9'); hill(-165, 26, 3, '#146f91');
      // a galleon that came down here long ago
      c.save(); c.translate(1010, -205); c.rotate(-0.1); c.lineWidth = 9; c.strokeStyle = '#0d5673'; for (const [x, h] of [[-70, 190], [20, 235], [105, 165]]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 6, -h); c.moveTo(x - 38, -h * 0.72); c.lineTo(x + 46, -h * 0.76); c.stroke(); }
      poly(c, [[-34, -160], [58, -166], [48, -92], [28, -104], [6, -88], [-20, -98]], '#2a93ab'); poly(c, [[-190, -58], [-150, -20], [150, -30], [205, -92], [190, 40], [140, 90], [-120, 90], [-170, 40]], '#0f5f7e'); for (let i = 0; i < 6; i++) disc(c, -108 + i * 48, 22, 11, '#2aa3b5'); c.restore();
      const r = seeded(14); for (let i = 0; i < 26; i++) { const x = 30 + r() * 1540, h = 120 + r() * 190; if (x > 760 && x < 1260) continue; c.lineWidth = 11; c.lineCap = 'round'; c.strokeStyle = pick(r, ['#12798a', '#17857f', '#0f6a80']); c.beginPath(); c.moveTo(x, -110); c.bezierCurveTo(x - 30, -110 - h * 0.35, x + 34, -110 - h * 0.65, x, -110 - h); c.stroke(); }
    },
    mid(c) {
      const r = seeded(60), branch = (x, y, a, l, w, f, d) => { const x2 = x + cos(a) * l, y2 = y + sin(a) * l; c.lineWidth = w; c.lineCap = 'round'; c.strokeStyle = f; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); if (d) for (const s of [-1, 1]) branch(x2, y2, a + s * (0.36 + r() * 0.2), l * 0.76, w * 0.76, f, d - 1); };
      const brain = (x, k, f, g) => { c.beginPath(); c.ellipse(x, -96, 92 * k, 92 * k, 0, PI, 0); c.lineTo(x + 92 * k, 0); c.lineTo(x - 92 * k, 0); c.fillStyle = f; c.fill(); c.lineWidth = 6; c.strokeStyle = g; for (const q of [0.3, 0.55, 0.8]) { c.beginPath(); for (let a = PI; a <= 2 * PI; a += 0.08) c.lineTo(x + cos(a) * (92 * k * q + sin(a * 14) * 5), -96 + sin(a) * (92 * k * q + sin(a * 14) * 5)); c.stroke(); } };
      const tubes = (x, f, g) => { for (const [d, h, w] of [[0, 190, 40], [44, 250, 46], [92, 160, 38]]) { round(c, x + d, -h, w, h, 14, f); c.beginPath(); c.ellipse(x + d + w / 2, -h + 6, w / 2, 9, 0, 0, 7); c.fillStyle = g; c.fill(); for (let y = -h + 34; y < -100; y += 26) disc(c, x + d + w * 0.3, y, 4, g); } };
      const fan = (x, f, g) => { c.beginPath(); c.moveTo(x, -90); c.arc(x, -170, 92, PI * 0.86, PI * 0.14); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 3; c.strokeStyle = g; for (let i = 0; i <= 10; i++) { const a = PI * (0.92 + i * 0.116); c.beginPath(); c.moveTo(x, -95); c.lineTo(x + cos(a) * 84, -170 + sin(a) * 84); c.stroke(); } };
      brain(150, 1, '#ff9d6e', '#e77747'); branch(330, -70, -PI / 2, 74, 22, '#ff5f8a', 4); tubes(430, '#8d63d2', '#5d3aa3'); fan(690, '#ffc24a', '#e2922a'); branch(850, -70, -PI / 2, 58, 18, '#ff8a4a', 4);
      tubes(1330, '#f0669a', '#b23a70'); fan(1235, '#a77be6', '#7b4fc0'); branch(1530, -70, -PI / 2, 60, 19, '#ffd257', 3);
      // the way in, on a giant shell
      c.save(); c.translate(1035, -90); for (let i = 0; i < 9; i++) { const a = PI + ((i + 0.5) / 9) * PI; c.beginPath(); c.moveTo(0, 0); c.arc(cos(a) * 150, sin(a) * 178, 34, 0, 7); c.fillStyle = i % 2 ? '#ffd9e4' : '#ffb9cf'; c.fill(); poly(c, [[0, 30], [cos(a - 0.19) * 160, sin(a - 0.19) * 185], [cos(a + 0.19) * 160, sin(a + 0.19) * 185]], i % 2 ? '#ffd9e4' : '#ffb9cf'); } c.restore();
      round(c, 925, -218, 220, 62, 14, '#0f5f7e'); c.lineWidth = 4; c.strokeStyle = '#ffe7a3'; c.beginPath(); c.roundRect(925, -218, 220, 62, 14); c.stroke(); words(c, 'REEF RINK', 1035, -185, 34, '#fff3cf');
      for (let i = 0; i < 40; i++) disc(c, r() * TW, -88 - r() * 26, 14 + r() * 12, pick(r, ['#0f7a8c', '#13898f', '#0d6a80']));
    },
    crowd: crowd(17, ['#f2789f', '#9b72dc', '#f59a45', '#4fc3b0', '#5a8fe8'], 98, 1.12, -92, seaCreature),
    near(c) {
      box(c, 0, -80, TW, 80, '#f4d9a4'); for (let x = 0; x < TW; x += 80) { c.beginPath(); c.ellipse(x + 40, -80, 46, 13, 0, 0, 7); c.fillStyle = '#f4d9a4'; c.fill(); } box(c, 0, -13, TW, 13, '#d9b377');
      const r = seeded(8); for (let i = 0; i < 160; i++) disc(c, r() * TW, -72 + r() * 56, 1.6, r() > 0.5 ? '#dcb679' : '#fff0cc');
      const shell = (x, y, k, f, g) => { c.beginPath(); c.moveTo(x, y + 20 * k); for (let i = 0; i <= 5; i++) { const a = PI + (i / 5) * PI; c.arc(x + cos(a) * 20 * k, y + sin(a) * 18 * k, 7.5 * k, a - 1.2, a + 1.2); } c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 2.4 * k; c.strokeStyle = g; for (let i = 0; i <= 4; i++) { const a = PI + ((i + 0.5) / 5) * PI; c.beginPath(); c.moveTo(x, y + 18 * k); c.lineTo(x + cos(a) * 18 * k, y + sin(a) * 17 * k); c.stroke(); } };
      for (let i = -1; i < 8; i++) { const x = 100 + i * 200; if (i % 2) star(c, x, -45, 24, '#ff7a5c'); else shell(x, -48, 1.05, ['#ff9ab8', '#b997ee', '#7fd8cf', '#ffb36b'][i / 2], ['#d95f86', '#8a63c8', '#45aaa2', '#dd843a'][i / 2]); disc(c, x + 100, -42, 9, '#fffdf8'); disc(c, x + 97, -45, 3, '#fff'); c.lineWidth = 2; c.strokeStyle = '#d9c3d8'; c.beginPath(); c.arc(x + 100, -42, 9, 0, 7); c.stroke(); }
    },
  },
  moon: {
    ice: ['#98a2dc', '#565f9f', '#2c3165'], line: '#6ff2e0', scratch: 'rgba(214,224,255,.6)', sky: '#0b0d22',
    far(c) {
      const g = c.createLinearGradient(0, -640, 0, 0); g.addColorStop(0, '#07081a'); g.addColorStop(1, '#1c1f45'); c.fillStyle = g; c.fillRect(0, -640, TW, 640);
      const r = seeded(21); for (let i = 0; i < 260; i++) disc(c, r() * TW, -636 + r() * 460, 0.6 + r() * r() * 2.4, pick(r, ['#ffffff', '#cfe0ff', '#ffe9c4']));
      // home, a long way up
      const ex = 420, ey = -430, R = 96; disc(c, ex, ey, R + 12, 'rgba(120,190,255,.16)'); c.save(); c.beginPath(); c.arc(ex, ey, R, 0, 7); c.clip(); box(c, ex - R, ey - R, R * 2, R * 2, '#2f7fd0');
      for (const pts of [[[-70, -62], [-30, -78], [8, -66], [2, -40], [-22, -34], [-30, -8], [-52, -24], [-78, -30]], [[-30, 2], [-4, 6], [4, 30], [-14, 66], [-26, 44], [-34, 22]], [[36, -60], [84, -52], [96, -10], [66, -14], [58, 8], [74, 40], [52, 60], [36, 30], [22, 6], [28, -30]]]) { c.beginPath(); pts.forEach(([x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; if (!i) c.moveTo(ex + (x + x2) / 2, ey + (y + y2) / 2); const [x3, y3] = pts[(i + 2) % pts.length]; c.quadraticCurveTo(ex + x2, ey + y2, ex + (x2 + x3) / 2, ey + (y2 + y3) / 2); }); c.fillStyle = '#58b368'; c.fill(); }
      c.lineWidth = 9; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.85)'; for (const [x, y, l] of [[-60, -46, 46], [10, -20, 50], [-74, 20, 40], [-8, 52, 56], [30, -76, 24]]) { c.beginPath(); c.moveTo(ex + x, ey + y); c.quadraticCurveTo(ex + x + l / 2, ey + y - 9, ex + x + l, ey + y + 2); c.stroke(); }
      disc(c, ex + 52, ey + 34, R * 1.32, 'rgba(0,0,0,0)'); c.beginPath(); c.arc(ex, ey, R + 2, -PI * 0.32, PI * 0.72); c.arc(ex - 40, ey - 30, R * 1.06, PI * 0.6, -PI * 0.2, true); c.closePath(); c.fillStyle = 'rgba(7,8,30,.5)'; c.fill(); c.restore();
      c.save(); c.translate(1290, -520); c.rotate(-0.35); c.lineWidth = 7; c.strokeStyle = '#e7b98a'; c.beginPath(); c.ellipse(0, 0, 62, 15, 0, 0, 7); c.stroke(); disc(c, 0, 0, 33, '#d98b6a'); box(c, -31, -9, 62, 7, '#e8a985'); box(c, -32, 5, 64, 5, '#c0704f'); c.beginPath(); c.ellipse(0, 0, 62, 15, 0, 0.12, PI - 0.12); c.stroke(); c.restore();
      const ridge = (base, h, n, f) => { c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= TW; x += 16) c.lineTo(x, base - h * abs(sin((x / TW) * n * PI)) - h * 0.35 * abs(sin((x / TW) * n * 3 * PI))); c.lineTo(TW, 0); c.closePath(); c.fillStyle = f; c.fill(); };
      ridge(-190, 62, 5, '#555a86'); ridge(-150, 44, 8, '#777ca6');
      for (let i = 0; i < 22; i++) { const x = 40 + r() * 1520, y = -150 + r() * 60, w = 16 + r() * 34; c.beginPath(); c.ellipse(x, y, w, w * 0.28, 0, 0, 7); c.fillStyle = '#5d628e'; c.fill(); c.beginPath(); c.ellipse(x, y + w * 0.07, w * 0.86, w * 0.19, 0, 0, 7); c.fillStyle = '#8a8fb8'; c.fill(); }
    },
    mid(c) {
      const dome = (x, w, h) => { round(c, x - w / 2 - 12, -128, w + 24, 128, 6, '#aab2ca'); c.beginPath(); c.ellipse(x, -124, w / 2, h, 0, PI, 0); c.closePath(); const g = c.createLinearGradient(0, -124 - h, 0, -124); g.addColorStop(0, 'rgba(150,225,255,.75)'); g.addColorStop(1, 'rgba(255,226,150,.85)'); c.fillStyle = g; c.fill(); c.save(); c.clip(); for (let i = -2; i <= 2; i++) { disc(c, x + i * w * 0.17, -122, w * 0.1, i % 2 ? '#3f8f5c' : '#58b06f'); box(c, x + i * w * 0.17 - 2, -150, 4, 30, '#7a5a45'); } c.restore(); c.lineWidth = 6; c.strokeStyle = '#e6eaf4'; c.beginPath(); c.ellipse(x, -124, w / 2, h, 0, PI, 0); c.stroke(); c.lineWidth = 3; for (const q of [0.33, 0.7]) { c.beginPath(); c.ellipse(x, -124, (w / 2) * q, h, 0, PI, 0); c.stroke(); } };
      dome(210, 260, 150); dome(470, 180, 100); round(c, 320, -150, 80, 40, 10, '#8891ad');
      // a rocket on its pad
      const rx = 1160; box(c, rx + 74, -420, 12, 420, '#7f88a6'); for (let y = -410; y < -100; y += 40) { c.lineWidth = 4; c.strokeStyle = '#7f88a6'; c.beginPath(); c.moveTo(rx + 80, y); c.lineTo(rx + 112, y + 40); c.moveTo(rx + 112, y); c.lineTo(rx + 80, y + 40); c.stroke(); } box(c, rx + 108, -420, 12, 420, '#7f88a6'); box(c, rx + 30, -330, 50, 9, '#7f88a6');
      for (const s of [-1, 1]) poly(c, [[rx + s * 40, -230], [rx + s * 86, -120], [rx + s * 34, -140]], '#e4483f'); c.beginPath(); c.moveTo(rx, -500); c.bezierCurveTo(rx + 66, -410, rx + 58, -230, rx + 36, -128); c.lineTo(rx - 36, -128); c.bezierCurveTo(rx - 58, -230, rx - 66, -410, rx, -500); c.fillStyle = '#f7f8fc'; c.fill(); c.save(); c.clip(); box(c, rx - 70, -500, 140, 74, '#e4483f'); box(c, rx - 70, -196, 140, 20, '#e4483f'); c.globalAlpha = 0.14; box(c, rx - 70, -500, 48, 400, INK); c.restore(); disc(c, rx, -350, 25, '#aab2ca'); disc(c, rx, -350, 18, '#3fb7e8'); disc(c, rx - 6, -356, 5, '#d5f3ff'); disc(c, rx, -276, 14, '#aab2ca'); disc(c, rx, -276, 9, '#3fb7e8');
      // dish, flag and the name in lights
      c.lineWidth = 8; c.strokeStyle = '#aab2ca'; c.beginPath(); c.moveTo(1420, -100); c.lineTo(1420, -210); c.stroke(); c.save(); c.translate(1420, -225); c.rotate(-0.6); c.beginPath(); c.arc(0, -30, 62, 0.1, PI - 0.1); c.closePath(); c.fillStyle = '#e6eaf4'; c.fill(); c.lineWidth = 5; c.beginPath(); c.moveTo(0, -20); c.lineTo(0, -66); c.stroke(); disc(c, 0, -70, 8, '#ff6f61'); c.restore();
      for (const x of [690, 930]) box(c, x, -330, 10, 330, '#8891ad'); round(c, 650, -372, 330, 96, 16, '#161a3c'); c.lineWidth = 5; c.strokeStyle = '#6ff2e0'; c.beginPath(); c.roundRect(650, -372, 330, 96, 16); c.stroke(); c.save(); c.shadowColor = '#6ff2e0'; c.shadowBlur = 16; words(c, 'MOON BASE', 815, -321, 48, '#d8fffa'); c.restore();
      // a rover, parked
      round(c, 760, -168, 130, 44, 12, '#ffb52e'); round(c, 790, -204, 62, 40, 10, '#bfeaff'); for (const x of [780, 825, 870]) { disc(c, x, -116, 19, '#343a5e'); disc(c, x, -116, 8, '#aab2ca'); }
    },
    crowd: crowd(29, ['#7fd86a', '#b58cf0', '#58c9d8', '#f58fb8', '#f2b84b', '#8fe0a8'], 92, 1.12, -92, moonFolk),
    near(c) {
      box(c, 0, -84, TW, 84, '#c9d0e2'); box(c, 0, -90, TW, 12, '#eef1f8'); box(c, 0, -78, TW, 3, '#8891ad');
      for (let x = 0; x < TW; x += 200) { round(c, x + 8, -68, 184, 42, 8, '#aeb7cf'); for (const [a, b] of [[18, -60], [182, -60], [18, -34], [182, -34]]) disc(c, x + a, b, 2.6, '#7b84a3'); }
      for (const [x, t] of [[100, 'MIND THE CRATER'], [700, 'LOW GRAVITY'], [1300, 'EARTH: 384,400 KM']]) words(c, t, x + 0, -46, t.length > 14 ? 18 : 22, '#2c3165');
      for (const x of [300, 500, 900, 1100, 1500]) { disc(c, x, -47, 14, '#7b84a3'); disc(c, x, -47, 10, x % 400 === 300 ? '#6ff2e0' : '#ff8f7a'); }
      box(c, 0, -20, TW, 20, '#2c3165'); c.save(); c.beginPath(); c.rect(0, -20, TW, 20); c.clip(); for (let x = -40; x < TW; x += 40) poly(c, [[x, 0], [x + 20, 0], [x + 40, -20], [x + 20, -20]], '#ffc93d'); c.restore();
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

// Fish that cross the reef, and a visitor over Moon Base. Both keep still for people who ask for less motion.
function passersBy(ctx, id, v, edge) {
  const { W, u, t, calm, cam } = v, T = calm ? 3 : t;
  if (id === 'reef') for (let i = 0; i < 11; i++) {
    const s = 0.7 + ((i * 37) % 10) / 12, left = i % 3 !== 0, span = W + 260 * u, go = T * (26 + (i * 17) % 34) * u + cam * 0.12 * u * (left ? 1 : -1) + i * 211 * u, x = (left ? W + 130 * u - (go % span + span) % span : (go % span + span) % span - 130 * u), y = edge - (210 + ((i * 83) % 330)) * u + sin(T * 1.3 + i) * 9 * u, k = u * s * 1.25, wag = calm ? 0 : sin(T * 9 + i * 2) * 5;
    const [a, b] = [['#ff8a4a', '#fff6e6'], ['#ffd257', '#2f5fae'], ['#f2789f', '#ffe3ec'], ['#8f7bea', '#d9d0ff']][i % 4]; ctx.save(); ctx.translate(x, y); ctx.scale(left ? -k : k, k);
    poly(ctx, [[-20, 0], [-38, -13 + wag], [-33, wag * 0.6], [-38, 13 + wag]], a); poly(ctx, [[-8, -11], [6, -23], [12, -10]], a); ctx.beginPath(); ctx.ellipse(0, 0, 25, 14, 0, 0, 7); ctx.fillStyle = a; ctx.fill(); ctx.save(); ctx.clip(); box(ctx, -12, -20, 7, 40, b); box(ctx, 3, -20, 6, 40, b); ctx.restore(); peep(ctx, 15, -3, 4.2); ctx.restore();
  }
  if (id === 'moon') {
    if (!calm) { const k = (t / 5) % 1, n = floor(t / 5); if (k < 0.16) { const q = k / 0.16, x = W * (0.25 + ((n * 37) % 60) / 100) + q * 240 * u, y = edge - (560 - ((n * 53) % 120)) * u + q * 90 * u, g = ctx.createLinearGradient(x, y, x - 120 * u, y - 45 * u); g.addColorStop(0, `rgba(255,255,255,${1 - q})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 120 * u, y - 45 * u); ctx.lineWidth = 3 * u; ctx.lineCap = 'round'; ctx.strokeStyle = g; ctx.stroke(); } }
    const x = W * (0.5 + 0.42 * sin(T * 0.17)), y = edge - (455 + 16 * sin(T * 1.1)) * u; ctx.save(); ctx.translate(x, y); ctx.scale(u, u); ctx.rotate(cos(T * 0.17) * 0.12);
    disc(ctx, 0, -8, 24, 'rgba(170,240,255,.85)'); ctx.beginPath(); ctx.ellipse(0, -8, 9, 12, 0, 0, 7); ctx.fillStyle = '#7fd86a'; ctx.fill(); peep(ctx, -4, -11, 3.4); peep(ctx, 4, -11, 3.4); ctx.beginPath(); ctx.ellipse(0, 6, 56, 15, 0, 0, 7); ctx.fillStyle = '#b9c2dc'; ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 3, 40, 8, 0, 0, 7); ctx.fillStyle = '#dfe5f4'; ctx.fill(); for (let i = 0; i < 5; i++) disc(ctx, -38 + i * 19, 11 + (i % 4 ? 2 : -1), 4, ['#ff6f61', '#ffd257', '#6ff2e0'][(i + (calm ? 0 : floor(t * 3))) % 3]); ctx.restore();
  }
}
// v: { W, H, ground (ice level under the skater), u, cam (how far along), t, calm, cheer (0 to 1), dpr, x (skater) }
export function drawRink(ctx, id, v) {
  const R = RINKS[id], { W, H, u, cam, t, calm } = v, edge = v.ground - 92 * u, S = paintStrips(id, u, v.dpr);
  ctx.fillStyle = R.sky; ctx.fillRect(0, 0, W, edge + 2);
  const slide = (s, k, dy = 0) => { const px = (n) => Math.round(n * v.dpr) / v.dpr, w = px(TW * u), h = s.h * u; for (let x = -px((cam * k * u) % w); x < W; x += w) ctx.drawImage(s.c, x, edge - h + dy, w, h); };   // whole pixels, so strips meet without a seam
  slide(S.far, 0.18);
  if (id === 'arena') {                       // camera flashes and sweeping beams
    if (!calm) for (let i = 0; i < 7; i++) { const k = (t * 0.55 + i * 0.37) % 1; if (k < 0.12) { const x = ((i * 397 + floor(t * 0.55 + i * 0.37) * 211) % 1000) / 1000 * W, y = edge - (170 + ((i * 83 + floor(t * 0.55 + i * 0.37) * 57) % 200)) * u; ctx.globalAlpha = 0.5 * (1 - k / 0.12); disc(ctx, x, y, 7 * u, '#fff6dd'); ctx.globalAlpha = 1; } }
  }
  passersBy(ctx, id, v, edge); slide(S.mid, 0.42);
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
  const { W, H, u, cam, t, calm } = v;
  if (id === 'reef') { for (const [a, b, r, ph] of flakes.slice(0, 34)) { const tt = calm ? 0 : t, span = W * 1.1, x = (((a * W * 1.2 - cam * 0.4 * r * u + sin(tt * 1.4 + ph) * 12 * u) % span) + span) % span - 10, y = (1 - ((b + tt * 0.06 * r) % 1)) * (H + 40) - 20, q = (3 + r * 5) * u; ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fillStyle = 'rgba(235,255,255,.2)'; ctx.fill(); ctx.lineWidth = 1.4 * u; ctx.strokeStyle = 'rgba(245,255,255,.75)'; ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, q * 0.6, PI * 1.05, PI * 1.45); ctx.stroke(); } return; }
  if (id !== 'square') return; ctx.fillStyle = '#fff';
  for (const [a, b, r, ph] of flakes) { const tt = calm ? 0 : t, x = (((a * W * 1.2 - cam * 0.5 * r * u + sin(tt * 0.8 + ph) * 22 * u) % (W * 1.1)) + W * 1.1) % (W * 1.1) - 10, y = ((b + tt * 0.055 * r) % 1) * (H + 20) - 10; ctx.globalAlpha = 0.45 + r * 0.3; ctx.beginPath(); ctx.arc(x, y, (1.4 + r * 1.9) * u, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
}
// A ticket-sized picture of a rink for the dressing room.
export function rinkCard(canvas, id) {
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, u = H / 560, R = RINKS[id], edge = H * 0.8; c.save(); c.scale(1, 1); c.fillStyle = R.sky; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2 - 800 * u, edge); c.scale(u, u); R.far(c); R.mid(c); R.crowd(c, 0); R.crowd(c, 1); R.near(c); c.restore();
  const g = c.createLinearGradient(0, edge, 0, H); g.addColorStop(0, R.ice[0]); g.addColorStop(1, R.ice[2]); c.fillStyle = g; c.fillRect(0, edge, W, H - edge); c.restore();
}

// ---------- the dressing room ----------
// v: { W, H, x (skater), ground, u, t, room (what has been chosen for it) }
const HOME = Object.fromEntries(Object.entries(DECOR).map(([k, [, list]]) => [k, list[0].id]));
const chosen = (v, k) => byId(DECOR[k][1], (v.room || HOME)[k]);
export function dressingMirror(v) { const w = 250 * v.u, h = 318 * v.u; return { x: v.x - w / 2, y: v.ground - 372 * v.u, w, h }; }
const heart = (c, x, y, r, f) => { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.2, x, y + r); c.fillStyle = f; c.fill(); };
const snowflake = (c, x, y, r, f, w, squash = 1) => { c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * PI / 3, p = (k, b) => [x + cos(a + b) * r * k, y + sin(a + b) * r * k * squash]; c.moveTo(x, y); c.lineTo(...p(1, 0)); for (const s of [-1, 1]) { c.moveTo(...p(0.55, 0)); c.lineTo(...p(0.85, s * 0.3)); } } c.lineWidth = w; c.lineCap = 'round'; c.strokeStyle = f; c.stroke(); };
// the outline of the mirror, g outside the glass. open leaves the bottom edge off, for a light tube
function mirrorPath(c, m, shape, g, r, open = false) {
  const x = m.x - g, y = m.y - g, w = m.w + g * 2, h = m.h + g * 2; c.beginPath();
  if (shape === 'oval') c.ellipse(m.x + m.w / 2, m.y + m.h / 2, w / 2, h / 2, 0, 0, 7);
  else if (shape === 'arch') { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, PI, 0); c.lineTo(x + w, y + h); if (!open) c.closePath(); }
  else if (open) { c.moveTo(x, y + h); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h); }
  else c.roundRect(x, y, w, h, r);
}
// where the lights go: up one side, over the top and down the other, or all the way round an oval
function lightSpots(m, shape, g, u) {
  const out = [], cx = m.x + m.w / 2, w = m.w / 2 + g;
  if (shape === 'oval') { const h = m.h / 2 + g; for (let i = 0; i < 20; i++) { const a = (i / 20) * 2 * PI - PI / 2; out.push([cx + cos(a) * w, m.y + m.h / 2 + sin(a) * h]); } return out; }
  if (shape === 'arch') { const y0 = m.y + m.w / 2; for (let i = 4; i--;) out.push([cx - w, y0 + ((i + 0.55) / 4) * (m.h - m.w / 2)]); for (let i = 0; i < 9; i++) { const a = PI + (i / 8) * PI; out.push([cx + cos(a) * w, y0 + sin(a) * w]); } for (let i = 0; i < 4; i++) out.push([cx + w, y0 + ((i + 0.55) / 4) * (m.h - m.w / 2)]); return out; }
  for (let i = 6; i--;) out.push([m.x - g, m.y + (i + 0.5) / 6 * m.h]); for (let i = 0; i < 5; i++) out.push([m.x + (i + 0.5) / 5 * m.w, m.y - g]); for (let i = 0; i < 6; i++) out.push([m.x + m.w + g, m.y + (i + 0.5) / 6 * m.h]); return out;
}
function drawLights(c, m, shape, id, v) {
  const { u, t, calm } = v, T = calm ? 0 : t, g = 11 * u, spots = lightSpots(m, shape, g, u), glow = (x, y, r, f, a) => { c.globalAlpha = a; disc(c, x, y, r, f); c.globalAlpha = 1; };
  if (id === 'neon') { c.save(); c.lineCap = 'round'; c.shadowColor = '#ff5fa8'; c.shadowBlur = 26 * u * (v.dpr || 1) * (calm ? 1 : 0.9 + 0.1 * sin(t * 2)); for (const [w, f] of [[13, 'rgba(255,95,168,.55)'], [8, '#ff7db9'], [3.4, '#fff0f7']]) { mirrorPath(c, m, shape, g, 30 * u, true); c.lineWidth = w * u; c.strokeStyle = f; c.stroke(); } c.restore(); return; }
  spots.forEach(([x, y], i) => {
    if (id === 'disco') { const col = ['#ff5f5f', '#ffc93d', '#5fe08a', '#4fb8ff', '#c77dff'][i % 5], on = calm ? 1 : max(0.25, 1 - ((T * 5 - i) % 5 + 5) % 5 / 3); glow(x, y, 17 * u, col, 0.42 * on); disc(c, x, y, 7.4 * u, INK); disc(c, x, y, 6.2 * u, col); glow(x, y, 6.2 * u, '#fff', 0.65 * on); }
    else if (id === 'stars') { const k = calm ? 0.8 : 0.5 + 0.5 * sin(T * 2.4 + i * 1.9); glow(x, y, 17 * u, '#ffe27a', 0.18 + 0.3 * k); star(c, x, y, 13 * u, INK); star(c, x, y, 10.4 * u, k > 0.5 ? '#fff3b8' : '#ffd34d'); }
    else if (id === 'flakes') { const k = calm ? 0.8 : 0.6 + 0.4 * sin(T * 1.7 + i * 1.3); glow(x, y, 15 * u, '#d9f3ff', 0.6 * k); disc(c, x, y, 10.5 * u, '#4c86b8'); snowflake(c, x, y, 8.4 * u, '#ffffff', 1.8 * u); }
    else { const k = calm ? 1 : 0.85 + 0.15 * sin(t * 2 + i); glow(x, y, 15 * u, '#fff3c4', 0.35 * k); disc(c, x, y, 6.4 * u, '#fffbe8'); }
  });
}
function drawWalls(c, v, floor0) {
  const { W, u, x, t, calm } = v, w = chosen(v, 'walls'), each = (step, fn) => { for (let i = -Math.ceil(x / (step * u)) - 1; x + i * step * u < W + step * u; i++) fn(x + i * step * u, i); };
  box(c, 0, 0, W, floor0, w.c); const top = floor0 - 98 * u;
  if (!w.pat) each(56, (px) => box(c, px - 14 * u, 0, 28 * u, floor0, w.c2));
  if (w.pat === 'hearts') for (let j = 0, y = top - 26 * u; y > -20 * u; y -= 44 * u, j++) each(58, (px, i) => heart(c, px + (j % 2) * 29 * u, y, 9 * u, i % 2 ? w.c2 : '#fff1f3'));
  if (w.pat === 'stars') each(150, (px, i) => { const r = seeded(300 + ((i % 7) + 7) % 7 * 41); r(); for (let j = 0; j < 9; j++) { const sx = px + r() * 150 * u, sy = top - (14 + r() * 420) * u, q = (3 + r() * 6) * u, ph = r() * 6; c.globalAlpha = calm ? 0.9 : 0.65 + 0.35 * sin(t * 1.6 + ph); star(c, sx, sy, q, j % 3 ? w.c2 : '#ffffff'); } c.globalAlpha = 1; });
  if (w.pat === 'peaks') {
    disc(c, x - 172 * u, top - 262 * u, 30 * u, '#fff0b8'); each(230, (px, i) => { const h = (150 + (((i % 3) + 3) % 3) * 42) * u, l = [px - 150 * u, top], p = [px, top - h], r = [px + 150 * u, top]; poly(c, [l, p, r], i % 2 ? '#6f93bd' : '#7fa4cb'); const a = (q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; poly(c, [p, a(l, 0.4), [px - 22 * u, top - h * 0.7], [px - 4 * u, top - h * 0.56], [px + 20 * u, top - h * 0.72], a(r, 0.4)], '#ffffff'); });
    each(52, (px, i) => { const h = (44 + ((i * 7) % 3 + 3) % 3 * 10) * u; for (const k of [0, 0.36]) poly(c, [[px - 19 * u * (1 - k * 0.6), top - h * k], [px, top - h * (k + 0.62)], [px + 19 * u * (1 - k * 0.6), top - h * k]], '#3f7566'); });
  }
  box(c, 0, floor0 - 92 * u, W, 92 * u, w.panel); box(c, 0, floor0 - 98 * u, W, 11 * u, w.rail); each(90, (px) => round(c, px + 8 * u, floor0 - 74 * u, 74 * u, 56 * u, 5 * u, w.inset));
}
function drawRug(c, id, x, y, u) {
  const oval = (k, f) => { c.beginPath(); c.ellipse(x, y, 178 * u * k, 32 * u * k, 0, 0, 7); c.fillStyle = f; c.fill(); };
  if (id === 'fluffy') { for (const [d, f] of [[4, '#cfd8e8'], [0, '#ffffff']]) { for (let i = 0; i < 22; i++) { const a = (i / 22) * 2 * PI; c.beginPath(); c.ellipse(x + cos(a) * 154 * u, y + d * u + sin(a) * 23 * u, 25 * u, 12 * u, 0, 0, 7); c.fillStyle = f; c.fill(); } c.beginPath(); c.ellipse(x, y + d * u, 158 * u, 25 * u, 0, 0, 7); c.fillStyle = f; c.fill(); } c.lineWidth = 2 * u; c.lineCap = 'round'; c.strokeStyle = '#dbe3f0'; for (let i = 0; i < 16; i++) { const r = seeded(i * 71 + 5); r(); const a = r() * 6.3, k = r(); c.beginPath(); c.arc(x + cos(a) * 135 * u * k, y + sin(a) * 19 * u * k, 6 * u, 0.3, PI - 0.3); c.stroke(); } return; }
  if (id === 'rainbow') { ['#e4574c', '#f3973b', '#f7cf47', '#5fb87a', '#4aa3dc', '#8f63c8', '#fff1dc'].forEach((f, i) => oval(1 - i * 0.135, f)); return; }
  if (id === 'flake') { oval(1, '#4c9fd0'); oval(0.92, '#d8f0fb'); oval(0.86, '#7cc2e6'); snowflake(c, x, y, 130 * u, '#ffffff', 5 * u, 0.18); return; }
  oval(1, '#c94b61'); c.beginPath(); c.ellipse(x, y, 160 * u, 27 * u, 0, 0, 7); c.lineWidth = 4 * u; c.strokeStyle = '#ffe2b0'; c.stroke();
}
// Someone to keep you company: about 60 units tall, sitting at (x, y).
function drawPal(c, id, x, y, u, t, calm) {
  if (id === 'none') return; const T = calm ? 0.8 : t, blink = !calm && (t * 0.7 + 0.4) % 3 < 0.1, bob = sin(T * 2.2) * 0.8; c.save(); c.translate(x, y); c.scale(u, u); c.lineJoin = c.lineCap = 'round';
  const e = (a, b, w, h, f, rot = 0, lw = 2.4) => { c.beginPath(); c.ellipse(a, b, w, h, rot, 0, 7); if (lw) { c.lineWidth = lw * 2; c.strokeStyle = INK; c.stroke(); } c.fillStyle = f; c.fill(); };
  const tri = (pts, f, lw = 2.4) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); if (lw) { c.lineWidth = lw * 2; c.strokeStyle = INK; c.stroke(); } c.fillStyle = f; c.fill(); };
  const eyes = (d, y0, r) => { for (const s of [-1, 1]) { if (blink) { c.beginPath(); c.arc(s * d, y0, r * 0.8, 0.3, PI - 0.3); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); } else { e(s * d, y0, r * 0.8, r, INK, 0, 0); e(s * d + 1.2, y0 - r * 0.4, 1.4, 1.4, '#fff', 0, 0); } } };
  const mouth = (y0) => { c.lineWidth = 1.8; c.strokeStyle = INK; c.beginPath(); c.arc(-3, y0, 3, 0.2, PI - 0.2); c.moveTo(6, y0 + 0.6); c.arc(3, y0, 3, 0.2, PI - 0.2); c.stroke(); };
  c.globalAlpha = 0.18; e(0, 0, 30, 6, INK, 0, 0); c.globalAlpha = 1;
  if (id === 'penguin') {
    const flap = sin(T * 3) * 0.18; for (const s of [-1, 1]) { e(s * 9, -2, 8, 4, '#f59a35'); e(s * 20, -26, 5.5, 15, '#39456f', s * (-0.35 - flap)); } e(0, -26 + bob * 0.4, 20, 24, '#39456f'); e(0, -20 + bob * 0.4, 13.5, 17, '#ffffff', 0, 0); e(0, -52 + bob, 17, 15.5, '#39456f'); for (const s of [-1, 1]) e(s * 5.4, -50 + bob, 7, 8.4, '#ffffff', 0, 0); eyes(6, -52 + bob, 3.4); tri([[-5, -48 + bob], [5, -48 + bob], [0, -41 + bob]], '#f59a35', 1.2);
    c.lineWidth = 9; c.strokeStyle = INK; c.beginPath(); c.moveTo(-14, -39 + bob); c.quadraticCurveTo(0, -33 + bob, 14, -39 + bob); c.stroke(); c.lineWidth = 5.4; c.strokeStyle = '#e4574c'; c.stroke(); c.beginPath(); c.moveTo(9, -36 + bob); c.lineTo(12, -22 + bob); c.lineWidth = 9; c.strokeStyle = INK; c.stroke(); c.lineWidth = 5.4; c.strokeStyle = '#e4574c'; c.stroke();
  } else {
    const cat = id === 'kitten', f = cat ? '#f2a04c' : '#d9a066', d = cat ? '#d57a2a' : '#8a5a3c', wag = sin(T * (cat ? 1.6 : 9)) * (cat ? 9 : 6);
    c.beginPath(); c.moveTo(16, -8); if (cat) c.bezierCurveTo(40, -6, 34 + wag, -30, 38 + wag, -44); else c.quadraticCurveTo(28, -14, 31 + wag, -29); c.lineWidth = 13; c.strokeStyle = INK; c.stroke(); c.lineWidth = 8.4; c.strokeStyle = f; c.stroke();
    e(0, -18, 19, 19, f); e(0, -15, 10, 14, '#fff3df', 0, 0); for (const s of [-1, 1]) e(s * 8, -3, 7, 4.6, cat ? '#fff3df' : f);
    if (cat) for (const s of [-1, 1]) { tri([[s * 5, -57 + bob], [s * 17, -72 + bob], [s * 20, -50 + bob]], f); tri([[s * 10, -59 + bob], [s * 15.5, -66 + bob], [s * 17, -56 + bob]], '#f7b7ad', 0); }
    e(0, -45 + bob, 21, 17.5, f); if (cat) { c.lineWidth = 3; c.strokeStyle = d; c.beginPath(); for (const q of [-6, 0, 6]) { c.moveTo(q, -61 + bob); c.lineTo(q * 0.8, -55 + bob); } c.stroke(); }
    else { e(9, -48 + bob, 8, 8.6, d, 0, 0); for (const s of [-1, 1]) e(s * 20, -45 + bob, 6, 13, d, s * -0.22 + (calm ? 0 : sin(T * 4.5) * 0.04)); }
    e(0, -38.5 + bob, cat ? 9 : 10.5, cat ? 6.4 : 7.6, '#fff3df', 0, 0); eyes(9, -47 + bob, 4); e(0, -42 + bob, cat ? 2.6 : 4, cat ? 2 : 3, cat ? '#ee7f8a' : INK, 0, 0); if (!cat) e(0, -33 + bob, 3.2, 4.6, '#ef7d8c', 0, 0); mouth(-38 + bob);
    if (cat) { c.lineWidth = 1.5; c.strokeStyle = INK; c.beginPath(); for (const s of [-1, 1]) for (const q of [-1, 2.5]) { c.moveTo(s * 13, -39 + q + bob); c.lineTo(s * 27, -41 + q * 2.4 + bob); } c.stroke(); } else { c.lineWidth = 7; c.strokeStyle = INK; c.beginPath(); c.arc(0, -40, 17, 0.9, PI - 0.9); c.stroke(); c.lineWidth = 4; c.strokeStyle = '#3c9ad6'; c.stroke(); disc(c, 0, -22, 4, '#f0b32c'); }
  }
  c.restore();
}
// A picture of the room with one thing changed, for the shelf.
export function roomCard(c, kind, id, room, w, h) {
  const v = { W: w, H: h, x: w / 2, t: 1, calm: true, room: { ...room, pal: 'none', [kind]: id } }; c.save(); c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 10); c.save(); c.clip();
  if (kind === 'pal') { drawDressingRoom(c, { ...v, room: { ...room, pal: 'none' }, u: 0.8, x: w / 2 + 60, ground: h - 24 }); if (id !== 'none') drawPal(c, id, w / 2, h - 20, 1.25, 1, true); }
  else if (kind === 'rug') drawDressingRoom(c, { ...v, u: 0.29, ground: h - 34 });
  else if (kind === 'walls') drawDressingRoom(c, { ...v, u: 0.42, x: -14, ground: h - 6 });
  else drawDressingRoom(c, { ...v, u: 0.28, ground: h - 8 });
  c.restore(); c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 10); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); c.restore();
}
export function drawDressingRoom(ctx, v, reflect) {
  const { W, H, u, x, ground, t } = v, floor0 = ground - 34 * u, frame = chosen(v, 'frame'), shape = frame.shape;
  drawWalls(ctx, v, floor0);
  ctx.fillStyle = '#d99a63'; ctx.fillRect(0, floor0, W, H - floor0); ctx.fillStyle = '#c98853'; for (let y = floor0, k = 0; y < H; y += 26 * u * (1 + k * 0.35), k++) ctx.fillRect(0, y, W, 2.5 * u);
  drawRug(ctx, chosen(v, 'rug').id, x, ground + 6 * u, u);
  // the mirror, its frame and its lights
  const m = dressingMirror(v), r = 20 * u; ctx.save(); ctx.translate(4 * u, 10 * u); mirrorPath(ctx, m, shape, 22 * u, r + 16 * u); ctx.fillStyle = 'rgba(58,33,54,.2)'; ctx.fill(); ctx.restore();
  ctx.lineWidth = 2.5 * u; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
  if (frame.ears) for (const s of [-1, 1]) { const ex = m.x + m.w / 2 + s * 84 * u, ey = m.y - 14 * u; poly(ctx, [[ex - 38 * u, ey], [ex + s * 16 * u, ey - 58 * u], [ex + 38 * u, ey]], frame.c); ctx.stroke(); poly(ctx, [[ex - 18 * u, ey - 6 * u], [ex + s * 11 * u, ey - 40 * u], [ex + 20 * u, ey - 6 * u]], frame.ears); }
  mirrorPath(ctx, m, shape, 22 * u, r + 16 * u); ctx.fillStyle = frame.c; ctx.fill(); ctx.stroke();
  ctx.save(); mirrorPath(ctx, m, shape, 0, r); ctx.fillStyle = '#d7edf0'; ctx.fill(); ctx.stroke(); ctx.clip();
  ctx.fillStyle = '#c4e0e4'; ctx.fillRect(m.x, m.y + m.h * 0.72, m.w, m.h); if (reflect) reflect(m);
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; for (const [a, w] of [[0.06, 26], [0.2, 10]]) { ctx.beginPath(); ctx.moveTo(m.x + m.w * a + 90 * u, m.y); ctx.lineTo(m.x + m.w * a + (90 + w) * u, m.y); ctx.lineTo(m.x + m.w * a + (w - 60) * u, m.y + m.h); ctx.lineTo(m.x + m.w * a - 60 * u, m.y + m.h); ctx.fill(); } ctx.globalAlpha = 1; ctx.restore();
  drawLights(ctx, m, shape, chosen(v, 'lights').id, v); drawPal(ctx, chosen(v, 'pal').id, x - 134 * u, ground + 10 * u, u, t, v.calm);
  // pennants on the wall and a kit bag on the floor, where there is room
  const left = m.x - 60 * u; if (left > 90 * u) { const px = left - 70 * u; ctx.lineWidth = 2 * u; ctx.strokeStyle = INK; for (const [dy, c, s] of [[36, '#ee6352', 'YES!'], [118, '#3c78b4', 'GO!']]) { ctx.beginPath(); ctx.moveTo(px - 46 * u, m.y + dy * u); ctx.lineTo(px + 56 * u, m.y + (dy + 26) * u); ctx.lineTo(px - 46 * u, m.y + (dy + 52) * u); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); ctx.stroke(); words(ctx, s, px - 16 * u, m.y + (dy + 27) * u, 19 * u, '#fff6e6'); } }
  const bx = m.x + m.w + 96 * u; if (bx < W - 60 * u) { ctx.lineWidth = 2.5 * u; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(bx, ground - 46 * u, 24 * u, PI, 0); ctx.stroke(); ctx.beginPath(); ctx.roundRect(bx - 48 * u, ground - 46 * u, 96 * u, 50 * u, 14 * u); ctx.fillStyle = '#3c78b4'; ctx.fill(); ctx.stroke(); star(ctx, bx, ground - 21 * u, 13 * u, '#f0b32c'); }
}
