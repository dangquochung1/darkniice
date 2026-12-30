// Bàn tay bóng tối: 17 xương, nhiều thế tay, cánh tay Bezier nối về chỗ neo. Dùng lại qua hồ (pool).
import * as THREE from 'three';
import * as SkeletonUtils from '../../vendor/jsm/utils/SkeletonUtils.js';
import { shadowMaterial, armMaterial, shared } from './materials.js';
import { damp, clamp, noise1, rand } from '../core/util.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
// f: độ co 3 đốt của từng ngón; th: ngón cái [co, khép, đốt 2, đốt 3]; s: xòe ngang
export const POSES = {
  open:  { f: [[.10, .16, .12], [.06, .14, .10], [.10, .16, .12], [.16, .20, .14]], th: [.05, -.10, .05, .05], s: 1 },
  flat:  { f: [[-.06, .0, .0], [-.06, .0, .0], [-.06, .0, .0], [-.06, .0, .0]], th: [-.05, -.10, 0, 0], s: .7 },
  spread:{ f: [[-.16, .22, .20], [-.20, .20, .20], [-.16, .22, .20], [-.10, .26, .22]], th: [-.10, -.35, .15, .2], s: 1.8 },
  claw:  { f: [[.02, .72, .62], [.0, .74, .64], [.04, .74, .64], [.10, .78, .66]], th: [.12, .0, .45, .55], s: 1.3 },
  reach: { f: [[.18, .42, .30], [.30, .62, .42], [.44, .74, .50], [.52, .80, .52]], th: [.15, .05, .30, .30], s: 1.1 },
  grab:  { f: [[.80, .92, .60], [.78, .98, .64], [.82, .98, .62], [.88, .94, .60]], th: [.45, .30, .55, .55], s: .6 },
  fist:  { f: [[1.36, 1.62, .95], [1.40, 1.64, .95], [1.40, 1.62, .95], [1.42, 1.58, .95]], th: [.55, .62, .75, .85], s: .1 },
  point: { f: [[.0, .06, .04], [1.30, 1.55, .9], [1.36, 1.55, .9], [1.40, 1.50, .9]], th: [.50, .55, .7, .7], s: .2 },
  flick: { f: [[1.05, 1.35, .7], [.22, .30, .2], [.30, .40, .25], [.36, .44, .3]], th: [.45, .55, .5, .3], s: .9 },
  cup:   { f: [[.28, .38, .26], [.28, .40, .28], [.30, .40, .28], [.36, .44, .30]], th: [.10, -.10, .25, .25], s: .8 },
  over:  { f: [[.62, .42, .26], [.82, .46, .28], [.96, .50, .30], [1.02, .54, .32]], th: [-.05, -.38, .10, .14], s: 1.35 },
  hang:  { f: [[.10, .26, .20], [.16, .32, .24], [.24, .40, .28], [.34, .46, .32]], th: [.12, -.05, .28, .30], s: 1.7 },
  limp:  { f: [[.30, .50, .36], [.38, .58, .42], [.46, .64, .46], [.52, .70, .48]], th: [.18, .10, .30, .25], s: .8 },
};
const SPREAD = [.12, .02, -.10, -.24];
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _e = new THREE.Euler();

export class ShadowHand {
  constructor(sys, src, lod) {
    this.sys = sys; this.lod = lod; this.obj = SkeletonUtils.clone(src); this.root = new THREE.Group(); this.root.add(this.obj); this.mat = shadowMaterial({ ao: true, rim: .62, scale: 1 }); this.bones = {};
    this.obj.traverse((o) => { if (o.isMesh) { o.material = this.mat; o.frustumCulled = false; o.castShadow = lod !== 'lo'; this.mesh = o; } if (o.isBone) { this.bones[o.name] = o; o.userData.rest = o.quaternion.clone(); } });
    this.armMat = armMaterial({ rim: .55 }); this.arm = new THREE.Mesh(sys.tube[lod], this.armMat); this.arm.frustumCulled = false; this.arm.castShadow = false;
    sys.scene.add(this.root, this.arm); this.cur = new Float32Array(18); this.tgt = new Float32Array(18); this.anchor = new THREE.Vector3(); this.anchorTan = new THREE.Vector3(0, 1, 0); this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.prev = new THREE.Vector3(); this.reset();
  }
  reset() { this.side = 1; this.scale = 1; this.seed = Math.random() * 100; this.dis = 1; this.disTo = 0; this.disK = 8; this.twitch = .05; this.poseK = 14; this.armOn = true; this.armR = 1.9; this.armTension = .42; this.smoke = 1; this.fade = 1; this.flash = 0; this.auto = null; this.busy = true; this.setPose('limp', 1e3); this.cur.set(this.tgt); this.root.visible = this.arm.visible = false; this._emit = 0; this._fresh = true; this.ttl = 7; this.slim = .94; this.armDir = null; }
  setPose(name, k = 14) {
    const p = typeof name === 'string' ? POSES[name] : name; for (let i = 0; i < 4; i++) { for (let j = 0; j < 3; j++) this.tgt[i * 4 + j] = p.f[i][j]; this.tgt[i * 4 + 3] = p.lat ? p.lat[i] : SPREAD[i] * (p.s - 1); }
    this.th = this.th || new Float32Array(4); this.thT = p.th; this.poseK = k; if (k > 500) this.th.set(p.th); return this;
  }
  /** Đặt cổ tay: dir = hướng ngón, up = mu bàn tay hướng ra. */
  place(pos, dir, up) { this.pos.copy(pos); this._basis(dir, up, this.quat); return this; }
  aim(pos, dir, up, k, dt) { const a = 1 - Math.exp(-k * dt); if (pos) this.pos.lerp(pos, a); if (dir) { this._basis(dir, up, _q); this.quat.slerp(_q, a); } return this; }
  _basis(dir, up, out) { _z.copy(dir).normalize(); _y.copy(up); _x.crossVectors(_y, _z); if (_x.lengthSq() < 1e-5) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); _m.makeBasis(_x, _y, _z); out.setFromRotationMatrix(_m); }
  show(k = 9) { this.disTo = 0; this.disK = k; return this; }
  hide(k = 7) { this.disTo = 1; this.disK = k; this.auto = this.auto && this.autoKeep ? this.auto : null; return this; }
  /** Điểm giữa lòng bàn tay trong thế giới. */
  palm(out, k = .62) { return out.set(0, -.18, k).multiplyScalar(this.scale).applyQuaternion(this.quat).add(this.pos); }
  update(dt, time) {
    if ((this.ttl -= dt) <= 0 && this.disTo === 0) this.hide(7);
    this.dis = damp(this.dis, this.disTo, this.disK, dt); if (this.disTo === 1 && this.dis > .94) { this.busy = false; this.root.visible = this.arm.visible = false; return; }
    this.auto?.(dt, time); const vis = this.dis < .97; this.root.visible = vis; this.arm.visible = vis && this.armOn;
    const k = 1 - Math.exp(-this.poseK * dt), B = this.bones, tw = this.twitch;
    for (let i = 0; i < 4; i++) { const b = i * 4; for (let j = 0; j < 4; j++) this.cur[b + j] += (this.tgt[b + j] - this.cur[b + j]) * k; for (let j = 0; j < 3; j++) { const o = B[FINGERS[i] + (j + 1)], n = noise1(time * (1.1 + i * .23) + j * .4, this.seed + i) * tw; _e.set(-this.cur[b + j] - n, 0, j === 0 ? this.cur[b + 3] : 0); o.quaternion.copy(o.userData.rest).multiply(_q.setFromEuler(_e)); } }
    for (let j = 0; j < 4; j++) this.th[j] += (this.thT[j] - this.th[j]) * k; const n = noise1(time * .9, this.seed + 7) * tw;
    _e.set(-this.th[0] - n, 0, -this.th[1]); B.thumb1.quaternion.copy(B.thumb1.userData.rest).multiply(_q.setFromEuler(_e)); _e.set(-this.th[2] - n, 0, 0); B.thumb2.quaternion.copy(B.thumb2.userData.rest).multiply(_q.setFromEuler(_e)); _e.set(-this.th[3], 0, 0); B.thumb3.quaternion.copy(B.thumb3.userData.rest).multiply(_q.setFromEuler(_e));
    this.root.position.copy(this.pos); this.root.quaternion.copy(this.quat); this.root.scale.set(this.scale * this.side * this.slim, this.scale * this.slim, this.scale);
    const u = this.mat.uniforms, a = this.armMat.uniforms; u.uDissolve.value = a.uDissolve.value = this.dis; u.uFade.value = a.uFade.value = this.fade; this.flash = damp(this.flash, 0, 9, dt); u.uFlash.value = a.uFlash.value = this.flash;
    if (this.armOn) {
      const S = this.scale; _z.set(0, 0, 1).applyQuaternion(this.quat); _y.set(0, 1, 0).applyQuaternion(this.quat); a.uP3.value.copy(this.pos).addScaledVector(_z, -.80 * S); const L = a.uP3.value.distanceTo(this.anchor);
      a.uP0.value.copy(this.anchor); a.uP1.value.copy(this.anchor).addScaledVector(this.anchorTan, L * this.armTension); a.uP2.value.copy(a.uP3.value).addScaledVector(this.armDir ?? _z, -L * this.armTension * .9); a.uUp.value.copy(_y); a.uR1.value = .222 * S * this.slim; a.uR0.value = .222 * S * this.armR; a.uLen.value = L / S;
    }
    const sp = this._fresh ? 0 : _p.copy(this.pos).sub(this.prev).length() / Math.max(dt, 1e-3); this.prev.copy(this.pos); this._fresh = false; this.speed = sp;
    if (this.sys.smoke && this.smoke > 0 && this.dis < .8) { this._emit += dt * (2 + Math.min(sp, 14) * 2.2) * this.smoke; while (this._emit > 1) { this._emit--; const S = this.scale; _p.set(rand(-.35, .35), rand(-.1, .1), rand(-.7, 1.1)).multiplyScalar(S).applyQuaternion(this.quat).add(this.pos); this.sys.smoke.puff(_p.x, _p.y, _p.z, { s0: .28 * S, s1: .95 * S, life: rand(.45, .95), a: .5, vx: rand(-.2, .2), vy: rand(.1, .5), vz: rand(-.2, .2) }); } }
  }
}

/** Bản bàn tay ngón thon: co các ngón về trục xương ngay trên lưới gốc rồi tính lại pháp tuyến, nên ngón tách nhau mà không méo sáng. */
function slender(src, thin) {
  const out = SkeletonUtils.clone(src); out.traverse((o) => {
    if (!o.isSkinnedMesh) return; const g = o.geometry = o.geometry.clone(), P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, name = o.skeleton.bones.map((b) => b.name), head = {}; o.skeleton.boneInverses.forEach((m, i) => { head[name[i]] = new THREE.Vector3().setFromMatrixPosition(_m.copy(m).invert()); });
    const chain = {}; for (const f of [...FINGERS, 'thumb']) { const h = [1, 2, 3].map((k) => head[f + k]); chain[f] = [...h, h[2].clone().addScaledVector(_x.copy(h[2]).sub(h[1]), .9)]; }
    const p = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(), ln = new THREE.Line3();
    for (let i = 0; i < P.count; i++) {
      const w = {}; for (let k = 0; k < 4; k++) { const m = name[SI.getComponent(i, k)]?.match(/^(index|middle|ring|pinky|thumb)(\d)$/); if (m) w[m[1]] = (w[m[1]] || 0) + SW.getComponent(i, k) * (m[1] === 'thumb' && m[2] === '1' ? .35 : 1); }
      const f = Object.keys(w).sort((a, b) => w[b] - w[a])[0]; if (!f || w[f] < .02) continue; p.fromBufferAttribute(P, i); let bd = 1e9; for (let k = 0; k < 3; k++) { ln.set(chain[f][k], chain[f][k + 1]).closestPointToPoint(p, true, q); const d = q.distanceToSquared(p); if (d < bd) { bd = d; c.copy(q); } }
      const e = clamp(w[f]), k = 1 + (thin - 1) * e * e * (3 - 2 * e); p.sub(c).multiplyScalar(k).add(c); P.setXYZ(i, p.x, p.y, p.z);
    }
    g.deleteAttribute('normal'); g.computeVertexNormals();
  }); return out;
}

export class HandSystem {
  constructor(scene, hi, lo, smoke) {
    this.scene = scene; this.src = { hi, lo, thin: slender(hi, .64) }; this.smoke = smoke; this.all = []; this.tube = {}; this.time = 0;
    for (const [k, n, m] of [['hi', 30, 14], ['lo', 14, 8]]) { const pos = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), i / n); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.tube[k] = g; } this.tube.thin = this.tube.hi;
  }
  get(o = {}) { const lod = o.lod ?? 'hi'; let h = this.all.find((x) => !x.busy && x.lod === lod); if (!h) { h = new ShadowHand(this, this.src[lod], lod); this.all.push(h); } h.reset(); Object.assign(h, { side: o.side ?? 1, scale: o.scale ?? 1 }); if (o.pose) h.setPose(o.pose, 1e3), h.cur.set(h.tgt); return h; }
  update(dt) { this.time += dt; for (const h of this.all) if (h.busy) h.update(dt, this.time); }
  hideAll(k = 7) { for (const h of this.all) if (h.busy) h.hide(k); }
}
