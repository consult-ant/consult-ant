// What each element looks like, and the code that draws it on the zoomed card.
// Appearance, flame and compound colours: Wikipedia (element infoboxes and articles, "Flame test").
// These are drawings made from written descriptions, not photographs.
(() => {
  'use strict';

  // symbol: [finish, main colour, caption, [label, words, ...swatches]]
  // The first swatch also tints the card. Elements that nobody has seen are filled in at the end.
  const flame = (words, ...c) => ['Flame colour', words, ...c];
  const comp = (words, ...c) => ['Colour in compounds', words, ...c];
  const LOOK = {
    H: ['flame', '#6f9dff', 'Colourless gas that burns with a pale blue flame'],
    He: ['glow', '#ffab8a', 'Colourless gas. In an electric field it glows a cloudy grey, or reddish-orange at very high voltage'],
    Li: ['cut', '#d6d8da', 'Silvery-white metal', flame('Crimson', '#e02848')],
    Be: ['cast', '#babcba', 'White-grey metal'],
    B: ['fracture', '#3a2d28', 'Black-brown solid', flame('Bright green', '#5fdc4a')],
    C: ['flakes', '#383a3e', 'Black, metallic-looking graphite. Diamond, its other well-known form, is clear'],
    N: ['fog', '#dfe9f2', 'Colourless gas, shown here as a boiling liquid at −196 °C'],
    O: ['liquid', '#a6d3f0', 'Colourless gas, shown here as a liquid at −183 °C, when it is pale blue'],
    F: ['gas', '#efe98a', 'Very pale yellow gas'],
    Ne: ['glow', '#ff4f22', 'Colourless gas that glows orange-red in an electric field'],
    Na: ['cut', '#d9d8d4', 'Silvery-white metal', flame('Bright yellow', '#ffc41c')],
    Mg: ['brushed', '#b9bcbd', 'Shiny grey metal', flame('Intense white, when the metal burns', '#ffffff')],
    Al: ['foil', '#cdd1d4', 'Silvery-grey metal'],
    Si: ['spangle', '#93a5bd', 'Crystals with shiny, bluish faces'],
    P: ['powder', '#8c211b', 'Red phosphorus is shown here. There are white, violet and black forms too', flame('Pale blue-green', '#8fe0cf')],
    S: ['lumps', '#f4de34', 'Lemon-yellow crystals', flame('Blue', '#4f7dff')],
    Cl: ['gas', '#bfd658', 'Pale yellow-green gas'],
    Ar: ['glow', '#a877ff', 'Colourless gas that glows lilac or violet in an electric field'],
    K: ['cut', '#d4d4da', 'Silvery-white metal that turns faintly bluish-purple in air', flame('Lilac', '#c99cf0'), '#5d5379'],
    Ca: ['cast', '#d0cbb6', 'Silver-white metal with a pale yellow tint, dull grey once it tarnishes', flame('Orange-red', '#ff6530')],
    Sc: ['polish', '#d6d6d3', 'Silvery-white metal', flame('Orange', '#ff9a3c')],
    Ti: ['brushed', '#b7b5b1', 'Silvery grey-white metal', flame('Silver-white', '#e8eaec')],
    V: ['brushed', '#a2adbd', 'Blue-grey, silvery metal', comp('Violet, green, blue or yellow, depending on its charge', '#8a62d0', '#3f9f6b', '#3f8fd8', '#eec13a')],
    Cr: ['polish', '#d0d6db', 'Silvery metal', comp('Green, violet, yellow or orange', '#2f9d62', '#7a55b5', '#f2cf2f', '#f0812a')],
    Mn: ['cast', '#b5b3ae', 'Silvery metal', comp('Deep violet permanganate and pale pink salts', '#8b35ad', '#f3bccb')],
    Fe: ['cast', '#a4a5a7', 'Shiny metal with a greyish tinge', comp('Yellow, red and brown pigments', '#b8472a', '#d79f35', '#6b3d26')],
    Co: ['brushed', '#a2acbd', 'Hard, shiny, bluish-grey metal', comp('Deep blue in glass, pink in water', '#2f55d8', '#ee93ad')],
    Ni: ['polish', '#d3cbb2', 'Shiny silver metal with a gold tinge', comp('Green', '#3fb572')],
    Cu: ['brushed', '#e29568', 'Red-orange metal', flame('Green or blue-green', '#2ecb94', '#2fb6c4')],
    Zn: ['spangle', '#b5babe', 'Silver-grey metal'],
    Ga: ['drip', '#b9c4d2', 'Silvery-blue metal, shown just as it starts to melt at 30 °C'],
    Ge: ['fracture', '#b4b5b4', 'Greyish-white solid', flame('Pale blue', '#a9c8f5')],
    As: ['fracture', '#bcbec0', 'Metallic grey solid', flame('Blue', '#5b8dff')],
    Se: ['fracture', '#afafb5', 'Grey, metallic-looking solid. There are red and glassy black forms too', flame('Azure blue', '#3f94ff')],
    Br: ['boil', '#8f2a10', 'Reddish-brown liquid that gives off a vapour of the same colour'],
    Kr: ['glow', '#dfe4ff', 'Colourless gas with a whitish glow in an electric field'],
    Rb: ['cut', '#d8d6d2', 'Silver-white metal', flame('Violet-red', '#d22e70')],
    Sr: ['cast', '#d1cbb4', 'Silvery-white metal with a pale yellow tint', flame('Crimson to scarlet', '#ee2b30')],
    Y: ['polish', '#d3d4d2', 'Silvery-white metal'],
    Zr: ['brushed', '#c6c7c5', 'Silvery-white metal'],
    Nb: ['brushed', '#a6acb8', 'Grey metal, bluish once it reacts with air', flame('Green or blue', '#4fbf86', '#4f86e8')],
    Mo: ['brushed', '#a8abac', 'Grey metal', flame('Yellowish-green', '#c3dc4a')],
    Tc: ['polish', '#adafb1', 'Shiny grey metal'],
    Ru: ['cast', '#cfcfcd', 'Silvery-white metal'],
    Rh: ['polish', '#dcdcda', 'Silvery-white metal'],
    Pd: ['polish', '#d2d1cc', 'Silvery-white metal'],
    Ag: ['polish', '#e9e8e4', 'Shiny white metal'],
    Cd: ['spangle', '#b0bac8', 'Silvery, bluish-grey metal', flame('Brick red', '#c9492f')],
    In: ['cut', '#bdc0c4', 'Shiny silvery-grey metal', flame('Indigo blue', '#5546e0')],
    Sn: ['spangle', '#d0d0cb', 'Silvery-white metal', flame('Blue-white', '#cfe0ff')],
    Sb: ['fracture', '#b8bbbe', 'Shiny silvery-grey solid', flame('Pale green', '#a8e0a0')],
    Te: ['fracture', '#b1b3b7', 'Shiny silvery-grey crystals, or a brown-black powder', flame('Pale green', '#a8e0a0')],
    I: ['iodine', '#7a3fb8', 'Shiny metallic-grey solid with a violet vapour'],
    Xe: ['glow', '#5c8dff', 'Colourless gas that glows blue in an electric field'],
    Cs: ['cut', '#e0c988', 'Pale gold metal', flame('Blue-violet', '#6f5bff')],
    Ba: ['cast', '#c6c1aa', 'Silvery-grey metal with a pale yellow tint', flame('Light apple green', '#a4de58')],
    La: ['cast', '#d0d0cc', 'Silvery-white metal'],
    Ce: ['cast', '#c8c7c2', 'Silvery-white metal', flame('Yellow', '#f5cf3a')],
    Pr: ['cut', '#cccdc8', 'Greyish-white metal that grows a green coating in air', comp('Yellowish-green', '#b7cf45'), '#5d7340'],
    Nd: ['cast', '#cdccca', 'Silvery-white metal', comp('Lavender, blue or reddish-purple in glass', '#b48ce0', '#6d86d8', '#9a3f80')],
    Pm: ['polish', '#bdbdbb', 'Metallic', comp('Pink', '#f29bb4')],
    Sm: ['cast', '#cfcec8', 'Silvery-white metal', comp('Blood-red, for one of its ions', '#b3182a')],
    Eu: ['cut', '#d2cdb2', 'Silvery-white metal with a pale yellow tint, usually hidden by tarnish', ['Glow in phosphors', 'Red', '#ff4030'], '#6e6a55'],
    Gd: ['brushed', '#cbcbc8', 'Silvery-white metal'],
    Tb: ['cast', '#cccdca', 'Silvery-white metal', ['Glow in phosphors', 'Green', '#54de6c']],
    Dy: ['polish', '#cfcfcc', 'Silvery-white metal', comp('Yellow', '#e6cc48')],
    Ho: ['brushed', '#cdccc8', 'Silvery-white metal'],
    Er: ['polish', '#d2d0ce', 'Silvery-white metal', comp('Rose pink', '#f490b0')],
    Tm: ['cast', '#bfc1c2', 'Silvery-grey metal', ['Glow of its ions', 'Bright blue', '#3f8cff']],
    Yb: ['cut', '#d3cfba', 'Silvery-white metal with a pale yellow tint'],
    Lu: ['polish', '#d4d5d4', 'Silvery-white metal'],
    Hf: ['brushed', '#a5aab0', 'Steel-grey metal'],
    Ta: ['brushed', '#9fabbc', 'Grey-blue metal', flame('Blue', '#4f8cff')],
    W: ['brushed', '#bdbdb9', 'Shiny greyish-white metal', flame('Green', '#49c46a')],
    Re: ['cast', '#b0b1b1', 'Silvery-greyish metal'],
    Os: ['crystals', '#b0c0d4', 'Silvery metal with a blue cast'],
    Ir: ['polish', '#dadbda', 'Silvery-white metal'],
    Pt: ['polish', '#dad8d2', 'Silvery-white metal'],
    Au: ['foil', '#ecb92f', 'Yellow metal'],
    Hg: ['pool', '#c9ced2', 'Silvery liquid, and the only metal that is liquid at 20 °C'],
    Tl: ['cut', '#cccecf', 'Silvery-white metal', flame('Pure green', '#3ee052')],
    Pb: ['cast', '#a1a5aa', 'Metallic grey', flame('Blue-white', '#cfe0ff')],
    Bi: ['hopper', '#cdbfb4', 'Shiny, brownish-silver metal, often with a rainbow tarnish'],
    Po: ['polish', '#c4c6c8', 'Silvery metal', ['Glow in the air around it', 'Blue', '#5fa0ff']],
    Rn: ['gas', '#cfd6d8', 'Colourless gas with no smell, so there is nothing to notice'],
    Ra: ['polish', '#d8d9d8', 'Silvery-white metal', flame('Crimson', '#dc2440')],
    Ac: ['aura', '#6db4ff', 'Silvery-white metal that glows an eerie blue'],
    Th: ['cast', '#b9bab9', 'Silvery metal'],
    Pa: ['polish', '#cfd0cf', 'Bright, silvery metal'],
    U: ['cut', '#a9abac', 'Silvery-grey metal that forms a flaking black coat in air', comp('Yellow, in glass and pottery glazes', '#dce23a'), '#1d1c1b'],
    Np: ['cast', '#bcbdbd', 'Silvery metal', comp('Purple, yellow-green, blue-green or pink, depending on its charge', '#6a55c8', '#c4d670', '#3fa89a', '#f0a8b0')],
    Pu: ['cut', '#c2c2c0', 'Silvery-white metal that tarnishes to dark grey in air', comp('Violet, brown, pink-orange or green, depending on its charge', '#8260d0', '#7a4a2c', '#f29a78', '#3f7a4a'), '#3b3a39'],
    Am: ['cast', '#cfcfcd', 'Silvery-white metal'],
    Cm: ['aura', '#b860ff', 'Silvery metal that glows purple in the dark'],
    Bk: ['polish', '#c3c4c4', 'Silvery metal'],
    Cf: ['cast', '#c0c1c1', 'Silvery metal'],
    Es: ['aura', '#4f86ff', 'Silvery metal that glows blue in the dark'],
    At: ['unseen', '#8d97a0', 'Nobody knows. A piece big enough to see would vaporise in its own heat'],
    Fr: ['unseen', '#8d97a0', 'Nobody knows. A piece big enough to see would vaporise in its own heat'],
  };
  const UNSEEN = ['unseen', '#8d97a0', 'Nobody knows. Only tiny amounts have ever been made'];

  // ---- Small helpers ----
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  const lit = (c, t) => t >= 0 ? mix(c, '#ffffff', t) : mix(c, '#000000', -t);
  const fade = (c, a) => `rgba(${rgb(c)},${a})`;
  const seeded = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const TAU = Math.PI * 2;

  let grainTile;
  const grain = () => {
    if (grainTile) return grainTile;
    const n = 160, r = seeded(7), c = grainTile = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d'), d = x.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r() * 255; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    return c;
  };
  // random grain, stretched by sx and sy
  const noise = (x, w, h, sx, sy, alpha) => {
    const n = 160;
    x.save();
    x.globalAlpha = alpha;
    x.globalCompositeOperation = 'overlay';
    for (let i = 0; i < w; i += n * sx) for (let j = 0; j < h; j += n * sy) x.drawImage(grain(), i, j, n * sx, n * sy);
    x.restore();
  };
  const ramp = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
  const halo = (x, cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
  const path = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); };

  // A bumpy surface lit from the top left. Height is layered random noise; crease folds it into sharp ridges.
  const relief = (x, { w, h, c, r }, { sx, sy = sx, layers = 4, crease = 0, depth, dark = -.4, bright = .6 }) => {
    const N = 64, lat = Float32Array.from({ length: N * N }, r), W = Math.ceil(w), H = Math.ceil(h);
    const at = (u, v) => {
      const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
      const g = (m, n) => lat[(n & N - 1) * N + (m & N - 1)];
      return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q;
    };
    const ht = new Float32Array((W + 1) * (H + 1));
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      let v = 0, amp = 1, f = 1;
      for (let k = 0; k < layers; k++) { const n = at((i * .92 + j * .39) / sx * f + k * 17, (j * .92 - i * .39) / sy * f + k * 9); v += amp * (crease ? 1 - Math.abs(2 * n - 1) : n); amp *= .5; f *= 2.03; }
      ht[j * (W + 1) + i] = v;
    }
    const t = document.createElement('canvas'); t.width = W; t.height = H;
    const g = t.getContext('2d'), d = g.createImageData(W, H), base = rgb(c);
    for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) {
      const k = j * (W + 1) + i, slope = (ht[k + 1] - ht[k]) * .7 + (ht[k + W + 1] - ht[k]) * .7;
      const v = Math.max(dark, Math.min(bright, slope * depth)), to = v > 0 ? 255 : 0, m = Math.abs(v);
      for (let q = 0; q < 3; q++) d.data[o + q] = base[q] + (to - base[q]) * m;
      d.data[o + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    x.drawImage(t, 0, 0, w, h);
  };

  // Voronoi cells, by trimming the plate with the halfway line to every other seed
  const cells = (w, h, seeds) => seeds.map(([sx, sy], i) => {
    let poly = [[-9, -9], [w + 9, -9], [w + 9, h + 9], [-9, h + 9]];
    seeds.forEach(([ox, oy], j) => {
      if (i === j || !poly.length) return;
      const nx = ox - sx, ny = oy - sy, mid = (ox * ox + oy * oy - sx * sx - sy * sy) / 2, out = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length], a = p[0] * nx + p[1] * ny - mid, b = q[0] * nx + q[1] * ny - mid;
        if (a <= 0) out.push(p);
        if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      });
      poly = out;
    });
    return { c: [sx, sy], poly };
  }).filter(c => c.poly.length > 2);
  const scatter = (w, h, size, r) => { const s = []; for (let a = 0; a < w + size; a += size) for (let b = 0; b < h + size; b += size) s.push([a + (r() - .5) * size * .95, b + (r() - .5) * size * .95]); return s; };

  const blob = (x, cx, cy, rx, ry, r, wobble = .06) => {
    const n = 9, pts = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = 1 + (r() - .5) * 2 * wobble; return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]; });
    x.beginPath();
    pts.forEach((p, i) => { const q = pts[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; i ? x.quadraticCurveTo(...p, ...m) : x.moveTo(...m); if (!i) x.moveTo(...m); });
    x.quadraticCurveTo(...pts[0], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
    x.closePath();
  };

  // A round-bottomed flask centred on the symbol. fill() paints what is inside it.
  const flask = (x, s, fill) => {
    const R = Math.min(s.h * .74, s.w * .3, 98), n = 19, top = s.y - R - 34, a = Math.asin(n / R);
    const outline = () => { x.beginPath(); x.moveTo(s.x - n, top); x.lineTo(s.x - n, s.y - R * Math.cos(a)); x.arc(s.x, s.y, R, -Math.PI / 2 - a, -Math.PI / 2 + a, true); x.lineTo(s.x + n, top); x.closePath(); };
    x.save(); outline(); x.clip(); fill(R, top); x.restore();
    outline(); x.strokeStyle = 'rgba(232,240,244,.55)'; x.lineWidth = 2; x.stroke();
    x.beginPath(); x.moveTo(s.x - n - 5, top); x.lineTo(s.x + n + 5, top); x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = 'rgba(232,240,244,.7)'; x.stroke();
    x.beginPath(); x.arc(s.x, s.y, R - 9, Math.PI * .84, Math.PI * 1.12); x.lineWidth = 5; x.strokeStyle = 'rgba(255,255,255,.5)'; x.stroke();
  };
  const puffs = (x, r, n, area, size, colour, a) => { for (let i = 0; i < n; i++) { const [px, py] = area(r()), q = size * (.6 + r() * .8); x.fillStyle = halo(x, px, py, q, [[0, fade(colour, a)], [1, fade(colour, 0)]]); x.fillRect(px - q, py - q, q * 2, q * 2); } };

  // ---- Finishes. o = { w, h, c colour, rim, r random, s symbol box centre and size } ----
  const rock = (o, x, size, depth, edge) => {
    cells(o.w, o.h, scatter(o.w, o.h, size, o.r)).forEach(({ c, poly }) => {
      const apex = [c[0] + (o.r() - .5) * size * .5, c[1] + (o.r() - .5) * size * .5], tone = (o.r() - .5) * depth * .7;
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], ang = Math.atan2((p[1] + q[1]) / 2 - apex[1], (p[0] + q[0]) / 2 - apex[0]);
        const v = Math.cos(ang + 2.3) * depth + tone, col = lit(o.c, Math.max(-.62, Math.min(.62, v)));
        path(x, [p, q, apex]); x.fillStyle = col; x.strokeStyle = col; x.lineWidth = .7; x.fill(); x.stroke();
      });
      path(x, poly); x.strokeStyle = edge; x.lineWidth = 1; x.stroke();
    });
  };
  const DRAW = {
    polish(x, { w, h, c, r }) {
      const k = r() * .12;
      x.fillStyle = ramp(x, 0, 0, w * .75, h, [[0, lit(c, .35)], [.16 + k, lit(c, -.16)], [.3 + k, lit(c, .55)], [.36 + k, lit(c, .2)], [.58, lit(c, -.2)], [.72, lit(c, .4)], [.86, lit(c, 0)], [1, lit(c, -.24)]]);
      x.fillRect(0, 0, w, h);
      x.fillStyle = halo(x, w * (.2 + r() * .6), h * .24, w * .7, [[0, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]);
      x.fillRect(0, 0, w, h);
      noise(x, w, h, 1, 1, .05);
    },
    brushed(x, { w, h, c, r }) {
      const k = r() * .2;
      x.fillStyle = ramp(x, 0, 0, w, h * .5, [[0, lit(c, -.1)], [.25 + k, lit(c, .32)], [.55 + k, lit(c, -.04)], [1, lit(c, .04)]]);
      x.fillRect(0, 0, w, h);
      noise(x, w, h, 26, 1, .3);
      noise(x, w, h, 9, .7, .14);
    },
    cast(x, { w, h, c, r }) {
      x.fillStyle = ramp(x, 0, 0, w, h, [[0, lit(c, .24)], [.5, c], [1, lit(c, .08)]]);
      x.fillRect(0, 0, w, h);
      noise(x, w, h, 9, 9, .2);
      noise(x, w, h, 2.4, 2.4, .26);
      for (let i = 0; i < 150; i++) {
        const a = r() * w, b = r() * h, q = .6 + r() * r() * 3;
        x.beginPath(); x.ellipse(a, b, q * 1.3, q, 0, 0, TAU); x.fillStyle = fade(lit(c, -.55), .4); x.fill();
        x.beginPath(); x.ellipse(a + .7, b + .9, q * 1.3, q, 0, .2, 2.6); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = .8; x.stroke();
      }
    },
    spangle(x, o) {
      cells(o.w, o.h, scatter(o.w, o.h, 74, o.r)).forEach(({ c, poly }) => {
        const a = o.r() * TAU, dx = Math.cos(a) * 55, dy = Math.sin(a) * 55, t = (o.r() - .5) * .3;
        x.save(); path(x, poly); x.clip();
        x.fillStyle = ramp(x, c[0] - dx, c[1] - dy, c[0] + dx, c[1] + dy, [[0, lit(o.c, t + .3)], [1, lit(o.c, t - .16)]]);
        x.fillRect(c[0] - 130, c[1] - 130, 260, 260);
        x.translate(...c); x.rotate(a); x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 1;
        for (let k = -120; k < 120; k += 5) { x.beginPath(); x.moveTo(-130, k); x.lineTo(130, k + (o.r() - .5) * 8); x.stroke(); }
        x.restore();
        path(x, poly); x.strokeStyle = fade(lit(o.c, -.45), .45); x.lineWidth = .8; x.stroke();
      });
    },
    foil(x, o) {
      relief(x, o, { sx: 120, layers: 3, crease: 1, depth: 17, dark: -.3, bright: .75 });
      x.fillStyle = ramp(x, 0, 0, o.w, o.h, [[0, 'rgba(255,255,255,.35)'], [.35, 'rgba(255,255,255,0)'], [.6, 'rgba(255,255,255,.22)'], [1, 'rgba(0,0,0,.06)']]);
      x.fillRect(0, 0, o.w, o.h);
    },
    // rough, lumpy crystals
    lumps(x, o) { relief(x, o, { sx: 26, layers: 4, depth: 3.4, dark: -.32, bright: .55 }); },
    // broken, layered solid with sharp edges
    fracture(x, o) { relief(x, o, { sx: 88, sy: 40, layers: 5, crease: 1, depth: 5.5, dark: -.34, bright: .55 }); },
    crystals(x, o) { rock(o, x, 30, .26, 'rgba(255,255,255,.35)'); },
    flakes(x, o) { relief(x, o, { sx: 190, sy: 24, layers: 5, crease: 1, depth: 3.6, dark: -.6, bright: .3 }); },
    powder(x, o) {
      x.fillStyle = o.c; x.fillRect(0, 0, o.w, o.h);
      noise(x, o.w, o.h, 14, 14, .3);
      for (let i = 0; i < 9000; i++) { x.fillStyle = fade(lit(o.c, o.r() < .5 ? -.45 : .18), .6); const q = .7 + o.r() * 1.5; x.fillRect(o.r() * o.w, o.r() * o.h, q, q); }
    },
    // soft metal, freshly sliced: bright face, tarnished skin round the edge
    cut(x, o) {
      const { w, h, c, r } = o, rim = o.rim || '#5a5753';
      x.fillStyle = rim; x.fillRect(0, 0, w, h); noise(x, w, h, 3, 3, .5);
      const edge = [], step = 22, off = () => 5 + r() * 6;
      for (let a = 0; a < w; a += step) edge.push([a + 8, off()]);
      for (let b = 14; b < h - 8; b += step) edge.push([w - off(), b]);
      for (let a = w - 8; a > 0; a -= step) edge.push([a, h - off()]);
      for (let b = h - 14; b > 8; b -= step) edge.push([off(), b]);
      x.save(); path(x, edge); x.clip();
      x.fillStyle = ramp(x, 0, 0, w, h, [[0, lit(c, .3)], [.4, c], [.62, lit(c, .34)], [1, lit(c, -.14)]]); x.fillRect(0, 0, w, h);
      for (let k = 60; k < h * 1.7; k += 3 + r() * 9) { x.beginPath(); x.arc(-w * .5, -h * .15, k, 0, Math.PI / 2 + .5); x.strokeStyle = r() < .5 ? 'rgba(255,255,255,.3)' : fade(lit(c, -.5), .2); x.lineWidth = .6 + r() * 1.6; x.stroke(); }
      x.restore();
      path(x, edge); x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1; x.stroke();
    },
    drip(x, o) {
      const { w, c, r, s } = o, y = s.y + s.h * .52;
      const run = [[.08, 26], [.2, 74], [.34, 16], [.47, 34], [.63, 12], [.78, 104], [.92, 30]];
      x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, y);
      [...run].reverse().forEach(([p, d]) => { const m = p * w, b = 11 + r() * 5; x.bezierCurveTo(m + b + 9, y, m + b, y + 4, m + b, y + d * .6); x.bezierCurveTo(m + b, y + d + 9, m - b, y + d + 9, m - b, y + d * .6); x.bezierCurveTo(m - b, y + 4, m - b - 9, y, m - b - 12, y); });
      x.lineTo(0, y); x.closePath();
      x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 14; x.shadowOffsetY = 6;
      x.fillStyle = ramp(x, 0, 0, w, y + 90, [[0, lit(c, .3)], [.3, lit(c, -.1)], [.5, lit(c, .5)], [.7, lit(c, .02)], [1, lit(c, .3)]]); x.fill(); x.restore();
      x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; x.stroke();
    },
    pool(x, { w, c, r, s }) {
      const drop = (cx, cy, rx, ry, wob) => {
        x.save(); x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 18; x.shadowOffsetY = 9;
        blob(x, cx, cy, rx, ry, r, wob);
        x.fillStyle = ramp(x, cx, cy - ry, cx, cy + ry, [[0, lit(c, .75)], [.3, lit(c, .3)], [.62, lit(c, -.02)], [.86, lit(c, -.34)], [1, lit(c, .4)]]);
        x.fill(); x.restore();
        x.beginPath(); x.ellipse(cx - rx * .3, cy - ry * .64, rx * .34, ry * .1, -.12, 0, TAU); x.fillStyle = 'rgba(255,255,255,.9)'; x.fill();
      };
      drop(s.x, s.y, Math.min(w * .42, 150), s.h * .62, .05);
      [[-.41, .7, 13], [.4, .68, 19], [.3, .86, 7], [-.31, .84, 6], [.44, -.5, 8]].forEach(([a, b, q]) => drop(s.x + a * Math.min(w, 380), s.y + b * s.h, q, q * .86, .03));
    },
    glow(x, { w, c, s }) {
      x.fillStyle = halo(x, s.x, s.y, w * .62, [[0, fade(c, .42)], [.45, fade(c, .16)], [1, fade(c, 0)]]); x.fillRect(0, 0, w, s.y + w);
    },
    flame(x, { c, s }) {
      const tongue = (rw, up, down, stops) => {
        x.beginPath(); x.moveTo(s.x, s.y - up);
        x.bezierCurveTo(s.x + rw * .5, s.y - up * .45, s.x + rw, s.y - down * .1, s.x + rw * .8, s.y + down * .55);
        x.bezierCurveTo(s.x + rw * .6, s.y + down, s.x - rw * .6, s.y + down, s.x - rw * .8, s.y + down * .55);
        x.bezierCurveTo(s.x - rw, s.y - down * .1, s.x - rw * .5, s.y - up * .45, s.x, s.y - up);
        x.fillStyle = ramp(x, 0, s.y - up, 0, s.y + down, stops); x.fill();
      };
      // soft edges from stacked see-through layers, since not every browser can blur a canvas
      const soft = (rw, up, down, stops) => { for (let k = 0; k < 9; k++) tongue(rw * (1.14 - k * .035), up * (1.1 - k * .025), down * (1.08 - k * .02), stops); };
      soft(94, 112, 96, [[0, fade(c, .01)], [.5, fade(c, .07)], [1, fade(c, .14)]]);
      soft(56, 66, 88, [[0, fade(lit(c, -.3), .03)], [.6, fade(lit(c, -.45), .13)], [1, fade(lit(c, .1), .12)]]);
    },
    gas(x, { w, c, r, s }) {
      flask(x, s, R => {
        x.fillStyle = fade(c, .16); x.fillRect(0, 0, w, s.y + R);
        if (c !== '#cfd6d8') puffs(x, r, 26, () => [s.x + (r() - .5) * R * 2, s.y + (r() - .35) * R * 1.7], 48, lit(c, -.25), .2);
      });
    },
    fog(x, { w, r, c, s }) {
      flask(x, s, R => {
        x.fillStyle = 'rgba(190,215,235,.2)'; x.fillRect(0, s.y + R * .1, w, R);
        x.fillStyle = 'rgba(240,248,255,.5)'; x.fillRect(0, s.y + R * .1, w, 2);
        for (let i = 0; i < 34; i++) { x.beginPath(); x.arc(s.x + (r() - .5) * R * 1.7, s.y + R * (.16 + r() * .8), 1.5 + r() * 5, 0, TAU); x.strokeStyle = 'rgba(235,245,255,.6)'; x.lineWidth = 1; x.stroke(); }
      });
      const R = Math.min(s.h * .74, s.w * .3, 98);
      puffs(x, r, 30, () => { const side = r() < .5 ? -1 : 1, t = r(); return [s.x + side * (14 + t * R * 1.1), s.y - R - 34 + t * t * R * 1.9]; }, 26, c, .17);
    },
    liquid(x, { w, c, r, s }) {
      flask(x, s, R => {
        x.fillStyle = ramp(x, 0, s.y - R, 0, s.y + R, [[0, lit(c, .3)], [1, lit(c, -.08)]]); x.fillRect(0, s.y - R * .72, w, R * 2);
        x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(0, s.y - R * .72, w, 2.5);
        for (let i = 0; i < 24; i++) { x.beginPath(); x.arc(s.x + (r() - .5) * R * 1.8, s.y + (r() - .3) * R * 1.3, 1.5 + r() * 4, 0, TAU); x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 1; x.stroke(); }
      });
    },
    boil(x, { w, c, r, s }) {
      flask(x, s, (R, top) => {
        x.fillStyle = fade(lit(c, .06), .7); x.fillRect(0, top, w, R * 3);
        puffs(x, r, 16, () => [s.x + (r() - .5) * R * 1.8, s.y - r() * R], 40, '#a5421a', .2);
        x.fillStyle = ramp(x, 0, s.y + R * .3, 0, s.y + R, [[0, '#5e160a'], [1, '#2c0805']]); x.fillRect(0, s.y + R * .36, w, R);
        x.fillStyle = 'rgba(255,170,120,.6)'; x.fillRect(0, s.y + R * .36, w, 2);
      });
    },
    iodine(x, { w, c, r, s }) {
      flask(x, s, (R, top) => {
        x.fillStyle = ramp(x, 0, top, 0, s.y + R, [[0, fade(c, .15)], [.5, fade(c, .6)], [1, fade(lit(c, -.2), .95)]]); x.fillRect(0, top, w, R * 3);
        for (let i = 0; i < 60; i++) {
          const a = s.x + (r() - .5) * R * 1.8, b = s.y + R * (.7 + r() * .3), q = 6 + r() * 11, t = r() * TAU;
          path(x, [0, 1.1, 2.9, 4.2].map(k => [a + Math.cos(t + k) * q, b + Math.sin(t + k) * q * .6]));
          x.fillStyle = ['#2b2733', '#4b4656', '#8b879a', '#1c1922'][i % 4]; x.fill();
        }
      });
    },
    aura(x, { w, h, c, r, s }) {
      x.fillStyle = halo(x, s.x, s.y, w * .72, [[0, fade(c, .75)], [.4, fade(c, .32)], [1, fade(c, 0)]]); x.fillRect(0, 0, w, h);
      x.save(); x.shadowColor = c; x.shadowBlur = 46;
      const seeds = Array.from({ length: 11 }, (_, i) => { const a = i / 11 * TAU, k = .92 + r() * .16; return [s.x + Math.cos(a) * 112 * k, s.y + Math.sin(a) * s.h * .54 * k]; });
      path(x, seeds); x.fillStyle = lit(c, .5); x.fill(); x.fill(); x.restore();
      seeds.forEach((p, i) => { const q = seeds[(i + 1) % seeds.length]; path(x, [p, q, [s.x + 60 * Math.cos(i / 11 * TAU + .3), s.y + s.h * .3 * Math.sin(i / 11 * TAU + .3)]]); x.fillStyle = lit(mix(c, '#d8dadc', .5), .25 + r() * .35); x.fill(); });
      path(x, seeds.map((_, i) => [s.x + 62 * Math.cos(i / 11 * TAU + .3), s.y + s.h * .32 * Math.sin(i / 11 * TAU + .3)])); x.fillStyle = lit(mix(c, '#d8dadc', .6), .5); x.fill();
    },
    // bismuth grows in square steps like a tiny staircase
    hopper(x, { w, c, s }) {
      const tints = ['#d9a441', '#c8577a', '#7d4fb0', '#3f6fc4', '#2f9fae', '#5fb56a', '#d6c04a', '#cf6f52', '#94539e', '#4468bb'];
      const stairs = (cx, cy, half, core, rot, stepW) => {
        x.save(); x.translate(cx, cy); x.rotate(rot);
        x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 16;
        for (let k = 0, q = half; q > core; k++, q -= stepW) {
          const t = tints[k % tints.length];
          x.fillStyle = ramp(x, -q, -q, q, q, [[0, lit(t, .45)], [.5, t], [1, lit(t, -.35)]]); x.fillRect(-q, -q, q * 2, q * 2);
          x.shadowBlur = 0;
          x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(-q, -q, q * 2, 1.4); x.fillRect(-q, -q, 1.4, q * 2);
          x.fillStyle = 'rgba(20,10,10,.45)'; x.fillRect(-q, q - 1.6, q * 2, 1.6); x.fillRect(q - 1.6, -q, 1.6, q * 2);
        }
        x.fillStyle = ramp(x, -core, -core, core, core, [[0, lit(c, .5)], [1, lit(c, -.04)]]); x.fillRect(-core, -core, core * 2, core * 2);
        x.restore();
      };
      stairs(s.x - 104, s.y + 52, 34, 5, .5, 5); stairs(s.x + 108, s.y - 18, 28, 4, -.35, 5); stairs(s.x + 100, s.y + 60, 22, 4, .2, 4);
      stairs(s.x, s.y, 87, 69, 0, 3);
    },
    // an empty dish
    unseen(x, { s }) {
      const R = Math.min(s.h * .74, 98);
      x.beginPath(); x.arc(s.x, s.y, R, 0, TAU); x.fillStyle = 'rgba(225,235,240,.06)'; x.fill(); x.strokeStyle = 'rgba(225,235,240,.55)'; x.lineWidth = 2.5; x.stroke();
      x.beginPath(); x.arc(s.x, s.y, R - 9, 0, TAU); x.strokeStyle = 'rgba(225,235,240,.22)'; x.lineWidth = 1.5; x.stroke();
      x.beginPath(); x.arc(s.x, s.y, R - 5, Math.PI * 1.05, Math.PI * 1.35); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 4; x.lineCap = 'round'; x.stroke();
    },
  };

  // Which text sits on the sample itself, and is it dark or light there?
  // [number and mass, symbol, everything below]
  const D = 'dark', L = 'light';
  const TEXT = { flakes: [L, L, L], powder: [L, L, L], drip: [D, D, L], pool: [L, D, L], liquid: [L, D, L], aura: [L, D, L], hopper: [L, D, L], glow: [L, 'glow', L], unseen: [L, 'ghost', L] };
  for (const k of ['flame', 'gas', 'fog', 'boil', 'iodine']) TEXT[k] = [L, L, L];

  window.SAMPLES = {
    mix,
    of(e) {
      const [finish, colour, caption, note, rim] = LOOK[e.s] || UNSEEN;
      return { finish, colour, caption, note, rim, text: e.s === 'B' ? [L, L, L] : TEXT[finish] || [D, D, D], tint: note ? note[2] : colour };
    },
    draw(canvas, look, seed, symbol) {
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!w || !h) return;
      canvas.width = w * dpr; canvas.height = h * dpr;
      const x = canvas.getContext('2d');
      x.scale(dpr, dpr);
      DRAW[look.finish](x, { w, h, c: look.colour, rim: look.rim, r: seeded(seed * 977), s: symbol });
    },
  };
})();
