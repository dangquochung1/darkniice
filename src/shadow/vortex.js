// Vòng xoáy không gian (chiêu U) và vũng bóng dưới chân khi lặn (chiêu L).
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { damp, rand, TAU } from '../core/util.js';

const Z = new THREE.Vector3(0, 0, 1), _v = new THREE.Vector3(), R_OUT = 1.42;

/** Lưới tròn chia theo vành, lõm dần vào giữa thành phễu. */
function funnel(nr = 22, na = 72) {
  const pos = [], idx = []; for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const r = (i / nr) ** .8 * R_OUT, a = j / na * TAU; pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); }
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

const VORTEX = NOISE + /* glsl */`
varying vec2 vP; uniform float uTime, uOpen, uSeed, uGlow;
float hs(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void main(){
  float r = length(vP), a = atan(vP.y, vP.x), t = uTime; vec2 e = vP / max(r, 1e-4);
  float R = max(uOpen, .001) * (.90 + (fbm(e * 2.1 + uSeed + t * .22) - .5) * .30), q = r / R, lq = log(q + .05), aa = fwidth(r) / R;
  // tơ bóng bị hút quanh miệng xoáy
  float wisp = vnoise(vec2((a + lq * 1.9 + t * .9) * 7. / 3.1416 * 3.1416, uSeed * 3. + q * 1.6)) * .6 + vnoise(vec2((a + lq * 2.3 + t * 1.3) * 15., uSeed)) * .4, out_ = q - 1. - max(0., wisp - .40) * .95;
  float A = smoothstep(aa, -aa, out_); if (uOpen < .01 || A < .01) discard;
  // ba dải xoắn, mỗi dải chia mảng sáng tối cắt sắc
  float sp = a * 3. / 6.28318 + lq * 1.55 + t * 1.05, f = fract(sp), n = fbm(vec2(sp * 2.6, q * 4.2 + uSeed)); f = abs(f - .5) * 2.; float lv = f * .72 + n * .62, w = fwidth(lv) + .02;
  if (w > .5) w = .05;
  vec3 c = vec3(.004, .007, .020); c = mix(c, vec3(.016, .034, .084), smoothstep(.62 - w, .62 + w, lv)); c = mix(c, vec3(.050, .110, .225), smoothstep(.86 - w, .86 + w, lv)); c = mix(c, vec3(.26, .55, .82), smoothstep(1.06 - w, 1.06 + w, lv) * smoothstep(.16, .42, q));
  // sợi sáng mảnh chạy theo chiều hút
  float s2 = a * 9. / 6.28318 + lq * 3.7 + t * 2.1, id = floor(s2), l2 = abs(fract(s2) - .5), w2 = .018 + .05 * hs(vec2(mod(id, 9.), uSeed)), dash = step(.46, vnoise(vec2(mod(id, 9.) * 7.3 + uSeed, lq * 5. + t * 3.))), fw = min(fwidth(s2), .3); c += vec3(.62, 1.02, 1.36) * smoothstep(w2 + fw, w2 - fw, l2) * dash * smoothstep(.22, .5, q) * smoothstep(1.02, .92, q) * .85;
  // lõi: khoảng không đen có sao
  float core = smoothstep(.40, .22, q); c = mix(c, vec3(.0015, .002, .008), core); vec2 g = vP * 26. / max(uOpen, .2) + uSeed, gi = floor(g); float st = hs(gi); c += core * step(.86, st) * smoothstep(.22, .10, length(fract(g) - .5 - (vec2(hs(gi + 3.), hs(gi + 7.)) - .5) * .5)) * (.5 + .5 * sin(t * 5. + st * 90.)) * vec3(1.1, 1.3, 1.5);
  float rim = smoothstep(.030 + aa, .010, abs(q - .985)) * step(.30, vnoise(vec2(a * 5. - t * 2., uSeed + 4.))); c += vec3(.60, 1.0, 1.35) * rim * 1.1; c *= mix(1., .5, smoothstep(1.02, 1.10, q)); c += uGlow * vec3(.30, .55, .80) * smoothstep(1.1, .2, q);
  gl_FragColor = vec4(c, A);
}`;

export class Vortexes {
  constructor(scene) { this.scene = scene; this.geo = funnel(); this.list = []; }
  /** Mở một vòng xoáy. normal: hướng miệng xoáy. depth: độ sâu phễu theo bán kính. Trả về đối tượng có close(). */
  open(pos, normal, r, o = {}) {
    let v = this.list.find((x) => !x.on); if (!v) { const mat = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uOpen: { value: 0 }, uSeed: { value: 0 }, uGlow: { value: 0 }, uDepth: { value: .5 } }, vertexShader: `varying vec2 vP; uniform float uDepth, uOpen; void main(){ vP = position.xy; float q = min(length(position.xy) / max(uOpen, .05), 1.4); vec3 p = position; p.z -= uDepth * uOpen * pow(max(0., 1. - q), 1.6); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`, fragmentShader: VORTEX }); v = { mat, mesh: new THREE.Mesh(this.geo, mat) }; v.mesh.frustumCulled = false; v.mesh.renderOrder = 1; this.scene.add(v.mesh); this.list.push(v); }
    v.on = true; v.mesh.visible = true; v.pos = pos.clone(); v.n = normal.clone().normalize(); v.r = r; v.k = 0; v.to = 1; v.sp = o.k ?? 7; v.life = o.life ?? 6; v.glow = 0; v.mat.uniforms.uSeed.value = rand(40); v.mat.uniforms.uDepth.value = o.depth ?? .7; v.mesh.position.copy(pos); v.mesh.quaternion.setFromUnitVectors(Z, v.n); v.mesh.scale.setScalar(r); v.mesh.renderOrder = o.order ?? 1; v.close = (k = 7) => { v.to = 0; v.sp = k; }; return v;
  }
  update(dt) {
    for (const v of this.list) { if (!v.on) continue; if ((v.life -= dt) <= 0 && v.to) v.close(); v.k = damp(v.k, v.to, v.sp, dt); v.glow = damp(v.glow, 0, 6, dt); const u = v.mat.uniforms; u.uOpen.value = v.k; u.uGlow.value = v.glow; if (!v.to && v.k < .015) { v.on = false; v.mesh.visible = false; } }
  }
}

const N = 16;
/** Vũng bóng: các giọt mực dính vào nhau theo vệt lướt. Giọt đầu là chỗ cô bé, các giọt sau trễ dần. */
export class InkPool {
  constructor(scene) {
    this.P = Array.from({ length: N }, () => new THREE.Vector4()); this.size = 0; this.want = 0; this.t = 0; const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    this.mat = new FxMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: { uTime: shared.uTime, uP: { value: this.P }, uBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uY: { value: .03 }, uVoid: shared.uVoid },
      vertexShader: `varying vec2 vW; uniform vec4 uBox; uniform float uY; void main(){ vec2 p = uBox.xy + position.xz * uBox.zw; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, uY, p.y, 1.); }`,
      fragmentShader: NOISE + /* glsl */`#define N ${N}
        varying vec2 vW; uniform vec4 uP[N]; uniform float uTime, uVoid; void main(){
          vec2 p = vW; float s = 0.; for (int i = 0; i < N; i++) if (uP[i].z > .015) s += exp(-9. * (length(p - uP[i].xy) - uP[i].z)); float d = -log(max(s, 1e-7)) / 9.;
          d += (vnoise(p * 2.7 + uTime * .7) - .5) * .20 + (vnoise(p * 8. - uTime * 1.1) - .5) * .07; float aa = fwidth(d) + .003, A = smoothstep(aa, -aa, d); if (A < .01) discard;
          vec3 c = vec3(.004, .008, .018); c = mix(c, vec3(.014, .034, .060), smoothstep(.50, .62, vnoise(p * vec2(2.2, 6.5) + vec2(uTime * .3, uTime * 1.4))) * smoothstep(0., -.30, d));
          // gợn sóng nét cọ: vòng tròn lan ra từ đầu vũng, đứt quãng
          vec2 h = p - uP[0].xy; float r = length(h), w = r * 2.6 - uTime * 2.0, id = floor(w), l = abs(fract(w) - .5), fw = min(fwidth(w), .5), on = step(.50, vnoise(vec2(atan(h.y, h.x) * 1.9 + id * 5.7, id * 3.1))); c += vec3(.34, .66, .88) * smoothstep(.055 + fw, .055 - fw, l) * on * smoothstep(1.7, .3, r) * smoothstep(-.02, -.16, d) * .8;
          c += vec3(.36, .70, .92) * smoothstep(.016 + aa, .016 - aa, abs(d + .055)) * step(.36, vnoise(p * 3.4 + uTime * .4)) * (.75 + uVoid * .5);
          gl_FragColor = vec4(c, A * .985); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false; scene.add(this.mesh);
  }
  reset(p) { for (const q of this.P) q.set(p.x, p.z, 0, 0); }
  /** size: bán kính giọt đầu, 0 thì vũng cạn dần. */
  update(dt, pos) {
    this.size = damp(this.size, this.want, this.want ? 16 : 7, dt); this.mesh.visible = this.size > .02; if (!this.mesh.visible) return; const P = this.P; P[0].set(pos.x, pos.z, this.size, 0);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 1; i < N; i++) { const a = P[i - 1], b = P[i], k = 1 - Math.exp(-dt * 26); b.x += (a.x - b.x) * k; b.y += (a.y - b.y) * k; b.z = this.size * (1 - i / N) ** .8 * .92; }
    for (const q of P) { x0 = Math.min(x0, q.x - q.z); x1 = Math.max(x1, q.x + q.z); z0 = Math.min(z0, q.y - q.z); z1 = Math.max(z1, q.y + q.z); } this.mat.uniforms.uBox.value.set((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + 1.2, z1 - z0 + 1.2); this.mat.uniforms.uY.value = pos.y + .028;
  }
}
