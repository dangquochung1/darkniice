// Toàn bộ dáng và động tác. Tay: [ra ngoài, lên, trước] tính theo chiều dài cánh tay, gốc ở vai.
import { pose, L, N, KEYS } from './rig.js';
import { clamp, lerp, ease, TAU, noise1, smooth } from '../core/util.js';

// đứng nghỉ: tay trái cầm mặt nạ thả bên hông như ảnh 1
export const STAND = pose({
  hip: [0, -.012, 0], hipR: [0, 0, 0], sp: [.02, 0, 0], ch: [.03, 0, 0], nk: [.02, 0, 0], hd: [.0, 0, 0],
  RH: [.36, -.90, .16], RE: [.55, -.1, -1], RF: [.10, -1, .22], RP: [-1, -.1, .25], RC: .30, RI: .18, RS: 0,
  LH: [.42, -.87, .14], LE: [.6, -.1, -1], LF: [.14, -1, .16], LP: [-1, -.1, .2], LC: .95, LI: .8, LS: 0,
  RT: [-.012, 0, .02], RR: [0, .12], LT: [-.012, 0, -.02], LR: [0, .16],
});
// dáng đúng như ảnh 1: tay phải vươn về phía bàn tay bóng, tay trái cầm mặt nạ, mặt ngước nhìn
export const REF = pose({
  hip: [.028, -.018, 0], hipR: [0, -.10, -.02], sp: [-.02, -.04, .02], ch: [-.02, -.07, .05], nk: [-.02, -.12, .02], hd: [-.03, -.30, .11],
  RH: [.93, .27, .22], RE: [.15, -1, -.35], RF: [.80, .55, .22], RP: [.18, -.30, .94], RC: .14, RI: -.10, RS: .10,
  LH: [.52, -.83, .12], LE: [.7, -.1, -1], LF: [.20, -1, .10], LP: [-1, -.15, .15], LC: 1.05, LI: .9, LS: 0,
  RT: [.030, 0, .05], RR: [0, .30], LT: [.150, 0, -.01], LR: [0, .42],
});
// múa rối: khi quái nhập xác, người lơ lửng, cổ tay rũ như bị giật dây
export const PUPPET = pose({
  hip: [0, .10, 0], hipR: [.05, 0, 0], sp: [.08, 0, 0], ch: [-.10, 0, 0], nk: [.12, .0, .10], hd: [.10, .0, .22],
  RH: [.62, -.26, .42], RE: [.9, .25, -.6], RF: [.18, -.96, .30], RP: [-.30, -.35, -.9], RC: .42, RI: .3, RS: .16,
  LH: [.66, -.34, .36], LE: [.9, .25, -.6], LF: [.18, -.96, .26], LP: [-.30, -.35, -.9], LC: .42, LI: .3, LS: .16,
  RT: [-.03, .10, -.02], RR: [.75, .05], LT: [-.02, .15, -.09], LR: [.85, .05],
});

const set = (v, k, a, b, c) => { const i = L[k]; v[i] = a; if (b !== undefined) v[i + 1] = b; if (c !== undefined) v[i + 2] = c; };
const add = (v, k, a, b = 0, c = 0) => { const i = L[k]; v[i] += a; if (b) v[i + 1] += b; if (c) v[i + 2] += c; };

export function idle(v, t) {
  v.set(STAND); const b = Math.sin(t * 1.55), s = Math.sin(t * .62); add(v, 'hip', s * .010, b * .0035, 0); add(v, 'hipR', 0, s * .03, s * .012); add(v, 'sp', b * .010, 0, -s * .012); add(v, 'ch', -b * .022, 0, -s * .010); add(v, 'hd', b * .012 + noise1(t * .35, 4) * .05, noise1(t * .28, 5) * .16, noise1(t * .22, 6) * .05); add(v, 'RS', .02 + b * .022); add(v, 'LS', .02 + b * .022); add(v, 'RH', b * .010, b * .012, s * .02); add(v, 'LH', b * .010, b * .010, -s * .015); v[L.RC] += noise1(t * .8, 2) * .08; return v;
}
export function ref(v, t) { v.set(REF); const b = Math.sin(t * 1.3), s = Math.sin(t * .55); add(v, 'hip', s * .006, b * .003); add(v, 'ch', -b * .016); add(v, 'hd', b * .012, noise1(t * .3, 5) * .06, noise1(t * .2, 6) * .02); add(v, 'RH', s * .02, b * .022, 0); v[L.RC] += noise1(t * .9, 3) * .10; v[L.RI] += noise1(t * .7, 8) * .08; return v; }
export function puppet(v, t) { v.set(PUPPET); const b = Math.sin(t * 1.1), s = Math.sin(t * .8 + 1); add(v, 'hip', s * .02, .05 + b * .035, 0); add(v, 'hipR', b * .03, s * .05, s * .05); add(v, 'hd', noise1(t * 1.4, 1) * .10, noise1(t * .8, 2) * .18, noise1(t * 1.1, 3) * .16); add(v, 'RH', b * .04, s * .07, 0); add(v, 'LH', -b * .04, b * .07, 0); add(v, 'RT', 0, s * .02, b * .03); add(v, 'LT', 0, b * .02, -b * .03); return v; }

/** Chạy: phase 0..1, k = 0 đi bộ, 1 chạy hết tốc lực. Tay để xuôi ra sau cho tay áo tung bay. */
export function run(v, phase, k, turn = 0) {
  v.set(STAND); const p = phase * TAU, A = lerp(.13, .235, k), lift = lerp(.04, .095, k), st = lerp(.60, .42, k);
  for (const [s, o] of [['R', 0], ['L', .5]]) { let f = (phase + o) % 1, z, y, pitch; if (f < st) { const q = f / st; z = lerp(A, -A, q); y = 0; pitch = lerp(-.22, .42 * k, smooth(.45, 1, q)); } else { const q = (f - st) / (1 - st); z = lerp(-A, A, ease.inOut(q)); y = Math.sin(q * Math.PI) ** .85 * lift * (1.25 - q * .4); pitch = lerp(.75 * k + .2, -.28, smooth(0, .75, q)); } set(v, s + 'T', -.030, y, z - .02 * k); set(v, s + 'R', pitch, .04); }
  const bob = Math.cos(p * 2 + (1 - st) * 2.2); set(v, 'hip', Math.sin(p) * .012, -.020 - .018 * k + bob * lerp(.008, .022, k), 0); set(v, 'hipR', lerp(.05, .16, k), -Math.cos(p) * .13 * k, Math.sin(p) * .035 - turn * .16 * k); set(v, 'sp', .06 * k, Math.cos(p) * .10 * k, -turn * .06); set(v, 'ch', .10 * k, Math.cos(p) * .13 * k, -Math.sin(p) * .02); set(v, 'nk', -.10 * k, 0, 0); set(v, 'hd', -.20 * k, -Math.cos(p) * .08 * k + turn * .22, turn * .06);
  const sw = Math.cos(p) * lerp(.16, .13, k); set(v, 'RH', lerp(.38, .46, k), lerp(-.88, -.70, k) + bob * .02, lerp(.10, -.40, k) + sw); set(v, 'LH', lerp(.42, .48, k), lerp(-.86, -.70, k) - bob * .02, lerp(.10, -.38, k) - sw); set(v, 'RF', .16, lerp(-1, -.72, k), lerp(.2, -.62, k)); set(v, 'LF', .16, lerp(-1, -.72, k), lerp(.2, -.62, k)); set(v, 'RP', -.9, -.1 - .3 * k, lerp(.25, .5, k)); set(v, 'LP', -.9, -.1 - .3 * k, lerp(.2, .5, k)); v[L.RC] = .34; v[L.RI] = .2; return v;
}
/** Trên không: vy dương khi bay lên, âm khi rơi. */
export function air(v, vy, t) {
  v.set(STAND); const u = clamp(vy / 6, -1, 1), up = Math.max(0, u), dn = Math.max(0, -u); set(v, 'hip', 0, .0, 0); set(v, 'hipR', .06 + .10 * up, 0, 0); set(v, 'sp', .06, 0, 0); set(v, 'ch', -.10 * up + .06 * dn, 0, 0); set(v, 'hd', -.12 * up + .24 * dn, 0, 0);
  set(v, 'RT', -.02, lerp(.10, .26, up) - .05 * dn, lerp(.02, .12, up)); set(v, 'LT', -.02, lerp(.13, .12, up), lerp(-.10, -.16, up)); set(v, 'RR', .55, .05); set(v, 'LR', .85, .05);
  const f = Math.sin(t * 9) * .03; set(v, 'RH', lerp(.80, .66, up), lerp(-.10, -.52, up) + .34 * dn + f, lerp(-.10, -.30, up)); set(v, 'LH', lerp(.80, .66, up), lerp(-.10, -.52, up) + .34 * dn - f, lerp(-.10, -.30, up)); set(v, 'RF', .8, -.25 + .3 * dn, -.2); set(v, 'LF', .8, -.25 + .3 * dn, -.2); set(v, 'RP', -.1, -1, .2); set(v, 'LP', -.1, -1, .2); v[L.RC] = .12; v[L.RI] = .05; return v;
}
export function dash(v, k) { v.set(STAND); set(v, 'hip', 0, -.16, 0); set(v, 'hipR', .52, 0, 0); set(v, 'sp', .20, 0, 0); set(v, 'ch', .16, 0, 0); set(v, 'nk', -.25, 0, 0); set(v, 'hd', -.35, 0, 0); set(v, 'RT', -.02, .03, .26); set(v, 'LT', -.02, .10, -.34); set(v, 'RR', -.1, 0); set(v, 'LR', .9, 0); set(v, 'RH', .42, -.35, -.80); set(v, 'LH', .42, -.35, -.80); set(v, 'RF', .1, -.2, -1); set(v, 'LF', .1, -.2, -1); set(v, 'RP', -.6, -.8, 0); set(v, 'LP', -.6, -.8, 0); return v; }

// ---------------------------------------------------------------- động tác theo khung chính
export class Clip {
  constructor(dur, keys, o = {}) { this.dur = dur; this.keys = keys.map(([t, p, e]) => ({ t, v: p instanceof Float32Array ? p : pose(p), e: e ?? ease.inOut })); this.in = o.in ?? .06; this.out = o.out ?? .22; this.legs = o.legs ?? false; this.hold = o.hold ?? false; }
  apply(out, t, W = 1, moving = 0) {
    const K = this.keys; let i = 0; while (i < K.length - 1 && t > K[i + 1].t) i++; const a = K[i], b = K[Math.min(i + 1, K.length - 1)], s = a === b ? 1 : b.e(clamp((t - a.t) / Math.max(b.t - a.t, 1e-4))); const lg = L.RT;
    for (let j = 0; j < N; j++) { const x = a.v[j], y = b.v[j], xn = x !== x, yn = y !== y; if (xn && yn) continue; let val, w = W; if (xn) { val = y; w *= clamp(s); } else if (yn) { val = x; w *= clamp(1 - s); } else val = x + (y - x) * s; if (j >= lg || j < 6) w *= 1 - moving; out[j] += (val - out[j]) * w; }
  }
}
const FWD = [.05, .10, 1], legsF = { RT: [.0, 0, .17], RR: [0, .05], LT: [.02, 0, -.19], LR: [.22, .30] }, legsB = { LT: [.0, 0, .17], LR: [0, .05], RT: [.02, 0, -.19], RR: [.22, .30] };
export const CLIPS = {
  // J1: tay phải quạt ngang từ ngoài vào trong
  j1: new Clip(.52, [[0, { RH: [.80, .16, -.20], RE: [.3, -.6, -1], RF: [.9, .3, -.3], RP: [-.1, .1, 1], RC: .1, RI: 0, ch: [.02, -.42, 0], sp: [0, -.18, 0], hd: [0, .42, 0], ...legsF }], [.10, { RH: [.86, .20, -.02], RE: [.3, -.6, -1], RF: [.9, .3, .0], RP: [-.2, .1, 1], RC: .05, RI: 0, ch: [.02, -.50, .04], sp: [0, -.22, 0], hd: [0, .50, 0], ...legsF }], [.20, { RH: [-.22, .04, .92], RE: [.9, -.3, -.2], RF: [-.45, .15, .9], RP: [-.95, -.1, -.2], RC: .02, RI: -.05, ch: [.12, .48, 0], sp: [.05, .20, 0], hd: [-.05, -.40, 0], hipR: [.06, .20, 0], hip: [0, -.05, .05], ...legsF }, ease.outCubic], [.36, { RH: [-.28, -.02, .88], RE: [.9, -.3, -.2], RF: [-.55, .05, .85], RP: [-.9, -.2, -.3], RC: .2, RI: .1, ch: [.10, .50, 0], sp: [.05, .20, 0], hd: [-.05, -.40, 0], hipR: [.06, .20, 0], hip: [0, -.05, .05], ...legsF }]]),
  // J2: tay trái hất ngược từ dưới lên
  j2: new Clip(.52, [[0, { LH: [-.10, -.50, .60], LE: [.9, -.4, -.3], LF: [-.4, -.7, .6], LP: [.2, .2, 1], ch: [.16, .38, 0], sp: [.05, .15, 0], hd: [-.1, -.3, 0], ...legsF }], [.11, { LH: [-.18, -.52, .58], LE: [.9, -.4, -.3], LF: [-.5, -.7, .5], LP: [.2, .2, 1], ch: [.20, .46, 0], sp: [.06, .18, 0], hd: [-.12, -.38, 0], ...legsF }], [.21, { LH: [.72, .42, .52], LE: [.5, -.9, -.2], LF: [.6, .7, .4], LP: [.3, -.3, .9], ch: [-.10, -.48, .06], sp: [-.04, -.20, 0], hd: [.02, .40, 0], hipR: [-.02, -.20, 0], hip: [0, -.02, .06], ...legsB }, ease.outCubic], [.38, { LH: [.78, .40, .44], LE: [.5, -.9, -.2], LF: [.7, .6, .3], LP: [.3, -.3, .9], ch: [-.08, -.50, .06], sp: [-.04, -.20, 0], hd: [.02, .42, 0], hipR: [-.02, -.20, 0], hip: [0, -.02, .06], ...legsB }]]),
  // J3: dang hai tay rồi khép lại như vỗ
  j3: new Clip(.62, [[0, { RH: [.88, .22, .10], LH: [.88, .22, .10], RE: [.2, -1, -.4], LE: [.2, -1, -.4], RF: [1, .2, .1], LF: [1, .2, .1], RP: [0, 0, 1], LP: [0, 0, 1], RC: .05, RI: 0, ch: [-.20, 0, 0], hd: [.10, 0, 0], ...legsF }], [.15, { RH: [.94, .28, -.06], LH: [.94, .28, -.06], RE: [.2, -1, -.4], LE: [.2, -1, -.4], RF: [1, .3, -.1], LF: [1, .3, -.1], RP: [0, 0, 1], LP: [0, 0, 1], RC: .02, RI: 0, ch: [-.28, 0, 0], hd: [.14, 0, 0], ...legsF }], [.27, { RH: [-.36, .02, .86], LH: [-.36, .02, .86], RE: [1, -.3, 0], LE: [1, -.3, 0], RF: [-.15, .35, 1], LF: [-.15, .35, 1], RP: [-1, 0, .1], LP: [-1, 0, .1], RC: .02, RI: 0, ch: [.22, 0, 0], sp: [.10, 0, 0], hd: [-.18, 0, 0], hip: [0, -.07, .06], ...legsB }, ease.outCubic], [.44, { RH: [-.34, .0, .86], LH: [-.34, .0, .86], RE: [1, -.3, 0], LE: [1, -.3, 0], RF: [-.15, .3, 1], LF: [-.15, .3, 1], RP: [-1, 0, .1], LP: [-1, 0, .1], RC: .1, RI: .1, ch: [.20, 0, 0], sp: [.10, 0, 0], hd: [-.18, 0, 0], hip: [0, -.07, .06], ...legsB }]]),
  // J4: giơ cao rồi giáng xuống
  j4: new Clip(.80, [[0, { RH: [.30, .80, .20], RE: [1, .2, -.2], RF: [.1, 1, .1], RP: [0, 0, 1], RC: .1, RI: 0, ch: [-.16, -.1, 0], hd: [-.15, 0, 0], ...legsF }], [.22, { RH: [.22, .96, .02], RE: [1, .2, -.2], RF: [.05, 1, -.1], RP: [0, 0, 1], RC: .05, RI: 0, RS: .15, ch: [-.26, -.14, 0], sp: [-.10, 0, 0], hd: [-.20, .05, 0], hip: [0, .01, -.02], LH: [.62, -.55, .30], ...legsF }], [.33, { RH: [.06, -.46, .84], RE: [1, .1, -.1], RF: [-.05, -.55, .8], RP: [0, -1, .2], RC: 0, RI: -.05, ch: [.40, .14, 0], sp: [.18, .05, 0], hd: [-.34, 0, 0], hipR: [.12, .1, 0], hip: [0, -.15, .08], LH: [.60, -.40, -.45], RT: [.02, 0, .24], RR: [0, .05], LT: [.04, 0, -.26], LR: [.45, .30] }, ease.outCubic], [.58, { RH: [.08, -.50, .80], RE: [1, .1, -.1], RF: [-.05, -.55, .8], RP: [0, -1, .2], RC: .3, RI: .3, ch: [.38, .12, 0], sp: [.18, .05, 0], hd: [-.32, 0, 0], hipR: [.12, .1, 0], hip: [0, -.14, .08], LH: [.60, -.42, -.40], RT: [.02, 0, .24], RR: [0, .05], LT: [.04, 0, -.26], LR: [.45, .30] }]], { out: .3 }),
  // đánh trên không: xòe tay rồi ấn xuống
  jair: new Clip(.55, [[0, { RH: [.4, .8, .1], RE: [1, .1, -.3], RF: [.2, 1, 0], RP: [0, 0, 1], RC: .05 }], [.12, { RH: [.35, .92, .05], RE: [1, .1, -.3], RF: [.2, 1, 0], RP: [0, 0, 1], RC: 0, ch: [-.2, 0, 0] }], [.22, { RH: [.15, -.75, .60], RE: [1, .1, -.2], RF: [0, -.8, .6], RP: [0, -.8, -.5], RC: 0, ch: [.35, 0, 0], hd: [.10, 0, 0] }, ease.outCubic], [.40, { RH: [.15, -.75, .60], RE: [1, .1, -.2], RF: [0, -.8, .6], RP: [0, -.8, -.5], RC: .2, ch: [.32, 0, 0], hd: [.10, 0, 0] }]]),
  // U: ngửa lòng bàn tay nhấc lên rồi nắm chặt
  u: new Clip(.95, [[0, { RH: [.22, -.72, .52], RE: [.8, -.2, -.6], RF: [.0, -.3, 1], RP: [0, 1, .1], RC: .1, RI: 0, ch: [.22, .06, 0], hd: [-.10, 0, 0], hip: [0, -.09, 0], ...legsF }], [.16, { RH: [.20, -.76, .54], RE: [.8, -.2, -.6], RF: [.0, -.35, 1], RP: [0, 1, .1], RC: .02, RI: 0, ch: [.28, .08, 0], sp: [.10, 0, 0], hd: [-.14, 0, 0], hip: [0, -.12, 0], ...legsF }], [.36, { RH: [.26, .22, .78], RE: [.9, -.6, -.2], RF: [.05, .75, .6], RP: [-.1, .5, -.8], RC: .55, RI: .5, ch: [-.12, -.10, 0], sp: [-.04, 0, 0], hd: [.02, 0, 0], hip: [0, 0, .02], RS: .06, ...legsF }, ease.outCubic], [.50, { RH: [.24, .20, .74], RE: [.9, -.6, -.2], RF: [.05, .85, .5], RP: [-.1, .5, -.8], RC: 1.25, RI: 1.25, ch: [-.08, -.08, 0], hd: [.0, 0, 0], ...legsF }], [.74, { RH: [.24, .16, .74], RE: [.9, -.6, -.2], RF: [.05, .85, .5], RP: [-.1, .5, -.8], RC: 1.25, RI: 1.25, ch: [-.05, -.06, 0], hd: [.0, 0, 0], ...legsF }]], { out: .28 }),
  // I: che một mắt rồi mở bàn tay ra
  i: new Clip(.98, [[0, { RH: [-.34, .34, .46], RE: [1, -.5, 0], RF: [-.35, .9, .1], RP: [0, 0, -1], RC: .25, RI: .15, hd: [.14, -.06, .06], ch: [.06, .1, 0] }], [.20, { RH: [-.40, .38, .42], RE: [1, -.5, 0], RF: [-.35, .9, .05], RP: [0, 0, -1], RC: .12, RI: .0, hd: [.18, -.08, .08], ch: [.08, .12, 0] }], [.40, { RH: [-.40, .38, .42], RE: [1, -.5, 0], RF: [-.35, .9, .05], RP: [0, 0, -1], RC: .10, RI: 0, hd: [.10, -.06, .08], ch: [.06, .12, 0] }], [.54, { RH: [.84, .26, .42], RE: [.3, -1, -.2], RF: [.8, .55, .3], RP: [0, -.1, 1], RC: -.05, RI: -.1, RS: .06, hd: [-.08, .10, 0], ch: [-.12, -.22, 0], ...legsF }, ease.outCubic], [.80, { RH: [.86, .24, .38], RE: [.3, -1, -.2], RF: [.8, .5, .3], RP: [0, -.1, 1], RC: .05, RI: 0, hd: [-.08, .10, 0], ch: [-.10, -.22, 0], ...legsF }]], { out: .28 }),
  // H: đưa mặt nạ lên mặt
  mask: new Clip(1.05, [[0, { LH: [.10, -.55, .62], LE: [.9, -.4, -.4], LF: [-.3, .4, .8], LP: [0, .2, -1], hd: [.20, .08, 0] }], [.34, { LH: [-.42, .34, .44], LE: [1, -.5, 0], LF: [-.45, .85, .1], LP: [0, 0, -1], hd: [.16, 0, 0], ch: [.10, -.10, 0], RH: [.42, -.80, .10] }, ease.outCubic], [.60, { LH: [-.44, .36, .40], LE: [1, -.5, 0], LF: [-.45, .85, .05], LP: [0, 0, -1], hd: [.22, 0, 0], ch: [.12, -.10, 0], RH: [.42, -.80, .10] }], [.78, { LH: [.86, .10, .30], LE: [.4, -1, -.3], LF: [.9, .2, .2], LP: [0, 0, 1], LC: .1, LI: 0, RH: [.86, .10, .30], RE: [.4, -1, -.3], RF: [.9, .2, .2], RP: [0, 0, 1], RC: .05, RI: 0, hd: [-.30, 0, .10], ch: [-.30, 0, 0], sp: [-.08, 0, 0] }, ease.outCubic]], { out: .35 }),
  // O: đúng dáng ảnh 1, rồi nắm tay lại khi quái ngoạm
  o: new Clip(3.1, [[0, REF], [1.95, REF], [2.10, (() => { const v = new Float32Array(REF); v[L.RC] = 1.3; v[L.RI] = 1.3; v[L.RH + 1] = .06; v[L.RH] = .62; v[L.RF + 1] = .25; return v; })(), ease.outCubic], [2.75, (() => { const v = new Float32Array(REF); v[L.RC] = 1.3; v[L.RI] = 1.3; v[L.RH + 1] = .0; v[L.RH] = .60; v[L.RF + 1] = .2; return v; })()]], { in: .22, out: .4 }),
  land: new Clip(.26, [[0, { hip: [0, -.13, 0], hipR: [.12, 0, 0], ch: [.16, 0, 0], hd: [-.1, 0, 0], RH: [.70, -.52, .10], LH: [.70, -.52, .10], RT: [.02, 0, .10], RR: [0, .1], LT: [.02, 0, -.10], LR: [.2, .2] }], [.10, { hip: [0, -.14, 0], hipR: [.12, 0, 0], ch: [.16, 0, 0], hd: [-.1, 0, 0], RH: [.70, -.52, .10], LH: [.70, -.52, .10], RT: [.02, 0, .10], RR: [0, .1], LT: [.02, 0, -.10], LR: [.2, .2] }]], { in: .02, out: .16 }),
};
