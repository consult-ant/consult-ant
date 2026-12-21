// Pits equal sugar's worth of units against each other to check the "good against" claims in data.js.
//   node tools/ant-alert/duels.mjs
import { Sim } from '../../games/ant_alert/sim.js';
import { UNITS, BUILDINGS, TICK } from '../../games/ant_alert/data.js';
const cost = (t) => (UNITS[t] || BUILDINGS[t]).cost;
function duel(a, b, budget, seed) {
  const s = new Sim({ seed, players: [{ colony: 0, start: 0 }, { colony: 1, start: 2 }] }), [P, Q] = s.players;
  for (const u of [...s.units]) s.removeUnit(u);
  const put = (p, t, x, dir) => { const n = Math.max(1, Math.round(budget / cost(t))), ids = []; for (let i = 0; i < n; i++) { const X = x + dir * Math.floor(i / 7) * 0.8, Y = 24 + (i % 7 - 3) * 0.8; if (BUILDINGS[t]) { const e = s.addBuilding(p, t, Math.round(x), 21 + i * 2); e.born = -99; ids.push(e.id); } else ids.push(s.addUnit(p, t, X, Y).id); } return ids; };
  for (let i = 0; i < s.map.solid.length; i++) s.map.solid[i] = 0; s.paths.refresh();
  if (BUILDINGS[a] || BUILDINGS[b]) for (const p of s.players) p.start.x < 48 && s.addBuilding(p, 'fungus', 10, 20);
  s.addBuilding(Q, 'fungus', 85, 70); s.addBuilding(Q, 'fungus', 85, 74);
  const A = put(P, a, 34, -1), B = put(Q, b, 45, 1); s.see();
  const go = (p, ids, x) => { const us = ids.filter((i) => s.ents.get(i)?.kind === 'unit'); if (us.length) { const idle = us.filter((i) => s.ents.get(i).order === 'idle' && !s.ents.get(i).target); if (UNITS[s.ents.get(us[0]).type].flies) { const foe = (p === P ? B : A).find((i) => s.ents.has(i)); if (foe) for (const i of us) { const u = s.ents.get(i); if (!u.target && u.ammo) s.command(p.id, { type: 'order', ids: [i], kind: 'attack', target: foe }); if (!u.ammo) { u.ammo = 0; } } } else idle.length && s.command(p.id, { type: 'order', ids: idle, kind: 'amove', x, y: 24 }); } };
  let t = 0; for (; t < 90 * TICK; t++) { if (t % 60 === 0) { go(P, A, 45); go(Q, B, 34); } s.step(); s.events.length = 0; if (!A.some((i) => s.ents.has(i)) || !B.some((i) => s.ents.has(i))) break; }
  const left = (ids) => ids.reduce((n, i) => n + (s.ents.get(i) ? s.ents.get(i).hp / s.ents.get(i).max : 0), 0) / ids.length; return left(A) - left(B);
}
const claims = [['soldier', 'spitter'], ['stag', 'soldier'], ['spitter', 'stag'], ['spitter', 'ladybird'], ['spitter', 'bombardier'], ['ladybird', 'spitter'], ['stag', 'ladybird'], ['turret', 'ladybird'], ['turret', 'soldier'], ['turret', 'spitter'], ['bombardier', 'turret'], ['stag', 'turret'], ['soldier', 'bombardier'], ['ladybird', 'bombardier'], ['wing', 'stag'], ['wing', 'bombardier'], ['spitter', 'wing'], ['turret', 'wing'], ['soldier', 'ladybird'], ['ladybird', 'worker'], ['wing', 'worker']];
for (const [a, b] of claims) { const r = [1, 2, 3].map((s) => duel(a, b, 1800, s)); const m = r.reduce((x, y) => x + y) / 3; console.log(a.padEnd(11), 'v', b.padEnd(11), (m > 0 ? '+' : '') + m.toFixed(2), m > 0.05 ? '' : m < -0.05 ? '<-- loses' : '~even'); }
