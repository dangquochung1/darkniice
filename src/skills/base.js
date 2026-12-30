// Khung chung của bộ chiêu: hồi chiêu, ngắm, sát thương, Dấu Nhãn, chuỗi đánh thường và Thế Thân.
// Chiêu riêng của từng dạng nằm ở normal.js (cô bé và con quái) và night.js (dạng H).
import * as THREE from 'three';
import { ease, lerp, pick, rand, TAU, tween } from '../core/util.js';
import { SHADOW_DIR } from '../dummy/scarecrow.js';
import { ARENA_R } from '../world/world.js';
import { normal } from './normal.js';
import { night } from './night.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
/** Thời gian hồi của từng dạng (giây). */
export const CD = { normal: { U: 6, I: 7, O: 18, L: .30 }, night: { U: 5.5, I: 6.5, O: 16, L: .30 } };
/** Tên ngắn trên thẻ khi tên đầy đủ không vừa. */
export const SHORT = { 'Bách Nhãn Vực': 'Bách Nhãn' };
export const NAMES = { normal: { J: 'Dạ Thủ', K: 'Nhảy', L: 'Ảnh Độn', U: 'Thiên Quyền', I: 'Ảnh Xà', O: 'Bách Nhãn Vực', H: 'Dạ Thân' }, night: { J: 'Dạ Thủ', K: 'Nhảy', L: 'Ảnh Độn', U: 'Thiên Quyền', I: 'Ảnh Xà', O: 'Bách Nhãn Vực', H: 'Dạ Thân' } };

export class Skills {
  constructor(g) { this.g = g; this.cd = { U: 0, I: 0, O: 0, L: 0 }; this.combo = 0; this.comboT = 0; this.form = 'normal'; this.noCd = false; this.diving = false; this.surface = false; this.gauge = 0; this.possess = 0; this.fight = 0; this.busy = null; this.air = 0; this.ulting = false; this.count = 0; this.countT = 0; this.last = '';
    const self = this; this.heroSrc = { mul: 1, dmg: 1, get pos() { return g.hero.pos; }, get yaw() { return g.hero.yaw; }, shoulder: (o, s) => g.demon.shoulder(o, s), tan: (o, s) => { const y = g.demon.yaw; return o.set(Math.cos(y) * s * .75 + Math.sin(y) * .55, .22, -Math.sin(y) * s * .75 + Math.cos(y) * .55).normalize(); } };
    this.decoySrc = { mul: .62, dmg: .45, get pos() { return g.decoy.pos; }, get yaw() { return g.decoy.yaw; }, shoulder: (o, s) => { const y = g.decoy.yaw; return o.copy(g.decoy.anchor).add(_d.set(Math.cos(y) * s * .16 - Math.sin(y) * .12, .06, -Math.sin(y) * s * .16 - Math.cos(y) * .12)); }, tan: (o, s) => { const y = g.decoy.yaw; return o.set(Math.cos(y) * s * .9 - Math.sin(y) * .3, .5, -Math.sin(y) * s * .9 - Math.cos(y) * .3).normalize(); } };
  }
  // ------------------------------------------------------------ tiện ích
  axes(A, B) { const F = V(B.x - A.x, 0, B.z - A.z); if (F.lengthSq() < 1e-4) F.set(Math.sin(this.g.hero.yaw), 0, Math.cos(this.g.hero.yaw)); F.normalize(); return { F, Lt: V(F.z, 0, -F.x) }; }   // Lt = bên trái của người đánh
  bind(h, src, s) { h.auto = () => { src.shoulder(h.anchor, s); src.tan(h.anchorTan, s); }; h.auto(); return h; }
  hand(src, side, scale, pose, lod) { return this.bind(this.g.hands.get({ side, scale: scale * src.mul, pose, lod }), src, side); }
  stop(t) { this.g.freeze = Math.max(this.g.freeze, t); }
  gain(n) { if (this.possess <= 0) { const b = this.gauge; this.gauge = Math.min(100, this.gauge + n); if (b < 100 && this.gauge >= 100) { this.g.audio.play('full'); this.g.hud.toast('Thanh bóng tối đã đầy — bấm H để đeo mặt nạ'); } } }
  /** Gây sát thương quanh điểm P. Trả về danh sách trúng. */
  area(P, r, dmg, o = {}) {
    const { dummies, fx, rig, audio } = this.g, L = o.list ?? dummies.near(P, r); if (!L.length) return L; const pw = o.power ?? 1;
    for (const d of L) { if (!d.alive) continue; const dir = o.dir ?? _c.copy(d.pos).sub(P).setY(0).normalize().clone(); const crit = Math.random() < .16; dummies.hit(d, Math.round(dmg * rand(.9, 1.12) * (crit ? 1.6 : 1) * (this.possess > 0 ? 1.35 : 1)), { dir, power: pw, up: o.up, knock: o.knock, crit }); if (o.fx !== false) fx.hit(d.chest, pw, { dark: o.dark }); if (o.mark && dummies.mark(d, o.mark) && !d.boom) { d.boom = true; this.g.scripts.run(this._boom(d)); } }
    rig.addShake((o.shake ?? .28) * Math.min(1.4, pw)); this.stop(o.stop ?? .035 + pw * .02); this.gain((o.gain ?? 2.2) * Math.min(3, L.length)); this.count += L.length; this.countT = 2.4; audio.play(pw > 1.4 ? 'slam' : 'hit', pw); return L;
  }
  aim(range = 9) { const { hero, dummies } = this.g, ax = this.g.axis(); const yaw = ax.any ? Math.atan2(ax.x, ax.z) : hero.yaw; const d = dummies.target(hero.pos, yaw, range); const y = d ? Math.atan2(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z) : yaw; hero.face(y, 0); hero.wantYaw = y; const P = d ? d.chest.clone() : V(hero.pos.x + Math.sin(y) * 2.7, hero.pos.y + 1.05, hero.pos.z + Math.cos(y) * 2.7); return { d, P, yaw: y }; }
  echo(fn, delay = .2) { const { decoy, dummies, scripts } = this.g; if (!decoy.on) return; scripts.after(delay, () => { if (!decoy.on) return; const d = dummies.target(decoy.pos, decoy.yaw, 9); if (d) decoy.yaw = Math.atan2(d.pos.x - decoy.pos.x, d.pos.z - decoy.pos.z); const P = d ? d.chest.clone() : V(decoy.pos.x + Math.sin(decoy.yaw) * 2.2, 1.05, decoy.pos.z + Math.cos(decoy.yaw) * 2.2); fn(this.decoySrc, d, P); }); }
  rouse(t = 2.6) { this.fight = Math.max(this.fight, t); this.g.demon.anger = 1; if (this.possess <= 0 && !this.ulting && !this.g.domain.dark) this.g.demon.setMode('fight'); }

  // ------------------------------------------------------------ vòng lặp
  get kit() { return this.form === 'night' ? night : normal; }
  /** Bắt đầu một chiêu: đặt hồi chiêu và báo tên lên màn hình. */
  begin(k) { this.cd[k] = this.noCd ? .25 : CD[this.form][k]; this.last = k; this.g.audio.play('cast'); this.g.hud.cast(k, NAMES[this.form][k]); }
  /** Chỗ đông nhất trong tầm: tâm cụm bù nhìn gần nhau nhất. Không có ai thì lấy điểm phía trước. */
  crowd(range = 18, ahead = 6.5) {
    const { hero, dummies } = this.g, L = dummies.near(hero.pos, range); let b = null, bs = -1e9; for (const d of L) { let s = 0; for (const e of L) { const q = Math.hypot(d.pos.x - e.pos.x, d.pos.z - e.pos.z); if (q < 4) s += 1 - q * .16; } s -= Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z) * .035; if (s > bs) { bs = s; b = d; } }
    const P = V(); if (b) { let n = 0; for (const e of L) if (Math.hypot(b.pos.x - e.pos.x, b.pos.z - e.pos.z) < 4) { P.x += e.pos.x; P.z += e.pos.z; n++; } P.divideScalar(n); } else { const ax = this.g.axis(), y = ax.any ? Math.atan2(ax.x, ax.z) : hero.yaw; P.set(hero.pos.x + Math.sin(y) * ahead, 0, hero.pos.z + Math.cos(y) * ahead); }
    const r = Math.hypot(P.x, P.z), lim = ARENA_R - 3; if (r > lim) { P.x *= lim / r; P.z *= lim / r; } return { P, d: b };
  }
  update(dt) {
    const g = this.g, { input, hero } = g; for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; this.countT -= dt; if (this.countT <= 0) this.count = 0;
    if (this.fight > 0) { this.fight -= dt; if (this.fight <= 0 && this.possess <= 0 && !this.ulting && !this.diving && !g.domain.on && !g.tableau.on) g.demon.setMode('lurk'); }
    if (this.possess > 0) { this.possess -= dt; this.gauge = Math.max(0, this.possess / 12 * 100); if (this.possess <= 0) this._unmask(); }
    if (g.state !== 'play' || this.ulting) return; const kit = this.kit;
    // đang lặn: bấm chiêu khác thì trồi lên trước rồi mới ra chiêu
    if (this.diving) { for (const k of ['J', 'K', 'U', 'I', 'O', 'H']) if (input.peek('Key' + k, 200)) { input.buf.set('Key' + k, performance.now()); this.surface = true; } return; }
    if (input.take('KeyL')) kit.L.call(this); if (input.take('KeyK', 180)) kit.K.call(this); if (this.diving) return;
    const free = !hero.dashing && hero.lock <= 0; if (input.peek('KeyJ', 260) && !hero.dashing && (free || (this.last === 'J' && hero.clipT > this.cancel))) { input.take('KeyJ', 260); kit.J.call(this); }
    const full = this.gauge >= 100 || this.noCd; if (free || this.last === 'J') { for (const k of ['U', 'I', 'O']) if (!this.cd[k] && !(k === 'O' && g.domain.on) && input.take('Key' + k, 220)) { kit[k].call(this); return; } if (full && this.possess <= 0 && input.take('KeyH', 220)) this.castMask(); }
    for (const k of ['U', 'I', 'O']) if ((this.cd[k] || (k === 'O' && g.domain.on)) && input.take('Key' + k, 120)) g.hud.deny(k); if (!full && this.possess <= 0 && input.take('KeyH', 120)) g.hud.deny('H');
  }

  // ------------------------------------------------------------ J: tay vươn từ sau lưng, hướng ập tới thay đổi mỗi lần
  attack() {
    const { hero, scripts, audio } = this.g; const { d, P } = this.aim(9.5); this.last = 'J'; this.rouse();
    if (!hero.grounded) { hero.play('jair', { lock: .34 }); hero.noGrav = .24; this.cancel = .32; const t = d && _a.copy(d.pos).sub(hero.pos).setY(0).length() < 6 ? P : V(P.x, .9, P.z); scripts.run(this._slam(this.heroSrc, t, { scale: 1.15, r: 2.1, dmg: 210, up: 3.5 })); this.echo((s, dd, p) => scripts.run(this._slam(s, p, { scale: 1.15, r: 1.5, dmg: 210, up: 2 }))); return; }
    const st = this.combo; hero.play(['j1', 'j2', 'j3', 'j4'][st], { lock: [.27, .27, .34, .56][st], speed: this.possess > 0 ? 1.15 : 1.05 }); this.cancel = [.24, .24, .32, .52][st]; const dist = _a.copy(P).sub(hero.pos).setY(0).length(); if (d && dist > 2.2) hero.push = _a.copy(P).sub(hero.pos).setY(0).normalize().multiplyScalar(Math.min(6.5, (dist - 1.8) * 2.4)).clone();
    const go = (src, dd, p) => { if (this.possess > 0 && src === this.heroSrc) return this._bigJ(src, p, st); if (st < 2) scripts.run(this._swipe(src, p, { side: st === 0 ? -1 : 1, kind: pick(['side', 'over', 'behind', 'under']), scale: .66, r: 1.35, dmg: 118 })); else if (st === 2) scripts.run(this._clap(src, p, { scale: .80, r: 1.45, dmg: 175 })); else Math.random() < .7 ? scripts.run(this._slam(src, p, { scale: 1.45, r: 2.5, dmg: 330, up: 5.2 })) : scripts.run(this._flick(src, p, { scale: 1.25, dmg: 360 })); };
    go(this.heroSrc, d, P); this.echo(go); this.combo = (st + 1) % 4; this.comboT = 1.15;
  }
  _bigJ(src, P, st) { const { scripts } = this.g; if (st < 2) scripts.run(this._swipe(src, P, { side: st ? 1 : -1, kind: pick(['side', 'over', 'behind']), scale: 1.12, r: 2.3, dmg: 240, power: 1.5, claws: 5 })); else if (st === 2) { scripts.run(this._swipe(src, P, { side: -1, kind: 'over', scale: 1.05, r: 2.2, dmg: 210, power: 1.3, claws: 5 })); scripts.run(this._swipe(src, P, { side: 1, kind: 'over', scale: 1.05, r: 2.2, dmg: 210, power: 1.3, claws: 5 })); } else scripts.run(this._slam(src, P, { scale: 2.1, r: 3.6, dmg: 620, up: 6.5 })); }
  *_swipe(src, P, o) {
    const { fx, rig, audio } = this.g, { F, Lt } = this.axes(src.pos, P), s = o.side, S = o.scale * src.mul, k = Math.max(.75, S / .66), L = Lt.clone().multiplyScalar(s); const mk = (l, u, f) => V().addScaledVector(L, l * k).addScaledVector(UP, u * k).addScaledVector(F, f * k);
    const K = { side: [mk(1.7, .30, -.15), mk(-1.35, -.10, .30), mk(0, .28, .9)], over: [mk(.75, 1.75, -.35), mk(-.45, -.75, .10), mk(0, -.45, .8)], behind: [mk(.35, .75, 1.75), mk(-.20, .0, -.95), mk(0, -.85, -.35)], under: [mk(.35, -.95, -.55), mk(-.15, 1.45, .25), mk(0, .35, .9)] }[o.kind];
    const [oa, ob, dir] = K; dir.normalize(); const m = ob.clone().sub(oa).normalize(), back = m.clone().negate(), wr = dir.clone().multiplyScalar(-1.30 * S), A = P.clone().add(oa).add(wr), B = P.clone().add(ob).add(wr); if (o.kind === 'under') { A.y = Math.max(A.y, .15); }
    const h = this.hand(src, s, o.scale, 'spread'); const sp = src.shoulder(V(), s).lerp(A, .42); sp.y = Math.max(sp.y, .4); h.place(sp, dir, back); h.show(34); h.twitch = .02; audio.play('whoosh', S);
    yield tween(.105, (e, t, dt) => { h.pos.lerpVectors(sp, A, e); h.pos.addScaledVector(UP, Math.sin(e * Math.PI) * .25 * k); h.aim(null, dir, back, 30, dt); }, ease.outCubic); h.setPose('claw', 40); let hit = false;
    yield tween(.095, (e, t) => { h.pos.lerpVectors(A, B, e).addScaledVector(F, Math.sin(e * Math.PI) * .22 * k); if (!hit && t > .42) { hit = true; const n = _a.copy(rig.cam.position).sub(P); n.addScaledVector(m, -n.dot(m)).normalize(); _m.makeBasis(m, _b.crossVectors(n, m), n); fx.claw(P, _q.setFromRotationMatrix(_m), 1.25 * k, { n: o.claws ?? 4 }); this.area(P, o.r * (src.mul < 1 ? .85 : 1), o.dmg * src.dmg, { dir: _c.copy(m).setY(0).multiplyScalar(.7).add(_d.copy(F).multiplyScalar(.5)).normalize().clone(), power: o.power ?? 1, up: o.kind === 'under' ? 3.4 : 0, mark: 1 }); } }, ease.inOut);
    h.setPose('reach', 16); const C = B.clone().addScaledVector(m, .45 * k); yield tween(.11, (e) => h.pos.lerpVectors(B, C, e), ease.outCubic); h.hide(12); yield tween(.16, (e, t, dt) => { h.pos.addScaledVector(F, -dt * 5); });
  }
  *_clap(src, P, o) {
    const { audio } = this.g, { F, Lt } = this.axes(src.pos, P), S = o.scale * src.mul, k = S / .8; const dir = F.clone().multiplyScalar(.75).addScaledVector(UP, .55).normalize(); const hs = [-1, 1].map((s) => { const h = this.hand(src, s, o.scale, 'flat'), back = Lt.clone().multiplyScalar(s), w = P.clone().addScaledVector(dir, -1.05 * S), A = w.clone().addScaledVector(Lt, s * 2.3 * k).addScaledVector(UP, .3), B = w.clone().addScaledVector(Lt, s * .24 * k), sp = src.shoulder(V(), s).lerp(A, .4); h.place(sp, dir, back); h.show(34); return { h, s, A, B, sp, back }; }); audio.play('whoosh', 1);
    yield tween(.15, (e, t, dt) => { for (const x of hs) { x.h.pos.lerpVectors(x.sp, x.A, e); x.h.aim(null, dir, x.back, 24, dt); } }, ease.outCubic); yield tween(.075, (e) => { for (const x of hs) x.h.pos.lerpVectors(x.A, x.B, e); }, ease.inQuad);
    this.area(P, o.r, o.dmg * src.dmg, { dir: F, power: 1.35, mark: 1, dark: .8, stop: .07 }); this.g.dummies.near(P, o.r).forEach((d) => { d.vsq += 5; }); this.g.smoke.burst(P, 12, { speed: 5, s1: 1.1 }); yield .13; for (const x of hs) { x.h.setPose('open', 10); x.h.hide(9); } yield tween(.2, (e, t, dt) => { for (const x of hs) x.h.pos.addScaledVector(Lt, x.s * dt * 3.5); });
  }
  *_slam(src, P, o) {
    const { fx, audio } = this.g, { F } = this.axes(src.pos, P), S = o.scale * src.mul, s = pick([-1, 1]); const dir = F.clone().addScaledVector(UP, -.12).normalize(), G = V(P.x, .16 * S + Math.max(0, P.y - 1.7), P.z), w = dir.clone().multiplyScalar(-1.0 * S); const A = G.clone().add(w).addScaledVector(UP, 3.1 * Math.max(.8, S / 1.4)).addScaledVector(F, -.5), B = G.clone().add(w); const h = this.hand(src, s, o.scale, 'spread'), sp = src.shoulder(V(), s).lerp(A, .5), up = UP.clone().addScaledVector(F, .1); h.place(sp, dir, up); h.show(30); audio.play('whoosh', 1.4);
    yield tween(.17, (e, t, dt) => { h.pos.lerpVectors(sp, A, e); h.aim(null, dir.clone().addScaledVector(UP, .5), up, 20, dt); }, ease.outCubic); yield tween(.085, (e, t, dt) => { h.pos.lerpVectors(A, B, e); h.aim(null, dir, up, 40, dt); }, ease.inCubic);
    G.y = 0; if (P.y < 2.4) fx.slam(G, o.r * (src.mul < 1 ? .7 : 1)); this.area(P, o.r, o.dmg * src.dmg, { power: 1.8, up: o.up, knock: 2.2, mark: 1, dark: 1, shake: .5, stop: .085 }); yield .20; h.setPose('claw', 8); h.hide(7); yield tween(.25, (e, t, dt) => { h.pos.y += dt * 2.2; });
  }
  *_flick(src, P, o) {
    const { audio, fx } = this.g, { F, Lt } = this.axes(src.pos, P), S = o.scale * src.mul, s = -1; const dir = UP.clone().multiplyScalar(.62).addScaledVector(F, .78).normalize(), back = F.clone().addScaledVector(UP, .5).normalize(); const w = P.clone().addScaledVector(F, -1.75 * S).addScaledVector(UP, -.75 * S).addScaledVector(Lt, s * .30 * S); w.y = Math.max(w.y, .3); const h = this.hand(src, s, o.scale, 'flick'), sp = src.shoulder(V(), s).lerp(w, .5); h.place(sp, dir, back); h.show(28); h.twitch = .01;
    yield tween(.20, (e, t, dt) => { h.pos.lerpVectors(sp, w, e); h.aim(null, dir, back, 20, dt); }, ease.outCubic); yield .10; h.setPose('flat', 70); audio.play('flick', 1); yield .03; this.area(P, 1.5, o.dmg * src.dmg, { dir: F, power: 2, knock: 11, up: 5.5, mark: 1, dark: .3, stop: .09 }); fx.star(P, 2.2, { dur: .3 }); yield .26; h.hide(8);
  }

  // ------------------------------------------------------------ Dấu Nhãn: đủ 5 mắt thì bóp nát
  *_boom(d) {
    const { hero, dummies, audio, fx, hands, sparks } = this.g; for (const m of d.marks) { m.glow = 2.4; m.scale = 1.35; } audio.play('eyes'); yield .30; if (!d.alive) { d.boom = false; return; }
    this.rouse(1.6); const { F, Lt } = this.axes(hero.pos, d.pos), S = 1.12, s = pick([-1, 1]), far = _a.copy(hero.pos).sub(d.pos).length() > 11; const h = hands.get({ side: s, scale: S, pose: 'spread' }); let gate = null; if (far) { const sh = V().copy(d.pos).addScaledVector(SHADOW_DIR, .7).setY(.03); gate = fx.gate(sh, UP, 1.3); h.auto = () => { h.anchor.copy(sh).setY(-.4); h.anchorTan.set(0, 1, 0); }; } else this.bind(h, this.heroSrc, s);
    const dir = UP.clone().multiplyScalar(-1).addScaledVector(F, -.22).normalize(), back = F.clone(); const at = (o, y, f) => o.copy(d.pos).addScaledVector(UP, 1.05 + 1.28 * S + y).addScaledVector(F, .36 * S + f); h.place(at(V(), 2.2, .7), dir, back); h.show(30); const H = dummies.hold(d, 1.3, 12); H.to.y += .1; audio.play('whoosh', 1.4);
    yield tween(.13, (e) => { at(h.pos, 2.2 * (1 - e), .7 * (1 - e)); }, ease.inOut); h.setPose('grab', 30); H.to.y += .55; yield tween(.17, () => { at(h.pos, 0, 0); }); h.setPose('fist', 34); yield tween(.05, () => { at(h.pos, 0, 0); });
    for (const m of d.marks) sparks.burst(m.world, 5, { speed: 4, s: .04 }); dummies.clearMarks(d); d.boom = false; this.area(d.chest, 1.25, 880, { list: d.alive ? [d] : [], power: 2.2, dark: 1, shake: .6, stop: .10, gain: 9 }); d.vsq -= 9; this.g.flash(.5); audio.play('crush'); yield tween(.22, () => { at(h.pos, 0, 0); }); h.setPose('open', 12); if (dummies.release(H)) d.vel.set(0, 1.5, 0); h.hide(7); gate?.close();
  }

  // ------------------------------------------------------------ K, L
  jump() {
    const { hero, smoke, audio, hands } = this.g; if (hero.dashing || hero.lock > .2) return; if (hero.grounded) { hero.vel.y = 7.3; hero.pos.y = .01; hero.grounded = false; hero.stopClip(); smoke.burst(hero.pos, 7, { speed: 2.2, s1: .7, vyk: .2 }); audio.play('jump'); return; }
    if (hero.jumps >= 1) return; hero.jumps++; hero.stopClip(); const s = pick([-1, 1]), y = hero.yaw, F = V(Math.sin(y), 0, Math.cos(y)), h = this.bind(hands.get({ side: s, scale: .56, pose: 'cup' }), this.heroSrc, s); const dn = UP.clone().negate(), at = (o, k) => o.copy(hero.pos).addScaledVector(F, -.50).addScaledVector(UP, k); h.place(at(V(), -.55), F, dn); h.show(45); h.twitch = .02; audio.play('whoosh', .7); this.rouse(1.2);
    this.g.scripts.run((function* () { yield tween(.05, (e) => at(h.pos, lerp(-.55, -.10, e))); h.setPose('flat', 40); hero.vel.y = 8.1; audio.play('jump'); smoke.burst(hero.pos, 9, { speed: 2.6, s1: .8 }); const p0 = h.pos.clone(); yield tween(.13, (e) => { h.pos.copy(p0).addScaledVector(UP, e * .75); }, ease.outCubic); h.setPose('open', 10); h.hide(8); yield tween(.2, (e, t, dt) => { h.pos.y -= dt * 2.5; }); })());
  }
  /** Đổi chỗ với Thế Thân, cả hai đầu cùng bùng nổ. */
  swap() {
    const { hero, decoy, smoke, audio, fx, dummies, scripts } = this.g, A = hero.pos.clone(), ya = hero.yaw, B = decoy.pos.clone(); this.cd.L = .4; this.last = 'L'; hero.stopClip(); const d = dummies.target(B, decoy.yaw, 9), yb = d ? Math.atan2(d.pos.x - B.x, d.pos.z - B.z) : decoy.yaw; hero.teleport(B, yb); hero.vel.set(0, 0, 0); hero.dis = .85; decoy.pos.copy(A); decoy.yaw = ya; decoy.life = Math.max(decoy.life, 3.5); decoy.dis = .7; decoy.springs.reset(); this.g.demon.snap(hero); this.rouse(1.4); audio.play('swap'); this.g.flash(.22);
    for (const [p, src] of [[A, this.decoySrc], [B, this.heroSrc]]) { const c = p.clone().setY(p.y + .9); smoke.burst(c, 18, { speed: 4.5, s1: 1.4 }); fx.star(c, 1.8, { dark: 1, dur: .3 }); this.area(p, 2.5, 190, { power: 1.4, knock: 3.5, up: 2.5, mark: 1, shake: .2 }); scripts.run(this._fan(src, c)); }
  }
  *_fan(src, c) { const N = 5, hs = []; for (let i = 0; i < N; i++) { const a = i / N * TAU + rand(.4), o = V(Math.cos(a), rand(-.1, .35), Math.sin(a)), h = this.g.hands.get({ side: i % 2 ? 1 : -1, scale: .34, pose: 'reach', lod: 'lo' }); h.auto = () => { h.anchor.copy(c); h.anchorTan.copy(o); }; h.auto(); h.place(c.clone().addScaledVector(o, .3), o, UP); h.show(40); hs.push([h, o]); } yield tween(.13, (e) => { for (const [h, o] of hs) h.pos.copy(c).addScaledVector(o, lerp(.3, 1.75, e)); }, ease.outCubic); for (const [h] of hs) h.setPose('fist', 24); yield tween(.14, (e) => { for (const [h, o] of hs) h.pos.copy(c).addScaledVector(o, lerp(1.75, 1.2, e)); }); for (const [h] of hs) h.hide(12); }

  // ------------------------------------------------------------ khống chế
  /** Trói một bù nhìn: vực bóng mở ngay trên bóng đổ của nó, tay mọc lên giữ chặt. */
  shackle(d, n, hold) {
    const { fx, hands } = this.g, c = V(); const place = () => c.copy(d.pos).addScaledVector(SHADOW_DIR, .55).setY(.03); place(); const gate = fx.gate(c, UP, 1.05, { k: 12, ry: 1.15 }); const st = { d, gate, hs: [], grip: 0 }; for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(.7), hy = [.62, 1.12, .34, .86][i % 4], o = V(Math.cos(a), 0, Math.sin(a)), h = hands.get({ side: i % 2 ? 1 : -1, scale: rand(.36, .46), pose: 'spread', lod: 'lo' }); h.twitch = .16; h.armR = 1.35; h.smoke = .25; const dir = o.clone().multiplyScalar(-1).addScaledVector(UP, .30).normalize(), bk = o.clone().multiplyScalar(.35).add(UP), W = V(); h.armTension = .5;
      h.auto = (dt) => { place(); gate.mesh.position.copy(c); h.anchor.copy(c).addScaledVector(o, .28).setY(-.12); h.anchorTan.copy(UP).addScaledVector(o, .55).normalize(); W.copy(d.pos).addScaledVector(UP, hy).addScaledVector(o, lerp(1.05, .47, st.grip)); h.aim(W, dir, bk, 15, dt); }; place(); h.place(c.clone().addScaledVector(o, .3).setY(-.3), UP, o); h.show(22); st.hs.push(h); }
    st.grab = () => { st.grip = 1; for (const h of st.hs) h.setPose('grab', 22); }; st.free = (k = 7) => { for (const h of st.hs) { h.setPose('open', 10); h.hide(k); } gate.close(6); return this.g.dummies.release(st.H); }; st.H = this.g.dummies.hold(d, hold, 9); return st;
  }

  // ------------------------------------------------------------ H: mặt nạ cáo, đổi vai
  castMask() { const { hero, scripts, hud, audio } = this.g; this.last = 'H'; hero.play('mask', { lock: .95 }); hud.cast('H', 'Quỷ Nhập Xác', ''); audio.play('mask'); scripts.run(this._mask()); }
  *_mask() { const g = this.g, { hero, demon, fx, audio, rig } = g; demon.setMode('fight'); yield .36; hero.maskTo = 1; yield .36; this.possess = 12; demon.setMode('possess'); demon.anger = 1; hero.pose = 'puppet'; hero.maxSpeed = 6.1; g.impact(.12); g.flash(.5); audio.play('roar'); rig.addShake(.8); const p = hero.pos.clone(); fx.slam(p, 3); fx.star(p.clone().setY(1), 4, { dark: 1, dur: .5 }); g.smoke.burst(p.clone().setY(1), 34, { speed: 7, s1: 2 }); g.world.gloomTo = .86; g.darkTo = .34; g.sky(true); this.area(p, 3.6, 260, { power: 1.6, knock: 5, up: 4, mark: 1 }); }
  _unmask() { const g = this.g; this.possess = 0; this.gauge = 0; g.hero.maskTo = 0; g.hero.pose = 'normal'; g.hero.maxSpeed = 4.7; g.world.gloomTo = 0; g.darkTo = 0; g.sky(false); g.audio.play('unmask'); g.smoke.burst(_a.copy(g.hero.pos).setY(g.hero.pos.y + 1), 24, { speed: 5, s1: 1.6 }); if (!this.ulting && !g.tableau.on) { g.demon.setMode('fight'); this.fight = 1.2; } }
}
Object.assign(Skills.prototype, normal.methods, night.methods);
