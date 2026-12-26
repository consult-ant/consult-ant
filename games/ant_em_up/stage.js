// The rooftop: Blender-drawn layers of insect city hung at their real distances so they slide past each other, with the
// living parts on top: sky, winking windows, beetle traffic, rain, the crowd, and a wet tin roof that mirrors it all.
import * as THREE from 'three';
import { L } from './shade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = (h) => new THREE.Color(h);
const PLAIN = 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
const NOISE = /* glsl */`
float h11(float n){ return fract(sin(n)*43758.5453); } float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vn(p); p = p*2.03+7.1; a *= .5; } return s; }`;
// shared by everything in the scene behind the fighters. dim: how far the lights are down for a super; beat: the music
export const T = { uTime: { value: 0 }, uDim: { value: 0 }, uBeat: { value: 0 } };
const DIM = 'c *= 1.-uDim*.82;';
export const CROWD = 8;

const quad = (w, h) => new THREE.PlaneGeometry(w, h);
const shader = (vert, frag, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: 'uniform float uTime, uDim, uBeat; varying vec2 vU; varying vec3 vW;\n' + NOISE + frag, uniforms: { ...T, ...uniforms }, ...o });
// textures are multiplied by their see-through part, so edges stay clean when they shrink
const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const GLOW = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

function layer(map, w, h, z, bottom, { haze, k, boost, cells, order }) {
  const m = new THREE.Mesh(quad(w, h), shader(PLAIN, /* glsl */`
    uniform sampler2D map; uniform vec3 uHaze; uniform float uK, uBoost; uniform vec2 uCells;
    void main(){ vec4 t = texture2D(map,vU); if(t.a<.004) discard; vec3 c = t.rgb; float l = max(c.r,max(c.g,c.b)), lit = smoothstep(.80,.98,l)*step(.95,t.a);
      vec2 q = floor(vU*uCells); float id = h21(q), wink = h21(q+floor(uTime*.22+id*9.)); c *= mix(1., mix(.42,1.,smoothstep(.08,.2,wink)), lit*smoothstep(.45,.62,c.g));     // now and then somebody turns a light off
      c *= 1.+lit*(uBoost+.25*uBeat); c = mix(c, uHaze*t.a, uK*(1.-.62*smoothstep(.0,.75,vU.y))); ${DIM} gl_FragColor = vec4(c,t.a); }`,
    { map: { value: map }, uHaze: { value: C(haze) }, uK: { value: k }, uBoost: { value: boost }, uCells: { value: new THREE.Vector2(...cells) } }, PRE));
  m.position.set(0, bottom + h / 2, z); m.renderOrder = order; return m;
}

export class Stage {
  static async load(base, step = () => {}) {
    const tl = new THREE.TextureLoader(), names = ['far', 'mid', 'near', 'crowd']; let n = 0; const tex = await Promise.all(names.map(async (k) => { const t = await tl.loadAsync(`${base}${k}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; step(++n / names.length); return t; })); return new Stage(Object.fromEntries(names.map((k, i) => [k, tex[i]])));
  }
  constructor(tex) {
    const G = this.group = new THREE.Group(); this.jump = 0; this.tex = tex; const add = (m) => { m.frustumCulled = false; G.add(m); return m; };
    // sky: dusk glow, slow clouds, stars, and a honeycomb moon
    this.honey = { value: 0 }; const sky = add(new THREE.Mesh(quad(260, 64), shader(PLAIN, /* glsl */`uniform float uHoney;
      float hex(vec2 p){ vec2 r = vec2(1.,1.732), h = r*.5, a = mod(p,r)-h, b = mod(p-h,r)-h, g = abs(dot(a,a)<dot(b,b)?a:b); return .5-max(dot(g,normalize(r)),g.x); }
      void main(){ vec2 p = vW.xy; float y = vU.y; vec3 c = mix(vec3(.60,.09,.22),vec3(.115,.022,.19),smoothstep(.16,.44,y)); c = mix(c,vec3(.014,.010,.066),smoothstep(.34,.72,y)); c += vec3(.60,.17,.05)*exp(-pow((y-.27)*8.,2.));
        vec2 s = floor(p*1.5); float st = h21(s); vec2 f = fract(p*1.5)-.5-(vec2(h11(st*91.),h11(st*37.))-.5)*.6; c += vec3(1.,.9,1.)*smoothstep(.085,.0,length(f))*step(.86,st)*(.6+.4*sin(uTime*(1.+st*3.)+st*40.))*smoothstep(.45,.8,y);
        vec2 m = p-vec2(4.5,12.5); float d = length(m)/6.9, r = smoothstep(1.,.985,d); vec3 mc = mix(vec3(1.35,1.02,.66),vec3(1.05,.62,.42),smoothstep(-.9,.9,-m.y/6.9)); mc *= mix(.80,1.,smoothstep(.02,.09,hex(m*.62)))*(.86+.24*vn(m*.5+3.)); mc *= 1.-.25*smoothstep(.7,1.,d);
        c = mix(c, mc, r); c += vec3(.95,.42,.34)*exp(-max(d-1.,0.)*3.2)*.42*(1.-r);
        float cl = fbm(vec2(p.x*.045+uTime*.006, p.y*.16)), k = smoothstep(.46,.78,cl)*smoothstep(.98,.55,y); c = mix(c, mix(vec3(.16,.04,.22),vec3(.92,.28,.36),smoothstep(.46,.22,y)*.8+.15*cl), k*.55);
        // somebody has been thrown at it: the comb is broken and the honey runs
        if(uHoney>0.&&d<1.6){ vec2 q = m+vec2(0.,.4); float a = atan(q.y,q.x), g = min(1.,uHoney*5.), b = length(q)-(3.5+1.1*vn(vec2(cos(a),sin(a))*2.6+4.))*g; for(int i=0;i<7;i++){ float f = float(i), x = (f-3.)*1.02+.5*(h11(f+2.)-.5), w = .26+.20*h11(f*5.+3.), L = (2.8+4.6*h11(f*7.+1.))*smoothstep(.12,1.,uHoney); vec2 e = q-vec2(x,0.); e.y += clamp(-e.y,0.,L); float s = length(e)-w*(.8+.5*smoothstep(L-1.,L,-q.y)); float h = clamp(.5+.5*(s-b)/.55,0.,1.); b = mix(s,b,h)-.55*h*(1.-h); }
          float in_ = smoothstep(.05,-.05,b); c *= 1.-.45*smoothstep(.5,0.,b)*(1.-in_)*step(d,1.); vec3 hn = mix(vec3(1.45,.62,.05),vec3(.72,.20,.02),smoothstep(-1.5,-.0,b)); hn += vec3(1.1,.95,.6)*smoothstep(.10,.02,abs(b+.34))*smoothstep(.0,.8,dot(normalize(q+.001),normalize(vec2(-.6,.8)))); hn *= .92+.16*vn(q*1.3); c = mix(c, hn, in_*g); }
        ${DIM} gl_FragColor = vec4(c,1.); }`, { uHoney: this.honey }, { depthWrite: false })));
    sky.position.set(0, 8, -96); sky.renderOrder = -20;
    add(layer(tex.far, 86, 26.9, -70, -7.6, { haze: '#6a1f6c', k: 0.58, boost: 0.7, cells: [340, 90], order: -18 })); this.traffic(-52, 26, 2.2, 13, 1.0, -17, 0.55);
    add(layer(tex.mid, 49, 18.7, -40, -3.5, { haze: '#451458', k: 0.36, boost: 1.0, cells: [300, 100], order: -15 })); this.traffic(-26, 16, 1.6, 6.4, 0.8, -13, 1);
    add(layer(tex.near, 21.6, 5.9, -15, -0.25, { haze: '#260c3e', k: 0.26, boost: 1.0, cells: [160, 50], order: -11 }));
    this.audience(add); this.roof(add); this.weather(add); this.front(add);
  }
  // headlights of beetles on their way home, along a few invisible lanes
  traffic(z, wide, lo, hi, size, order, k) {
    const n = 22, g = new THREE.InstancedBufferGeometry(); g.index = quad(1, 1).index; g.setAttribute('position', quad(1, 1).attributes.position); g.setAttribute('uv', quad(1, 1).attributes.uv); const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const lane = i % 5; a.set([Math.random(), lo + (hi - lo) * (lane / 4) + (Math.random() - 0.5) * 0.5, (lane % 2 ? 1 : -1) * (0.030 + 0.012 * Math.random()), Math.random()], i * 4); } g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...T, uW: { value: wide * 1.7 }, uS: { value: size }, uK: { value: k } }, ...PRE, vertexShader: 'attribute vec4 aI; uniform float uTime, uW, uS; varying vec2 vU; varying float vD, vR; void main(){ float x = (fract(aI.x+uTime*aI.z*.55)*2.-1.)*uW; vD = sign(aI.z); vR = aI.w; vU = uv*2.-1.; vec3 p = position*vec3(1.7,1.35,1.)*uS*(.8+.6*aI.w); p.x += x; p.y += aI.y+sin(uTime*1.7+aI.w*40.)*.18; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }', fragmentShader: `uniform float uDim, uTime, uK; varying vec2 vU; varying float vD, vR; void main(){ vec2 p = vec2(vU.x*vD, vU.y), q = p-vec2(-.06,-.12); q = mat2(.97,.24,-.24,.97)*q; float body = 1.-smoothstep(.93,1.,length(q/vec2(.34,.20))), head = 1.-smoothstep(.9,1.,length((p-vec2(.29,-.05))/vec2(.11,.12))), flap = sin(uTime*46.+vR*9.)*.5+.5, wa = mix(.35,1.25,flap); vec2 w = p-vec2(-.05,.04); w = mat2(cos(wa),-sin(wa),sin(wa),cos(wa))*w; float wing = 1.-smoothstep(.8,1.,length((w-vec2(-.05,.30))/vec2(.13,.34))); vec2 e = p-vec2(-.10,.06); e = mat2(.82,-.57,.57,.82)*e; float cas = 1.-smoothstep(.9,1.,length((e-vec2(-.06,.22))/vec2(.12,.26))); vec3 shell = vR<.34?vec3(.55,.05,.09):vR<.67?vec3(.05,.38,.32):vec3(.42,.12,.50); vec3 c = mix(vec3(.05,.02,.07), vec3(.20,.10,.24), smoothstep(-.1,.18,q.y)); float a = max(body,head); c *= a; c = mix(c, shell*(.55+.8*smoothstep(.0,.45,p.y)), cas*(1.-body)); a = max(a,cas); c += vec3(.45,.55,.9)*wing*(1.-a)*.35; float hd = exp(-dot(p-vec2(.40,-.08),p-vec2(.40,-.08))*170.)*3.2, tl = exp(-dot(p-vec2(-.41,-.14),p-vec2(-.41,-.14))*260.)*2.4, beam = smoothstep(.40,.46,p.x)*smoothstep(1.,.42,p.x)*(1.-smoothstep(.3,1.,abs(p.y+.08)/(.02+(p.x-.36)*.28)))*.30; c += vec3(1.,.86,.55)*(hd+beam)+vec3(1.,.10,.28)*tl; ${DIM} gl_FragColor = vec4(c*uK,a*uK); }` })); m.position.z = z; m.frustumCulled = false; m.renderOrder = order; this.group.add(m);
  }
  // a ruler for a barrier, and a crowd hanging over it
  audience(add) {
    const N = 30, g = new THREE.InstancedBufferGeometry(), q = quad(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const a = new Float32Array(N * 4), b = new Float32Array(N * 4); let last = -1; for (let i = 0; i < N; i++) { const back = i < N / 2, k = back ? i : i - N / 2; let who = Math.floor(Math.random() * CROWD); if (who === last) who = (who + 3) % CROWD; last = who; a.set([(k - (N / 2 - 1) / 2) * 1.02 + (back ? 0.5 : 0) + (Math.random() - 0.5) * 0.24, back ? 0.52 : 0.16, back ? -8.1 : -7.2, who], i * 4); b.set([Math.random(), 0.8 + Math.random() * 0.5, Math.random() < 0.5 ? -1 : 1, 1.12 + Math.random() * 0.24], i * 4); }
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aJ', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = N; const U = this.crowdU = { uJump: { value: 0 }, map: { value: this.tex.crowd } };
    const m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...T, ...U }, ...PRE, vertexShader: 'attribute vec4 aI, aJ; uniform float uTime, uJump, uBeat; varying vec2 vU; varying float vB, vX; void main(){ vec2 u = uv; if(aJ.z<0.) u.x = 1.-u.x; vU = vec2((mod(aI.w,4.)+u.x)/4., 1.-(floor(aI.w/4.)+1.-u.y)/2.); vB = step(aI.z,-7.6); float b = abs(sin(uTime*(2.6+aJ.y)+aJ.x*20.)), j = max(0.,sin(uTime*9.*aJ.y+aJ.x*30.))*uJump; vec2 p = position.xy*vec2(1.-.05*b,1.+.06*b)*aJ.w; p.x += aI.x+sin(uTime*1.1+aJ.x*20.)*.05; p.y += aI.y+.42+.05*b+j*.42; vX = p.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,aI.z,1.); }', fragmentShader: `uniform sampler2D map; uniform float uDim, uJump; varying vec2 vU; varying float vB, vX; void main(){ vec4 t = texture2D(map,vU); if(t.a<.01) discard; vec3 c = t.rgb*mix(.62,.34,vB)*(1.+.35*uJump); c = mix(c, c*mix(vec3(1.3,.75,1.05),vec3(.7,1.,1.35),smoothstep(-5.,5.,vX)), .75); c = mix(c, vec3(.10,.03,.15)*t.a, .16+.22*vB); ${DIM} gl_FragColor = vec4(c,t.a); }` }))); m.renderOrder = -9;
    const c = document.createElement('canvas'); c.width = 2048; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#d99a4a'; x.fillRect(0, 0, 2048, 96); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(90,40,10,${0.05 + Math.random() * 0.08})`; x.fillRect(0, Math.random() * 96, 2048, 1 + Math.random() * 3); } x.fillStyle = '#2a120c'; x.textAlign = 'center'; x.font = '700 34px "Barlow Condensed", "Arial Narrow", sans-serif'; for (let i = 0; i <= 160; i++) { const px = i * 12.8; x.fillRect(px - 1, 0, i % 10 ? 1.6 : 3, i % 10 ? (i % 5 ? 20 : 32) : 44); if (i % 10 === 0 && i) x.fillText(String(i / 10), px, 82); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const r = add(new THREE.Mesh(quad(19, 0.62), shader(PLAIN, `uniform sampler2D map; void main(){ vec3 c = texture2D(map,vU).rgb*.34; c *= mix(vec3(1.5,.7,1.1),vec3(.6,1.,1.5),smoothstep(-6.,6.,vW.x)); c += vec3(1.,.75,.5)*smoothstep(.93,1.,vU.y)*.35; c *= .55+.45*vU.y; ${DIM} gl_FragColor = vec4(c,1.); }`, { map: { value: t } }))); r.position.set(0, 0.28, -6.4); r.renderOrder = -8;
  }
  // the lid of a tin, after rain
  roof(add) {
    const U = this.roofU = { uMirror: { value: null }, uHas: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) }, uPuddle: { value: 1 } };
    const m = this.floor = add(new THREE.Mesh(quad(26, 30).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ lights: true, uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.lights]), T, U, { uEnv: L.uEnv }), vertexShader: '#include <common>\n#include <shadowmap_pars_vertex>\nvarying vec3 vW; void main(){ vec3 objectNormal = vec3(0.,1.,0.); vec3 transformedNormal = normalMatrix*objectNormal; vec4 worldPosition = modelMatrix*vec4(position,1.); vW = worldPosition.xyz; gl_Position = projectionMatrix*viewMatrix*worldPosition;\n#include <shadowmap_vertex>\n}', fragmentShader: /* glsl */`
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform float uTime, uDim, uBeat, uHas, uPuddle; uniform sampler2D uMirror; uniform vec2 uSize; uniform samplerCube uEnv; varying vec3 vW; ${NOISE}
      float ringH(float d){ return sin(d*9.)*.5+.5; }
      void main(){ vec2 p = vW.xz-vec2(0.,-.4); float d = length(p*vec2(.80,1.)), sh = getShadowMask(); vec3 E = normalize(cameraPosition-vW);
        // pressed rings, scuffs and a painted centre
        float zone = smoothstep(2.42,2.55,d)*(1.-smoothstep(6.3,6.5,d)); vec2 dir = d>.001 ? normalize(p*vec2(.80,1.)) : vec2(0.); float s = cos(d*13.)*zone*.34; float scuff = fbm(p*vec2(1.2,3.)+4.), fine = vn(p*vec2(9.,60.));
        float wet = smoothstep(.50,.60,fbm(p*vec2(.62,.95)+vec2(2.,9.)))*uPuddle; vec2 rip = vec2(0.); for(int i=0;i<2;i++){ vec2 q = p*(1.6+float(i)*.7)+float(i)*3.7, c = floor(q), f = fract(q)-.5; float k = h21(c+float(i)*17.), t = fract(uTime*(.7+k*.5)+k*7.), r = length(f-(vec2(h11(k*31.),h11(k*57.))-.5)*.5); rip += normalize(f+.0001)*sin((r-t*.45)*60.)*exp(-abs(r-t*.45)*26.)*(1.-t)*.5; }
        vec3 N = normalize(vec3(dir.x*s*(1.-wet*.8)+(fine-.5)*.10*(1.-wet)+rip.x*wet*.5, 1., dir.y*s*(1.-wet*.8)+(scuff-.5)*.12*(1.-wet)+rip.y*wet*.5));
        vec3 base = mix(vec3(.060,.040,.098),vec3(.115,.082,.165),scuff)*(.86+.28*fine); base *= 1.-.45*zone*smoothstep(.2,-1.,cos(d*13.+1.57)); float line = smoothstep(.055,.02,abs(d-2.12))+smoothstep(.03,.01,abs(d-1.98)); base = mix(base, vec3(.95,.42,.08)*.55, line*smoothstep(.30,.55,scuff+.12)*.75); base *= mix(1.,.55,wet);
        // coloured pools from the signs either side, and a warm one in the ring
        vec3 li = vec3(.30,.24,.42)+vec3(1.9,.35,1.05)*exp(-dot(p-vec2(-5.2,-2.),p-vec2(-5.2,-2.))*.085)*(1.+.3*uBeat)+vec3(.30,1.25,1.7)*exp(-dot(p-vec2(5.2,-2.),p-vec2(5.2,-2.))*.085)*(1.+.3*uBeat)+vec3(1.5,1.05,.75)*exp(-dot(p,p)*.10); float lit = mix(.34,1.,sh); vec3 c = base*li*lit*(.8+.5*N.x*sign(p.x)+.35*N.z);
        float fr = pow(1.-max(dot(E,N),0.),4.), k = mix(.07+.26*fr,.30+.60*fr,wet); vec3 r;
        if(uHas>.5){ vec2 q = gl_FragCoord.xy/uSize; q.y = 1.-q.y; q += N.xz*vec2(.045,.16)*(1.-.35*wet); float b = mix(.010,.002,wet); r = (texture2D(uMirror,q).rgb*2.+texture2D(uMirror,q+vec2(b,b*2.)).rgb+texture2D(uMirror,q+vec2(-b,b*2.)).rgb+texture2D(uMirror,q+vec2(0.,b*5.)).rgb)*.2; } else r = textureLod(uEnv, reflect(-E,N), mix(3.4,1.4,wet)).rgb*.9;
        c += r*k*mix(.75,1.,sh); c = mix(c, vec3(.16,.04,.20), smoothstep(5.2,9.5,length(p*vec2(.72,.9)))*.7); c *= 1.-uDim*.72; gl_FragColor = vec4(c,1.); }` }))); m.position.set(0, 0, 8.55); m.receiveShadow = true; m.renderOrder = -6;
  }
  weather(add) {
    const n = 340, g = new THREE.InstancedBufferGeometry(), q = quad(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = Math.random(); g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.rain = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: T, ...GLOW, vertexShader: 'attribute vec4 aI; uniform float uTime; varying float vA; varying vec2 vU; void main(){ float z = mix(-9.,3.4,aI.z), sp = 7.+aI.w*4.; float y = 5.4-mod(uTime*sp+aI.y*5.6,5.6); vec3 p = vec3((aI.x-.5)*17.+y*.10, y, z); p.xy += vec2(position.x*.011+position.y*.03, position.y*(.30+.2*aI.w)); vA = (.10+.14*aI.w)*smoothstep(3.4,1.4,z); vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float uDim; varying float vA; varying vec2 vU; void main(){ gl_FragColor = vec4(vec3(.62,.66,1.)*vA*(1.-abs(vU.x*2.-1.))*sin(vU.y*3.1416)*(1.-uDim),1.); }' }))); this.rain.renderOrder = 6;
    // steam from the vents
    for (const [x, z, s] of [[-5.1, -4.6, 2.6], [4.7, -5.0, 2.3]]) { const m = add(new THREE.Mesh(quad(s, s * 1.5), shader(PLAIN, `void main(){ vec2 p = vU; float n = fbm(vec2(p.x*3.2+sin(uTime*.5+p.y*4.)*.3, p.y*2.6-uTime*.42)), a = smoothstep(.36,.85,n)*smoothstep(.0,.22,p.y)*smoothstep(1.,.35,p.y)*smoothstep(.5,.12,abs(p.x-.5)*(1.3-.5*p.y)); vec3 c = mix(vec3(1.,.42,.72),vec3(.42,.80,1.),step(0.,vW.x))*a*.17; ${DIM} gl_FragColor = vec4(c,1.); }`, {}, GLOW))); m.position.set(x, s * 0.75, z); m.renderOrder = -5; }
  }
  // cables and paper lamps right by the lens, far out of focus
  front(add) {
    this.fore = add(new THREE.Mesh(quad(9, 2.2), shader(PLAIN, /* glsl */`void main(){ vec2 p = (vU-.5)*vec2(9.,2.2); float e = smoothstep(1.7,3.6,abs(p.x)), sag = .28+.045*p.x*p.x*sign(1.)-.03*sin(uTime*.7); float a = smoothstep(.085,.0,abs(p.y-sag+.10))*.85, b = smoothstep(.05,.0,abs(p.y-(.62-.10*abs(p.x))))*.7; vec3 c = vec3(0.); float al = max(a,b)*e; for(int i=0;i<6;i++){ float x = (float(i)-2.5)*1.32; vec2 q = p-vec2(x+sin(uTime*.7+x)*.03, .28+.045*x*x-.42); float r = smoothstep(.27,.17,length(q*vec2(1.,.86))), k = smoothstep(1.7,3.,abs(x)); vec3 l = mod(float(i),2.)<.5?vec3(1.,.44,.16):vec3(1.,.22,.48); c = mix(c, l*(.62+.3*smoothstep(.3,.0,length(q))), r*k*.62); al = max(al, r*k*.62); } c = mix(vec3(.035,.012,.05)*al, c, step(.001,dot(c,vec3(1.)))); ${DIM} gl_FragColor = vec4(c,al); }`, {}, { ...PRE, depthTest: false }))); this.fore.position.set(0, 2.55, 2.9); this.fore.renderOrder = 9;
  }
  setMirror(rt, w, h) { this.roofU.uMirror.value = rt ? rt.texture : null; this.roofU.uHas.value = rt ? 1 : 0; this.roofU.uSize.value.set(w, h); }
  splat(on) { this.runs = on; this.honey.value = on ? 0.02 : 0; }
  cheer(k) { this.jump = Math.max(this.jump, k); }
  update(dt) { T.uTime.value += dt; if (this.runs) this.honey.value = Math.min(1, this.honey.value + dt * 0.55); this.jump = Math.max(0, this.jump - dt * 0.55); const u = this.crowdU.uJump; u.value += (Math.min(1, this.jump * 1.4) - u.value) * Math.min(1, dt * 9); }
}
