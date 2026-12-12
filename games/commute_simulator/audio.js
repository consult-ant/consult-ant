// Commute Simulator sound. Everything is made with the Web Audio API, so there are no audio
// files: chimes and a muffled tannoy voice for announcements, door beeps and hisses, the train's
// motor whine, rumble and rail joints, a horn for trains that don't stop, and a babble for the
// speech bubbles. Browsers only allow sound after a click or key press, so nothing plays until
// unlock() runs from one. Switching sound off is remembered.

const KEY = 'commute-sound';
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let ctx = null, out = null, paBus = null, white = null, brown = null, noiseW = null, noiseB = null;
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* storage blocked: sound stays on */ }
const live = () => !!ctx && enabled && !document.hidden;

// ---------- building blocks ----------
function gain(v = 0, to) { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
function filter(type, f, Q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; }
function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
// A place in the stereo field (-1 left to 1 right) that feeds `to`.
function panTo(p, to = out) {
  if (!ctx.createStereoPanner) return to;
  const s = ctx.createStereoPanner(); s.pan.value = clamp(p, -1, 1); s.connect(to); return s;
}
function noiseBuffer(secs, brownian) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate), d = b.getChannelData(0);
  let v = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brownian) { v = (v + 0.02 * w) / 1.02; d[i] = v * 3.5; } else d[i] = w; }
  return b;
}
// Silence, up to `peak` in `a` seconds, then dying away over `d`.
function env(p, t, peak, a, d) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(t, f, d, { type = 'sine', level = 0.2, a = 0.005, to = out } = {}) {
  const o = osc(type, f), g = gain(0, to); o.connect(g); env(g.gain, t, level, a, d); o.start(t); o.stop(t + a + d + 0.05);
}
// A held note with clean edges, for beeps and horns.
function hold(t, f, d, { type = 'square', level = 0.05, to = out } = {}) {
  const o = osc(type, f), g = gain(0, to); o.connect(g);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.006); g.gain.setValueAtTime(level, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.012);
  o.start(t); o.stop(t + d + 0.05);
}
// A puff of filtered noise. Returns the filter, so its frequency can be swept.
function burst(t, d, { type = 'lowpass', f = 800, Q = 0.7, level = 0.3, a = 0.003, buf = white, to = out } = {}) {
  const s = ctx.createBufferSource(), fl = filter(type, f, Q), g = gain(0, to);
  s.buffer = buf; s.connect(fl).connect(g);
  env(g.gain, t, level, a, d);
  s.start(t, Math.random() * Math.max(0, buf.duration - a - d - 0.1)); s.stop(t + a + d + 0.05);
  return fl;
}

function init() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 10; comp.ratio.value = 4; comp.connect(ctx.destination);
  out = gain(0.9, comp);
  white = noiseBuffer(2); brown = noiseBuffer(4, true);
  // two noise sources left running for the trains' continuous sounds to share
  noiseW = ctx.createBufferSource(); noiseW.buffer = white; noiseW.loop = true; noiseW.start();
  noiseB = ctx.createBufferSource(); noiseB.buffer = brown; noiseB.loop = true; noiseB.start();
  // the public-address loudspeaker: thin, a little crunchy, with a short echo off the walls
  const shape = ctx.createWaveShaper(), curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(2.5 * x) / Math.tanh(2.5); }
  shape.curve = curve;
  paBus = filter('highpass', 330, 0.8);
  const thin = filter('lowpass', 3600, 0.9), echo = ctx.createDelay(1), damp = filter('lowpass', 1800);
  paBus.connect(shape).connect(thin).connect(gain(0.5, out));
  echo.delayTime.value = 0.16;
  thin.connect(echo).connect(damp).connect(gain(0.3)).connect(echo);
  damp.connect(gain(0.15, out));
  document.addEventListener('visibilitychange', sync);
  return true;
}
// Running only while sound is on and the page is in view.
function sync() {
  if (!ctx) return;
  const p = enabled && !document.hidden ? ctx.resume() : ctx.suspend();
  if (p && p.catch) p.catch(() => {});
}

// ---------- voices ----------
const VOWELS = [[800, 1200], [500, 1800], [300, 2300], [560, 900], [360, 800], [650, 1700]];
const syllables = (s) => (s.match(/[aeiouy]+/gi) || []).length || 1;
// Babble: a buzzy tone through two resonances that jump to a new vowel every syllable, with a
// hiss before some syllables for the consonants. `fall` lowers the pitch over the sentence and
// `rise` lifts the last syllable, as at the end of a question.
function babble(t, { syl, base, len, gap, pause = 0, level = 0.4, fall = 0.1, rise = false, to = out }) {
  const src = osc('sawtooth', base), f1 = filter('bandpass', 600, 4), f2 = filter('bandpass', 1600, 6), g = gain(0, to);
  src.connect(f1).connect(g); src.connect(f2).connect(gain(0.6, g));
  const hiss = ctx.createBufferSource(), hg = gain(0, to);
  hiss.buffer = white; hiss.loop = true; hiss.connect(filter('highpass', 3200)).connect(hg);
  g.gain.setValueAtTime(0, t); hg.gain.setValueAtTime(0, t);
  let at = t;
  for (let i = 0; i < syl; i++) {
    if (Math.random() < 0.45) { hg.gain.setValueAtTime(0, at); hg.gain.linearRampToValueAtTime(level * 0.3, at + 0.01); hg.gain.linearRampToValueAtTime(0, at + 0.04); at += 0.03; }
    const [a, b] = pick(VOWELS), d = rnd(len[0], len[1]);
    src.frequency.setTargetAtTime(base * rnd(0.9, 1.12) * (1 - fall * i / syl) * (rise && i === syl - 1 ? 1.3 : 1), at, 0.015);
    f1.frequency.setTargetAtTime(a, at, 0.012); f2.frequency.setTargetAtTime(b, at, 0.012);
    g.gain.setTargetAtTime(level, at, 0.01); g.gain.setTargetAtTime(0, at + d, 0.018);
    at += d + rnd(gap[0], gap[1]) + (Math.random() < pause ? rnd(0.12, 0.26) : 0);
  }
  src.start(t); hiss.start(t, Math.random()); src.stop(at + 0.3); hiss.stop(at + 0.3);
}
// What an ant says in a speech bubble, in a voice of its own (`pitch`), from where it stands (`pan`).
function say(text, { pitch = 300, pan = 0 } = {}) {
  if (!live() || !text) return;
  const t = ctx.currentTime + 0.02, to = panTo(pan), s = text.trim();
  if (/^z+$/i.test(s)) { for (const d of [0, 1.6]) burst(t + d, 0.9, { type: 'bandpass', f: 340, Q: 2.5, level: 0.5, a: 0.55, buf: brown, to }); return; } // snoring
  if (s.startsWith('*')) { if (/tut/i.test(s)) for (const d of [0, 0.2, 0.62, 0.82]) burst(t + d, 0.02, { type: 'highpass', f: 2400, level: 0.3, to }); return; } // *does something*
  if (/^[.…]+$/.test(s)) { babble(t, { syl: 1, base: pitch * 0.8, len: [0.35, 0.45], gap: [0, 0], level: 0.3, to }); return; } // "..."
  const loud = s.includes('!') || (s.match(/[A-Z]/g) || []).length > (s.match(/[a-z]/g) || []).length;
  babble(t, { syl: clamp(syllables(s), 1, 10), base: pitch * (loud ? 1.12 : 1), len: [0.06, 0.11], gap: [0.012, 0.035], pause: 0.12, level: loud ? 0.55 : 0.4, fall: 0.12, rise: s.endsWith('?'), to });
}

// ---------- announcements ----------
// Station announcements open with a three-note chime (rising for news, falling when something has
// gone wrong), the train's own with a two-note one; then the voice over the loudspeaker. A new
// announcement cuts off the one before.
const STATION = { announce: [523.25, 659.25, 783.99], warn: [783.99, 659.25, 523.25], bad: [783.99, 622.25, 523.25] };
let speaking = null;
function bell(t, f, to) {
  for (const [m, level, d] of [[1, 0.3, 1.6], [2, 0.09, 0.8], [3, 0.04, 0.45], [4.07, 0.025, 0.3]]) tone(t, f * m, d, { level, a: 0.006, to });
}
function announce(text, kind = 'announce', where = 'station') {
  if (!live()) return;
  const t = ctx.currentTime + 0.05, onTrain = where === 'train';
  if (speaking) speaking.gain.setTargetAtTime(0, t, 0.05);
  const bus = gain(1, paBus), notes = onTrain ? [783.99, 587.33] : STATION[kind] || STATION.announce, step = onTrain ? 0.42 : 0.34;
  notes.forEach((f, i) => bell(t + i * step, f, bus));
  babble(t + notes.length * step + 0.5, { syl: clamp(Math.round(syllables(text) * 0.8), 6, 30), base: onTrain ? 118 : 178, len: [0.08, 0.15], gap: [0.012, 0.04], pause: 0.2, level: 0.55, fall: 0.2, to: bus });
  speaking = bus;
}

// ---------- music leaking from someone's headphones ----------
// A tinny loop, all hi-hats and treble with the bass gone, from where they sit (`pan`). Returns a
// control: level(v) turns it up or down (0 stops it).
const QUIET = { level() {} };
function leak(secs, { pan = 0, level = 0.5, speaker = false } = {}) {
  if (!live()) return QUIET;
  const t0 = ctx.currentTime + 0.05, end = t0 + secs, fade = gain(1, panTo(pan)), bus = gain(level, fade), hp = filter('highpass', speaker ? 700 : 1900);
  hp.connect(bus);
  const step = 60 / rnd(116, 134) / 2, root = pick([392, 440, 466.16, 523.25]), riff = pick([[0, 0, 7, 0, 5, 0, 3, 5], [0, 3, 0, 3, 7, 5, 3, 0], [0, 7, 5, 7, 0, 10, 7, 5]]);
  for (let i = 0, t = t0; t < end; i++, t += step) {
    burst(t, 0.025, { type: 'highpass', f: 7000, level: i % 2 ? 0.14 : 0.24, to: hp }); // hats
    if (i % 4 === 2) burst(t, 0.07, { type: 'bandpass', f: 2600, Q: 1.2, level: 0.32, to: hp }); // snare
    if (i % 4 === 0) tone(t, 160, 0.09, { level: speaker ? 0.5 : 0.25, to: hp }); // what's left of the kick
    tone(t, root * 2 ** (riff[i % 8] / 12), step * 0.7, { type: 'square', level: 0.05, to: hp });
  }
  fade.gain.setValueAtTime(1, end - 0.4); fade.gain.linearRampToValueAtTime(0, end);
  return { level(v) { bus.gain.setTargetAtTime(v * level, ctx.currentTime, 0.08); } };
}

// ---------- doors and horn ----------
// Opening: three slow beeps, a hiss of air and the slide. Closing: quick beeps over the slide and
// a thump as they shut. `far`: heard from the platform rather than from inside.
function doors(open, { far = false } = {}) {
  if (!live()) return;
  const t = ctx.currentTime + 0.02, to = gain(far ? 0.55 : 1, out), beeps = filter('lowpass', 2800);
  beeps.connect(to);
  const n = open ? 3 : 6, step = open ? 0.32 : 0.16;
  for (let i = 0; i < n; i++) hold(t + i * step, open ? 1040 : 1240, open ? 0.12 : 0.08, { level: 0.045, to: beeps });
  if (open) burst(t, 0.45, { type: 'highpass', f: 3800, level: 0.09, a: 0.015, to });
  const slide = burst(t + 0.05, 1.1, { type: 'bandpass', f: open ? 450 : 1100, Q: 1.3, level: 0.16, a: 0.12, to });
  slide.frequency.setValueAtTime(open ? 450 : 1100, t + 0.05); slide.frequency.linearRampToValueAtTime(open ? 1100 : 450, t + 1.2);
  tone(t + 1.2, 78, 0.2, { level: open ? 0.16 : 0.32, a: 0.004, to });
  burst(t + 1.2, 0.08, { f: 420, level: open ? 0.1 : 0.22, to });
  if (!open) burst(t + 1.25, 0.35, { type: 'highpass', f: 3800, level: 0.06, a: 0.02, to });
}
// Two tones, high then low, each from a pair of slightly detuned reeds.
function horn({ pan = 0, level = 0.6 } = {}) {
  if (!live()) return;
  const t = ctx.currentTime + 0.05, lp = filter('lowpass', 2200, 0.8);
  lp.connect(panTo(pan));
  for (const [f, s, d] of [[370, 0, 0.5], [311, 0.55, 0.75]]) for (const k of [1, 1.006]) hold(t + s, f * k, d, { type: 'sawtooth', level: level * 0.15, to: lp });
}

// ---------- trains ----------
// One train, kept running and steered every frame: traction motors whining up and down with the
// speed, wheels rumbling on the rails, rushing air, brakes squealing at walking pace, the hum of
// the air conditioning, and a clack-clack under each bogie at every rail joint.
class TrainSound {
  constructor(inside) {
    this.inside = inside; this.dist = 0;
    this.bus = gain(0); this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (this.pan) this.bus.connect(this.pan).connect(out); else this.bus.connect(out);
    const to = this.bus;
    this.m1 = osc('sawtooth', 80); this.m2 = osc('sawtooth', 120); this.mf = filter('bandpass', 300, 2.5); this.mg = gain(0, to);
    this.m1.connect(this.mf); this.m2.connect(this.mf); this.mf.connect(this.mg);
    this.gear = osc('sine', 200); this.gg = gain(0, to); this.gear.connect(this.gg);
    this.rf = filter('lowpass', 200, 0.5); this.rg = gain(0, to); noiseB.connect(this.rf).connect(this.rg);
    this.wf = filter('bandpass', 700, 0.6); this.wg = gain(0, to); noiseW.connect(this.wf).connect(this.wg);
    this.sq = osc('sine', 2350); this.wob = osc('sine', 6.5); this.wob.connect(gain(20, this.sq.frequency)); this.sg = gain(0, to); this.sq.connect(this.sg);
    this.hf = filter('lowpass', 240); this.hg = gain(0, to); noiseB.connect(this.hf).connect(this.hg);
    for (const o of [this.m1, this.m2, this.gear, this.sq, this.wob]) o.start();
  }
  // s: { v: speed in m/s, roll: how fast the track goes by on screen, acc: 1 speeding up or -1
  // braking, level, pan, tunnel, doppler (a pitch factor), hum }, or null to fade it away.
  set(s, dt) {
    const t = ctx.currentTime, go = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k);
    if (!s) { go(this.bus.gain, 0, 0.25); this.dist = 0; return; }
    const { v = 0, roll = v, acc = 0, level = 1, pan = 0, tunnel = false, doppler = 1, hum = 0 } = s;
    go(this.bus.gain, level, 0.15);
    if (this.pan) go(this.pan.pan, clamp(pan, -1, 1), 0.1);
    const moving = roll > 0.05 ? 1 : 0, f = (55 + v * 10) * doppler, r = clamp(roll / 30, 0, 1.4);
    go(this.m1.frequency, f); go(this.m2.frequency, f * 1.5 * 1.004); go(this.mf.frequency, f * 2.2);
    go(this.mg.gain, moving * (acc > 0 ? 0.06 : acc < 0 ? 0.035 : 0.012) * Math.min(1, v / 2));
    go(this.gear.frequency, Math.max(30, v * 38 * doppler)); go(this.gg.gain, moving * 0.012 * clamp(v / 45, 0, 1));
    go(this.rf.frequency, 110 + roll * 7 + (tunnel ? 260 : 0)); go(this.rg.gain, r * (this.inside ? (tunnel ? 0.26 : 0.16) : 0.3));
    go(this.wf.frequency, 400 + roll * 12); go(this.wg.gain, clamp(roll / 60, 0, 1) * (this.inside ? (tunnel ? 0.1 : 0.04) : 0.14));
    go(this.sg.gain, moving && acc < 0 && v > 0.3 && v < 5 ? 0.03 * (1 - v / 5) : 0, 0.05);
    go(this.hg.gain, hum * 0.12);
    if (roll > 4) {
      this.dist += roll * dt;
      const L = this.inside ? 25 : 20;
      if (this.dist >= L) {
        this.dist %= L;
        const lv = 1.1 * Math.min(1, r * 1.5) * (tunnel ? 1.3 : 1);
        for (const d of [0, 2.6, 15, 17.6]) burst(t + d / roll, 0.045, { type: 'bandpass', f: 1250, Q: 0.9, level: lv * rnd(0.75, 1), to: this.bus });
      }
    }
  }
}
const trains = new Map();

function unlock() { if (enabled && (ctx || init())) sync(); }
export const sound = {
  get on() { return enabled; },
  // From a click or key press: sets up the audio the first time, and wakes it up.
  unlock,
  setOn(on) {
    enabled = on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ }
    if (on) unlock(); else sync();
  },
  announce, say, doors, horn, leak,
  // A train's running sound, every frame: 'ride' for the one you're on, any other key for one
  // seen from the platform. null fades it out.
  train(key, state, dt) {
    if (!live()) return;
    let tr = trains.get(key);
    if (!tr) { if (!state) return; tr = new TrainSound(key === 'ride'); trains.set(key, tr); }
    tr.set(state, dt);
  },
};
