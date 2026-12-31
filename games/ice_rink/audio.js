// Ice Rink sound. Everything is played live with the Web Audio API, so there are no audio files:
// six short original tunes and the noises of the rink. Browsers only allow sound after a tap or
// key press, so nothing plays until then. Switching sound off is remembered.
const KEY = 'ice-rink-sound';
let ctx = null, out, mus, fx, white, on = true, song = null, step = 0, next = 0, cheer = 0;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* storage blocked: sound stays on */ }

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => NOTE[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0) + 12 * (Number(n.slice(-1)) + 1);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const line = (s) => s.trim().split(/[\s|]+/).map((x) => (x === '.' ? null : midi(x)));
const chords = (s) => s.trim().split(/\s*\|\s*/).map((b) => b.split(' ').map(midi));

// Each tune: steps in a bar, one chord a bar, and a melody with one entry a step ('.' rests).
const SONGS = {
  // a fairground-organ waltz
  local: { bpm: 276, bar: 6, chords: chords('C3 E4 G4 C5|A2 E4 A4 C5|F2 F4 A4 C5|G2 F4 G4 B4|E3 E4 G4 B4|A2 E4 A4 C5|D3 F4 A4 D5|G2 F4 G4 B4|C3 E4 G4 C5|E3 G4 B4 E5|F2 F4 A4 C5|F2 F4 Ab4 C5|C3 E4 G4 C5|A2 E4 G4 C#5|D3 F4 G4 B4|C3 E4 G4 C5'),
    tune: line('E5 . G5 . C6 . | B5 . A5 . E5 . | F5 . A5 . C6 . | B5 . . . G5 . | G5 . B5 . E6 . | D6 . C6 . A5 . | A5 . F5 . D5 . | G5 . . . . . | E5 . G5 . C6 . | E6 . D6 . B5 . | C6 . A5 . F5 . | Ab5 . . . C6 . | G5 . E5 . G5 . | A5 . G5 . E5 . | D5 . F5 . B4 . | C5 . . . . .'),
    lead: ['triangle', 0.11, 0.42], comp: ['square', 0.018, [2, 4]], bass: [0], bell: true },
  // a music box in the snow
  square: { bpm: 208, bar: 6, chords: chords('D3 F4 A4 D5|Bb2 F4 Bb4 D5|F2 F4 A4 C5|C3 E4 G4 C5|D3 F4 A4 D5|G2 G4 Bb4 D5|A2 E4 A4 C#5|D3 F4 A4 D5'),
    tune: line('D6 . A5 . F5 . | G5 . F5 . D5 . | C6 . A5 . F5 A5 | G5 . . . E5 . | F5 . A5 . D6 . | Bb5 . A5 . G5 . | A5 . G5 . C#5 . | D5 . . . . .'),
    lead: ['sine', 0.15, 0.9], comp: ['triangle', 0.035, [2, 3, 5]], bass: [0], jingle: [0, 3] },
  // a big, bright show tune
  arena: { bpm: 472, bar: 16, chords: chords('A2 E4 A4 C5|F2 F4 A4 C5|C3 E4 G4 C5|G2 D4 G4 B4|A2 E4 A4 C5|F2 F4 A4 C5|G2 D4 G4 B4|E3 E4 G#4 B4'),
    tune: line('E5 . . E5 . . G5 . A5 . . . G5 . E5 . | C5 . . C5 . . E5 . F5 . . . . . . . | G5 . . G5 . . E5 . G5 . . . C6 . . . | B5 . . A5 . . G5 . D5 . . . . . . . | E5 . . E5 . . G5 . A5 . . . C6 . . . | A5 . . G5 . . F5 . C6 . . . A5 . . . | B5 . . D6 . . B5 . G5 . . . B5 . . . | G#5 . . . B5 . . . E6 . . . . . . .'),
    lead: ['sawtooth', 0.045, 0.3], comp: ['sawtooth', 0.014, [4, 12]], bass: [0, 6, 8, 14], drums: true },
  // a lazy calypso under the sea
  reef: { bpm: 372, bar: 8, chords: chords('F2 A4 C5 F5|Bb2 Bb4 D5 F5|C3 G4 Bb4 E5|F2 A4 C5 F5|D3 A4 D5 F5|G2 Bb4 D5 G5|C3 G4 Bb4 E5|F2 A4 C5 F5'),
    tune: line('C6 . . A5 . . F5 . | G5 . A5 . . Bb5 . . | G5 . . E5 . . C5 . | A5 . G5 . F5 . . . | F5 . . A5 . . D6 . | D6 . C6 . . Bb5 . . | E5 . . G5 . . Bb5 . | A5 . . F5 . . . .'),
    lead: ['sine', 0.13, 0.5], comp: ['triangle', 0.03, [2, 5, 7]], bass: [0, 3, 6], bell: true, brush: true },
  // drifting, with an echo of a space film
  moon: { bpm: 264, bar: 8, chords: chords('E2 G4 B4 F#5|C3 G4 B4 E5|A2 E4 A4 C5|D3 F#4 A4 D5|E2 G4 B4 F#5|C3 G4 B4 E5|F2 A4 C5 E5|B2 F#4 B4 D#5'),
    tune: line('E5 . . . B5 . . . | A5 . G5 . . . E5 . | C6 . . . B5 . A5 . | F#5 . . . . . . . | E5 . . . B5 . . . | D6 . C6 . . . G5 . | A5 . . . C6 . E6 . | D#6 . . . B5 . . .'),
    lead: ['triangle', 0.1, 1.1], comp: ['sine', 0.035, [2, 4, 6]], bass: [0, 5], jingle: [4] },
  // pottering about in the dressing room
  room: { bpm: 216, bar: 8, chords: chords('F2 A3 C4 E4|D3 A3 C4 F4|G2 Bb3 D4 F4|C3 Bb3 E4 G4|F2 A3 C4 E4|Bb2 Bb3 D4 F4|G2 Bb3 D4 F4|C3 Bb3 E4 G4'),
    tune: line('. . A4 . C5 . . E5 | . D5 . . C5 . A4 . | . . Bb4 . D5 . . F5 | . E5 . . . . . . | . . A4 . C5 . . E5 | . F5 . . D5 . Bb4 . | . . G4 . Bb4 . D5 . | C5 . . . . . . .'),
    lead: ['triangle', 0.075, 0.5], comp: ['sine', 0.04, [2, 6]], bass: [0, 5], brush: true },
};

function init() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  ctx = new AC(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = 0.85; out.connect(comp);
  mus = ctx.createGain(); mus.gain.value = 0.6; mus.connect(out); fx = ctx.createGain(); fx.gain.value = 0.9; fx.connect(out);
  white = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setInterval(schedule, 30); return true;
}
const live = () => ctx && on && !document.hidden && ctx.state === 'running';
function unlock() { if (!on || document.hidden) return; if (!ctx && !init()) return; if (ctx.state !== 'running') ctx.resume().catch(() => {}); }
addEventListener('pointerdown', unlock, true); addEventListener('keydown', unlock, true);
document.addEventListener('visibilitychange', () => { if (!ctx) return; (document.hidden ? ctx.suspend() : on ? ctx.resume() : Promise.resolve()).catch(() => {}); });

// ---------- building blocks ----------
function env(p, t, peak, a, d) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(t, f, d, { type = 'sine', level = 0.2, a = 0.005, to = fx, slide = 0, cut = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + a + d);
  env(g.gain, t, level, a, d); let last = o; if (cut) { const l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; o.connect(l); last = l; }
  last.connect(g); g.connect(to); o.start(t); o.stop(t + a + d + 0.05);
}
function burst(t, d, { type = 'bandpass', f = 2000, to2 = 0, Q = 0.8, level = 0.2, a = 0.004, to = fx } = {}) {
  const s = ctx.createBufferSource(), l = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = white; l.type = type; l.Q.value = Q; l.frequency.setValueAtTime(f, t); if (to2) l.frequency.exponentialRampToValueAtTime(to2, t + a + d);
  env(g.gain, t, level, a, d); s.connect(l); l.connect(g); g.connect(to); s.start(t, Math.random() * Math.max(0, 1.9 - a - d)); s.stop(t + a + d + 0.05);
}

// ---------- music: notes are booked a little ahead ----------
function schedule() {
  if (!live() || !song) return; const S = SONGS[song], dt = 60 / S.bpm;
  if (next < ctx.currentTime - 0.2) next = ctx.currentTime + 0.05;
  while (next < ctx.currentTime + 0.14) {
    const t = next, k = step % S.bar, b = Math.floor(step / S.bar) % S.chords.length, ch = S.chords[b], n = S.tune[step % S.tune.length];
    if (n != null) { const [type, v, d] = S.lead; tone(t, hz(n), d, { type, level: v, to: mus, cut: type === 'sawtooth' ? 2600 : 0 }); if (S.bell) tone(t, hz(n + 12), 0.25, { level: 0.022, to: mus }); if (song === 'square') tone(t, hz(n + 12) * 1.003, 0.5, { level: 0.035, to: mus }); if (song === 'arena') tone(t, hz(n - 12), 0.3, { type: 'triangle', level: 0.05, to: mus }); }
    const [ct, cv, at] = S.comp; if (at.includes(k)) for (const m of ch.slice(1)) tone(t, hz(m), song === 'arena' ? 0.16 : 0.22, { type: ct, level: cv, to: mus, cut: 1800 });
    if (S.bass.includes(k)) tone(t, hz(ch[0]), 0.34, { type: 'triangle', level: 0.17, to: mus });
    if (S.jingle && S.jingle.includes(k)) for (const q of [0, 0.05]) burst(t + q, 0.05, { type: 'highpass', f: 7500, level: 0.022, to: mus });
    if (S.brush && k % 4 === 2) burst(t, 0.09, { f: 3800, level: 0.022, to: mus });
    if (S.drums) { if (k % 8 === 0) tone(t, 130, 0.14, { slide: 45, level: 0.26, to: mus }); if (k === 4 || k === 12) burst(t, 0.11, { f: 1900, level: 0.075, to: mus }); if (k % 4 === 2) burst(t, 0.035, { type: 'highpass', f: 8000, level: 0.032, to: mus }); }
    next += dt; step++;
  }
}
export function music(id) { if (song === id) return; song = id; step = 0; next = ctx ? ctx.currentTime + 0.08 : 0; }
export function hush(k = 1) { if (ctx) mus.gain.setTargetAtTime(0.6 * k, ctx.currentTime, 0.12); }

// ---------- effects ----------
function applause(t, len, level) { const n = Math.round(len * 34 * (0.4 + level)); for (let i = 0; i < n; i++) { const k = Math.random(); burst(t + k * len, 0.018 + Math.random() * 0.02, { f: 900 + Math.random() * 1700, Q: 1.4, level: (0.05 + Math.random() * 0.07) * level * (k < 0.7 ? 1 : (1 - k) / 0.3) }); } }
const FX = {
  tap: (t) => tone(t, 520, 0.05, { type: 'triangle', level: 0.09 }),
  go: (t) => { burst(t, 0.3, { f: 3600, to2: 1500, level: 0.1, a: 0.05 }); },
  jump: (t) => { burst(t, 0.12, { f: 4200, level: 0.13 }); tone(t, 300, 0.2, { slide: 720, type: 'triangle', level: 0.07 }); },
  tick: (t) => tone(t, 1050, 0.06, { type: 'triangle', level: 0.1 }),
  land: (t) => { tone(t, 150, 0.1, { slide: 60, level: 0.24 }); burst(t, 0.3, { f: 3000, to2: 1200, level: 0.13 }); },
  perfect: (t) => { [76, 80, 83, 88].forEach((m, i) => tone(t + i * 0.06, hz(m), 0.4, { type: 'triangle', level: 0.13 })); if (cheer) applause(t + 0.1, 1.2, 0.8); },
  good: (t) => { [76, 83].forEach((m, i) => tone(t + i * 0.07, hz(m), 0.3, { type: 'triangle', level: 0.11 })); if (cheer) applause(t + 0.1, 0.7, 0.45); },
  wobble: (t) => { tone(t, 330, 0.3, { slide: 260, type: 'triangle', level: 0.1 }); burst(t, 0.2, { f: 2400, level: 0.08 }); },
  fall: (t) => { tone(t, 420, 0.32, { slide: 120, type: 'triangle', level: 0.12 }); tone(t + 0.36, 95, 0.16, { slide: 50, level: 0.32 }); burst(t + 0.36, 0.35, { f: 1500, to2: 600, level: 0.16 }); },
  star: (t, i = 0) => tone(t + i * 0.07, hz(88 + [0, 2, 4, 7, 9, 12][i % 6]), 0.16, { level: 0.07 }),
  buy: (t) => { [72, 76, 79, 84, 88].forEach((m, i) => tone(t + i * 0.055, hz(m), 0.32, { type: 'triangle', level: 0.11 })); burst(t + 0.02, 0.1, { type: 'highpass', f: 6000, level: 0.05 }); },
  wear: (t) => { burst(t, 0.16, { f: 1400, to2: 3200, level: 0.09, a: 0.03 }); },
  no: (t) => { tone(t, 220, 0.12, { type: 'triangle', level: 0.1 }); tone(t + 0.1, 185, 0.16, { type: 'triangle', level: 0.1 }); },
  count: (t, last) => tone(t, last ? 880 : 587, last ? 0.45 : 0.16, { type: 'triangle', level: 0.15 }),
  crowd: (t) => { applause(t, 2.8, 1); [72, 76, 79, 84].forEach((m) => tone(t, hz(m), 0.9, { type: 'triangle', level: 0.06, a: 0.03 })); },
  score: (t, i = 0) => { tone(t, hz(72 + i * 4), 0.3, { type: 'triangle', level: 0.13 }); burst(t, 0.05, { f: 2600, level: 0.08 }); },
};
export function sfx(name, arg) { if (live()) FX[name](ctx.currentTime + 0.005, arg); }
export function audience(v) { cheer = v; }
export const isOn = () => on;
export function setOn(v) { on = v; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* not remembered */ } if (on) unlock(); else if (ctx) ctx.suspend().catch(() => {}); }
