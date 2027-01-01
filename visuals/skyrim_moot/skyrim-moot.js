// The Moot: every one of the 2,629 people in the Skyrim Census is a torch, and each question moves the whole crowd.
(() => {
  'use strict';

  // ---- The people ---------------------------------------------------------
  const DATA = window.CENSUS_DATA, LISTS = DATA.lists, LAND = window.SKYRIM_LAND;
  const bits = (n, names) => names.filter((_, i) => n & (1 << i));
  const PEOPLE = DATA.rows.map((r) => ({
    name: r[0], id: r[1], url: DATA.uesp + r[2], race: LISTS.race[r[3]], gender: LISTS.gender[r[4]], location: LISTS.location[r[5]], class: LISTS.class[r[6]], temper: LISTS.aggression[r[7]],
    skill: bits(r[8], DATA.skills), level: r[9], health: r[10], magicka: r[11], stamina: r[12], place: LISTS.place[r[13]], trait: bits(r[16], DATA.flags),
  }));
  const TOTAL = PEOPLE.length;

  const $ = (id) => document.getElementById(id);
  const fmt = (n) => n.toLocaleString('en-GB');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/['’\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const count = (test) => PEOPLE.filter(test).length;
  function seeded(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Builds an element. Text always goes in as text, never as HTML.
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) if (v !== undefined && v !== null && v !== false) { if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v === true ? '' : v); }
    node.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }
  function groupBy(people, kind) {
    const groups = new Map();
    for (const p of people) (groups.get(p[kind]) || groups.set(p[kind], []).get(p[kind])).push(p);
    return [...groups].map(([value, members]) => ({ value, people: members })).sort((a, b) => b.people.length - a.people.length);
  }

  // ---- Who is lit ---------------------------------------------------------
  const KINDS = { race: 'Race', gender: 'Gender', skill: 'Skill', trait: 'Known for', temper: 'Temper', class: 'Trade', location: 'Home', name: 'Name' };
  const TRAITS = { Child: 'Being a child', Vampire: 'Being a vampire', Follower: 'Following you', 'Can marry': 'Being open to marriage', Essential: 'Being unkillable (Essential)', Protected: 'Dying only by your hand (Protected)', Trader: 'Trading' };
  let light = null; // { kind, value }, or { kind: 'several', value, filters } for a mixture the clerk asks for
  const has = (p, { kind, value, filters }) => filters ? Object.entries(filters).every(([k, values]) => values.some((v) => has(p, { kind: k, value: v }))) : Array.isArray(p[kind]) ? p[kind].includes(value) : p[kind] === value;
  const isLit = (p) => !light || has(p, light);
  const litFirst = (people) => light ? [...people].sort((a, b) => isLit(b) - isLit(a)) : people;

  // ---- The field ----------------------------------------------------------
  const stage = $('stage'), canvas = $('torches'), pen = canvas.getContext('2d'), lands = [...document.querySelectorAll('.land')];
  let W = 0, H = 0, area = null, phone = false;
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; phone = innerWidth <= 900;
    area = phone ? { x: 10, y: 66, w: W - 20, h: H - 78 } : { x: 384, y: 76, w: W - 384 - 34, h: H - 76 - 118 };
    area.cx = area.x + area.w / 2; area.cy = area.y + area.h / 2;
  }
  const labelSize = document.createElement('canvas').getContext('2d');
  const widthOf = (words, size, font) => { labelSize.font = `500 ${size}px ${font}`; return labelSize.measureText(words).width; };

  // Packs n torches, s apart, in a sunflower pattern.
  const TURN = Math.PI * (3 - Math.sqrt(5)), radiusOf = (n, s) => .525 * s * Math.sqrt(n);
  const huddle = (people, x, y, s, size, to) => litFirst(people).forEach((p, i) => { const r = .525 * s * Math.sqrt(i + .5); to(p, x + Math.cos(i * TURN) * r, y + Math.sin(i * TURN) * r, size); });
  const banner = (x, y, words, people, kind, value) => ({ type: 'banner', x, y, words, people, kind, value });

  // Each formation says where every torch goes, what to write on the field, and which land to stand on.
  function onThePlain(to) {
    const top = phone ? H * .5 : H * .47, left = phone ? 0 : 330, part = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
    PEOPLE.forEach((p, i) => { const d = part(i + 1, 3) ** 1.5; to(p, left + part(i + 1, 2) * (W - left), top + 8 + (H - top - (phone ? 14 : 112)) * d, (phone ? 3.4 : 5) + d * (phone ? 7 : 13)); });
    return { land: 'plain', labels: [] };
  }

  function underBanners(groups, to) {
    const tall = phone ? 25 : 36, size = phone ? 15 : 19.5;
    groups.forEach((g) => { g.wide = widthOf(g.words, size, 'Grenze Gotisch') + widthOf(light ? `${fmt(g.people.length)} of ${fmt(g.people.length)}` : fmt(g.people.length), size * .8, 'Jost') + (phone ? 20 : 36); });
    // Finds the widest spacing at which every group still fits, biggest in the middle.
    const attempt = (s) => {
      const placed = [], pad = phone ? 4 : 8;
      // Each group is a banner hung over a round crowd, so small ones can tuck in beside big ones.
      const meets = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + pad || (Math.abs(a.x - b.x) < (a.wide + b.wide) / 2 + pad && Math.abs(a.hang - b.hang) < tall) || under(a, b) || under(b, a);
      const under = (a, b) => Math.hypot(Math.max(0, Math.abs(a.x - b.x) - a.wide / 2), Math.max(0, a.hang - b.y, b.y - a.hang - tall + 4)) < b.r + pad;
      for (const g of groups) {
        const r = radiusOf(g.people.length, s) + s * .6, half = Math.max(r, g.wide / 2);
        let spot = null;
        for (let k = 0; k < 2600 && !spot; k++) {
          const far = Math.sqrt(k / 2600) * .72, x = area.cx + Math.cos(k * TURN) * far * area.w, hang = area.cy + Math.sin(k * TURN) * far * area.h - r - tall / 2, o = { x, hang, y: hang + tall + r, r, wide: g.wide, g };
          if (x - half >= area.x && x + half <= area.x + area.w && hang >= area.y && hang + tall + r * 2 <= area.y + area.h && !placed.some((q) => meets(o, q))) spot = o;
        }
        if (!spot) return null;
        placed.push(spot);
      }
      return placed;
    };
    let low = 2, high = 20, best = null, s = low;
    for (let i = 0; i < 9; i++) { const mid = (low + high) / 2, found = attempt(mid); if (found) { best = found; s = low = mid; } else high = mid; }
    if (!best) { best = attempt(1.2) || []; s = 1.2; }
    for (const { x, y, g } of best) huddle(g.people, x, y + 2, s, s * 1.15, to);
    return { land: 'high', labels: best.map(({ x, hang, g }) => banner(x, hang, g.words, g.people, g.kind, g.value)) };
  }
  const byRace = (to) => underBanners(groupBy(PEOPLE, 'race').map((g) => ({ ...g, words: g.value, kind: 'race' })), to);
  function byTrade(to) {
    const all = groupBy(PEOPLE, 'class'), known = all.filter((g) => g.value !== 'Unknown'), few = phone ? 9 : 17, rest = known.slice(few);
    return underBanners([...known.slice(0, few).map((g) => ({ ...g, words: g.value, kind: 'class' })),
      { words: `${rest.length} other trades`, people: rest.flatMap((g) => g.people) }, { ...all.find((g) => g.value === 'Unknown'), words: 'No trade recorded', kind: 'class' }].sort((a, b) => b.people.length - a.people.length), to);
  }

  // The map runs from about x 30 to 670 and y 48 to 472; towns become huddles of light and the rest are put out to sea.
  const mapView = () => { const k = Math.min(area.w / (phone ? 660 : 800), area.h / 440); return { k, x: area.cx - (phone ? 350 : 395) * k, y: area.cy - 262 * k }; };
  const inside = (x, y, ring) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if ((ring[i][1] > y) !== (ring[j][1] > y) && x < (ring[j][0] - ring[i][0]) * (y - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd; return odd; };
  function atHome(to) {
    const m = mapView(), s = Math.max(3, Math.min(8, 7.4 * m.k)), labels = [], stray = [], lost = [], keep = [], spots = [];
    for (const g of groupBy(PEOPLE, 'location')) {
      const at = DATA.points[g.value];
      if (!g.value) { lost.push(...g.people); continue; }
      if (!at) { stray.push(...g.people); continue; }
      const x = m.x + at[0] * m.k, y = m.y + at[1] * m.k;
      huddle(g.people, x, y, s, s * 1.5, to);
      spots.push({ g, x, y, r: radiusOf(g.people.length, s), town: at[2] !== 'City' });
    }
    const r = radiusOf(stray.length, s), sx = area.x + area.w - Math.max(r + 8, phone ? 46 : 100), sy = area.y + r + 4;
    huddle(stray, sx, sy, s, s * 1.5, to);
    labels.push({ type: 'place', x: sx, y: sy + r + 2, half: phone ? 46 : 112, words: phone ? 'Off the map' : 'Places with no map position', people: stray });
    // Names go under their lights, or above or beside them if something is already there.
    for (const o of spots) {
      const half = widthOf(`${o.g.value} ${o.g.people.length}`, phone ? 13.5 : 16.5, 'Jost') / 2 + 4, high = 22, inField = (x) => Math.max(area.x + half, Math.min(area.x + area.w - half, x));
      // Scored by how much is covered: another name counts most, then another place's torches, which would look like theirs.
      const shared = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
      const clash = ([x, y]) => labels.reduce((sum, l) => sum + (phone && l.town ? 0 : 5 * shared(x - half, x + half, l.x - l.half, l.x + l.half) * shared(y, y + 19, l.y, l.y + 19)), 0)
        + spots.reduce((sum, q) => sum + (q === o || (phone && q.town) ? 0 : (q.town ? 1 : 3) * shared(x - half, x + half, q.x - q.r, q.x + q.r) * shared(y + 2, y + 17, q.y - q.r, q.y + q.r)), 0);
      const side = o.r + half + 2, [x, y] = [[inField(o.x), o.y + o.r + 2], [inField(o.x), o.y - o.r - high - 4], [o.x + side, o.y - 12], [o.x - side, o.y - 12]].filter(([x]) => inField(x) === x).reduce((best, at) => clash(at) < clash(best) ? at : best);
      labels.push({ type: 'place', town: o.town, half, x, y, words: o.g.value, people: o.g.people, kind: 'location', value: o.g.value });
    }
    const lx = phone ? area.x + 62 : area.x + 110, ly = area.y + area.h - (phone ? 22 : 40);
    labels.push({ type: 'place', x: lx, y: ly, words: phone ? 'Wouldn’t say' : 'Wouldn’t say where', people: lost, kind: 'location', value: '' });
    keep.push([sx - Math.max(r, phone ? 44 : 104) - 6, sy - r - 10, sx + Math.max(r, 104) + 6, sy + r + 30], [lx - (phone ? 62 : 108), ly - 8, lx + (phone ? 62 : 108), ly + 30]);
    if (!phone) keep.push([area.cx - 350, H - 84, area.cx + 350, H], [W - 132, H - 122, W, H]); // room for the subtitle and the clerk
    const coast = LAND.coast.map(([x, y]) => [m.x + x * m.k, m.y + y * m.k]), random = seeded(11);
    let sea = [];
    for (let gap = 26; gap > 2 && sea.length < lost.length; gap *= .96) {
      sea = [];
      for (let y = 0, row = 0; y < H + 6; y += gap, row++) for (let x = (phone ? 0 : 330) + (row % 2) * gap / 2; x < W + 6; x += gap) {
        const px = x + (random() - .5) * gap * .6, py = y + (random() - .5) * gap * .6;
        if (!keep.some(([a, b, c, d]) => px > a && px < c && py > b && py < d) && !inside(px, py, coast)) sea.push([px, py, gap]);
      }
    }
    lost.forEach((p, i) => { const [x, y, gap] = sea[Math.floor(i * sea.length / lost.length)]; to(p, x, y, Math.min(9, gap * .95), 'ash'); });
    return { land: 'map', labels };
  }

  // A mountain of people: strongest at the summit, each step down a little wider.
  const peak = () => ({ cx: area.x + area.w * (phone ? .47 : .49), wide: area.w * (phone ? .76 : .72), top: area.y + (phone ? 4 : 10), foot: area.y + area.h - 4 });
  // How far each side reaches, t of the way down from the summit. Uneven, so it reads as rock and not a pyramid.
  const side = (m, t, right) => m.wide / 2 * (.008 + .992 * t ** 1.4) * (1 + (right ? Math.sin(t * 11 + 2.4) * .15 + Math.sin(t * 27) * .05 : Math.sin(t * 9 + .4) * .17 + Math.sin(t * 31 + 1) * .05) * (1 - t * .8));
  function byLevel(to) {
    const ranked = litFirst(PEOPLE.filter((p) => p.level !== null)).sort((a, b) => b.level - a.level), none = PEOPLE.filter((p) => p.level === null), m = peak(), high = m.foot - m.top;
    const alone = 5, step = phone ? 13 : 21, rows = (s) => { const out = []; for (let y = m.top + alone * step; y <= m.foot; y += s * .92) { const t = (y - m.top) / high, l = side(m, t), r = side(m, t, true); out.push([y, Math.max(1, Math.floor((l + r) / s)), m.cx - l]); } return out; };
    let s = 16; while (s > 1.5 && rows(s).reduce((sum, r) => sum + r[1], 0) < ranked.length - alone) s *= .985;
    const labels = [], levelAt = new Map(); // the lowest row that still has someone of each level or over
    ranked.slice(0, alone).forEach((p, i) => { const y = m.top + i * step, x = m.cx + (i ? (i % 2 ? -1 : 1) * i * 2.2 : 0); to(p, x, y, phone ? 11 : 17); if (!phone || i < 2) labels.push({ type: 'who', x: x + 12, y, words: `${p.name}, level ${p.level}`, person: p }); });
    let next = alone;
    const random = seeded(9);
    for (const [y, fits, edge] of rows(s)) {
      const row = ranked.slice(next, next + fits), from = edge + (fits - row.length) / 2 * s;
      row.forEach((p, i) => to(p, from + (i + .5) * s + (random() - .5) * s * .5, y + (random() - .5) * s * .5, s * 1.2));
      for (const level of [50, 30, 20, 10, 5]) if (row.some((p) => p.level >= level)) levelAt.set(level, [y, edge]);
      next += row.length;
      if (next >= ranked.length) break;
    }
    for (const [level, [y, edge]] of levelAt) { const words = phone ? `${level}+` : edge - area.x < 186 ? `Level ${level}+` : `Level ${level} and over`, wide = phone ? 34 : 196; labels.push({ type: 'mark', x: Math.max(area.x, edge - wide), y: y + s * .5, wide: edge - Math.max(area.x, edge - wide), words, people: phone ? null : ranked.filter((p) => p.level >= level) }); }
    const r = radiusOf(none.length, s * .9), x = area.x + area.w - Math.max(r + 2, phone ? 32 : 78);
    huddle(none, x, m.foot - r, s * .9, s * 1.1, (p, a, b, size) => to(p, a, b, size, 'ash'));
    labels.push({ type: 'place', x, y: m.foot - r * 2 - 30, words: phone ? 'No level' : 'No level recorded', people: none });
    return { land: 'peak', labels };
  }

  const TEMPERS = [['Unaggressive', 'By your fire', 'amber'], ['Aggressive', 'Aggressive', 'orange'], ['Very Aggressive', 'Very aggressive', 'red'], ['Frenzied', 'Frenzied', 'violet'], ['Unknown', 'Not recorded', 'ash']];
  function roundTheFire(to) {
    const squash = Math.min(1, Math.max(.52, area.h / area.w)), cx = area.cx, cy = area.cy + 6;
    // c torches spaced evenly round an ellipse, leaving a gap where a banner hangs.
    const ring = (r, gap, c) => {
      const steps = 720, way = [], clear = (x, y) => !(gap && Math.abs(x - cx) < gap.wide && y > gap.y - 5 && y < gap.y + gap.high);
      let long = 0, last = null;
      for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + i / steps * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * squash, ok = clear(x, y); if (last && ok) long += Math.hypot(x - last[0], y - last[1]); if (ok) way.push([x, y, long]); last = [x, y]; }
      if (!c) return long;
      const out = []; let k = 0;
      for (let i = 0; i < c; i++) { const want = (i + .5) / c * long; while (k < way.length - 1 && way[k][2] < want) k++; out.push(way[k]); }
      return out;
    };
    const attempt = (s, place) => {
      let r = phone ? 36 : 74, before = -Infinity;
      const between = s * 1.02 / Math.sqrt(squash), high = phone ? 20 : 30;
      for (const [temper, words, colour] of TEMPERS) {
        const people = litFirst(PEOPLE.filter((p) => p.temper === temper)), wide = widthOf(`${words} ${fmt(people.length)}${light ? ' of 1,235' : ''}`, phone ? 13.5 : 19, 'Jost') / 2 + 12;
        r = Math.max(r, before + (high + 5) / squash); before = r; // the banners need room one above the other
        const gap = { y: cy - r * squash - high / 2, wide, high }, rows = [];
        // As many rows as it takes, each filled in proportion, so none is left ragged.
        for (let room = 0; room < people.length; r += between) { const long = ring(r, gap); rows.push([r, long]); room += long / s; }
        const all = rows.reduce((sum, q) => sum + q[1], 0);
        if (place) {
          place.label({ type: 'banner', x: cx, y: gap.y, words, people, kind: 'temper', value: temper });
          let next = 0;
          rows.forEach(([at, long], i) => { const c = i === rows.length - 1 ? people.length - next : Math.round(people.length * long / all); if (c > 0) ring(at, gap, c).forEach(([x, y], j) => place.to(people[next + j], x, y, temper === 'Frenzied' ? Math.max(12, s * 1.5) : s * 1.2, colour)); next += c; });
        }
        r += phone ? 8 : 16;
      }
      return r - (phone ? 8 : 16);
    };
    let s = 16; while (s > 1.8 && (attempt(s) > area.w / 2 || attempt(s) * squash > area.h / 2)) s *= .97;
    const labels = [{ type: 'place', x: cx, y: cy + (phone ? 10 : 20), words: 'You' }];
    attempt(s, { to, label: (l) => labels.push(l) });
    return { land: 'fire', labels, fire: [cx, cy] };
  }

  // Those who say yes come forward; everyone else shuffles to the back.
  const stepForward = (test) => (to) => {
    const yes = PEOPLE.filter(test).sort((a, b) => a.name.localeCompare(b.name)), no = PEOPLE.filter((p) => !test(p)), back = area.h * (phone ? .34 : .3), random = seeded(5), labels = [];
    let gap = 20; while (Math.floor(area.w / gap) * Math.floor(back / (gap * .8)) < no.length) gap *= .98;
    const across = Math.floor(area.w / gap);
    litFirst(no).forEach((p, i) => { const u = (i % across + .5) / across - .5, deep = Math.floor(i / across) * gap * .8 / back; to(p, area.cx + u * area.w * (1 - deep * .2) + (random() - .5) * gap * .9, area.y + back - deep * back * .94 - Math.cos(u * 3) * 10 + Math.sin(u * 17) * 6 + Math.sin(u * 41) * 3 + (random() - .5) * gap * .7, gap * .95, 'far'); });
    const room = area.h - back - 40, cell = Math.max(150, ...yes.map((p) => widthOf(p.name, 16.5, 'Jost') + 42)), named = Math.max(1, Math.floor(area.w / cell)), pitch = room / Math.ceil(yes.length / named);
    const show = pitch >= 23, cols = show ? named : Math.ceil(Math.sqrt(yes.length * area.w / room)), rows = Math.ceil(yes.length / cols), wide = show ? Math.min(area.w / cols, 230) : area.w / cols, high = Math.min(show ? 46 : 60, room / rows), left = area.cx - wide * cols / 2;
    yes.forEach((p, i) => { const x = left + (i % cols + (show ? 0 : .5)) * wide + (show ? 16 : 0), y = area.y + back + 48 + (Math.floor(i / cols) + .2) * high; to(p, x, y, show ? 17 : Math.min(18, high * .6)); if (show) labels.push({ type: 'who', x: x + 11, y, words: p.name, person: p }); });
    return { land: 'high', labels };
  };

  // ---- The questions ------------------------------------------------------
  const wed = (p) => p.trait.includes('Can marry'), follow = (p) => p.trait.includes('Follower'), picks = (p) => p.skill.includes('Lockpicking');
  const levels = PEOPLE.map((p) => p.level).filter((n) => n !== null).sort((a, b) => a - b);
  const ASK = [
    ['people', 'Who are your people?', byRace, () => `Nords, mostly: ${fmt(count((p) => p.race === 'Nord'))} of us. ${count((p) => p.race === 'Invisible Race') === 1 ? 'One of us is listed as Invisible Race. We’ve taken their word for it.' : ''}`],
    ['home', 'Where do you live?', atHome, () => `Only ${fmt(count((p) => p.location))} of us would say. The other ${fmt(count((p) => !p.location))} can stay out at sea until they do.`],
    ['trade', 'What do you do all day?', byTrade, () => `Banditry, chiefly. ${fmt(count((p) => /^Bandit/.test(p.class)))} of us are bandits of one sort or another. ${fmt(count((p) => p.class === 'Farmer'))} are farmers.`],
    ['level', 'How strong are you?', byLevel, () => `Half of us are level ${fmt(levels[levels.length >> 1])} or under. The Greybeards hold the summit, as they do in the game.`],
    ['harm', 'Do you mean me harm?', roundTheFire, () => `${fmt(count((p) => p.temper === 'Unaggressive'))} of us are content by your fire, and ${fmt(count((p) => /Aggressive|Frenzied/.test(p.temper)))} are not. For the ${fmt(count((p) => p.temper === 'Unknown'))} out in the dark, nobody wrote it down.`],
    ['marry', 'Would any of you marry me?', stepForward(wed), () => `${fmt(count(wed))} of us, if you’re wearing an Amulet of Mara. ${fmt(count((p) => wed(p) && p.race === 'Nord'))} are Nords.`],
    ['follow', 'Who will fight beside me?', stepForward(follow), () => `${fmt(count(follow))} of us. ${fmt(count((p) => follow(p) && wed(p)))} would marry you as well, which could save on introductions.`],
    ['locks', 'Can any of you pick a lock?', stepForward(picks), () => `${fmt(count(picks))} of us have it listed, and ${fmt(count((p) => picks(p) && p.skill.includes('Sneak')))} of those are trained to sneak too. Check your pockets.`],
  ];
  const IDLE = ['', 'Never mind.', onThePlain, () => `${fmt(TOTAL)} of us answered the call. What did you want to know?`];
  let asked = IDLE, scene = null;
  for (const line of [...ASK, IDLE]) $('lines').append(h('li', {}, line.button = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => ask(line) }, line[1])));

  function ask(line) {
    asked = line;
    for (const l of [...ASK, IDLE]) { l.button.setAttribute('aria-pressed', String(l === line && l !== IDLE)); }
    if (line !== IDLE) line.button.classList.add('asked');
    history.replaceState(null, '', line[0] ? '#' + line[0] : location.pathname);
    $('says').textContent = line[3]();
    canvas.setAttribute('aria-label', `${fmt(TOTAL)} torches on the snow. ${line[1]} ${line[3]()}`);
    closeNote();
    arrange();
  }

  function arrange(jump) {
    if (!W) return;
    scene = asked[2]((p, x, y, size, colour) => { p.hx = x; p.hy = y; p.size = size; p.colour = colour === 'far' ? 'amber' : colour || 'amber'; p.far = colour === 'far'; });
    // A wave runs through the crowd, rather than everyone setting off at once.
    const random = Math.random;
    for (const p of PEOPLE) { p.wait = jump ? 0 : random() * .5; p.pull = 20 + random() * 22; if (jump || calm.matches) { p.x = p.hx; p.y = p.hy; p.vx = p.vy = 0; } }
    drawLabels();
    drawLand(scene.land);
    restless = 4;
    wake();
  }

  function drawLabels() {
    const old = document.activeElement?.closest('#labels')?.dataset.key || (document.activeElement?.parentNode === $('labels') && document.activeElement.dataset.key);
    $('labels').replaceChildren(...scene.labels.map((l) => {
      const lit = light && l.people ? l.people.filter(isLit).length : null, on = light && l.kind === light.kind && l.value === light.value;
      const number = l.people && h('b', {}, lit === null || on ? fmt(l.people.length) : `${fmt(lit)} of ${fmt(l.people.length)}`);
      const props = { style: `left:${l.x}px;top:${l.y}px${l.wide ? `;width:${Math.max(40, l.wide)}px` : ''}`, class: l.type + (l.town ? ' place--town' : ''), 'data-key': l.words };
      if (l.person) return h('button', { ...props, type: 'button', onclick: () => openNote(l.person, true) }, l.words);
      if (l.kind) return h('button', { ...props, type: 'button', 'aria-pressed': String(!!on), onclick: () => setLight(on ? null : { kind: l.kind, value: l.value }) }, l.words + ' ', number);
      return h('div', props, l.words + ' ', number);
    }));
    if (old) [...$('labels').children].find((n) => n.dataset.key === old)?.focus({ preventScroll: true });
  }

  // ---- Light only ---------------------------------------------------------
  const options = { race: LISTS.race, skill: DATA.skills, trait: Object.keys(TRAITS), gender: LISTS.gender, temper: LISTS.aggression, class: LISTS.class, location: LISTS.location };
  const named = h('option', { value: 'name', hidden: true });
  $('light').append(h('option', { value: '' }, 'Everyone'), named, ...Object.entries(options).map(([kind, values]) => h('optgroup', { label: KINDS[kind] },
    (['class', 'location', 'skill'].includes(kind) ? [...values].sort() : values).map((v) => h('option', { value: kind + '|' + v }, kind === 'trait' ? TRAITS[v] : v || 'No home recorded')))));
  $('light').onchange = (e) => { const [kind, value] = e.target.value.split('|'); setLight(value === undefined ? null : { kind, value }); };
  function setLight(next) {
    light = next;
    const unlisted = light?.kind === 'name' || light?.kind === 'several';
    if (unlisted) named.textContent = light.value;
    $('light').value = !light ? '' : unlisted ? 'name' : light.kind + '|' + light.value;
    const lit = PEOPLE.filter(isLit).length;
    $('lit').replaceChildren(...(light ? [h('strong', {}, fmt(lit)), ` of ${fmt(TOTAL)} lit`, h('button', { type: 'button', onclick: () => { setLight(null); $('light').focus(); } }, 'Light everyone')] : []));
    arrange();
  }

  // ---- Finding and meeting one person -------------------------------------
  const NAMES = groupBy(PEOPLE, 'name').map((g) => ({ ...g, plain: plain(g.value) }));
  $('find').oninput = () => {
    const words = plain($('find').value);
    if (!words) return $('found').replaceChildren();
    const hits = NAMES.filter((n) => words.split(' ').every((w) => n.plain.includes(w))).sort((a, b) => b.plain.startsWith(words) - a.plain.startsWith(words) || a.value.localeCompare(b.value)).slice(0, 6);
    $('found').replaceChildren(...(hits.length ? hits.map((n) => h('li', {}, h('button', { type: 'button', onclick: () => pick(n) }, n.value + (n.people.length > 1 ? ` (${n.people.length})` : '')))) : [h('li', {}, h('p', {}, 'No one answers to that.'))]));
  };
  $('find').onkeydown = (e) => { if (e.key === 'Enter') $('found').querySelector('button')?.click(); if (e.key === 'Escape') $('found').replaceChildren(); };
  function pick(n) {
    $('find').value = ''; $('found').replaceChildren();
    if (n.people.length === 1) { if (light && !isLit(n.people[0])) setLight(null); openNote(n.people[0], true); } else { setLight({ kind: 'name', value: n.value }); $('light').focus(); }
    if (phone) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  }

  let met = null, cameFrom = null;
  function openNote(p, focus) {
    met = p; cameFrom = focus ? document.activeElement : null;
    const where = [p.place, p.location].filter((v, i, all) => v && all.indexOf(v) === i).join(', '), none = 'not recorded';
    $('note').replaceChildren(h('h2', { id: 'note-name' }, p.name),
      h('p', { class: 'kind' }, [p.race, p.gender === 'Unknown' ? null : p.gender.toLowerCase(), p.class === 'Unknown' ? null : p.class].filter(Boolean).join(', ')),
      h('dl', {}, [['Home', where || none], ['Level', p.level], ['Health', p.health], ['Magicka', p.magicka], ['Stamina', p.stamina], ['Temper', p.temper === 'Unknown' ? none : p.temper]].map(([k, v]) => [h('dt', {}, k), h('dd', {}, v === null ? none : typeof v === 'number' ? fmt(v) : v)])),
      h('p', { class: 'wide' }, h('i', {}, 'Skills: '), p.skill.join(', ') || 'none listed'), p.trait.length > 0 && h('p', {}, h('i', {}, 'Also: '), p.trait.join(', ')),
      h('form', { method: 'dialog' }, h('a', { href: p.url, target: '_blank', rel: 'noopener' }, 'More on UESP'), h('button', { autofocus: true }, 'Farewell')));
    [...$('note').childNodes].forEach((n) => { if (n.nodeType === 3) n.remove(); });
    if ($('note').open) $('note').close();
    met = p;
    const was = document.activeElement;
    $('note').show();
    if (focus) $('note').querySelector('button').focus(); else was?.focus?.({ preventScroll: true });
    wake();
  }
  const closeNote = () => { if ($('note').open) $('note').close(); };
  $('note').addEventListener('close', () => { met = null; if (cameFrom?.isConnected) cameFrom.focus({ preventScroll: true }); cameFrom = null; wake(); });

  function nearest(e, reach) {
    const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    let best = null, near = reach * reach;
    for (const p of PEOPLE) { const d = (p.x - x) ** 2 + (p.y - y) ** 2, far = isLit(p) ? d : d * 2.5; if (far < near) { near = far; best = p; } }
    return best;
  }
  let over = null;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    over = nearest(e, 14);
    canvas.style.cursor = over ? 'pointer' : '';
    $('plate').hidden = !over;
    if (over) {
      $('plate').replaceChildren(over.name, h('small', {}, [over.race, over.class === 'Unknown' ? null : over.class, over.level === null ? null : `level ${fmt(over.level)}`].filter(Boolean).join(', ')));
      const half = $('plate').offsetWidth / 2;
      $('plate').style.left = Math.min(W - half, Math.max(half, over.x)) + 'px'; $('plate').style.top = Math.max(62, over.y) + 'px';
    }
  });
  canvas.addEventListener('pointerleave', () => { over = null; $('plate').hidden = true; });
  canvas.addEventListener('click', (e) => { const p = nearest(e, e.pointerType === 'mouse' ? 14 : 24); if (p) openNote(p); else closeNote(); });

  // ---- Fus Ro Dah ---------------------------------------------------------
  let blown = 0;
  function shout() {
    if (blown > .2) return;
    if (calm.matches) { $('says').textContent = 'You Shout. Everyone politely stays where they are, as your device has asked for less movement.'; return; }
    const box = $('shouting');
    box.replaceChildren(h('b', {}, 'Fus'), h('b', {}, 'Ro'), h('b', {}, 'Dah'));
    $('plate').hidden = true;
    setTimeout(() => {
      stage.classList.remove('quake'); void stage.offsetWidth; stage.classList.add('quake');
      $('labels').style.opacity = 0;
      const fx = area.cx, fy = area.y + area.h * 1.05;
      for (const p of PEOPLE) {
        const dx = p.x - fx, dy = p.y - fy, far = Math.hypot(dx, dy) || 1, force = (900 + Math.random() * 1300) * (phone ? .55 : 1) * Math.min(1.5, 420 / (far + 90));
        p.vx = dx / far * force + (Math.random() - .5) * 260; p.vy = dy / far * force * .8 - Math.random() * 260; p.out = 1;
      }
      blown = 1.5; wave = { x: fx, y: fy, r: 0 }; restless = 6; wake();
      $('says').textContent = 'Was that really necessary?';
      setTimeout(() => { $('labels').style.opacity = ''; }, 2900);
      setTimeout(() => { if ($('says').textContent === 'Was that really necessary?') $('says').textContent = asked[3](); }, 4600);
    }, 430);
  }
  $('shout').onclick = () => { shout(); if (phone) scrollTo({ top: 0, behavior: 'smooth' }); };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, select, textarea, .site-chat') || document.querySelector('dialog:modal')) return;
    if (e.key === 'z' || e.key === 'Z') shout();
    if (e.key === 'Escape') closeNote();
  });

  // ---- The clerk ----------------------------------------------------------
  const STARTERS = ['Who is the toughest Nord in Whiterun?', 'Which race is the most aggressive?', 'How many vampires are there?', 'Who has the most magicka?'];
  function offerStarters() {
    const log = document.querySelector('.site-chat__log');
    if (!log || log.querySelector('.site-chat__msg--user, .starters')) return;
    log.append(h('div', { class: 'starters' }, STARTERS.map((q) => h('button', { type: 'button', onclick: () => window.siteChat.ask(q) }, q))));
  }
  $('clerk').onclick = () => {
    if (!window.siteChat) { $('says').textContent = 'The clerk is out. Please try again later.'; return; }
    window.siteChat.open();
    document.body.classList.add('chatting');
    offerStarters();
  };
  document.addEventListener('site-chat:close', () => {
    document.body.classList.remove('chatting');
    if (document.activeElement.matches('body, .site-chat *')) $('clerk').focus(); // it was hidden until now, so the chat couldn't hand focus back to it
  });
  const log = document.querySelector('.site-chat__log');
  if (log) new MutationObserver(() => {
    if (log.querySelector('.site-chat__msg--user')) log.querySelector('.starters')?.remove();
    else if (window.siteChat.isOpen()) offerStarters(); // after "New chat"
  }).observe(log, { childList: true });

  // With an answer, the clerk can put one of the questions to the crowd, say who to light and introduce one person.
  // Its names for them are in the Worker's census-query.ts. Anything unrecognised is ignored.
  const FILTERS = { race: ['race', LISTS.race], gender: ['gender', LISTS.gender], location: ['location', LISTS.location], class: ['class', LISTS.class], aggression: ['temper', LISTS.aggression], skill: ['skill', DATA.skills], trait: ['trait', Object.keys(TRAITS)] };
  function lightFrom(filters) {
    const good = {};
    for (const [name, [kind, values]] of Object.entries(FILTERS)) {
      const wanted = Array.isArray(filters[name]) ? [...new Set(filters[name].map((v) => name === 'location' && v === 'No location recorded' ? '' : v))].filter((v) => values.includes(v)) : [];
      if (wanted.length) good[kind] = wanted;
    }
    const kinds = Object.entries(good);
    if (!kinds.length) return null;
    if (kinds.length === 1 && kinds[0][1].length === 1) return { kind: kinds[0][0], value: kinds[0][1][0] };
    return { kind: 'several', filters: good, value: kinds.map(([kind, values]) => values.map((v) => v || 'No home recorded').map((v) => kind === 'temper' && v === 'Unknown' ? 'Temper unknown' : v).join(' or ')).join(', ') };
  }
  document.addEventListener('site-chat:reply', (e) => {
    for (const action of e.detail.actions) {
      if (!action || typeof action !== 'object') continue;
      const line = ASK.find((l) => l[0] === action.view), person = PEOPLE.find((p) => p.id === action.person);
      if (line && line !== asked) ask(line);
      if (action.filters && typeof action.filters === 'object') setLight(lightFrom(action.filters));
      if (person) { if (!isLit(person)) setLight(null); openNote(person); }
      if (phone) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
    }
  });

  // ---- Torches ------------------------------------------------------------
  const SPRITES = Object.fromEntries(Object.entries({ amber: ['#fff3cf', '#ffb04a', '#f2701c'], orange: ['#ffe9c4', '#ff8a2a', '#e04a12'], red: ['#ffd9c9', '#ff4a30', '#b3121c'], violet: ['#ffe3fb', '#ee5ad8', '#8a1fa0'], ash: ['#e3e9ff', '#8fa3e6', '#4552a8'], spirit: ['#ffffff', '#8fe0ff', '#2f8fd8'] }).map(([name, [core, mid, edge]]) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 64;
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, core); glow.addColorStop(.13, core); glow.addColorStop(.24, mid); glow.addColorStop(.42, edge + '66'); glow.addColorStop(1, edge + '00');
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
    return [name, c];
  }));
  let wave = null, restless = 4, last = 0, running = false;
  const wake = () => { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } };
  function frame(now) {
    if (document.hidden) { running = false; return; }
    const step = last ? Math.min(.04, (now - last) / 1000) : .016;
    // Once everyone is standing still only the flames move, and a slower rate will do.
    if (restless <= 0 && last && now - last < 48) return requestAnimationFrame(frame);
    last = now; restless -= step; blown -= step;
    if (!calm.matches) for (const p of PEOPLE) {
      if (p.wait > 0) { p.wait -= step; continue; }
      if (blown > 0) { const drag = Math.exp(-2.6 * step); p.vx *= drag; p.vy = p.vy * drag + 60 * step; } else {
        const hold = 1.75 * Math.sqrt(p.pull);
        p.vx += ((p.hx - p.x) * p.pull - p.vx * hold) * step; p.vy += ((p.hy - p.y) * p.pull - p.vy * hold) * step;
      }
      p.x += p.vx * step; p.y += p.vy * step;
      if (p.out > 0) p.out = Math.max(0, p.out - step * (blown > 0 ? .1 : .5 + p.pull * .01));
    }
    paint(now);
    if (calm.matches) running = false; else requestAnimationFrame(frame);
  }

  function paint(now) {
    pen.clearRect(0, 0, W, H);
    pen.globalCompositeOperation = 'lighter';
    const time = now / 1000, still = calm.matches;
    // Firelight on the snow, from one torch in six.
    for (const p of PEOPLE) { if (!p.warm || !isLit(p) || p.colour === 'ash' || p.out > .5) continue; const r = p.size * 4.2; pen.globalAlpha = p.far ? .05 : .11; pen.drawImage(SPRITES[p.colour], p.x - r, p.y - r * .7, r * 2, r * 1.4); }
    if (scene?.fire) { const [x, y] = scene.fire, big = phone ? 1 : 2; for (let i = 0; i < 7; i++) { const t = still ? i / 7 : (time * .9 + i / 7) % 1, r = (16 - t * 11) * big; pen.globalAlpha = (1 - t) * .9; pen.drawImage(SPRITES[i % 3 ? 'amber' : 'orange'], x + Math.sin(i * 2.4 + time * 3) * 4 * big - r, y - t * 24 * big - r, r * 2, r * 2); } pen.globalAlpha = .5; const r = 62 * big; pen.drawImage(SPRITES.orange, x - r, y - r * .6, r * 2, r * 1.2); }
    for (let i = 0; i < TOTAL; i++) {
      const p = PEOPLE[i], lit = isLit(p), flick = still ? 1 : .86 + .14 * Math.sin(time * (5 + i % 7) + i * 1.7);
      const r = p.size * (lit ? (light ? 1.2 : 1) * flick : .8);
      pen.globalAlpha = (lit ? p.far ? .5 : 1 : .3) * (1 - .8 * (p.out || 0));
      pen.drawImage(SPRITES[lit ? light ? 'amber' : p.colour : 'ash'], p.x - r, p.y - r, r * 2, r * 2);
    }
    for (const p of [over, met]) if (p) { const r = Math.max(20, p.size * 2.1); pen.globalAlpha = 1; pen.drawImage(SPRITES.spirit, p.x - r, p.y - r, r * 2, r * 2); }
    if (met) { const beam = pen.createLinearGradient(0, met.y - 260, 0, met.y); beam.addColorStop(0, 'rgba(143,224,255,0)'); beam.addColorStop(1, 'rgba(143,224,255,.5)'); pen.globalAlpha = 1; pen.fillStyle = beam; pen.fillRect(met.x - 3, met.y - 260, 6, 260); }
    if (wave) {
      wave.r += 26; const a = 1 - wave.r / Math.max(W, H); if (a <= 0) wave = null; else { pen.globalAlpha = a * .7; pen.strokeStyle = '#bfe6ff'; for (const d of [0, 26, 60]) { pen.lineWidth = 14 - d / 6; pen.beginPath(); pen.ellipse(wave.x, wave.y, Math.max(1, wave.r - d), Math.max(1, (wave.r - d) * .8), 0, 0, 7); pen.stroke(); } }
    }
    pen.globalAlpha = 1; pen.globalCompositeOperation = 'source-over';
  }

  // ---- The land -----------------------------------------------------------
  function crag(points, rough, rounds, random) { for (let r = 0; r < rounds; r++, rough *= .52) points = points.flatMap((p, i) => i === points.length - 1 ? [p] : [p, [(p[0] + points[i + 1][0]) / 2 + (random() - .5) * rough * .3, (p[1] + points[i + 1][1]) / 2 + (random() - .5) * rough]]); return points; }
  const trace = (c, points) => points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  function fillBy(c, stops, x0, y0, x1, y1) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, colour]) => g.addColorStop(t, colour)); c.fillStyle = g; }

  function sky(c, random, horizon) {
    fillBy(c, [[0, '#0b0a1c'], [.45, '#211b47'], [.78, '#533463'], [1, '#a4566a']], 0, 0, 0, horizon); c.fillRect(0, 0, W, horizon + 2);
    for (let i = 0; i < W * horizon / 2600; i++) { const y = random() ** 1.5 * horizon * .8, s = .5 + random() * 1.5; c.fillStyle = `rgba(255,246,230,${(.2 + random() * .7) * (1 - y / horizon)})`; c.fillRect(random() * W, y, s, s); }
  }
  // Nirn has two moons: Masser, large and red, and Secunda, small and pale.
  function moons(c, x, y, r) {
    for (const [mx, my, mr, face, mark] of [[x, y, r, '#a8564f', '#7a3440'], [x + r * 1.15, y + r * .62, r * .36, '#e6dfd2', '#b9b0ac']]) {
      c.save(); c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fillStyle = face; c.fill(); c.clip();
      const random = seeded(mr | 0); c.fillStyle = mark; c.globalAlpha = .5; for (let i = 0; i < 16; i++) { c.beginPath(); c.ellipse(mx + (random() - .5) * mr * 2, my + (random() - .5) * mr * 2, mr * (.05 + random() * .24), mr * (.04 + random() * .15), random() * 3, 0, 7); c.fill(); }
      c.globalAlpha = .62; c.fillStyle = '#171334'; c.beginPath(); c.arc(mx + mr * .55, my + mr * .2, mr * 1.05, 0, 7); c.fill(); c.restore();
    }
  }
  function ridge(c, random, base, high, peaks, colour, snow) {
    const line = Array.from({ length: peaks * 2 + 1 }, (_, i) => [(i + (i % (peaks * 2) ? (random() - .5) * .6 : 0)) / (peaks * 2) * (W + 80) - 40, base - high * (i % 2 ? .5 + random() * .5 : random() * .2)]);
    const slopes = line.slice(1).map((p, i) => crag([line[i], p], high * .2, 5, random));
    c.fillStyle = colour; c.beginPath(); trace(c, [[-40, base + 30], ...slopes.flat(), [W + 40, base + 30]]); c.fill();
    c.fillStyle = snow;
    slopes.forEach((s, i) => { if (i % 2) { const peakPoint = s[0], lit = s.slice(0, Math.floor(s.length * .55)), end = lit[lit.length - 1]; c.beginPath(); trace(c, lit); for (let k = 1; k <= 7; k++) { const t = k / 7; c.lineTo(end[0] + (peakPoint[0] - end[0]) * t - (k % 2 ? 8 : 0), end[1] + (peakPoint[1] - end[1]) * t + (k % 2 ? high * .12 * (1 - t) : 0)); } c.fill(); } });
  }
  function snowfield(c, random, horizon) {
    fillBy(c, [[0, '#56548c'], [.12, '#3b3b70'], [.55, '#24244f'], [1, '#14132e']], 0, horizon, 0, H); c.fillRect(0, horizon, W, H - horizon);
    for (let i = 0; i < 46; i++) { const d = random() ** 1.6, y = horizon + 6 + d * (H - horizon), w = 90 + d * 420, x = random() * W; c.fillStyle = `rgba(150,156,214,${.05 + random() * .07})`; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * .2, y - 5 - d * 24, x + w, y + 3); c.quadraticCurveTo(x, y + 4 + d * 8, x - w, y); c.fill(); }
  }
  function pines(c, random, y, size, gap) { c.fillStyle = '#0d0c20'; for (let x = -10; x < W + 10; x += gap * (.4 + random() * 1.3)) { const tall = size * (.5 + random() * .7); for (let k = 0; k < 4; k++) { const top = y - tall + k * tall * .2, half = tall * (.08 + k * .055); c.beginPath(); c.moveTo(x, top); c.lineTo(x + half, top + tall * .38); c.lineTo(x - half, top + tall * .38); c.fill(); } } }

  const LANDS = {
    plain(c, random) { const y = H * (phone ? .5 : .47); sky(c, random, y); moons(c, phone ? W * .68 : W * .74, H * (phone ? .24 : .2), phone ? 30 : H * .085); ridge(c, random, y, y * .55, 5, '#332a58', '#8f86b866'); ridge(c, random, y + 4, y * .26, 8, '#1f1b3e', '#7f78ad33'); snowfield(c, random, y); pines(c, random, y + 7, 26, 15); },
    high(c, random) { const y = phone ? 56 : 66; sky(c, random, y); ridge(c, random, y, y * .8, 9, '#2a2350', '#8f86b855'); snowfield(c, random, y); pines(c, random, y + 4, 12, 9); },
    fire(c, random) { const { cx, cy } = area, g = c.createRadialGradient(cx, cy, 10, cx, cy, Math.max(area.w, area.h) * .62); g.addColorStop(0, '#8a5350'); g.addColorStop(.25, '#4c3763'); g.addColorStop(.6, '#25224c'); g.addColorStop(1, '#100f26'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.strokeStyle = '#1b1016'; c.lineCap = 'round'; c.lineWidth = phone ? 4 : 8; const r = phone ? 12 : 26; for (const a of [.35, 2.8, 1.2]) { c.beginPath(); c.moveTo(cx - Math.cos(a) * r, cy + 8 - Math.sin(a) * r * .35); c.lineTo(cx + Math.cos(a) * r, cy + 8 + Math.sin(a) * r * .35); c.stroke(); } pines(c, random, H + 4, phone ? 30 : 74, phone ? 16 : 30); },
    peak(c, random) {
      const m = peak(), high = m.foot - m.top, y = m.foot - high * .1; sky(c, random, y); moons(c, area.x + area.w * .84, area.y + area.h * .22, phone ? 24 : H * .075); ridge(c, random, y, high * .32, 6, '#332a58', '#8f86b844'); snowfield(c, random, y);
      const edge = (right) => Array.from({ length: 26 }, (_, i) => { const t = i / 25; return [m.cx + (right ? 1 : -1) * (side(m, t, right) + 8 + t * 14), m.top - 12 + t * (high + 22)]; });
      const left = crag(edge(false), 9, 2, random), right = crag(edge(true), 9, 2, random);
      fillBy(c, [[0, '#6e6aa8'], [.3, '#3f3c74'], [1, '#232148']], 0, m.top, 0, m.foot); c.beginPath(); trace(c, [...left, ...right.reverse()]); c.fill();
      c.fillStyle = '#0f0e2677'; c.beginPath(); trace(c, [[m.cx, m.top - 12], ...crag([[m.cx, m.top], [m.cx + 8, m.top + high * .4], [m.cx - 20, m.top + high * .7], [m.cx + 30, m.foot + 10]], 50, 4, random), ...right]); c.fill();
    },
    map(c, random) {
      const m = mapView(), put = (points) => points.map(([x, y]) => [m.x + x * m.k, m.y + y * m.k]), coast = put(LAND.coast);
      fillBy(c, [[0, '#0e0f2c'], [1, '#0a0a1e']], 0, 0, 0, H); c.fillRect(0, 0, W, H); c.lineJoin = 'round';
      for (const [w, a] of [[64, .05], [40, .07], [20, .1], [7, .2]]) { c.strokeStyle = `rgba(122,132,208,${a})`; c.lineWidth = w * m.k; c.beginPath(); trace(c, coast); c.closePath(); c.stroke(); }
      fillBy(c, [[0, '#4b4a83'], [.5, '#34335f'], [1, '#2b2a4f']], 0, m.y + 50 * m.k, 0, m.y + 470 * m.k); c.beginPath(); trace(c, coast); c.closePath(); c.fill();
      c.save(); c.clip(); for (let i = 0; i < 190; i++) { const x = m.x + random() * 700 * m.k, y = m.y + random() * 500 * m.k, s = (5 + random() * 11) * m.k; c.fillStyle = '#15143366'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y + s * .5); c.lineTo(x, y + s * .3); c.fill(); c.fillStyle = '#a6a8da30'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x - s, y + s * .5); c.lineTo(x, y + s * .3); c.fill(); }
      c.strokeStyle = '#1a1a40'; c.lineWidth = 2.4 * m.k; for (const r of LAND.rivers) { c.beginPath(); trace(c, put(r)); c.stroke(); } c.restore();
      c.strokeStyle = '#a6a8da88'; c.lineWidth = 1; c.beginPath(); trace(c, coast); c.closePath(); c.stroke();
    },
  };
  let front = 0, standing = '';
  function drawLand(name) {
    const key = [name, W, H].join();
    if (key === standing) return;
    standing = key; front = 1 - front;
    const land = lands[front], ratio = Math.min(devicePixelRatio || 1, 2);
    land.width = W * ratio; land.height = H * ratio;
    const c = land.getContext('2d'); c.scale(ratio, ratio);
    LANDS[name](c, seeded(201));
    land.classList.add('on'); lands[1 - front].classList.remove('on');
  }

  // ---- Start --------------------------------------------------------------
  let madeRoom = false;
  function resize() {
    if (stage.clientWidth === W && stage.clientHeight === H) return;
    const first = !W;
    measure();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * ratio; canvas.height = H * ratio; pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    // The crowd shuffles over to make room for the chat, but keeps up with a window being resized.
    const chatting = document.body.classList.contains('chatting');
    if (!first) arrange(chatting === madeRoom);
    madeRoom = chatting;
  }
  const chance = seeded(3);
  PEOPLE.forEach((p) => { p.x = p.y = p.vx = p.vy = p.out = 0; p.warm = chance() < 1 / 6; });
  measure(); resize();
  const canvasReady = () => { const ratio = Math.min(devicePixelRatio || 1, 2); canvas.width = W * ratio; canvas.height = H * ratio; pen.setTransform(ratio, 0, 0, ratio, 0, 0); };
  canvasReady();
  onThePlain((p, x, y) => { p.x = x; p.y = y; });
  ask(ASK.find((l) => l[0] === location.hash.slice(1)) || IDLE);
  new ResizeObserver(resize).observe(stage);
  addEventListener('hashchange', () => { const line = ASK.find((l) => l[0] === location.hash.slice(1)); if (line && line !== asked) ask(line); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  calm.addEventListener('change', () => arrange(true));
  document.fonts?.ready.then(() => arrange());
})();
