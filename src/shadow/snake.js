// Rắn bóng tối (chiêu I): trồi lên từ chân mục tiêu, quấn quanh thân, thè lưỡi rồi siết và cắn.
// Thân là một ống trơn đi theo đường tâm do CPU tính mỗi khung; đầu là khối riêng có hàm mở, răng nanh và lưỡi chẻ đôi.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { clamp, damp, lerp, noise1, rand, TAU, smooth, ease } from '../core/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), K = 56, RINGS = 180, SEG = 14, TURNS = 2.5, REACH = 1.45;
const _a = V(), _b = V(), _c = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

const PATTERN = /* glsl */`
uniform float uTime, uDis, uFlash, uVoid; varying vec3 vN, vV; varying vec2 vL; varying float vB;
void main(){
  vec3 N = normalize(vN), W = normalize(vV); float ndv = clamp(dot(N, W), 0., 1.), f = 1. - ndv; vec2 g = vL;
  float n = vnoise(vec2(g.x * 3.1, g.y * 2.)) * .6 + vnoise(vec2(g.x * 9., g.y * 6. + 4.)) * .4, cut = n - uDis * 1.2 + .10; if (cut < 0.) discard; float burn = smoothstep(.09, 0., cut) * step(.01, uDis);
  float sky = pow(clamp(dot(N, uSkyV) * .5 + .5, 0., 1.), 2.2);
  // vảy: lưới thoi so le, mép vảy bắt sáng
  vec2 s = vec2(g.x * 13., g.y * 9.); s.x += .5 * mod(floor(s.y), 2.); vec2 c0 = fract(s) - .5; float fw = max(fwidth(s.x), fwidth(s.y)), d = abs(c0.x) * 1.25 + abs(c0.y) * .85, scale = smoothstep(.46 - fw, .46 + fw, d) * smoothstep(.55, .15, fw);
  // lưng có hoa văn thoi nối nhau, bụng sáng hơn
  float back = abs(g.y - .25), dia = abs(fract(g.x * 1.35) - .5) * .34 + back * 1.15, dw = fwidth(dia) + .006, mark = smoothstep(.20 + dw, .20 - dw, dia) * smoothstep(.12 - dw, .12 + dw, dia);
  float lv = sky * (.62 + .55 * n), aw = min(fwidth(lv), .1) + .012; vec3 c = vec3(.005, .009, .019) + uVoid * vec3(.008, .016, .028);
  c = mix(c, vec3(.010, .021, .037) * (1. - uVoid * .5), smoothstep(.30 - aw, .30 + aw, lv)); c = mix(c, vec3(.019, .044, .070) * (1. - uVoid * .5), smoothstep(.66 - aw, .66 + aw, lv));
  c += vec3(.030, .066, .098) * scale * (.25 + sky) * (1. - vB); c = mix(c, vec3(.060, .145, .215), mark * (.30 + sky * .70) * (1. - vB));
  float e = f + (n - .5) * .12, ew = min(fwidth(e), .12) + .01; c += vec3(.42, .72, .90) * smoothstep(.76 - ew, .76 + ew, e) * (.55 + uVoid * .8);
  c += vec3(.45, .95, 1.35) * burn; c = mix(c, vec3(.75, .95, 1.1), uFlash); gl_FragColor = vec4(c, 1.);
}`;
const uni = (u) => ({ uTime: shared.uTime, uSkyV: { value: V(.25, .8, .5).normalize() }, uVoid: shared.uVoid, ...u });

/** Ống thân: đỉnh lưu (góc, vành), vị trí thật nội suy Catmull-Rom từ K điểm tâm. */
function bodyGeometry() { const pos = [], idx = []; for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++) pos.push(j / SEG, 0, i / RINGS * (K - 3) + 1); for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; }
const BODY_VERT = /* glsl */`
uniform vec4 uC[${K}]; uniform vec3 uN[${K}]; uniform float uLen; varying vec3 vN, vV; varying vec2 vL; varying float vB;
void main(){
  float t = clamp(position.z, 1., ${K - 2}.0001), i0 = floor(min(t, ${K - 3}.)), f = t - i0; int i = int(i0); vec4 a = uC[i - 1], b = uC[i], c = uC[i + 1], d = uC[min(i + 2, ${K - 1})];
  vec4 p = .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f); vec3 T = normalize(.5 * ((c - a) + 2. * (2. * a - 5. * b + 4. * c - d) * f + 3. * (3. * b - a - 3. * c + d) * f * f).xyz);
  vec3 n = normalize(mix(uN[i], uN[i + 1], f)); n = normalize(n - T * dot(n, T)); vec3 s = cross(T, n); float g = position.x * 6.2831853, cs = cos(g), sn = sin(g); vec3 o = s * cs * 1.10 + n * sn * (sn < 0. ? .74 : .94);
  vec3 w = p.xyz + o * p.w; vN = normalize(mat3(viewMatrix) * normalize(s * cs * .94 + n * sn * 1.10)); vec4 mv = viewMatrix * vec4(w, 1.); vV = -mv.xyz; vL = vec2(t * uLen, position.x); vB = smoothstep(-.35, -.62, sn); gl_Position = projectionMatrix * mv;
}`;

/** Khối vuốt theo trục z từ danh sách mặt cắt [z, nửa rộng, cao trên, cao dưới, y]. */
function loft(S, seg = 22) {
  const pos = [], uv = [], idx = [], n = S.length; for (let i = 0; i < n; i++) { const [z, w, t, b, y = 0] = S[i]; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a), e = .82; pos.push(Math.sign(c) * Math.abs(c) ** e * w, y + (s > 0 ? Math.abs(s) ** e * t : -(Math.abs(s) ** e) * b), z); uv.push(z * 1.6, j / seg); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // khép đường nối dọc cho pháp tuyến liền nhau
  const N = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * (seg + 1), b = a + seg; _a.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, _a.x, _a.y, _a.z); N.setXYZ(b, _a.x, _a.y, _a.z); } return g;
}
const mid = (S, k = 4) => { const out = [], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < k; j++) out.push(S[i].map((_, n) => cr((S[i - 1] || S[i])[n], S[i][n], S[i + 1][n], (S[i + 2] || S[i + 1])[n], j / k))); out.push(S[S.length - 1]); return out; };

const UPPER = mid([[-.12, .062, .058, .055, 0], [-.04, .072, .062, .045, .004], [.04, .108, .070, .022, .010], [.11, .128, .074, .012, .014], [.18, .112, .068, .010, .016], [.25, .084, .056, .010, .016], [.32, .062, .044, .010, .014], [.375, .042, .030, .009, .010], [.400, .010, .010, .005, .006]]);
const LOWER = mid([[.00, .060, .008, .040, -.004], [.06, .104, .006, .044, -.004], [.13, .112, .005, .036, -.004], [.21, .084, .005, .030, -.003], [.29, .058, .005, .024, -.002], [.345, .038, .005, .018, 0], [.372, .008, .003, .006, 0]]);

function headParts() {
  const cone = (x, y, z, r, h, rx = 0, rz = 0) => { const g = new THREE.ConeGeometry(r, h, 8, 4); g.translate(0, -h / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - (p.getY(i) / h) ** 2 * h * .32); g.scale(1, -1, 1); g.index && g.setIndex([...g.index.array].reverse()); g.scale(1, -1, 1); g.setIndex([...g.index.array].reverse()); g.computeVertexNormals(); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); g.deleteAttribute('uv'); return g; };
  const up = [], lo = []; for (const s of [-1, 1]) { up.push(cone(s * .040, .004, .325, .0105, .088, -.10, s * .05)); up.push(cone(s * .060, .004, .245, .0060, .030)); up.push(cone(s * .074, .004, .205, .0055, .026)); lo.push(cone(s * .036, 0, .305, .0065, -.040)); lo.push(cone(s * .054, 0, .235, .0050, -.026)); }
  // mắt: hạnh nhân xếch, khe dọc
  const eye = []; for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(1, 16, 10); g.scale(.013, .0155, .036); g.rotateX(.42); g.rotateY(s * .34); g.translate(s * .098, .053, .205); eye.push(g); }
  // lưỡi: dải dẹt dài .46, chẻ đôi ở nửa ngoài
  const pos = [], idx = [], strip = (f) => { for (const up of [0, 1]) { const n = 18, o = pos.length / 3; for (let i = 0; i <= n; i++) { const [x, z, w] = f(i / n); if (up) pos.push(x, -w * .8, z, x, w * .8, z); else pos.push(x - w, 0, z, x + w, 0, z); if (i < n) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } } }; strip((t) => [0, t * .26, .0150]); for (const s of [-1, 1]) strip((t) => [s * (.0060 + t ** 1.5 * .062), .26 + t * .20, lerp(.0088, .0014, t ** 1.2)]); const tongue = new THREE.BufferGeometry(); tongue.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tongue.setIndex(idx);
  return { upper: loft(UPPER), lower: loft(LOWER), fangsU: mergeGeometries(up), fangsL: mergeGeometries(lo), eyes: mergeGeometries(eye), tongue };
}

class Snake {
  constructor(sys) {
    this.sys = sys; this.C = Array.from({ length: K }, () => new THREE.Vector4()); this.N = Array.from({ length: K }, () => V(0, 1, 0)); const G = sys.geo, u = this.u = uni({ uDis: { value: 1 }, uFlash: { value: 0 } });
    this.body = new THREE.Mesh(G.body, new FxMaterial({ vertexShader: BODY_VERT, fragmentShader: NOISE + 'uniform vec3 uSkyV;' + PATTERN, uniforms: { ...u, uC: { value: this.C }, uN: { value: this.N }, uLen: { value: .15 } } }));
    const HV = `attribute float aB; varying vec3 vN, vV; varying vec2 vL; varying float vB; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; vL = uv; vB = 0.; gl_Position = projectionMatrix * mv; }`, skin = new FxMaterial({ vertexShader: HV, fragmentShader: NOISE + 'uniform vec3 uSkyV;' + PATTERN, uniforms: u });
    const flat = (c, k = 1) => new FxMaterial({ side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Vector3(...c) }, uDis: u.uDis }, vertexShader: `varying vec3 vN; void main(){ vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `varying vec3 vN; uniform vec3 uC; uniform float uDis; void main(){ if (uDis > .55) discard; float l = ${k ? 'mix(.55, 1., smoothstep(-.2, .1, normalize(vN).y))' : '1.'}; gl_FragColor = vec4(uC * l, 1.); }` });
    this.head = new THREE.Group(); this.jawU = new THREE.Group(); this.jawL = new THREE.Group(); this.jawL.position.set(0, -.006, 0); this.head.add(this.jawU, this.jawL); const add = (p, g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; p.add(o); return o; };
    const bone = flat([.80, .86, .90]); add(this.jawU, G.upper, skin); add(this.jawL, G.lower, skin); add(this.jawU, G.fangsU, bone); add(this.jawL, G.fangsL, bone); this.eyes = add(this.jawU, G.eyes, new FxMaterial({ uniforms: { uDis: u.uDis }, vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `varying vec3 vP; uniform float uDis; void main(){ if (uDis > .55) discard; float z = vP.z - .205 + (vP.y - .053) * .45, w = fwidth(z); gl_FragColor = vec4(mix(vec3(.004, .008, .016), vec3(1.15, 1.45, 1.62), smoothstep(.0045 - w, .0045 + w, abs(z))), 1.); }` }));
    this.tongueMat = new FxMaterial({ side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uOut: { value: 0 }, uSeed: { value: 0 }, uDis: u.uDis }, vertexShader: `varying float vT; uniform float uTime, uOut, uSeed; void main(){ vec3 p = position; float t = p.z / .46; vT = t; p.x *= mix(.4, 1., uOut); p.z *= uOut; float w = uTime * 26. + uSeed; p.y += (sin(t * 5.5 - w) * .050 + sin(w * .37) * .06) * t * uOut - t * t * .03 * uOut; p.x += sin(w * .7 + t * 3.) * .016 * t * uOut; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`, fragmentShader: `varying float vT; uniform float uOut, uDis; void main(){ if (uOut < .03 || uDis > .55) discard; gl_FragColor = vec4(mix(vec3(.45, .016, .036), vec3(1.0, .085, .125), smoothstep(.1, .55, vT)), 1.); }` });
    this.tongue = add(this.jawL, G.tongue, this.tongueMat); this.tongue.position.set(0, .012, .20); this.body.frustumCulled = false; this.body.renderOrder = 3; sys.scene.add(this.body, this.head); this.on = false; this.pts = []; this.fr = { p: V(), d: V() };
  }
  /** d: bù nhìn cần quấn. o.scale: cỡ rắn. o.end: góc quanh mục tiêu mà cái đầu dừng lại, để người chơi thấy rõ lưỡi. */
  start(d, o = {}) { Object.assign(this, { d, on: true, k: 0, grow: 0, dis: 0, disTo: 0, tight: 0, mouth: 0, mouthTo: 0, out: 0, outTo: 0, lunge: 0, seed: rand(100), S: o.scale ?? 1, dir: o.dir ?? (Math.random() < .5 ? 1 : -1), t: 0, ttl: o.ttl ?? 6, look: null, flash: 0 }); this.th0 = (o.end ?? rand(TAU)) - this.dir * (TURNS * TAU + REACH); this.base = d ? d.pos : o.at.clone(); this.free = !d; this.u.uDis.value = 0; this.tongueMat.uniforms.uSeed.value = rand(9); this.body.visible = this.head.visible = true; return this; }
  end(k = 7) { this.disTo = 1; this.dk = k; this.outTo = 0; }
  /** Đường tâm từ mặt đất lên quá đầu, rồi vươn ra nhìn vào mặt mục tiêu. */
  _path() {
    const B = this.base, S = this.S, P = this.pts; P.length = 0; const th = (u) => this.th0 + this.dir * u * TAU, turns = TURNS, q = 1 - this.tight * .20, wob = (u) => noise1(this.t * .9 + u * 3, this.seed) * .035;
    const at = (a, r, y) => V(B.x + Math.cos(a) * r, B.y + y * S ** .3, B.z + Math.sin(a) * r); for (let i = 0; i <= 5; i++) { const e = i / 5; P.push(at(th(-.20 + e * .16), lerp(.80, .60, e), lerp(-.75, .06, e ** .8))); }
    for (let i = 0; i <= 52; i++) { const u = i / 52 * turns, y = lerp(.08, 1.52, (u / turns) ** .92), r = (this.free ? .34 : lerp(.56, .40, smooth(0, .55, y)) + .10 * Math.exp(-(((y - 1.20) / .16) ** 2)) - .05 * smooth(1.3, 1.5, y)) * q + wob(u) * .5; P.push(at(th(u), r, y + wob(u + 7) * .5)); }
    const a1 = th(turns); for (let i = 1; i <= 9; i++) { const e = i / 9; P.push(at(a1 + this.dir * e * REACH, lerp(.40, 1.02, smooth(0, .85, e)), 1.52 + .14 * e + .26 * Math.sin(e * Math.PI) ** 1.2 + Math.sin(this.t * 2.1) * .03 * e)); } return P;
  }
  update(dt) {
    if (!this.on) return; this.t += dt; if ((this.ttl -= dt) <= 0 && !this.disTo) this.end(); this.dis = damp(this.dis, this.disTo, this.dk ?? 7, dt); this.mouth = damp(this.mouth, this.mouthTo, 20, dt); this.out = damp(this.out, this.outTo, this.outTo > this.out ? 26 : 17, dt); this.flash = damp(this.flash, 0, 9, dt);
    if (this.dis > .93 && this.disTo) { this.on = false; this.body.visible = this.head.visible = false; return; } const P = this._path(), S = this.S, C = this.C, N = this.N;
    // lấy mẫu đều theo độ dài
    let L = 0; const cum = [0]; for (let i = 1; i < P.length; i++) { L += P[i].distanceTo(P[i - 1]); cum.push(L); } const step = L * 1.06 / (K - 1), hd = this.grow * L; let j = P.length - 2; const samp = (s, o) => { if (s <= 0) return o.copy(P[0]).setY(P[0].y + s); while (j > 0 && cum[j] > s) j--; while (j < P.length - 2 && cum[j + 1] < s) j++; return o.lerpVectors(P[j], P[j + 1], clamp((s - cum[j]) / (cum[j + 1] - cum[j]))); };
    for (let i = 0; i < K; i++) { samp(hd - i * step, _a); const u = i / (K - 1), r = .088 * S * lerp(.62, 1, smooth(0, .16, u)) * (1 - .25 * smooth(.6, 1, u)); C[i].set(_a.x, _a.y, _a.z, r); }
    // đầu: hướng tiếp tuyến khi bò, nhìn vào mặt mục tiêu khi đã lên tới nơi; cú cắn phóng cả cổ tới
    const arrive = smooth(.90, 1, this.grow); _z.set(C[0].x - C[2].x, C[0].y - C[2].y, C[0].z - C[2].z).normalize(); const face = this.look ?? (this.d ? _b.copy(this.d.chest).setY(this.d.chest.y + .46) : _b.copy(this.base).setY(1.2)); _c.copy(face).sub(_a.set(C[0].x, C[0].y, C[0].z)); const far = _c.length(); _c.normalize(); _z.lerp(_c, arrive).normalize();
    if (this.lunge > .001) { const m = Math.max(0, far - .24 * S) * this.lunge; for (let i = 0; i < 9; i++) { const w = (1 - i / 9) ** 1.6; C[i].x += _c.x * m * w; C[i].y += _c.y * m * w; C[i].z += _c.z * m * w; } }
    _x.crossVectors(UP, _z); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); this.head.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); this.head.position.set(C[0].x, C[0].y, C[0].z).addScaledVector(_z, .06 * S); this.head.scale.setScalar(1.22 * S); this.jawU.rotation.x = -this.mouth * .42; this.jawL.rotation.x = this.mouth * .62;
    // khung chạy dọc thân: chuyển song song từ đầu xuống
    N[0].copy(_y); for (let i = 1; i < K; i++) { const a = C[Math.max(0, i - 1)], b = C[Math.min(K - 1, i + 1)]; _a.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize(); N[i].copy(N[i - 1]).addScaledVector(_a, -N[i - 1].dot(_a)); if (N[i].lengthSq() < 1e-6) N[i].set(0, 1, 0); N[i].normalize(); }
    this.u.uDis.value = this.dis; this.u.uFlash.value = this.flash; this.body.material.uniforms.uLen.value = step; this.tongueMat.uniforms.uOut.value = this.out; this.fr.p.copy(this.head.position); this.fr.d.copy(_z);
  }
  /** Đầu lưỡi thè ra rồi rút lại. */
  flick() { this.outTo = 1; this.mouthTo = Math.max(this.mouthTo, .16); this.sys.after(.31, () => { this.outTo = 0; if (this.mouthTo < .3) this.mouthTo = .06; }); }
}

export class Snakes {
  constructor(scene, scripts) { this.scene = scene; this.scripts = scripts; this.geo = { body: bodyGeometry(), ...headParts() }; this.list = []; this.uSky = V(); }
  after(t, f) { this.scripts.after(t, f); }
  get(d, o) { let s = this.list.find((x) => !x.on); if (!s) { s = new Snake(this); this.list.push(s); } return s.start(d, o); }
  update(dt, cam) { this.uSky.copy(shared.uSky.value).transformDirection(cam.matrixWorldInverse); for (const s of this.list) if (s.on) { s.u.uSkyV.value.copy(this.uSky); s.update(dt); } }
}
