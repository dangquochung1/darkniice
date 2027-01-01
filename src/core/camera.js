// Camera góc nhìn thứ ba + các cảnh quay riêng cho màn chờ và chiêu O.
import * as THREE from 'three';
import { clamp, damp, noise1, lerp, wrapPi } from './util.js';

const _t = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3();
export class CameraRig {
  constructor(world) {
    this.cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .08, 700); this.world = world;
    this.yaw = 0; this.pitch = .25; this.dist = 4.9; this.wantDist = 4.9; this.target = new THREE.Vector3(0, 1.2, 0); this.shake = 0; this.kick = 0; this.idle = 0;
    this.pos = new THREE.Vector3(0, 3, 8); this.fov = 42; this.shot = null; this.shotW = 0; this.free = false; this.time = 0; this.userTurn = 0;
  }
  resize(a) { this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
  addShake(v) { this.shake = Math.min(1.6, this.shake + v); }
  /** Cảnh quay riêng: fn(t, out) điền out.pos / out.at / out.fov / out.roll / out.shift, out.lift (ống kính trượt ngang, dọc; -1..1). */
  play(fn, inDur = .35, outDur = .7) { this.shot = { fn, t: 0, in: inDur, out: outDur, ending: false }; }
  stop() { if (this.shot) this.shot.ending = true; }
  /** Ngả tầm nhìn về phía điểm p trong `sec` giây cho chiêu tầm xa. Người chơi vẫn xoay được camera. */
  assist(p, sec, w = .4, zoom = 2, o = {}) { this.as = { p: p.clone(), t: sec, w, zoom, up: o.up ?? .5, tilt: o.tilt ?? 0, side: o.side ?? 0 }; }
  cut() { this.shotW = this.shot && !this.shot.ending ? 1 : 0; }
  update(dt, input, hero) {
    this.time += dt; const free = !this.shot || this.shot.ending;   // this.free: cảnh quay trong vực, không bị tường sân giữ lại
    if (input && free) {
      if (Math.abs(input.drag.x) + Math.abs(input.drag.y) > 0) this.userTurn = 2.2;
      this.yaw -= input.drag.x * .0052; this.pitch = clamp(this.pitch + input.drag.y * .0040, .02, 1.05); this.wantDist = clamp(this.wantDist * (1 + input.wheel * .09), 2.4, 13);
      const q = (input.held('KeyQ') ? 1 : 0) - (input.held('KeyE') ? 1 : 0); if (q) { this.yaw += q * dt * 2.1; this.userTurn = 1.2; }
      this.userTurn -= dt;
      // tự xoay nhẹ ra sau lưng khi chạy ngang, để không cần đụng chuột
      if (hero.moving && this.userTurn <= 0) { const side = Math.sin(hero.yaw - this.yaw - Math.PI); this.yaw += side * dt * .75; }
    }
    const A = this.as; this.aw = damp(this.aw || 0, A && A.t > 0 ? 1 : 0, A && A.t > 0 ? 4.5 : 2.6, dt); if (A) { A.t -= dt; if (A.t <= 0 && this.aw < .02) this.as = null; else if (A.t > 0 && this.userTurn <= 0 && free) { const dx = A.p.x - hero.pos.x, dz = A.p.z - hero.pos.z; if (dx * dx + dz * dz > 2) { const off = wrapPi(Math.atan2(-dx, -dz) - this.yaw), lim = .42; if (Math.abs(off) > lim) this.yaw += (off - Math.sign(off) * lim) * (1 - Math.exp(-dt * 4.5)); } } }
    this.dist = damp(this.dist, this.wantDist + (A ? A.zoom * this.aw : 0), 4, dt);
    _t.copy(hero.pos); _t.y += 1.12; if (A) { _t.x = lerp(_t.x, A.p.x, A.w * this.aw); _t.z = lerp(_t.z, A.p.z, A.w * this.aw); _t.y += A.up * this.aw; _t.x += Math.cos(this.yaw) * A.side * this.aw; _t.z -= Math.sin(this.yaw) * A.side * this.aw; } this.target.x = damp(this.target.x, _t.x, 9, dt); this.target.z = damp(this.target.z, _t.z, 9, dt); this.target.y = damp(this.target.y, _t.y, hero.pos.y > this.target.y ? 5 : 8, dt);
    const pt = clamp(this.pitch + (A ? A.tilt * this.aw : 0), .02, 1.05), cp = Math.cos(pt), sp = Math.sin(pt);
    _p.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, this.target.y + sp * this.dist, this.target.z + Math.cos(this.yaw) * cp * this.dist);
    const r = Math.hypot(_p.x, _p.z), lim = 13.0; if (r > lim) { const k = lim / r; _p.x *= k; _p.z *= k; _p.y += (r - lim) * .34; }
    _p.y = Math.max(_p.y, .3); let fov = 42, roll = 0, shift = 0, lift = 0; _d.copy(this.target);
    if (this.shot) {
      const s = this.shot; s.t += dt; this.shotW = s.ending ? Math.max(0, this.shotW - dt / s.out) : Math.min(1, this.shotW + dt / Math.max(s.in, 1e-3));
      const o = { pos: new THREE.Vector3().copy(_p), at: new THREE.Vector3().copy(_d), fov, roll: 0, shift: 0, lift: 0 }; s.fn(s.t, o); const w = this.shotW * this.shotW * (3 - 2 * this.shotW);
      const cr = Math.hypot(o.pos.x, o.pos.z); if (cr > 12.7 && !this.free) { o.pos.x *= 12.7 / cr; o.pos.z *= 12.7 / cr; } _p.lerp(o.pos, w); _d.lerp(o.at, w); if (this.free && this.cam.aspect < 1.5) o.fov = Math.min(96, 2 * Math.atan(Math.tan(o.fov * Math.PI / 360) * Math.min(2, 1.5 / this.cam.aspect)) * 180 / Math.PI); fov = lerp(fov, o.fov, w); roll = o.roll * w; shift = o.shift * w; lift = o.lift * w; if (s.ending && this.shotW <= 0) this.shot = null;
    }
    this.shake = Math.max(0, this.shake - dt * 2.6); const k = this.shake * this.shake; const T = this.time * 26;
    _p.x += noise1(T, 1) * .16 * k; _p.y += noise1(T, 2) * .16 * k; roll += noise1(T, 3) * .022 * k; this.kick = damp(this.kick, 0, 9, dt);
    this.cam.position.copy(_p); this.cam.lookAt(_d); this.cam.rotateZ(roll); this.fov = damp(this.fov, fov + this.kick, 14, dt); this.cam.fov = this.fov; this.cam.updateProjectionMatrix();
    if (shift || lift) { this.cam.projectionMatrix.elements[8] = -shift; this.cam.projectionMatrix.elements[9] = lift; this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert(); }
    this.cam.updateMatrixWorld();
  }
}
