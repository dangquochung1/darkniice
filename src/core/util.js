// Tiện ích toán học, easing, nhiễu và bộ lập lịch coroutine dùng chung cho cả game.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = invLerp(a, b, x); return t * t * (3 - 2 * t); };
/** Tiến dần về đích không phụ thuộc tốc độ khung hình. */
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export const ease = {
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => t * t * (3 - 2 * t),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  outQuint: (t) => 1 - (1 - t) ** 5,
  inQuint: (t) => t ** 5,
  outBack: (t, s = 1.70158) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  inBack: (t, s = 1.70158) => (s + 1) * t * t * t - s * t * t,
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

/** Nhiễu 1 chiều mượt, dùng cho rung tay, mắt chớp, lửa... */
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const h = (n) => { const s = Math.sin((n + seed * 57.31) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return lerp(h(i), h(i + 1), u);
}

const _v = new THREE.Vector3();
/** Bezier bậc ba. */
export function bezier(out, p0, p1, p2, p3, t) {
  const s = 1 - t;
  return out.copy(p0).multiplyScalar(s * s * s)
    .add(_v.copy(p1).multiplyScalar(3 * s * s * t))
    .add(_v.copy(p2).multiplyScalar(3 * s * t * t))
    .add(_v.copy(p3).multiplyScalar(t * t * t));
}

/**
 * Bộ lập lịch kịch bản: mỗi chiêu là một generator, `yield giây` để chờ,
 * `yield (dt, t) => bool` để chạy mỗi khung cho tới khi hàm trả về true.
 */
export class Scripts {
  constructor() { this.list = []; }
  run(gen, tag = '') {
    const s = { gen, wait: 0, fn: null, t: 0, tag, dead: false };
    this.list.push(s); this._next(s, 0); return s;
  }
  after(sec, fn) { return this.run((function* () { yield sec; fn(); })()); }
  _next(s, spill) {
    let r; try { r = s.gen.next(); } catch (e) { s.dead = true; console.error('Kịch bản lỗi', s.tag, e); return; }
    if (r.done) { s.dead = true; return; }
    s.t = 0;
    if (typeof r.value === 'function') { s.fn = r.value; s.wait = 0; } else { s.fn = null; s.wait = (r.value || 0) - spill; }
  }
  update(dt) {
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i];
      if (s.dead) continue;
      if (s.fn) { s.t += dt; let end = false; try { end = s.fn(dt, s.t); } catch (e) { s.dead = true; console.error('Kịch bản lỗi', s.tag, e); try { s.gen.return(); } catch { /* đã dọn */ } } if (end) this._next(s, 0); } else {
        s.wait -= dt;
        let guard = 0;
        while (!s.dead && !s.fn && s.wait <= 0 && guard++ < 20) this._next(s, -s.wait);
      }
    }
    this.list = this.list.filter((s) => !s.dead);
  }
  kill(tag) { for (const s of this.list) if (s.tag === tag) s.dead = true; }
}

/** Chạy hàm f(k) với k từ 0 tới 1 trong `dur` giây (dùng trong generator). */
export const tween = (dur, f, e = (x) => x) => (dt, t) => { const k = clamp(t / dur); f(e(k), k, dt); return k >= 1; };
