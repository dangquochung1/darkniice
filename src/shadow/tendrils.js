// Xúc tu của dạng H: mọc từ tóc, tay áo, vạt áo như ảnh 2, trễ dần về ngọn khi cô bé di chuyển. Kèm mũi đâm cho đòn đánh thường.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { clamp, damp, ease, lerp, rand } from '../core/util.js';

const NODES = 10, STR = 3, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion();

/** Vẽ nhiều ống thon một lượt. Vị trí các nút nằm trong texture (nút, ống); ống là dải luôn quay về camera nên luôn tròn. */
class TubeField {
  constructor(scene, max, order = 3) {
    this.max = max; this.data = new Float32Array(NODES * max * 4); this.tex = new THREE.DataTexture(this.data, NODES, max, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; const R = 46, pos = [], ix = []; for (let i = 0; i <= R; i++) { pos.push(-1, i / R, 0, 1, i / R, 0); if (i < R) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    // aI: (ống, hạt ngẫu nhiên, thứ tự sợi); mỗi ống kèm vài sợi tơ mảnh bay quanh
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const I = new Float32Array(max * STR * 3); for (let i = 0; i < max * STR; i++) I.set([Math.floor(i / STR), Math.random(), i % STR], i * 3); g.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 3)); g.instanceCount = 0; this.g = g;
    this.mat = new FxMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uN: { value: this.tex } }, vertexShader: NOISE + /* glsl */`attribute vec3 aI; uniform sampler2D uN; uniform float uTime; varying vec2 vP; varying float vS, vW; vec4 nd(int i){ return texelFetch(uN, ivec2(clamp(i, 0, ${NODES - 1}), int(aI.x)), 0); }
        vec4 cr(float t){ float i0 = floor(min(t, ${NODES - 2}.)), f = t - i0; int i = int(i0); vec4 b = nd(i), c = nd(i + 1), a = i > 0 ? nd(i - 1) : 2. * b - c, d = i < ${NODES - 2} ? nd(i + 2) : 2. * c - b; return .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f); }
        vec4 st(float t){ vec4 p = cr(t); if (aI.z > .5) { float u = t / ${NODES - 1}., a = aI.y * 40.; vec3 d = vec3(sin(t * .72 + a + uTime * .8), cos(t * .58 + a * 1.7 - uTime * .6) * .8 + .30, sin(t * .66 + a * 2.3 + uTime * .7)); p.xyz += d * (p.w * 1.7 + .012 + .10 * u * u) * smoothstep(0., .5, u); p.w = p.w * .17 * (1. - .5 * u) + .0022 * step(.0001, p.w) * (1. - u * u); } return p; }
        void main(){ float t = position.y * ${NODES - 1}.; vec4 p = st(t), q = st(min(t + .12, ${NODES - 1}.)), o = st(max(t - .12, 0.)); vP = vec2(position.x, position.y); vS = aI.y; float n = vnoise(vec2(t * 2.2 + aI.y * 40., sign(position.x) * 3. + aI.y * 9.)) - .5, w = max(p.w, 0.) * (1. + n * .62); vW = w; vec4 m = viewMatrix * vec4(p.xyz, 1.); vec2 d = (viewMatrix * vec4(q.xyz - o.xyz, 0.)).xy; d = normalize(d + 1e-5); m.xy += vec2(-d.y, d.x) * position.x * w; m.z += w * .6; gl_Position = projectionMatrix * m; }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vP; varying float vS, vW; uniform float uTime, uVoid; void main(){ if (vW < .0012) discard; float x = vP.x, st = vnoise(vec2(x * 2.6 + vS * 50., vP.y * 9. + vS * 20.)), aw = fwidth(x) + .01; vec3 c = vec3(.0052, .0088, .0175); c = mix(c, vec3(.014, .030, .048), smoothstep(.60, .64, st + x * .16) * (1. - uVoid * .5)); float r = smoothstep(.86 - aw, .86 + aw, x + (st - .5) * .24) * step(.36, vnoise(vec2(vP.y * 7., vS * 30.))); c += vec3(.24, .44, .56) * r * (.55 + uVoid * 1.1); gl_FragColor = vec4(c, 1.); }`,
    }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh);
  }
  node(i, k, p, r) { const j = (i * NODES + k) * 4, D = this.data; D[j] = p.x; D[j + 1] = p.y; D[j + 2] = p.z; D[j + 3] = r; }
  flush(n) { this.g.instanceCount = n * STR; this.mesh.visible = n > 0; if (n) this.tex.needsUpdate = true; }
}

// [xương, lệch so với xương, hướng mọc, dài, bán kính, độ cuộn, nhịp]
const ROOTS = [];
{
  const add = (bone, off, dir, len, r, curl, k = 1) => ROOTS.push({ bone, off: V(...off), dir: V(...dir).normalize(), len, r, curl, ph: rand(6.28), sp: rand(.7, 1.3) * k, ax: V(rand(-1, 1), rand(-.3, .3), rand(-1, 1)) });
  for (let i = 0; i < 11; i++) { const a = lerp(-1.25, 1.25, i / 10), s = Math.sin(a), c = Math.cos(a); add('head', [s * .10, .02 + rand(-.05, .12), -.06 - c * .05], [s * .9, rand(-.15, .55), -c * .9 - .15], rand(.65, 1.25), rand(.016, .030), rand(.8, 2.0) * (i % 2 ? 1 : -1)); }
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + .2, s = Math.sin(a), c = Math.cos(a), big = i % 2 === 0; add('hips', [s * .19, big ? -.42 : -.55, c * .17 + .01], [s, -.35, c], big ? rand(1.15, 1.75) : rand(.7, 1.05), big ? rand(.045, .064) : rand(.024, .036), rand(1.6, 3.0) * (s > 0 ? 1 : -1), .8); }
  for (const s of [-1, 1]) { add('chest', [s * .10, .06, -.12], [s * .8, .55, -.75], rand(1.2, 1.6), .046, s * 2.3, .7); add('chest', [s * .06, -.10, -.13], [s * .55, .05, -1], rand(1.0, 1.4), .038, s * -2.0, .8); for (let i = 0; i < 3; i++) add(s > 0 ? 'handL' : 'handR', [s * .015 * i, .04 - i * .03, -.02], [s * .3, -.6 - i * .2, -.6 + i * .3], rand(.40, .72), rand(.014, .024), rand(1, 2.2) * (i % 2 ? 1 : -1), 1.2); }
}

export class Tendrils {
  constructor(scene, hero, smoke) {
    this.hero = hero; this.smoke = smoke; this.e = 0; this.f = new TubeField(scene, ROOTS.length); this.cur = ROOTS.map(() => Array.from({ length: NODES }, () => V())); this.grow = 0; this.to = 0; this.k = 4; this.flare = 0; this.flareTo = 0; this.first = true; this.t = 0;
    this.lash = new TubeField(scene, 14, 4); this.L = [];
  }
  /** Mũi xúc tu đâm từ lưng cô bé tới điểm P. */
  spear(from, to, o = {}) { this.L.push({ from, to: to.clone(), t: 0, dur: o.dur ?? .30, r: o.r ?? .085, side: o.side ?? V(rand(-1, 1), rand(.2, 1), rand(-1, 1)), bow: o.bow ?? 1 }); if (this.L.length > 14) this.L.shift(); }
  update(dt) {
    this.t += dt; this.grow = damp(this.grow, this.to, this.k, dt); this.flare = damp(this.flare, this.flareTo, this.flareTo > this.flare ? 24 : 5, dt); const { hero, f } = this, B = hero.rig.bones, M = hero.root.matrixWorld, G = this.grow, t = this.t; let n = 0;
    if (G > .02 && hero.root.visible) {
      _q.setFromRotationMatrix(hero.root.matrixWorld); for (let i = 0; i < ROOTS.length; i++) {
        const R = ROOTS[i], b = B[R.bone], C = this.cur[i], sg = R.len * G * (1 + this.flare * .85) / (NODES - 1), fl = this.flare; _a.copy(R.off).applyQuaternion(b.D).add(b.P).applyMatrix4(M); _b.copy(R.dir); if (R.bone !== 'hips') _b.applyQuaternion(b.D); if (fl > .01) { _b.y *= 1 - fl * .8; _b.lerp(_c.set(_b.x, .05, _b.z).normalize(), fl).normalize(); } _b.applyQuaternion(_q); _d.copy(R.ax).applyQuaternion(_q).cross(_b).normalize(); if (this.first) C[0].copy(_a);
        C[0].copy(_a); f.node(i, 0, _a, R.r * G * .55); _c.copy(_a); const cu = R.curl * (1 - fl * .75);
        for (let k = 1; k < NODES; k++) {
          const u = k / (NODES - 1); _b.applyAxisAngle(_d, (cu * (.25 + u * 1.25) + Math.sin(t * 1.5 * R.sp + R.ph + k * .75) * .95 * (1 - fl * .6)) / (NODES - 1) * 1.55); _c.addScaledVector(_b, sg); const y0 = .025 + R.r * .5 + (R.bone === 'hips' ? Math.max(0, Math.sin(u * 6 + R.ph)) * .10 : 0); if (_c.y < hero.pos.y * 0 + y0) { _c.y = y0; _b.y = Math.max(_b.y, .10); _b.normalize(); }
          const cu2 = C[k]; if (this.first) cu2.copy(_c); else cu2.lerp(_c, 1 - Math.exp(-lerp(46, 7.5, u) * dt)); const v = _a.copy(cu2).sub(C[k - 1]), L = v.length(), mx = sg * 1.35 + .004; if (L > mx) cu2.copy(C[k - 1]).addScaledVector(v, mx / L); if (cu2.y < .02) cu2.y = .02; f.node(i, k, cu2, R.r * G * Math.min(1, .55 + u * 2.2) * (1 - u) ** .72);
        } n = i + 1;
      } this.first = false;
    } else this.first = true; f.flush(n);
    // sương mực cuộn quanh chân và bốc lên theo người
    if (G > .3 && hero.root.visible) { this.e += dt * (16 + Math.min(hero.speed, 8) * 3); while (this.e > 1) { this.e--; const a = rand(6.283), r = rand(.12, .62), up = Math.random() < .3; this.smoke.puff(hero.pos.x + Math.cos(a) * r, hero.pos.y + (up ? rand(.5, 1.4) : rand(.02, .28)), hero.pos.z + Math.sin(a) * r, { s0: rand(.16, .30), s1: up ? rand(.4, .7) : rand(.7, 1.25), life: rand(.7, 1.4), a: rand(.55, .9), vx: Math.cos(a) * rand(.1, .5), vy: up ? rand(.3, .9) : rand(.02, .22), vz: Math.sin(a) * rand(.1, .5) }); } }
    let w = 0; for (let i = 0; i < this.L.length; i++) { const l = this.L[i]; l.t += dt; if (l.t > l.dur) { this.L.splice(i--, 1); continue; } const k = l.t / l.dur, out = k < .30 ? ease.outCubic(k / .30) : k < .55 ? 1 : 1 - ease.inQuad((k - .55) / .45); l.from(_a); const D = _b.copy(l.to).sub(_a), Ln = D.length(); for (let j = 0; j < NODES; j++) { const u = j / (NODES - 1) * out, bow = Math.sin(u * Math.PI) * Ln * .20 * l.bow; _c.copy(_a).addScaledVector(D, u).addScaledVector(l.side, bow); this.lash.node(w, j, _c, l.r * (.35 + .65 * Math.min(1, j / 2)) * (1 - (j / (NODES - 1)) ** 2.2) * clamp((1 - k) * 4)); } w++; } this.lash.flush(w);
  }
}
