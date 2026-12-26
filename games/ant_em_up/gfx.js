// The picture: renderer, quality levels, glow, grading and edge smoothing (adapted from Flying Ant Simulator).
import * as THREE from 'three';

export const LEVELS = [
  { name: 'Low', px: 0.72e6, msaa: 0, shadow: 1024, mirror: 0 },
  { name: 'Medium', px: 1.3e6, msaa: 2, shadow: 1536, mirror: 0.35 },
  { name: 'High', px: 2.2e6, msaa: 4, shadow: 2048, mirror: 0.5 },
  { name: 'Ultra', px: 5e6, msaa: 4, shadow: 3072, mirror: 0.7 },
];
const VS = 'out vec2 v; void main(){ v = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(v*2.-1.,0.,1.); }';
const pass = (frag, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;' + VS, fragmentShader: 'precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;\n' + frag, uniforms, depthTest: false, depthWrite: false });
export class Post {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); this.tri = new THREE.Mesh(g, null); this.tri.frustumCulled = false; this.scene.add(this.tri); const T = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
    this.grade = { expo: { value: 1 }, vig: { value: 0.3 }, sat: { value: 1.1 }, bloom: { value: 0.16 }, fade: { value: 0 }, tint: { value: new THREE.Vector3(1, 1, 1) }, shift: { value: 0 } };
    this.m = {
      down: pass('uniform sampler2D uC; uniform vec2 px; uniform float uT; void main(){ vec3 c = min(texture(uC,v).rgb,vec3(12.))*4.; c += min(texture(uC,v+px*vec2(-1.,-1.)).rgb,vec3(12.))+min(texture(uC,v+px*vec2(1.,-1.)).rgb,vec3(12.))+min(texture(uC,v+px*vec2(-1.,1.)).rgb,vec3(12.))+min(texture(uC,v+px*vec2(1.,1.)).rgb,vec3(12.)); c/=8.; if(uT>0.){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(uT*.6,uT*1.6,l); } o = vec4(c,1.); }', { uC: T(), px: px(), uT: { value: 0 } }),
      up: pass('uniform sampler2D uC, uB; uniform vec2 px; void main(){ vec3 c = vec3(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) c += texture(uC,v+px*vec2(i,j)).rgb*float((2-abs(i))*(2-abs(j))); o = vec4(c/16. + texture(uB,v).rgb,1.); }', { uC: T(), uB: T(), px: px() }),
      comp: pass(`uniform sampler2D uC, uB; uniform float expo, vig, sat, fade, bloom, uAsp, shift; uniform vec3 tint;
        vec3 curve(vec3 c){ vec3 a = max(c-.62,0.); return min(c,vec3(.62)) + .38*(1.-exp(-a/.38*.82)); }
        void main(){ vec3 c = texture(uC,v).rgb; if(shift>0.){ vec2 d=(v-.5)*shift; c.r = texture(uC,v+d).r; c.b = texture(uC,v-d).b; } c += texture(uB,v).rgb*bloom; c *= expo*tint; vec2 q = (v-.5)*vec2(min(uAsp,1.6),1.); c *= 1.-vig*smoothstep(.3,1.05,length(q)*1.25);
          float l = dot(c,vec3(.2126,.7152,.0722)); c = max(mix(vec3(l),c,sat),0.); c = curve(c); c *= 1.-fade; c = mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); o = vec4(c + (fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))-.5)/255., 1.); }`, { uC: T(), uB: T(), uAsp: { value: 1 }, ...this.grade }),
      fxaa: pass(`uniform sampler2D uC; uniform vec2 px; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
        void main(){ vec3 M = texture(uC,v).rgb; float m = L(M), a = L(texture(uC,v+px*vec2(-1.,-1.)).rgb), b = L(texture(uC,v+px*vec2(1.,-1.)).rgb), c = L(texture(uC,v+px*vec2(-1.,1.)).rgb), d = L(texture(uC,v+px).rgb), lo = min(m,min(min(a,b),min(c,d))), hi = max(m,max(max(a,b),max(c,d))); if(hi-lo < max(.05,hi*.12)){ o = vec4(M,1.); return; }
          vec2 r = vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float k = max((a+b+c+d)*.03125,.0078), q = 1./(min(abs(r.x),abs(r.y))+k); r = clamp(r*q,vec2(-8.),vec2(8.))*px; vec3 A = .5*(texture(uC,v-r*.1667).rgb+texture(uC,v+r*.1667).rgb), B = A*.5+.25*(texture(uC,v-r*.5).rgb+texture(uC,v+r*.5).rgb); float l = L(B); o = vec4(l<lo||l>hi?A:B,1.); }`, { uC: T(), px: px() }),
    };
  }
  size(w, h, L) {
    this.dispose(); this.w = w; this.h = h; const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, mk = (k) => new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)), opt);
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: L.msaa }); this.ldr = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); this.dn = [2, 4, 8, 16, 32].map(mk); this.upT = [2, 4, 8, 16].map(mk); this.list = [this.main, this.ldr, ...this.dn, ...this.upT];
  }
  dispose() { for (const t of this.list || []) t.dispose(); }
  blit(m, to) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, camera, out = null) {
    const r = this.r, M = this.m; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; let src = this.main;
    this.dn.forEach((t, i) => { const u = M.down.uniforms; u.uC.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.uT.value = i ? 0 : 1.15; this.blit(M.down, t); src = t; });
    for (let i = 3; i >= 0; i--) { const u = M.up.uniforms; u.uC.value = src.texture; u.uB.value = this.dn[i].texture; u.px.value.set(1 / src.width, 1 / src.height); this.blit(M.up, this.upT[i]); src = this.upT[i]; }
    const u = M.comp.uniforms; u.uC.value = this.main.texture; u.uB.value = src.texture; u.uAsp.value = this.w / this.h; this.blit(M.comp, this.ldr); M.fxaa.uniforms.uC.value = this.ldr.texture; M.fxaa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.blit(M.fxaa, out); r.shadowMap.autoUpdate = auto;
  }
}
