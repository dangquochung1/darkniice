// Bù nhìn rơm bất tử: đội nón lá, lắc lư như con lật đật, bị nhấc/kéo/nện rồi tự nhảy về chỗ.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';
import { damp, rand, clamp, TAU, smooth, lerp } from '../core/util.js';
import { groundHeight, ARENA_R } from '../world/world.js';

let _s = 11; const rnd = () => { _s = (_s * 16807) % 2147483647; return _s / 2147483647; }, rr = (a, b) => a + rnd() * (b - a);
function buildScarecrow() {
  const gs = []; const C = new THREE.Color(); const add = (g, col, jit = .08) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new Float32Array(n * 3); C.set(col); const base = C.clone(); for (let i = 0; i < n; i += 3) { const k = 1 + (rnd() - .5) * jit * 2; for (let j = 0; j < 3; j++) { c[(i + j) * 3] = base.r * k; c[(i + j) * 3 + 1] = base.g * k; c[(i + j) * 3 + 2] = base.b * k; } } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); gs.push(g); };
  const M = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); return g; };
  const bump = (g, a, f = 9) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + a * (Math.sin(x * f + y * 5) * Math.cos(z * f - y * 7) + Math.sin(y * f * 1.7 + x * 11) * .5); p.setX(i, x * n); p.setZ(i, z * n); } g.computeVertexNormals(); return g; };
  const wood = '#4a4038', straw = '#c9b070', strawD = '#9d8449', cloth = '#5b4a44', cloth2 = '#6d5950', indigo = '#2d4168', sack = '#b7a382', hat = '#cdbf93', dark = '#1d1a1c';
  add(M(new THREE.CylinderGeometry(.038, .048, 1.55, 8, 4), 0, .72, 0), wood); add(M(new THREE.CylinderGeometry(.028, .032, 1.52, 7, 2), 0, 1.235, 0, 0, 0, Math.PI / 2 + .02), wood);
  // thân áo vải bố, tay áo rộng rách
  const torso = new THREE.LatheGeometry([[.0, .70], [.19, .70], [.235, .76], [.225, .95], [.205, 1.10], [.215, 1.24], [.15, 1.33], [.07, 1.37]].map((a) => new THREE.Vector2(...a)), 18); add(M(bump(torso, .035), 0, 0, 0), cloth, .10);
  for (const s of [-1, 1]) { const sl = new THREE.CylinderGeometry(.155, .085, .50, 12, 4, true); add(M(bump(sl, .06), s * .40, 1.225, 0, 0, 0, -s * Math.PI / 2 - s * .06), cloth2, .10); add(M(new THREE.CylinderGeometry(.05, .10, .10, 9), s * .665, 1.215, 0, 0, 0, s * Math.PI / 2), straw);
    for (let i = 0; i < 30; i++) { const g = new THREE.ConeGeometry(.0065, rr(.16, .30), 3); g.translate(0, .11, 0); const a = rnd() * TAU; add(M(g, s * .66, 1.215 + Math.sin(a) * .045, Math.cos(a) * .045, rr(-.45, .45), 0, -s * (Math.PI / 2 + rr(-.42, .42))), rnd() < .6 ? straw : strawD, .2); } }
  add(M(new THREE.BoxGeometry(.13, .13, .02), .10, .92, .215, -.05, .3, .15), indigo); add(M(new THREE.BoxGeometry(.11, .12, .02), -.11, 1.08, .205, 0, -.35, -.2), '#7b6a52');
  // rơm xổ ra dưới vạt áo và cổ áo
  for (let i = 0; i < 90; i++) { const a = rnd() * TAU, L = rr(.22, .44), g = new THREE.ConeGeometry(.008, L, 3); g.rotateX(Math.PI); g.translate(0, -L / 2, 0); const r = rr(.05, .19); add(M(g, Math.cos(a) * r, .74, Math.sin(a) * r, Math.sin(a) * -rr(.1, .55), 0, Math.cos(a) * rr(.1, .55)), rnd() < .6 ? straw : strawD, .2); }
  for (let i = 0; i < 40; i++) { const a = rnd() * TAU, L = rr(.10, .19), g = new THREE.ConeGeometry(.007, L, 3); g.translate(0, L / 2, 0); add(M(g, Math.cos(a) * .07, 1.34, Math.sin(a) * .07, Math.sin(a) * rr(.7, 1.3), 0, -Math.cos(a) * rr(.7, 1.3)), rnd() < .6 ? straw : strawD, .2); }
  // khăn chàm, đầu bao tải, mặt khâu
  add(M(new THREE.TorusGeometry(.115, .045, 8, 16), 0, 1.375, 0, Math.PI / 2 + .12), indigo, .16); add(M(new THREE.BoxGeometry(.09, .30, .025, 1, 3), .09, 1.21, .19, -.22, .2, .12), indigo, .16);
  const head = new THREE.SphereGeometry(.165, 18, 14); head.scale(1, 1.08, .96); add(M(bump(head, .03, 14), 0, 1.545, 0), sack, .07);
  const st = (x, y, w, r) => { const g = new THREE.BoxGeometry(w, .013, .012); const z = Math.sqrt(Math.max(0, .163 * .163 - x * x - (y - 1.545) ** 2 * .85)); add(M(g, x, y, z * .97 + .004, -(y - 1.545) * 3, x * 5.5, r), dark, 0); };
  for (const s of [-1, 1]) { st(s * .062, 1.572, .062, .78); st(s * .062, 1.572, .062, -.78); } for (let i = 0; i < 7; i++) { const x = (i - 3) * .023; st(x, 1.488 - Math.cos(x * 16) * .012, .026, (i - 3) * .10); st(x, 1.488 - Math.cos(x * 16) * .012, .026, Math.PI / 2); }
  // nón lá
  const cone = new THREE.ConeGeometry(.40, .235, 28, 6, true); add(M(cone, 0, 1.765, -.015, .07, 0, .05), hat, .06); const under = new THREE.ConeGeometry(.395, .22, 28, 1, true); under.scale(-1, 1, 1); add(M(under, 0, 1.760, -.015, .07, 0, .05), '#6f6345', .06); for (let i = 1; i < 6; i++) add(M(new THREE.TorusGeometry(.40 * i / 5.6, .0045, 4, 28), 0, 1.765 + .1175 - .235 * i / 5.6 + .002, -.015, Math.PI / 2 + .07, 0, 0), '#a8986a', .04);
  const g = mergeGeometries(gs); return g;
}

const MAX = 24, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s3 = new THREE.Vector3(), _ax = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
export const SHADOW_DIR = new THREE.Vector3(-5, 0, 17).normalize();   // hướng bóng đổ do mặt trăng

export class Dummies {
  constructor(scene, eyes) {
    this.scene = scene; this.eyes = eyes; this.list = []; this.moving = false; this.total = 0; this.onHit = null; this.time = 0;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // mờ dần khi sát ống kính, để camera có lùi vào giữa đám bù nhìn cũng không bị che
    mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `float nd = clamp((length(vViewPosition) - 1.0) / 1.9, 0., 1.); if (nd < .999) { vec2 bq = mod(floor(gl_FragCoord.xy), 4.); float ba = mod(bq.x + bq.y * 2., 4.); if (nd <= fract((ba * 4. + mod(bq.x * 3. + bq.y, 4.)) / 16. + .03)) discard; }\n#include <map_fragment>`); };
    this.im = new THREE.InstancedMesh(buildScarecrow(), mat, MAX); this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; this.im.count = 0; for (let i = 0; i < MAX; i++) this.im.setColorAt(i, _c.setRGB(1, 1, 1)); scene.add(this.im);
  }
  add(x, z) {
    if (this.list.length >= MAX) return null; const d = { pos: new THREE.Vector3(x, 0, z), home: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), yaw: 0, tx: 0, tz: 0, vx: 0, vz: 0, sq: 1, vsq: 0, flash: 0, held: 0, holder: null, idle: 9, spin: 0, marks: [], markT: 0, hop: 0, born: 0, phase: rand(TAU), dmg: 0, dead: false, alive: true, chest: new THREE.Vector3(), radius: .45 };
    d.pos.y = 2.2; d.vel.y = -1; this.list.push(d); return d;
  }
  remove(d) { const i = this.list.indexOf(d); if (i < 0) return; for (const m of d.marks) this.eyes.remove(m); d.marks = []; d.alive = false; this.list.splice(i, 1); }
  /** Ẩn/hiện cả nhóm (dùng khi cắt cảnh). */
  show(on) { this.im.visible = on; for (const d of this.list) for (const m of d.marks) m.alpha = on ? 1 : 0; }
  clear() { while (this.list.length) this.remove(this.list[0]); }
  /** Xếp đội hình quanh một điểm. */
  formation(kind, n, c, yaw) {
    this.clear(); const s = Math.sin(yaw), k = Math.cos(yaw); const put = (x, z) => { let X = c.x + k * x + s * z, Z = c.z - s * x + k * z; const r = Math.hypot(X, Z), L = ARENA_R - 4.2; if (r > L) { X *= L / r; Z *= L / r; } this.add(X, Z); };
    if (kind === 'line') for (let i = 0; i < n; i++) put((i - (n - 1) / 2) * 1.5, 4.5); else if (kind === 'ring') for (let i = 0; i < n; i++) { const a = i / n * TAU; put(Math.sin(a) * 4, Math.cos(a) * 4); } else if (kind === 'pack') for (let i = 0; i < n; i++) { const a = i * 2.4, r = .55 + Math.sqrt(i) * .85; put(Math.sin(a) * r, 5 + Math.cos(a) * r); } else put(0, 3.6);
  }
  hit(d, dmg, o = {}) {
    if (!d.alive) return; const dir = o.dir, p = o.power ?? 1; d.idle = 0; d.flash = 1; if (dir) { d.vx += dir.x * 5.2 * p; d.vz += dir.z * 5.2 * p; if (o.knock) { d.vel.x += dir.x * o.knock; d.vel.z += dir.z * o.knock; } } else { d.vx += rand(-3, 3) * p; d.vz += rand(-3, 3) * p; }
    if (o.up) d.vel.y = Math.max(d.vel.y, o.up); d.vsq -= 2.2 * p; d.spin += rand(-1, 1) * p * 2; d.dmg += dmg; this.total += dmg; this.onHit?.(d, dmg, o);
  }
  /** Gieo mắt lên mục tiêu; đủ 5 thì trả về true. */
  mark(d, n = 1) {
    if (!d.alive) return false; d.markT = 9; for (let i = 0; i < n && d.marks.length < 5; i++) d.marks.push(this.eyes.add({ pos: new THREE.Vector3().copy(d.chest), r: .105, open: 1, glow: .55, bias: .06, halo: 1 })); return d.marks.length >= 5;
  }
  clearMarks(d) { const n = d.marks.length; for (const m of d.marks) this.eyes.remove(m); d.marks = []; return n; }
  /** Giữ mục tiêu: chiêu mới giành quyền của chiêu cũ. Mỗi chiêu chỉ điều khiển `to`, `k` của riêng mình nên không giẫm chân nhau. */
  hold(d, sec, k = 9) { const h = { d, to: d.pos.clone(), k }; d.holder = h; d.held = sec; return h; }
  /** Thả; trả về true nếu chiêu này vẫn còn là chủ. */
  release(h) { if (!h || h.d.holder !== h) return false; h.d.holder = null; h.d.held = 0; return h.d.alive; }
  near(p, r, out = []) { out.length = 0; for (const d of this.list) if (Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < r) out.push(d); return out; }
  /** Mục tiêu tốt nhất trước mặt. */
  target(p, yaw, range = 9) { let b = null, bs = 1e9; const fx = Math.sin(yaw), fz = Math.cos(yaw); for (const d of this.list) { const dx = d.pos.x - p.x, dz = d.pos.z - p.z, l = Math.hypot(dx, dz); if (l > range) continue; const dot = (dx * fx + dz * fz) / (l || 1), s = l * (1.65 - dot); if (s < bs) { bs = s; b = d; } } return b; }
  update(dt, host) {
    this.time += dt; const L = this.list; for (let i = 0; i < L.length; i++) {
      const d = L[i]; d.idle += dt; d.born = Math.min(1, d.born + dt * 4); const g = groundHeight(d.pos.x, d.pos.z); const air = d.pos.y > g + .01;
      if (d.held > 0) { d.held -= dt; const H = d.holder; if (H) { d.pos.x = damp(d.pos.x, H.to.x, H.k, dt); d.pos.y = damp(d.pos.y, H.to.y, H.k, dt); d.pos.z = damp(d.pos.z, H.to.z, H.k, dt); } d.vel.set(0, 0, 0); d.idle = 0; if (d.held <= 0) d.holder = null; } else {
        d.vel.y -= 21 * dt; d.pos.addScaledVector(d.vel, dt); if (d.pos.y <= g) { if (d.vel.y < -4) { d.vsq += d.vel.y * .55; d.vx += rand(-2, 2); d.vz += rand(-2, 2); this.onLand?.(d); } d.pos.y = g; d.vel.y = 0; const f = Math.exp(-7 * dt); d.vel.x *= f; d.vel.z *= f; }
        // lững thững nhảy về chỗ cũ
        if (this.moving) d.home.x += Math.cos(this.time * .8 + d.phase) * dt * 1.1; const hx = d.home.x - d.pos.x, hz = d.home.z - d.pos.z, hl = Math.hypot(hx, hz); if (d.idle > (this.moving ? .9 : 2.2) && hl > .12 && d.pos.y <= g + .01) { d.hop -= dt; if (d.hop <= 0) { d.hop = .34; const v = Math.min(3.4, hl * 3.4); d.vel.set(hx / hl * v, 2.6, hz / hl * v); } }
      }
      const r = Math.hypot(d.pos.x, d.pos.z), lim = ARENA_R - 2.6; if (r > lim) { d.pos.x *= lim / r; d.pos.z *= lim / r; }
      // lắc kiểu lật đật
      d.vx += (-d.tx * 95 - d.vx * 5.2) * dt; d.vz += (-d.tz * 95 - d.vz * 5.2) * dt; d.tx = clamp(d.tx + d.vx * dt, -.95, .95); d.tz = clamp(d.tz + d.vz * dt, -.95, .95); d.vsq += (-(d.sq - 1) * 260 - d.vsq * 13) * dt; d.sq = clamp(d.sq + d.vsq * dt, .62, 1.3); d.flash = damp(d.flash, 0, 11, dt); d.spin = damp(d.spin, 0, 2, dt); d.yaw += d.spin * dt;
      if (host && d.idle > 1.2) { const a = Math.atan2(host.pos.x - d.pos.x, host.pos.z - d.pos.z); let e = a - d.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); d.yaw += e * Math.min(1, dt * 1.6); }
      const wind = Math.sin(this.time * 1.7 + d.phase) * .022, tl = Math.hypot(d.tx + wind, d.tz) || 1e-5; _ax.set(d.tz, 0, -(d.tx + wind)).normalize(); _q.setFromAxisAngle(_ax, tl * (d.held > 0 ? .6 : 1)); _q2.setFromAxisAngle(UP, d.yaw); _q.multiply(_q2); const b = 1 + (d.sq - 1), w = 1 / Math.sqrt(b); _s3.set(w * d.born, b * d.born, w * d.born); _m.compose(d.pos, _q, _s3); this.im.setMatrixAt(i, _m); const f = 1 + d.flash * 2.4; this.im.setColorAt(i, _c.setRGB(f, f * 1.05, f * 1.12)); d.chest.set(0, 1.12, 0).applyMatrix4(_m);
      if (d.marks.length) { d.markT -= dt; if (d.markT <= 0) this.clearMarks(d); d.marks.forEach((m, k) => { const a = this.time * .9 + k / 5 * TAU; m.pos.set(d.pos.x + Math.cos(a) * .52, d.pos.y + 1.95 + Math.sin(this.time * 2 + k) * .05 + Math.sin(a) * .05, d.pos.z + Math.sin(a) * .52); m.target = d.chest; }); }
    }
    this.im.count = L.length; this.im.instanceMatrix.needsUpdate = true; if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true;
  }
}
