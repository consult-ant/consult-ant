// Both fighters as plain numbers. Times are in 60ths of a second, distances in metres at fighter scale (Anton stands about
// 1.7 tall). Boxes are [back, bottom, front, top] measured from the feet, with the fighter facing right.
//
// A move: s start-up, a active, r recovery, dmg, box, stun (on a hit), guard (stun on a block), push, stop (freeze on contact)
//   lv     'low' must be blocked crouching, 'high' must be blocked standing, anything else can be blocked either way
//   down   [forwards, up]: knocks the other fighter off their feet, at this speed
//   next   the follow-up each button gives once the move has touched the other fighter
//   cancel can go straight into a special once it has touched
//   go     [from, to, speed]: steps forwards while it plays
//   inv    [from, to, what]: cannot be touched by 'hit', 'shot', 'throw' or 'all' between those frames
//   ext    how far the fighter's own body reaches forward while attacking, so limbs can be hit back
export const BODY = {
  anton: { name: 'Anton', hp: 950, walk: 0.040, back: 0.031, dash: 0.125, hop: 0.110, jump: 0.148, fly: 0.056, g: 0.0070, half: 0.36, stand: [-0.30, 0, 0.32, 1.66], crouch: [-0.34, 0, 0.38, 1.10], air: [-0.30, 0.18, 0.32, 1.60], weight: 1 },
  dotto: { name: 'Dotto', hp: 1100, walk: 0.029, back: 0.024, dash: 0.100, hop: 0.085, jump: 0.138, fly: 0.046, g: 0.0070, half: 0.52, stand: [-0.52, 0, 0.44, 1.86], crouch: [-0.54, 0, 0.48, 1.34], air: [-0.52, 0.16, 0.44, 1.76], weight: 0.86 },
};

export const MOVES = {
  anton: {
    p: { s: 5, a: 3, r: 9, dmg: 31, box: [0.2, 1.0, 1.02, 1.42], stun: 16, guard: 10, push: 0.045, stop: 6, go: [1, 5, 0.022], next: { P: 'p2', K: 'k' }, cancel: 1 },
    p2: { s: 6, a: 3, r: 13, dmg: 34, box: [0.2, 0.95, 1.08, 1.42], stun: 20, guard: 12, push: 0.05, stop: 7, go: [1, 6, 0.035], next: { P: 'fp', K: 'pk' }, cancel: 1 },
    pk: { s: 8, a: 4, r: 20, dmg: 56, box: [0.2, 0.7, 1.16, 1.5], guard: 13, push: 0.06, stop: 10, down: [0.075, 0.095], go: [1, 8, 0.045] },
    fp: { s: 12, a: 4, r: 19, dmg: 80, box: [0.2, 0.75, 1.18, 1.4], stun: 24, guard: 15, push: 0.095, stop: 10, go: [4, 13, 0.05], heavy: 1 },
    k: { s: 8, a: 4, r: 16, dmg: 59, box: [0.2, 0.75, 1.12, 1.42], stun: 20, guard: 12, push: 0.075, stop: 8, go: [2, 8, 0.02], cancel: 1 },
    cp: { s: 5, a: 3, r: 10, dmg: 30, box: [0.2, 0.55, 0.96, 0.95], stun: 16, guard: 10, push: 0.045, stop: 5, low: 1, next: { K: 'ck' }, cancel: 1 },
    ck: { s: 9, a: 4, r: 21, dmg: 55, box: [0.2, 0, 1.14, 0.36], guard: 12, push: 0.055, stop: 8, lv: 'low', down: [0.03, 0.055], low: 1 },
    jp: { s: 5, a: 10, r: 6, dmg: 46, box: [0.1, 0.45, 0.84, 1.15], stun: 20, guard: 13, push: 0.05, stop: 7, lv: 'high', air: 1 },
    jk: { s: 7, a: 10, r: 6, dmg: 66, box: [0.05, 0.1, 0.98, 0.85], stun: 22, guard: 14, push: 0.06, stop: 9, lv: 'high', air: 1 },
    throw: { s: 5, a: 2, r: 22, grab: 'toss', dmg: 110, box: [0.1, 0.5, 0.84, 1.5], down: [-0.085, 0.09], held: 34 },
    spray: { s: 17, a: 1, r: 25, shot: 'acid', dmg: 76, ext: 0, sp: 1, label: 'Formic Spray' },
    snap: { s: 6, a: 13, r: 34, dmg: 110, box: [0.05, 0.7, 0.88, 2.05], guard: 12, push: 0.06, stop: 12, down: [0.045, 0.128], inv: [0, 9, 'hit'], rise: [5, 0.128, 0.03], sp: 1, chip: 0.12, label: 'Mandible Snap' },
    lift: { s: 9, a: 3, r: 28, grab: 'lift', dmg: 170, box: [0.1, 0.3, 0.92, 1.5], down: [0.10, 0.10], held: 52, inv: [0, 5, 'throw'], sp: 1, label: 'Heavy Lifter' },
    super: { s: 6, a: 1, r: 46, shot: 'swarm', dmg: 40, inv: [0, 14, 'all'], sp: 2, label: 'Colony Rush' },
  },
  dotto: {
    p: { s: 7, a: 3, r: 9, dmg: 38, box: [0.3, 1.05, 1.18, 1.55], stun: 17, guard: 11, push: 0.05, stop: 7, go: [2, 7, 0.022], next: { P: 'p2', K: 'k' }, cancel: 1 },
    p2: { s: 8, a: 3, r: 15, dmg: 48, box: [0.3, 1.0, 1.22, 1.55], stun: 22, guard: 13, push: 0.055, stop: 8, go: [2, 8, 0.036], next: { P: 'fp', K: 'pk' }, cancel: 1 },
    pk: { s: 10, a: 5, r: 22, dmg: 88, box: [0.3, 0.6, 1.28, 1.6], guard: 14, push: 0.07, stop: 11, down: [0.085, 0.085], go: [2, 11, 0.05] },
    fp: { s: 16, a: 4, r: 26, dmg: 84, box: [0.2, 0.6, 1.32, 1.75], stun: 26, guard: 21, push: 0.11, stop: 12, go: [5, 17, 0.05], heavy: 1, chip: 0.16 },
    k: { s: 11, a: 5, r: 18, dmg: 62, box: [0.3, 0.45, 1.16, 1.2], stun: 21, guard: 13, push: 0.08, stop: 9, go: [3, 10, 0.026], cancel: 1 },
    cp: { s: 7, a: 3, r: 12, dmg: 31, box: [0.3, 0.55, 1.10, 1.0], stun: 17, guard: 11, push: 0.05, stop: 6, low: 1, next: { K: 'ck' }, cancel: 1 },
    ck: { s: 11, a: 5, r: 24, dmg: 54, box: [0.2, 0, 1.22, 0.42], guard: 13, push: 0.06, stop: 9, lv: 'low', down: [0.035, 0.055], low: 1 },
    jp: { s: 6, a: 10, r: 7, dmg: 46, box: [0.2, 0.35, 1.02, 1.15], stun: 21, guard: 14, push: 0.055, stop: 8, lv: 'high', air: 1 },
    jk: { s: 8, a: 14, r: 7, dmg: 60, box: [-0.35, 0.0, 0.70, 0.75], stun: 23, guard: 15, push: 0.065, stop: 10, lv: 'high', air: 1 },
    throw: { s: 6, a: 2, r: 24, grab: 'toss', dmg: 118, box: [0.2, 0.5, 0.98, 1.6], down: [0.105, 0.075], held: 38 },
    roll: { s: 22, a: 26, r: 20, dmg: 84, box: [-0.35, 0.05, 0.62, 1.25], guard: 14, push: 0.075, stop: 11, down: [0.085, 0.09], inv: [8, 50, 'shot'], sp: 1, chip: 0.1, ext: 0, label: 'Shell Roll' },
    slam: { s: 26, a: 24, r: 22, dmg: 112, box: [-0.55, 0.0, 0.65, 0.95], guard: 18, push: 0.08, stop: 13, lv: 'high', down: [0.055, 0.075], inv: [3, 14, 'throw'], sp: 1, chip: 0.1, ext: 0, label: 'Wing-Case Slam' },
    burst: { s: 4, a: 26, r: 16, counter: 'burstgo', ext: 0, sp: 1, label: 'Bitter Burst' },
    burstgo: { s: 5, a: 6, r: 16, dmg: 115, box: [-1.0, 0, 1.55, 2.1], stun: 30, guard: 16, push: 0.12, stop: 12, slow: 180, inv: [0, 14, 'all'] },
    super: { s: 8, a: 1, r: 52, shot: 'twister', dmg: 40, inv: [0, 18, 'all'], sp: 2, label: 'Loveliness' },
  },
};

// what the Special button does with a direction held
export const SPECIALS = { anton: { n: 'spray', f: 'snap', d: 'lift', x: 'super' }, dotto: { n: 'roll', f: 'slam', d: 'burst', x: 'super' } };

// The finishers, for whoever wins the match. The loser stands dizzy for `wait` frames; Special sets it off. Everything
// that happens in one is timed here, and finish.js says where everybody is meanwhile.
export const FINISH = {
  call: 84, wait: 330,
  anton: { label: 'Moonshot', end: 410, beats: { 15: 'grab', 46: 'whirl', 106: 'launch', 178: 'splat', 272: 'pose' } },
  dotto: { label: 'Fly Away Home', end: 390, beats: { 15: 'grab', 36: 'lift', 112: 'dive', 136: 'crash', 172: 'land', 222: 'pose' } },
};

export const RULES = {
  wall: 4.7, apart: 5.6, start: 1.25,       // half the stage, the furthest the two can separate, and where they begin
  rounds: 2, seconds: 60, ready: 150, over: 210,
  buffer: 8, tap: 13, both: 5,              // how long a press waits, the double-tap window, and how close two presses count as one
  squat: 4, land: 5, down: 34, rise: 20, dash: 15, hop: 20, tech: 10,
  meter: 100, gain: 0.105, take: 0.075,
  scale: 0.86, least: 0.32, juggle: 2, longest: 9,
};
