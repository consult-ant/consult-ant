(() => {
  'use strict';
  const EL = window.ELEMENTS;
  const $ = (s, r = document) => r.querySelector(s);
  const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const INK = '#1a1310', WHITE = '#ffffff';

  // ---- Colour ----
  const lum = hex => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const paint = (node, { bg, tex = '' }) => {
    node.style.setProperty('--bg', bg);
    node.style.setProperty('--fg', ratio(bg, INK) >= ratio(bg, WHITE) ? INK : WHITE);
    node.classList.remove('stripes', 'dots', 'waves', 'hatch');
    if (tex) node.classList.add(tex);
  };

  // ---- Temperature: seven evenly spaced landmarks, straight lines in between ----
  const STOPS = [[-270, 'Deep space'], [-196, 'Liquid nitrogen'], [20, 'Room'], [100, 'Boiling water'], [450, 'Pizza oven'], [1200, 'Lava'], [5500, 'Sun’s surface']];
  const toC = pos => { const i = Math.min(5, Math.floor(pos / 100)); return Math.round(STOPS[i][0] + (STOPS[i + 1][0] - STOPS[i][0]) * (pos - i * 100) / 100); };
  const toPct = c => { // °C to 0–100 along the same scale
    if (c <= STOPS[0][0]) return 0;
    for (let i = 0; i < 6; i++) if (c <= STOPS[i + 1][0]) return (i + (c - STOPS[i][0]) / (STOPS[i + 1][0] - STOPS[i][0])) / 6 * 100;
    return 100;
  };
  let tempC = 20;
  const minus = s => String(s).replace('-', '−');
  const num = (n, dp = 0) => minus(n.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: dp }));
  const celsius = k => { const c = k - 273.15; return `${num(c, Math.abs(c) < 300 ? 1 : 0)} °C`; };

  // Fermium onwards has never been made in amounts large enough to see
  const seen = e => e.z < 100;
  const stateAt = (e, c) => {
    if (!seen(e)) return 'unknown';
    const k = c + 273.15;
    if (k >= e.bp) return 'gas';
    if (e.sub) return 'solid';
    return e.mp === null || k >= e.mp ? 'liquid' : 'solid';
  };

  // ---- Ways to colour the table ----
  const bins = (items, value) => ({ items, of: e => { const v = value(e); return v === null ? 'none' : items.find(b => v < b.below).id; } });
  const NONE = { id: 'none', name: 'Not known', bg: '#2a1b15', tex: 'hatch' };
  const MODES = {
    type: {
      label: 'Type',
      items: [
        { id: 'alkali', name: 'Alkali metals', one: 'Alkali metal', bg: '#d3352b' },
        { id: 'alkaline', name: 'Alkaline earth metals', one: 'Alkaline earth metal', bg: '#f08a2c' },
        { id: 'transition', name: 'Transition metals', one: 'Transition metal', bg: '#dfe2e2' },
        { id: 'other', name: 'Other metals', one: 'Other metal', bg: '#a3b4bd', tex: 'stripes' },
        { id: 'metalloid', name: 'Metalloids', one: 'Metalloid', bg: '#4fae7c' },
        { id: 'nonmetal', name: 'Non-metals', one: 'Non-metal', bg: '#f6d443' },
        { id: 'halogen', name: 'Halogens', one: 'Halogen', bg: '#1f63b8' },
        { id: 'noble', name: 'Noble gases', one: 'Noble gas', bg: '#6d3fa6' },
        { id: 'lanthanide', name: 'Lanthanides', one: 'Lanthanide', bg: '#f4adc0' },
        { id: 'actinide', name: 'Actinides', one: 'Actinide', bg: '#d67f97', tex: 'dots' },
      ],
      of: e => e.c,
    },
    state: {
      label: 'State',
      items: [
        { id: 'solid', name: 'Solid', bg: '#dfe2e2' },
        { id: 'liquid', name: 'Liquid', bg: '#1f63b8', tex: 'waves' },
        { id: 'gas', name: 'Gas', bg: '#f6d443', tex: 'dots' },
        { ...NONE, id: 'unknown' },
      ],
      of: e => stateAt(e, tempC),
    },
    melting: {
      label: 'Melting point',
      ...bins([
        { id: 'a', name: 'Below 0 °C', below: 273.15, bg: '#5b3a3a' },
        { id: 'b', name: '0 to 500 °C', below: 773.15, bg: '#9c2a1c' },
        { id: 'c', name: '500 to 1,500 °C', below: 1773.15, bg: '#e8692a' },
        { id: 'd', name: '1,500 to 2,500 °C', below: 2773.15, bg: '#f8b23c' },
        { id: 'e', name: 'Over 2,500 °C', below: Infinity, bg: '#fff0b8' },
        { ...NONE, name: 'Does not melt, or not known' },
      ], e => e.mp),
    },
    density: {
      label: 'Density',
      ...bins([
        { id: 'a', name: 'Gases', below: .1, bg: '#e6f0f4' },
        { id: 'b', name: 'Under 3 g/cm³', below: 3, bg: '#b4d3e6' },
        { id: 'c', name: '3 to 7', below: 7, bg: '#78aed6' },
        { id: 'd', name: '7 to 12', below: 12, bg: '#2f6cb8' },
        { id: 'e', name: '12 and over', below: Infinity, bg: '#1d3f86' },
        NONE,
      ], e => e.d),
    },
    discovery: {
      label: 'Discovery',
      ...bins([
        { id: 'a', name: 'Before 1700', below: 1700, bg: '#1d5a45' },
        { id: 'b', name: '1700s', below: 1800, bg: '#2f7d5f' },
        { id: 'c', name: '1800 to 1849', below: 1850, bg: '#74b792' },
        { id: 'd', name: '1850 to 1899', below: 1900, bg: '#aad6b0' },
        { id: 'e', name: '1900 to 1949', below: 1950, bg: '#dcebb4' },
        { id: 'f', name: '1950 onwards', below: Infinity, bg: '#fff3c4' },
      ], e => e.y),
    },
  };

  // ---- Table ----
  const table = $('[data-table]');
  const tiles = new Map();
  const place = e => e.g ? [e.g, e.p] : [e.z - (e.p === 6 ? 57 : 89) + 4, e.p + 3];
  const cat = e => MODES.type.items.find(i => i.id === e.c);

  // group numbers sit directly above the first element in each column
  for (let g = 1; g <= 18; g++) table.append(make('div', { className: 'group', textContent: g, ariaHidden: 'true', style: `grid-column:${g};grid-row:${g === 1 || g === 18 ? 1 : g === 2 || g > 12 ? 2 : 4}` }));
  EL.forEach(e => {
    const [col, row] = place(e);
    const t = make('button', { type: 'button', className: 'el', tabIndex: e.z === 1 ? 0 : -1, style: `grid-column:${col};grid-row:${row + 1}` },
      make('em', { className: 'lid' }, make('i', { textContent: e.z }), make('b', { textContent: e.s })), make('span', { textContent: e.n }));
    t.setAttribute('aria-haspopup', 'dialog');
    t.addEventListener('click', () => open(e));
    t.addEventListener('focus', () => rove(e));
    tiles.set(e.z, t);
    table.append(t);
  });
  [['57–71', 7], ['89–103', 8]].forEach(([t, r]) => table.append(make('div', { className: 'series', textContent: t, ariaHidden: 'true', style: `grid-column:3;grid-row:${r}` })));
  table.append(make('p', { className: 'fnote', textContent: 'These two rows belong in the gaps marked 57–71 and 89–103. They are shown here to keep the table from getting too wide.' }));

  let roving = EL[0];
  const rove = e => { tiles.get(roving.z).tabIndex = -1; roving = e; tiles.get(e.z).tabIndex = 0; };
  table.addEventListener('keydown', ev => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!step || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    ev.preventDefault();
    const [c, r] = place(roving);
    // nearest element straight ahead in that row or column
    const next = EL.map(e => { const [x, y] = place(e); return { e, along: (x - c) * step[0] + (y - r) * step[1], off: step[0] ? y - r : x - c }; })
      .filter(o => o.off === 0 && o.along > 0).sort((a, b) => a.along - b.along)[0];
    if (next) tiles.get(next.e.z).focus();
  });

  // ---- Colouring, key and search ----
  let mode = 'type', picked = null, query = '';
  const key = $('[data-key]');

  const matches = q => {
    q = q.trim().toLowerCase();
    if (!q) return [];
    if (/^\d+$/.test(q)) return EL.filter(e => e.z === +q);
    const score = e => e.s.toLowerCase() === q ? 0 : e.n.toLowerCase().startsWith(q) || ({ aluminum: 13, cesium: 55, sulphur: 16 })[q] === e.z ? 1 : e.n.toLowerCase().includes(q) ? 2 : 9;
    return EL.map(e => [score(e), e]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].z - b[1].z).map(([, e]) => e);
  };

  const recolour = () => {
    const m = MODES[mode], hits = query.trim() ? new Set(matches(query)) : null, count = {};
    EL.forEach(e => {
      const id = m.of(e), t = tiles.get(e.z), item = m.items.find(i => i.id === id);
      count[id] = (count[id] || 0) + 1;
      paint(t, item);
      t.classList.toggle('dim', hits ? !hits.has(e) : picked !== null && picked !== id);
      t.setAttribute('aria-label', `${e.n}, ${e.s}, number ${e.z}, ${(item.one || item.name).toLowerCase()}`);
    });
    return count;
  };

  const buildKey = () => {
    key.replaceChildren(...MODES[mode].items.map(i => {
      const sw = make('span', { className: 'sw' });
      paint(sw, i);
      const b = make('button', { type: 'button' }, sw, i.name);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        picked = picked === i.id ? null : i.id;
        [...key.children].forEach((k, n) => k.setAttribute('aria-pressed', String(MODES[mode].items[n].id === picked)));
        recolour();
      });
      return b;
    }));
  };

  const setMode = m => {
    if (m !== mode) { mode = m; picked = null; }
    $(`[data-modes] input[value="${m}"]`).checked = true;
    $('[data-thermo]').hidden = m !== 'state';
    buildKey();
    recolour();
  };
  Object.entries(MODES).forEach(([id, m]) => {
    const input = make('input', { type: 'radio', name: 'mode', value: id });
    input.addEventListener('change', () => setMode(id));
    $('[data-modes]').append(make('label', {}, input, make('span', { textContent: m.label })));
  });

  const form = $('[data-search]'), box = $('#q'), status = $('#q-status');
  box.addEventListener('input', () => {
    query = box.value;
    const n = matches(query).length;
    status.textContent = !query.trim() ? '' : n ? `${n} found` : 'None found';
    recolour();
  });
  form.addEventListener('submit', ev => { ev.preventDefault(); const hit = matches(box.value)[0]; if (hit) open(hit); });

  // ---- Thermometer ----
  const slider = $('#temp');
  const list = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const setTemp = () => {
    tempC = toC(+slider.value);
    slider.style.setProperty('--fill', `${slider.value / 6}%`);
    const by = { solid: [], liquid: [], gas: [], unknown: [] };
    EL.forEach(e => by[stateAt(e, tempC)].push(e.n.toLowerCase()));
    const { solid, liquid, gas } = by;
    const liquids = `${liquid.length} liquid${liquid.length && liquid.length <= 3 ? ` (${list(liquid)})` : ''}`;
    $('[data-temp-out]').textContent = `${num(tempC)} °C`;
    const text = `${solid.length} solid, ${liquids}, ${gas.length} gas`;
    $('[data-temp-text]').textContent = text;
    slider.setAttribute('aria-valuetext', `${num(tempC)} °C: ${text}`);
  };
  const moveTemp = () => { setTemp(); recolour(); };
  slider.addEventListener('input', moveTemp);
  STOPS.forEach(([c, name], i) => {
    const b = make('button', { type: 'button', textContent: name, title: `${num(c)} °C`, style: `--at:${i / 6}` });
    b.addEventListener('click', () => { slider.value = i * 100; moveTemp(); });
    $('[data-stops]').append(b);
  });

  // ---- Specimen card ----
  const card = $('[data-card]'), body = $('[data-card-body]'), prev = $('[data-prev]'), next = $('[data-next]');
  let shown = null, closing = false;
  const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const place1 = (n, word) => n === 1 ? word : `${ordinal(n)} ${word}`;
  const byDensity = EL.filter(e => e.d !== null).sort((a, b) => b.d - a.d);
  const byMelting = EL.filter(e => e.mp !== null && !(e.est || '').includes('m')).sort((a, b) => b.mp - a.mp);
  const logs = byDensity.map(e => Math.log(e.d)), lo = Math.min(...logs), hi = Math.max(...logs);
  const along = d => (Math.log(d) - lo) / (hi - lo) * 100;

  const shellsSvg = e => {
    const r0 = 24, gap = 14, c = r0 + (e.sh.length - 1) * gap + 5, w = c * 2;
    const rings = e.sh.map((n, i) => {
      const r = r0 + i * gap;
      let s = `<circle cx="${c}" cy="${c}" r="${r}"/>`;
      for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI - Math.PI / 2; s += `<circle class="e" cx="${(c + r * Math.cos(a)).toFixed(1)}" cy="${(c + r * Math.sin(a)).toFixed(1)}" r="3.2"/>`; }
      return s;
    }).join('');
    return `<svg class="shells" viewBox="0 0 ${w} ${w}" width="${Math.max(w, 118)}" height="${Math.max(w, 118)}" aria-hidden="true">${rings}<text x="${c}" y="${c}">${e.s}</text></svg>`;
  };

  const stateBar = e => {
    if (!seen(e)) return '';
    const mp = e.sub ? e.bp : e.mp, edges = [];
    if (mp !== null) edges.push(['solid', 0, toPct(mp - 273.15)]);
    const from = mp === null ? 0 : toPct(mp - 273.15), to = toPct(e.bp - 273.15);
    if (!e.sub) edges.push(['liquid', from, to]);
    if (to < 100) edges.push(['gas', to, 100]);
    // the slider only shows when colouring by state, so other views use room temperature
    const c = mode === 'state' ? tempC : 20, now = stateAt(e, c), mark = toPct(c);
    // name each stretch in its middle, or nearer one end if the marker is in the way
    const label = (id, a, b) => {
      const at = [(a + b) / 2, b - 6, a + 6].find(p => b - a > 11 && Math.abs(p - mark) > 6.5);
      return at === undefined ? '' : `<span style="left:${((at - a) / (b - a) * 100).toFixed(1)}%">${id}</span>`;
    };
    const parts = edges.filter(([, a, b]) => b > a).map(([id, a, b]) => `<div data-state="${id}" style="width:${(b - a).toFixed(2)}%">${label(id, a, b)}</div>`).join('');
    return `<section class="scale"><h3>Solid, liquid or gas? <span>${now[0].toUpperCase() + now.slice(1)} at ${num(c)} °C</span></h3>
      <div class="bar" aria-hidden="true">${parts}<i class="now" style="left:${mark.toFixed(2)}%"></i></div>
      <div class="ends" aria-hidden="true"><span>−270 °C</span><span>5,500 °C</span></div></section>`;
  };

  const densityStrip = e => {
    if (e.d === null) return '';
    const rank = byDensity.indexOf(e) + 1, n = byDensity.length;
    const words = rank > n / 2 ? place1(n - rank + 1, 'least dense') : place1(rank, 'densest');
    return `<section class="scale"><h3>Density compared <span>${words[0].toUpperCase() + words.slice(1)} of ${n} measured</span></h3>
      <div class="strip" aria-hidden="true">${byDensity.map(o => o === e ? '' : `<u style="left:${along(o.d).toFixed(2)}%"></u>`).join('')}<u class="me" style="left:${along(e.d).toFixed(2)}%"></u></div>
      <div class="ends" aria-hidden="true"><span>Hydrogen</span><span class="water" style="left:${along(1).toFixed(2)}%">Water</span><span>Osmium</span></div></section>`;
  };

  const row = (dt, dd, full) => `<div${full ? ' class="full"' : ''}><dt>${dt}</dt><dd>${dd}</dd></div>`;
  const about = (e, k) => (e.est || '').includes(k) ? 'About ' : '';
  const dataList = (e, note) => {
    const rows = [];
    const school = e.g === 18 ? 0 : e.g >= 13 ? e.g - 10 : null;
    rows.push(row('Group', e.g ? `${e.g}${school !== null ? ` <small>(Group ${school} in GCSE tables)</small>` : ''}` : 'None <small>(one of the two separate rows)</small>'));
    rows.push(row('Period', e.p));
    const early = e.y < 1600, dated = early ? 'Known since' : 'Discovered';
    if (!seen(e)) rows.push(row('Melting point, boiling point and density', 'Not measured <small>Never made in amounts large enough to see</small>', true));
    else {
      if (e.sub) rows.push(row('Melting point', 'None <small>at normal pressure</small>'), row('Turns straight to gas at', celsius(e.bp)));
      else {
        const r = byMelting.indexOf(e) + 1, n = byMelting.length;
        const rank = !r ? '' : ` <small>· ${r > n / 2 ? place1(n - r + 1, 'lowest') : place1(r, 'highest')} of ${n}</small>`;
        rows.push(row('Melting point', e.mp === null ? 'None <small>Stays liquid at normal pressure</small>' : about(e, 'm') + celsius(e.mp) + rank));
        rows.push(row('Boiling point', about(e, 'b') + celsius(e.bp)));
      }
      rows.push(row('Density', e.d === null ? 'Not measured' : e.d < .1 ? `${+(e.d * 1000).toPrecision(3)} g per litre` : `${+e.d.toPrecision(4)} g/cm³`));
      rows.push(row(dated, e.w));
    }
    if (!seen(e)) rows.push(row('Discovered', e.w, true));
    if (e.by !== 'Known since ancient times') rows.push(row(early ? 'Early history' : 'Discovered by', e.by, true));
    if (note) rows.push(row(note[0], `<span class="drops" aria-hidden="true">${note.slice(2).map(c => `<i style="background:${c}"></i>`).join('')}</span>${note[1]}`, true));
    return `<dl class="data">${rows.join('')}</dl>`;
  };

  // Trefoil from the standard radiation warning sign
  const blade = a => { const p = (r, d) => `${(r * Math.cos((a + d) * Math.PI / 180)).toFixed(2)} ${(r * Math.sin((a + d) * Math.PI / 180)).toFixed(2)}`; return `M${p(3, -30)}L${p(10, -30)}A10 10 0 0 1 ${p(10, 30)}L${p(3, 30)}A3 3 0 0 0 ${p(3, -30)}Z`; };
  const HAZARD = `<p class="hazard"><svg viewBox="-11 -11 22 22" width="20" height="20" aria-hidden="true"><circle r="2"/><path d="${[-90, 30, 150].map(blade).join('')}"/></svg>Radioactive</p>`;
  // no stable form: these have a longest-lived isotope in place of an atomic mass, plus thorium, protactinium and uranium
  const radioactive = e => e.m.startsWith('[') || (e.z >= 90 && e.z <= 92);

  const { of: lookOf, draw, mix } = window.SAMPLES;
  const NIGHT = '#15100e';
  const theme = look => {
    const panel = mix(NIGHT, look.tint, .17);
    let accent = look.tint;
    while (ratio(accent, panel) < 4.6) accent = mix(accent, '#ffffff', .12);
    Object.entries({ '--panel': panel, '--deep': mix(NIGHT, look.tint, .07), '--accent': accent, '--glow': look.colour }).forEach(([k, v]) => card.style.setProperty(k, v));
  };
  const drawSample = () => {
    if (!shown || !card.open) return;
    const canvas = $('canvas', body), sym = $('.sym', body), plate = $('.plate', body);
    // offsets, not getBoundingClientRect: the card may be part-way through its zoom
    draw(canvas, lookOf(shown), shown.z, { x: plate.clientWidth / 2, y: sym.offsetTop + sym.offsetHeight / 2, w: plate.clientWidth, h: sym.offsetHeight });
  };
  addEventListener('resize', drawSample);

  const render = e => {
    shown = e;
    const look = lookOf(e), [top, mid, base] = look.text;
    theme(look);
    const kind = cat(e), radio = e.m.startsWith('[');
    // every value comes from elements.js, so building markup from it is safe
    body.innerHTML = `<div class="plate on-${base}" data-finish="${look.finish}">
        <canvas aria-hidden="true"></canvas>
        <div class="plate-top on-${top}"><div>${e.z}<small>Atomic number</small></div><div>${radio ? e.m.slice(1, -1) : e.m}<small>${radio ? 'Mass of longest-lived form' : 'Relative atomic mass'}</small></div></div>
        <strong aria-hidden="true" class="sym on-${mid}${e.s.length > 1 ? ' wide' : ''}">${e.s}</strong>
        <h2 id="card-name" aria-live="polite"${e.n.length > 11 ? ' class="long"' : ''}>${e.n}</h2>
        <p class="kind">${kind.one}</p>
        ${radioactive(e) ? HAZARD : ''}
        ${shellsSvg(e)}
        <p class="cap">Electrons in each shell: ${e.sh.join(', ')}</p>
      </div>
      <div class="notes">
        <p class="lead">${e.f}</p>
        <h3>Used for</h3>
        <p class="uses">${e.u.join(' · ')}</p>
        <h3>What it looks like</h3>
        <p class="uses">${look.caption}.</p>
        ${stateBar(e)}${densityStrip(e)}${dataList(e, look.note)}
      </div>`;
    body.querySelectorAll('[data-state]').forEach(d => paint(d, MODES.state.items.find(i => i.id === d.dataset.state)));
    [[prev, EL[e.z - 2], '← '], [next, EL[e.z], '']].forEach(([b, o, arrow]) => {
      b.hidden = !o;
      if (o) b.textContent = arrow ? `← ${o.z} ${o.n}` : `${o.z} ${o.n} →`;
    });
    drawSample();
    history.replaceState(history.state, '', `#${e.n.toLowerCase()}`);
  };

  // The card grows out of its jar lid and shrinks back into it
  const fromTile = () => {
    const a = $('.lid', tiles.get(shown.z)).getBoundingClientRect(), b = card.getBoundingClientRect();
    return { transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` };
  };
  const zoom = back => {
    if (calm.matches || !card.animate) return Promise.resolve();
    const frames = [fromTile(), { transform: 'none' }];
    const opts = { duration: back ? 220 : 380, easing: back ? 'ease-in' : 'cubic-bezier(.2,.8,.2,1)' };
    return card.animate(back ? frames.reverse() : frames, opts).finished.catch(() => {});
  };

  function open(e) {
    if (card.open) { go(e); return; }
    render(e);
    rove(e);
    card.showModal();
    drawSample();
    body.scrollTop = 0;
    $('[data-close]').focus({ preventScroll: true });
    zoom(false);
  }
  async function close() {
    if (closing || !card.open) return;
    closing = true;
    await zoom(true);
    card.close();
    closing = false;
  }
  const go = e => {
    if (!e || closing) return;
    render(e);
    rove(e);
    body.scrollTop = 0;
    if (!calm.matches) body.animate([{ opacity: .2 }, { opacity: 1 }], { duration: 180 });
  };

  card.addEventListener('cancel', ev => { ev.preventDefault(); close(); });
  card.addEventListener('close', () => {
    history.replaceState(history.state, '', location.pathname + location.search);
    tiles.get(shown.z).focus();
  });
  card.addEventListener('click', ev => {
    if (ev.target !== card) return;
    const r = card.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) close();
  });
  $('[data-close]').addEventListener('click', close);
  const step = d => {
    const target = EL[shown.z - 1 + d];
    if (!target) return;
    go(target);
    const b = d < 0 ? prev : next;
    if (b.hidden && document.activeElement === b) (d < 0 ? next : prev).focus();
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  card.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); step(ev.key === 'ArrowLeft' ? -1 : 1); }
  });

  // ---- Start, and links such as #gold ----
  setTemp();
  setMode('type');
  const fromHash = () => {
    const h = decodeURIComponent(location.hash.slice(1)).toLowerCase();
    const e = h && EL.find(o => o.n.toLowerCase() === h || o.s.toLowerCase() === h);
    if (e) open(e);
  };
  addEventListener('hashchange', fromHash);
  fromHash();
})();
