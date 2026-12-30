// Writes the daily levels for Every Last Crumb to games/every_last_crumb/levels.js.
// Run from anywhere: node tools/every_last_crumb/make-levels.mjs
// The seed is fixed, so rerunning gives the same levels. Raising WEEKS only adds new ones at the end.
// Rule: walk every square once from the start; a square with clue k
// must be entered when exactly k of its side-neighbours are already on the trail.
import fs from 'node:fs';

const WEEKS = 52;
let s = 20261228;
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

function grid(n, holes) {
  const nb = [];
  for (let i = 0; i < n * n; i++) {
    const r = i / n | 0, c = i % n, l = [];
    if (!holes.has(i)) for (const [y, x] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]])
      if (y >= 0 && x >= 0 && y < n && x < n && !holes.has(y * n + x)) l.push(y * n + x);
    nb.push(l);
  }
  return nb;
}

// Counts completions of `prefix` up to `max`; returns {count, nodes, capped, path}
function solve(n, holes, nb, clue, prefix, max, cap, random) {
  const N = n * n - holes.size, seen = new Uint8Array(n * n), v = new Int8Array(n * n), path = [];
  let count = 0, nodes = 0, capped = false, found = null;
  const push = i => { seen[i] = 1; path.push(i); for (const j of nb[i]) v[j]++; };
  const pop = () => { const i = path.pop(); seen[i] = 0; for (const j of nb[i]) v[j]--; };
  for (const i of prefix) push(i);
  const mark = new Int32Array(n * n); let stamp = 0;
  function ok(head) {
    let left = N - path.length; if (!left) return true;
    let ends = 0, first = -1, due = 0;
    for (let i = 0; i < n * n; i++) {
      if (seen[i] || holes.has(i)) continue;
      first = i;
      const adj = nb[i].includes(head), free = nb[i].length - v[i];
      if (clue[i] >= 0) {
        if (v[i] > clue[i]) return false;
        if (v[i] === clue[i] && (!adj || ++due > 1)) return false;
      }
      if (free + (adj ? 1 : 0) === 0) return false;
      if (free === 0 && left > 1) { if (++ends > 1) return false; }
      else if (free === 1 && !adj && ++ends > 1) return false;
    }
    stamp++; const st = [first]; mark[first] = stamp; let c = 0;
    while (st.length) { const i = st.pop(); c++; for (const j of nb[i]) if (!seen[j] && mark[j] !== stamp) { mark[j] = stamp; st.push(j); } }
    return c === left;
  }
  (function go() {
    if (count >= max || capped) return;
    if (++nodes > cap) { capped = true; return; }
    const h = path[path.length - 1];
    if (path.length === N) { count++; found = path.slice(); return; }
    if (!ok(h)) return;
    const o = nb[h].filter(j => !seen[j] && (clue[j] < 0 || clue[j] === v[j]));
    if (random) shuf(o);
    for (const j of o) { push(j); go(); pop(); }
  })();
  return { count, nodes, capped, path: found };
}

function make(n, holeCount, extra) {
  const holes = new Set(); while (holes.size < holeCount) holes.add(rnd() * n * n | 0);
  const nb = grid(n, holes), none = new Int8Array(n * n).fill(-1);
  let start; do start = rnd() * n * n | 0; while (holes.has(start));
  const g = solve(n, holes, nb, none, [start], 1, 20000, true);
  if (!g.path) return null;
  const path = g.path, seen = new Set([start]), full = new Int8Array(n * n).fill(-1);
  for (const i of path.slice(1)) { full[i] = nb[i].filter(j => seen.has(j)).length; seen.add(i); }
  const uniq = c => { const r = solve(n, holes, nb, c, [start], 2, 60000); return !r.capped && r.count === 1; };
  if (!uniq(full)) return null;
  const clue = full.slice(), gone = [];
  for (const i of shuf(path.slice(1))) { const k = clue[i]; clue[i] = -1; if (uniq(clue)) gone.push(i); else clue[i] = k; }
  for (const i of shuf(gone).slice(0, extra)) clue[i] = full[i];
  // Hardest wrong turn: how many positions must be examined before it is refuted
  let worst = 0, total = 0, forks = 0; const sn = new Set(), v = i => nb[i].filter(j => sn.has(j)).length;
  for (let k = 0; k < path.length - 1; k++) {
    sn.add(path[k]);
    for (const j of nb[path[k]]) if (!sn.has(j) && j !== path[k + 1] && (clue[j] < 0 || clue[j] === v(j))) {
      const r = solve(n, holes, nb, clue, [...path.slice(0, k + 1), j], 1, 60000);
      if (r.nodes > 1) forks++;
      worst = Math.max(worst, r.nodes); total += r.nodes;
    }
  }
  return { n, start, path, holes: [...holes], clue: [...clue], clues: clue.filter(x => x >= 0).length, worst, total, forks };
}

const spec = {               // [size, holes, extra clues, min/max hardest wrong turn]
  mon: [5, 0, 3, 2, 5], tue: [5, 0, 1, 4, 10], wed: [5, 2, 1, 4, 14], thu: [6, 0, 2, 5, 16],
  fri: [6, 2, 1, 8, 24], sat: [6, 1, 0, 14, 45], sun: [7, 3, 1, 14, 60],
};
const seenKeys = new Set(), stats = {};
function take(name) {
  const [n, h, e, lo, hi] = spec[name];
  for (let t = 0; ; t++) {
    if (t > 4000) throw Error('no puzzle for ' + name);
    const p = make(n, h, e); if (!p || p.worst < lo || p.worst > hi) continue;
    const enc = [n, p.path.map(i => i.toString(36).padStart(2, '0')).join(''), p.clue.map((c, i) => p.holes.includes(i) ? '#' : c < 0 ? '.' : c).join('')].join('|');
    if (seenKeys.has(enc)) continue; seenKeys.add(enc);
    (stats[name] ||= []).push(p); return enc;
  }
}
const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];   // 28 Dec 2026 is a Monday
const levels = [];
for (let d = 0; d < WEEKS * 7; d++) levels.push(take(week[d % 7]));

// Independent check: plain brute force with only the stated rules, no pruning logic shared
let bad = 0, checked = 0;
for (const e of levels) {
  const [ns, ps, cs] = e.split('|'), n = +ns, path = ps.match(/../g).map(x => parseInt(x, 36)), sn = new Set();
  const around = i => [i >= n ? i - n : -1, i < n * n - n ? i + n : -1, i % n ? i - 1 : -1, i % n < n - 1 ? i + 1 : -1].filter(j => j >= 0 && cs[j] !== '#');
  path.forEach((i, k) => { if (sn.has(i) || cs[i] === '#' || (k && !around(path[k - 1]).includes(i)) || (/\d/.test(cs[i]) && +cs[i] !== around(i).filter(j => sn.has(j)).length)) bad++; sn.add(i); });
  if (sn.size !== [...cs].filter(c => c !== '#').length) bad++;
  if (n === 5) {   // exhaustive uniqueness count
    let c = 0; const S = new Set([path[0]]), tot = [...cs].filter(x => x !== '#').length;
    (function go(h) { if (S.size === tot) { c++; return; } for (const j of around(h)) if (!S.has(j) && (cs[j] === '.' || +cs[j] === around(j).filter(x => S.has(x)).length)) { S.add(j); go(j); S.delete(j); } })(path[0]);
    if (c !== 1) bad++; checked++;
  }
}
const avg = (a, k) => (a.reduce((x, p) => x + p[k], 0) / a.length).toFixed(1);
for (const k of week) console.log(k, 'puzzles', stats[k].length, 'clues', avg(stats[k], 'clues'), 'worst', avg(stats[k], 'worst'), 'forks', avg(stats[k], 'forks'));
console.log('levels', levels.length, 'broken', bad, '5x5s with exactly one solution', checked);
if (bad) process.exit(1);

fs.writeFileSync(new URL('../../games/every_last_crumb/levels.js', import.meta.url),
  '// Generated by tools/every_last_crumb/make-levels.mjs. Do not edit by hand.\n' +
  '// One level a day from Monday 28 December 2026, as "size|solution squares in base 36|clues" (# is missing cake).\n' +
  'export const LEVELS = [\n' + levels.map(l => `  '${l}',`).join('\n') + '\n];\n');
