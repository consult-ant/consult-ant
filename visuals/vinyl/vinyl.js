import { RIAA, FORMATS, MIX, PLAYERS, ALBUMS } from './vinyl-data.js';

const C = { paper: '#f7f5f0', ink: '#1c1a17', soft: '#5f594f', rule: '#d8d2c5', red: '#b8281c', taupe: '#9a9284' };
const MIX_COLOURS = [C.red, '#a1988a', '#c8c0b1', '#5b554b', C.ink, '#e3ded3'];
const still = matchMedia('(prefers-reduced-motion: reduce)');

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
const ease = t => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const n = v => +v.toFixed(2);
const mixBox = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}" fill="${fill}" ${extra}/>`;
const text = (x, y, s, { cls = '', anchor = 'start', o = 1, extra = '' } = {}) => `<text x="${n(x)}" y="${n(y)}" class="${cls}" text-anchor="${anchor}" opacity="${n(o)}" ${extra}>${s}</text>`;
const hair = (x1, y1, x2, y2, o = 1, col = C.rule) => `<path d="M${n(x1)},${n(y1)}L${n(x2)},${n(y2)}" stroke="${col}" stroke-width="1" opacity="${n(o)}"/>`;

/* A line drawn as lettering: every step is a slab cut level at both ends, like type.
   As hw (slab width) shrinks to 0 the ordinary stroke of width sw takes over. */
function slab(pts, hw, sw, fill) {
  let out = '';
  if (hw > .3) {
    let d = '';
    for (let i = 1; i < pts.length; i++) {
      const [[ax, ay], [bx, by]] = [pts[i - 1], pts[i]];
      const h = by >= ay ? hw / 2 : -hw / 2; // keep one winding so overlaps stay filled
      d += `M${n(ax - h)},${n(ay)}L${n(bx - h)},${n(by)}L${n(bx + h)},${n(by)}L${n(ax + h)},${n(ay)}Z`;
    }
    out += `<path d="${d}" fill="${fill}"/>`;
  }
  if (sw > .05) out += `<path d="M${pts.map(p => p.map(n).join()).join('L')}" fill="none" stroke="${fill}" stroke-width="${n(sw)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return out;
}

// Extra weight mid-way, so flat stretches don't thin out while the slab narrows.
const stroke = t => 3 * t + 16 * Math.sin(Math.PI * t) * (1 - t);

const YEARS = RIAA.map(r => r[0]);
const SHARE = RIAA.map(r => 100 * r[1] / r[2]);
const LPS = RIAA.map(r => r[3]);
const CDS = RIAA.map(r => r[4]);
const at = y => YEARS.indexOf(y);
const pct = v => (v < 10 ? v.toFixed(1) : Math.round(v)) + '%';

/* ---------- The five letters. box = where the letter/plot sits, t = 0 letter … 1 chart ---------- */

function drawV(box, t, W, m = 0) {
  const hw = lerp(box.w * .25, 0, t);
  const shareMax = lerp(SHARE.at(-1), 80, t), unitMax = 360;
  const X = i => box.x + hw / 2 + (box.w - hw) * i / 52;
  const Y = f => box.y + box.h * (1 - f);
  const knots = [0, 26, 52];
  const straight = (arr, i) => { const k = i < 26 ? 0 : 1; return lerp(arr[knots[k]], arr[knots[k + 1]], (i - knots[k]) / 26); };
  const val = i => lerp(lerp(straight(SHARE, i), SHARE[i], t) / shareMax, lerp(straight(LPS, i), LPS[i], t) / unitMax, m);
  const pts = YEARS.map((_, i) => [X(i), Y(val(i))]);
  const o = span(t, .65, 1);
  let s = '';
  if (o) {
    for (let k = 0; k <= 4; k++) {
      const f = k / 4;
      s += hair(box.x, Y(f), box.x + box.w, Y(f), o, k ? C.rule : C.ink);
      s += text(box.x - 10, Y(f) + 4, m < .5 ? k * 20 + (k === 4 ? '%' : '') : k * 90 + (k === 4 ? 'm' : ''), { anchor: 'end', o });
    }
    for (const y of W < 560 ? [1973, 1999, 2025] : [1973, 1986, 1999, 2012, 2025]) s += text(X(at(y)), box.y + box.h + 22, y, { anchor: y === 2025 ? 'end' : y === 1973 ? 'start' : 'middle', o });
  }
  s += slab(pts, hw, stroke(t), C.red);
  if (o) {
    const a = o * (1 - span(m, 0, .3)), b = o * span(m, .7, 1);
    const dot = (i, op) => `<circle cx="${n(X(i))}" cy="${n(pts[i][1])}" r="5" fill="${C.red}" stroke="${C.paper}" stroke-width="2" opacity="${n(op)}"/>`;
    s += dot(0, o) + dot(52, o) + dot(26, a) + dot(at(1977), b);
    if (a) s += text(X(0) + 12, pts[0][1] - 14, '62%', { cls: 'strong', o: a }) + text(X(26), pts[26][1] - 14, '0.2%', { cls: 'strong', anchor: 'middle', o: a }) + text(X(52) - 12, pts[52][1] - 6, '76%', { cls: 'strong', anchor: 'end', o: a });
    if (b) s += text(X(4), pts[4][1] - 14, '344m in 1977', { cls: 'strong', anchor: W < 560 ? 'start' : 'middle', o: b }) + text(X(52), pts[52][1] - 14, '46.8m', { cls: 'strong', anchor: 'end', o: b });
  }
  return { svg: s, stops: YEARS.map((y, i) => ({ x: X(i), y: pts[i][1], head: y, line: true, rows: [[C.red, pct(SHARE[i]), 'of physical revenue'], [C.red, LPS[i].toFixed(1) + 'm', 'records shipped']] })) };
}

function drawI(box, t, W, full) {
  const plot = full || box;
  const step = plot.w / 5, colW = Math.min(104, step * .74);
  const o = span(t, .45, 1), stops = [];
  let s = '';
  MIX.forEach(([year, parts], c) => {
    const last = c === 4;
    if (!last && !o) return;
    const end = { x: plot.x + c * step + (step - colW) / 2, y: plot.y, w: colW, h: plot.h };
    const b = last ? mixBox(box.letter || box, end, t) : end;
    const grow = last ? 1 : ease(span(o, c * .12, .55 + c * .12));
    let base = b.y + b.h;
    parts.forEach((p, k) => {
      const h = b.h * p / 100 * grow;
      if (!p) return;
      const gap = h > 6 ? 2 * Math.max(t, .5) : h > 3 ? 1 : 0;
      s += rect(b.x, base - h, b.w, h - gap, MIX_COLOURS[k]);
      if (h > 17 && o && grow > .9) s += text(b.x + b.w / 2, base - h / 2 + 4 - gap / 2, pct(p), { anchor: 'middle', cls: [1, 2, 5].includes(k) ? 'strong' : 'on', o: o });
      base -= h;
    });
    if (o) s += text(b.x + b.w / 2, plot.y + plot.h + 22, year, { anchor: 'middle', cls: last ? 'strong' : '', o });
    stops.push({ x: b.x + b.w / 2, y: b.y + 30, head: year, rows: parts.map((p, k) => [MIX_COLOURS[k], pct(p), FORMATS[k]]).filter((_, k) => parts[k]).reverse() });
  });
  return { svg: s, stops };
}

function drawN(box, t, W) {
  const a = at(2000), cds = CDS.slice(a), lps = LPS.slice(a), max = lerp(942.5, 1000, t);
  const hw = lerp(box.w * .27, 0, t), post = lerp(box.w * .2, 1, t), o = span(t, .65, 1);
  const X = i => box.x + hw / 2 + (box.w - hw) * i / 25, Y = v => box.y + box.h * (1 - v / max);
  const pts = cds.map((v, i) => [X(i), Y(lerp(lerp(cds[0], cds[25], i / 25), v, t))]);
  let s = '';
  if (o) {
    for (let v = 0; v <= 1000; v += 250) s += hair(box.x, Y(v), box.x + box.w, Y(v), o, v ? C.rule : C.ink) + text(box.x - 10, Y(v) + 4, v === 1000 ? '1,000' : v, { anchor: 'end', o });
    for (const y of W < 560 ? [2000, 2010, 2025] : [2000, 2005, 2010, 2015, 2020, 2025]) s += text(X(y - 2000), box.y + box.h + 22, y, { anchor: y === 2025 ? 'end' : y === 2000 ? 'start' : 'middle', o });
  }
  s += rect(box.x, box.y, post, box.h, C.taupe) + rect(box.x + box.w - post, box.y, post, box.h, C.taupe);
  if (o) s += `<path d="M${lps.map((v, i) => n(X(i)) + ',' + n(Y(v))).join('L')}" fill="none" stroke="${C.red}" stroke-width="3" stroke-linejoin="round" opacity="${n(o)}"/>`;
  s += slab(pts, hw, stroke(t), C.ink);
  if (o) {
    s += text(X(0) + 14, Y(cds[0]) - 6, '942.5m', { cls: 'strong', o }) + text(X(6) + 12, Y(cds[6]), 'CDs', { cls: 'strong', o }) + text(X(9), Y(lps[9]) - 10, 'Vinyl', { cls: 'strong', anchor: 'middle', o });
    const x = X(22), y = Y(cds[22]), small = W < 560, anchor = small ? 'end' : 'middle', lx = small ? x + 6 : x;
    s += hair(x, y - 8, x, y - 58, o, C.ink) + text(lx, y - 82, '2022', { anchor, o }) + text(lx, y - 66, 'vinyl overtakes', { anchor, cls: 'strong', o });
  }
  return { svg: s, stops: cds.map((v, i) => ({ x: X(i), y: pts[i][1], head: 2000 + i, line: true, rows: [[C.ink, v.toFixed(1) + 'm', 'CDs'], [C.red, lps[i].toFixed(1) + 'm', 'vinyl']] })) };
}

function fork(b, S, owns, o = 1) {
  // Two ribbons share the stem; each keeps its true width from stem to tip.
  const cx = b.x + b.w / 2, joint = b.y + b.h * .56, foot = b.y + b.h;
  const arm = (x0, w, tip, fill) => {
    const a = joint - b.y, edge = dx => [x0 + dx, tip + dx];
    const [p, q] = edge(0), [r, u] = edge(w);
    const c = (from, to) => `C${n(from)},${n(joint - a * .3)} ${n(lerp(to, from, .42))},${n(b.y + a * .44)} ${n(to)},${n(b.y)}`;
    const back = (from, to) => `C${n(lerp(from, to, .42))},${n(b.y + a * .44)} ${n(to)},${n(joint - a * .3)} ${n(to)},${n(joint)}`;
    return `<path d="M${n(p)},${n(foot)}L${n(p)},${n(joint)}${c(p, q)}L${n(u)},${n(b.y)}${back(u, r)}L${n(r)},${n(foot)}Z" fill="${fill}" opacity="${n(o)}"/>`;
  };
  const w1 = S * owns / 100, w2 = S - w1, x = cx - S / 2;
  return arm(x, w1, b.x, C.ink) + arm(x + w1, w2, b.x + b.w - w2, C.taupe);
}

function drawY(box, t, W, full) {
  const plot = full || box, o = span(t, .5, 1), small = W < 560;
  const top = 52, bottom = 34, gap = plot.w * .14, half = (plot.w - gap) / 2;
  const open = { x: plot.x + half * .07, y: plot.y + top, w: half * .86, h: plot.h - top - bottom };
  const b = mixBox(box.letter || box, open, t);
  const S0 = (box.letter || box).w * .32, S1 = small ? 56 : 100, S = lerp(S0, S1, t);
  let s = fork(b, S, PLAYERS[0].owns);
  if (o) {
    const b2 = { ...open, x: open.x + half + gap };
    s += fork(b2, S1, PLAYERS[1].owns, o);
    [b, b2].forEach((f, k) => {
      const { owns, group } = PLAYERS[k];
      s += text(f.x, f.y - 32, owns + '%', { cls: 'big', o }) + text(f.x, f.y - 12, small ? 'own one' : 'own a player', { o });
      s += text(f.x + f.w, f.y - 32, 100 - owns + '%', { cls: 'big', anchor: 'end', o }) + text(f.x + f.w, f.y - 12, 'don’t', { anchor: 'end', o });
      s += text(f.x + f.w / 2, plot.y + plot.h - 8, small ? ['Vinyl buyers', 'All listeners'][k] : group, { cls: 'strong', anchor: 'middle', o });
    });
  }
  return { svg: s, stops: [] };
}

function drawL(box, t, W, full, stack = 0) {
  const plot = full || box, L = box.letter || box, o = span(t, .6, 1), max = 1601;
  const step = plot.w / 10, bw = step * .68, top = lerp(0, 26, t);
  const y0 = lerp(L.y + L.h, plot.y + plot.h, t), H = lerp(L.h, plot.h, t) - top;
  const stem = L.w * .25, g = L.w * .016, rest = (L.w - stem - g * 9) / 9;
  let s = '', pile = 0;
  if (o) s += hair(plot.x, y0, plot.x + plot.w, y0, o, C.ink);
  const stops = ALBUMS.map(([name, artist, v], i) => {
    const h = H * v / max, from = i ? L.x + stem + g + (i - 1) * (rest + g) : L.x;
    let x = lerp(from, plot.x + i * step + (step - bw) / 2, t), w = lerp(i ? rest : stem, bw, t), y = y0 - h, op = 1;
    if (stack && i) {
      const e = ease(span(stack, i * .05, .6 + i * .05));
      if (i <= 7) { x = lerp(x, plot.x + step + (step - bw) / 2, e); y = lerp(y, y0 - pile - h, e); pile += h; } else op = 1 - .75 * e;
    }
    s += rect(x, y, w, h - (stack && i > 1 && i <= 7 ? 2 * stack : 0), C.red, `opacity="${op}"`);
    const lo = o * (i ? 1 - span(stack, 0, .3) : 1);
    if (lo) {
      if (i) s += text(0, 0, `${name}  <tspan class="strong" fill="${C.ink}" font-weight="600">${v}</tspan>`, { o: lo, extra: `transform="translate(${n(x + w / 2 + 4)},${n(y - 10)}) rotate(-90)"` });
      else s += text(x, y - 9, '1,601', { cls: 'strong', o: lo }) + text(0, 0, name, { cls: 'on', o: lo, extra: `transform="translate(${n(x + w / 2 + 4)},${n(y0 - 12)}) rotate(-90)"` });
      s += text(x + w / 2, y0 + 20, i + 1, { anchor: 'middle', o: lo });
    }
    return { x: x + w / 2, y, head: name, rows: [[C.red, (v * 1000).toLocaleString('en-GB'), 'copies'], ['transparent', artist, '']] };
  });
  if (stack > .7) {
    const so = span(stack, .7, 1), x = plot.x + step * 2 + (W < 560 ? 4 : 10), y = y0 - H * 1575 / max;
    s += text(x, y + 11, '1,575', { cls: 'strong', o: so }) + text(x, y + 29, 'numbers 2 to 8', { o: so }) + text(x, y + 46, 'combined', { o: so });
  }
  return { svg: s, stops: stack ? [] : stops };
}

/* ---------- The title ---------- */

const word = document.querySelector('[data-word]');
function drawWord() {
  const W = word.clientWidth, H = word.clientHeight, wide = W > 920;
  if (!W) return;
  const top = wide ? 44 : 4, bottom = wide ? 30 : 4, h = H - top - bottom;
  // widths and kerning in 1/1000 of the word
  const plan = [['v', 262, 0], ['i', 62, 26], ['n', 226, 40], ['y', 240, 22], ['l', 186, 14]];
  const total = plan.reduce((a, [, w, k]) => a + w + k, 0);
  let x = 0, s = '';
  const boxes = {};
  for (const [k, w, kern] of plan) { x += kern * W / total; boxes[k] = { x, y: top, w: w * W / total, h }; x += w * W / total; }
  const art = {
    v: drawV(boxes.v, 0, W), i: drawI(boxes.i, 0, W), n: drawN(boxes.n, 0, W), y: drawY(boxes.y, 0, W), l: drawL(boxes.l, 0, W),
  };
  const notes = { v: '', i: '', n: '', y: '', l: '' };
  if (wide) {
    const { v, i, n: N, y, l } = boxes, up = top - 12, down = top + h + 22;
    const two = (px, py, a, b, anchor) => text(px, py, `${a} <tspan font-weight="600" fill="${C.ink}">${b}</tspan>`, { anchor });
    notes.v = two(v.x, top + h * (1 - SHARE[0] / SHARE.at(-1)) - 12, '1973', '62%') + two(v.x + v.w, up, '2025', '76%', 'end') + two(v.x + v.w / 2, down, '1999', '0.2%', 'middle');
    notes.i = two(i.x + i.w / 2, up, 'Streams', '82%', 'middle') + two(i.x + i.w / 2, down, 'Vinyl', '9%', 'middle');
    notes.n = two(N.x, up, '2000', '942.5m') + two(N.x + N.w, down, '2025', '29.5m', 'end');
    notes.y = two(y.x, up, 'Player', '50%') + two(y.x + y.w, up, 'None', '50%', 'end');
    notes.l = two(l.x, up, 'No. 1', '1.6m') + two(l.x + l.w, down, 'Nos 2–10', '1.9m', 'end');
  }
  for (const [k] of plan) {
    const b = boxes[k];
    s += `<a href="#${k}" tabindex="-1"><g class="glyph" data-glyph="${k}">${rect(b.x, 0, b.w, H, 'transparent')}<g class="ink" data-kind="${k}">${art[k].svg}</g><g class="note">${notes[k]}</g></g></a>`;
  }
  word.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}</svg>`;
  return { top, h };
}

function introduce() {
  const g = drawWord();
  if (still.matches || !word.animate) return;
  word.querySelectorAll('.ink').forEach((el, i) => {
    const sideways = 'vn'.includes(el.dataset.kind);
    el.animate(
      { clipPath: sideways ? ['inset(-2% 100% -2% 0)', 'inset(-2% -2% -2% 0)'] : ['inset(100% 0 0 0)', 'inset(-2% 0 0 0)'] },
      { duration: 1000, delay: 150 + i * 170, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'backwards' });
  });
  word.querySelectorAll('.note').forEach((el, i) => el.animate({ opacity: [0, 1] }, { duration: 500, delay: 1100 + i * 170, fill: 'backwards' }));
}

const heat = k => {
  word.classList.toggle('is-hot', !!k);
  word.querySelectorAll('.glyph').forEach(g => g.classList.toggle('hot', g.dataset.glyph === k));
};
word.addEventListener('pointerover', e => heat(e.target.closest('.glyph')?.dataset.glyph));
word.addEventListener('pointerleave', () => heat());
document.querySelectorAll('.key a').forEach(a => {
  const k = a.hash.slice(1);
  ['pointerenter', 'focus'].forEach(ev => a.addEventListener(ev, () => heat(k)));
  ['pointerleave', 'blur'].forEach(ev => a.addEventListener(ev, () => heat()));
});

/* ---------- The opened charts ---------- */

const tip = document.querySelector('[data-tip]');
const LETTER_W = { v: 1, i: .24, n: .86, y: .92, l: .72 };
const LABELS = {
  v: ['V', 'Line chart: vinyl’s share of US physical music revenue was 62% in 1973, 0.2% in 1999 and 76% in 2025.'],
  i: ['I', 'Stacked columns for 1973, 1986, 1999, 2012 and 2025. In 2025 streaming made 82% of revenue and vinyl 9%.'],
  n: ['N', 'Line chart: CDs shipped fell from 942.5 million in 2000 to 29.5 million in 2025, dropping below vinyl in 2022.'],
  y: ['Y', 'Two forked flows: 50% of recent vinyl buyers own a record player, against 15% of all music listeners.'],
  l: ['L', 'Column chart of the ten best-selling vinyl albums of 2025, led by The Life of a Showgirl at 1,601,000.'],
};

function tween(from, to, ms, step) {
  if (still.matches) { step(to); return () => {}; }
  let id, t0;
  const f = now => { t0 ??= now; const p = clamp((now - t0) / ms); step(lerp(from, to, p)); if (p < 1) id = requestAnimationFrame(f); };
  id = requestAnimationFrame(f);
  return () => cancelAnimationFrame(id);
}

function table(head, rows) {
  const box = document.createElement('details');
  const sum = box.appendChild(document.createElement('summary'));
  sum.textContent = 'Show the data';
  const wrap = box.appendChild(document.createElement('div'));
  wrap.className = 'scroll'; wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Data table');
  const tb = wrap.appendChild(document.createElement('table'));
  const line = (parent, cells, tag) => {
    const tr = parent.appendChild(document.createElement('tr'));
    cells.forEach((c, i) => { const el = tr.appendChild(document.createElement(i ? tag : 'th')); if (tag === 'th' || !i) el.scope = tag === 'th' ? 'col' : 'row'; el.textContent = c; });
  };
  line(tb.appendChild(document.createElement('thead')), head, 'th');
  const body = tb.appendChild(document.createElement('tbody'));
  rows.forEach(r => line(body, r, 'td'));
  return box;
}
const TABLES = {
  v: () => table(['Year', 'Share of physical revenue', 'Records shipped (m)'], RIAA.map((r, i) => [r[0], pct(SHARE[i]), r[3].toFixed(1)])),
  i: () => table(['Year', ...FORMATS], MIX.map(([y, p]) => [y, ...p.map(v => v ? v.toFixed(1) + '%' : '–')])),
  n: () => table(['Year', 'CDs (m)', 'Vinyl (m)'], RIAA.filter(r => r[0] >= 2000).map(r => [r[0], r[4].toFixed(1), r[3].toFixed(1)])),
  y: () => table(['Group', 'Own a player', 'Don’t'], PLAYERS.map(p => [p.group, p.owns + '%', 100 - p.owns + '%'])),
  l: () => table(['Album', 'Artist', 'Copies'], ALBUMS.map(([a, b, v]) => [a, b, (v * 1000).toLocaleString('en-GB')])),
};

document.querySelectorAll('[data-letter]').forEach(section => {
  const key = section.dataset.letter, host = section.querySelector('[data-chart]');
  const [name, label] = LABELS[key];
  let t = 0, extra = 0, stops = [], stopTween = () => {}, stopExtra = () => {}, focus = -1;

  const svg = host.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label + (key === 'y' ? '' : ' Use the left and right arrow keys to read values.'));
  if (key !== 'y') svg.tabIndex = 0;

  function render() {
    const W = host.clientWidth;
    if (!W) return;
    const H = W < 560 ? 380 : 500, axis = 'vn'.includes(key) ? 50 : 0, e = ease(t);
    const plot = { x: axis, y: 24, w: W - axis, h: H - 60 };
    const lw = Math.min(W * .9, plot.h * LETTER_W[key]);
    const letter = { x: 0, y: plot.y, w: lw, h: plot.h };
    let out;
    if (key === 'v') out = drawV(mixBox(letter, plot, e), e, W, ease(extra) * e);
    if (key === 'n') out = drawN(mixBox(letter, plot, e), e, W);
    const holder = { ...plot, letter };
    if (key === 'i') out = drawI(holder, e, W, plot);
    if (key === 'y') out = drawY(holder, e, W, plot);
    if (key === 'l') out = drawL(holder, e, W, plot, extra * e);
    stops = t === 1 ? out.stops : [];
    let mark = '';
    const p = stops[focus];
    if (p?.line) mark = hair(p.x, plot.y, p.x, plot.y + plot.h, 1, C.ink) + `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="5.5" fill="${C.paper}" stroke="${C.ink}" stroke-width="2"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.height = H + 'px';
    svg.innerHTML = out.svg + mark;
  }

  function show(i) {
    focus = i; render();
    const p = stops[i];
    tip.hidden = !p;
    if (!p) return;
    tip.replaceChildren();
    const head = tip.appendChild(document.createElement('p')); head.textContent = p.head;
    p.rows.forEach(([col, v, l]) => {
      const row = tip.appendChild(document.createElement('p'));
      if (col !== 'transparent') row.appendChild(document.createElement('i')).style.background = col;
      row.appendChild(document.createElement('b')).textContent = v;
      row.append(' ' + l);
    });
    const r = svg.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const px = r.left + p.x, right = px + 16 + w < innerWidth - 8;
    tip.style.transform = `translate(${Math.max(8, right ? px + 16 : px - 16 - w)}px, ${clamp(r.top + p.y - h - 12, 8, innerHeight - h - 8)}px)`;
  }
  const nearest = e => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    let best = -1, d = Infinity;
    stops.forEach((p, i) => { const q = Math.abs(p.x - x); if (q < d) { d = q; best = i; } });
    return best;
  };
  svg.addEventListener('pointermove', e => { const i = nearest(e); if (i !== focus) show(i); });
  svg.addEventListener('pointerdown', e => show(nearest(e)));
  svg.addEventListener('pointerleave', () => show(-1));
  svg.addEventListener('blur', () => show(-1));
  svg.addEventListener('keydown', e => {
    if (e.key === 'Escape') return show(-1);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step || !stops.length) return;
    e.preventDefault();
    show(focus < 0 ? (step > 0 ? 0 : stops.length - 1) : clamp(focus + step, 0, stops.length - 1));
  });
  addEventListener('scroll', () => { if (focus >= 0) show(-1); }, { passive: true });

  // Letter <-> chart
  const row = host.parentElement.appendChild(document.createElement('div')); row.className = 'foot-row';
  const flip = row.appendChild(document.createElement('button')); flip.type = 'button'; flip.className = 'flip';
  row.append(TABLES[key]());
  let open = false;
  const go = (to, wait = 0) => {
    open = !!to; focus = -1; tip.hidden = true;
    flip.textContent = open ? `Fold back into the ${name}` : `Open the ${name} into a chart`;
    stopTween();
    const run = () => { stopTween = tween(t, to, 1500 * Math.abs(to - t), v => { t = v; render(); }); };
    if (wait && !still.matches) { const id = setTimeout(run, wait); stopTween = () => clearTimeout(id); } else run();
  };
  const ready = () => { if (!open) go(1); };
  flip.textContent = `Open the ${name} into a chart`;
  flip.addEventListener('click', () => go(open ? 0 : 1));

  const setExtra = v => { stopExtra(); ready(); focus = -1; stopExtra = tween(extra, v, 1000, x => { extra = x; render(); }); };
  if (key === 'v') {
    const seg = section.querySelector('[data-measure]');
    seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      const units = b.value === '1';
      section.querySelector('[data-unit]').textContent = units ? 'Vinyl LPs shipped in the US, millions' : 'Vinyl LPs, % of US physical music revenue';
      section.querySelector('[data-aside]').hidden = !units;
      setExtra(+b.value);
    });
  }
  if (key === 'l') {
    const b = section.querySelector('[data-stack]');
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on); setExtra(on ? 1 : 0);
    });
  }
  if (key === 'i') {
    const ul = section.querySelector('[data-legend]');
    FORMATS.forEach((f, k) => { const li = ul.appendChild(document.createElement('li')); li.appendChild(document.createElement('i')).style.background = MIX_COLOURS[k]; li.append(f); });
  }

  new ResizeObserver(render).observe(host);
  const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); if (!open) go(1, 650); } }, { threshold: .55 });
  io.observe(svg);
  render();
});

/* ---------- Strip, title sizing ---------- */

const strip = document.querySelector('[data-strip]');
new IntersectionObserver(es => strip.classList.toggle('is-on', !es[0].isIntersecting), { threshold: 0 }).observe(word);
const here = new IntersectionObserver(es => es.forEach(e => {
  const a = strip.querySelector(`[href="#${e.target.id}"]`);
  if (e.isIntersecting) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
}), { rootMargin: '-45% 0px -54% 0px' });
document.querySelectorAll('[data-letter]').forEach(s => here.observe(s));

introduce();
let size = `${word.clientWidth}x${word.clientHeight}`;
new ResizeObserver(() => { const s = `${word.clientWidth}x${word.clientHeight}`; if (s !== size) { size = s; drawWord(); } }).observe(word);
