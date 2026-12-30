// Quỷ sừng nai (chiêu O dạng H): nửa thân trên khổng lồ, tay là hai bàn tay bóng dùng chung với quái, xích quấn khắp người.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { shadowMaterial, shared } from './materials.js';
import { furMesh, strip, FUR_FRAG } from './fur.js';
import { parts } from './cyclops.js';
import { damp, noise1, rand } from '../core/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V(), UP = V(0, 1, 0);

/** Xích: mỗi sợi là một chuỗi mắt xích xếp theo đường võng; đứt thì từng mắt văng ra rồi rơi. */
export class Chains {
  constructor(scene, max = 9, links = 30) {
    this.max = max; this.n = links; const g = new THREE.TorusGeometry(.5, .135, 6, 12); g.scale(.72, 1.22, 1); this.mat = shadowMaterial({ rim: .75, scale: 1 });
    // khối xích dùng instancing nên cần đỉnh riêng
    this.mat.vertexShader = /* glsl */`uniform float uTime; varying vec3 vN, vV, vP, vW; varying float vAO, vNail, vDis;
      #include <common>
      #include <fog_pars_vertex>
      void main(){ vec4 w = instanceMatrix * vec4(position, 1.); vN = normalize(mat3(viewMatrix) * mat3(instanceMatrix) * normal); vec4 mvPosition = viewMatrix * w; vV = -mvPosition.xyz; vW = w.xyz; vP = position * 1.4 + instanceMatrix[3].xyz * .3; vAO = 1.; vNail = 0.; vDis = 0.; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`;
    this.im = new THREE.InstancedMesh(g, this.mat, max * links); this.im.frustumCulled = false; this.im.count = 0; this.im.visible = false; scene.add(this.im); this.list = [];
  }
  /** a, b: hai đầu (cập nhật trực tiếp). sag: độ võng. size: cỡ mắt xích. */
  add(a, b, o = {}) { if (this.list.length >= this.max) return null; const c = { a, b, sag: o.sag ?? 1, size: o.size ?? .6, k: 0, broken: false, L: null, life: 1, tug: 0, seed: rand(50) }; this.list.push(c); return c; }
  /** Đứt ở đầu b. */
  snap(c, F) { if (!c || c.broken) return; c.broken = true; c.t = 0; c.L = c.P.map((p, i) => ({ p: p.clone(), v: V(rand(-5, 5), rand(2, 9) * (.4 + i / c.P.length), rand(-5, 5)).addScaledVector(F, rand(2, 9)), r: rand(6), w: rand(-9, 9), q: c.Q[i].clone() })); }
  clear() { this.list.length = 0; this.im.count = 0; this.im.visible = false; }
  update(dt, t) {
    if (!this.list.length) return; let w = 0; const put = (p, q, s) => { this.im.setMatrixAt(w++, _m.compose(p, q, _s.setScalar(s))); };
    for (const c of this.list) {
      if (c.broken) { c.t += dt; const s = c.size * Math.max(0, 1 - c.t / 1.5) ** .5; for (const l of c.L) { l.v.y -= 17 * dt; l.p.addScaledVector(l.v, dt); if (l.p.y < .15 && l.v.y < 0) { l.p.y = .15; l.v.y *= -.35; l.v.x *= .7; l.v.z *= .7; } l.r += l.w * dt; put(l.p, _q.copy(l.q).multiply(_qr(l.r)), s); } continue; }
      c.k = Math.min(1, c.k + dt * 2.4); c.tug = damp(c.tug, 0, 5, dt); c.P ||= []; c.Q ||= []; const D = _a.copy(c.b).sub(c.a), L = D.length(), n = Math.min(this.n, Math.max(4, Math.ceil(L / (c.size * 1.62)))), sag = c.sag * (1 - c.tug * .8) + Math.sin(t * 7 + c.seed) * .06 * c.tug; const at = (u, o) => o.copy(c.a).addScaledVector(D, u).setY(c.a.y + D.y * u - Math.sin(u * Math.PI) * sag + noise1(t * 14 + u * 9, c.seed) * c.tug * .35);
      for (let i = 0; i < n; i++) { const u = (i + .5) / n; if (u > c.k) break; at(u, _b); at(Math.min(1, u + .02), _c); _y.copy(_c).sub(_b).normalize(); _x.crossVectors(_y, UP); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _z.crossVectors(_x, _y); if (i % 2) { _c.copy(_x); _x.copy(_z); _z.copy(_c).negate(); } _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); (c.P[i] ||= V()).copy(_b); (c.Q[i] ||= new THREE.Quaternion()).copy(_q); put(_b, _q, c.size); } c.P.length = c.Q.length = Math.min(c.P.length, n);
    }
    this.im.count = w; this.im.visible = w > 0; this.im.instanceMatrix.needsUpdate = true;
  }
}
const _qq = new THREE.Quaternion(), _e = new THREE.Euler(); const _qr = (r) => _qq.setFromEuler(_e.set(r, r * .7, r * .4));

export class Stag {
  constructor(scene, gltf, smoke) {
    this.scene = scene; this.smoke = smoke; const g = parts(gltf).stag; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.mat = shadowMaterial({ ao: true, rim: .62, scale: .85, near: 0, side: THREE.DoubleSide }); const dis = this.mat.uniforms.uDissolve, m = new THREE.Mesh(g, this.mat); m.frustumCulled = false;
    this.fur = furMesh(g, 1200, { len: [.10, .46], w: .020, out: .35, dissolve: dis, flow: (p, n, o) => o.set(p.x * .12, -1, 0).normalize(), keep: (p) => p.y < .42 }); this.root.add(m, this.fur);
    this.eyeM = new FxMaterial({ uniforms: { uG: { value: 0 } }, vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `uniform float uG; void main(){ if (uG < .02) discard; gl_FragColor = vec4(vec3(1.4, 1.55, 1.65) * uG, 1.); }` });
    this.eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), this.eyeM); e.scale.set(.074, .026, .03); e.position.set(s * .112, .690, .424); e.rotation.set(0, s * .55, s * .32); e.frustumCulled = false; e.renderOrder = 5; this.root.add(e); return e; });
    this.drips = []; this.dis = 1; this.disTo = 1; this.k = 4; this.pos = V(); this.yaw = 0; this.scale = 3.2; this.t = 0; this.rage = 0; this.lean = 0; this.leanTo = 0; this.roll = 0; this.rollTo = 0; this.glow = 0; this.glowTo = 0; this.e = 0;
  }
  /** Giẻ rách rủ dọc cánh tay: dùng chung đường cong của cánh tay bóng. */
  drip(hand) {
    let d = this.drips.find((x) => !x.hand); if (!d) { const n = 90, A = new Float32Array(n * 4), g = new THREE.InstancedBufferGeometry(), S = strip(); for (let i = 0; i < n; i++) A.set([Math.random() ** .8 * .98, rand(-1, 1), rand(.35, 1) ** 1.8, Math.random()], i * 4); g.setAttribute('position', S.pos); g.setIndex(S.ix); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n; d = { mat: new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime }, vertexShader: /* glsl */`attribute vec4 aA; uniform vec3 uP0, uP1, uP2, uP3, uDrag; uniform float uR0, uR1, uTime; varying float vT, vR, vE; void main(){ float t = position.y, u = aA.x, s = 1. - u; vT = t; vR = aA.w; vE = 1.; vec3 c = uP0*(s*s*s) + uP1*(3.*s*s*u) + uP2*(3.*s*u*u) + uP3*(u*u*u); float r = mix(uR0, uR1, u); vec3 d = normalize((uP1-uP0)*(3.*s*s) + (uP2-uP1)*(6.*s*u) + (uP3-uP2)*(3.*u*u) + 1e-5), sd = normalize(cross(d, vec3(0., 1., 0.)) + 1e-4); c += sd * aA.y * r * .8 - vec3(0., r * .55, 0.); float L = aA.z * r * 4.6; vec3 fl = vec3(0., -1., 0.) + uDrag + .12 * vec3(sin(uTime * 1.6 + aA.w * 40.), 0., cos(uTime * 1.3 + aA.w * 30.)); vec3 a = c + fl * L * t, b = c + fl * L * (t + .05) + uDrag * .3 * L * t; vec4 m0 = viewMatrix * vec4(a, 1.), m1 = viewMatrix * vec4(b, 1.); vec2 q = normalize(m1.xy - m0.xy + 1e-5); m0.xy += vec2(-q.y, q.x) * position.x * r * (.10 + .20 * fract(aA.w * 5.1)) * pow(1. - t, .65); gl_Position = projectionMatrix * m0; }`, fragmentShader: FUR_FRAG }), drag: V(), prev: V() }; d.mesh = new THREE.Mesh(g, d.mat); d.mesh.frustumCulled = false; d.mesh.renderOrder = 3; this.scene.add(d.mesh); this.drips.push(d); }
    d.hand = hand; const a = hand.armMat.uniforms, u = d.mat.uniforms; for (const k of ['uP0', 'uP1', 'uP2', 'uP3', 'uR0', 'uR1', 'uDissolve']) u[k] = a[k]; u.uDrag = { value: d.drag }; d.mat.uniformsNeedUpdate = true; return d;
  }
  show(pos, yaw, scale) { this.pos.copy(pos); this.yaw = yaw; this.scale = scale; this.dis = this.disTo = 0; this.lean = this.leanTo = this.roll = this.rollTo = this.rage = this.glow = this.glowTo = 0; }
  hide(k = 4) { this.disTo = 1; this.k = k; this.glowTo = 0; }
  /** Gốc cánh tay: side ±1. */
  shoulder(out, side) { return out.set(side * 1.90, -.03, .05).applyMatrix4(this.root.matrixWorld); }
  update(dt) {
    this.t += dt; this.dis = damp(this.dis, this.disTo, this.k, dt); const vis = this.dis < .97; this.root.visible = vis; for (const d of this.drips) { const h = d.hand; d.mesh.visible = !!h && h.busy && h.arm.visible; if (h) { if (!h.busy) d.hand = null; else { _a.copy(h.pos).sub(d.prev).divideScalar(Math.max(dt, .004)); if (_a.length() > 90) _a.set(0, 0, 0); d.prev.copy(h.pos); d.drag.lerp(_a.multiplyScalar(-.030), 1 - Math.exp(-7 * dt)); } } } if (!vis) return;
    this.lean = damp(this.lean, this.leanTo, 9, dt); this.roll = damp(this.roll, this.rollTo, 9, dt); this.glow = damp(this.glow, this.glowTo, 8, dt); this.rage = damp(this.rage, 0, 2, dt); this.mat.uniforms.uDissolve.value = this.dis; const n = this.rage; this.eyeM.uniforms.uG.value = this.glow * (1 + .25 * noise1(this.t * 18, 3) * n);
    this.root.position.copy(this.pos); this.root.position.x += noise1(this.t * 22, 1) * .25 * n; this.root.position.y += Math.sin(this.t * 1.25) * .05 * this.scale; this.root.rotation.set(this.lean + Math.sin(this.t * 1.1) * .015, this.yaw + noise1(this.t * .5, 7) * .05, this.roll + noise1(this.t * 20, 2) * .02 * n, 'YXZ'); this.root.scale.setScalar(this.scale); this.root.updateMatrixWorld();
    this.e += dt * 40; const S = this.scale; while (this.e > 1) { this.e--; _b.set(rand(-1.5, 1.5), rand(-3.4, -1.4), rand(-.5, .7)).applyMatrix4(this.root.matrixWorld); this.smoke.puff(_b.x, Math.max(.3, _b.y), _b.z, { s0: .5 * S, s1: rand(.9, 1.7) * S, life: rand(1, 2), a: .7, vx: rand(-.7, .7), vy: rand(.1, .7), vz: rand(-.5, .5) }); }
  }
}
