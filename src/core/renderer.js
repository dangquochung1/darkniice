// Khung dựng hình: mỗi vật liệu tự ghi màu cuối (xem grade.js) vào bộ đệm khử răng cưa, sau đó chỉ cộng quầng sáng và hiệu ứng toàn màn hình.
// Không làm mờ, không hạt nhiễu: điểm ảnh của cảnh đi thẳng ra màn hình một đổi một.
import * as THREE from 'three';
import { clamp, damp } from './util.js';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
vec3 take(vec2 o){ vec3 c = texture2D(tSrc, vUv + o * uTexel).rgb; if (!(dot(c, c) < 1e5)) c = vec3(0.); return min(c, vec3(2.2)); }
void main(){
  vec3 c = (take(vec2(-1.,-1.)) + take(vec2(1.,-1.)) + take(vec2(-1.,1.)) + take(vec2(1.,1.))) * .25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(.93, 1.16, l), 1.);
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
uniform sampler2D tSrc, tBloom; uniform vec2 uRes; uniform float uTime, uBloom, uDark, uImpact, uAberr, uFlash, uFade, uMono;
uniform vec3 uDarkTint; uniform vec2 uFocus;
varying vec2 vUv;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }
void main(){
  vec2 uv = vUv; float asp = uRes.x / uRes.y; vec3 col;
  if (uAberr > .001) {
    vec2 k = (uv - uFocus) * uAberr;
    col = vec3(texture2D(tSrc, uv - k).r, texture2D(tSrc, uv).g, texture2D(tSrc, uv + k).b);
    for (int i = 1; i < 5; i++) col += texture2D(tSrc, uv - k * float(i) * 1.6).rgb; col /= 5.;
  } else col = texture2D(tSrc, uv).rgb;
  if (!(dot(col, col) < 1e5)) col = vec3(0.); col = min(col, 1.);
  // tranh mực: cả khung hình về đen trắng, riêng mặt nạ (alpha lớn hơn 1) giữ màu
  if (uMono > .002) { float keep = clamp(texture2D(tSrc, uv).a - 1., 0., 1.), g = dot(col, vec3(.30, .56, .14)); g = pow(smoothstep(.030, .80, g), .86); vec3 ink = mix(vec3(.020, .023, .032), vec3(.955, .962, .968), g); col = mix(col, ink, uMono * (1. - keep)); }
  vec3 b = clamp(texture2D(tBloom, uv).rgb * uBloom, 0., 1.); b = mix(b, vec3(dot(b, vec3(.30, .56, .14))), uMono); col = 1. - (1. - col) * (1. - b);
  vec2 q = (uv - .5) * vec2(asp, 1.); float r = length(q);
  col *= mix(.86, 1., smoothstep(1.20, .45, r));
  // bóng tối bò vào từ rìa màn hình như mực loang
  if (uDark > .002) { float n = fbm(q * 3.5 + vec2(uTime * .06, -uTime * .09)), creep = smoothstep(1.02 - uDark * .62, 1.12 - uDark * .30, r + (n - .45) * .55); col = mix(col, mix(uDarkTint, vec3(.030, .033, .042), uMono), creep * clamp(uDark * 1.6, 0., .97)); }
  // khung hình va chạm kiểu anime: đen trắng đảo ngược, mép cắt sắc
  if (uImpact > .001) { float g = dot(col, vec3(.299, .587, .114)), n = vn(q * 40.) - .5, w = .035, lum = smoothstep(.60 - w, .60 + w, g + n * .10); col = mix(col, mix(vec3(.965, .985, 1.), vec3(.03, .045, .09), lum), uImpact); }
  col += uFlash * vec3(.80, .92, 1.) * (1. - uImpact);
  col = mix(col, vec3(.010, .013, .022), uFade);
  gl_FragColor = vec4(clamp(col, 0., 1.) + (h21(uv * uRes + fract(uTime) * 91.7) - .5) / 255., 1.);
}`;

/** ratio: số điểm ảnh dựng trên một điểm ảnh màn hình; ss: khử răng cưa; map: cỡ bản đồ bóng đổ. */
export const QUALITY = {
  auto: { name: 'Tự động', ss: 4, map: 2048 }, ultra: { name: 'Siêu nét', ratio: 2, ss: 4, map: 4096 }, high: { name: 'Cao', ratio: 1.35, ss: 4, map: 2048 }, mid: { name: 'Vừa', ratio: 1, ss: 4, map: 2048 }, low: { name: 'Thấp', ratio: .75, ss: 2, map: 1024 },
};

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    gl.toneMapping = THREE.NoToneMapping; gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.info.autoReset = false;
    this.dpr = window.devicePixelRatio || 1; this.mode = 'auto'; this.quality = Math.min(1, 1.75 / this.dpr); this.maxSamples = gl.capabilities.maxSamples || 4;
    this.fx = { bloom: .85, dark: 0, mono: 0, impact: 0, aberr: 0, flash: 0, fade: 1, focus: new THREE.Vector2(.5, .5) }; this._ms = 16; this._gpu = 0; this._cool = 2;
    const c = gl.getContext(); this.timer = c.getExtension('EXT_disjoint_timer_query_webgl2'); this._q = null; this._c = c;
    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.fsScene.add(this.quad);
    const mat = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }), T = () => ({ value: null }), V = () => ({ value: new THREE.Vector2() });
    this.mBright = mat(BRIGHT, { tSrc: T(), uTexel: V() }); this.mDown = mat(DOWN, { tSrc: T(), uTexel: V() }); this.mUp = mat(UP, { tSrc: T(), tAdd: T(), uTexel: V(), uSpread: { value: .92 } });
    this.mFinal = mat(FINAL, { tSrc: T(), tBloom: T(), uRes: V(), uTime: { value: 0 }, uBloom: { value: 1 }, uDark: { value: 0 }, uMono: { value: 0 }, uImpact: { value: 0 }, uAberr: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 }, uDarkTint: { value: new THREE.Color(.03, .05, .10) }, uFocus: { value: this.fx.focus } });
    this.resize(); window.addEventListener('resize', () => { this.dpr = window.devicePixelRatio || 1; this.resize(); });
  }

  /** Số điểm ảnh dựng trên một điểm ảnh CSS. */
  get ratio() { const q = QUALITY[this.mode]; return Math.min(this.dpr * (this.mode === 'auto' ? this.quality : q.ratio), 3); }
  setQuality(m) { this.mode = QUALITY[m] ? m : 'auto'; this.quality = Math.min(1, 1.75 / this.dpr); this._cool = 2; this.resize(); this.onQuality?.(QUALITY[this.mode]); }

  resize() {
    const w = window.innerWidth, h = window.innerHeight, k = this.ratio, ss = Math.min(QUALITY[this.mode].ss, this.maxSamples); this.gl.setPixelRatio(k); this.gl.setSize(w, h, false); const pw = Math.max(2, Math.floor(w * k)), ph = Math.max(2, Math.floor(h * k));
    this.main?.dispose(); this.mips?.forEach((m) => { m.d.dispose(); m.u?.dispose(); }); this.main = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: ss, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.mips = []; let mw = pw, mh = ph;
    // quầng sáng luôn tính ở cỡ gần cố định để siêu mẫu không tốn thêm
    const drop = Math.max(0, Math.round(Math.log2(ph / 1100))); mw >>= drop; mh >>= drop;
    for (let i = 0; i < 5; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.mips.push({ d: new THREE.WebGLRenderTarget(mw, mh, o), u: i < 4 ? new THREE.WebGLRenderTarget(mw, mh, o) : null, w: mw, h: mh }); }
    this.aspect = w / h; this.pw = pw; this.ph = ph; this.onResize?.();
  }

  _pass(mat, target) { this.quad.material = mat; this.gl.setRenderTarget(target); this.gl.render(this.fsScene, this.fsCam); }

  render(scene, camera, time) {
    const gl = this.gl, m = this.mips, u = this.mFinal.uniforms, f = this.fx, c = this._c; gl.info.reset(); const timing = this.timer && !this._q; if (timing) { this._q = c.createQuery(); c.beginQuery(this.timer.TIME_ELAPSED_EXT, this._q); }
    gl.setRenderTarget(this.main); gl.clear(); gl.render(scene, camera); this.stats = { calls: gl.info.render.calls, tris: gl.info.render.triangles };
    this.mBright.uniforms.tSrc.value = this.main.texture; this.mBright.uniforms.uTexel.value.set(.5 / m[0].w, .5 / m[0].h); this._pass(this.mBright, m[0].d);
    for (let i = 1; i < 5; i++) { this.mDown.uniforms.tSrc.value = m[i - 1].d.texture; this.mDown.uniforms.uTexel.value.set(1 / m[i - 1].w, 1 / m[i - 1].h); this._pass(this.mDown, m[i].d); }
    let src = m[4].d; for (let i = 3; i >= 0; i--) { this.mUp.uniforms.tSrc.value = src.texture; this.mUp.uniforms.tAdd.value = m[i].d.texture; this.mUp.uniforms.uTexel.value.set(.5 / m[i + 1].w, .5 / m[i + 1].h); this._pass(this.mUp, m[i].u); src = m[i].u; }
    u.tSrc.value = this.main.texture; u.tBloom.value = src.texture; u.uRes.value.set(this.pw, this.ph); u.uTime.value = time; u.uBloom.value = f.bloom * .20; u.uDark.value = f.dark; u.uMono.value = f.mono; u.uImpact.value = f.impact; u.uAberr.value = f.aberr; u.uFlash.value = f.flash; u.uFade.value = f.fade; this._pass(this.mFinal, null);
    if (timing) c.endQuery(this.timer.TIME_ELAPSED_EXT); else if (this._q && c.getQueryParameter(this._q, c.QUERY_RESULT_AVAILABLE)) { if (!c.getParameter(this.timer.GPU_DISJOINT_EXT)) { const ms = c.getQueryParameter(this._q, c.QUERY_RESULT) / 1e6; if (ms > 0 && ms < 400) this._gpu = this._gpu ? this._gpu + (ms - this._gpu) * .12 : ms; } c.deleteQuery(this._q); this._q = null; }
  }

  /** Chế độ tự động: khung hình chậm thì bớt điểm ảnh (không dưới 80%), card đồ họa còn dư sức thì dựng dày hơn màn hình rồi thu lại cho nét. */
  adapt(dt) {
    if (this.mode !== 'auto' || dt > .25 || document.hidden) return; this._ms = damp(this._ms, dt * 1000, 1.5, dt); this._cool -= dt; if (this._cool > 0) return;
    const floor = Math.min(.8, 1.75 / this.dpr), top = Math.max(1, 2 / this.dpr), g = this._gpu; let q = this.quality;
    if (this._ms > 23 || g > 15) q -= .14; else if (g > 0 && g < 6.5 && this._ms < 18.5) q += .20; else if (!g && this._ms < 14 && q < 1) q += .08;
    q = clamp(q, floor, top); if (Math.abs(q - this.quality) > .02) { this.quality = q; this._gpu = 0; this._ms = Math.min(this._ms, 18); this.resize(); this._cool = 3; }
  }
}
