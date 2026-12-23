// Scoring: how exact a tap was, what it is worth and what the judges think. No drawing in here.
import { TRICK, WINDOWS, GLIDE_WIDER } from './catalogue.js';

const RESULTS = ['fall', 'wobble', 'good', 'perfect'];
export const widths = (id) => { const t = TRICK[id], k = t.kind === 'glide' ? GLIDE_WIDER : 1; return { perfect: WINDOWS.perfect[t.tier] * k, good: WINDOWS.good[t.tier] * k, wobble: WINDOWS.wobble[t.tier] * k }; };
// off: milliseconds early (below 0) or late. Gives 3, 2, 1 or 0.
export function grade(id, off) { const w = widths(id), a = Math.abs(off); return a <= w.perfect ? 3 : a <= w.good ? 2 : a <= w.wobble ? 1 : 0; }
export function overall(grades) { const m = grades.reduce((a, b) => a + b, 0) / grades.length; return m >= 2.6 ? 'perfect' : m >= 1.6 ? 'good' : m >= 0.6 ? 'wobble' : 'fall'; }
export const points = (result) => RESULTS.indexOf(result);

export const comboTimes = (n) => (n >= 6 ? 2 : n >= 3 ? 1.5 : 1);
// inARow: how many times this trick has now been done one after another
export function starsFor(id, result, { inARow = 1, show = false, combo = 0 } = {}) {
  let n = points(result); if (!n) return 0;
  if (inARow >= 3) return 1;
  if (show) { if (n >= 2) n += TRICK[id].tier - 1; n = Math.round(n * comboTimes(combo)); }
  return n;
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const mark = (x) => Math.round(Math.max(0, Math.min(10, x)));
// the longest run of different tricks landed one after another
function longestRun(list) { let run = 0, most = 0, last = null; for (const { id, result } of list) { run = result === 'fall' ? 0 : id === last ? 1 : run + 1; last = id; most = Math.max(most, run); } return most; }
// Four marks out of ten. list: every trick tried in the show, as { id, result }.
export function judge(list) {
  const landed = list.filter((x) => x.result !== 'fall'), kinds = [...new Set(landed.map((x) => x.id))];
  if (!landed.length) return { timing: 0, flow: 0, difficulty: 0, variety: 0 };
  const busy = Math.min(1, list.length / 8);          // a routine needs a few tricks in it
  const best = kinds.map((id) => TRICK[id].tier).sort((a, b) => b - a).slice(0, 4); while (best.length < 4) best.push(0);
  return {
    timing: mark(mean(list.map((x) => points(x.result))) / 3 * 10 * busy),
    flow: mark(longestRun(list) / 8 * 10),
    difficulty: mark(1 + mean(best) * 2),
    variety: mark(kinds.length / 6 * 10),
  };
}
export const judgeTotal = (m) => m.timing + m.flow + m.difficulty + m.variety;    // out of 40
export const judgeBonus = (m) => Math.round(judgeTotal(m) * 0.75);                // up to 30 stars
