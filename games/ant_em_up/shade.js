// The glossy cartoon look: soft two-tone light, crisp highlights, neon reflections and coloured rim light.
import * as THREE from 'three';

const c3 = (h) => new THREE.Color(h);
// shared by every fighter material, set by the stage
export const L = {
  uKeyDir: { value: new THREE.Vector3(0.45, 0.75, 0.8).normalize() }, uKey: { value: c3('#fff1dc').multiplyScalar(1.12) },
  uSky: { value: c3('#6a5cff').multiplyScalar(0.34) }, uGround: { value: c3('#ff4fa0').multiplyScalar(0.22) },
  uRimA: { value: c3('#ff3fa4').multiplyScalar(1.7) }, uRimB: { value: c3('#35e0ff').multiplyScalar(1.7) },
  uRimADir: { value: new THREE.Vector3(-0.85, 0.25, -0.5).normalize() }, uRimBDir: { value: new THREE.Vector3(0.85, 0.35, -0.5).normalize() },
  uEnv: { value: null }, uEnvK: { value: 1 },
};

const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vN, vW; varying vec4 vC; varying vec2 vUvF;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec4 worldPosition = modelMatrix*vec4(transformed,1.);
  #include <shadowmap_vertex>
  vN = inverseTransformDirection(transformedNormal, viewMatrix); vW = worldPosition.xyz; vC = color; vUvF = uv;
}`;

const FRAG = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform vec3 uA, uB, uShade, uSpecC, uKeyDir, uKey, uSky, uGround, uRimA, uRimB, uRimADir, uRimBDir, uFlashC, uGlow;
uniform float uRough, uSpec, uRefl, uRim, uSoft, uWarm, uEnvK, uFlash, uCoat, uAlpha; uniform samplerCube uEnv;
varying vec3 vN, vW; varying vec4 vC; varying vec2 vUvF;
#ifdef FACE
uniform sampler2D uFace; uniform vec4 uMouth;
vec4 decal(){ vec2 q = vec2(vUvF.x,1.-vUvF.y); if(q.x<=.004||q.y<=.004||q.x>=.996||q.y>=.996) return vec4(0.); return texture2D(uFace, uMouth.xy+q*uMouth.zw); }
#endif
#ifdef EYE
uniform vec4 uLidL, uLidR, uGaze; uniform float uSpin, uLash; uniform vec3 uIrisA, uIrisB, uIrisC, uInk, uLidC;
float h21(vec2 p){ return fract(sin(dot(floor(p*7.+.5),vec2(12.99,78.23)))*43758.5); }
vec3 hexes(vec2 p){ vec2 r = vec2(1.,1.732), h = r*.5, a = mod(p,r)-h, b = mod(p-h,r)-h, g = dot(a,a)<dot(b,b)?a:b, q = abs(g); return vec3(p-g, .5-max(dot(q,normalize(r)),q.x)); }
// a compound eye: facets, a pupil that follows you, two painted lights and lids. glow comes back as light to add on top
vec3 eyeArt(out vec3 glow){
  float right = step(1.5,vUvF.x); vec2 p = vec2(vUvF.x-2.*right, 1.-vUvF.y)*2.-1., s = vec2(right>.5?-p.x:p.x, p.y); vec4 lid = right>.5?uLidR:uLidL;
  float len = length(p), aa = fwidth(p.y)*1.2+.004, kind = uGaze.w;
  vec3 c = mix(uIrisC,uIrisB,smoothstep(-.80,-.05,p.y)); c = mix(c,uIrisA,smoothstep(.0,.80,p.y));
  vec3 hx = hexes(p*(7.2-1.6*len*len)); c *= (.88+.26*h21(hx.xy))*mix(.70,1.,smoothstep(.02,.11,hx.z)); c = mix(c, uInk, smoothstep(.70,.98,len)*.85);
  glow = vec3(0.); vec2 q = p-vec2(uGaze.x,uGaze.y-.02); q.x *= 1.12; float r = uGaze.z, d = length(q);
  if(kind<2.5){ c += uIrisC*.42*exp(-pow((d-r-.09)/.07,2.)); c = mix(c, uInk, 1.-smoothstep(r-aa,r+aa,d)); c += uIrisB*.22*smoothstep(r*.95,r*.60,d)*smoothstep(-r*.10,-r*.85,q.y); }
  else if(kind<3.5){ float a = atan(p.y,s.x), w = fract(a/6.2832+len*2.6-uSpin); c = mix(uIrisC, uInk, smoothstep(.5-aa*2.6,.5+aa*2.6,abs(w-.5)*2.)); }
  else { float a = atan(q.x,q.y), b = abs(mod(a+.6283,1.2566)-.6283), m = .2586/(.2586*cos(b)+.644*sin(b)); c = mix(c, uInk, 1.-smoothstep(.80,.86,d)); c = mix(c, vec3(1.,.93,.55), 1.-smoothstep(-.02,.02,d-.70*m)); glow += vec3(.5,.35,.05)*(1.-smoothstep(-.02,.02,d-.70*m)); }
  if(kind<2.5||kind>3.5){ float g1 = 1.-smoothstep(.9,1.05,length((s-vec2(-.30,.36))*mat2(.82,-.57,.57,.82)/vec2(.26,.17))), g2 = 1.-smoothstep(.85,1.1,length((s-vec2(.34,-.44))/vec2(.10,.085))); c = mix(c,vec3(1.),max(g1,g2*.85)); glow += vec3(.35)*g1; }
  // lids, with a thick inked edge
  float up = lid.x+lid.z*p.x+lid.w*(1.-p.x*p.x), lo = -lid.y-lid.z*.30*p.x, ink = .085+.05*smoothstep(-.6,1.,p.x)*(1.+uLash);
  if(kind>.5&&kind<1.5){ up = -9.; lo = 9.; } if(kind>1.5&&kind<2.5){ up = -9.; lo = 9.; }
  float shut = max(smoothstep(up-aa,up+aa,p.y), smoothstep(-lo-aa,-lo+aa,-p.y)), edge = max(smoothstep(up-ink-aa,up-ink+aa,p.y), smoothstep(-lo-.045-aa,-lo-.045+aa,-p.y));
  vec3 skin = uLidC*mix(.82,1.18,smoothstep(up,up+.5,p.y)); c = mix(c, uInk, max(edge,shut)); c = mix(c, skin, shut); c = mix(c, uInk, step(up,lo)*(1.-smoothstep(ink*.5-aa,ink*.5+aa,abs(p.y-up)))); glow *= 1.-max(edge,shut);
  if(kind>.5&&kind<2.5){ float l = kind<1.5 ? abs(p.y-.24+.72*p.x*p.x)*.72/(1.+abs(p.x)*.4) : min(abs(p.y-(p.x+.52)*.56),abs(p.y+(p.x+.52)*.56))*.88; float on = kind<1.5 ? 1.-smoothstep(.66,.72,abs(p.x)) : smoothstep(-.60,-.54,p.x)*(1.-smoothstep(.50,.58,p.x)); c = mix(uLidC, uInk, (1.-smoothstep(.085-aa,.085+aa,l))*on); c = mix(c, uInk, smoothstep(.80,.98,len)*.6); }
  return c;
}
#endif
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition-vW), H = normalize(uKeyDir+V), R = reflect(-V,N);
  #ifdef DOUBLE_SIDED
  if(!gl_FrontFacing) N = -N;
  #endif
  float ao = vC.r, nl = dot(N,uKeyDir), nv = clamp(dot(N,V),0.,1.), sh = getShadowMask();
  vec3 base = mix(uA,uB,vC.g);
  #ifdef EYE
  vec3 glow; base = eyeArt(glow);
  #endif
  // two tones with a soft join; creases and cast shadows fall into the shade tone
  float t = smoothstep(-uSoft, uSoft, nl - .06 - (1.-ao)*.45); t = min(t, smoothstep(.15,.75,sh));
  vec3 lit = base*uKey, dark = base*uShade; vec3 col = mix(dark, lit, t);
  col += base*uWarm*vec3(1.,.22,.10)*(t*(1.-t))*1.7;
  float up = N.y*.5+.5; col += base*mix(uGround,uSky,up)*(.55+.45*ao);
  col *= mix(vec3(.50,.40,.55), vec3(1.), smoothstep(.0,.85,ao));
  // highlights: a tight core with a soft skirt
  float a = max(uRough*uRough,.004), nh = max(dot(N,H),0.), ggx = a*a/(3.1416*pow(nh*nh*(a*a-1.)+1.,2.));
  float hi = min(ggx*.25,6.)*smoothstep(-.05,.25,nl)*mix(.15,1.,t);
  float fr = pow(1.-nv,5.);
  vec3 env = textureLod(uEnv, R, uRough*6.).rgb*uEnvK; float occ = smoothstep(.15,.9,ao);
  col += uSpecC*hi*uSpec + env*uSpecC*(uRefl+(1.-uRefl)*fr*.8)*occ*step(.0001,uRefl);
  #ifdef COAT
  vec3 e2 = textureLod(uEnv,R,1.7).rgb*uEnvK; float ch = smoothstep(.55,.75,min(pow(nh,420.)*1.2,1.)); col += (e2*(.05+.95*fr)*uCoat*occ + ch*uCoat*1.5*step(0.,nl));
  #endif
  // neon rims from behind
  float e = 1.-nv, ra = smoothstep(.0,.55,dot(N,uRimADir)), rb = smoothstep(.0,.55,dot(N,uRimBDir)), rim = smoothstep(.42,.78,e);
  col += (uRimA*ra+uRimB*rb)*rim*uRim*(.25+.75*ao)*(.35+.65*base+.15);
  #ifdef FACE
  vec4 d = decal(); float fl = mix(.62,1.04,t);
  col = col*(1.-d.a) + d.rgb*mix(vec3(.80,.72,.98),vec3(1.),t)*fl + uSpecC*min(hi*uSpec,.5)*.06*d.a;
  #endif
  #ifdef EYE
  col += base*.22 + glow;
  #endif
  col += uGlow*base;
  col = mix(col, uFlashC*(1.05+.35*e), uFlash*(.30+.70*smoothstep(.05,.85,e)));
  gl_FragColor = vec4(col, uAlpha);
  #ifdef PREVIEW
  #include <colorspace_fragment>
  #endif
}`;

// a: main colour, b: the colour the sculpt's tint fades to, shade: the shadow side
const M = (a, b, shade, o = {}) => ({ a, b, shade, spec: 0.5, specC: '#ffffff', rough: 0.4, refl: 0.04, rim: 0.8, soft: 0.16, warm: 0, coat: 0, glow: 0, ...o });
const EYE = M('#ffffff', '#ffffff', '#9a86c8', { eye: true, rough: 0.12, spec: 1.0, refl: 0.05, coat: 1.1, rim: 0.7, soft: 0.3 });
export const LOOKS = {
  anton: {
    head: M('#d4560c', '#ffc27c', '#6b1a18', { face: true, rough: 0.26, spec: 0.7, refl: 0.05, coat: 0.7, rim: 0.9, soft: 0.2, warm: 0.35 }),
    amber: M('#d4560c', '#ffc27c', '#6b1a18', { rough: 0.22, spec: 0.9, refl: 0.07, coat: 0.9, rim: 0.95, soft: 0.2, warm: 0.35 }),
    plate: M('#3a121c', '#d4560c', '#1c0818', { rough: 0.2, spec: 1.0, refl: 0.10, coat: 1, rim: 1.0, soft: 0.2 }),
    gaster: M('#251019', '#c04a10', '#120716', { rough: 0.15, spec: 1.1, refl: 0.13, coat: 1.1, rim: 1.0, soft: 0.2 }),
    dark: M('#33121c', '#ffb23a', '#190a18', { rough: 0.38, spec: 0.6, refl: 0.05, rim: 0.9 }),
    horn: M('#3a141c', '#f79a24', '#1b0a18', { rough: 0.18, spec: 1.1, refl: 0.12, coat: 1, rim: 1.0 }),
    claw: M('#ffe2a8', '#ffe2a8', '#a8543a', { rough: 0.24, spec: 0.8, refl: 0.06, coat: 0.5, rim: 0.8 }),
    eye: EYE,
  },
  dotto: {
    head: M('#1d121b', '#1d121b', '#100914', { rough: 0.22, spec: 0.9, refl: 0.08, coat: 0.9, rim: 1.0 }),
    black: M('#1d121b', '#1d121b', '#100914', { rough: 0.16, spec: 1.1, refl: 0.11, coat: 1, rim: 1.0 }),
    belly: M('#3a1630', '#ff7a3a', '#1c0a20', { rough: 0.24, spec: 0.8, refl: 0.08, coat: 0.7, rim: 0.9, soft: 0.22 }),
    lip: M('#ffe9cf', '#ffe9cf', '#a07a96', { face: true, rough: 0.3, spec: 0.6, refl: 0.04, coat: 0.5, rim: 0.8, soft: 0.2 }),
    neck: M('#5a1e2a', '#5a1e2a', '#260c1e', { rough: 0.35, spec: 0.6, refl: 0.05, rim: 0.9 }),
    skin: M('#e8582c', '#e8582c', '#6e1a30', { rough: 0.42, spec: 0.4, refl: 0.03, rim: 0.8, soft: 0.2, warm: 0.3 }),
    shell: M('#e3121f', '#ff5a2a', '#6d0626', { rough: 0.14, spec: 1.2, refl: 0.10, coat: 1.25, rim: 0.9, soft: 0.2 }),
    white: M('#fff4e4', '#fff4e4', '#8d749c', { rough: 0.3, spec: 0.6, refl: 0.05, coat: 0.6, soft: 0.2 }),
    palp: M('#241420', '#ffbe3a', '#120914', { rough: 0.18, spec: 1.1, refl: 0.10, coat: 1, rim: 1.1 }),
    horn: M('#2a1520', '#ffb23a', '#140a16', { rough: 0.2, spec: 1.0, refl: 0.10, coat: 0.9, rim: 1.0 }),
    tarsus: M('#e8582c', '#e8582c', '#6e1a30', { rough: 0.24, spec: 0.9, refl: 0.07, coat: 0.9, rim: 0.9, soft: 0.2, warm: 0.3 }),
    claw: M('#ffe9cf', '#ffe9cf', '#9a5a5a', { rough: 0.24, spec: 0.8, refl: 0.06, coat: 0.5, rim: 0.8 }),
    wing: M('#a9dcff', '#ff5fb4', '#7a78e8', { rough: 0.2, spec: 0.8, refl: 0.2, alpha: 0.6, glow: 0.25, rim: 1.4, both: true }),
    eye: EYE,
  },
};

const lin = (h) => new THREE.Color(h);
export function material(m, { preview = false, face = null } = {}) {
  const defines = {}; if (m.coat) defines.COAT = 1; if (m.face && face) defines.FACE = 1; if (m.eye && face) defines.EYE = 1; if (preview) defines.PREVIEW = 1;
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {
    uA: { value: lin(m.a) }, uB: { value: lin(m.b) }, uShade: { value: new THREE.Color() }, uSpecC: { value: lin(m.specC) },
    uRough: { value: m.rough }, uSpec: { value: m.spec }, uRefl: { value: m.refl }, uRim: { value: m.rim }, uSoft: { value: m.soft }, uWarm: { value: m.warm }, uCoat: { value: m.coat }, uGlow: { value: new THREE.Color(m.glow, m.glow, m.glow) }, uAlpha: { value: m.alpha ?? 1 },
    uFlash: { value: 0 }, uFlashC: { value: lin('#ffffff') },
  }]);
  // the shade tone is given as a finished colour, so turn it into a multiplier of the main colour
  const A = lin(m.a), S = lin(m.shade); u.uShade.value.setRGB(S.r / Math.max(A.r, 0.004), S.g / Math.max(A.g, 0.004), S.b / Math.max(A.b, 0.004)); for (const k of 'rgb') u.uShade.value[k] = Math.min(u.uShade.value[k], 1.6);
  Object.assign(u, L); if (defines.FACE || defines.EYE) Object.assign(u, face.uniforms);
  const mat = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader: VERT, fragmentShader: FRAG, lights: true, vertexColors: true, transparent: m.alpha !== undefined, depthWrite: m.alpha === undefined, side: m.both ? THREE.DoubleSide : THREE.FrontSide });
  return mat;
}

// The city as the fighters' gloss sees it: a few big neon signs, a moon and a dark skyline.
export function neonEnv(renderer) {
  const s = new THREE.Scene(), add = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 d; void main(){ float h=normalize(d).y; vec3 c=mix(vec3(.10,.035,.16),vec3(.03,.02,.10),smoothstep(0.,.7,h)); c=mix(c,vec3(.34,.07,.26),exp(-abs(h)*7.)*.9); if(h<0.) c=mix(c,vec3(.05,.02,.07),smoothstep(0.,-.35,h)); gl_FragColor=vec4(c,1.); }' })));
  add(7, 12, -16, 5, 3, '#ff3f9e', 3.2); add(6, 14, 16, 5, 1, '#31dcff', 3.0); add(12, 4, 3, 12, 14, '#fff0d8', 4.2); add(3, 9, 8, 4, 16, '#ffd9b0', 1.8); add(9, 2, -7, 8, 15, '#ffb03a', 2.4); add(5, 5, -9, 6, -14, '#b7ff3a', 1.5); add(9, 3, 9, 9, -13, '#ff5a3a', 1.8);
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), cam = new THREE.CubeCamera(0.1, 100, rt);
  cam.update(renderer, s); L.uEnv.value = rt.texture; return rt.texture;
}
