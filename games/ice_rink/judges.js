// The four judges, drawn from the shoulders up on a 100 by 108 card.
const INK = '#3a2136';
export function drawJudge(c, who) {
  const g = c.getContext('2d'), Z = 3; c.width = 100 * Z; c.height = 108 * Z; g.scale(Z, Z); g.lineJoin = g.lineCap = 'round';
  const paint = (f, lw = 2.2) => { if (f) { g.fillStyle = f; g.fill(); } if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); } };
  const e = (x, y, a, b, f, lw = 2.2, turn = 0) => { g.beginPath(); g.ellipse(x, y, a, b, turn, 0, 7); paint(f, lw); };
  const shape = (d, f, lw = 2.2) => { const p = new Path2D(d); if (f) { g.fillStyle = f; g.fill(p); } if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(p); } };
  const line = (d, w, col = INK) => { g.lineWidth = w; g.strokeStyle = col; g.stroke(new Path2D(d)); };
  const spark = (x, y, r, col = '#fff') => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, l = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); } g.closePath(); paint(col, 0); };
  JUDGE[who]({ e, shape, line, spark });
}
const eyes = ({ e, line }, iris, lashes) => { for (const s of [-1, 1]) { const x = 50 + s * 9.5; e(x, 45, 4.6, 4.2, '#fff', 0); e(x, 45.2, 3, 3.6, iris, 0); e(x, 45.4, 1.6, 2.2, INK, 0); e(x + 1, 43.8, 0.9, 0.9, '#fff', 0); line(`M${x - 5} 43.6Q${x} 38.6 ${x + 5} 43.6`, lashes ? 2.4 : 1.7); if (lashes) line(`M${x + s * 4.6} 43.2L${x + s * 7.6} 40.4`, 1.8); } };
const suit = ({ shape }, coat, lapel) => { shape('M8 108Q9 84 34 79L50 88L66 79Q91 84 92 108Z', coat); shape('M37 79L50 108L63 79L50 84Z', '#fff'); shape('M35 78L48 108L30 108L25 90Z', lapel, 1.8); shape('M65 78L52 108L70 108L75 90Z', lapel, 1.8); };
const bow = ({ shape, e }, c) => { shape('M50 85L37 78Q35 85 37 92Z', c, 1.8); shape('M50 85L63 78Q65 85 63 92Z', c, 1.8); e(50, 85, 3.4, 3.8, c, 1.8); };
const JUDGE = [
  // hard to please: silver crop, dark glasses, one eyebrow up
  (p) => {
    const { e, shape, line } = p, skin = '#f0c3a2', hair = '#b9b2ab';
    shape('M41 62L41 82Q50 90 59 82L59 62Z', '#dba985'); suit(p, '#4a2350', '#2a1a33'); bow(p, '#2a1a33');
    e(27.5, 47, 4.5, 6.5, skin); e(72.5, 47, 4.5, 6.5, skin);
    shape('M28 40Q27 17 50 17Q73 17 72 40L71 52Q69 73 50 75Q31 73 29 52Z', skin);
    shape('M27 41Q24 26 32 20Q34 13 41 14Q46 8 53 12Q61 9 65 16Q74 19 74 29Q75 36 73 41Q70 35 69 29Q63 25 58 27Q50 23 44 27Q37 25 32 30Q31 36 27 41Z', hair);
    line('M37 20Q41 17 44 19M50 16Q55 15 58 18M63 21Q67 22 69 26', 1.6, '#e4dfd8');
    eyes(p, '#5d86a8'); line('M34 37Q40 34.5 46 37.5', 2.6, '#7d6f68'); line('M54 33Q60 27.5 67 32', 2.6, '#7d6f68');
    for (const x of [40.5, 59.5]) shape(`M${x - 8.5} 39.5H${x + 8.5}V46Q${x + 7.5} 52 ${x} 52Q${x - 7.5} 52 ${x - 8.5} 46Z`, 'rgba(255,255,255,.16)', 2.4);
    line('M49 42H51', 2.4); line('M50 48Q53 54 49 55.5', 1.7, '#b97f5e'); line('M42 63.5Q51 66 59 60.5', 2.3); line('M60.5 58.5Q62.5 60 61.5 62.5', 1.5, '#b97f5e');
  },
  // the warmest: big curls, big earrings, bigger smile
  (p) => {
    const { e, shape, line, spark } = p, skin = '#8a5236', hair = '#2c1a1c';
    const curls = [[22, 44, 13], [19, 58, 12], [24, 71, 11], [27, 29, 14], [40, 18, 14], [57, 16, 14], [72, 27, 14], [78, 43, 13], [81, 58, 12], [76, 71, 11]];
    for (const [x, y, r] of curls) e(x, y, r, r, hair, 4); for (const [x, y, r] of curls) e(x, y, r, r, hair, 0); e(50, 40, 27, 28, hair, 0);
    for (const [x, y] of curls) line(`M${x - 6} ${y - 1}Q${x - 2} ${y - 8} ${x + 5} ${y - 4}`, 1.7, '#6b4139');
    shape('M42 62L42 84Q50 90 58 84L58 62Z', '#744129'); shape('M12 108Q15 88 35 82Q50 92 65 82Q85 88 88 108Z', skin);
    shape('M17 108Q21 92 32 91Q43 92 50 100Q57 92 68 91Q79 92 83 108Z', '#f0b020'); for (const [x, y] of [[27, 99], [35, 103], [44, 101], [58, 102], [66, 98], [74, 104]]) spark(x, y, 3);
    shape('M29 42Q29 24 50 24Q71 24 71 42L70 52Q67 73 50 76Q33 73 30 52Z', skin);
    shape('M28 45Q27 22 50 21Q73 22 72 45Q68 35 59 31Q48 33 38 31Q31 36 28 45Z', hair, 0);
    e(40, 45, 7, 5.4, 'rgba(206,92,140,.5)', 0); e(60, 45, 7, 5.4, 'rgba(206,92,140,.5)', 0); eyes(p, '#4a2a1c', true);
    line('M33 36Q39 32 46 35.5M54 35.5Q61 32 67 36', 2.4, '#24130f'); line('M46.5 54.5Q50 57.5 53.5 54.5', 1.8, '#5c3020');
    shape('M37 59.5Q50 62.5 63 59.5Q60 71.5 50 71.5Q40 71.5 37 59.5Z', '#c02553', 1.8); shape('M40 61.4Q50 63.8 60 61.4Q58 66.4 50 66.4Q42 66.4 40 61.4Z', '#fff', 0);
    for (const x of [27, 73]) { e(x, 66, 5, 7, null, 4.6); line(`M${x - 5} 66A5 7 0 1 0 ${x + 5} 66A5 7 0 1 0 ${x - 5} 66`, 2.4, '#ffd34d'); }
  },
  // the head judge: sleek dark hair swept up, red lips, drop earrings, sequins
  (p) => {
    const { e, shape, line, spark } = p, skin = '#f3cbb0', hair = '#33201f';
    e(53, 14, 16, 11.5, hair); line('M42 13Q52 4 64 12M45 18Q54 11 66 17', 1.7, '#74504a');
    shape('M43 62L43 84Q50 90 57 84L57 62Z', '#e0ac8f'); shape('M14 108Q17 88 36 82Q50 91 64 82Q83 88 86 108Z', skin);
    shape('M18 108Q20 95 27 87L33 85Q38 97 50 101Q62 97 67 85L73 87Q80 95 82 108Z', '#c3243c'); for (const [x, y] of [[26, 95], [31, 102], [39, 104], [50, 105.5], [61, 104], [69, 102], [74, 95]]) spark(x, y, 3.2, '#ffe0e4');
    shape('M29 42Q29 23 50 23Q71 23 71 42L70 51Q66 71 50 76Q34 71 30 51Z', skin);
    shape('M27 50Q23 19 50 17Q77 19 73 50Q71 40 66 34Q55 33 43 27Q36 36 31 39Q28 43 27 50Z', hair); line('M36 27Q46 20 58 23M46 26Q58 30 67 30', 1.6, '#74504a');
    e(38, 57, 5, 3, 'rgba(230,110,110,.35)', 0); e(62, 57, 5, 3, 'rgba(230,110,110,.35)', 0); eyes(p, '#6b4a32', true);
    line('M33 37Q39 32.5 46 36M54 36Q61 32.5 67 37', 2.1, '#4a2e28'); line('M47 54Q50 56.5 53 54', 1.6, '#c08468');
    shape('M40 61.5Q46 59 50 61Q54 59 60 61.5Q56 68.5 50 68.5Q44 68.5 40 61.5Z', '#cf1f35', 1.6); shape('M43 62.4Q50 64 57 62.4Q54 65.2 50 65.2Q46 65.2 43 62.4Z', '#fff', 0);
    for (const x of [28, 72]) { line(`M${x} 55V60`, 1.6); shape(`M${x} 59Q${x - 5} 67 ${x} 70Q${x + 5} 67 ${x} 59Z`, '#bfe9ff', 1.5); spark(x - 0.6, 65, 2.6); }
  },
  // the ballroom gentleman: side parting, white tie and tails, a cheeky grin
  (p) => {
    const { e, shape, line } = p, skin = '#f1c5a4', hair = '#43302a';
    shape('M41 62L41 82Q50 90 59 82L59 62Z', '#dcab88'); suit(p, '#23202c', '#3d3949'); bow(p, '#fff'); e(76, 96, 3.6, 3.6, '#e4404f', 1.5);
    e(28, 47, 5, 7, skin); e(72, 47, 5, 7, skin);
    shape('M29 40Q29 19 50 19Q71 19 71 40L70 53Q67 71 58 75Q50 78 42 75Q33 71 30 53Z', skin);
    shape('M28 43Q23 22 38 15Q55 7 68 16Q76 24 72 43Q70 36 68 31Q52 31 39 23Q34 30 32 34Q31 39 28 43Z', hair); line('M41 20Q54 14 66 22M46 23Q57 21 68 27', 1.7, '#8a6a58');
    eyes(p, '#5a4030'); line('M33 36Q39 31.5 46 35M54 35Q61 31.5 67 36', 2.7, '#43302a'); line('M50 47Q54 54 49 55.5', 1.7, '#bb8262');
    shape('M37 59Q50 63.5 63 59Q60 70 50 70Q40 70 37 59Z', '#a5383f', 1.8); shape('M39 60.4Q50 64.2 61 60.4Q58.5 66 50 66Q41.5 66 39 60.4Z', '#fff', 0); line('M34.5 57Q36 58 36.5 60.5M65.5 57Q64 58 63.5 60.5', 1.5, '#bb8262'); line('M48 73.5Q50 74.3 52 73.5', 1.4, '#bb8262');
  },
];
