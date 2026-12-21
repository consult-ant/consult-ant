// Plays computer-only matches of Ant Alert and reports on them.
//   node tools/ant-alert/match.mjs --players=normal/rusher,normal/defender --seeds=1,2,3 [--minutes=30] [--log]
import { Sim } from '../../games/ant_alert/sim.js';
import { AI } from '../../games/ant_alert/ai.js';
import { TICK } from '../../games/ant_alert/data.js';
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=')[1];
const list = arg('players', 'normal/rusher,normal/defender').split(',').map((s) => s.split('/')), mins = +arg('minutes', 30), log = process.argv.includes('--log');
const spots = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] }[list.length], mm = (t) => `${Math.floor(t / TICK / 60)}:${String(Math.floor(t / TICK % 60)).padStart(2, '0')}`;
for (const seed of arg('seeds', '1').split(',').map(Number)) {
  const turnBy = seed % 4, s = new Sim({ seed, players: list.map(([level, style], i) => ({ colony: i, level, style, start: (spots[i] + turnBy) % 4 })) }), ais = s.players.map((p) => new AI(s, p.id, seed));
  let worst = 0, jam = 0, jamN = 0; const t0 = performance.now(), firsts = {}, line = [];
  while (!s.over && s.tick < mins * 60 * TICK) {
    const a = performance.now(); for (const x of ais) x.step(); s.step(); worst = Math.max(worst, performance.now() - a);
    for (const e of s.events) { if (e.type === 'placed') { const k = e.p + e.item; if (!firsts[k]) { firsts[k] = 1; if (log) line.push(`${mm(e.tick)} p${e.p} ${e.item}`); } } if (e.type === 'beaten') line.push(`${mm(e.tick)} p${e.p} BEATEN`); if (e.type === 'beam') line.push(`${mm(e.tick)} p${e.p} beam`); } s.events.length = 0;
    if (s.tick % 200 === 0) for (const u of s.units) { jamN++; if (u.stuck >= 3) jam++; if (!Number.isFinite(u.x + u.y)) throw new Error('lost unit ' + u.type); if (!u.air && !s.paths.open(u.x, u.y)) line.push(`${mm(s.tick)} ${u.type} inside a wall`); }
    if (log && s.tick % (120 * TICK) === 0) line.push(mm(s.tick) + ' ' + s.players.map((p, i) => `p${i}: $${p.sugar | 0} got ${p.stats.gathered | 0} w${s.unitCount(p, 'worker')} u${s.unitCount(p)} b${s.buildings.filter((b) => b.owner === i).length}${p.low ? ' LOW' : ''}`).join(' | '));
  }
  console.log(`seed ${seed}: ${s.over ? 'winner p' + s.winner + ' ' + list[s.winner]?.join('/') : 'no winner'} at ${mm(s.tick)}; ${(((performance.now() - t0) / s.tick)).toFixed(2)} ms/step, worst ${worst.toFixed(0)}; jammed ${(100 * jam / jamN).toFixed(1)}%; ` + s.players.map((p, i) => `p${i} got ${p.stats.gathered | 0} raised ${p.stats.raised} kills ${p.stats.kills} razed ${p.stats.razed}`).join(' | '));
  if (line.length) console.log('  ' + line.join('\n  '));
}
