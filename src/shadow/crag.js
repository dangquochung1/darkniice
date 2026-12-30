// Cảnh nền cho quỷ sừng nai: đá nhọn và cây khô trồi lên từ mặt nước đen, sương trắng phủ chân.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { PAPER } from './domain.js';
import { clamp, damp, TAU } from '../core/util.js';

// [ngang, trước, cao, bán kính, nghiêng ngang] quanh tâm vực, trước là hướng cô bé nhìn: cô đứng ở -5, quỷ ở -15, ống kính quanh 0
const ROCKS = [[-2.7, -3.3, .42, .26, -.30], [-3.6, -4.1, .95, .40, .28], [-4.8, -4.8, 1.40, .52, -.34], [2.9, -3.2, .38, .25, .30], [3.7, -4.0, .85, .38, -.30], [5.0, -4.7, 1.55, .54, .36], [-6.2, -5.4, 2.9, 1.05, .30], [-7.6, -6.2, 4.3, 1.25, -.35], [6.6, -6.0, 3.3, 1.10, -.28], [8.3, -6.8, 4.9, 1.35, .40],
  [-10.6, -9.5, 5.4, 1.8, -.3], [-13, -10.5, 3.8, 1.7, .4], [11.4, -10, 6.2, 1.9, .35], [14.2, -11, 4.2, 1.8, -.3], [-5.2, -10.5, 2.0, 1.1, .3], [5.6, -11, 2.4, 1.2, -.3], [-18, -15, 7.2, 2.6, .3], [19, -15.5, 8, 2.7, -.35], [-24, -20, 9, 3.2, -.2], [25, -21, 10, 3.4, .25], [-10, -21, 5, 2.6, .3], [10.5, -22, 5.6, 2.8, -.3], [-31, -12, 9, 3.4, .3], [32, -12, 8.4, 3.2, -.3], [-15, -5.5, 5.2, 1.9, -.4], [16, -5.5, 5.8, 2.0, .4]];
const TREES = [[-5.2, -3.9, 2.9, -.25], [5.9, -4.6, 3.3, .30], [-8.9, -7.8, 4.4, .25], [9.8, -8.4, 4.8, -.30], [-3.2, -3.7, 1.05, .35], [3.4, -3.6, 1.25, -.35], [-15.4, -11.5, 6.0, -.2], [16.6, -12.5, 6.6, .2]];

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function build() {
  const R = mulberry(77), P = [], B = [], r = (a, b) => a + R() * (b - a), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const tri = (p, q, s, base) => { for (const v of [p, q, s]) { P.push(v.x, v.y, v.z); B.push(base[0], base[1], base[2]); } };
  /** Gai đá: đáy đa giác, thân vát từng khúc, mũi nhọn lệch hẳn một bên. */
  const spike = (x, z, h, rad, lean, delay) => {
    const n = 5 + Math.floor(r(0, 3)), m = 5, off = r(0, TAU), J = Array.from({ length: n }, () => r(.72, 1.28)), rows = [], lz = r(-.18, .18);
    for (let i = 0; i <= m; i++) { const t = i / m, w = i === m ? 0 : rad * (1 - t) ** 1.12 * r(.80, 1.14), cx = x + lean * h * .55 * t ** 1.6 + (i && i < m ? r(-.06, .06) * rad : 0), cz = z + lz * h * t; rows.push(Array.from({ length: n }, (_, j) => { const g = off + j / n * TAU; return new THREE.Vector3(cx + Math.cos(g) * w * J[j] * (i ? r(.86, 1.14) : 1), h * t * (i && i < m ? r(.94, 1.06) : 1) - (i ? 0 : .25), cz + Math.sin(g) * w * J[j]); })); }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; tri(rows[i][j], rows[i + 1][j], rows[i][k], [x, z, delay]); if (i < m - 1) tri(rows[i][k], rows[i + 1][j], rows[i + 1][k], [x, z, delay]); }
  };
  ROCKS.forEach(([x, z, h, rad, lean]) => { const d = r(0, .35); spike(x, z, h, rad, lean, d); for (let i = 0, n = 3 + Math.floor(r(0, 3)); i < n; i++) { const g = r(0, TAU), q = rad * r(.75, 1.35); spike(x + Math.cos(g) * q, z + Math.sin(g) * q * .8, h * r(.18, .55), rad * r(.30, .55), r(-.5, .5), d + r(0, .2)); } });
  /** Cây khô: cành vặn vẹo chia nhánh dần. */
  const limb = (p, dir, len, rad, depth, base) => {
    const seg = depth > 2 ? 4 : 3; let q = p.clone(), d = dir.clone(), w = rad; const ring = (o, dd, ww) => { a.set(0, 1, 0); if (Math.abs(dd.y) > .9) a.set(1, 0, 0); b.crossVectors(dd, a).normalize(); c.crossVectors(dd, b); return [0, 1, 2].map((i) => { const g = i / 3 * TAU; return o.clone().addScaledVector(b, Math.cos(g) * ww).addScaledVector(c, Math.sin(g) * ww); }); };
    let last = ring(q, d, w); for (let i = 0; i < seg; i++) { d.x += r(-.32, .32); d.y += r(-.12, .20); d.z += r(-.26, .26); d.normalize(); q = q.clone().addScaledVector(d, len / seg); w = Math.max(rad * (1 - (i + 1) / seg * .46), .004); if (depth === 0 && i === seg - 1) w = .001; const next = ring(q, d, w); for (let j = 0; j < 3; j++) { const k = (j + 1) % 3; tri(last[j], next[j], last[k], base); tri(last[k], next[j], next[k], base); } last = next; if (depth > 0 && i >= (depth > 3 ? 1 : 0)) for (let m = 0, n = i === seg - 1 ? 2 : (R() < .62 ? 1 : 0); m < n; m++) { const e = d.clone(); e.x += r(-1.15, 1.15); e.y += r(-.35, .55); e.z += r(-.7, .7); limb(q, e.normalize(), len * r(.52, .78), w * r(.52, .74), depth - 1, base); } }
  };
  TREES.forEach(([x, z, h, lean]) => limb(new THREE.Vector3(x, -.1, z), new THREE.Vector3(lean, 1, r(-.1, .1)).normalize(), h * .46, h * .030, 4, [x, z, r(.25, .5)]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); g.computeVertexNormals(); return g;
}

const ROCK_FRAG = NOISE + PAPER + /* glsl */`varying vec3 vN, vW; void main(){
  vec3 N = normalize(vN); vec3 to = vW - cameraPosition; float dist = length(to); float up = dot(N, normalize(vec3(-.25, .85, .45))) + (vnoise(vW.xy * 3.1 + vW.z) - .5) * .5, w = fwidth(up) * .7 + .01;
  vec3 c = vec3(.026, .029, .036); c = mix(c, vec3(.066, .070, .080), smoothstep(.34 - w, .34 + w, up)); c = mix(c, vec3(.120, .126, .138), smoothstep(.72 - w, .72 + w, up));
  // càng xa, càng sát chân thì càng chìm vào sương
  float far = smoothstep(7., 40., dist) * .80, low = smoothstep(.25 + dist * .055, 0., vW.y) * smoothstep(5., 13., dist) * .80; c = mix(c, paper0(normalize(vec3(to.x, 0., to.z))) * .92, max(far, low)); gl_FragColor = vec4(c, 1.); }`;
const MIST_FRAG = NOISE + PAPER + /* glsl */`varying vec2 vQ; varying vec3 vW; uniform float uTime, uK, uSeed; uniform vec2 uSize; void main(){
  vec2 p = vec2(vQ.x * uSize.x, vQ.y * uSize.y); float t = uTime * .12; vec2 w = vec2(fbm(p * .16 + vec2(uSeed - t, t)), fbm(p * .16 + vec2(uSeed + 7. + t, -t))) - .5; float n = fbm(p * vec2(.20, .34) + w * 2.4 + vec2(uSeed + t * 2., 0.));
  float y = vQ.y + (n - .5) * .85, a = smoothstep(.86, .06, y) * smoothstep(1., .82, abs(vQ.x * 2. - 1.)) * uK; if (a < .006) discard; vec3 d = normalize(vW - cameraPosition); d.y *= .3; gl_FragColor = vec4(paper0(normalize(d)) * .97, a * .96); }`;

export class Crags {
  constructor(scene, domain) {
    const u = { uGlowD: { value: domain.glowD }, uMood: domain.mood }; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.k = 0; this.kTo = 0;
    this.rise = { value: 0 }; this.rocks = new THREE.Mesh(build(), new FxMaterial({ raw: true, side: THREE.DoubleSide, uniforms: { ...u, uRise: this.rise }, vertexShader: `attribute vec3 aB; uniform float uRise; varying vec3 vN, vW; void main(){ float s = clamp((uRise - aB.z) / .5, 0., 1.); s = 1. - pow(1. - s, 3.); vec3 p = position; p.xz = aB.xy + (p.xz - aB.xy) * mix(.55, 1., s); p.y = p.y * s - (1. - s) * .3; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: ROCK_FRAG })); this.rocks.frustumCulled = false;
    // ba dải sương: trước thân quỷ, giữa các mỏm đá, sau lưng cô bé
    this.mk = { value: 0 }; this.mists = [[-10.9, 62, 7.6, 1], [-8.2, 54, 3.4, .85], [-6.0, 44, 1.5, .70]].map(([z, w, h, k], i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2 - .05, 0), new FxMaterial({ raw: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uTime: shared.uTime, uK: { value: 0 }, uSeed: { value: i * 13.7 }, uSize: { value: new THREE.Vector2(w, h) } }, vertexShader: `varying vec2 vQ; varying vec3 vW; void main(){ vQ = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: MIST_FRAG })); m.position.z = z; m.userData.k = k; m.frustumCulled = false; m.renderOrder = 4; return m; });
    this.root.add(this.rocks, ...this.mists);
  }
  /** yaw: hướng cô bé nhìn. */
  show(yaw) { this.root.rotation.set(0, yaw, 0); this.root.visible = true; this.rise.value = 0; this.k = 0; this.kTo = 1; }
  hide() { this.root.visible = false; this.kTo = this.k = 0; }
  update(dt) { if (!this.root.visible) return; this.rise.value = Math.min(1, this.rise.value + dt * .95); this.k = damp(this.k, this.kTo, 2.4, dt); for (const m of this.mists) m.material.uniforms.uK.value = this.k * m.userData.k; }
}
