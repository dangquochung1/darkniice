// "Ảnh chờ": dựng lại bố cục ảnh 1 bằng 3D quanh cô bé. Dùng cho màn mở đầu, lúc đứng yên và cú cắt cảnh của chiêu O.
import * as THREE from 'three';
import { damp, lerp, noise1, ease, clamp } from './core/util.js';

// Toạ độ đo từ ảnh gốc: 1 px = 1.5m / 1090px, gốc ở chân cô bé; x+ = bên phải người xem, z+ = về phía người xem.
// n: điểm neo trên thân quái; t: hướng cánh tay rời thân
const HANDS = [
  { side: 1, scale: .53, pose: 'over', p: [1.10, 1.93, .16], d: [-.74, -.20, .60], u: [.22, .92, .30], n: [1.05, -.20, .1], t: [.85, .25, .45], sway: .035, tw: .10, lod: 'hi' },         // bàn tay khổng lồ vươn từ bên phải qua đầu cô bé
  { side: -1, scale: .375, pose: 'hang', p: [-1.00, 1.20, .30], d: [.10, -.98, .14], u: [-.16, .14, .97], n: [-1.02, -.35, .1], t: [-.35, -.85, .35], sway: .025, tw: .08, lod: 'hi' },     // bàn tay lớn rủ bên trái
  { side: -1, scale: .235, pose: 'hang', p: [-.47, 1.98, .12], d: [.13, -.98, .12], u: [-.25, .12, .96], n: [-.45, -.72, .3], t: [-.05, -1, .25], sway: .02, tw: .14, lod: 'hi' },          // bàn tay chạm tay cô bé
  { side: 1, scale: .155, pose: 'open', p: [-1.02, 1.17, .10], d: [.97, .20, .10], u: [.05, .35, .93], n: [-1.15, -.1, .0], t: [-.7, -.6, .1], sway: .02, tw: .16, lod: 'lo' },
  { side: 1, scale: .20, pose: 'limp', p: [.36, 2.30, -.22], d: [.90, -.38, .18], u: [.35, .86, .36], n: [.45, -.3, .4], t: [.2, -.2, 1], sway: .02, tw: .14, lod: 'lo' },
  { side: 1, scale: .12, pose: 'limp', p: [1.02, 1.22, -.1], d: [-.22, -.97, .05], u: [.2, .1, .97], n: [1.1, -.5, .0], t: [.4, -.9, .1], sway: .02, tw: .18, lod: 'lo' },
];
const IMPS = [[-1.18, 2.36, -.20, .25], [-1.30, 1.92, -.02, .22], [-1.10, 1.50, -.25, .23], [-1.26, 1.10, -.10, .19], [1.12, 2.62, -.45, .27], [1.60, 1.92, -.40, .19], [2.02, 2.52, -.9, .24], [-2.05, 2.72, -1.0, .25]];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Tableau {
  constructor(g) { this.g = g; this.on = false; this.hands = []; this.imps = []; this.t = 0; this.parallax = { x: 0, y: 0, tx: 0, ty: 0 }; }
  local(out, x, y, z) { const h = this.g.hero, s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(h.pos.x + c * x + s * z, h.pos.y + y, h.pos.z - s * x + c * z); }
  dir(out, x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(c * x + s * z, y, -s * x + c * z); }
  /** fast: hiện ngay (dùng cho chiêu O và màn mở đầu). */
  enter(o = {}) {
    if (this.on) return; this.on = true; this.t = o.fast ? 9 : 0; const { hero, demon, hands } = this.g; this.yaw = o.yaw ?? hero.yaw; hero.pose = 'ref'; demon.setMode('loom'); if (o.snap) { demon.snap({ pos: hero.pos, yaw: this.yaw }); demon.dis = .3; hero.wRef = 1; } this.leave = false;
    this.hands = HANDS.map((h, i) => { const m = hands.get({ side: h.side, scale: h.scale, pose: h.pose, lod: h.lod }); m.twitch = h.tw; m.smoke = i < 3 ? .5 : 0; m.show(o.fast ? 12 : 3.2 - i * .25); m.armR = i === 1 ? 2.3 : 1.7; m.ttl = 1e9; this.local(_a, h.p[0] * 1.35, h.p[1] + .5, h.p[2] - .9); m.place(_a, this.dir(_b, ...h.d), this.dir(_c, ...h.u)); m.auto = (dt) => this._drive(m, h, i, dt); return m; });
    this.imps = IMPS.map(([x, y, z, s], i) => { this.local(_a, x * .5, y + .3, z - 1.2); const m = demon.imp({ pos: _a, yaw: this.yaw, scale: s, bob: .035 }); m.k = 2.5; m.ttl = 1e9; m.auto = (dt) => { this.local(_b, x + noise1(this.t * .25, i) * .08, y + noise1(this.t * .3, i + 9) * .06, z); m.pos.lerp(_b, 1 - Math.exp(-dt * (o.fast ? 9 : 1.9))); m.yaw = this.yaw + (x < 0 ? .35 : -.35); m.eyeTarget = null; }; return m; });
  }
  _drive(m, h, i, dt) {
    const t = this.g.time, creep = Math.sin(t * .42 + i) * h.sway; this.local(_a, h.p[0] + creep * (h.p[0] > 0 ? -1 : 1), h.p[1] + Math.sin(t * .63 + i * 1.7) * h.sway, h.p[2] + Math.cos(t * .5 + i) * h.sway); m.aim(_a, this.dir(_b, h.d[0], h.d[1] + Math.sin(t * .5 + i) * .05, h.d[2]), this.dir(_c, ...h.u), this.t > 5 ? 6 : 2.2, dt); m.anchor.set(...h.n).applyMatrix4(this.g.demon.root.matrixWorld); this.dir(m.anchorTan, ...h.t).normalize();
  }
  exit(k = 6) { if (!this.on) return; this.on = false; const { hero, demon } = this.g; hero.pose = this.g.skills?.possess > 0 ? 'puppet' : 'normal'; demon.setMode(this.g.skills?.possess > 0 ? 'possess' : 'lurk'); for (const h of this.hands) h.hide(k); for (const m of this.imps) { m.k = k; m.hide(); } this.hands = []; this.imps = []; }
  update(dt) { if (this.on) this.t += dt; const p = this.parallax; p.x = damp(p.x, p.tx, 3, dt); p.y = damp(p.y, p.ty, 3, dt); }
  /** Góc máy của ảnh 1: thấp sát cỏ, ngước lên, chân cô bé ở đáy khung. */
  shot(o, k = 0, shift = 0) {
    const p = this.parallax, asp = this.g.rig.cam.aspect, wide = clamp((asp - .6) / 1.2); const D = 3.95 - k * .35; this.local(o.pos, .05 + p.x * .22 + shift, .30 + p.y * .10 + k * .02, D); this.local(o.at, .06 + shift + p.x * .05, .30 + D * Math.tan(14.4 / 57.3), 0); o.fov = lerp(43, 40, wide); o.roll = 0; return o;
  }
}
