// Khung dựng hình: vẽ cảnh ra bộ đệm HDR có khử răng cưa, rồi bloom + chỉnh màu + hiệu ứng "mực".
import * as THREE from 'three';
import { clamp, damp } from './util.js';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
vec3 take(vec2 o){ vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb; if (!(dot(c, c) < 1e6)) c = vec3(0.0); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); }
void main(){
  vec3 c = (take(vec2(-1.,-1.)) + take(vec2(1.,-1.)) + take(vec2(-1.,1.)) + take(vec2(1.,1.))) * 0.25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.45, l), 1.0);
}`;

const DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.,-1.)).rgb; c += texture2D(tSrc, vUv + uTexel * vec2(1.,-1.)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.,1.)).rgb;  c += texture2D(tSrc, vUv + uTexel * vec2(1.,1.)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

const UP = /* glsl */`
uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; uniform float uSpread; varying vec2 vUv;
void main(){
  vec3 c = vec3(0.0); vec2 t = uTexel;
  c += texture2D(tSrc, vUv + t * vec2(-2.,0.)).rgb; c += texture2D(tSrc, vUv + t * vec2(2.,0.)).rgb;
  c += texture2D(tSrc, vUv + t * vec2(0.,-2.)).rgb; c += texture2D(tSrc, vUv + t * vec2(0.,2.)).rgb;
  c += texture2D(tSrc, vUv + t * vec2(-1.,1.)).rgb * 2.0; c += texture2D(tSrc, vUv + t * vec2(1.,1.)).rgb * 2.0;
  c += texture2D(tSrc, vUv + t * vec2(-1.,-1.)).rgb * 2.0; c += texture2D(tSrc, vUv + t * vec2(1.,-1.)).rgb * 2.0;
  gl_FragColor = vec4(c / 12.0 * uSpread + texture2D(tAdd, vUv).rgb, 1.0);
}`;

const FINAL = /* glsl */`
uniform sampler2D tSrc, tBloom; uniform vec2 uRes; uniform float uTime, uBloom, uDark, uImpact, uAberr, uFlash, uFade, uSat;
uniform vec3 uDarkTint; uniform vec2 uFocus;
varying vec2 vUv;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
void main(){
  vec2 uv = vUv; vec2 d = uv - uFocus; float asp = uRes.x / uRes.y;
  vec3 col;
  if (uAberr > 0.001) {
    vec2 k = d * uAberr;
    col = vec3(texture2D(tSrc, uv - k).r, texture2D(tSrc, uv).g, texture2D(tSrc, uv + k).b);
    for (int i = 1; i < 5; i++) { col += texture2D(tSrc, uv - k * float(i) * 1.6).rgb; } col /= 5.0;
  } else col = texture2D(tSrc, uv).rgb;
  float keep = 1. - clamp(texture2D(tSrc, uv).a, 0., 1.);      // nhân vật ghi alpha 0: giữ màu gốc của áo và da
  if (!(dot(col, col) < 1e6)) col = vec3(0.0);
  col += texture2D(tBloom, uv).rgb * uBloom;
  col = aces(col * 1.02);
  float g = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(g), col, uSat);
  // ngả chàm trong vùng tối, giữ đúng bảng màu của tranh gốc
  col = mix(col, col * vec3(0.86, 0.97, 1.10) + vec3(0.004, 0.010, 0.022), 0.6);
  // đưa vùng xám về dải xanh thép đo từ tranh gốc; da, vàng, đỏ (tông ấm) và màu đã đậm thì giữ nguyên
  g = dot(col, vec3(0.299, 0.587, 0.114)); float tn = sqrt(clamp(g, 0., 1.)); vec3 st = vec3(.30 + .58 * tn, 0., 2.35 - 1.42 * tn); st.g = (1. - .299 * st.r - .114 * st.b) / .587;
  float hi = max(col.r, max(col.g, col.b)), sa = (hi - min(col.r, min(col.g, col.b))) / (hi + 1e-4), warm = smoothstep(.0, .10, (col.r - col.b) / (hi + 1e-4));
  col = mix(col, g * st, .55 * clamp(1. - sa / ((st.b - st.r) / st.b), 0., 1.) * (1. - warm) * (1. - .82 * keep));
  // bóng tối bò vào từ rìa màn hình như mực loang
  vec2 q = (uv - .5) * vec2(asp, 1.0); float r = length(q);
  float n = fbm(q * 3.5 + vec2(uTime * .06, -uTime * .09));
  float vig = smoothstep(1.15, 0.35, r);
  col *= mix(0.72, 1.0, vig);
  float creep = smoothstep(1.02 - uDark * .62, 1.12 - uDark * .30, r + (n - .45) * .55);
  col = mix(col, uDarkTint, creep * clamp(uDark * 1.6, 0.0, 0.97));
  // khung hình va chạm kiểu anime: đen trắng đảo ngược
  if (uImpact > 0.001) {
    float lum = smoothstep(.30, .42, g + (n - .5) * .18);
    vec3 inv = mix(vec3(.93, .97, 1.0), vec3(.012, .018, .035), lum);
    col = mix(col, inv, uImpact);
  }
  col += uFlash * vec3(.75, .9, 1.0) * (1. - uImpact);
  col = mix(col, vec3(.008, .012, .022), uFade);
  col = clamp(col, 0.0, 1.0);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  col += (h21(uv * uRes + fract(uTime) * 91.7) - .5) * .016;
  gl_FragColor = vec4(col, 1.0);
}`;

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    gl.toneMapping = THREE.NoToneMapping;
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    gl.info.autoReset = false;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    this.quality = 1; this.autoQuality = true;
    this.fx = { bloom: 0.85, dark: 0, impact: 0, aberr: 0, flash: 0, fade: 1, sat: 1.06, focus: new THREE.Vector2(.5, .5) };
    this._ms = 16; this._cool = 2;
    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.fsScene.add(this.quad);
    const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    const T = () => ({ value: null }), V = () => ({ value: new THREE.Vector2() });
    this.mBright = mat(BRIGHT, { tSrc: T(), uTexel: V(), uThreshold: { value: 0.78 } });
    this.mDown = mat(DOWN, { tSrc: T(), uTexel: V() });
    this.mUp = mat(UP, { tSrc: T(), tAdd: T(), uTexel: V(), uSpread: { value: 0.92 } });
    this.mFinal = mat(FINAL, {
      tSrc: T(), tBloom: T(), uRes: V(), uTime: { value: 0 }, uBloom: { value: 1 }, uDark: { value: 0 }, uImpact: { value: 0 }, uAberr: { value: 0 },
      uFlash: { value: 0 }, uFade: { value: 0 }, uSat: { value: 1 }, uDarkTint: { value: new THREE.Color(0.004, 0.008, 0.018) }, uFocus: { value: this.fx.focus },
    });
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.gl.setPixelRatio(this.maxRatio * this.quality);
    this.gl.setSize(w, h, false);
    const pw = Math.max(2, Math.floor(w * this.maxRatio * this.quality)), ph = Math.max(2, Math.floor(h * this.maxRatio * this.quality));
    this.main?.dispose(); this.mips?.forEach((m) => { m.d.dispose(); m.u?.dispose(); });
    this.main = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: 4 });
    this.mips = [];
    let mw = pw, mh = ph;
    for (let i = 0; i < 5; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
      const o = { type: THREE.HalfFloatType, depthBuffer: false };
      this.mips.push({ d: new THREE.WebGLRenderTarget(mw, mh, o), u: i < 4 ? new THREE.WebGLRenderTarget(mw, mh, o) : null, w: mw, h: mh });
    }
    this.aspect = w / h; this.pw = pw; this.ph = ph;
    this.onResize?.();
  }

  _pass(mat, target) { this.quad.material = mat; this.gl.setRenderTarget(target); this.gl.render(this.fsScene, this.fsCam); }

  render(scene, camera, time) {
    const gl = this.gl; gl.info.reset();
    gl.setRenderTarget(this.main); gl.clear(); gl.render(scene, camera);
    this.stats = { calls: gl.info.render.calls, tris: gl.info.render.triangles };
    const m = this.mips;
    this.mBright.uniforms.tSrc.value = this.main.texture; this.mBright.uniforms.uTexel.value.set(1 / this.pw, 1 / this.ph);
    this._pass(this.mBright, m[0].d);
    for (let i = 1; i < 5; i++) {
      this.mDown.uniforms.tSrc.value = m[i - 1].d.texture; this.mDown.uniforms.uTexel.value.set(1 / m[i - 1].w, 1 / m[i - 1].h);
      this._pass(this.mDown, m[i].d);
    }
    let src = m[4].d;
    for (let i = 3; i >= 0; i--) {
      this.mUp.uniforms.tSrc.value = src.texture; this.mUp.uniforms.tAdd.value = m[i].d.texture; this.mUp.uniforms.uTexel.value.set(0.5 / m[i + 1].w, 0.5 / m[i + 1].h);
      this._pass(this.mUp, m[i].u); src = m[i].u;
    }
    const u = this.mFinal.uniforms, f = this.fx;
    u.tSrc.value = this.main.texture; u.tBloom.value = src.texture; u.uRes.value.set(this.pw, this.ph); u.uTime.value = time;
    u.uBloom.value = f.bloom * 0.22; u.uDark.value = f.dark; u.uImpact.value = f.impact; u.uAberr.value = f.aberr; u.uFlash.value = f.flash; u.uFade.value = f.fade; u.uSat.value = f.sat;
    this._pass(this.mFinal, null);
  }

  /** Tự hạ/nâng độ phân giải để giữ mượt trên máy yếu. */
  adapt(dt) {
    if (!this.autoQuality || dt > 0.25) return;
    this._ms = damp(this._ms, dt * 1000, 1.5, dt); this._cool -= dt;
    if (this._cool > 0) return;
    const want = this._ms > 23 ? this.quality - 0.12 : this._ms < 14 ? this.quality + 0.08 : this.quality;
    const q = clamp(want, 0.5, 1);
    if (Math.abs(q - this.quality) > 0.01) { this.quality = q; this.resize(); this._cool = 2.5; }
  }
}
