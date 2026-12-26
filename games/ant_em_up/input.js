// Two players' worth of keyboard, gamepad and touch, all turned into the same button masks. Keys can be remapped.
import { B } from './fight.js';

const ACT = B.P | B.K | B.S | B.T | B.X, BIT = { left: B.L, right: B.R, up: B.U, down: B.D, punch: B.P, kick: B.K, special: B.S };
export const ACTIONS = Object.keys(BIT);
export const LABELS = { left: 'Left', right: 'Right', up: 'Jump', down: 'Crouch', punch: 'Punch', kick: 'Kick', special: 'Special' };
export const DEFAULT_KEYS = {
  p1: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], punch: ['KeyF', 'KeyJ'], kick: ['KeyG', 'KeyK'], special: ['KeyH', 'KeyL'] },
  p2: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], punch: ['Comma', 'Numpad1'], kick: ['Period', 'Numpad2'], special: ['Slash', 'Numpad3'] },
  pause: ['Escape', 'KeyP'],
};
export const keyName = (c) => ({ Space: 'Space', Enter: 'Enter', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '\\', Backquote: '`', Minus: '-', Equal: '=', Tab: 'Tab', Backspace: 'Backspace', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter' }[c] || c.replace(/^Key|^Digit/, '').replace('Numpad', 'Num '));

export class Input {
  constructor(S, on) {
    this.S = S; this.on = on; this.held = [0, 0]; this.tap = [0, 0]; this.active = false; this.solo = true; this.mode = 'keys'; this.capture = null; this.keys = new Map(); this.pads = []; this.T = { stick: 0, btn: new Map(), tap: 0 }; this.wasPad = []; this.stale = [];
    addEventListener('keydown', (e) => {
      if (this.capture) { if (e.repeat || ['MetaLeft', 'MetaRight', 'F5', 'F11', 'F12'].includes(e.code)) return; e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; } if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!this.active) { if (this.S.keys.pause.includes(e.code) && e.code !== 'Escape' && !e.repeat) on('unpause', e); return; }
      if (this.S.keys.pause.includes(e.code)) { e.preventDefault(); if (!e.repeat) on('pause'); return; } if (e.target.closest?.('button, a, input, select') && (e.code === 'Space' || e.code === 'Enter')) return;
      const L = this.find(e.code); if (!L.length) return; e.preventDefault(); if (e.repeat) return; this.setMode('keys'); this.keys.set(e.code, L); for (const [p, b] of L) this.tap[p] |= b;
    }, true);
    addEventListener('keyup', (e) => { this.keys.delete(e.code); }, true); addEventListener('blur', () => this.clear()); this.touch();
  }
  // which player and button a key belongs to. On your own you may steer with either set of direction keys
  find(code) { const L = []; for (const a of ACTIONS) { if (this.S.keys.p1[a].includes(code)) L.push([0, BIT[a]]); if (this.S.keys.p2[a].includes(code)) { if (!this.solo) L.push([1, BIT[a]]); else if (!L.length && ['left', 'right', 'up', 'down'].includes(a)) L.push([0, BIT[a]]); } } return L; }
  setMode(m) { if (this.mode === m) return; this.mode = m; document.body.classList.toggle('touching', m === 'touch'); this.on('mode', m); }
  clear() { this.keys.clear(); this.held = [0, 0]; this.tap = [0, 0]; this.T.stick = 0; this.T.btn.clear(); this.T.tap = 0; }

  touch() {
    const $ = (i) => document.getElementById(i), st = $('stick'), knob = st.firstElementChild; let id = null; const move = (e) => { const r = st.getBoundingClientRect(), R = r.width * 0.36; let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; const d = Math.hypot(x, y) || 1, k = Math.min(1, R / d); knob.style.transform = `translate(${x * k}px,${y * k}px)`; const was = this.T.stick; let m = 0; if (d > R * 0.34) { x /= d; y /= d; if (x > 0.42) m |= B.R; if (x < -0.42) m |= B.L; if (y > 0.46) m |= B.D; if (y < -0.62 && d > R * 0.6) m |= B.U; } this.T.stick = m; this.T.tap |= m & ~was; };
    st.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; st.setPointerCapture(id); this.setMode('touch'); move(e); }); st.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); }); const end = (e) => { if (e.pointerId !== id) return; id = null; this.T.stick = 0; knob.style.transform = ''; }; st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    const bits = { P: B.P, K: B.K, S: B.S, X: B.X }; for (const b of document.querySelectorAll('#touch [data-b]')) { const m = bits[b.dataset.b]; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); this.setMode('touch'); this.T.btn.set(e.pointerId, m); this.T.tap |= m; b.classList.add('down'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, (e) => { this.T.btn.delete(e.pointerId); b.classList.remove('down'); }); }
    addEventListener('contextmenu', (e) => { if (this.active && e.target.closest('#c, #touch')) e.preventDefault(); }); if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) this.setMode('touch'); addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setMode('touch'); }, true);
  }
  // one mask per gamepad
  pad(g) { const b = (i) => g.buttons[i]?.pressed || g.buttons[i]?.value > 0.5, x = g.axes[0] || 0, y = g.axes[1] || 0; let m = 0; if (x < -0.45 || b(14)) m |= B.L; if (x > 0.45 || b(15)) m |= B.R; if (y < -0.6 || b(12)) m |= B.U; if (y > 0.5 || b(13)) m |= B.D; if (b(2)) m |= B.P; if (b(0)) m |= B.K; if (b(1) || b(3)) m |= B.S; if (b(4) || b(6)) m |= B.T; if (b(5) || b(7)) m |= B.X; return m; }
  poll() { // once a picture: read the pads, whether or not a fight is on. A button that worked a menu does nothing in the fight until it is let go
    const G = navigator.getGamepads && document.hasFocus() ? [...navigator.getGamepads()].filter((g) => g && g.connected && g.buttons.length >= 8 && g.axes.length >= 2) : []; this.pads = G.slice(0, 2).map((g, i) => { const m = this.pad(g), start = !!g.buttons[9]?.pressed, w = this.wasPad[i] || { m: 0, start: false }, fresh = m & ~w.m; this.stale[i] = m & (this.active ? this.stale[i] : ACT); if (m) this.setMode('pad'); this.tap[this.solo ? 0 : i] |= this.active ? fresh : 0; if (start && !w.start) this.on(this.active ? 'pause' : 'padstart'); if (!this.active && fresh) this.on('nav', fresh); this.wasPad[i] = { m, start }; return m & ~this.stale[i]; });
  }
  // what each player is holding, plus anything pressed and let go since last time
  read() { const m = [0, 0]; for (const L of this.keys.values()) for (const [p, b] of L) m[p] |= b; this.pads.forEach((v, i) => { m[this.solo ? 0 : i] |= v; }); m[0] |= this.T.stick | this.T.tap; for (const b of this.T.btn.values()) m[0] |= b; this.T.tap = 0; m[0] |= this.tap[0]; m[1] |= this.tap[1]; this.tap = [0, 0]; for (let i = 0; i < 2; i++) if ((m[i] & (B.L | B.R)) === (B.L | B.R)) m[i] &= ~(B.L | B.R); return m; }
}
