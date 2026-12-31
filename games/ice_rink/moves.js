// How the skater moves: the key poses, and the choreography that blends them into tricks.
// Angles are in degrees. A limb is [forwards, outwards] for its upper half, then the same for its
// lower half; legs end with how far the toes are pointed (0 flat on the ice, 1 pointed).
import { TRICK } from './catalogue.js';

const P0 = { lean: 0, roll: 0, arch: 0, twist: 0, hp: 0, ht: 0, out: 0 };   // out: feet turned out, 1 is heel to heel
const pose = (o) => ({ ...P0, ...o });
const stand = { lL: [6, 3, -6, 3, 0], lR: [6, 3, -6, 3, 0] };

export const POSES = {
  // standing and skating
  idle: pose({ lean: 1, aL: [4, 16, 18, 10], aR: [2, 16, 16, 10], ...stand }),
  hip: pose({ lean: 0, roll: -3, hp: -2, aL: [-14, 48, 30, -34], aR: [4, 18, 20, 12], lL: [4, 5, -4, 5, 0], lR: [14, 9, -4, 7, 0] }),
  strokeA: pose({ lean: 15, arch: -6, hp: -7, aL: [34, 36, 58, 34], aR: [-34, 40, -20, 40], lL: [24, 3, -18, 3, 0], lR: [-20, 14, -44, 14, 0.6] }),
  strokeB: pose({ lean: 15, arch: -6, hp: -7, aL: [-34, 40, -20, 40], aR: [34, 36, 58, 34], lL: [-20, 14, -44, 14, 0.6], lR: [24, 3, -18, 3, 0] }),
  back: pose({ lean: 10, arch: -4, hp: -4, aL: [10, 70, 16, 72], aR: [-10, 70, 6, 72], lL: [18, 4, -18, 4, 0], lR: [14, 8, -20, 8, 0] }),
  crouch: pose({ lean: 26, arch: -6, hp: -14, aL: [-40, 34, -26, 30], aR: [-40, 34, -26, 30], lL: [48, 5, -34, 4, 0], lR: [44, 7, -36, 6, 0] }),
  // glides
  swizIn: pose({ lean: 6, hp: -3, aL: [8, 74, 14, 78], aR: [8, 74, 14, 78], lL: [8, 0, -8, 0, 0], lR: [8, 0, -8, 0, 0] }),
  swizOut: pose({ lean: 12, hp: -8, aL: [10, 88, 12, 96], aR: [10, 88, 12, 96], lL: [24, 30, -16, 26, 0], lR: [24, 30, -16, 26, 0] }),
  lunge: pose({ lean: 4, arch: -14, hp: -6, aL: [18, 86, 20, 92], aR: [-10, 92, -14, 100], lL: [84, 4, -6, 3, 0], lR: [-44, 6, -84, 4, 1] }),
  spiral: pose({ lean: 74, arch: -22, hp: -40, aL: [-50, 66, -56, 70], aR: [122, 34, 128, 30], lL: [8, 2, -5, 2, 0], lR: [-116, 8, -118, 7, 1] }),
  eagle: pose({ lean: 2, arch: -14, hp: 2, out: 1, aL: [6, 94, 2, 102], aR: [6, 94, 2, 102], lL: [4, 30, -4, 30, 0], lR: [4, 30, -4, 30, 0] }),
  bauer: pose({ lean: 0, roll: 4, arch: -17, hp: -3, out: 1, aL: [0, 100, -8, 116], aR: [10, 84, 6, 80], lL: [22, 52, -22, 2, 0], lR: [-6, 50, -6, 50, 0] }),
  hydro: pose({ lean: 66, roll: 0, arch: 10, hp: -44, aL: [104, 34, 44, 12], aR: [-60, 74, -64, 78], lL: [112, 8, -50, 4, 0], lR: [-70, 26, -74, 24, 1] }),
  // take-offs
  hopUp: pose({ lean: 4, arch: -4, aL: [50, 30, 80, 24], aR: [-40, 34, -24, 30], lL: [-14, 4, -26, 4, 0.8], lR: [72, 5, 36, 5, 0.7] }),
  step: pose({ lean: 12, arch: -6, hp: -6, aL: [-46, 34, -30, 30], aR: [-46, 34, -30, 30], lL: [34, 3, -26, 3, 0], lR: [-34, 8, -54, 8, 0.8] }),
  kick: pose({ lean: -2, arch: -6, aL: [66, 34, 92, 24], aR: [66, 34, 92, 24], lL: [-10, 4, -20, 4, 0.9], lR: [70, 5, 40, 4, 0.8] }),
  reach: pose({ lean: 28, arch: -10, hp: -16, aL: [54, 40, 64, 40], aR: [-44, 60, -40, 64], lL: [38, 4, -34, 3, 0], lR: [-42, 6, -56, 6, 0.9] }),
  reachL: pose({ lean: 26, arch: -10, hp: -16, aL: [-44, 60, -40, 64], aR: [54, 40, 64, 40], lL: [-40, 6, -54, 6, 0.9], lR: [38, 4, -34, 3, 0] }),
  edge: pose({ lean: 20, arch: -6, hp: -10, aL: [20, 66, 30, 70], aR: [-34, 60, -20, 62], lL: [40, 3, -34, 3, 0], lR: [-26, 26, -44, 24, 0.7] }),
  sitEdge: pose({ lean: 22, arch: -8, hp: -12, aL: [26, 62, 40, 62], aR: [-20, 66, -10, 70], lL: [46, -6, 6, -6, 0.3], lR: [48, 5, -40, 4, 0] }),
  // in the air
  tight: pose({ lean: 0, arch: -2, hp: 2, ht: -14, aL: [30, 14, 96, -46], aR: [34, 14, 104, -46], lL: [10, -7, -4, -7, 1], lR: [3, -1, -8, -2, 1] }),
  split: pose({ lean: 2, arch: -8, aL: [40, 62, 60, 60], aR: [-10, 78, 6, 84], lL: [-46, 8, -58, 8, 1], lR: [56, 6, 36, 5, 0.9] }),
  splits: pose({ lean: 16, arch: 4, hp: -12, aL: [40, 62, 50, 58], aR: [40, 62, 50, 58], lL: [40, 76, 40, 82, 1], lR: [40, 76, 40, 82, 1] }),
  tuck: pose({ lean: 38, arch: 20, hp: 4, aL: [66, 18, 74, 2], aR: [66, 18, 74, 2], lL: [122, 7, -10, 5, 0.6], lR: [126, 7, -8, 5, 0.6] }),
  // spins
  spinOpen: pose({ lean: 0, aL: [10, 84, 16, 92], aR: [10, 84, 16, 92], lL: [6, 7, -6, 6, 0], lR: [6, 7, -6, 6, 0] }),
  spinUp: pose({ lean: -2, arch: -4, hp: -5, aL: [168, 26, 184, -14], aR: [168, 26, 184, -14], lL: [4, 5, -4, 5, 0], lR: [4, 5, -4, 5, 0] }),
  oneOpen: pose({ lean: 2, aL: [10, 86, 14, 92], aR: [10, 86, 14, 92], lL: [6, 1, -6, 1, 0], lR: [70, 22, 30, 16, 0.9] }),
  oneTight: pose({ lean: 0, hp: 2, aL: [34, 12, 104, -44], aR: [36, 12, 110, -44], lL: [4, 1, -4, 1, 0], lR: [40, -8, -30, -16, 1] }),
  sit: pose({ lean: 50, arch: 12, hp: -40, aL: [56, 12, 66, 2], aR: [56, 12, 66, 2], lL: [98, 6, -44, 3, 0], lR: [86, 8, 82, 5, 0.75] }),
  camel: pose({ lean: 78, arch: -14, hp: -44, aL: [34, 74, 38, 78], aR: [-34, 74, -38, 78], lL: [7, 2, -5, 2, 0], lR: [-100, 5, -102, 5, 1] }),
  layback: pose({ lean: -20, arch: -36, hp: -22, aL: [118, 48, 172, -6], aR: [118, 48, 172, -6], lL: [16, 2, -10, 2, 0], lR: [-22, 26, -92, 14, 1] }),
  biellmann: pose({ lean: 14, arch: -24, hp: 6, aL: [194, 18, 200, -14], aR: [194, 18, 200, -14], lL: [6, 2, -5, 2, 0], lR: [-160, 0, -187, -8, 1] }),
  // landings, good and bad
  land: pose({ lean: 22, arch: -12, hp: -14, aL: [14, 84, 18, 92], aR: [-8, 86, -4, 94], lL: [-56, 14, -66, 13, 1], lR: [36, 3, -26, 3, 0] }),
  landUp: pose({ lean: 10, arch: -12, hp: -4, aL: [12, 92, 14, 104], aR: [-6, 94, -4, 106], lL: [-44, 14, -56, 13, 1], lR: [14, 3, -12, 3, 0] }),
  joy: pose({ lean: -3, arch: -8, hp: -4, aL: [20, 136, 14, 150], aR: [20, 136, 14, 150], lL: [6, 5, -6, 5, 0], lR: [20, 9, -14, 6, 0] }),
  wobA: pose({ lean: 26, roll: -14, hp: -16, aL: [30, 118, 60, 130], aR: [-30, 40, -60, 60], lL: [44, 12, -30, 14, 0], lR: [30, 16, -34, 12, 0.1] }),
  wobB: pose({ lean: -10, roll: 15, hp: 6, aL: [-40, 50, -70, 70], aR: [40, 124, 70, 134], lL: [30, 16, -30, 14, 0], lR: [40, 14, -24, 16, 0.1] }),
  slip: pose({ lean: -30, arch: 6, hp: 16, aL: [-50, 60, -40, 80], aR: [-50, 60, -40, 80], lL: [74, 12, 60, 12, 0.3], lR: [58, 12, 30, 12, 0.3] }),
  sitIce: pose({ lean: -16, arch: 12, hp: 8, aL: [-34, 26, -28, 20], aR: [-34, 26, -28, 20], lL: [98, 20, 74, 16, 0.2], lR: [94, 24, 82, 20, 0.2] }),
  bow: pose({ lean: 52, arch: 14, hp: 8, aL: [-30, 70, -40, 84], aR: [44, 20, 90, -34], lL: [4, 3, -4, 3, 0], lR: [-14, 10, -40, 6, 0.7] }),
};

// Skating along, the head turns a little to the crowd.
for (const k of ['strokeA', 'strokeB', 'lunge', 'spiral', 'step', 'hopUp', 'split', 'camel', 'land', 'crouch', 'slip', 'sitIce', 'wobA', 'wobB', 'swizIn', 'swizOut', 'splits', 'hydro']) POSES[k].ht = -20;

// ---------- blending ----------
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export function blend(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = {}; for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], t)) : lerp(a[k], b[k], t); return o;
}
// A run of [time, pose] keys.
function keys(t, list) {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (t < list[i][0]) return blend(list[i - 1][1], list[i][1], ease((t - list[i - 1][0]) / (list[i][0] - list[i - 1][0])));
  return list[list.length - 1][1];
}

export const FWD = -32, BACK = 206;          // which way the skater points: a little towards you
const Q = POSES;

// Ordinary skating: long strokes, left then right.
export function skating(t, speed = 1) {
  const c = (t * 0.62) % 2, k = c < 1 ? c : c - 1, [a, b] = c < 1 ? [Q.strokeA, Q.strokeB] : [Q.strokeB, Q.strokeA];
  const p = blend(a, b, ease((k - 0.62) / 0.38));
  return { pose: blend(Q.idle, p, clamp(speed)), yaw: FWD, air: 0, flip: 0, spin: 0, speed: 1, mood: 'smile' };
}
export function standing(t) {
  const k = 0.5 + 0.5 * Math.sin(t * 1.5), p = blend(Q.idle, Q.hip, ease((Math.sin(t * 0.45) + 0.35) * 1.6));
  return { pose: { ...p, lean: p.lean + k * 0.8, hp: p.hp - k }, yaw: -58, air: 0, flip: 0, spin: 0, speed: 0, mood: 'smile' };
}

// ---------- tricks ----------
// Seconds from pressing the button: `pre` winding up, then the trick. The rings close at `marks`.
const JUMP = {
  bunny: { pre: 0.42, air: 0.5, h: 30, from: 'step', up: 'hopUp', hold: 'hopUp' },
  waltz: { pre: 0.5, air: 0.62, h: 44, from: 'step', up: 'kick', hold: 'split' },
  salchow: { pre: 0.62, air: 0.62, h: 50, from: 'edge', up: 'kick', hold: 'tight', back: 1 },
  toeloop: { pre: 0.62, air: 0.62, h: 52, from: 'reachL', up: 'tight', hold: 'tight', back: 1 },
  loop: { pre: 0.62, air: 0.64, h: 54, from: 'sitEdge', up: 'tight', hold: 'tight', back: 1 },
  lutz: { pre: 0.74, air: 0.66, h: 60, from: 'reach', up: 'tight', hold: 'tight', back: 1 },
  flipjump: { pre: 0.66, air: 0.64, h: 57, from: 'reach', up: 'tight', hold: 'tight', back: 1 },
  splitjump: { pre: 0.58, air: 0.62, h: 54, from: 'reach', up: 'splits', hold: 'splits', back: 1, forwards: 1 },
  axel: { pre: 0.56, air: 0.72, h: 66, from: 'step', up: 'kick', hold: 'tight' },
  daxel: { pre: 0.56, air: 0.84, h: 82, from: 'step', up: 'kick', hold: 'tight' },
  taxel: { pre: 0.56, air: 0.94, h: 94, from: 'step', up: 'kick', hold: 'tight' },
  backflip: { pre: 0.66, air: 0.8, h: 84, from: 'crouch', up: 'joy', hold: 'tuck', back: 1 },
};
const SPIN = {
  twofoot: { gap: 0.95, a: 'spinOpen', b: 'spinUp', rate: 1.7 },
  onefoot: { gap: 0.9, a: 'oneOpen', b: 'oneTight', rate: 2.2 },
  sit: { gap: 0.85, a: 'oneOpen', b: 'sit', rate: 1.8 },
  camel: { gap: 0.82, a: 'camel', b: 'camel', rate: 1.5 },
  layback: { gap: 0.8, a: 'oneOpen', b: 'layback', rate: 1.6 },
  biellmann: { gap: 0.8, a: 'camel', b: 'biellmann', rate: 1.7 },
};
const GLIDE = { swizzle: { len: 1.9 }, lunge: { len: 1.6 }, spiral: { len: 1.7, yaw: -20 }, eagle: { len: 1.7, yaw: -78 }, bauer: { len: 1.7, yaw: -72 }, hydro: { len: 1.7, yaw: -26 } };
const toStep = (id) => id === 'bunny' || !!JUMP[id]?.forwards;    // jumps that land going forwards

export function timing(id) {
  if (JUMP[id]) { const j = JUMP[id], land = j.pre + j.air; return { marks: [land], ring: Math.min(1.15, land), end: land }; }
  if (SPIN[id]) { const s = SPIN[id]; return { marks: [0.5 + s.gap, 0.5 + s.gap * 2, 0.5 + s.gap * 3], ring: s.gap, end: 0.5 + s.gap * 3 }; }
  const g = GLIDE[id]; return { marks: [g.len], ring: g.len - 0.15, end: g.len };
}

// The skater at time t of a trick. calm slows the spins for people who ask for less motion.
export function trickFrame(id, t, calm = false) {
  const base = { yaw: FWD, air: 0, flip: 0, spin: 0, lift: 0, speed: 1, mood: 'focus' };
  if (JUMP[id]) {
    const j = JUMP[id], tr = TRICK[id], y0 = j.back ? BACK - 360 : FWD + 14, u = (t - j.pre) / j.air;
    // forwards take-offs land backwards; backwards take-offs land backwards too, whole turns on
    const y1 = j.forwards ? FWD : tr.rot === 0 ? (j.back ? y0 : FWD) : j.back ? y0 + 360 * tr.rot : BACK - 8 + 360 * Math.floor(tr.rot);
    if (u < 0) {
      const k = t / j.pre, p = keys(k, [[0, Q.strokeA], [0.4, j.back ? Q.back : Q.strokeA], [0.8, Q[j.from]], [1, blend(Q[j.from], Q.crouch, id === 'backflip' ? 0.9 : 0.3)]]);
      return { ...base, pose: p, yaw: lerp(FWD, y0, ease(j.back ? k / 0.5 : k)), speed: 1.15 };
    }
    if (u <= 1) {
      const p = keys(u, [[0, blend(Q[j.from], Q.crouch, 0.2)], [0.16, Q[j.up]], [0.34, Q[j.hold]], [0.72, Q[j.hold]], [1, id === 'backflip' ? Q.crouch : toStep(id) ? Q.step : Q.land]]);
      const r = tr.rot ? clamp((u - 0.04) / 0.92) : 0, tw = tr.rot * 360 / j.air / 360;
      return { ...base, pose: p, yaw: lerp(y0, y1, tr.rot ? r * 0.72 + ease(r) * 0.28 : u), air: j.h * 4 * u * (1 - u), flip: tr.flip ? 360 * ease(clamp((u - 0.05) / 0.88)) : 0, spin: tr.rot ? tw * 1.1 : 0, tucked: tr.flip ? ease(Math.min(u, 1 - u) * 5) : 0, lift: (0.5 - u) * -1.6, speed: 1.2, mood: u > 0.25 && u < 0.8 ? 'open' : 'focus' };
    }
    return { ...base, pose: id === 'backflip' ? Q.crouch : toStep(id) ? Q.step : Q.land, yaw: y1, speed: 1.1 };
  }
  if (SPIN[id]) {
    const s = SPIN[id], end = 0.5 + s.gap * 3, k = clamp(t / 0.5), rate = calm ? 0.6 : s.rate, u = Math.max(0, t - 0.25);
    const p = t < 0.5 ? keys(k, [[0, Q.strokeA], [0.45, Q.edge], [1, Q[s.a]]]) : keys(t, [[0.5, Q[s.a]], [0.5 + s.gap * 0.55, Q[s.a]], [0.5 + s.gap * 1.25, Q[s.b]], [end - 0.12, Q[s.b]], [end + 0.2, Q.spinOpen]]);
    // speeds up as the arms come in; ends on a whole number of turns
    const T = end - 0.25, turns = Math.round(rate * T), w = (x) => (x < 0 ? 0 : x > 1 ? 1 : 0.55 * x + 0.45 * x * x);
    return { ...base, pose: p, yaw: FWD + 360 * turns * w(u / T), spin: t > 0.3 && t < end + 0.05 ? rate * (0.6 + 0.6 * clamp(u / T)) : 0, speed: 1 - ease(t / 0.45), mood: id === 'layback' ? 'joy' : 'smile' };
  }
  const g = GLIDE[id], k = t / g.len;
  if (id === 'swizzle') { const w = 0.5 - 0.5 * Math.cos(clamp(k) * Math.PI * 6); return { ...base, pose: blend(blend(Q.strokeA, Q.swizIn, clamp(t / 0.25)), Q.swizOut, w), yaw: FWD - 14, speed: 1.05 + w * 0.2, mood: 'smile' }; }
  const deep = Q[id];
  return { ...base, pose: keys(t, [[0, Q.strokeA], [0.5, deep], [g.len + 0.3, deep]]), yaw: lerp(FWD, g.yaw ?? FWD, ease(t * 2.2)), speed: 1.25, mood: 'smile' };
}

// After the ring: what the result looks like. Returns null when it is over.
export const AFTER = { perfect: 0.85, good: 0.6, wobble: 0.85, fall: 1.7 };
export function afterFrame(id, result, t) {
  const last = trickFrame(id, timing(id).end), dur = AFTER[result]; if (t >= dur) return null;
  const jump = !!JUMP[id], yEnd = Math.ceil((last.yaw - FWD - 1) / 360) * 360 + FWD, home = Q.strokeA;
  const b = { yaw: last.yaw, air: 0, flip: 0, spin: 0, lift: 0, speed: 1, mood: 'smile' };
  if (result === 'fall') {
    const y = lerp(last.yaw, yEnd, ease(t / 0.4));
    return { ...b, yaw: y, pose: keys(t, [[0, last.pose], [0.16, Q.slip], [0.4, Q.sitIce], [1.15, Q.sitIce], [1.45, Q.crouch], [1.7, home]]), air: t < 0.38 ? 26 * Math.sin((t / 0.38) * Math.PI) : 0, speed: clamp(1 - t * 1.1) * 0.9 + (t > 1.45 ? (t - 1.45) * 2 : 0), mood: t < 1.15 ? 'oops' : 'smile', seat: t > 0.38 && t < 1.2 };
  }
  if (result === 'wobble') {
    const k = Math.sin(t * 17) * 0.5 + 0.5, p = blend(Q.wobA, Q.wobB, k);
    return { ...b, yaw: lerp(last.yaw, yEnd, ease((t - 0.35) / 0.45)), pose: blend(blend(last.pose, p, clamp(t / 0.12)), home, ease((t - 0.6) / 0.25)), speed: 0.7, mood: t < 0.6 ? 'oops' : 'smile' };
  }
  const hold = result === 'perfect' ? 0.55 : 0.28, top = jump && !toStep(id) && id !== 'backflip' ? Q.landUp : Q.joy;
  return { ...b, yaw: lerp(last.yaw, yEnd, ease((t - hold) / (dur - hold))), pose: keys(t, [[0, last.pose], [0.2, result === 'perfect' || !jump ? top : blend(last.pose, Q.landUp, 0.5)], [hold, top], [dur, home]]), speed: 0.6 + clamp(t) * 0.6, mood: result === 'perfect' ? 'joy' : 'open' };
}
// The frame that sums up a trick, for buttons and badges.
export function poster(id) {
  const own = { salchow: ['edge', 206], toeloop: ['reachL', 200], loop: ['sitEdge', 212], lutz: ['reach', 200], axel: ['kick', -22], daxel: ['tight', -72], taxel: ['tight', -72], flipjump: ['reach', 152], splitjump: ['splits', -84] }[id];   // each jump by its take-off
  if (own) return { pose: POSES[own[0]], yaw: own[1], air: 0, flip: 0, spin: id === 'daxel' || id === 'taxel' ? 2 : 0, mood: 'open' };
  if (JUMP[id]) { const j = JUMP[id], f = trickFrame(id, j.pre + j.air * 0.48); return { ...f, yaw: { waltz: -28, bunny: -20, backflip: -24 }[id], flip: id === 'backflip' ? 150 : 0, mood: 'open' }; }
  const f = trickFrame(id, SPIN[id] ? 0.5 + SPIN[id].gap * 2 : id === 'swizzle' ? 0.32 : 1); return { ...f, yaw: { twofoot: -90, onefoot: -78, sit: -24, camel: -14, layback: -16, swizzle: -86, lunge: -24, spiral: -14, biellmann: -14, eagle: -86, bauer: -80, hydro: -24 }[id], mood: 'smile' };
}
