// Bee drawings, seen from above with the head pointing up. One unit (u) is the distance between
// the wing bases, so a bee drawn at u = mm × scale is true to the measurement.
// The drawings show the type of bee, with colours for the genus or species. They are not portraits.

export const INK = '#14264a';
const HONEY = '#f7b928', LEMON = '#ffd95e', CREAM = '#fff3d2', WHITE = '#ffffff';
const FOX = '#d2662a', GINGER = '#c98436', TAN = '#a8743f', BROWN = '#6d4a30', DARK = '#1f2f52';
const RED = '#d43d2f', RUST = '#a63c25', GREY = '#c3ccd3', BRONZE = '#4f7350', TEAL = '#2f7480', BLUE = '#34559b';
const CLEAR = 'rgba(255,255,255,.72)', SMOKE = 'rgba(96,88,140,.62)';

// al, aw: abdomen length and half-width; tip: 0 round to 1 pointed; fuzz: hair length;
// hw: head half-width; ant: antenna length; wl: wing length
const TYPES = {
  bumble:   { al: 1.42, aw: .66, tip: .1,  fuzz: .13, hw: .33, ant: .5,  wl: 1.75 },
  cuckooB:  { al: 1.55, aw: .64, tip: .35, fuzz: .08, hw: .35, ant: .5,  wl: 1.85 },
  honey:    { al: 1.85, aw: .6,  tip: .4,  fuzz: .06, hw: .42, ant: .55, wl: 2.1 },
  mining:   { al: 1.8,  aw: .62, tip: .3,  fuzz: .07, hw: .44, ant: .55, wl: 2.0 },
  furrow:   { al: 1.95, aw: .56, tip: .25, fuzz: .02, hw: .46, ant: .55, wl: 2.05 },
  yellow:   { al: 1.9,  aw: .5,  tip: .35, fuzz: 0,   hw: .46, ant: .55, wl: 2.0 },
  plaster:  { al: 1.8,  aw: .6,  tip: .55, fuzz: .08, hw: .42, ant: .5,  wl: 2.0 },
  mason:    { al: 1.5,  aw: .62, tip: .08, fuzz: .08, hw: .5,  ant: .5,  wl: 1.9 },
  slim:     { al: 1.95, aw: .46, tip: .1,  fuzz: .02, hw: .5,  ant: .45, wl: 1.9 },
  leaf:     { al: 1.55, aw: .68, tip: .25, fuzz: .06, hw: .54, ant: .5,  wl: 1.95 },
  flower:   { al: 1.4,  aw: .64, tip: .12, fuzz: .1,  hw: .42, ant: .5,  wl: 1.8 },
  nomad:    { al: 1.95, aw: .56, tip: .6,  fuzz: 0,   hw: .44, ant: .7,  wl: 2.05 },
  blood:    { al: 1.95, aw: .56, tip: .35, fuzz: 0,   hw: .46, ant: .5,  wl: 2.0 },
  sharp:    { al: 1.95, aw: .58, tip: 1,   fuzz: .03, hw: .5,  ant: .5,  wl: 1.9 },
  carpenter:{ al: 1.55, aw: .7,  tip: .1,  fuzz: .06, hw: .5,  ant: .45, wl: 2.0 },
};

const rings = (colour, n = 4, h = .07, from = .24, to = .82) =>
  Array.from({ length: n }, (_, i) => [from + (to - from) * i / (n - 1), h, colour]);

// t thorax, a abdomen, b bands [position, thickness, colour], tail [start, colour],
// collar / scut: hair bands at the front and back of the thorax, legs, wing, spots
const GENUS = {
  Bombus: ['bumble', { t: DARK, a: DARK, collar: HONEY, b: [[.3, .2, HONEY]], tail: [.72, WHITE] }],
  Apis: ['honey', { t: TAN, a: '#d98f2c', b: rings(DARK, 4, .1, .32, .9) }],
  Andrena: ['mining', { t: BROWN, a: DARK, b: rings(CREAM, 3, .06, .36, .76) }],
  Halictus: ['furrow', { t: TAN, a: DARK, b: rings(CREAM, 4, .07) }],
  Lasioglossum: ['furrow', { t: '#4a4350', a: DARK, b: rings(GREY, 3, .045, .26, .66) }],
  Sphecodes: ['blood', { t: DARK, a: RED, tail: [.74, DARK] }],
  Hylaeus: ['yellow', { t: DARK, a: DARK, face: LEMON, legs: LEMON }],
  Colletes: ['plaster', { t: GINGER, a: DARK, b: rings(CREAM, 5, .1, .16, .86) }],
  Panurgus: ['mining', { t: DARK, a: DARK, legs: HONEY }],
  Dufourea: ['furrow', { t: DARK, a: '#2b3a5c' }],
  Rophites: ['furrow', { t: TAN, a: DARK, b: rings(GREY, 4, .06) }],
  Dasypoda: ['mining', { t: GINGER, a: DARK, b: rings(CREAM, 3, .09, .34, .74), legs: FOX, pants: 1 }],
  Melitta: ['mining', { t: GINGER, a: DARK, b: rings(CREAM, 4, .07, .3, .8) }],
  Macropis: ['mining', { t: BROWN, a: DARK, b: rings(WHITE, 2, .08, .58, .76), legs: WHITE }],
  Anthidium: ['leaf', { t: BROWN, a: DARK, spots: LEMON, legs: LEMON }],
  Stelis: ['mason', { t: DARK, a: '#2b3a5c', b: rings(GREY, 4, .04) }],
  Heriades: ['slim', { t: DARK, a: DARK, b: rings(CREAM, 4, .05) }],
  Chelostoma: ['slim', { t: '#39445f', a: DARK, b: rings(GREY, 4, .04) }],
  Osmia: ['mason', { t: BROWN, a: '#34406a', b: rings(TAN, 3, .06, .3, .7) }],
  Hoplitis: ['slim', { t: BROWN, a: DARK, b: rings(CREAM, 4, .05) }],
  Megachile: ['leaf', { t: TAN, a: DARK, b: rings(CREAM, 4, .06), brush: '#ef9a3c' }],
  Coelioxys: ['sharp', { t: BROWN, a: DARK, b: rings(WHITE, 4, .07, .2, .7) }],
  Nomada: ['nomad', { t: DARK, a: DARK, b: rings(LEMON, 4, .12, .22, .84), scutDots: LEMON, legs: FOX }],
  Epeolus: ['nomad', { t: DARK, a: DARK, patches: CREAM, legs: FOX }],
  Eucera: ['flower', { t: GINGER, a: DARK, b: rings(CREAM, 2, .08, .5, .74) }],
  Anthophora: ['flower', { t: GINGER, a: DARK, b: rings(CREAM, 4, .1, .2, .8) }],
  Melecta: ['flower', { t: '#59627a', a: DARK, patches: WHITE }],
  Ceratina: ['slim', { t: BLUE, a: BLUE }],
  Xylocopa: ['carpenter', { t: DARK, a: DARK, wing: 'rgba(98,70,168,.78)' }],
};

const banded = (t, tail) => ({ t, a: '#8a6238', b: rings(DARK, 4, .06, .22, .78), collar: 0, tail });
const redNomad = { t: '#7c2f22', a: RUST, b: rings(LEMON, 3, .1, .32, .76), legs: RUST, scutDots: 0 };
const metal = c => ({ t: c, a: c, b: rings(CREAM, 3, .045, .3, .74) });
const SPECIES = {
  // Bumblebees
  'Bombus terrestris': { collar: '#e9a21f', b: [[.32, .2, '#e9a21f']], tail: [.74, '#ecd2a0'] },
  'Bombus lucorum': { collar: LEMON, b: [[.32, .2, LEMON]] },
  'Bombus cryptarum': { collar: LEMON, b: [[.32, .2, LEMON]] },
  'Bombus hortorum': { scut: HONEY, b: [[.12, .18, HONEY]] },
  'Bombus ruderatus': { collar: '#c79a2c', scut: '#c79a2c', b: [[.12, .12, '#c79a2c']] },
  'Bombus lapidarius': { collar: 0, b: [], tail: [.62, RED] },
  'Bombus ruderarius': { collar: 0, b: [], tail: [.66, '#dd6a35'] },
  'Bombus hypnorum': { t: FOX, collar: 0, b: [], tail: [.68, WHITE] },
  'Bombus monticola': { collar: LEMON, scut: LEMON, b: [], tail: [.3, '#e2662f'] },
  'Bombus pratorum': { b: [[.28, .16, HONEY]], tail: [.8, '#e2662f'] },
  'Bombus humilis': banded(FOX), 'Bombus muscorum': { t: '#dd7f2f', a: '#e2b873', collar: 0, b: [], tail: 0 },
  'Bombus pascuorum': banded('#cf6d2b'),
  'Bombus sylvarum': { t: DARK, a: '#aeb29c', collar: '#d5d6bd', scut: '#d5d6bd', b: rings(DARK, 2, .1, .3, .52), tail: [.72, '#eaa679'] },
  'Bombus barbutellus': { scut: '#e3b84f', b: [[.1, .1, '#e3b84f']], tail: [.7, WHITE] },
  'Bombus bohemicus': { collar: LEMON, b: [], tail: [.62, WHITE] },
  'Bombus campestris': { scut: '#d8b155', b: [], tail: [.6, '#ddb95f'] },
  'Bombus rupestris': { collar: 0, b: [], tail: [.7, RED], wing: SMOKE },
  'Bombus sylvestris': { b: [], tail: [.62, WHITE, .86] },
  'Bombus vestalis': { collar: '#e9a21f', b: [[.6, .08, LEMON]], tail: [.66, WHITE] },
  // Mining bees
  'Andrena fulva': { t: '#d9552a', a: '#ef8d34', b: rings('#d9552a', 3, .05, .3, .7) },
  'Andrena cineraria': { t: DARK, a: DARK, collar: '#dfe5e8', scut: '#dfe5e8', b: [], wing: 'rgba(190,196,214,.72)' },
  'Andrena vaga': { t: '#dfe5e8', a: DARK, b: [] },
  'Andrena haemorrhoa': { t: FOX, a: DARK, b: [], tail: [.8, '#ef8d34'] },
  'Andrena nitida': { t: FOX, a: DARK, b: [] },
  'Andrena thoracica': { t: '#b9552a', a: DARK, b: [], wing: SMOKE },
  'Andrena agilissima': { t: DARK, a: '#2c3f86', b: [], wing: 'rgba(86,96,176,.7)' },
  'Andrena pilipes': { t: DARK, a: DARK, b: [] },
  'Andrena clarkella': { t: FOX, a: DARK, b: [], legs: HONEY },
  'Andrena hattorfiana': { t: '#39445f', a: DARK, b: [[.3, .2, RED]], tail: [.84, HONEY] },
  'Andrena marginata': { t: '#55607a', a: '#e8833a', b: [] },
  'Andrena labiata': { t: '#39445f', a: DARK, b: [[.34, .3, RED]] },
  'Andrena florea': { t: BROWN, a: DARK, b: [[.28, .18, RUST]] },
  // Furrow bees with a metallic sheen
  'Halictus tumulorum': metal(BRONZE), 'Halictus confusus': metal(BRONZE), 'Halictus subauratus': metal('#7a8443'),
  'Lasioglossum morio': metal(TEAL), 'Lasioglossum leucopus': metal(TEAL), 'Lasioglossum cupromicans': metal(TEAL),
  'Lasioglossum smeathmanellum': metal(TEAL),
  // Mason and flower bees
  'Osmia bicornis': { t: GINGER, a: '#c9622c', b: rings(DARK, 3, .04, .3, .7) },
  'Osmia bicolor': { t: DARK, a: '#dd6a2e', b: [] },
  'Osmia caerulescens': { t: '#3f5c86', a: '#2f4f86', b: rings(GREY, 3, .04) },
  'Anthophora plumipes': { t: DARK, a: DARK, b: [], legs: '#ef8d34' },
  'Anthophora retusa': { t: DARK, a: DARK, b: [], legs: '#ef8d34' },
  // Nomad bees with a red ground colour
  ...Object.fromEntries(['fabriciana', 'ferruginata', 'flava', 'flavoguttata', 'guttulata', 'lathburiana', 'leucophthalma',
    'panzeri', 'ruficornis', 'sheppardana', 'signata', 'striata', 'similis', 'hirtipes', 'integra', 'castellana', 'conjungens',
    'zonata', 'armata', 'fuscicornis', 'obtusifrons'].map(s => ['Nomada ' + s, redNomad])),
};
const CUCKOO_BUMBLES = new Set(['barbutellus', 'bohemicus', 'campestris', 'rupestris', 'sylvestris', 'vestalis']);

const cache = new Map();
export function lookOf(sp) {
  if (!cache.has(sp)) {
    const [genus, species] = sp.split(' ');
    let [type, base] = GENUS[genus];
    if (genus === 'Bombus' && CUCKOO_BUMBLES.has(species)) type = 'cuckooB';
    cache.set(sp, { ...TYPES[type], legs: INK, wing: CLEAR, b: [], ...base, ...SPECIES[sp], type });
  }
  return cache.get(sp);
}
// Distance from the middle of the thorax to the top of the head and the tip of the abdomen, in u
export const reach = look => ({ front: .98, back: .4 + look.al, half: Math.max(look.aw, .58) });

const TAU = Math.PI * 2;
// Deterministic jitter, so a bee looks the same every time it is drawn
const wobble = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5; return x - Math.floor(x); };

function hair(ctx, cx, cy, rx, ry, len, colour, u, from = 0, to = TAU) {
  const n = Math.max(12, Math.min(64, Math.round(u * 1.1)));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = from + (to - from) * i / n, l = len * (.55 + .7 * wobble(i + n));
    ctx.moveTo(cx + Math.cos(a) * rx * .9, cy + Math.sin(a) * ry * .9);
    ctx.lineTo(cx + Math.cos(a + .05) * (rx + l), cy + Math.sin(a + .05) * (ry + l));
  }
  ctx.strokeStyle = colour; ctx.lineWidth = Math.max(.07, .9 / u); ctx.stroke();
}

function abdomen(ctx, k) {
  const y = .38, { al, aw, tip } = k, end = y + al, blunt = aw * (1 - tip) * .85;
  ctx.beginPath();
  ctx.moveTo(-.2, y);
  ctx.bezierCurveTo(-aw * .8, y + .02, -aw, y + al * .2, -aw, y + al * .45);
  ctx.bezierCurveTo(-aw, y + al * .75, -blunt - .05, end, 0, end);
  ctx.bezierCurveTo(blunt + .05, end, aw, y + al * .75, aw, y + al * .45);
  ctx.bezierCurveTo(aw, y + al * .2, aw * .8, y + .02, .2, y);
  ctx.closePath();
}

function wing(ctx, side, angle, len, width, fill, u) {
  ctx.save();
  ctx.scale(side, 1); ctx.translate(.48, -.02); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * .35, -width * .55, len * .95, -width * .75, len, -width * .02);
  ctx.bezierCurveTo(len * 1.02, width * .62, len * .5, width * .72, 0, .06);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(.035, .7 / u); ctx.stroke();
  if (u > 26) {
    ctx.beginPath();
    ctx.moveTo(.1, 0); ctx.quadraticCurveTo(len * .5, -width * .16, len * .82, -width * .1);
    ctx.moveTo(len * .3, -.02); ctx.quadraticCurveTo(len * .5, width * .2, len * .78, width * .26);
    ctx.moveTo(len * .52, -width * .1); ctx.lineTo(len * .58, width * .2);
    ctx.moveTo(len * .72, -width * .11); ctx.lineTo(len * .74, width * .24);
    ctx.lineWidth = .022; ctx.stroke();
  }
  ctx.restore();
}

// spread: 0 wings folded back, 1 wings fully out
export function drawBee(ctx, sp, u, spread = 0) {
  const k = lookOf(sp), fine = u > 13, line = Math.max(.045, .85 / u);
  ctx.save();
  ctx.scale(u, u);
  ctx.lineJoin = ctx.lineCap = 'round';

  // Legs and antennae
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(.07, .9 / u);
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(s * .4, -.3); ctx.lineTo(s * .82, -.52); ctx.lineTo(s * .9, -.88);
    ctx.moveTo(s * .45, .15); ctx.lineTo(s * .98, .22); ctx.lineTo(s * 1.12, .55);
    ctx.moveTo(s * .4, .35); ctx.lineTo(s * .86, .78); ctx.lineTo(s * .92, 1.3);
    ctx.moveTo(s * .13, -.9); ctx.quadraticCurveTo(s * .2, -1.12, s * (.24 + k.ant * .35), -.92 - k.ant * .72);
  }
  ctx.stroke();
  if (k.legs !== INK) {
    ctx.beginPath();
    for (const s of [-1, 1]) { ctx.moveTo(s * .84, .76); ctx.lineTo(s * .91, 1.22); }
    ctx.strokeStyle = k.legs; ctx.lineWidth = k.pants ? .3 : .15; ctx.stroke();
  }

  // Abdomen
  if (k.fuzz && fine) hair(ctx, 0, .38 + k.al * .48, k.aw, k.al * .5, k.fuzz * .7, k.brush || k.a, u);
  abdomen(ctx, k);
  ctx.fillStyle = k.a; ctx.fill();
  ctx.save(); ctx.clip();
  const bow = (at, h, colour) => {
    const y = .38 + k.al * at, t = k.al * h;
    ctx.beginPath();
    ctx.moveTo(-1, y - .1); ctx.quadraticCurveTo(0, y + .1, 1, y - .1);
    ctx.lineTo(1, y - .1 + t); ctx.quadraticCurveTo(0, y + .1 + t, -1, y - .1 + t);
    ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  };
  for (const [at, h, c] of k.b) bow(at, Math.max(h, 1 / (u * k.al)), c);
  if (k.tail) bow(k.tail[0], (k.tail[2] || 1.2) - k.tail[0], k.tail[1]);
  if (k.spots) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * k.aw * (.72 - i * .05), .38 + k.al * (.2 + i * .15), .2, .07, s * .15, 0, TAU);
    ctx.fillStyle = k.spots; ctx.fill();
  }
  if (k.patches) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * k.aw * .62, .38 + k.al * (.2 + i * .19), .15, .085, 0, 0, TAU);
    ctx.fillStyle = k.patches; ctx.fill();
  }
  if (u > 9) { // shaded side, like an off-register second ink
    ctx.beginPath(); ctx.ellipse(k.aw * .95, .38 + k.al * .5, k.aw * .5, k.al * .62, 0, 0, TAU);
    ctx.fillStyle = 'rgba(20,38,74,.2)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-k.aw * .45, .38 + k.al * .36, k.aw * .12, k.al * .2, .12, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
  }
  ctx.restore();
  abdomen(ctx, k); ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke();

  // Head
  ctx.beginPath(); ctx.ellipse(0, -.7, k.hw, .27, 0, 0, TAU);
  ctx.fillStyle = k.type === 'honey' ? BROWN : DARK; ctx.fill(); ctx.stroke();
  if (k.face) { ctx.beginPath(); ctx.ellipse(0, -.84, k.hw * .5, .1, 0, 0, TAU); ctx.fillStyle = k.face; ctx.fill(); }
  if (fine) for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * k.hw * .74, -.71, .1, .19, s * .25, 0, TAU);
    ctx.fillStyle = '#0c1833'; ctx.fill();
    ctx.beginPath(); ctx.arc(s * k.hw * .74 - .02, -.78, .035, 0, TAU); ctx.fillStyle = WHITE; ctx.fill();
  }

  // Thorax
  if (k.fuzz && fine) hair(ctx, 0, 0, .56, .52, k.fuzz, k.t, u);
  ctx.beginPath(); ctx.ellipse(0, 0, .57, .53, 0, 0, TAU);
  ctx.fillStyle = k.t; ctx.fill();
  ctx.save(); ctx.clip();
  if (k.collar) { ctx.fillStyle = k.collar; ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(1, -1); ctx.lineTo(1, -.12); ctx.quadraticCurveTo(0, -.36, -1, -.12); ctx.fill(); }
  if (k.scut) { ctx.fillStyle = k.scut; ctx.beginPath(); ctx.moveTo(-1, 1); ctx.lineTo(1, 1); ctx.lineTo(1, .16); ctx.quadraticCurveTo(0, .36, -1, .16); ctx.fill(); }
  if (k.scutDots) for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * .16, .32, .1, .07, 0, 0, TAU); ctx.fillStyle = k.scutDots; ctx.fill(); }
  if (u > 9) { ctx.beginPath(); ctx.ellipse(.42, .1, .3, .6, 0, 0, TAU); ctx.fillStyle = 'rgba(20,38,74,.18)'; ctx.fill(); }
  ctx.restore();
  if (k.fuzz && u > 30) { // stippled fur
    for (let i = 0; i < 46; i++) {
      const a = wobble(i) * TAU, r = Math.sqrt(wobble(i + 90)) * .46, x = Math.cos(a) * r, y = Math.sin(a) * r;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * .07, y + Math.sin(a) * .07);
      ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,.28)' : 'rgba(20,38,74,.3)'; ctx.lineWidth = .025; ctx.stroke();
    }
  }
  if (!k.fuzz || !fine) { ctx.beginPath(); ctx.ellipse(0, 0, .57, .53, 0, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke(); }

  // Wings
  const fold = 1.22 - spread * 1.12;
  for (const s of [-1, 1]) {
    wing(ctx, s, fold + .32, k.wl * .7, .52, k.wing, u);
    wing(ctx, s, fold, k.wl, .62, k.wing, u);
  }
  ctx.restore();
}
