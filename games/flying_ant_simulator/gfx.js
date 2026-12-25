// Rendering: shared shader inputs, the patch every material goes through (wind, light through leaves,
// haze, garden-wide shadows), the sky, and the picture effects (focus blur, glow, sun rays, grading).
import * as THREE from 'three';
import { clamp, lerp, V3 } from './util.js';
import { noiseTex } from './textures.js';

export const LEVELS = [
  { name: 'Low', px: 0.72e6, msaa: 0, shadow: 1024, near: 70, grass: 0.4, dof: false, rays: false, far: 2048 },
  { name: 'Medium', px: 1.3e6, msaa: 2, shadow: 1536, near: 80, grass: 0.65, dof: true, rays: true, far: 2048 },
  { name: 'High', px: 2.2e6, msaa: 2, shadow: 2048, near: 90, grass: 1, dof: true, rays: true, far: 4096 },
  { name: 'Ultra', px: 5e6, msaa: 4, shadow: 3072, near: 100, grass: 1.7, dof: true, rays: true, far: 4096 },
];

// Light and weather for each time of day. Colours are linear-light strengths, not screen colours.
const C = (r, g, b) => new THREE.Color().setRGB(r, g, b);
export const SKIES = {
  morning: { sun: [-0.62, 0.5, 0.6], sunC: C(5.6, 4.5, 3.1), zen: C(0.16, 0.36, 0.78), hor: C(0.86, 0.9, 0.86), gnd: C(0.16, 0.2, 0.07), amb: C(0.42, 0.55, 0.72), haze: C(0.62, 0.74, 0.8), glow: C(1.5, 1.15, 0.7), fog: 0.000085, cloud: 0.42, wind: 0.35, expo: 0.96 },
  midday: { sun: [0.35, 0.86, 0.42], sunC: C(5.6, 5.1, 4.2), zen: C(0.10, 0.29, 0.74), hor: C(0.68, 0.84, 0.98), gnd: C(0.17, 0.2, 0.08), amb: C(0.42, 0.56, 0.78), haze: C(0.6, 0.76, 0.9), glow: C(1.0, 0.9, 0.7), fog: 0.00006, cloud: 0.5, wind: 0.6, expo: 1.0 },
  afternoon: { sun: [-0.55, 0.62, -0.32], sunC: C(5.7, 4.7, 3.4), zen: C(0.11, 0.3, 0.74), hor: C(0.78, 0.86, 0.9), gnd: C(0.18, 0.19, 0.08), amb: C(0.42, 0.53, 0.72), haze: C(0.64, 0.74, 0.8), glow: C(1.3, 1.0, 0.65), fog: 0.00007, cloud: 0.46, wind: 0.5, expo: 0.92 },
  golden: { sun: [-0.86, 0.3, 0.32], sunC: C(6.6, 3.9, 1.75), zen: C(0.17, 0.27, 0.56), hor: C(1.15, 0.78, 0.48), gnd: C(0.2, 0.15, 0.06), amb: C(0.42, 0.44, 0.58), haze: C(0.86, 0.66, 0.48), glow: C(1.5, 0.86, 0.36), fog: 0.00008, cloud: 0.5, wind: 0.2, expo: 0.98 },
  rain: { sun: [-0.3, 0.8, 0.35], sunC: C(0.75, 0.82, 0.9), zen: C(0.2, 0.25, 0.31), hor: C(0.42, 0.48, 0.52), gnd: C(0.09, 0.12, 0.07), amb: C(0.42, 0.5, 0.58), haze: C(0.36, 0.43, 0.47), glow: C(0.05, 0.05, 0.05), fog: 0.0006, cloud: 1, wind: 1.25, expo: 1.15 },
};

export const U = {
  uTime: { value: 0 }, uSunDir: { value: V3(0, 1, 0) }, uSunCol: { value: C(1, 1, 1) }, uSkyAmb: { value: C(1, 1, 1) }, uGndAmb: { value: C(1, 1, 1) }, uFogCol: { value: C(1, 1, 1) }, uFogSun: { value: C(1, 1, 1) }, uFogD: { value: 0.0002 },
  uNoise: { value: null }, uField: { value: null }, uFarSh: { value: null }, uFarM: { value: new THREE.Matrix4() }, uNear: { value: new THREE.Vector4(0, 0, 0, 90) }, uWind: { value: new THREE.Vector4(0.8, 0.6, 0.5, 0) }, uAnt: { value: new THREE.Vector4(0, 0, 0, 0) }, uWet: { value: 0 }, uIndoor: { value: 0 },
};
export const COMMON = /* glsl */`
uniform float uTime, uFogD, uWet, uIndoor; uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uFogCol, uFogSun; uniform sampler2D uNoise, uField, uFarSh; uniform mat4 uFarM; uniform vec4 uNear, uWind, uAnt;
`;
export const HAZE = /* glsl */`
vec3 haze(vec3 c, vec3 wp){ vec3 v = wp - cameraPosition; float d = length(v); v /= d; float f = (1. - exp(-d*uFogD*(1.+.8*exp(-max(wp.y,0.)*.006)))) * (1.-uIndoor); float s = max(dot(v,uSunDir),0.); return mix(c, uFogCol + uFogSun*(.25*pow(s,3.)+.6*pow(s,24.)), min(f,.93)); }
`;
const FAR = /* glsl */`
float farShadow(vec3 wp){ vec3 q = (uFarM*vec4(wp,1.)).xyz; if(q.x<.002||q.y<.002||q.x>.998||q.y>.998) return 1.; vec2 px = 1./vec2(textureSize(uFarSh,0)); float s=0.; vec2 f = fract(q.xy/px-.5), b=(floor(q.xy/px-.5)+.5)*px;
  float a00=step(q.z-.0009,texture2D(uFarSh,b).r), a10=step(q.z-.0009,texture2D(uFarSh,b+vec2(px.x,0.)).r), a01=step(q.z-.0009,texture2D(uFarSh,b+vec2(0.,px.y)).r), a11=step(q.z-.0009,texture2D(uFarSh,b+px).r);
  s = mix(mix(a00,a10,f.x),mix(a01,a11,f.x),f.y); return s; }
`;
export const SWAY = /* glsl */`
vec2 sway(vec2 b, float y, float k){ float ph = dot(b, vec2(.021,.017)); y = max(y,0.); float a = k*uWind.z*y*y/(y+60.); return uWind.xy*a*(.6+.6*sin(uTime*1.3+ph)+.25*sin(uTime*2.9+ph*2.3)) + vec2(-uWind.y,uWind.x)*a*.3*sin(uTime*1.7+ph*1.4); }
`;
// the same sway in plain JS, so landing pads move with their flowers
export function swayAt(bx, bz, y, k, out) {
  const W = U.uWind.value, t = U.uTime.value, ph = bx * 0.021 + bz * 0.017, a = k * W.z * y * y / (y + 60), s = a * (0.6 + 0.6 * Math.sin(t * 1.3 + ph) + 0.25 * Math.sin(t * 2.9 + ph * 2.3)), p = a * 0.3 * Math.sin(t * 1.7 + ph * 1.4);
  out.x = W.x * s - W.y * p; out.z = W.y * s + W.x * p; return out;
}
// and the small bob of leaves and petals (flutter, in patch below): its height in y, its slope in x and z
export const FLUTTER = 0.5;
export function flutterAt(x, z, out) { const a = FLUTTER * 0.5 * U.uWind.value.z, p = U.uTime.value * 4 + x * 0.4 + z * 0.31, c = a * Math.cos(p); out.x = c * 0.4; out.y = a * Math.sin(p); out.z = c * 0.31; return out; }

// sway: how far it bends in the wind; trans: light shining through (leaves, petals); amb: sky light for
// Lambert materials; vHead/vBegin/fColor: extra GLSL; flutter: small leaf movement
export function patch(mat, o = {}) {
  mat.fog = false;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = COMMON + SWAY + 'varying vec3 vWP;\n' + (o.vHead || '') + '\n' + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vBegin || ''}`)
      .replace('#include <beginnormal_vertex>', o.vNormal || '#include <beginnormal_vertex>')
      .replace('#include <project_vertex>', /* glsl */`
        vec4 wPos = vec4(transformed,1.); vec2 swB = modelMatrix[3].xz;
        #ifdef USE_INSTANCING
        wPos = instanceMatrix*wPos; swB = (modelMatrix*instanceMatrix[3]).xz; float swY = wPos.y - instanceMatrix[3].y;
        #else
        float swY = wPos.y;
        #endif
        wPos = modelMatrix*wPos;
        ${o.sway ? `wPos.xz += sway(swB, swY, ${o.sway.toFixed(4)});` : ''}
        ${o.flutter ? `wPos.y += ${o.flutter.toFixed(3)}*uWind.z*sin(uTime*4.+wPos.x*.4+wPos.z*.31)*.5;` : ''}
        ${o.vWorld || ''}
        vWP = wPos.xyz; vec4 mvPosition = viewMatrix*wPos; gl_Position = projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', '#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = wPos;\n#endif');
    let f = s.fragmentShader;
    if (!mat.isMeshDepthMaterial) {
      const lights = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
        { vec3 fd = vWP - uNear.xyz; fd -= uSunDir*dot(fd,uSunDir); float fw = smoothstep(.72,.92,length(fd)/uNear.w); if(fw>0.) directLight.color *= mix(1., farShadow(vWP), fw); }`);
      f = COMMON + 'varying vec3 vWP;\n' + HAZE + FAR + (o.fHead || '') + '\n' + f
        .replace('#include <color_fragment>', `#include <color_fragment>\n${o.fColor || ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fNormal || ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, roughnessFactor*.45, uWet);\n${o.fRough || ''}`)
        .replace('#include <lights_fragment_begin>', lights + (o.trans ? `
        { float back = max(-dot(normal,directLight.direction),0.), thru = pow(max(dot(-geometryViewDir,directLight.direction),0.),5.); reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1.05,1.12,.55)*directLight.color*(back*.34+thru*.55)*${o.trans.toFixed(3)}; }` : '') + (o.amb ? `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); reflectedLight.indirectDiffuse += diffuseColor.rgb*mix(uGndAmb,uSkyAmb,wn.y*.5+.5)*${(+o.amb).toFixed(3)}; }` : '') + '\n' + (o.fLight || '') + '\n')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 sq = abs(vWP - vec3(-1650.,100.,-960.)); float si = smoothstep(1.,14.,150.-sq.x)*smoothstep(1.,14.,105.-sq.z)*step(sq.y,150.); if(si>0.){ float lit = .2 + .5*exp(-distance(vWP,vec3(-1505.,80.,-950.))*.016) + .28*exp(-distance(vWP,vec3(-1670.,126.,-858.))*.02); reflectedLight.indirectDiffuse *= mix(1., lit, si); reflectedLight.indirectSpecular *= mix(1., lit*.6, si); } }`)
        .replace('#include <opaque_fragment>', `${o.fOut || ''}\n#include <opaque_fragment>`)
        .replace('#include <fog_fragment>', o.nohaze ? '' : 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vWP); if(!(dot(gl_FragColor.rgb,vec3(1.))<1e4)) gl_FragColor.rgb = vec3(0.);');
    }
    s.fragmentShader = f;
  };
  const key = JSON.stringify({ ...o, uniforms: 0 }); mat.customProgramCacheKey = () => key; return mat;
}
export const depthFor = (o) => patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), { sway: o.sway, flutter: o.flutter, vHead: o.vHead, vBegin: o.vBegin, vWorld: o.vWorld, uniforms: o.uniforms });

// ---------- sky ----------
const SKY_F = /* glsl */`
uniform vec3 uZen, uHor, uSunDir, uSunCol, uFogCol, uFogSun, uGnd; uniform float uCloud, uTime, uDisc; uniform sampler2D uNoise; varying vec3 vD;
float dens(vec2 p){ float n = texture2D(uNoise,p*.11).r*.62 + texture2D(uNoise,p*.31+.3).r*.28 + texture2D(uNoise,p*.9).b*.14; return n; }
void main(){ vec3 d = normalize(vD); float h = max(d.y,0.), s = max(dot(d,uSunDir),0.);
  vec3 c = mix(uHor, uZen, 1.-pow(1.-h,3.2)); c = mix(uFogCol, c, smoothstep(0.,.2,h));
  c += uFogSun*(.22*pow(s,4.)+.7*pow(s,40.)); 
  if(d.y>.005){ vec2 p = d.xz/(d.y+.16)*1.15 + uTime*vec2(.0016,.0009); float lo = 1.02-uCloud*.86, n = dens(p), k = smoothstep(lo-.14, lo+.12, n)*smoothstep(.01,.16,d.y);
    float sh = clamp((n-dens(p+uSunDir.xz*.09))*3.2+.62,0.,1.); vec3 lit = uSunCol*.19+uHor*.34, dk = mix(uZen,uHor,.6)*.55+uSunCol*.02; vec3 cc = mix(dk, lit, sh) + uSunCol*.16*pow(s,8.)*(1.-k); c = mix(c, cc, k*.9); }
  c += uSunCol*uDisc*smoothstep(.9991,.9997,s)*14.;
  if(d.y<0.) c = mix(uFogCol, uGnd, smoothstep(0.,-.12,d.y)*uDisc0);
  gl_FragColor = vec4(c,1.); }`;
export class Sky {
  constructor(renderer) {
    this.u = { uZen: { value: null }, uHor: { value: null }, uGnd: { value: null }, uCloud: { value: 0.4 }, uDisc: { value: 1 }, uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uNoise: U.uNoise };
    const mk = (env) => new THREE.ShaderMaterial({ uniforms: env ? { ...this.u, uDisc: { value: 0 } } : this.u, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); gl_Position = p; }', fragmentShader: SKY_F.replace('uDisc0', env ? '1.' : '0.') });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 32), mk(false)); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.env = new THREE.Scene(); this.env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), mk(true)));
    this.pm = new THREE.PMREMGenerator(renderer); this.maps = {};
  }
  set(name, scene) {
    const S = SKIES[name]; this.name = name; this.u.uZen.value = S.zen; this.u.uHor.value = S.hor; this.u.uGnd.value = S.gnd.clone().multiplyScalar(1.4); this.u.uCloud.value = S.cloud;
    U.uSunDir.value.set(...S.sun).normalize(); U.uSunCol.value.copy(S.sunC); U.uSkyAmb.value.copy(S.amb); U.uGndAmb.value.copy(S.gnd).multiplyScalar(1.15); U.uFogCol.value.copy(S.haze); U.uFogSun.value.copy(S.glow); U.uFogD.value = S.fog; U.uWind.value.z = S.wind;
    this.maps[name] ||= this.pm.fromScene(this.env, 0, 0.1, 100).texture; scene.environment = this.maps[name]; scene.environmentIntensity = 0.95; return S;
  }
}

// ---------- picture effects ----------
const VS = 'out vec2 v; void main(){ v = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(v*2.-1.,0.,1.); }';
const pass = (frag, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;' + VS, fragmentShader: 'precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;\n' + frag, uniforms, depthTest: false, depthWrite: false });
const DEPTH = 'uniform sampler2D uD; uniform vec2 uNF; float lin(vec2 p){ float z = texture(uD,p).r*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); } uniform vec4 uFoc; float coc(float d){ return clamp(smoothstep(uFoc.x*5.,uFoc.x*5.+uFoc.y,d)*uFoc.z, 0., 1.) - uFoc.w*(1.-smoothstep(uFoc.x*.12,uFoc.x*.55,d)); }\n';
export class Post {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); this.tri = new THREE.Mesh(g, null); this.tri.frustumCulled = false; this.scene.add(this.tri);
    const T = () => ({ value: null }), foc = { value: new THREE.Vector4(6, 1500, 0.3, 0.7) }, nf = { value: new THREE.Vector2() }; this.foc = foc.value; this.nf = nf.value;
    this.grade = { expo: { value: 1 }, vig: { value: 0.25 }, tint: { value: new THREE.Vector3(1, 1, 1) }, sat: { value: 1.08 }, fade: { value: 0 }, wash: { value: new THREE.Vector4(0, 0, 0, 0) }, bloom: { value: 0.09 }, rays: { value: 0.5 } };
    this.m = {
      half: pass(DEPTH + 'uniform sampler2D uC; uniform vec2 px; void main(){ vec3 c = min(texture(uC,v+px*vec2(-.5,-.5)).rgb,vec3(24.))+min(texture(uC,v+px*vec2(.5,-.5)).rgb,vec3(24.))+min(texture(uC,v+px*vec2(-.5,.5)).rgb,vec3(24.))+min(texture(uC,v+px*vec2(.5,.5)).rgb,vec3(24.)); o = vec4(c*.25, coc(lin(v))); }', { uC: T(), uD: T(), uNF: nf, uFoc: foc, px: { value: new THREE.Vector2() } }),
      dof: pass('uniform sampler2D uC; uniform vec2 px; uniform float R; void main(){ vec4 c = texture(uC,v); float cc = abs(c.a), n = fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); vec3 s = c.rgb*.6; float w = .6, near=0.; for(int i=0;i<26;i++){ float r = sqrt((float(i)+.5)/26.), a = float(i)*2.39996+n*6.283; vec4 q = texture(uC, v+vec2(cos(a),sin(a))*r*R*px); float qc = q.a<0. ? -q.a : min(q.a,cc); float k = smoothstep(r-.18,r+.02,qc); float lum = 1.+min(dot(q.rgb,vec3(.3))*.35,2.); s += q.rgb*k*lum; w += k*lum; if(q.a<0.) near += k; } o = vec4(s/w, max(cc, min(near/9.,1.))); }', { uC: T(), px: { value: new THREE.Vector2() }, R: { value: 8 } }),
      down: pass('uniform sampler2D uC; uniform vec2 px; uniform float uT; void main(){ vec3 c = texture(uC,v).rgb*4.; c += texture(uC,v+px*vec2(-1.,-1.)).rgb+texture(uC,v+px*vec2(1.,-1.)).rgb+texture(uC,v+px*vec2(-1.,1.)).rgb+texture(uC,v+px*vec2(1.,1.)).rgb; c/=8.; if(uT>0.){ float l = dot(c,vec3(.25,.6,.15)); c *= smoothstep(uT*.5,uT*2.,l); } o = vec4(c,1.); }', { uC: T(), px: { value: new THREE.Vector2() }, uT: { value: 0 } }),
      up: pass('uniform sampler2D uC, uB; uniform vec2 px; void main(){ vec3 c = vec3(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) c += texture(uC,v+px*vec2(i,j)).rgb*float((2-abs(i))*(2-abs(j))); o = vec4(c/16. + texture(uB,v).rgb,1.); }', { uC: T(), uB: T(), px: { value: new THREE.Vector2() } }),
      rays: pass(DEPTH + 'uniform sampler2D uC; uniform vec3 uS; void main(){ vec2 d = (uS.xy-v); d *= min(1., .75/max(length(d),.001)); vec3 s = vec3(0.); float n = fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))); for(int i=0;i<22;i++){ float t = (float(i)+n)/22.; vec2 p = v+d*t; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) continue; float sky = step(.99995,texture(uD,p).r); vec3 q = min(texture(uC,p).rgb,vec3(6.)); s += sky*q*(1.-t*.6)*smoothstep(.9,.0,distance(p,uS.xy)); } o = vec4(s/22.*uS.z,1.); }', { uC: T(), uD: T(), uNF: nf, uFoc: foc, uS: { value: V3() } }),
      // smooths any stepped edges the renderer leaves, then sharpens a touch
      fxaa: pass(`uniform sampler2D uC; uniform vec2 px; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
        void main(){ vec3 M = texture(uC,v).rgb; float m = L(M), a = L(texture(uC,v+px*vec2(-1.,-1.)).rgb), b = L(texture(uC,v+px*vec2(1.,-1.)).rgb), c = L(texture(uC,v+px*vec2(-1.,1.)).rgb), d = L(texture(uC,v+px).rgb), lo = min(m,min(min(a,b),min(c,d))), hi = max(m,max(max(a,b),max(c,d))); if(hi-lo < max(.04,hi*.11)){ vec3 s = texture(uC,v+px*vec2(0.,-1.)).rgb+texture(uC,v+px*vec2(0.,1.)).rgb+texture(uC,v+px*vec2(-1.,0.)).rgb+texture(uC,v+px*vec2(1.,0.)).rgb; o = vec4(clamp(M+(M-s*.25)*.35,0.,1.),1.); return; }
          vec2 r = vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float k = max((a+b+c+d)*.03125,.0078), q = 1./(min(abs(r.x),abs(r.y))+k); r = clamp(r*q,vec2(-8.),vec2(8.))*px; vec3 A = .5*(texture(uC,v-r*.1667).rgb+texture(uC,v+r*.1667).rgb), B = A*.5+.25*(texture(uC,v-r*.5).rgb+texture(uC,v+r*.5).rgb); float l = L(B); o = vec4(l<lo||l>hi?A:B,1.); }`, { uC: T(), px: { value: new THREE.Vector2() } }),
      comp: pass(`uniform sampler2D uC, uH, uB, uR; uniform float expo, vig, sat, fade, bloom, rays, uDof, uAsp; uniform vec3 tint; uniform vec4 wash;
        vec3 aces(vec3 c){ c = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a = c*(c+.0245786)-.000090537, b = c*(.983729*c+.432951)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
        void main(){ vec3 c = texture(uC,v).rgb; if(uDof>.5){ vec4 h = texture(uH,v); c = mix(c,h.rgb,smoothstep(.06,.4,h.a)); }
          c += texture(uB,v).rgb*bloom + texture(uR,v).rgb*rays; c *= expo*tint; vec2 q = (v-.5)*vec2(min(uAsp,1.4),1.); c *= 1.-vig*smoothstep(.25,.95,length(q)*1.25);
          c = aces(c*1.25); float l = dot(c,vec3(.2126,.7152,.0722)); c = mix(vec3(l),c,sat); c = mix(c, wash.rgb, wash.a*smoothstep(.1,.85,length(q)*1.2)); c *= 1.-fade; c = mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
          o = vec4(c + (fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))-.5)/255., 1.); }`, { uC: T(), uH: T(), uB: T(), uR: T(), uDof: { value: 1 }, uAsp: { value: 1 }, ...this.grade }),
    };
  }
  size(w, h, L) {
    this.dispose(); this.L = L; this.w = w; this.h = h; const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, mk = (k) => new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)), opt);
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: L.msaa, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.ldr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.half = mk(2); this.dof = mk(2); this.ray = mk(4); this.dn = [4, 8, 16, 32, 64].map(mk); this.upT = [4, 8, 16, 32].map(mk); this.list = [this.ldr, this.main, this.half, this.dof, this.ray, ...this.dn, ...this.upT];
  }
  dispose() { for (const t of this.list || []) { t.depthTexture?.dispose(); t.dispose(); } }
  blit(m, to) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const r = this.r, M = this.m, L = this.L; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.nf.set(camera.near, camera.far); const D = this.main.depthTexture, C = this.main.texture; M.half.uniforms.uC.value = C; M.half.uniforms.uD.value = D; M.half.uniforms.px.value.set(1 / this.w, 1 / this.h); this.blit(M.half, this.half);
    if (L.dof) { M.dof.uniforms.uC.value = this.half.texture; M.dof.uniforms.px.value.set(1 / this.half.width, 1 / this.half.height); M.dof.uniforms.R.value = this.h / 130; this.blit(M.dof, this.dof); }
    let src = this.half; this.dn.forEach((t, i) => { M.down.uniforms.uC.value = src.texture; M.down.uniforms.px.value.set(1 / src.width, 1 / src.height); M.down.uniforms.uT.value = i ? 0 : 1.6; this.blit(M.down, t); src = t; });
    for (let i = 3; i >= 0; i--) { M.up.uniforms.uC.value = src.texture; M.up.uniforms.uB.value = this.dn[i].texture; M.up.uniforms.px.value.set(1 / src.width, 1 / src.height); this.blit(M.up, this.upT[i]); src = this.upT[i]; }
    const s = this._s ||= V3(); s.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.getWorldPosition(this._c ||= V3())).project(camera); const vis = s.z < 1 ? clamp(1.5 - Math.max(Math.abs(s.x), Math.abs(s.y)) * 0.8) : 0, on = L.rays && vis > 0;
    if (on) { const u = M.rays.uniforms; u.uC.value = this.half.texture; u.uD.value = D; u.uS.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, vis); this.blit(M.rays, this.ray); } else { r.setRenderTarget(this.ray); r.clear(); }
    const u = M.comp.uniforms; u.uC.value = C; u.uH.value = this.dof.texture; u.uB.value = src.texture; u.uR.value = this.ray.texture; u.uDof.value = L.dof ? 1 : 0; u.uAsp.value = this.w / this.h; this.blit(M.comp, this.ldr); M.fxaa.uniforms.uC.value = this.ldr.texture; M.fxaa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.blit(M.fxaa, null); r.shadowMap.autoUpdate = auto;
  }
}

// ---------- renderer, sun and the baked garden-wide shadow ----------
export class Gfx {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setClearColor(0x000000, 1); r.info.autoReset = false;
    U.uNoise.value = noiseTex(); this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(62, 1, 0.15, 7000); this.sky = new Sky(r); this.scene.add(this.sky.mesh); this.post = new Post(r);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target); this.level = 2; this.scale = 1; this.noFar = []; this.hud = [];
    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; U.uFarSh.value = blank;
  }
  setLevel(i) { this.level = i; const L = LEVELS[i], s = this.sun.shadow; s.mapSize.set(L.shadow, L.shadow); if (s.map) { s.map.depthTexture?.dispose(); s.map.dispose(); s.map = null; } const c = s.camera; c.left = c.bottom = -L.near; c.right = c.top = L.near; c.near = 1; c.far = 2600; c.updateProjectionMatrix(); s.bias = -0.00012; s.normalBias = 0.09; s.radius = 1.6; U.uNear.value.w = L.near; this.resize(); }
  resize() { const L = LEVELS[this.level], w = innerWidth, h = innerHeight, k = Math.min(devicePixelRatio || 1, Math.sqrt(L.px / (w * h)), 2) * this.scale; this.renderer.setPixelRatio(k); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post.size(Math.max(2, Math.floor(w * k)), Math.max(2, Math.floor(h * k)), L); }
  setSky(name) { const S = this.sky.set(name, this.scene); this.sun.color.copy(S.sunC); this.sun.intensity = 1; this.post.grade.expo.value = S.expo; this.bakeFar(); return S; }
  bakeFar() { // one picture of the whole garden from the sun, used for shadows beyond the sharp ones near the ant
    const N = LEVELS[this.level].far; if (this.far?.width !== N) { this.far?.depthTexture.dispose(); this.far?.dispose(); this.far = new THREE.WebGLRenderTarget(N, N, { depthTexture: new THREE.DepthTexture(N, N, THREE.UnsignedIntType) }); }
    const c = new THREE.OrthographicCamera(-2700, 2700, 2100, -2100, 1, 9000), d = U.uSunDir.value; c.position.copy(d).multiplyScalar(4500); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld(); const hid = []; this.scene.traverse((m) => { if ((m.isMesh || m.isPoints) && m.visible && !m.userData.far) { hid.push(m); } }); for (const m of hid) m.layers.disable(0);
    const r = this.renderer, om = this.scene.overrideMaterial; this.scene.overrideMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); const au = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setRenderTarget(this.far); r.clear(); r.render(this.scene, c); r.setRenderTarget(null); r.shadowMap.enabled = au; this.scene.overrideMaterial = om; for (const m of hid) m.layers.enable(0);
    U.uFarSh.value = this.far.depthTexture; U.uFarM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  }
  // centre the sharp shadows on a point, moving in whole texels so edges do not shimmer
  aimSun(p) {
    const L = LEVELS[this.level], d = U.uSunDir.value, z = this._z ||= V3(), x = this._x ||= V3(), y = this._y ||= V3(); z.copy(d); x.set(0, 1, 0).cross(z).normalize(); y.copy(z).cross(x); const t = (2 * L.near) / L.shadow, a = Math.round(p.dot(x) / t) * t, b = Math.round(p.dot(y) / t) * t, c = p.dot(z);
    const T = this.sun.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, c); this.sun.position.copy(T).addScaledVector(z, 1500); this.sun.target.updateMatrixWorld(); U.uNear.value.set(T.x, T.y, T.z, L.near);
  }
  render() { this.renderer.info.reset(); this.post.render(this.scene, this.camera); }
}
