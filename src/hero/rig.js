// Bộ xương của cô bé: mỗi dáng là một vector số, tay chân đặt bằng IK nên hòa dáng nào vào dáng nào cũng mượt.
import * as THREE from 'three';
import { clamp } from '../core/util.js';

// ---- bố cục vector dáng
export const L = {}; let _n = 0; const def = (k, n) => { L[k] = _n; L[k + '_'] = n; _n += n; };
def('hip', 3); def('hipR', 3); def('sp', 3); def('ch', 3); def('nk', 3); def('hd', 3);           // hông (vị trí, xoay), lưng, ngực, cổ, đầu
def('RH', 3); def('RE', 3); def('RF', 3); def('RP', 3); def('RC', 1); def('RI', 1); def('RS', 1); // tay phải: đích, hướng khuỷu, hướng ngón, hướng lòng tay, co ngón, co riêng ngón trỏ, nhún vai
def('LH', 3); def('LE', 3); def('LF', 3); def('LP', 3); def('LC', 1); def('LI', 1); def('LS', 1);
def('RT', 3); def('RR', 2); def('LT', 3); def('LR', 2);                                             // chân: lệch cổ chân (m), [chúc mũi, xoay ngang]
export const N = _n;
export const KEYS = Object.keys(L).filter((k) => !k.endsWith('_'));
/** Tạo vector dáng từ object; trường không khai báo mang giá trị NaN (nghĩa là "giữ dáng nền"). */
export function pose(o, base) { const v = new Float32Array(N).fill(NaN); if (base) v.set(base); for (const k in o) { const a = o[k], i = L[k]; if (i === undefined) throw new Error('dáng lạ: ' + k); if (typeof a === 'number') v[i] = a; else for (let j = 0; j < L[k + '_']; j++) v[i + j] = a[j]; } return v; }
export function mix(out, a, w) { for (let i = 0; i < N; i++) { const x = a[i]; if (x === x) out[i] += (x - out[i]) * w; } return out; }

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const V1 = V(), V2 = V(), V3 = V(), V4 = V();
const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _q = Q(), _q2 = Q(), _q3 = Q(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _e = new THREE.Euler();
function basis(out, dir, pole) { _z.copy(dir).normalize(); _x.crossVectors(pole, _z); if (_x.lengthSq() < 1e-7) _x.crossVectors(_y.set(.13, 1, .07), _z); _x.normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }
/** Phép xoay đưa khung (d0,p0) thành (d1,p1). */
const _qa = Q(), _qb = Q();
function frameRot(out, d0, p0, d1, p1) { basis(_qa, d0, p0); basis(_qb, d1, p1); return out.copy(_qb).multiply(_qa.invert()); }

export class Rig {
  constructor(root) {
    this.root = root; this.bones = {}; root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    root.traverse((o) => { if (o.isBone) { const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), p = V(), q = Q(), s = V(); m.decompose(p, q, s); this.bones[o.name] = { o, p, q, lp: o.position.clone(), lq: o.quaternion.clone(), D: Q(), W: Q(), P: V(), name: o.name }; } });
    for (const k in this.bones) { const b = this.bones[k]; b.parent = b.o.parent && b.o.parent.isBone ? this.bones[b.o.parent.name] : null; b.off = b.parent ? V().copy(b.p).sub(b.parent.p) : null; }
    const B = this.bones, at = (n) => B[n].p; this.side = {};
    for (const s of ['R', 'L']) {
      const sg = s === 'R' ? -1 : 1, U = at('arm' + s), E = at('fore' + s), H = at('hand' + s), M = at('middle1' + s); const r = this.side[s] = { sg, l1: U.distanceTo(E), l2: E.distanceTo(H), dU: V().copy(E).sub(U).normalize(), dF: V().copy(H).sub(E).normalize(), pole: V().set(0, -.2, -1).normalize(), dH: V().copy(M).sub(H).normalize() }; r.pN = V().crossVectors(r.dH, V4.set(0, 0, 1)).multiplyScalar(sg).normalize(); r.len = r.l1 + r.l2;
      r.curl = V().crossVectors(r.dH, r.pN).normalize(); const T = at('thigh' + s), K = at('shin' + s), A = at('foot' + s); Object.assign(r, { t1: T.distanceTo(K), t2: K.distanceTo(A), dT: V().copy(K).sub(T).normalize(), dS: V().copy(A).sub(K).normalize(), ankle: V().copy(A) });
      const tb = V().copy(at('thumb2' + s)).sub(at('thumb1' + s)).normalize(), tq = V().copy(r.pN).multiplyScalar(.75).addScaledVector(V4.set(0, 0, 1), -.45).addScaledVector(r.dH, .35); r.fing = []; for (const f of [...FINGERS, 'thumb']) for (const j of [1, 2]) { const b = B[f + j + s]; if (!b) continue; const ax = f === 'thumb' ? V().crossVectors(tb, tq).normalize() : r.curl; r.fing.push({ b, f, j, ax: V().copy(ax).applyQuaternion(_q.copy(b.q).invert()) }); }
    }
    this.cur = new Float32Array(N); this.height = at('head').y;
  }
  _set(b, D) { b.D.copy(D); b.W.copy(D).multiply(b.q); if (b.parent) { b.P.copy(b.off).applyQuaternion(b.parent.D).add(b.parent.P); b.o.quaternion.copy(_q3.copy(b.parent.W).invert().multiply(b.W)); } }
  /** Áp vector dáng lên xương. */
  apply(v) {
    this.cur.set(v); const B = this.bones, E = (i) => _q.setFromEuler(_e.set(v[i], v[i + 1], v[i + 2], 'YXZ'));
    const h = B.hips; h.D.copy(E(L.hipR)); h.W.copy(h.D).multiply(h.q); h.P.copy(h.p).add(_a.set(v[L.hip], v[L.hip + 1], v[L.hip + 2])); _b.copy(h.P); if (h.parent) { _b.sub(h.parent.p).applyQuaternion(_q3.copy(h.parent.q).invert()); h.parent.W.copy(h.parent.q); h.parent.P.copy(h.parent.p); h.parent.D.identity(); h.o.quaternion.copy(_q3.copy(h.parent.q).invert().multiply(h.W)); } else h.o.quaternion.copy(h.W); h.o.position.copy(_b);
    for (const [n, k] of [['spine', 'sp'], ['chest', 'ch'], ['neck', 'nk'], ['head', 'hd']]) this._set(B[n], _q2.copy(B[n].parent.D).multiply(E(L[k])));
    for (const s of ['R', 'L']) this._arm(s, v); for (const s of ['R', 'L']) this._leg(s, v);
    for (const s of ['R', 'L']) { const r = this.side[s], d = _a.copy(r.dT).applyQuaternion(B['thigh' + s].D).applyQuaternion(_q.copy(h.D).invert()), k = _b.copy(r.dS).applyQuaternion(B['shin' + s].D).applyQuaternion(_q); r.swing = Math.atan2(d.z, -d.y) - Math.atan2(r.dT.z, -r.dT.y); r.swing2 = Math.atan2(k.z, -k.y) - Math.atan2(r.dS.z, -r.dS.y); r.spread = Math.atan2(d.x * r.sg, -d.y) - Math.atan2(r.dT.x * r.sg, -r.dT.y); }
  }
  _arm(s, v) {
    const B = this.bones, r = this.side[s], cl = B['clav' + s], u = B['arm' + s], f = B['fore' + s], h = B['hand' + s], c = B.chest, i = L[s + 'H'];
    // vai tự nhún theo độ cao của tay
    const lift = clamp(v[i + 1] * .32 + v[L[s + 'S']], -.12, .5), fwd = clamp(v[i + 2] * .16, -.12, .2); _q.setFromEuler(_e.set(0, r.sg * -fwd, r.sg * lift, 'YXZ')); this._set(cl, _q2.copy(c.D).multiply(_q));
    u.P.copy(u.off).applyQuaternion(cl.D).add(cl.P); const T = _a.set(v[i] * r.sg, v[i + 1], v[i + 2]).multiplyScalar(r.len).applyQuaternion(c.D); let d = T.length(); const mx = r.len * .998, mn = Math.abs(r.l1 - r.l2) + .02; if (d > mx) { T.multiplyScalar(mx / d); d = mx; } else if (d < mn) { T.multiplyScalar(mn / Math.max(d, 1e-4)); d = mn; }
    const j = L[s + 'E'], pole = _b.set(v[j] * r.sg, v[j + 1], v[j + 2]).applyQuaternion(c.D), dir = _c.copy(T).divideScalar(d); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const ca = clamp((r.l1 * r.l1 + d * d - r.l2 * r.l2) / (2 * r.l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca); const el = _d.copy(dir).multiplyScalar(ca * r.l1).addScaledVector(pole, sa * r.l1);
    const eD = V1.copy(el).normalize(), fD = V2.copy(T).sub(el).normalize(), pol = V3.copy(pole); this._set(u, frameRot(_q2, r.dU, r.pole, eD, pol)); this._set(f, frameRot(_q2, r.dF, r.pole, fD, pol));
    const k = L[s + 'F'], p = L[s + 'P'], fd = _a.set(v[k] * r.sg, v[k + 1], v[k + 2]).applyQuaternion(c.D), pn = _b.set(v[p] * r.sg, v[p + 1], v[p + 2]).applyQuaternion(c.D); this._set(h, frameRot(_q2, r.dH, r.pN, fd, pn));
    // cẳng tay xoắn theo cổ tay một phần để cổ tay không bị vặn
    const cu = v[L[s + 'C']], ix = v[L[s + 'I']]; for (const g of r.fing) { const a = g.f === 'index' ? ix : cu, amt = g.f === 'thumb' ? a * .5 : a * (g.j === 1 ? 1.15 : 1.35); g.b.o.quaternion.copy(g.b.lq).multiply(_q.setFromAxisAngle(g.ax, amt)); }
  }
  _leg(s, v) {
    const B = this.bones, r = this.side[s], t = B['thigh' + s], k = B['shin' + s], a = B['foot' + s], i = L[s + 'T']; t.P.copy(t.off).applyQuaternion(B.hips.D).add(B.hips.P); const T = _a.copy(r.ankle); T.x += v[i] * r.sg; T.y += v[i + 1]; T.z += v[i + 2]; T.sub(t.P); let d = T.length(); const mx = (r.t1 + r.t2) * .9985; if (d > mx) { T.multiplyScalar(mx / d); d = mx; }
    const dir = _c.copy(T).divideScalar(d), pole = _b.set(r.sg * .10, .05, 1); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const ca = clamp((r.t1 * r.t1 + d * d - r.t2 * r.t2) / (2 * r.t1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca); const kn = _d.copy(dir).multiplyScalar(ca * r.t1).addScaledVector(pole, sa * r.t1); const p0 = V4.set(0, 0, 1); this._set(t, frameRot(_q2, r.dT, p0, V1.copy(kn).normalize(), V3.copy(pole))); this._set(k, frameRot(_q2, r.dS, p0, V2.copy(T).sub(kn).normalize(), V3)); const j = L[s + 'R']; this._set(a, _q2.setFromEuler(_e.set(v[j], v[j + 1] * r.sg, 0, 'YXZ')));
  }
}

/** Xương lò xo kiểu VRM: tóc, tay áo, vạt áo, váy. Chạy trong không gian thế giới, có va chạm với chân. */
export class Springs {
  constructor(rig) {
    this.rig = rig; this.chains = []; this.wind = new THREE.Vector3(); this.first = true; this.colliders = [];
    const groups = {}; for (const n in rig.bones) { const m = n.match(/^(braid|lock|sleeve|hem|tail)([A-Za-z]*)(\d*)_(\d+)$/); if (m) { const key = m[1] + m[2] + m[3]; (groups[key] ||= { type: m[1], list: [] }).list.push(rig.bones[n]); } }
    // k: độ cứng, g: trọng lực, d: cản, w: ăn gió, m: góc lệch tối đa từng đốt, c: mức bám theo thân
    const P = { braid: { k: 3.2, g: 8, d: 6.5, w: .55, m: [.42, .34, .32], c: .62 }, lock: { k: 26, g: 1.5, d: 6, w: 1.1, m: [.35, .4], c: .6 }, sleeve: { k: 5, g: 10, d: 4.6, w: .9, m: [1.25, .42, .38], c: .58 }, hem: { k: 17, g: 5, d: 5.2, w: .9, m: [.34, .36, .40], c: .66 }, tail: { k: 3, g: 7, d: 3.5, w: .8, m: [1.2, .9], c: .4 } }; this.rp = V();
    for (const key in groups) { const g = groups[key]; g.list.sort((a, b) => a.name < b.name ? -1 : 1); g.list.forEach((b, i) => { const nx = g.list[i + 1]; const tail = nx ? nx.p : V().copy(b.p).addScaledVector(V().copy(b.p).sub(i ? g.list[i - 1].p : b.parent.p).normalize(), .12); const w = V().copy(tail).sub(b.p); b.len = Math.max(w.length(), .02); b.axis = w.normalize().applyQuaternion(_q.copy(b.q).invert()).clone(); b.cur = V(); b.prev = V(); b.root = i === 0; }); const ch = { key, type: g.type, p: P[g.type], list: g.list }; if (g.type === 'hem') { const a = g.list[1].p, a0 = Math.atan2(a.x, a.z - .03); ch.wl = clamp(.5 + Math.sin(a0) * .95); ch.fr = clamp(Math.cos(a0) * .85 + .38); ch.bk = clamp(-Math.cos(a0) * .85 + .38); ch.sx = Math.sin(a0); } this.chains.push(ch); }
  }
  reset() { this.first = true; }
  /** Níu các chuỗi tay áo cạnh nhau: khoảng cách chỉ được co giãn trong giới hạn của vải. */
  _links(S) {
    if (!this.links) { this.links = []; for (const s of ['L', 'R']) for (const [a, b] of [['A', 'B'], ['B', 'C']]) { const p = this.chains.find((c) => c.key === 'sleeve' + s + a), q = this.chains.find((c) => c.key === 'sleeve' + s + b); if (p && q) for (let i = 0; i < Math.min(p.list.length, q.list.length); i++) { const tip = (c) => { const x = c.list[i], n = c.list[i + 1]; return n ? n.p : V().copy(x.p).addScaledVector(V().copy(x.p).sub(i ? c.list[i - 1].p : x.parent.p).normalize(), x.len); }; this.links.push([p.list[i], q.list[i], tip(p).distanceTo(tip(q))]); } } }
    for (let k = 0; k < 2; k++) for (const [a, b, r] of this.links) { _a.copy(b.cur).sub(a.cur); const d = _a.length(), lo = r * .80 * S, hi = r * 1.10 * S; if (d > hi || d < lo) { const m = (d - (d > hi ? hi : lo)) / Math.max(d, 1e-5) * .45; a.cur.addScaledVector(_a, m); b.cur.addScaledVector(_a, -m); } }
  }
  update(dt) {
    dt = Math.min(dt, 1 / 30); const root = this.rig.root; root.updateMatrixWorld(true); const S = root.matrixWorld.getMaxScaleOnAxis();
    for (const c of this.colliders) { if (c.la) { c.a.copy(c.la).applyMatrix4(c.from.matrixWorld); c.b.copy(c.lb).applyMatrix4(c.to.matrixWorld); } else { c.a.setFromMatrixPosition(c.from.matrixWorld); c.b.setFromMatrixPosition(c.to.matrixWorld); } if (c.ext) c.b.addScaledVector(_a.copy(c.b).sub(c.a), c.ext); }
    const rd = V4.setFromMatrixPosition(root.matrixWorld).sub(this.rp); this.rp.setFromMatrixPosition(root.matrixWorld); if (rd.lengthSq() > 4) rd.set(0, 0, 0);
    this.rig.bones.hips.o.matrixWorld.decompose(_d, this.hq ||= Q(), _c); this.hq.multiply(_q.copy(this.rig.bones.hips.q).invert());
    if (!this.first) this._links(S);
    for (const ch of this.chains) { const p = ch.p; for (let bi = 0; bi < ch.list.length; bi++) { const b = ch.list[bi];
      const o = b.o, par = o.parent; par.updateWorldMatrix(false, false); par.matrixWorld.decompose(_d, _q2, _c); const head = _a.copy(b.lp).applyMatrix4(par.matrixWorld); _q3.copy(_q2).multiply(b.lq); if (ch.type === 'hem' && bi < 2) { const R = this.rig.side.R, L_ = this.rig.side.L, k = bi ? 'swing2' : 'swing', l = L_[k], r = R[k]; let g = ch.fr * Math.max(0, l * ch.wl, r * (1 - ch.wl)) + ch.bk * Math.min(0, l * ch.wl, r * (1 - ch.wl)); g = bi ? clamp(g - ch.last * .9, -.7, .25) * .8 : g; ch.last = bi ? 0 : g; _q.setFromAxisAngle(_x.set(1, 0, 0).applyQuaternion(this.hq), -g * .96); _q3.premultiply(_q); if (!bi) { const sp = Math.max(0, ch.sx > 0 ? L_.spread : R.spread) * Math.abs(ch.sx) * .95; if (sp > .002) { _q.setFromAxisAngle(_x.set(0, 0, 1).applyQuaternion(this.hq), sp * Math.sign(ch.sx)); _q3.premultiply(_q); } } } const rest = _b.copy(b.axis).applyQuaternion(_q3); const len = b.len * S;
      if (this.first) { b.cur.copy(head).addScaledVector(rest, len); b.prev.copy(b.cur); }
      if (!this.first) { b.cur.addScaledVector(rd, p.c); b.prev.addScaledVector(rd, p.c); }
      const vx = b.cur.x - b.prev.x, vy = b.cur.y - b.prev.y, vz = b.cur.z - b.prev.z, dr = Math.exp(-p.d * dt), st = p.k * len * dt * dt * 60 * .5; b.prev.copy(b.cur);
      b.cur.x += vx * dr + rest.x * st + this.wind.x * p.w * dt * dt; b.cur.y += vy * dr + rest.y * st - p.g * dt * dt + this.wind.y * p.w * dt * dt; b.cur.z += vz * dr + rest.z * st + this.wind.z * p.w * dt * dt;
      _x.copy(b.cur).sub(head).normalize(); b.cur.copy(head).addScaledVector(_x, len);
      if (ch.type !== 'lock') for (const c of this.colliders) { if (c.only && !c.only.includes(ch.type)) continue; _y.copy(c.b).sub(c.a); const t = clamp(_z.copy(b.cur).sub(c.a).dot(_y) / Math.max(_y.lengthSq(), 1e-6)); _y.multiplyScalar(t).add(c.a); _z.copy(b.cur).sub(_y); const q = _z.length(), R = c.r * S; if (q < R) { b.cur.addScaledVector(_z, (R - q) / Math.max(q, 1e-4)); _x.copy(b.cur).sub(head).normalize(); b.cur.copy(head).addScaledVector(_x, len); } }
      _x.copy(b.cur).sub(head).normalize(); const mxa = p.m[Math.min(bi, p.m.length - 1)], cs = _x.dot(rest); if (cs < Math.cos(mxa)) { _y.copy(_x).addScaledVector(rest, -cs); if (_y.lengthSq() > 1e-8) { _x.copy(rest).multiplyScalar(Math.cos(mxa)).addScaledVector(_y.normalize(), Math.sin(mxa)); b.cur.copy(head).addScaledVector(_x, len); } } _q.setFromUnitVectors(rest, _x); _q3.premultiply(_q); o.quaternion.copy(_q2.invert()).multiply(_q3); o.updateMatrixWorld(true);
    } }
    this.first = false;
  }
  /** Khối va chạm gắn vào một xương, hai đầu cho theo tọa độ dáng gốc. */
  collideAt(bone, a, b, r, o = {}) { const q = this.rig.bones[bone], loc = (p) => V().set(...p).sub(q.p).applyQuaternion(Q().copy(q.q).invert()); this.collide(bone, bone, r, { la: loc(a), lb: loc(b), ...o }); }
  collide(from, to, r, o = {}) { const B = this.rig.bones; this.colliders.push({ from: B[from].o, to: B[to].o, r, a: V(), b: V(), ...o }); }
}
