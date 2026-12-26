// A fighter's body: loads the Blender model, dresses it in the gloss materials, and poses the skeleton.
// Poses are small tables. Turns are in degrees about the fighter's own axes (x: their left, y: up, z: forwards),
// and hands and feet are placed by position, so feet stay planted whatever the body does.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LOOKS, material } from './shade.js';
import { Face } from './face.js';

const D = Math.PI / 180, V = (a) => new THREE.Vector3(...a), _q = new THREE.Quaternion(), _e = new THREE.Euler(), Q = () => new THREE.Quaternion();
const a = V([0, 0, 0]), b = V([0, 0, 0]), c = V([0, 0, 0]), d = V([0, 0, 0]);
export const HANDS = ['fist', 'open', 'claw'];
// the same pose seen in a mirror, for a fighter facing the other way
const SIDED = (k) => k.replace(/([LR])$/, (s) => (s === 'L' ? 'R' : 'L'));
export function mirror(p) {
  const o = {}; for (const k in p) { const v = p[k], n = SIDED(k); if (k === 'hands') o[k] = [v[1], v[0]]; else if (!Array.isArray(v) || k === 'face') o[k] = v; else if (/^(at|hand|elbow|knee|mid|bend|aim)/.test(k)) o[n] = [-v[0], v[1], v[2], v[3] || 0]; else if (/^foot/.test(k)) o[n] = [-v[0], v[1], v[2], -(v[3] || 0), v[4] || 0]; else o[n] = [v[0] || 0, -(v[1] || 0), -(v[2] || 0)]; }
  return o;
}
const turn = (r, out) => out.setFromEuler(_e.set((r[0] || 0) * D, (r[1] || 0) * D, (r[2] || 0) * D, 'YXZ'));

export class Puppet {
  static async load(who, url, o = {}) { const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); return new Puppet(who, g.scene, o); }
  constructor(who, scene, o) {
    this.who = who; this.group = new THREE.Group(); this.group.add(scene); this.face = new Face(who, o.faceScale || 1); this.nodes = {}; this.mats = {}; this.B = {}; this.rest = {};
    scene.updateMatrixWorld(true);
    scene.traverse((n) => {
      if (n.isBone) { const p = V([0, 0, 0]), q = Q(), s = V([0, 0, 0]); n.matrixWorld.decompose(p, q, s); this.B[n.name] = n; this.rest[n.name] = { p, q, l: n.position.clone(), iq: q.clone().invert() }; }
      if (n.isMesh) { const m = n.material.name, key = m; this.mats[key] ||= material(LOOKS[who][m] || (console.warn('no look for', m), LOOKS[who].head), { preview: o.preview, face: this.face }); n.material = this.mats[key]; n.castShadow = this.mats[key].transparent === false; n.receiveShadow = true; n.frustumCulled = false; let t = n; while (t.parent && !t.parent.isBone && t.parent !== scene && !/_[LR]$|body|wing/.test(t.name)) t = t.parent; (this.nodes[t.name] ||= []).push(n); }
    });
    this.delta = {}; for (const k in this.B) this.delta[k] = Q(); this.scene = scene; this.hands('fist', 'fist'); this.wings(false);
    const P = (k) => this.rest[k].p; this.len = { arm: P('arm_L').distanceTo(P('fore_L')), fore: P('fore_L').distanceTo(P('hand_L')), arm2: P('arm2_L').distanceTo(P('fore2_L')), fore2: P('fore2_L').distanceTo(P('hand2_L')), thigh: P('thigh_L').distanceTo(P('shin_L')), shin: P('shin_L').distanceTo(P('foot_L')) };
  }
  hands(l, r) { for (const h of HANDS) { for (const n of this.nodes[h + '_L'] || []) n.visible = h === l; for (const n of this.nodes[h + '_R'] || []) n.visible = h === r; } }
  world(name, out) { return out.setFromMatrixPosition(this.B[name].matrixWorld); }
  // turn a bone by `dq`, given in the fighter's axes and carried along by its parent
  setDelta(name, dq) { const n = this.B[name]; if (!n) return; const par = this.rest[n.parent?.name]; this.delta[name].copy(dq); n.quaternion.copy(par ? par.iq : _q.identity()).multiply(dq).multiply(this.rest[name].q); }
  // the turn this bone has built up from all its parents, in the fighter's axes
  total(name, out) { out.identity(); for (let n = this.B[name]; n && this.delta[n.name]; n = n.parent) out.premultiply(this.delta[n.name]); return out; }
  local(name, out) { this.B[name].getWorldPosition(out); return this.scene.worldToLocal(out); }
  aim(name, from, to, twist) { const r = Q().setFromUnitVectors(from, to), P = this.total(this.B[name].parent.name, Q()); if (twist) r.multiply(twist); this.setDelta(name, P.invert().multiply(r)); this.B[name].updateMatrixWorld(true); }
  // two-joint reach: puts `end` at target, with the middle joint pushed towards `pole`
  reach(up, low, end, target, pole, l1, l2) {
    this.local(up, a); d.copy(target).sub(a); const L = Math.min(d.length(), (l1 + l2) * 0.999), dir = d.normalize().clone(), k = (l1 * l1 + L * L - l2 * l2) / (2 * L * l1), co = Math.max(-1, Math.min(1, k)), si = Math.sqrt(1 - co * co);
    c.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(); const mid = a.clone().addScaledVector(dir, l1 * co).addScaledVector(c, l1 * si), tip = a.clone().addScaledVector(dir, L), R = this.rest;
    this.swing(up, R[low].p.clone().sub(R[up].p).normalize(), mid.clone().sub(a).normalize(), R[end].p.clone().sub(R[low].p).normalize(), tip.clone().sub(mid).normalize());
    this.swing(low, R[end].p.clone().sub(R[low].p).normalize(), tip.sub(mid).normalize(), R[low].p.clone().sub(R[up].p).normalize().negate(), mid.sub(a).normalize().negate());
  }
  // turn a bone so its rest direction f0 (and side s0) land on f1 and s1
  swing(name, f0, f1, s0, s1) { const basis = (f, s) => { const x = f.clone(), z = x.clone().cross(s); if (z.lengthSq() < 1e-5) z.set(0, 0, 1).cross(x); z.normalize(); const y = z.clone().cross(x); return new THREE.Matrix4().makeBasis(x, y, z); }; const m = basis(f1, s1).multiply(basis(f0, s0).transpose()), r = Q().setFromRotationMatrix(m), P = this.total(this.B[name].parent.name, Q()); this.setDelta(name, P.invert().multiply(r)); this.B[name].updateMatrixWorld(true); }
  // a strike is aimed from the shoulder in the fighter's own directions, however the chest is turned: [x, y, z, how much]
  aimed(t, aim, shoulder) { if (aim && aim[3]) t.lerp(this.local(shoulder, V([0, 0, 0])).add(b.set(aim[0], aim[1], aim[2])), Math.min(1, aim[3])); return t; }
  pose(p) {
    const q = Q(), t = (n, r) => { if (this.B[n]) this.setDelta(n, r ? turn(r, q) : q.identity()); };
    this.scene.updateMatrixWorld(true); const hips = this.B.hips, H = this.rest.hips, root = this.rest[hips.parent.name];
    a.copy(H.p).add(b.set(...(p.at || [0, 0, 0]))); if (root) a.sub(root.p).applyQuaternion(root.iq); hips.position.copy(a);
    for (const n of ['hips', 'spine', 'chest', 'neck', 'head', 'ant1_L', 'ant1_R', 'ant2_L', 'ant2_R', 'palp_L', 'palp_R', 'clav_L', 'clav_R', 'toe_L', 'toe_R', 'shell_L', 'shell_R', 'wing_L', 'wing_R', 'abd1', 'abd2', 'abd3']) t(n, p[n]);
    for (const m of [1, -1]) t(m > 0 ? 'mand_L' : 'mand_R', [0, (p.jaw || 0) * m, 0]);     // jaws swing sideways, as insects' do
    this.scene.updateMatrixWorld(true);
    for (const s of ['L', 'R']) {
      const m = s === 'L' ? 1 : -1, hand = p['hand' + s], foot = p['foot' + s], mid = p['mid' + s] || [0.08 * m, -0.10, 0.20];
      // hands: [x, y, z] from the shoulder's rest place in chest space; elbows drop down and out unless told otherwise
      if (hand) { const cq = this.total('chest', Q()), ch = this.local('chest', V([0, 0, 0])), tgt = this.aimed(V(hand).add(this.rest['arm_' + s].p).sub(this.rest.chest.p).applyQuaternion(cq).add(ch), p['aim' + s], 'arm_' + s), pole = V(p['elbow' + s] || [0.5 * m, -1, -0.3]).applyQuaternion(cq); this.reach('arm_' + s, 'fore_' + s, 'hand_' + s, tgt, pole, this.len.arm, this.len.fore); }
      { const cq = this.total('chest', Q()), ch = this.local('chest', V([0, 0, 0])), tgt = this.aimed(V(mid).add(this.rest['arm2_' + s].p).sub(this.rest.chest.p).applyQuaternion(cq).add(ch), p['aim2' + s], 'arm2_' + s), pole = V(p['bend' + s] || [m, -0.6, -0.2]).applyQuaternion(cq); this.reach('arm2_' + s, 'fore2_' + s, 'hand2_' + s, tgt, pole, this.len.arm2, this.len.fore2); t('hand2_' + s, p['paw' + s]); }
      if (p['wrist' + s]) { this.setDelta('hand_' + s, turn(p['wrist' + s], q)); } else t('hand_' + s);
      // feet: [x, y, z, turn out, pitch] on the floor, x to their left and z forwards
      if (foot) { const r = this.rest['foot_' + s].p, tgt = V([foot[0], r.y + foot[1], foot[2]]), yaw = (foot[3] || 0) * D, pole = V(p['knee' + s] || [Math.sin(yaw) + (p.bow ?? 0.7) * m, 0.35, Math.cos(yaw)]); this.reach('thigh_' + s, 'shin_' + s, 'foot_' + s, tgt, pole, this.len.thigh, this.len.shin); const w = Q().setFromEuler(_e.set((foot[4] || 0) * D, yaw, 0, 'YXZ')), P = this.total('shin_' + s, Q()); this.setDelta('foot_' + s, P.invert().multiply(w)); }
    }
    if (p.hands) this.hands(...p.hands); if (p.face) this.face.set(...p.face); this.scene.updateMatrixWorld(true);
  }
  wings(on) { for (const s of 'LR') for (const n of this.nodes['flight_' + s] || []) n.visible = on; }
  flash(k, col) { for (const m of Object.values(this.mats)) { m.uniforms.uFlash.value = k; if (col) m.uniforms.uFlashC.value.set(col); } }
}
