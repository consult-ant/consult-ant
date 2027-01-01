// Skyrim Census: one dashboard of 2,629 people. Choosing anything filters everything else.
(() => {
  'use strict';

  // ---- The data -----------------------------------------------------------
  const DATA = window.CENSUS_DATA, L = DATA.lists;
  const NOWHERE = 'No location recorded'; // the chat agent uses the same words
  const bits = (n, names) => names.filter((_, i) => n & (1 << i));
  const PEOPLE = DATA.rows.map((r) => ({
    name: r[0], id: r[1], url: DATA.uesp + r[2], race: L.race[r[3]], gender: L.gender[r[4]], location: L.location[r[5]] || NOWHERE,
    class: L.class[r[6]], aggression: L.aggression[r[7]], skill: bits(r[8], DATA.skills), level: r[9], health: r[10], magicka: r[11], stamina: r[12],
    place: L.place[r[13]], added: L.added[r[14]], traits: bits(r[16], DATA.flags),
  }));
  const BY_ID = new Map(PEOPLE.map((p) => [p.id, p]));
  const KINDS = { race: 'Race', gender: 'Gender', location: 'Location', class: 'Class', aggression: 'Aggression', skill: 'Skill' };
  const VALUES = { race: L.race, gender: L.gender, location: L.location.map((v) => v || NOWHERE), class: L.class, aggression: L.aggression, skill: DATA.skills };
  const STATS = { level: 'Level', health: 'Health', magicka: 'Magicka', stamina: 'Stamina' };
  const STAT_COLOURS = { level: '#d9c27a', health: '#c0392b', magicka: '#3d7fd0', stamina: '#3f9d57' };
  const TOTAL = PEOPLE.length;

  const $ = (id) => document.getElementById(id);
  const fmt = (n) => n.toLocaleString('en-GB');
  const pct = (n, of) => { const v = of ? n / of * 100 : 0; return (v > 0 && v < 1 ? '<1' : Math.round(v)) + '%'; };
  const many = (n, one, more) => `${fmt(n)} ${n === 1 ? one : more}`;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/['’\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  // Builds an element. Text always goes in as text, never as HTML.
  function h(tag, props, ...children) {
    const svg = /^(svg|g|path|circle|text|line|title|rect)$/.test(tag);
    const node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...tidy(children));
    return node;
  }
  const tidy = (children) => children.flat(3).filter((c) => c !== null && c !== undefined && c !== false);
  const fill = (box, ...children) => box.replaceChildren(...tidy(children));

  // ---- State --------------------------------------------------------------
  const VIEWS = ['map', 'races', 'skills', 'stats']; // the sections, by the names the chat agent uses
  const state = {
    filters: {}, split: { location: 'gender', race: 'aggression', skill: 'none' }, sort: { location: 'most', race: 'most' },
    x: 'level', y: 'magicka', noGiants: true, spread: false,
    person: PEOPLE.find((p) => p.name === 'Forsworn Pillager' && p.level === 24 && p.magicka === 142) || null, // as on the Tableau original
  };
  let shown = PEOPLE;

  const has = (p, kind, value) => kind === 'skill' ? p.skill.includes(value) : p[kind] === value;
  const isFiltered = () => Object.keys(state.filters).length > 0;
  const chosen = (kind) => state.filters[kind] || [];
  // Everyone who matches the filters. A chart leaves out its own kind, so its other bars stay to choose from.
  const matching = (except) => {
    const wanted = Object.entries(state.filters).filter(([kind]) => kind !== except);
    return wanted.length ? PEOPLE.filter((p) => wanted.every(([kind, values]) => values.some((v) => has(p, kind, v)))) : PEOPLE;
  };

  function tally(people, kind) {
    const counts = new Map();
    for (const p of people) for (const v of kind === 'skill' ? p.skill : [p[kind]]) counts.set(v, (counts.get(v) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  }

  function setFilters(filters) {
    state.filters = {};
    for (const [kind, values] of Object.entries(filters)) {
      const good = [...new Set(values)].filter((v) => VALUES[kind] && VALUES[kind].includes(v));
      if (good.length) state.filters[kind] = good;
    }
    shown = matching();
    chart.zoom = null;
    draw();
  }
  // Choosing replaces what was chosen; choosing it again clears it; with Ctrl, Cmd or Shift it joins the rest.
  function choose(kind, value, event) {
    const now = chosen(kind), several = event && (event.ctrlKey || event.metaKey || event.shiftKey);
    const next = several ? (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]) : now.length === 1 && now[0] === value ? [] : [value];
    setFilters({ ...state.filters, [kind]: next });
    chime(next.length ? 1 : -1);
  }

  const showSection = (view) => { showInfo(false); scrollTo($(view)); };
  const scrollTo = (node) => node.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  // The information, key and map take the place of the charts, as on the original.
  function showInfo(open) {
    if ($('info').hidden !== open) return;
    $('info').hidden = !open;
    $('main').hidden = open;
    $('page').classList.toggle('informing', open);
    $('about').setAttribute('aria-expanded', String(open));
    hideTip();
    if (open) moveCamera(); else draw(); // neither can be measured while hidden
  }
  $('about').onclick = () => showInfo($('info').hidden);
  function showMap() { showInfo(true); scrollTo($('info-map')); $('info-map').focus({ preventScroll: true }); }
  function leaveMap() { showSection('map'); $('map').querySelector('.eye').focus({ preventScroll: true }); }
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, dialog, .site-chat') || document.querySelector('dialog:modal') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if ($('sheet').open) $('sheet').close(); else if (!$('info').hidden) { showInfo(false); $('about').focus(); } }
    if (e.key === '/') { e.preventDefault(); showPeople(); }
  });

  // ---- Options -------------------------------------------------------------
  // Each section's filters and settings open from the icon above its name. The filters are shared, so the same one shows the same choice in every panel.
  const PANELS = { map: ['race', 'gender', 'class'], races: ['location', 'gender', 'class'], skills: ['location', 'race', 'gender', 'class'], stats: ['location', 'class', 'race', 'gender'] };
  const selects = [], settings = {};
  const menu = (options, change) => { const select = h('select', { onchange: () => change(select.value) }, options.map(([v, t]) => h('option', { value: v }, t))); return select; };
  const field = (label, control) => h('label', { class: 'field' }, h('span', {}, label), control);
  function addOptions(view, title, ...controls) {
    const id = `${view}-${plain(title).replace(/ /g, '-')}`;
    $(view + '-options').firstChild.append(h('div', { role: 'group', 'aria-labelledby': id }, h('h3', { id }, title), controls));
  }
  for (const [view, kinds] of Object.entries(PANELS)) {
    addOptions(view, 'Choose filters', kinds.map((kind) => {
      const values = ['race', 'gender'].includes(kind) ? VALUES[kind] : [...VALUES[kind]].sort((a, b) => a.localeCompare(b));
      const select = menu([['', '(All)'], ...values.map((v) => [v, v])], (v) => { if (v !== '*') setFilters({ ...state.filters, [kind]: v ? [v] : [] }); });
      const several = h('option', { value: '*', hidden: true });
      select.append(several);
      selects.push({ kind, select, several });
      return field(KINDS[kind], select);
    }));
    const band = $(view), eye = band.querySelector('.eye');
    const toggle = () => { eye.setAttribute('aria-expanded', String(band.classList.toggle('open'))); eye.title = band.classList.contains('open') ? 'Hide options' : 'Show options'; };
    eye.title = 'Show options';
    band.querySelector('.label').onclick = toggle; // the name opens it too, for an easier target
  }

  // ---- What is chosen, and dialogs ------------------------------------------
  function drawFilters() {
    for (const { kind, select, several } of selects) {
      const now = chosen(kind);
      if (now.length > 1) several.textContent = `${now[0]} and ${now.length - 1} more`;
      select.value = now.length > 1 ? '*' : now[0] || '';
      select.classList.toggle('on', now.length > 0);
    }
    const wasOnChip = $('chips').contains(document.activeElement);
    refill($('chips'), isFiltered() ? Object.entries(state.filters).flatMap(([kind, values]) => values.map((v) =>
      h('button', { type: 'button', class: 'chip', 'data-key': kind + v, 'aria-label': `Remove ${KINDS[kind].toLowerCase()} filter: ${v}`, onclick: () => { setFilters({ ...state.filters, [kind]: chosen(kind).filter((c) => c !== v) }); chime(-1); } }, h('span', {}, KINDS[kind]), v, h('b', { 'aria-hidden': 'true' }, '×')))) : h('p', {}, 'No filters chosen'));
    if (wasOnChip && !$('chips').contains(document.activeElement)) ($('chips').querySelector('button') || $('find-person')).focus({ preventScroll: true });
    $('bar').classList.toggle('filtered', isFiltered());
    $('clear-filters').disabled = !isFiltered();
    fill($('count'), h('strong', {}, fmt(shown.length)), isFiltered() ? ` of ${fmt(TOTAL)}` : ' people');

    $('total').textContent = fmt(shown.length);
    $('total-words').textContent = isFiltered() ? `of ${fmt(TOTAL)} NPCs surveyed` : 'NPCs surveyed';
    const middle = (stat) => { const v = shown.map((p) => p[stat]).filter((n) => n !== null).sort((a, b) => a - b), m = v.length >> 1; return v.length ? fmt(Math.round(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2)) : 'none'; };
    const share = (test) => pct(shown.filter(test).length, shown.length);
    fill($('facts'), [['male', share((p) => p.gender === 'Male')], ['female', share((p) => p.gender === 'Female')], ['median level', middle('level')], ['median health', middle('health')], ['aggressive or worse', share(isFierce)]]
      .map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value))));
  }
  $('clear-filters').onclick = () => { setFilters({}); $('find-person').focus({ preventScroll: true }); };
  $('find-person').onclick = () => showPeople();

  const MOST_ROWS = 200;
  let pool = PEOPLE;
  function showPeople(people, title) {
    pool = people || shown;
    $('people-title').textContent = title || (isFiltered() ? 'People who match your filters' : 'The people of Skyrim');
    $('people-search').value = '';
    drawPeople();
    $('people').showModal();
    if (!people) $('people-search').focus();
  }
  function drawPeople() {
    const words = plain($('people-search').value).split(' ');
    const found = pool.filter((p) => { const name = plain(p.name); return words.every((w) => name.includes(w)); });
    $('people-count').textContent = found.length > MOST_ROWS ? `${fmt(found.length)} people; showing the first ${MOST_ROWS}. Type a name to narrow it down.` : many(found.length, 'person', 'people');
    fill($('people-rows'), ...found.slice(0, MOST_ROWS).map((p) => h('tr', {},
      h('td', {}, h('button', { type: 'button', class: 'link', onclick: () => { $('people').close(); showSheet(p); } }, p.name)),
      h('td', {}, p.race), h('td', {}, p.location === NOWHERE ? '–' : p.location), Object.keys(STATS).map((s) => h('td', {}, p[s] === null ? '–' : fmt(p[s]))))));
  }
  $('people-search').oninput = drawPeople;

  // Meters are full at the 99th percentile, so a handful of giants don't flatten everyone else.
  const FULL = Object.fromEntries(Object.keys(STATS).map((s) => { const v = PEOPLE.map((p) => p[s]).filter((n) => n !== null).sort((a, b) => a - b); return [s, v[Math.floor(v.length * .99)]]; }));
  function showSheet(p, beside) {
    const facts = [p.race, p.gender === 'Unknown' ? 'gender unknown' : p.gender.toLowerCase(), p.class === 'Unknown' ? null : p.class].filter(Boolean).join(', ');
    const where = [p.place, p.location === NOWHERE ? null : p.location].filter((v, i, all) => v && all.indexOf(v) === i).join(', ');
    fill($('sheet-body'), 
      h('h2', { id: 'sheet-name' }, p.name), h('p', {}, facts), h('p', {}, where || 'No location recorded'), h('div', { class: 'rule' }),
      Object.entries(STATS).map(([s, label]) => {
        const tube = h('div', { class: 'tube' }, h('i', {}, h('b', { style: `width:${Math.min(100, (p[s] || 0) / FULL[s] * 100)}%;background:${STAT_COLOURS[s]}` })));
        return h('div', { class: 'meter' }, h('span', {}, label), tube, h('span', {}, p[s] === null ? 'no figure' : fmt(p[s])));
      }),
      h('h4', {}, 'Skills'), h('p', {}, p.skill.join(', ') || 'None listed'),
      h('h4', {}, 'Temper'), h('p', {}, p.aggression === 'Unknown' ? 'Not recorded' : p.aggression),
      p.traits.length > 0 && [h('h4', {}, 'Also noted'), h('p', {}, p.traits.join(', '))],
      p.added !== 'Skyrim' && [h('h4', {}, 'Arrived with'), h('p', {}, p.added)],
      h('div', { class: 'acts' },
        p[state.x] !== null && p[state.y] !== null && h('button', { type: 'button', class: 'plain', onclick: () => { state.person = p; $('sheet').close(); drawStats(); showSection('stats'); } }, 'Compare with everyone'),
        h('a', { class: 'plain', href: p.url, target: '_blank', rel: 'noopener', style: 'display:inline-flex;align-items:center;text-decoration:none' }, 'Read more on UESP'),
        h('button', { type: 'button', class: 'solid', onclick: () => $('sheet').close() }, 'Close')));
    if ($('sheet').open) $('sheet').close();
    // Opened by the chat, the sheet sits beside it rather than taking over the page.
    if (beside) { const focus = document.activeElement; $('sheet').show(); if (focus) focus.focus(); } else $('sheet').showModal();
    chime(1);
  }
  document.querySelectorAll('dialog.panel').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  // ---- Shared pieces ------------------------------------------------------
  const keyClass = (v) => 'k-' + v.replace(/ /g, '-');
  const isFierce = (p) => ['Aggressive', 'Very Aggressive', 'Frenzied'].includes(p.aggression);
  // Every value keeps its own piece, even at nothing, so the pieces can slide as the filters change.
  const mix = (kind) => h('span', { class: 'mix', 'data-kind': kind }, VALUES[kind].map((v) => h('i', { class: keyClass(v), style: 'width:0%' })));
  function setMix(bar, people) {
    const counts = new Map(tally(people, bar.dataset.kind));
    VALUES[bar.dataset.kind].forEach((v, i) => widen(bar.children[i], (counts.get(v) || 0) / people.length * 100));
  }
  function widen(bar, width) {
    const from = bar.style.width, to = width + '%';
    bar.style.width = to;
    if (!calm.matches && from && from !== to) bar.animate([{ width: from }, { width: to }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function mixWords(people, kind) {
    const counts = new Map(tally(people, kind));
    return VALUES[kind].filter((v) => counts.get(v)).map((v) => [v, pct(counts.get(v), people.length)]);
  }
  // The colour keys are filters too.
  const legend = (kind) => h('div', { class: 'legend', role: 'group', 'aria-label': `Filter by ${kind}` }, VALUES[kind].map((v) =>
    h('button', { type: 'button', 'data-key': v, 'aria-pressed': String(chosen(kind).includes(v)), onclick: (e) => choose(kind, v, e) }, h('i', { class: keyClass(v), 'aria-hidden': 'true' }), v)));
  // Redraws part of the page without losing the keyboard's place in it.
  function refill(box, ...children) {
    const key = box.contains(document.activeElement) && document.activeElement.dataset.key;
    fill(box, ...children);
    if (key) [...box.querySelectorAll('[data-key]')].find((n) => n.dataset.key === key)?.focus({ preventScroll: true });
  }

  // One tooltip for every chart, as on the original. Screen readers get the same words from each mark's label.
  const tip = $('tip');
  function showTip(x, y, ...words) {
    fill(tip, ...words);
    tip.hidden = false;
    tip.style.left = Math.max(6, Math.min(x + 16, innerWidth - tip.offsetWidth - 6)) + 'px';
    tip.style.top = (y + 20 + tip.offsetHeight > innerHeight ? y - tip.offsetHeight - 12 : y + 20) + 'px';
  }
  const hideTip = () => { tip.hidden = true; };
  function tipOn(node, words) {
    node.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') showTip(e.clientX, e.clientY, ...words()); });
    node.addEventListener('pointerleave', hideTip);
  }
  addEventListener('scroll', hideTip, { passive: true });
  const groupTip = (name, people, of, split) => [h('strong', {}, name), h('br'), `${many(people.length, 'person', 'people')}, ${pct(people.length, of)} of ${fmt(of)}`,
    people.length > 0 && split !== 'none' && h('small', {}, mixWords(people, split).map(([v, share]) => h('span', {}, h('i', { class: keyClass(v) }), `${v} ${share}`)))];

  const SORTS = {
    most: ['Most people', (a, b) => b.people.length - a.people.length],
    fewest: ['Fewest people', (a, b) => a.people.length - b.people.length],
    ...Object.fromEntries([['gender', 'Male'], ['gender', 'Female'], ['aggression', 'Unaggressive'], ['aggression', 'Aggressive'], ['aggression', 'Very Aggressive'], ['aggression', 'Frenzied']].map(([kind, v]) => {
      const share = (g) => g.people.filter((p) => p[kind] === v).length / g.people.length;
      return [v, [`Share ${v.toLowerCase()}`, (a, b) => share(b) - share(a), kind]];
    })),
  };

  // A list of places or races: a bar for how many, and one for the split by gender or aggression.
  const lists = { location: new Map(), race: new Map() };
  for (const [view, kind] of [['map', 'location'], ['races', 'race']]) {
    const split = menu([['gender', 'Gender'], ['aggression', 'Aggression']], (v) => { state.split[kind] = v; draw(); });
    const sort = menu(Object.entries(SORTS).map(([v, [t]]) => [v, t]), (v) => { state.sort[kind] = v; if (SORTS[v][2]) state.split[kind] = SORTS[v][2]; draw(); });
    split.setAttribute('aria-labelledby', view + '-choose-split'); sort.setAttribute('aria-labelledby', view + '-choose-sort');
    addOptions(view, 'Choose split', split);
    addOptions(view, 'Choose sort', sort);
    settings[kind] = { split, sort };
  }
  function drawList(box, kind, people) {
    const groups = new Map(), split = state.split[kind], known = lists[kind];
    for (const p of people) if (p[kind] !== NOWHERE) (groups.get(p[kind]) || groups.set(p[kind], []).get(p[kind])).push(p);
    const rows = [...groups].map(([name, members]) => ({ name, people: members })).sort((a, b) => b.people.length - a.people.length).sort(SORTS[state.sort[kind]][1]);
    const top = Math.max(1, ...rows.map((r) => r.people.length)), picked = chosen(kind);
    if (!box.firstChild) { box.tools = h('div', { class: 'tools' }); box.head = h('div', { class: 'row row--head', 'aria-hidden': 'true' }); box.rows = h('ul', { class: 'rows' }); box.none = h('p', {}); box.append(box.tools, h('div', { class: 'scroller' }, box.head, box.rows, box.none)); }
    settings[kind].split.value = split;
    settings[kind].sort.value = state.sort[kind];
    refill(box.tools, legend(split));
    fill(box.head, h('span'), h('span', {}, 'Total population'), h('span'), h('span', {}, `% ${split} split`));

    // Rows are kept and moved rather than rebuilt, so bars grow and shrink and rows slide into their new order.
    const was = new Map([...box.rows.children].map((li) => [li, li.offsetTop])), focused = box.rows.contains(document.activeElement) && document.activeElement;
    box.rows.classList.toggle('picked', picked.length > 0);
    const items = rows.map((row) => {
      let r = known.get(row.name);
      if (!r) {
        r = { bar: h('i', { style: 'width:0%' }), n: h('span', { class: 'n' }), split: h('span', { class: 'split' }) };
        r.button = h('button', { type: 'button', class: 'row', onclick: (e) => choose(kind, row.name, e) }, h('span', { class: 'name' }, row.name), h('span', { class: 'bar' }, r.bar), r.n, r.split);
        r.item = h('li', {}, r.button);
        tipOn(r.button, () => groupTip(row.name, r.people, r.of, state.split[kind]));
        known.set(row.name, r);
      }
      r.people = row.people; r.of = people.length;
      if (r.split.firstChild?.dataset.kind !== split) fill(r.split, mix(split));
      widen(r.bar, row.people.length / top * 100);
      r.n.textContent = fmt(row.people.length);
      setMix(r.split.firstChild, row.people);
      r.button.setAttribute('aria-pressed', String(picked.includes(row.name)));
      r.button.setAttribute('aria-label', `${row.name}: ${many(row.people.length, 'person', 'people')}. ${mixWords(row.people, split).map((m) => m.join(' ')).join(', ')}`);
      return r.item;
    });
    if (items.length !== was.size || items.some((li, i) => li !== box.rows.children[i])) {
      box.rows.replaceChildren(...items);
      if (!calm.matches) items.forEach((li) => { const shift = was.has(li) ? was.get(li) - li.offsetTop : 0; if (shift) li.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
      if (focused && focused.isConnected) focused.focus({ preventScroll: true });
    }
    box.none.textContent = rows.length ? '' : kind === 'location' && people.length ? 'None of these people have a location recorded.' : 'No one matches these filters.';
    return rows;
  }

  // Sentences with the figures in bold: say`${n} people` puts n in <strong>.
  // A value inside an array is left plain: say`${n} ${['people']}`.
  const say = (words, ...values) => words.flatMap((w, i) => [w, i >= values.length ? null : Array.isArray(values[i]) ? values[i] : h('strong', {}, String(values[i]))]);
  const folk = (n) => [n === 1 ? 'person' : 'people'];

  const colour = (value, words) => h('strong', { class: 't-' + value }, words);
  const both = (names) => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const seeAll = (people, title) => people.length > 0 && h('button', { type: 'button', class: 'plain', onclick: () => showPeople(people, title) }, people.length === 1 ? 'Meet them' : `See all ${fmt(people.length)}`);
  function genders(people) {
    const counts = new Map(tally(people, 'gender')), men = counts.get('Male') || 0, women = counts.get('Female') || 0, rest = people.length - men - women;
    return h('p', {}, colour('Male', `${pct(men, people.length)} male`), ', ', colour('Female', `${pct(women, people.length)} female`), rest ? `, and ${pct(rest, people.length)} randomised or unknown.` : '.');
  }

  // Pan and zoom by dragging, wheel, pinch and buttons, for the map and the chart.
  function gestures(target, { pan, zoom, tap, hover }) {
    const points = new Map();
    let moved = 0;
    const at = (e) => { const r = target.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    // The plain wheel scrolls the page; with Ctrl or Cmd (or a trackpad pinch) it zooms.
    target.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), ...at(e)); }, { passive: false });
    target.addEventListener('dblclick', (e) => zoom(1.7, ...at(e)));
    target.addEventListener('pointerdown', (e) => { if (!points.size) moved = 0; points.set(e.pointerId, at(e)); });
    addEventListener('pointermove', (e) => {
      const now = at(e), was = points.get(e.pointerId);
      if (!was) { if (hover && e.target === target) hover(...now, e); return; }
      const [x, y] = now;
      if (points.size === 1) {
        moved += Math.abs(x - was[0]) + Math.abs(y - was[1]);
        if (moved > 5) pan(x - was[0], y - was[1]);
      } else {
        moved = 99;
        const [, other] = [...points].find(([id]) => id !== e.pointerId);
        const gap = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
        zoom(gap(now) / gap(was), (x + other[0]) / 2, (y + other[1]) / 2);
      }
      points.set(e.pointerId, now);
    });
    const up = (e) => { if (points.delete(e.pointerId) && e.type === 'pointerup' && moved <= 5 && tap) tap(...at(e)); };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    // A drag that ends on a place shouldn't also choose it.
    target.addEventListener('click', (e) => { if (moved > 5) e.stopPropagation(); moved = 0; }, true);
    if (hover) target.addEventListener('pointerleave', () => hover(null));
  }

  // ---- Map ----------------------------------------------------------------
  const PLACES = Object.entries(DATA.points).map(([name, [x, y, type]]) => ({ name, x, y, type }));
  const KEEP = 'M-7 5V-5H-4.500V-3H-1.500V-7H1.500V-3H4.500V-5H7V5H2V1.500Q0-1-2 1.500V5Z'.replace(/\.500/g, '.5'), HOUSE = 'M-4 3.500V-.5L0-4.500L4-.5V3.500Z'.replace(/\.500/g, '.5');
  const mapSvg = h('svg', { viewBox: '0 0 696 522', preserveAspectRatio: 'xMidYMid slice', role: 'group', 'aria-label': 'Map of Skyrim with 16 places to choose' });
  const world = h('g', {});
  world.innerHTML = window.drawSkyrimMap(PLACES); // our own fixed drawing: nothing from the data's text goes in
  mapSvg.append(world);
  for (const p of PLACES) {
    p.halo = h('circle', { class: 'halo', r: 5 });
    p.inner = h('g', {}, h('circle', { class: 'hit', r: 15 }), p.halo, h('path', { class: 'icon', d: p.type === 'City' ? KEEP : HOUSE }), h('text', { y: p.type === 'City' ? 19 : 14 }, p.name));
    p.node = h('g', { class: `place place--${p.type.toLowerCase()}`, transform: `translate(${p.x} ${p.y})`, role: 'button', tabindex: 0, onclick: (e) => choose('location', p.name, e), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose('location', p.name, e); } } }, p.inner);
    tipOn(p.node, () => groupTip(p.name, p.people, p.of, state.split.location));
    world.append(p.node);
  }
  $('map-stage').prepend(mapSvg);
  const camera = { k: 1, x: 0, y: 0 };
  function moveCamera() {
    camera.k = Math.min(6, Math.max(1, camera.k));
    camera.x = Math.min(0, Math.max(696 * (1 - camera.k), camera.x));
    camera.y = Math.min(0, Math.max(522 * (1 - camera.k), camera.y));
    world.setAttribute('transform', `translate(${camera.x} ${camera.y}) scale(${camera.k})`);
    // The smaller the map, the bigger its names are drawn, and on a phone the towns' wait until there is room for them.
    const grow = Math.min(1.9, Math.max(1, 1.08 / ((mapSvg.clientWidth || 696) / 696)));
    PLACES.forEach((p) => p.inner.setAttribute('transform', `scale(${camera.k ** -.6 * grow})`));
    $('map-stage').classList.toggle('crowded', grow > 1.6 && camera.k < 1.9);
    $('map-stage').classList.toggle('zoomed', camera.k > 1.01);
  }
  const mapPoint = (x, y) => { const r = mapSvg.getBoundingClientRect(), s = Math.max(r.width / 696, r.height / 522); return [(x - r.width / 2) / s + 348, (y - r.height / 2) / s + 261, s]; };
  function zoomMap(factor, px, py) {
    const [x, y] = mapPoint(px, py), k = Math.min(6, Math.max(1, camera.k * factor));
    camera.x = x - (x - camera.x) * k / camera.k; camera.y = y - (y - camera.y) * k / camera.k; camera.k = k;
    moveCamera();
  }
  gestures(mapSvg, { zoom: zoomMap, pan: (dx, dy) => { const s = mapPoint(0, 0)[2]; camera.x += dx / s; camera.y += dy / s; moveCamera(); } });
  const buttons = (stage, zoom, reset) => $(stage).querySelectorAll('[data-zoom]').forEach((b) => { b.onclick = () => { const r = $(stage).getBoundingClientRect(); if (b.dataset.zoom === 'reset') reset(); else zoom(b.dataset.zoom === 'in' ? 1.5 : 1 / 1.5, r.width / 2, r.height / 2); }; });
  buttons('map-stage', zoomMap, () => { Object.assign(camera, { k: 1, x: 0, y: 0 }); moveCamera(); });
  moveCamera();

  function drawMap() {
    const people = matching('location'), picked = chosen('location').filter((v) => v !== NOWHERE), at = new Map();
    for (const p of people) (at.get(p.location) || at.set(p.location, []).get(p.location)).push(p);
    for (const p of PLACES) {
      p.people = at.get(p.name) || []; p.of = people.length;
      const n = p.people.length, on = picked.includes(p.name);
      p.halo.setAttribute('r', n ? 5 + Math.sqrt(n) * 1.9 : 0);
      p.node.classList.toggle('on', on);
      p.node.classList.toggle('none', !n);
      p.node.setAttribute('aria-label', `${p.name}, ${p.type.toLowerCase()}: ${many(n, 'person', 'people')}`);
      p.node.setAttribute('aria-pressed', String(on));
    }
    drawList($('map-list'), 'location', people);

    const ranked = tally(people, 'location').filter(([v]) => v !== NOWHERE), housed = ranked.reduce((sum, [, n]) => sum + n, 0);
    const tied = ranked.filter(([, n]) => n === ranked[0][1]).length, subject = picked.length ? picked : tied === 1 ? [ranked[0][0]] : [];
    const group = people.filter((p) => subject.includes(p.location));
    refill($('map-words'),
      !ranked.length ? null
        : picked.length ? h('p', {}, say`${both(picked)} ${[picked.length > 1 ? 'have' : 'has']} ${fmt(group.length)} ${folk(group.length)} on record.`)
        : tied === 1 ? h('p', {}, say`${subject[0]} has the most people on record, with ${fmt(ranked[0][1])}.`)
        : h('p', {}, say`${fmt(tied)} places tie for the most people, with ${fmt(ranked[0][1])} each.`),
      group.length > 0 && genders(group),
      h('p', {}, say`${fmt(housed)} of ${[people === PEOPLE ? fmt(TOTAL) : `the ${fmt(people.length)} who match`]} (${pct(housed, people.length)}) ${[housed === 1 ? 'has' : 'have']} a location recorded.`),
      seeAll(group, both(subject)),
      h('button', { type: 'button', class: 'link', 'data-key': 'map', onclick: showMap }, 'View a map of the key locations'));

    const races = tally(group, 'race').slice(0, 3);
    refill($('place-words'),
      !ranked.length ? h('p', {}, 'No one who matches your filters has a location recorded.')
        : !group.length && !picked.length ? h('p', {}, say`${fmt(tied)} places tie for the most people, with ${fmt(ranked[0][1])} each.`)
        : [h('h3', { class: 'place-name' }, both(subject)),
          h('p', {}, say`${fmt(group.length)} ${folk(group.length)}${[picked.length ? '.' : ', the most of any place.']}`),
          group.length > 0 && [genders(group),
            h('p', {}, colour('Aggressive', `${pct(group.filter(isFierce).length, group.length)} aggressive`), ' or worse.'),
            h('h3', {}, races.length > 1 ? 'Most common races' : 'Race'),
            h('ul', { class: 'company' }, races.map(([v, n]) => h('li', {}, h('span', {}, v), h('span', {}, pct(n, group.length)), h('i', { style: `width:${n / group.length * 100}%` }))))]],
      h('div', { class: 'acts' }, seeAll(group, both(subject)), picked.length > 0 && h('button', { type: 'button', class: 'plain', 'data-key': 'charts', onclick: leaveMap }, 'Show in the charts')),
      h('p', { class: 'aside' }, 'The data gives a map position for 16 places. The rest are only in the Location chart.'));
  }

  // ---- Races --------------------------------------------------------------
  function drawRaces() {
    const people = matching('race'), picked = chosen('race'), rows = drawList($('races-list'), 'race', people);
    if (!rows.length) return fill($('races-words'), h('p', {}, 'No one matches these filters.'));
    const ranked = tally(people, 'race'), subject = picked.length ? picked : [ranked[0][0]], group = people.filter((p) => subject.includes(p.race));
    const tied = !picked.length && ranked.length > 1 && ranked[1][1] === ranked[0][1];
    // "Randomised" isn't a race, and a share of a handful of people says little.
    const fierce = rows.filter((r) => r.name !== 'Randomised' && r.people.length >= 20).map((r) => [r.name, r.people.filter(isFierce).length / r.people.length]).sort((a, b) => b[1] - a[1]);
    refill($('races-words'),
      picked.length ? h('p', {}, say`${both(picked)}: ${fmt(group.length)} ${folk(group.length)}, ${pct(group.length, people.length)} of ${[people === PEOPLE ? 'the census' : 'those who match']}.`)
        : tied ? h('p', {}, say`${ranked[0][0]} and ${ranked[1][0]} are among the most common, with ${fmt(ranked[0][1])} each.`)
        : h('p', {}, say`${subject[0]} is the most common race, with ${fmt(group.length)} ${folk(group.length)}: ${pct(group.length, people.length)} of ${[people === PEOPLE ? 'everyone surveyed' : 'those who match']}.`),
      group.length > 0 && !tied && genders(group),
      group.length > 0 && !tied && h('p', {}, colour('Aggressive', `${pct(group.filter(isFierce).length, group.length)} aggressive`), ' or worse.'),
      !picked.length && fierce.length > 2 && fierce[1][1] > 0 && h('p', {}, say`Of races with 20 or more people, ${fierce[0][0]} has the highest share aggressive or worse (${pct(fierce[0][1], 1)}), then ${fierce[1][0]} (${pct(fierce[1][1], 1)}).`),
      h('p', { class: 'aside' }, 'Unknown means no aggression was recorded, not that they’re friendly.'),
      !tied && seeAll(group, both(subject)));
  }

  // ---- Skills -------------------------------------------------------------
  // Each constellation is a simple picture of its skill, on a 100 by 100 grid: stars, then the lines between them.
  const ring = (n) => Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);
  const SIGNS = {
    Archery: [[[30, 8], [56, 24], [66, 50], [56, 76], [30, 92], [10, 50], [94, 50]], [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [4, 5], [5, 6]]],
    Block: [[[20, 15], [50, 8], [80, 15], [78, 55], [50, 92], [22, 55], [50, 45]], [...ring(6), [1, 6], [6, 4]]],
    'Heavy Armor': [[[15, 20], [38, 12], [50, 26], [62, 12], [85, 20], [76, 48], [70, 90], [30, 90], [24, 48]], ring(9)],
    'One-Handed': [[[50, 5], [58, 20], [56, 64], [44, 64], [42, 20], [24, 66], [76, 66], [50, 94]], [[0, 1], [1, 2], [0, 4], [4, 3], [5, 3], [3, 2], [2, 6], [3, 7], [2, 7]]],
    Smithing: [[[8, 30], [32, 26], [88, 26], [72, 46], [60, 50], [64, 74], [80, 86], [26, 86], [42, 74], [42, 50], [30, 44]], ring(11)],
    'Two-Handed': [[[50, 6], [50, 94], [50, 22], [50, 48], [20, 12], [12, 35], [20, 58], [80, 12], [88, 35], [80, 58]], [[0, 2], [2, 3], [3, 1], [2, 4], [4, 5], [5, 6], [6, 3], [2, 7], [7, 8], [8, 9], [9, 3]]],
    Alteration: [[[22, 10], [78, 10], [50, 50], [78, 90], [22, 90], [50, 74]], [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4], [2, 5]]],
    Conjuration: [[[50, 8], [86, 30], [86, 70], [50, 92], [14, 70], [14, 30], [50, 50]], [...ring(6), [0, 6], [2, 6], [4, 6]]],
    Destruction: [[[50, 6], [66, 34], [80, 58], [68, 86], [50, 94], [32, 86], [20, 58], [38, 42], [50, 62]], [...ring(8), [8, 4]]],
    Enchanting: [[[28, 18], [72, 18], [92, 42], [50, 92], [8, 42], [36, 42], [64, 42]], [...ring(5), [4, 5], [5, 6], [6, 2], [5, 3], [6, 3], [0, 5], [1, 6]]],
    Illusion: [[[6, 50], [30, 26], [70, 26], [94, 50], [70, 74], [30, 74], [50, 40], [50, 60]], [...ring(6), [6, 7]]],
    Restoration: [[[50, 28], [70, 12], [92, 30], [84, 58], [50, 92], [16, 58], [8, 30], [30, 12]], ring(8)],
    Alchemy: [[[40, 8], [60, 8], [58, 36], [84, 78], [74, 92], [26, 92], [16, 78], [42, 36], [28, 66], [72, 66]], [...ring(8), [8, 9]]],
    'Light Armor': [[[34, 8], [62, 8], [60, 52], [88, 70], [90, 88], [30, 88], [32, 50]], [...ring(7), [6, 2]]],
    Lockpicking: [[[28, 18], [46, 34], [36, 56], [14, 52], [10, 30], [88, 82], [74, 68], [86, 56]], [...ring(5), [1, 6], [6, 5], [6, 7]]],
    Pickpocket: [[[36, 10], [64, 10], [56, 28], [84, 62], [72, 90], [28, 90], [16, 62], [44, 28]], [...ring(8), [7, 2]]],
    Sneak: [[[62, 8], [30, 22], [16, 50], [30, 78], [62, 92], [44, 70], [38, 50], [44, 30]], ring(8)],
    Speech: [[[10, 16], [90, 16], [90, 64], [48, 64], [26, 90], [28, 64], [10, 64], [32, 40], [50, 40], [68, 40]], ring(7)],
  };
  const tiles = {};
  for (const name of DATA.skills) {
    const [stars, lines] = SIGNS[name], t = tiles[name] = { n: h('small', {}), split: h('span', { class: 'split' }), people: [] };
    t.box = h('button', { type: 'button', class: 'tile', onclick: (e) => choose('skill', name, e) },
      h('svg', { viewBox: '-4 -4 108 108', 'aria-hidden': 'true' }, h('path', { d: lines.map(([a, b]) => `M${stars[a]}L${stars[b]}`).join('') }), stars.map(([cx, cy]) => h('circle', { cx, cy, r: 3.4 }))),
      h('b', {}, name), t.n, t.split);
    tipOn(t.box, () => groupTip(name, t.people, t.of, state.split.skill === 'none' ? 'gender' : state.split.skill));
    $('tree').append(t.box);
  }
  const skillSplit = menu([['none', 'Count only'], ['gender', 'Gender'], ['aggression', 'Aggression']], (v) => { state.split.skill = v; drawSkills(); });
  skillSplit.setAttribute('aria-labelledby', 'skills-choose-split');
  addOptions('skills', 'Choose split', skillSplit);

  // A squarified treemap: fills the space row by row, keeping each box as near to square as it can.
  function pack(items, W, H) {
    const scale = W * H / items.reduce((sum, i) => sum + i.n, 0), todo = items.map((i) => ({ name: i.name, area: i.n * scale })), out = [];
    const total = (row) => row.reduce((sum, r) => sum + r.area, 0);
    let x = 0, y = 0, w = W, h = H;
    while (todo.length) {
      const side = Math.min(w, h);
      let row = [], worst = Infinity;
      while (todo.length) {
        const next = [...row, todo[0]], sum = total(next), shape = Math.max(...next.map((r) => Math.max(side * side * r.area / (sum * sum), sum * sum / (side * side * r.area))));
        if (shape > worst) break;
        row = next; worst = shape; todo.shift();
      }
      const thick = total(row) / side;
      let along = 0;
      for (const r of row) { const long = r.area / thick; out.push(w >= h ? { name: r.name, x, y: y + along, w: thick, h: long } : { name: r.name, x: x + along, y, w: long, h: thick }); along += long; }
      if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    }
    return out;
  }

  function drawSkills() {
    if (!$('tree').clientWidth) return; // hidden behind the information
    const people = matching('skill'), ranked = tally(people, 'skill'), counts = new Map(ranked), picked = chosen('skill'), split = state.split.skill;
    const skilled = people.filter((p) => p.skill.length).length, tree = $('tree');
    const spots = new Map(pack(ranked.map(([name, n]) => ({ name, n })), tree.clientWidth, tree.clientHeight).map((s) => [s.name, s])), tiny = [];
    refill($('skills-key'), split !== 'none' && legend(split));
    tree.classList.toggle('picked', picked.length > 0);
    for (const [name, t] of Object.entries(tiles)) {
      const spot = spots.get(name);
      t.box.hidden = !spot;
      t.people = people.filter((p) => p.skill.includes(name)); t.of = skilled;
      if (!spot) continue;
      Object.assign(t.box.style, { left: spot.x + 'px', top: spot.y + 'px', width: spot.w + 'px', height: spot.h + 'px' });
      t.n.textContent = fmt(counts.get(name));
      // The name at full size if it fits, or smaller, or not at all.
      const fits = (size) => {
        pen.font = `600 ${size}px Cinzel, serif`;
        const wide = (words) => pen.measureText(words).width + 22, lines = wide(name) > spot.w ? 2 : 1;
        return Math.max(...name.split(/[ -]/).map(wide)) <= spot.w && spot.h > lines * size * 1.2 + 32;
      };
      const room = fits(16.5), snug = !room && fits(13);
      t.box.classList.toggle('snug', snug);
      t.box.classList.toggle('small', !room && !snug);
      t.box.classList.toggle('roomy', room && spot.w > 120 && spot.h > 96);
      if (!room && !snug) tiny.push(name);
      if (split === 'none') t.split.replaceChildren();
      else { if (t.split.firstChild?.dataset.kind !== split) fill(t.split, mix(split)); setMix(t.split.firstChild, t.people); }
      t.box.setAttribute('aria-pressed', String(picked.includes(name)));
      t.box.setAttribute('aria-label', `${name}: ${many(counts.get(name), 'person', 'people')}${split === 'none' ? '' : '. ' + mixWords(t.people, split).map((m) => m.join(' ')).join(', ')}`);
    }
    refill($('tree-tiny'), tiny.length > 0 && ['Too small to label: ', tiny.sort((a, b) => counts.get(b) - counts.get(a)).map((name, i) => [i > 0 && ', ', h('button', { type: 'button', class: 'link', 'data-key': name, onclick: (e) => choose('skill', name, e) }, `${name} ${fmt(counts.get(name))}`)])], !ranked.length && 'No one here has a skill listed.');

    const box = $('skills-words');
    if (!ranked.length) return fill(box);
    const group = people.filter((p) => picked.some((v) => p.skill.includes(v)));
    if (picked.length) {
      const company = tally(group, 'skill').filter(([v]) => !picked.includes(v)).slice(0, 6);
      return refill(box,
        h('p', {}, say`${fmt(group.length)} of the ${fmt(skilled)} ${folk(skilled)} with a skill listed ${[group.length === 1 ? 'has' : 'have']} ${picked.length > 2 ? both(picked).replace(/ and ([^,]*)$/, ' or $1') : picked.join(' or ')}.`),
        group.length > 0 && genders(group),
        company.length > 0 && [h('h3', {}, 'Most often alongside'), h('ul', { class: 'company' }, company.map(([v, n]) => h('li', {}, h('span', {}, v), h('span', {}, pct(n, group.length)), h('i', { style: `width:${n / group.length * 100}%` }))))],
        seeAll(group, both(picked)));
    }
    const last = ranked[ranked.length - 1], absent = DATA.skills.length - ranked.length;
    refill(box,
      h('p', {}, say`${ranked[0][0]} is the skill listed most, for ${fmt(ranked[0][1])} of the ${fmt(skilled)} ${folk(skilled)} with any listed.`),
      h('p', {}, absent ? say`${fmt(absent)} of the ${[DATA.skills.length]} skills ${[absent === 1 ? 'isn’t' : 'aren’t']} listed for anyone here.` : say`${last[0]} comes last, with ${fmt(last[1])}.`),
      h('p', { class: 'aside' }, 'Choose a skill to see which others go with it. Most people have several.'));
  }

  // ---- Stats --------------------------------------------------------------
  const canvas = $('scatter'), pen = canvas.getContext('2d');
  const PAD = { left: 62, right: 14, top: 54, bottom: 48 };
  const COLOURS = { both: '#f0347c', x: '#df65b0', y: '#d4b9da', neither: '#8b9398', all: '#b9c0c4' };
  const chart = { dots: [], trend: null, zoom: null, full: [1, 1], hover: null };
  const redraw = () => { chart.zoom = null; drawStats(); };
  const axis = (a) => { const select = menu(Object.entries(STATS), (v) => { state[a] = v; redraw(); }); select.value = state[a]; return field(`${a.toUpperCase()}-Axis`, select); };
  const tick = (setting, words) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state[setting], onchange: (e) => { state[setting] = e.target.checked; redraw(); } }), words);
  addOptions('stats', 'Configure chart', axis('y'), axis('x'), tick('noGiants', 'Exclude high values (10,000 and over)'), tick('spread', 'Spread out low values'));

  // The key in the information, in the same colours and textures as the charts.
  const keyList = (title, rows) => h('div', {}, h('h3', {}, title), h('ul', {}, rows.map(([words, props]) => h('li', {}, words, h('i', props)))));
  fill($('keys'),
    keyList('Gender', VALUES.gender.map((v) => [v, { class: keyClass(v) }])),
    keyList('Aggression', VALUES.aggression.map((v) => [v, { class: keyClass(v) }])),
    keyList('Stats, against the person chosen', [['both', 'Both as high or higher'], ['x', 'Only X as high or higher'], ['y', 'Only Y as high or higher'], ['neither', 'Both lower']].map(([k, words]) => [words, { class: 'dot', style: `background:${COLOURS[k]}` }])));

  // Positions are worked out on the stretched scale, then the zoom window [x0, x1, y0, y1] is laid over that.
  const bend = (v) => state.spread ? Math.sqrt(v) : v, unbend = (v) => state.spread ? v * v : v;
  const area = () => ({ w: canvas.clientWidth - PAD.left - PAD.right, h: canvas.clientHeight - PAD.top - PAD.bottom });
  const view = () => chart.zoom || [0, bend(chart.full[0]), 0, bend(chart.full[1])];
  const toX = (v) => { const [a, b] = view(); return PAD.left + (bend(v) - a) / (b - a) * area().w; };
  const toY = (v) => { const [, , a, b] = view(); return PAD.top + area().h - (bend(v) - a) / (b - a) * area().h; };

  const quadrant = (p, me) => { const x = p[state.x] >= me[state.x], y = p[state.y] >= me[state.y]; return x && y ? 'both' : x ? 'x' : y ? 'y' : 'neither'; };
  const plotted = () => shown.filter((p) => p[state.x] !== null && p[state.y] !== null && !(state.noGiants && Math.max(p.level || 0, p.health || 0, p.magicka || 0, p.stamina || 0) >= 10000 && (p[state.x] >= 10000 || p[state.y] >= 10000)));

  function drawStats() {
    const people = plotted(), me = state.person && state.person[state.x] !== null && state.person[state.y] !== null ? state.person : null;
    // People with exactly the same two values share one dot, sized by how many they are.
    const at = new Map();
    for (const p of people) { const key = p[state.x] + '|' + p[state.y]; (at.get(key) || at.set(key, { x: p[state.x], y: p[state.y], people: [] }).get(key)).people.push(p); }
    chart.dots = [...at.values()].sort((a, b) => b.people.length - a.people.length);
    chart.dots.forEach((d) => { d.r = 3 + Math.sqrt(d.people.length) * 1.15; d.kind = me ? quadrant(d.people[0], me) : 'all'; });
    chart.full = ['x', 'y'].map((a) => Math.max(10, me ? me[state[a]] : 0, ...people.map((p) => p[state[a]])) * 1.05);
    chart.trend = fit(people);
    paint();

    const [X, Y] = [STATS[state.x], STATS[state.y]], [x, y] = [X.toLowerCase(), Y.toLowerCase()], blank = shown.length - shown.filter((p) => p[state.x] !== null && p[state.y] !== null).length;
    canvas.setAttribute('aria-label', `Scatter chart of ${y} against ${x} for ${many(people.length, 'person', 'people')}. Use “Find a person” for the same figures as a table.`);
    const others = people.filter((p) => p !== me), count = { both: 0, x: 0, y: 0, neither: 0 };
    if (me) others.forEach((p) => count[quadrant(p, me)]++);
    const words = state.x === state.y ? { both: 'As high or higher', neither: 'Lower' } : { both: 'Both as high or higher', y: `Only ${y} as high or higher`, x: `Only ${x} as high or higher`, neither: 'Both lower' };
    const r = chart.trend ? chart.trend.r : 0;
    refill($('stats-words'),
      !people.length ? h('p', {}, 'No one to plot with these filters.')
        : state.x !== state.y && people.length > 20 && h('p', {}, r > .7 ? say`As ${x} rises, ${y} rises closely with it.` : r > .3 ? say`As ${x} rises, ${y} broadly follows.` : say`There’s little link here between ${x} and ${y}.`),
      me ? [h('p', {}, h('button', { type: 'button', class: 'link me', 'data-key': 'me', onclick: () => showSheet(me) }, me.name), h('br'), `${X} ${fmt(me[state.x])}, ${y} ${fmt(me[state.y])}`),
        others.length > 0 && [h('h3', {}, `Against ${many(others.length, 'other', 'others')} on the chart`),
          h('div', { class: 'quads' }, Object.entries(words).map(([k, t]) => h('div', { style: `--c:${COLOURS[k]};flex:${Math.max(count[k] / others.length, .0001)} 0 auto` }, h('strong', {}, (count[k] / others.length * 100).toFixed(1) + '%'), h('span', {}, t))))]]
        : h('p', {}, 'Choose a dot to compare that person with everyone else.'),
      blank > 0 && h('p', { class: 'aside' }, `${fmt(blank)} ${blank === 1 ? 'person has' : 'people have'} no figure for one or both, often because the game randomises it.`),
      h('div', { class: 'acts' }, people.length > 0 && h('button', { type: 'button', class: 'plain', 'data-key': 'list', onclick: () => showPeople(people, 'People on the chart') }, me ? 'Compare someone else' : 'Choose from a list')));
  }

  // The straight line that best fits the dots, and how closely they follow it.
  function fit(people) {
    const n = people.length, mean = (s) => people.reduce((sum, p) => sum + p[s], 0) / n;
    if (n < 21 || state.x === state.y) return null;
    const mx = mean(state.x), my = mean(state.y);
    let xy = 0, xx = 0, yy = 0;
    for (const p of people) { const a = p[state.x] - mx, b = p[state.y] - my; xy += a * b; xx += a * a; yy += b * b; }
    return xx && yy ? { slope: xy / xx, start: my - xy / xx * mx, r: xy / Math.sqrt(xx * yy) } : null;
  }

  const TIDY = [0, ...[1, 10, 100, 1000, 10000].flatMap((t) => [1, 2, 3, 4, 5, 6, 8].map((n) => n * t))].concat(150, 1500).sort((a, b) => a - b);
  function ticks(from, to) {
    const count = 6, out = [];
    if (state.spread) {
      // Tidy numbers, keeping only those with room between them on the stretched scale.
      let last = -Infinity;
      for (const v of TIDY) if (bend(v) >= from && bend(v) <= to && bend(v) - last >= (to - from) / 9) { out.push(v); last = bend(v); }
    }
    if (out.length < 4) {
      out.length = 0;
      const low = unbend(from), high = unbend(to), raw = (high - low) / count, ten = 10 ** Math.floor(Math.log10(raw)), step = ten * [1, 2, 5, 10].find((m) => m * ten >= raw);
      for (let v = Math.ceil(low / step) * step; v <= high; v += step) out.push(v);
    }
    return [...new Set(out)].filter((v) => bend(v) >= from - 1e-6 && bend(v) <= to + 1e-6);
  }

  function paint() {
    const ratio = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = W * ratio; canvas.height = H * ratio;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { w, h: height } = area(), [x0, x1, y0, y1] = view(), base = PAD.top + height;
    pen.font = '15px Vollkorn, Georgia, serif'; pen.lineWidth = 1;
    for (const v of ticks(x0, x1)) { const x = toX(v); pen.strokeStyle = '#ffffff14'; pen.beginPath(); pen.moveTo(x, PAD.top); pen.lineTo(x, base); pen.stroke(); pen.fillStyle = '#b4b7ba'; pen.textAlign = 'center'; pen.fillText(fmt(+v.toFixed(1)), x, base + 18); }
    for (const v of ticks(y0, y1)) { const y = toY(v); pen.strokeStyle = '#ffffff14'; pen.beginPath(); pen.moveTo(PAD.left, y); pen.lineTo(PAD.left + w, y); pen.stroke(); pen.fillStyle = '#b4b7ba'; pen.textAlign = 'right'; pen.fillText(fmt(+v.toFixed(1)), PAD.left - 8, y + 5); }
    pen.fillStyle = '#eef0f1'; pen.font = '600 14px Cinzel, serif'; pen.textAlign = 'center';
    pen.fillText(STATS[state.x], PAD.left + w / 2, H - 8);
    pen.save(); pen.translate(15, PAD.top + height / 2); pen.rotate(-Math.PI / 2); pen.fillText(STATS[state.y], 0, 0); pen.restore();

    pen.save(); pen.beginPath(); pen.rect(PAD.left - 6, PAD.top - 6, w + 12, height + 12); pen.clip();
    for (const d of chart.dots) {
      pen.beginPath(); pen.arc(toX(d.x), toY(d.y), d.r, 0, 7);
      pen.globalAlpha = .72; pen.fillStyle = COLOURS[d.kind]; pen.fill();
      pen.globalAlpha = 1; pen.strokeStyle = '#0b0f12'; pen.stroke();
    }
    if (chart.trend) {
      const { slope, start } = chart.trend, low = unbend(x0), high = unbend(x1);
      pen.strokeStyle = '#9aa2a7'; pen.lineWidth = 1.5; pen.setLineDash([5, 5]); pen.beginPath();
      for (let i = 0; i <= 60; i++) { const v = low + (high - low) * i / 60, at = start + slope * v; if (at >= 0) pen.lineTo(toX(v), toY(at)); }
      pen.stroke(); pen.setLineDash([]);
    }
    const me = state.person;
    if (me && me[state.x] !== null && me[state.y] !== null) {
      const x = toX(me[state.x]), y = toY(me[state.y]);
      pen.strokeStyle = '#eef0f1'; pen.lineWidth = 1.5;
      pen.beginPath(); pen.moveTo(x, PAD.top); pen.lineTo(x, base); pen.moveTo(PAD.left, y); pen.lineTo(PAD.left + w, y); pen.stroke();
      pen.fillStyle = '#fff'; pen.strokeStyle = '#0b0f12'; pen.lineWidth = 2.5;
      pen.beginPath(); pen.moveTo(x, y - 11); pen.lineTo(x + 9, y); pen.lineTo(x, y + 11); pen.lineTo(x - 9, y); pen.closePath(); pen.fill(); pen.stroke();
    }
    if (chart.hover) { pen.strokeStyle = '#fff'; pen.lineWidth = 2; pen.beginPath(); pen.arc(toX(chart.hover.x), toY(chart.hover.y), chart.hover.r + 3, 0, 7); pen.stroke(); }
    pen.restore();
    $('stats-stage').classList.toggle('zoomed', !!chart.zoom);
  }

  function dotAt(x, y) {
    let best = null, nearest = 16;
    for (const d of chart.dots) { const gap = Math.hypot(toX(d.x) - x, toY(d.y) - y) - d.r * .6; if (gap < nearest) { nearest = gap; best = d; } }
    return best;
  }
  function hoverDot(x, y, e) {
    const dot = x === null ? null : dotAt(x, y);
    if (dot !== chart.hover) { chart.hover = dot; paint(); }
    if (!dot) return hideTip();
    const names = [...new Set(dot.people.map((p) => p.name))];
    showTip(e.clientX, e.clientY, h('strong', {}, names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '')), h('br'), `${dot.people.length > 1 ? fmt(dot.people.length) + ' people: ' : ''}${STATS[state.x].toLowerCase()} ${fmt(dot.x)}, ${STATS[state.y].toLowerCase()} ${fmt(dot.y)}`);
  }
  function zoomChart(factor, px, py) {
    const [x0, x1, y0, y1] = view(), { w, h: height } = area(), full = [bend(chart.full[0]), bend(chart.full[1])];
    const fx = Math.min(1, Math.max(0, (px - PAD.left) / w)), fy = Math.min(1, Math.max(0, 1 - (py - PAD.top) / height));
    const scale = Math.max(1 / factor, .03 * full[0] / (x1 - x0)), nw = Math.min((x1 - x0) * scale, full[0]), nh = Math.min((y1 - y0) * scale, full[1]);
    setZoom(x0 + (x1 - x0 - nw) * fx, nw, y0 + (y1 - y0 - nh) * fy, nh);
  }
  function setZoom(x, nw, y, nh) {
    const full = [bend(chart.full[0]), bend(chart.full[1])];
    x = Math.min(Math.max(0, x), full[0] - nw); y = Math.min(Math.max(0, y), full[1] - nh);
    chart.zoom = nw > full[0] * .995 && nh > full[1] * .995 ? null : [x, x + nw, y, y + nh];
    hideTip(); chart.hover = null;
    paint();
  }
  gestures(canvas, {
    zoom: zoomChart, hover: hoverDot,
    pan: (dx, dy) => { if (!chart.zoom) return; const [x0, x1, y0, y1] = chart.zoom, { w, h: height } = area(); setZoom(x0 - dx / w * (x1 - x0), x1 - x0, y0 + dy / height * (y1 - y0), y1 - y0); },
    tap: (x, y) => {
      const dot = dotAt(x, y);
      if (!dot) return;
      if (dot.people.length === 1) { state.person = dot.people[0]; chime(1); drawStats(); } else showPeople(dot.people, `${dot.people.length} people on this dot`);
    },
  });
  buttons('stats-stage', zoomChart, () => { chart.zoom = null; paint(); });

  // ---- Drawing everything --------------------------------------------------
  function draw() { hideTip(); drawFilters(); drawMap(); drawRaces(); drawSkills(); drawStats(); }
  // Opening a panel or the chat changes the charts' widths without changing the window's.
  let resizing, sizes = '';
  const resized = new ResizeObserver(() => {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => {
      drawScene();
      document.body.style.setProperty('--bar', $('bar').offsetHeight + 'px');
      const now = [$('tree'), canvas, $('map-stage')].map((n) => n.clientWidth).join();
      if (now === sizes) return;
      sizes = now; moveCamera(); paint(); drawSkills();
    });
  });
  for (const id of ['page', 'bar', 'tree', 'scatter', 'map-stage']) resized.observe($(id));

  let bannerTimer;
  function banner(words, under) {
    const box = $('banner');
    box.classList.remove('show');
    fill(box, words, h('small', {}, under));
    void box.offsetWidth; // restarts the animation
    box.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => box.classList.remove('show'), calm.matches ? 1600 : 2800);
  }

  // ---- Sound: a few quiet notes, off until asked for -----------------------
  let audio = null;
  $('sound').onclick = () => {
    const on = $('sound').getAttribute('aria-pressed') !== 'true';
    $('sound').setAttribute('aria-pressed', String(on));
    if (on) { audio = audio || new AudioContext(); audio.resume(); chime(1); } else if (audio) audio.suspend();
  };
  function chime(kind) {
    if (!audio || $('sound').getAttribute('aria-pressed') !== 'true') return;
    const notes = kind === 1 ? [220, 329.6, 440] : kind === -1 ? [146.8, 110] : [110, 164.8];
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .07;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 1.1);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 1.2);
    });
  }

  // ---- Scenery ------------------------------------------------------------
  function drawScene() {
    const scene = $('scene'), W = scene.clientWidth, H = scene.clientHeight, c = scene.getContext('2d');
    if (scene.width === W && scene.height === H) return;
    scene.width = W; scene.height = H;
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#060a10'); sky.addColorStop(.55, '#13222b'); sky.addColorStop(1, '#27404a');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 5200; i++) { c.fillStyle = `rgba(255,255,255,${.15 + random() * .7})`; const s = random() * 1.6; c.fillRect(random() * W, random() * H * .7, s, s); }
    // Ridges from far to near, each split until it is craggy, with snow on the sides that catch the light.
    [['#2b434f', .56, .34, 5], ['#1a2b34', .70, .24, 7], ['#0c161b', .87, .13, 6]].forEach(([colour, level, height, peaks], layer) => {
      // Alternate peaks and valleys, then roughen the slopes between them.
      let line = Array.from({ length: peaks * 2 + 1 }, (_, i) => [(i + (random() - .5) * .5) / (peaks * 2), i % 2 ? .55 + random() * .45 : random() * .22]);
      line[0][0] = -.02; line[peaks * 2][0] = 1.02;
      if (!layer) line[5] = [.5, 1.1];
      const at = ([x, y]) => [x * W, H * level - y * H * height];
      const crag = (points, rough, rounds) => { for (let r = 0; r < rounds; r++, rough *= .5) points = points.flatMap((p, i) => i === points.length - 1 ? [p] : [p, [(p[0] + points[i + 1][0]) / 2, (p[1] + points[i + 1][1]) / 2 + (random() - .5) * rough]]); return points; };
      const slopes = line.slice(1).map((p, i) => crag([line[i], p], .2, 5));
      c.fillStyle = colour; c.beginPath(); c.moveTo(-20, H); slopes.flat().forEach((p) => c.lineTo(...at(p))); c.lineTo(W + 20, H); c.fill();
      // Snow: from each peak, down the lit slope and back up in jagged steps.
      if (layer < 2) line.forEach((peak, i) => {
        if (!(i % 2) || !slopes[i]) return;
        const lit = slopes[i].filter((p) => p[1] > peak[1] * .42), end = lit[lit.length - 1];
        c.fillStyle = layer ? 'rgba(190,214,226,.17)' : 'rgba(205,226,236,.3)'; c.beginPath(); lit.forEach((p) => c.lineTo(...at(p)));
        for (let k = 1; k <= 7; k++) { const t = k / 7, drop = (k % 2 ? .2 : .04) * (1 - t); c.lineTo(...at([end[0] + (peak[0] - end[0]) * t, end[1] + (peak[1] - end[1]) * t - drop])); }
        c.fill();
      });
      const mist = c.createLinearGradient(0, H * (level - .05), 0, H * (level + .16));
      mist.addColorStop(0, 'rgba(120,160,175,0)'); mist.addColorStop(1, `rgba(120,160,175,${.2 - layer * .07})`);
      c.fillStyle = mist; c.fillRect(0, H * (level - .05), W, H);
    });
    for (let x = -10; x < W; x += 9 + random() * 16) {
      const tall = 26 + random() * 46, y = H * .97 + random() * H * .05;
      c.fillStyle = '#060b0e';
      for (let k = 0; k < 4; k++) { const half = tall * (.09 + k * .055), top = y - tall + k * tall * .2; c.beginPath(); c.moveTo(x, top); c.lineTo(x + half, top + tall * .36); c.lineTo(x - half, top + tall * .36); c.fill(); }
    }
    const shade = c.createRadialGradient(W / 2, H * .5, H * .1, W / 2, H * .5, Math.max(W, H) * .7);
    shade.addColorStop(0, 'rgba(5,9,12,.42)'); shade.addColorStop(1, 'rgba(5,9,12,.72)');
    c.fillStyle = shade; c.fillRect(0, 0, W, H);
  }

  const flakes = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .7, sway: Math.random() * 7 }));
  let lastFrame = 0;
  function snow(time) {
    if (calm.matches) return;
    requestAnimationFrame(snow);
    const step = Math.min(50, time - lastFrame);
    if (step < 24) return; // about 30 frames a second is plenty for snow
    lastFrame = time;
    const box = $('snow'), c = box.getContext('2d');
    if (scrollY > box.clientHeight) return; // the snow falls on the title only: over a chart it would look like data
    if (box.width !== box.clientWidth || box.height !== box.clientHeight) { box.width = box.clientWidth; box.height = box.clientHeight; }
    c.clearRect(0, 0, box.width, box.height);
    for (const f of flakes) {
      f.y += step * .00006 * f.z; f.x += step * .00001 + Math.sin(time / 1400 + f.sway) * .00016;
      if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
      if (f.x > 1.02) f.x = -.02;
      c.fillStyle = `rgba(235,244,248,${f.z * .65})`; c.beginPath(); c.arc(f.x * box.width, f.y * box.height, f.z * 2.1, 0, 7); c.fill();
    }
  }
  calm.addEventListener('change', () => requestAnimationFrame(snow));

  // ---- The clerk ----------------------------------------------------------
  const STARTERS = ['Who is the toughest Nord in Whiterun?', 'Which race is the most aggressive?', 'How many people can I marry?', 'Is anyone in Skyrim good at lockpicking?'];
  function offerStarters() {
    const log = document.querySelector('.site-chat__log');
    if (!log || log.querySelector('.site-chat__msg--user, .starters')) return;
    log.append(h('div', { class: 'starters' }, STARTERS.map((q) => h('button', { type: 'button', onclick: () => window.siteChat.ask(q) }, q))));
  }
  $('clerk').onclick = () => {
    if (!window.siteChat) return banner('The clerk is out', 'Please try again later');
    window.siteChat.open();
    document.body.classList.add('chatting');
    offerStarters();
  };
  document.addEventListener('site-chat:close', () => {
    document.body.classList.remove('chatting');
    if (document.activeElement.matches('body, .site-chat *')) $('clerk').focus(); // it was hidden until now, so the chat couldn't hand focus back to it
  });
  const watchLog = () => {
    const log = document.querySelector('.site-chat__log');
    if (!log) return;
    new MutationObserver(() => {
      if (log.querySelector('.site-chat__msg--user')) log.querySelector('.starters')?.remove();
      else if (window.siteChat.isOpen()) offerStarters(); // after "New chat"
    }).observe(log, { childList: true });
  };

  // Changes the clerk asks for. Anything unrecognised is ignored.
  document.addEventListener('site-chat:reply', (e) => {
    for (const action of e.detail.actions) {
      if (!action || typeof action !== 'object') continue;
      const filters = {};
      for (const kind of Object.keys(KINDS)) if (Array.isArray(action.filters?.[kind])) filters[kind] = action.filters[kind];
      const person = BY_ID.get(action.person);
      if (person) state.person = person;
      if (action.filters) setFilters(filters); else if (person) drawStats();
      if (VIEWS.includes(action.view)) showSection(action.view);
      if (person) showSheet(person, true);
    }
  });

  // ---- Start --------------------------------------------------------------
  watchLog();
  draw();
  drawScene();
  requestAnimationFrame(snow);
  document.fonts?.ready.then(() => { paint(); drawSkills(); if (VIEWS.includes(location.hash.slice(1))) $(location.hash.slice(1)).scrollIntoView(); });
})();
