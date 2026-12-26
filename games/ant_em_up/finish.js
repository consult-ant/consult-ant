// The two finishers as little films. For any moment, act() says where each fighter is, what he is doing, and where the camera
// goes. The rules only keep the time (see FINISH in moves.js); nothing in here can change who won.
import { BODY } from './moves.js';

export const MOON = { x: 4.5, y: 12.5, z: -96, r: 6.9 };        // where stage.js paints it
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), io = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k, span = (t, a, b) => clamp((t - a) / (b - a)), GAP = BODY.anton.half + BODY.dotto.half, sin = Math.sin;
const BIG = 3.3;                                                  // how large Dotto is by the time he gets to the moon, so he can still be seen

export function act(F, T, calm, tall) {
  const w = F.f[F.fin.side], l = F.f[1 - F.fin.side], [a, b, shot] = (w.who === 'anton' ? moonshot : flight)(T, w, l, w.face, calm, tall); return { who: F.fin.side ? [b, a] : [a, b], shot };
}
// Anton lifts him, whirls him round and lets go
function moonshot(T, w, l, dir, calm, tall) {
  const ax = l.x - dir * GAP, x = lerp(w.x, ax, io(span(T, 0, 14))), turn = (calm ? 360 : 720) * span(T, 46, 106) ** (calm ? 1.25 : 1.6) * dir, up = io(span(T, 20, 38)), A = { x, y: 0, z: 0, face: dir, yaw: dir * 90 + turn }, D = { face: -dir, yaw: -dir * 90 + turn };
  if (T < 14) Object.assign(A, { clip: 'dash', t: Math.min(8, 3 + T * 0.5), blend: 3 }); else if (T < 106) Object.assign(A, { clip: 'fin_lift', t: T - 14, blend: 3 }); else if (T < 268) Object.assign(A, { clip: 'fin_sling', t: T - 106, blend: 1 }); else Object.assign(A, { clip: 'win', t: T - 268, blend: 8, yaw: 62 * dir });
  if (T < 106) Object.assign(D, { clip: T < 16 ? 'dizzy' : 'aloft', t: T < 16 ? w.t : T - 16, blend: 4, x: lerp(l.x, x, up), y: 1.08 * up, z: 0 });
  else {
    const u = span(T, 106, 178), k = u ** 1.25, s = lerp(1, BIG, k), end = MOON.y - 0.9 * BIG - 0.4, slide = 1.3 * io(span(T, 196, 330)), hit = T - 178; Object.assign(D, { x: lerp(ax + dir * 0.3, MOON.x, k), y: lerp(1.5, end, k) + 2.2 * sin(Math.PI * u) - slide, z: lerp(0, MOON.z + 3.2, k), s });
    if (hit < 0) Object.assign(D, { clip: 'fin_fly', t: T - 106, blend: 5, spin: (calm ? -360 : -1080) * u, yaw: lerp(-dir * 90, dir > 0 ? -180 : 180, u) }); else Object.assign(D, { clip: 'fin_moon', t: hit, blend: 1, yaw: 180, roll: 13 + 9 * Math.exp(-hit / 14) * sin(hit * 0.55), s: BIG * (1 + 0.16 * Math.exp(-hit / 7) * Math.cos(hit * 0.8)) });
  }
  let shot; if (T < 106) shot = { id: 1, x: lerp((w.x + l.x) / 2, ax, 0.7), y: lerp(1.25, 1.55, up), w: 3.7, h: lerp(2.9, 3.6, up), k: 5 };
  else if (T < 142) shot = { id: 2, moon: 0.45, x: ax - dir * 0.2, y: 0.9, z: tall ? 11 : 8.6, k: 3 }; else if (T < 262) shot = { id: 3, moon: 1, x: 0, y: 1.4, z: 9, fit: lerp(19, 15.6, io(span(T, 150, 262))), k: 6 }; else shot = tall ? { id: 4, moon: 0.5, x: ax + 0.2, y: 0.8, z: 9.4, k: 3 } : { id: 4, moon: 0.5, x: ax + 0.75, y: 0.75, z: 5.6, k: 3 };
  return [A, D, shot];
}
// Dotto hugs him, carries him up past the moon and brings him down head first
function flight(T, w, l, dir, calm) {
  const cx = clamp(l.x, -2.4, 2.4), hx = l.x - dir * GAP, top = 8.2, hugX = lerp(w.x, hx, io(span(T, 0, 14))), up = io(span(T, 36, 92)), down = span(T, 112, 136) ** 2, mid = lerp(l.x - dir * GAP * 0.4, lerp(0, cx, io(span(T, 104, 134))), io(span(T, 36, 84))), h = T < 112 ? top * up + 0.12 * sin(T / 5) * up : top * (1 - down), yaw = 360 * io(span(T, 36, 92)) + 720 * span(T, 112, 136), c = Math.cos(yaw * Math.PI / 180), s = sin(yaw * Math.PI / 180), side = cx * dir > 1.6 ? 1 : cx > 1.6 ? -1 : cx < -1.6 ? 1 : -dir, off = 1.5 * side;
  const D = { face: dir, yaw: dir * 90 + yaw * dir, z: 0 }, A = { face: -dir, yaw: -dir * 90 + yaw * dir, z: 0 }, flip = io(span(T, 97, 112));
  if (T < 14) Object.assign(D, { x: hugX, y: 0, clip: 'dash', t: Math.min(8, 3 + T * 0.5), blend: 3 }); else if (T < 136) { const g = lerp(GAP * 0.6, 0.26, io(span(T, 17, 26))); Object.assign(D, { x: mid - dir * g * c, y: h, z: g * s, clip: T < 34 ? 'fin_hug' : T < 112 ? 'fin_carry' : 'fin_dive', t: T < 34 ? T - 14 : T - (T < 112 ? 34 : 112), blend: T < 34 ? 4 : 6 }); }
  else if (T < 172) { const u = span(T, 142, 172); Object.assign(D, { x: lerp(cx - dir * 0.26, cx + off, u), y: 1.25 * 4 * u * (1 - u), face: side > 0 ? -1 : 1, yaw: side > 0 ? -90 : 90, clip: T < 142 ? 'fin_dive' : 'fin_hop', t: T < 142 ? 24 : T - 142, blend: 3 }); } else { const f = side > 0 ? -1 : 1; Object.assign(D, { x: cx + off, y: 0, face: f, yaw: f * (T < 222 ? 90 : 62), clip: T < 222 ? 'fin_dust' : 'win', t: T - (T < 222 ? 172 : 222), blend: T < 222 ? 2 : 8 }); }
  if (T < 16) Object.assign(A, { x: l.x, y: 0, clip: 'dizzy', t: w.t, blend: 4 }); else if (T < 136) { const g = lerp(GAP * 0.4, 0.32, io(span(T, 17, 26))), sq = T < 36 ? 0.04 * sin(T * 0.7) : 0; Object.assign(A, { x: mid + dir * g * c, y: h + 0.16 * span(T, 24, 40) + 0.12 * flip, z: -g * s, clip: 'held', t: T, blend: 4, spin: 180 * flip, s: 1 + sq }); }
  else Object.assign(A, { x: cx, y: -0.66 + 0.05 * Math.exp(-(T - 136) / 6) * Math.cos((T - 136) * 0.9), clip: 'fin_plant', t: T - 136, blend: 2, spin: 180, yaw: -90 - 28 + 6 * sin((T - 136) / 9) * Math.exp(-(T - 136) / 70), face: -1 });
  let shot; if (T < (calm ? 62 : 36)) shot = { id: 1, x: lerp((w.x + l.x) / 2, l.x - dir * 0.3, 0.7), y: 1.2, w: 3.5, h: 2.7, k: 5 };
  else if (T < (calm ? 112 : 126)) { const Y = calm ? top + 0.9 : h + 1.0, X = mid, d = 9.2, q = 1 / d - 1 / (96 + d); shot = { id: 2, x: (X / d - MOON.x / (96 + d)) / q, y: Math.max(1.2, lerp(Y, (Y / d - MOON.y / (96 + d)) / q, up * (1 - down))), w: 3.8, h: 3.8, d, el: 0, k: calm ? 60 : T > 112 ? 24 : 17, whip: !calm }; }
  else shot = { id: 3, x: cx + off * 0.45, y: 0.98, w: lerp(4.6, 3.7, io(span(T, 176, 300))), h: lerp(3.1, 2.55, io(span(T, 176, 300))), k: 6 };
  return [D, A, shot];
}
