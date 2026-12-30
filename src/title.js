// "Ảnh chờ": dựng lại bố cục ảnh 1 bằng 3D quanh cô bé. Dùng cho màn mở đầu, lúc đứng yên và cú cắt cảnh của chiêu O.
import * as THREE from 'three';
import { FxMaterial } from './core/grade.js';
import { damp, lerp, noise1, clamp, rand } from './core/util.js';
import { shadowMaterial, shared } from './shadow/materials.js';

// Số đo lấy thẳng trên ảnh gốc: mét, gốc ở chân cô bé, x+ là bên phải người xem. z là độ sâu (âm = xa hơn cô bé).
// ray() đẩy điểm đó dọc theo tia nhìn, nên nhìn từ đúng góc máy này thì mọi thứ trùng với tranh.
const CAM = [.05, .30, 3.95], FOV = 39.4, FOV_WIDE = 42.4, LIFT = .735;      // LIFT: ống kính trượt lên, khung hình ngước nhìn mà không méo phối cảnh dọc
const ray = (X, Y, z) => { const k = (CAM[2] - z) / CAM[2]; return { p: [CAM[0] + (X - CAM[0]) * k, CAM[1] + (Y - CAM[1]) * k, z], k }; };
// at: cổ tay trên tranh; s: cỡ tay; d: hướng ngón; u: hướng mu bàn tay; from/t: chỗ cánh tay mọc ra và hướng mọc; w: hướng cánh tay đi vào cổ tay; r: độ phình cánh tay.
// Ba bàn tay lớn có góc khớp dò sao cho đầu ngón và khớp ngón trùng điểm đo trên tranh (lệch 1-2 cm).
const HANDS = [
  { side: 1, s: .662, slim: .74, at: [-.004, 1.840], z: -.748, d: [.475, -.292, .830], u: [.415, .906, .081], from: [-.10, 2.12, -2.2], t: [.1, -.25, .95], r: 1.4, sway: .016, tw: .07, lod: 'hi',       // bàn tay khổng lồ vươn qua đầu cô bé
    pose: { f: [[.463, .397, .499], [.606, .512, .498], [.898, .681, .171], [.871, .409, .244]], lat: [-.165, -.118, .324, .058], th: [.434, -.039, -.247, .328] } },
  { side: -1, s: .338, slim: 1.20, at: [-.683, 1.065], z: .282, d: [.082, -.979, .186], u: [-.356, .145, .923], from: [-.66, 1.98, -2.2], t: [0, -.60, .80], w: [0, -.95, .30], r: 1.7, sway: .012, tw: .06, lod: 'thin',        // bàn tay lớn rủ bên trái, cánh tay thành cột bóng
    pose: { f: [[.40, .596, .35], [.286, .512, .255], [.143, .592, .334], [.033, .451, .235]], lat: [.445, .401, .211, -.05], th: [.677, -.416, .788, .301] } },
  { side: -1, s: .235, slim: .92, at: [-.480, 1.788], z: 0, d: [.089, -.874, .478], u: [-.151, .462, .874], from: [-.47, 1.95, -2.2], t: [0, -.35, .95], r: 2.0, sway: .010, tw: .10, lod: 'thin',         // bàn tay chạm tay cô bé
    pose: { f: [[.899, .424, .241], [.897, .455, .251], [.807, .455, .255], [.643, .25, .146]], lat: [-.062, -.013, .075, .038], th: [.469, -.226, .001, .02] } },
  { side: 1, s: .150, slim: .84, pose: 'open', at: [-.78, 1.15], z: -.06, d: [.97, .16, .10], u: [.05, .35, .93], from: [-.80, 1.22, -.55], t: [.2, -.1, 1], r: 1.2, sway: .010, tw: .16, lod: 'lo' },
  { side: 1, s: .175, slim: .84, pose: 'limp', at: [.10, 2.20], z: -.95, d: [.86, -.46, .15], u: [.40, .80, .42], from: [.02, 2.14, -2.2], t: [.1, .1, .98], r: 1.8, sway: .014, tw: .14, lod: 'lo' },
  { side: 1, s: .150, slim: .84, pose: 'limp', at: [.47, 1.22], z: -.80, d: [-.14, -.98, .05], u: [.2, .1, .97], from: [.42, 1.70, -1.2], t: [0, -1, .2], r: 1.6, sway: .012, tw: .18, lod: 'lo' },
];
// tiểu quỷ: tâm đầu trên tranh, độ sâu, cỡ, hướng nhìn, độ mở mắt, độ nghiêng mắt
const IMPS = [
  [.38, 2.38, -.90, .23, -.50, 1], [-.84, 2.08, -.45, .26, .30, 1], [-.95, 1.72, -.35, .24, .38, 1], [-.80, 1.37, -.40, .31, .06, .52, -.22], [-.86, 1.11, -.30, .25, .42, 1],
  [1.42, 2.02, -1.5, .20, -.40, 1], [1.85, 2.52, -2.6, .24, -.45, 1], [-1.75, 2.42, -2.2, .25, .40, 1],
];
// mắt trên thân: x, y, bán kính trên tranh. Răng giọt sáng: đầu giọt x, y, hướng đuôi, cỡ.
const EYES = [[-.85, 2.68, .052], [-.185, 2.60, .068], [.095, 2.62, .042], [-.035, 2.385, .064]];
const DROPS = [[-.465, 2.315, 1.92, 1], [-.535, 2.325, 1.88, 1], [-.615, 2.295, 1.96, .88], [-.655, 2.235, 1.72, .74], [-.590, 2.205, 4.33, .72], [-.550, 2.235, 5.59, .74]];
// hai khối tròn mờ sau bàn tay khổng lồ: x, y, bán kính, độ sâu
const LUMPS = [[.590, 1.925, .125, -1.25], [.690, 1.745, .098, -1.40]];
const BODY = { at: [-.62, 2.60], z: -1.9, s: 1.06 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/** Cỏ đen ở tiền cảnh như góc dưới ảnh 1, mọc lên khi vào ảnh chờ. */
function foreGrass() {
  const N = 300, seg = 6, pos = [], ix = []; for (let i = 0; i <= seg; i++) { pos.push(-1, i / seg, 0, 1, i / seg, 0); if (i < seg) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const A = new Float32Array(N * 4), B = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const right = i < N * .74; let x, z, h; if (right) { const q = Math.random() ** .75; x = lerp(.34, 2.05, q); z = rand(.25, 1.35); h = (.10 + .52 * clamp((x - .25) / .75)) * rand(.35, 1.1); } else { x = rand(-2.3, -.32); z = rand(.75, 1.55); h = rand(.05, .17); }
    A.set([x, z, h, rand(-.95, .25) * (right ? 1 : .6)], i * 4); B.set([rand(.006, .013), Math.random() * 40, rand(-.3, .3), Math.random()], i * 4);
  }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = N;
  const m = new FxMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uGrow: { value: 0 } },
    vertexShader: /* glsl */`attribute vec4 aA, aB; uniform float uTime, uGrow; varying float vT, vR; void main(){ float t = position.y, h = aA.z * uGrow; vT = t; vR = aB.w; float w = sin(uTime * 1.3 + aB.y + aA.x * 2.) * .10 + sin(uTime * 2.9 + aB.y * 2.) * .03; vec3 p = vec3(aA.x, 0., aA.y); p.y += h * (t - .22 * t * t * abs(aA.w)); p.x += h * (aA.w + w) * t * t * .75; p.z += h * aB.z * t * t; p.x += position.x * aB.x * (1. - t * .92) * (.6 + uGrow * .4); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */`varying float vT, vR; void main(){ gl_FragColor = vec4(mix(vec3(.006,.011,.020), vec3(.020,.045,.066), vT * vT * vR), 1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; return mesh;
}

export class Tableau {
  constructor(g) { this.g = g; this.on = false; this.hands = []; this.imps = []; this.t = 0; this.yaw = 0; this.parallax = { x: 0, y: 0, tx: 0, ty: 0 }; this.grass = foreGrass(); g.scene.add(this.grass); this.grow = 0; this.dis = 1; this.lumps = LUMPS.map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 22), shadowMaterial({ smoky: .7, wobble: .10, scale: 2.4, rim: .8, inkRGB: [.026, .050, .078] })); m.frustumCulled = false; m.visible = false; g.scene.add(m); return m; }); }
  local(out, x, y, z) { const h = this.g.hero, s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(h.pos.x + c * x + s * z, h.pos.y + y, h.pos.z - s * x + c * z); }
  dir(out, x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(c * x + s * z, y, -s * x + c * z); }
  /** fast: hiện ngay (dùng cho chiêu O và màn mở đầu). */
  enter(o = {}) {
    if (this.on) return; this.on = true; this.t = o.fast ? 9 : 0; const { hero, demon, hands } = this.g; this.yaw = o.yaw ?? hero.yaw; hero.pose = 'ref'; this.grow = o.fast ? .9 : 0; if (o.fast) this.dis = .2;
    const B = ray(...BODY.at, BODY.z), S = BODY.s; demon.setMode('loom', { off: B.p, scale: S }); if (o.snap) { demon.snap({ pos: hero.pos, yaw: this.yaw }); demon.dis = .3; hero.wRef = 1; }
    // tia nhìn từ máy quay qua điểm (X, Y) trên tranh, tính trong không gian thân quái
    const cam = [(CAM[0] - B.p[0]) / S, (CAM[1] - B.p[1]) / S, (CAM[2] - B.p[2]) / S], ln = (X, Y) => [(X - CAM[0]) / S, (Y - CAM[1]) / S, -CAM[2] / S]; demon.setFace(cam, EYES.map(([x, y, r]) => ({ d: ln(x, y), r: r / S })), DROPS.map(([x, y, a, s]) => ({ d: ln(x, y), a, s: s / S })), o.snap);
    this.hands = HANDS.map((h, i) => { const w = ray(...h.at, h.z), m = hands.get({ side: h.side, scale: h.s * w.k, pose: h.pose, lod: h.lod }); m.twitch = h.tw; m.smoke = i < 3 ? .5 : 0; m.show(o.fast ? 12 : 3.2 - i * .25); m.armR = h.r; m.slim = h.slim; if (h.w) m.armDir = this.dir(new THREE.Vector3(), ...h.w).normalize(); m.ttl = 1e9; const p = w.p, f = ray(...h.from).p; this.local(_a, lerp(p[0], f[0], .6), p[1] + .7, p[2] - .9); m.place(_a, this.dir(_b, ...h.d), this.dir(_c, ...h.u)); m.auto = (dt) => this._drive(m, h, p, f, i, dt); return m; });
    this.imps = IMPS.map(([X, Y, z, s, look, open, tilt], i) => { const { p, k } = ray(X, Y, z); this.local(_a, p[0] * .5, p[1] + .3, p[2] - 1.0); const m = demon.imp({ pos: _a, yaw: this.yaw, scale: s * k, bob: .022, open, tilt, r: .172 }); m.k = 2.5; m.ttl = 1e9; m.auto = (dt) => { this.local(_b, p[0] + noise1(this.t * .25, i) * .045, p[1] + noise1(this.t * .3, i + 9) * .035, p[2]); m.pos.lerp(_b, 1 - Math.exp(-dt * (o.fast ? 9 : 1.9))); m.yaw = this.yaw + look; m.eyeTarget = null; }; return m; });
  }
  _drive(m, h, p, f, i, dt) {
    const t = this.g.time, creep = Math.sin(t * .42 + i) * h.sway; this.local(_a, p[0] + creep * (p[0] > 0 ? -1 : 1), p[1] + Math.sin(t * .63 + i * 1.7) * h.sway, p[2] + Math.cos(t * .5 + i) * h.sway); m.aim(_a, this.dir(_b, h.d[0], h.d[1] + Math.sin(t * .5 + i) * .04, h.d[2]), this.dir(_c, ...h.u), this.t > 5 ? 6 : 2.2, dt); this.local(m.anchor, ...f); this.dir(m.anchorTan, ...h.t).normalize();
  }
  exit(k = 6) { if (!this.on) return; this.on = false; const { hero, demon } = this.g; hero.pose = this.g.skills?.possess > 0 ? 'puppet' : 'normal'; demon.setMode(this.g.skills?.possess > 0 ? 'possess' : 'lurk'); for (const h of this.hands) h.hide(k); for (const m of this.imps) { m.k = k; m.hide(); } this.hands = []; this.imps = []; }
  update(dt) {
    if (this.on) this.t += dt; const p = this.parallax; p.x = damp(p.x, p.tx, 3, dt); p.y = damp(p.y, p.ty, 3, dt);
    this.grow = damp(this.grow, this.on ? 1 : 0, this.on ? 1.6 : 7, dt); const G = this.grass; G.visible = this.grow > .02; G.material.uniforms.uGrow.value = this.grow; if (this.on) { G.position.copy(this.g.hero.pos); G.rotation.y = this.yaw; }
    this.dis = damp(this.dis, this.on ? 0 : 1, this.on ? 2 : 8, dt); this.lumps.forEach((m, i) => { const [X, Y, r, z] = LUMPS[i], { p: q, k } = ray(X, Y, z); m.visible = this.dis < .96; m.material.uniforms.uDissolve.value = this.dis; if (this.on) { this.local(m.position, q[0], q[1] + Math.sin(this.t * .5 + i * 2) * .012, q[2]); m.scale.setScalar(r * k); } });
  }
  /** Góc máy của ảnh 1: thấp sát cỏ, ngước lên. shift: đẩy cả khung sang phải. */
  shot(o, k = 0, shift = 0) {
    const p = this.parallax, D = CAM[2] - k * .30; this.local(o.pos, CAM[0] + p.x * .16, CAM[1] + p.y * .08 + k * .02, D); this.local(o.at, CAM[0] + p.x * .04, CAM[1] + p.y * .03, 0); o.fov = lerp(FOV, FOV_WIDE, clamp((this.g.rig.cam.aspect - .7) / .8)); o.lift = LIFT; o.shift = shift; o.roll = 0; return o;
  }
}
