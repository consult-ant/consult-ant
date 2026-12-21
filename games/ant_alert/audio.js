// All sound is made live with Web Audio: insect chirps, spits, thuds, alerts and an original march.
const KEY = 'ant-alert-sound';
let ctx = null, sfx = null, mus = null, noise = null, timer = 0, bar = 0, next = 0, playing = false;
const set = { sfx: true, music: true }; try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage blocked */ }
const last = {}, hz = (m) => 440 * 2 ** ((m - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a);
function init() {
  if (ctx) return true; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false; ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(ctx.destination);
  sfx = ctx.createGain(); sfx.connect(comp); mus = ctx.createGain(); mus.connect(comp); const n = ctx.sampleRate; noise = ctx.createBuffer(1, n, n); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; levels(); return true;
}
function levels() { if (!ctx) return; sfx.gain.setTargetAtTime(set.sfx ? 0.75 : 0, ctx.currentTime, 0.02); mus.gain.setTargetAtTime(set.music ? 0.3 : 0, ctx.currentTime, 0.08); }
function out(pan, vol, to = sfx) { const g = ctx.createGain(); g.gain.value = vol; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(to); } else g.connect(to); return g; }
function tone(to, t, f, d, { type = 'sine', v = 0.2, a = 0.004, f2 = 0 } = {}) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); o.connect(g); g.connect(to); o.start(t); o.stop(t + a + d + 0.03); }
function hiss(to, t, d, { type = 'lowpass', f = 900, f2 = 0, q = 0.8, v = 0.3, a = 0.003 } = {}) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random() * 0.5); s.stop(t + a + d + 0.03); }
const chirp = (o, t, a, b, n = 2) => { for (let i = 0; i < n; i++) tone(o, t + i * 0.065, a + i * (b - a) / n, 0.05, { type: 'triangle', v: 0.13, f2: a + (i + 1) * (b - a) / n }); };
const FX = {
  select: (o, t) => chirp(o, t, rnd(880, 1050), rnd(1300, 1500)), order: (o, t) => chirp(o, t, rnd(1150, 1300), rnd(820, 950), 3), attack: (o, t) => { chirp(o, t, 700, 1250, 3); tone(o, t, 170, 0.12, { type: 'square', v: 0.05 }); },
  click: (o, t) => tone(o, t, 520, 0.03, { type: 'square', v: 0.06 }), deny: (o, t) => { tone(o, t, 190, 0.09, { type: 'square', v: 0.07 }); tone(o, t + 0.1, 150, 0.13, { type: 'square', v: 0.07 }); },
  acid: (o, t) => { hiss(o, t, 0.13, { type: 'bandpass', f: 2600, f2: 900, q: 2, v: 0.14 }); tone(o, t, 620, 0.09, { f2: 240, v: 0.05 }); }, bite: (o, t) => { hiss(o, t, 0.035, { type: 'highpass', f: 2600, v: 0.09 }); tone(o, t, rnd(230, 300), 0.04, { type: 'square', v: 0.035 }); }, ram: (o, t) => { tone(o, t, 170, 0.09, { f2: 80, v: 0.18 }); hiss(o, t, 0.04, { f: 1800, v: 0.08 }); },
  horn: (o, t) => { tone(o, t, 120, 0.17, { f2: 50, v: 0.28 }); hiss(o, t, 0.07, { f: 1100, v: 0.14 }); }, mortar: (o, t) => { tone(o, t, 190, 0.2, { f2: 55, v: 0.3 }); hiss(o, t, 0.1, { f: 900, v: 0.2 }); }, drop: (o, t) => tone(o, t, 1100, 0.3, { f2: 320, v: 0.05 }),
  boom: (o, t) => { tone(o, t, 95, 0.32, { f2: 34, v: 0.4 }); hiss(o, t, 0.34, { f: 1300, f2: 160, v: 0.32 }); }, splat: (o, t) => hiss(o, t, 0.08, { type: 'bandpass', f: 1300, f2: 500, q: 1.5, v: 0.08 }), die: (o, t) => { tone(o, t, 900, 0.16, { type: 'triangle', f2: 260, v: 0.08 }); hiss(o, t, 0.08, { f: 1500, v: 0.08 }); },
  raze: (o, t) => { tone(o, t, 80, 0.8, { f2: 26, v: 0.5 }); hiss(o, t, 1.1, { f: 1600, f2: 90, v: 0.42 }); for (let i = 0; i < 6; i++) hiss(o, t + 0.15 + i * rnd(0.07, 0.14), 0.05, { f: rnd(500, 1600), v: 0.12 }); }, dig: (o, t) => { for (let i = 0; i < 5; i++) hiss(o, t + i * 0.075, 0.06, { type: 'bandpass', f: rnd(400, 1100), q: 1.2, v: 0.2 }); tone(o, t + 0.36, 110, 0.18, { f2: 60, v: 0.3 }); },
  sugar: (o, t) => { for (let i = 0; i < 4; i++) tone(o, t + i * 0.045, rnd(2200, 3600), 0.04, { v: 0.035 }); }, ready: (o, t) => { for (const [i, m] of [74, 78, 81].entries()) tone(o, t + i * 0.09, hz(m), 0.16, { type: 'triangle', v: 0.13 }); }, raised: (o, t) => { tone(o, t, hz(81), 0.08, { type: 'triangle', v: 0.1 }); tone(o, t + 0.08, hz(86), 0.12, { type: 'triangle', v: 0.1 }); },
  alarm: (o, t) => { for (let i = 0; i < 3; i++) { tone(o, t + i * 0.26, hz(70), 0.11, { type: 'sawtooth', v: 0.08 }); tone(o, t + i * 0.26 + 0.12, hz(66), 0.11, { type: 'sawtooth', v: 0.08 }); } }, beam: (o, t) => { tone(o, t, 180, 1.6, { type: 'sawtooth', f2: 900, v: 0.09, a: 0.5 }); hiss(o, t + 1.5, 7, { type: 'bandpass', f: 2200, f2: 700, q: 0.7, v: 0.2, a: 0.3 }); tone(o, t + 1.5, 62, 6, { type: 'sawtooth', v: 0.1, a: 0.3 }); },
  win: (o, t) => { for (const [i, m] of [62, 66, 69, 74, 69, 74, 78].entries()) tone(o, t + i * 0.17, hz(m), i === 6 ? 1.2 : 0.2, { type: 'sawtooth', v: 0.1 }); }, lose: (o, t) => { for (const [i, m] of [62, 60, 57, 53, 50].entries()) tone(o, t + i * 0.32, hz(m), 0.5, { type: 'sawtooth', v: 0.1 }); },
};
const GAP = { acid: 0.05, bite: 0.05, splat: 0.05, ram: 0.06, horn: 0.08, die: 0.05, boom: 0.06, mortar: 0.08, sugar: 0.3, alarm: 3, select: 0.08, order: 0.08 };

// ---------- march: D minor, 108 bpm, two eight-bar halves ----------
const S = 60 / 108 / 4; // a sixteenth
const ROOT = [38, 38, 34, 33, 38, 43, 45, 38, 41, 36, 34, 41, 43, 43, 45, 45], CH = { 38: [62, 65, 69], 34: [62, 65, 70], 33: [61, 64, 69], 43: [62, 67, 70], 45: [61, 64, 69], 41: [60, 65, 69], 36: [60, 64, 67] };
const TUNE = [[[0, 74, 3], [3, 74, 1], [4, 77, 2], [8, 76, 2], [10, 74, 2], [12, 69, 4]], [[0, 74, 2], [4, 81, 3], [8, 79, 2], [10, 77, 2], [12, 76, 3]], [[0, 77, 3], [3, 77, 1], [4, 82, 4], [8, 81, 2], [10, 79, 2], [12, 77, 3]], [[0, 76, 4], [6, 73, 2], [8, 76, 2], [12, 69, 4]], [[0, 74, 3], [3, 74, 1], [4, 77, 2], [8, 81, 4], [12, 77, 3]], [[0, 79, 2], [2, 82, 2], [4, 86, 4], [8, 82, 2], [10, 81, 2], [12, 79, 3]], [[0, 81, 3], [3, 79, 1], [4, 76, 3], [8, 73, 2], [10, 76, 2], [12, 79, 3]], [[0, 77, 2], [2, 76, 2], [4, 74, 6]],
  [[0, 72, 6], [8, 69, 2], [10, 72, 2], [12, 77, 4]], [[0, 76, 6], [8, 72, 3], [12, 67, 4]], [[0, 74, 4], [4, 77, 4], [8, 82, 6]], [[0, 81, 3], [4, 79, 2], [6, 77, 2], [8, 72, 6]], [[0, 74, 2], [4, 79, 2], [8, 82, 3], [12, 81, 2], [14, 79, 2]], [[0, 86, 6], [8, 82, 2], [12, 79, 3]], [[0, 81, 3], [3, 81, 1], [4, 81, 2], [8, 85, 4], [12, 81, 3]], [[0, 76, 2], [4, 79, 2], [8, 81, 6]]];
function brass(t, m, d, v) { const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2300, t + 0.05); f.frequency.linearRampToValueAtTime(1100, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.025); g.gain.setValueAtTime(v, t + d * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + d); f.connect(g); g.connect(mus); for (const c of [-5, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = c; o.connect(f); o.start(t); o.stop(t + d + 0.02); } }
function playBar(t, n) {
  const k = n % 32, b = k % 16, r = ROOT[b], full = k >= 8, ch = CH[r];
  for (let i = 0; i < 4; i++) { tone(mus, t + i * 4 * S, hz(i % 2 ? r + 7 : r), 0.2, { type: 'triangle', v: 0.5 }); tone(mus, t + i * 4 * S, hz(r - 12), 0.16, { v: 0.35 }); if (i % 2 === 0) { tone(mus, t + i * 4 * S, 110, 0.13, { f2: 42, v: 0.6 }); } for (const m of ch) tone(mus, t + (i * 4 + 2) * S, hz(m), 0.07, { type: 'square', v: 0.045 }); }
  for (const [i, v] of [[4, 0.22], [6, 0.08], [7, 0.1], [12, 0.24], [14, 0.1], [15, 0.12]]) hiss(mus, t + i * S, 0.09, { type: 'highpass', f: 1700, v }); if (b % 8 === 7) for (let i = 8; i < 16; i++) hiss(mus, t + i * S, 0.05, { type: 'highpass', f: 1700, v: 0.07 + (i - 8) * 0.02 });
  if (full) for (const [p, m, d] of TUNE[b]) { brass(t + p * S, m - 12, d * S * 0.92, 0.13); if (k >= 24) tone(mus, t + p * S, hz(m + 12), d * S * 0.6, { type: 'triangle', v: 0.07 }); }
}
function pump() { if (!ctx || !playing) return; if (next < ctx.currentTime) next = ctx.currentTime + 0.08; while (next < ctx.currentTime + 0.9) { if (set.music) playBar(next, bar); bar++; next += 16 * S; } }
export const sound = {
  unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); },
  play(k, { pan = 0, vol = 1 } = {}) { if (!ctx || !set.sfx || ctx.state !== 'running' || !FX[k] || vol < 0.03) return; const t = ctx.currentTime; if (last[k] && t - last[k] < (GAP[k] ?? 0.03)) return; last[k] = t; FX[k](out(pan, vol), t); },
  music(on) { playing = on; clearInterval(timer); if (on && ctx) { bar = 0; next = 0; pump(); timer = setInterval(pump, 250); } },
  hush(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()); },
  get on() { return { ...set }; },
  toggle(k) { set[k] = !set[k]; try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* storage blocked */ } levels(); return set[k]; },
};
