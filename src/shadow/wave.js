// Thú mực (chiêu O dạng H): cổ khổng lồ dựng lên như ngọn sóng, đầu có hàm răng lởm chởm, đổ ập xuống nuốt chửng.
// Thân là ống uốn theo xương sống do CPU tính, lông là vệt cọ mọc dọc theo chính đường xương đó.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shadowMaterial, shared } from './materials.js';
import { furMesh, strip, FUR_FRAG } from './fur.js';
import { parts } from './cyclops.js';
import { clamp, damp, lerp, noise1, rand } from '../core/util.js';

const K = 24, RINGS = 110, SEG = 26, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();
const SPINE = /* glsl */`
uniform vec4 uC[${K}]; uniform vec3 uN[${K}];
void spine(float t, out vec4 p, out vec3 T, out vec3 n, out vec3 s){ t = clamp(t, 1., ${K - 2}.0001); float i0 = floor(min(t, ${K - 3}.)), f = t - i0; int i = int(i0); vec4 a = uC[i - 1], b = uC[i], c = uC[i + 1], d = uC[min(i + 2, ${K - 1})];
  p = .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f); T = normalize(.5 * ((c - a) + 2. * (2. * a - 5. * b + 4. * c - d) * f + 3. * (3. * b - a - 3. * c + d) * f * f).xyz); n = normalize(mix(uN[i], uN[i + 1], f)); n = normalize(n - T * dot(n, T)); s = cross(T, n); }`;

/** Các dáng của xương sống: [tới trước, lên cao]. 0 chìm dưới đất, 1 dựng đứng cong mỏ, 2 ập xuống, 3 chui qua mặt đất. */
const POSES = [
  [[0, -9], [-.4, -7], [-.5, -5], [-.1, -3.6], [.8, -2.8], [1.9, -2.6]],
  [[.6, -4.4], [-1.1, 1.4], [-1.0, 5.3], [.9, 7.7], [3.6, 7.9], [5.7, 6.4]],
  [[.4, -4.4], [-.2, 1.7], [1.1, 4.7], [3.5, 5.3], [5.8, 3.7], [6.9, 1.3]],
  [[.4, -4.6], [.4, .8], [1.9, 2.7], [4.2, 2.4], [6.2, .2], [7.0, -3.2]],
];

export class Wave {
  constructor(scene, gltf, smoke) {
    this.smoke = smoke; const P = parts(gltf); this.C = Array.from({ length: K }, () => new THREE.Vector4()); this.N = Array.from({ length: K }, () => V(0, 0, 1)); this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    const pos = [], idx = []; for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++) pos.push(j / SEG, 0, i / RINGS * (K - 3) + 1); for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mat = shadowMaterial({ rim: .60, scale: 1, near: 0, flat: .8, stroke: 'vec2(atan(vP.z, vP.x) * 2.9, vP.y)', side: THREE.DoubleSide }); this.mat.vertexShader = NOISE + SPINE + /* glsl */`uniform float uTime; varying vec3 vN, vV, vP, vW; varying float vAO, vNail, vDis;
      #include <common>
      #include <fog_pars_vertex>
      void main(){ vec4 p; vec3 T, n, s; spine(position.z, p, T, n, s); float g = position.x * 6.2831853, cs = cos(g), sn = sin(g), L = position.z; float bump = (vnoise(vec2(g * 2.2 + 3., L * 1.6 - uTime * .5)) - .5) * .34 + (vnoise(vec2(g * 5. + 9., L * .9)) - .5) * .20; vec3 o = s * cs + n * sn, w = p.xyz + o * p.w * (1. + bump); vP = vec3(cs * .9, L * .55, sn * .9); vN = normalize(mat3(viewMatrix) * normalize(o)); vec4 mvPosition = viewMatrix * vec4(w, 1.); vV = -mvPosition.xyz; vW = w; vAO = mix(.55, 1., smoothstep(-.6, .5, sn)); vNail = 0.; vDis = 0.; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`; Object.assign(this.mat.uniforms, { uC: { value: this.C }, uN: { value: this.N } }); const body = new THREE.Mesh(g, this.mat); body.frustumCulled = false; const dis = this.mat.uniforms.uDissolve;
    // vệt cọ dọc thân
    const count = 1100, A = new Float32Array(count * 4); for (let i = 0; i < count; i++) A.set([rand(1, K - 2), rand(0, Math.PI * 2), rand(.5, 1) ** 1.6 * 2.6, Math.random()], i * 4); const fg = new THREE.InstancedBufferGeometry(), S = strip(); fg.setAttribute('position', S.pos); fg.setIndex(S.ix); fg.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); fg.instanceCount = count;
    this.furM = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uPaper: shared.uPaper, uDissolve: dis, uC: { value: this.C }, uN: { value: this.N }, uDrag: { value: V() } }, vertexShader: SPINE + /* glsl */`attribute vec4 aA; uniform float uTime; uniform vec3 uDrag; varying float vT, vR, vE; void main(){ float t = position.y; vT = t; vR = aA.w; vec4 p; vec3 T, n, s; spine(aA.x, p, T, n, s); vec3 o = normalize(s * cos(aA.y) + n * sin(aA.y)), r0 = p.xyz + o * p.w * .93; float L = aA.z * mix(.55, 1., p.w * .5); vec3 back = -T * .75 + vec3(0., -.35, 0.) + uDrag + .22 * vec3(sin(uTime * 1.7 + aA.w * 40.), cos(uTime * 1.3 + aA.w * 23.), sin(uTime * 1.1 + aA.w * 31.)); vec3 c = r0 + o * L * .55 * t + back * L * t * t, c2 = r0 + o * L * .55 * (t + .06) + back * L * (t + .06) * (t + .06); vec4 m0 = viewMatrix * vec4(c, 1.), m1 = viewMatrix * vec4(c2, 1.); vec3 nv = mat3(viewMatrix) * o; vE = smoothstep(.72, .22, abs(dot(nv, normalize(-m0.xyz)))); vec2 d = normalize(m1.xy - m0.xy + 1e-5); m0.xy += vec2(-d.y, d.x) * position.x * (.05 + .12 * fract(aA.w * 7.3)) * pow(1. - t, .8); gl_Position = projectionMatrix * m0; }`, fragmentShader: FUR_FRAG }); const fur = new THREE.Mesh(fg, this.furM); fur.frustumCulled = false; fur.renderOrder = 3; this.root.add(body, fur);
    // cỏ mực quanh chân: nét cọ hất lên từ mặt nước, che chỗ thân chui xuống đất
    const gn = 420, GA = new Float32Array(gn * 4); for (let i = 0; i < gn; i++) { const a = rand(0, Math.PI * 2), r = 1.8 + rand(0, 1) ** 2 * 2.9; GA.set([Math.cos(a) * r, Math.sin(a) * r, rand(.30, 1) ** 1.4 * lerp(2.5, .55, clamp((r - 1.8) / 2.6) ** .7), Math.random()], i * 4); } const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', S.pos); gg.setIndex(S.ix); gg.setAttribute('aA', new THREE.InstancedBufferAttribute(GA, 4)); gg.instanceCount = gn;
    this.grass = new THREE.Mesh(gg, new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uPaper: shared.uPaper, uDissolve: dis, uGrow: { value: 0 }, uO: { value: V() } }, vertexShader: /* glsl */`attribute vec4 aA; uniform float uTime, uGrow; uniform vec3 uO; varying float vT, vR, vE; vec3 at(float t){ vec2 d = normalize(aA.xy); float L = aA.z * uGrow, k = fract(aA.w * 17.3) - .5; return uO + vec3(aA.x, -.05, aA.y) + vec3(d.x * .42 + d.y * k * 1.1, 0., d.y * .42 - d.x * k * 1.1) * L * t * t + vec3(sin(uTime * 1.6 + aA.w * 30.) * .06 * t, L * t * (1.15 - .55 * t), 0.); }
      void main(){ float t = position.y; vT = t; vR = aA.w; vE = 1.; vec4 m0 = viewMatrix * vec4(at(t), 1.), m1 = viewMatrix * vec4(at(t + .06), 1.); vec2 d = normalize(m1.xy - m0.xy + 1e-5); m0.xy += vec2(-d.y, d.x) * position.x * (.012 + .042 * fract(aA.w * 7.3)) * pow(1. - t, .7) * min(1., t * 5. + .15); gl_Position = projectionMatrix * m0; }`, fragmentShader: FUR_FRAG })); this.grass.frustumCulled = false; this.grass.renderOrder = 3; this.root.add(this.grass);
    // đầu
    this.head = new THREE.Group(); this.root.add(this.head); this.hm = shadowMaterial({ ao: true, rim: .66, scale: .9, bone: .95, near: 0, flat: .8, stroke: 'vec2(atan(vP.y + .1, vP.x) * 2.9, vP.z * 1.7)', side: THREE.DoubleSide }); this.hm.uniforms.uDissolve = dis; const HG = V(0, -.20, .02), flow = (p, n, o) => { o.set(p.x * .4, -.15, -1).normalize(); };
    const half = (g2) => { const h = new THREE.Group(); h.position.copy(HG); g2.translate(-HG.x, -HG.y, -HG.z); const m = new THREE.Mesh(g2, this.hm); m.frustumCulled = false; h.add(m, furMesh(g2, 420, { len: [.22, .78], w: .045, out: .50, flow, dissolve: dis, keep: (p) => p.z < 1.0 })); this.head.add(h); return h; }; this.up = half(P.up); this.low = half(P.low);
    this.pose = 0; this.jaw = 0; this.jawTo = 0; this.jk = 10; this.dis = 1; this.disTo = 1; this.k = 5; this.o = V(); this.F = V(0, 0, 1); this.S = 1; this.t = 0; this.prev = V(); this.e = 0; this.mouth = V();
  }
  /** o: chân sóng trên mặt đất, F: hướng ập tới, S: phóng to. */
  show(o, F, S = 1) { this.o.copy(o); this.F.copy(F).setY(0).normalize(); this.S = S; this.pose = 0; this.dis = this.disTo = 0; this.jaw = this.jawTo = 0; this.root.visible = true; }
  hide(k = 6) { this.disTo = 1; this.k = k; }
  update(dt) {
    this.dis = damp(this.dis, this.disTo, this.k, dt); if (this.dis > .97) { this.root.visible = false; return; } if (!this.root.visible) return; this.t += dt; this.mat.uniforms.uDissolve.value = this.dis; this.jaw = damp(this.jaw, this.jawTo, this.jk, dt);
    const p = clamp(this.pose, 0, 2.999), i = Math.floor(p), f = p - i, A = POSES[i], B = POSES[i + 1], F = this.F, S = this.S, ctl = A.map((a, k) => [lerp(a[0], B[k][0], f), lerp(a[1], B[k][1], f)]), n = ctl.length, at = (k) => ctl[clamp(k, 0, n - 1)];
    for (let k = 0; k < K; k++) { const u = k / (K - 1) * (n - 1), j = Math.min(n - 2, Math.floor(u)), t = u - j, a = at(j - 1), b = at(j), c = at(j + 1), d = at(j + 2), cr = (q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3), w = u / (n - 1), sway = Math.sin(this.t * 1.6 + w * 4) * .22 * w, x = cr(0), y = cr(1); this.C[k].set(this.o.x + (F.x * x - F.z * sway) * S, this.o.y + y * S, this.o.z + (F.z * x + F.x * sway) * S, lerp(2.7, 1.02, w ** .75) * S); }
    this.grass.material.uniforms.uO.value.copy(this.o); this.grass.material.uniforms.uGrow.value = clamp(this.pose / .8) * (1 + .25 * Math.sin(clamp(p - 1) * 3.14)) * S;
    // khung: n hướng ra lưng sóng
    for (let k = 0; k < K; k++) { const a = this.C[Math.max(0, k - 1)], b = this.C[Math.min(K - 1, k + 1)]; _a.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize(); _b.set(-F.z, 0, F.x); this.N[k].crossVectors(_b, _a).normalize(); if (this.N[k].y < 0 && k < 2) this.N[k].negate(); }
    const e = this.C[K - 2], q = this.C[K - 5]; _z.set(e.x - q.x, e.y - q.y, e.z - q.z).normalize(); _y.copy(this.N[K - 2]); _x.crossVectors(_y, _z).normalize(); _y.crossVectors(_z, _x); this.head.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); this.head.position.set(e.x, e.y, e.z).addScaledVector(_z, .15 * S); const hs = 1.72 * S; this.head.scale.setScalar(hs); this.up.rotation.x = -this.jaw * .38 + noise1(this.t * 9, 4) * .02 * this.jaw; this.low.rotation.x = this.jaw * .62; this.mouth.copy(this.head.position).addScaledVector(_z, 1.0 * hs).addScaledVector(_y, -.25 * hs);
    _c.copy(this.head.position).sub(this.prev).divideScalar(Math.max(dt, .004)); if (_c.length() > 60) _c.set(0, 0, 0); this.prev.copy(this.head.position); this.furM.uniforms.uDrag.value.lerp(_c.multiplyScalar(-.035), 1 - Math.exp(-8 * dt));
    this.e += dt * 46; while (this.e > 1) { this.e--; const c = this.C[(rand(2, K - 1)) | 0]; this.smoke.puff(c.x + rand(-1, 1) * c.w, c.y + rand(-.6, 1) * c.w, c.z + rand(-1, 1) * c.w, { s0: .7 * S, s1: rand(1.6, 2.8) * S, life: rand(.5, 1), a: .8, vy: rand(-.4, .8) }); }
  }
}
