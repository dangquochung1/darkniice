// Vực tối của chiêu O: mực loang trên sân rồi dâng kín trời, trăm con mắt nét mực mở ra cùng lúc, cột sáng ghim mục tiêu.
// Vỏ vực vẽ đè lên sân đền và xóa luôn độ sâu của nó, nên nhân vật vẽ sau vẫn nguyên vẹn; khi mực kín thì ẩn hẳn sân đền cho nhẹ máy.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { clamp, damp, rand, TAU } from '../core/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EYES = 176, B_MAX = 12, SHAFT_DIR = V(.50, 1, -.30).normalize();

/** Màu nền giấy theo hướng nhìn: quầng sáng ở uGlowD, sẫm dần ra xa. uMood: tối bốn góc, quầng sáng thu lại sau lưng quỷ sừng nai. */
export const PAPER = /* glsl */`uniform vec3 uGlowD; uniform float uMood; vec3 paper0(vec3 d){ float k = clamp(dot(d, uGlowD), -1., 1.), g = pow(k * .5 + .5, 3.2); vec3 c = mix(vec3(.27, .285, .30), vec3(.95, .955, .96), clamp(g * 1.18 + .04, 0., 1.)); return c * mix(1., .30 + .70 * smoothstep(1.22, .16, acos(k)), uMood); }
`;

// ---- vỏ: mực dâng từ chân trời lên đỉnh, mép rỏ giọt
const SHELL = NOISE + PAPER + /* glsl */`
varying vec3 vD; uniform float uTime, uLevel, uSeed, uPale;
vec3 paper(vec3 d, float n){
  float k = dot(d, uGlowD), g = pow(clamp(k * .5 + .5, 0., 1.), 3.2); vec3 c = paper0(d) * mix(1., .74, smoothstep(.46, .54, n) * (1. - g * .55));
  // những vòng dây khổng lồ mờ trong sương
  if (uMood > .01 && k > .1) { vec3 r1 = normalize(cross(vec3(0., 1., 0.), uGlowD)), u1 = cross(uGlowD, r1); vec2 q = vec2(dot(d, r1), dot(d, u1)) / k; float a = fwidth(q.x) + .002, m = 0.;
    vec4 C[6]; C[0] = vec4(-.55, .95, .82, .013); C[1] = vec4(.62, 1.02, .74, .010); C[2] = vec4(.05, 1.35, 1.12, .016); C[3] = vec4(-1.10, .30, .60, .010); C[4] = vec4(1.22, .22, .70, .013); C[5] = vec4(.20, -.10, .92, .008);
    for (int i = 0; i < 6; i++) m = max(m, smoothstep(C[i].w + a, C[i].w - a, abs(length((q - C[i].xy) * vec2(1., 1.18)) - C[i].z))); m = max(m, smoothstep(.030 + a, .030 - a, abs(q.x * .93 + q.y * .30 - .16)) * step(.05, q.y)); c *= 1. - .14 * m * uMood; }
  return c; }
void main(){
  vec3 d = normalize(vD); float el = asin(clamp(d.y, -1., 1.)) / 1.5708, az = atan(d.x, d.z); vec2 e = vec2(sin(az), cos(az));
  float n = fbm(e * 3.1 + uSeed) * .30 + fbm(e * 11. + vec2(uSeed, uTime * .25)) * .12, drip = pow(vnoise(e * 23. + uSeed), 3.) * .20, lv = uLevel * 1.42 - .30 + n + drip * (1. - uLevel); float s = lv - el, aa = fwidth(s) + 1e-4; if (s < -aa || el < -.10) discard;
  vec3 c = vec3(.014, .018, .030); float w = fbm(vec2(az * 2.2, el * 5.) + fbm(d.xy * 3. + uTime * .03) * 1.7); c += vec3(.018, .028, .050) * smoothstep(.52, .56, w); c += vec3(.62, .84, .95) * smoothstep(.022, .004, abs(s - .010)) * step(uLevel, .985);
  if (uPale > .002) { float n = fbm(vec2(az * 1.7, el * 3.4 - uTime * .05) + fbm(d.xz * 2.3 + uTime * .06) * 1.7); c = mix(c, paper(d, n), uPale); }
  gl_FragColor = vec4(c, 1.); }`;

// ---- mặt nước đen: loang ra từ chân cô bé, gợn sóng là nét cọ trắng đứt quãng
const FLOOR = NOISE + PAPER + /* glsl */`
varying vec2 vW; uniform float uTime, uR, uSpotK, uSpotR, uSeed, uPale; uniform vec2 uO, uHero; uniform vec3 uSpot, uB[12];
float ripples(vec2 h, float k, float sp, float thr, float sd){ float r = length(h), w = r * k - uTime * sp, id = floor(w), l = abs(fract(w) - .5), fw = fwidth(r) * k, a = atan(h.y, h.x), on = smoothstep(thr, thr + .06, vnoise(vec2(a * (1.4 + min(r, 8.) * .55) + id * 5.7, id * 3.1 + sd))); return smoothstep(.070 + fw, .070 - fw, l + .03 * sin(a * 9. + id)) * on * smoothstep(.55, .18, fw); }
void main(){
  vec2 q = vW - uO; float r0 = length(q), a0 = atan(q.y, q.x); vec2 e = vec2(cos(a0), sin(a0)); float R = uR * (1. + (fbm(e * 2.6 + uSeed) - .5) * .42) - .25, s = R - r0, aa = fwidth(r0) + .002; if (s < -aa) discard;
  vec3 c = vec3(.012, .016, .027); c += vec3(.016, .028, .048) * smoothstep(.56, .60, fbm(vW * vec2(.55, 1.3) + uTime * .05)); c += vec3(.62, .84, .95) * smoothstep(.07, .01, abs(s - .06)) * step(uR, 40.);
  vec2 h = vW - uHero; float rh = length(h); c += vec3(.74, .84, .90) * ripples(h, 1.9, .75, .55, 1.) * smoothstep(4.2, .5, rh) * .75;
  // vệt gợn xa: nét ngang thưa
  float far = ripples(vW - uO, .52, .10, .72, 7.) * smoothstep(3., 6., r0) * smoothstep(30., 12., r0); c += vec3(.60, .70, .78) * far * .6;
  for (int i = 0; i < 12; i++) if (uB[i].z > .02) { vec2 p = vW - uB[i].xy; float r = length(p) / uB[i].z; if (r < 1.7) { float fw = fwidth(r), a = atan(p.y, p.x), w = r * 3.2 - uTime * .9 + float(i), l = abs(fract(w) - .5); c = mix(c, vec3(.012, .016, .027), smoothstep(1.05, .9, r)); c += vec3(.74, .85, .92) * smoothstep(.075 + fw * 3.2, .075 - fw * 3.2, l) * step(.44, vnoise(vec2(a * 2.2 + floor(w) * 4.1, float(i) * 3.7))) * smoothstep(1.7, 1.1, r) * smoothstep(.72, .86, r); } }
  if (uSpotK > .01) { vec2 p = vW - uSpot.xy; float r = length(p), edge = uSpotR + (vnoise(vec2(atan(p.y, p.x) * 5., 3.)) - .5) * .34; float in_ = smoothstep(edge + .06, edge - .06, r), hy = vW.y * 5.2 + (vnoise(vW * vec2(1.3, 3.)) - .5) * 1.5, fw = min(fwidth(hy), .5), hatch = smoothstep(.30 + fw, .30 - fw, abs(fract(hy) - .5)); c += uSpotK * in_ * mix(vec3(.17, .21, .25), vec3(.74, .82, .87), hatch) * mix(1., .62, smoothstep(0., uSpotR, r)); c += uSpotK * vec3(.86, .93, .97) * ripples(p, 2.3, .9, .40, 3.) * smoothstep(uSpotR * 2.6, uSpotR * .85, r) * smoothstep(uSpotR * .75, uSpotR * 1.02, r); }
  if (uPale > .002) { float ln = max(0., dot(c, vec3(.333)) - .05); vec3 d = normalize(vec3(vW.x, 0., vW.y) - cameraPosition); float n = fbm(vW * .22 + uTime * .06), dist = length(vW - cameraPosition.xz); vec3 pc = paper0(d) * mix(.80, .97, smoothstep(4., 30., dist)) * mix(1., .80, smoothstep(.48, .54, n) * smoothstep(26., 6., dist)); c = mix(c, pc - ln * .62, uPale); }
  gl_FragColor = vec4(c, 1.); }`;

// ---- miệng: vành trăng khuyết đầy răng cưa đan nhau, dài ngắn khác nhau
const MOUTH_VERT = /* glsl */`
attribute vec4 aA, aB; attribute vec2 aC; uniform float uTime, uT, uShut, uEnd, uMirror; varying vec2 vP; varying vec4 vS; varying float vK;
void main(){ vec3 c = aA.xyz; c.y *= uMirror; vec4 mv = viewMatrix * vec4(c, 1.); float s = sin(aB.x * uMirror), k = cos(aB.x); vP = position.xy; vP.y *= uMirror; mv.xy += mat2(k, s, -s, k) * vec2(position.x * aA.w, position.y * aA.w * aC.x); float o = uT - aB.z, op = smoothstep(0., .28, o) * (1. - uShut) * (1. - smoothstep(aB.w * .7, aB.w * .7 + .12, uEnd)); vS = vec4(op, aB.y, smoothstep(2.2, 5., -mv.z), aC.y); vK = 1. / aC.x; gl_Position = projectionMatrix * mv; }`;
const MOUTH_FRAG = NOISE + /* glsl */`
varying vec2 vP; varying vec4 vS; varying float vK; uniform float uTime, uMirror; void main(){
  float o = vS.x, sd = vS.y; if (o < .01) discard; vec2 p = vP; if (uMirror < 0.) p.x += sin(p.y * 7. + uTime * 2. + sd * 20.) * .02; float x = p.x, x2 = 1. - x * x; if (x2 <= 0.) discard; float yc = vS.w * (x * x - .42), H = pow(x2, .60) * .60 * mix(.12, 1., o), v = (p.y - yc) / max(H, .001), aa = fwidth(p.y) / max(H, .02) * 1.1; float A = smoothstep(1. + aa, 1. - aa, abs(v)); if (A < .01) discard;
  float N = floor(vK * 2.6 + 4.), q = x * N * .5 + sd * 3., id = floor(q), jt = fract(sin(id * 91.7 + sd * 40.) * 43758.5), t = 1. - abs(fract(q) - .5) * 2., ch = .16 + .30 * pow(.5 + .5 * sin(uTime * (5. + sd * 5.) + sd * 50.), 2.); float fx = fwidth(q) * 2.2;
  float bu = mix(.97, -.12 - .28 * jt + ch, pow(t, .85)), bl = -mix(.97, -.12 - .28 * fract(jt * 7.) + ch, pow(1. - t, .85)); float w = aa + fx * .6, up = smoothstep(bu - w, bu + w, v), lo = smoothstep(bl + w, bl - w, v), tt = max(up, lo);
  vec3 paper = vec3(.935, .955, .965), ink = vec3(.014, .018, .030), c = mix(ink, paper, tt); float gum = smoothstep(.55, .98, abs(v)), hx = abs(fract(x * N * 2.3 + v * 1.5) - .5); c = mix(c, ink, gum * smoothstep(.20, .12, hx) * .75 * tt * smoothstep(.5, .15, fwidth(x * N * 2.3))); c = mix(c, paper, smoothstep(1. - .10 - aa, 1. - .02, abs(v)) * .85); gl_FragColor = vec4(c, A * vS.z * (uMirror < 0. ? .30 : 1.)); }`;

// ---- mắt nét mực: lòng trắng mép xơ, tròng đen chấm mực, một khóe nhọn
const EYE_VERT = /* glsl */`
attribute vec4 aA, aB; uniform float uTime, uT, uShut, uEnd, uMirror; uniform vec3 uLook; varying vec2 vP, vLook; varying vec4 vS;
void main(){
  vec3 c = aA.xyz; c.y *= uMirror; vec4 mv = viewMatrix * vec4(c, 1.); vec3 t = (viewMatrix * vec4(uLook.x, uLook.y * uMirror, uLook.z, 1.)).xyz; vec3 l = normalize(t - mv.xyz); float sd = aB.y; l.xy += .10 * vec2(sin(uTime * .8 + sd * 40.), cos(uTime * .6 + sd * 23.)); vLook = clamp(l.xy, -1., 1.); vLook.y *= uMirror;
  float s = sin(aB.x * uMirror), k = cos(aB.x); vP = position.xy; vec2 q = mat2(k, s, -s, k) * vec2(position.x, position.y) * aA.w; mv.xy += q; vLook = mat2(k, -s, s, k) * vLook;
  float o = uT - aB.z, op = smoothstep(0., .20, o) * (1. + .22 * exp(-max(o, 0.) * 7.) * step(0., o)), ph = fract(uTime * (.10 + .07 * fract(sd * 7.)) + sd), bl = smoothstep(0., .012, ph) * (1. - smoothstep(.020, .036, ph)); op *= 1. - max(bl, uShut); op *= 1. - smoothstep(aB.w * .7, aB.w * .7 + .12, uEnd); vS = vec4(op, sd, smoothstep(2.2, 5., -mv.z), sign(fract(sd * 13.) - .5)); gl_Position = projectionMatrix * mv; }`;
const EYE_FRAG = NOISE + /* glsl */`
varying vec2 vP, vLook; varying vec4 vS; uniform float uMirror, uTime, uGlow;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  float o = vS.x, sd = vS.y; if (o < .004) discard; vec2 p = vP; p.x *= vS.w; if (uMirror < 0.) p.x += sin(p.y * 9. + uTime * 2.1 + sd * 20.) * .05; float x = p.x, x2 = clamp(1. - x * x, 0., 1.), ex = mix(.52, 1.15, smoothstep(-.7, 1., x)), base = pow(x2, ex);
  float rag = (vnoise(vec2(x * 13. + sd * 90., step(0., p.y) * 7. + sd * 31.)) - .5) * .13 * (.35 + .65 * o), yu = base * (.64 + .05 * sin(sd * 50.)) * o + rag * base, yl = base * .52 * mix(.12, 1., o) + rag * .6 * base; float y = p.y + .06 * x * (1. - x), d = max(y - yu, -y - yl), aa = fwidth(p.y) * 1.1 + .001; float A = smoothstep(aa, -aa, d) * step(abs(x), 1.); if (A < .01) discard;
  vec3 paper = vec3(.935, .958, .972), ink = vec3(.014, .018, .030); float px = fwidth(p.x);
  // chấm mực quanh mép và khóe mắt
  vec2 g = p * 15.; vec2 gi = floor(g); float sh = smoothstep(.17, .02, -d) * .85 + smoothstep(.62, 1., abs(x)) * .55; float dn = step(h2(gi + sd * 9.), sh) * smoothstep(.40, .30, length(fract(g) - .5)), t1 = smoothstep(.28, .60, px * 15.); vec3 c = mix(paper, ink, mix(dn, sh * .42, t1));
  // tròng: vành đen chấm bi, lòng sáng, con ngươi vạch dọc
  vec2 ip = p - vec2(vLook.x * vS.w * .34, vLook.y * .17 - .01); float ri = .40, r = length(ip) / ri; if (r < 1.12) {
    vec2 q = ip * 21. / 1.; vec2 qi = floor(q); float jr = h2(qi + sd * 3.), dens = mix(.30, .93, smoothstep(.24, .52, r)) * smoothstep(1.10, .94, r), dot_ = step(jr, dens) * smoothstep(.56, .42, length(fract(q) - .5 - (vec2(h2(qi + 5.), h2(qi + 9.)) - .5) * .22)), t2 = smoothstep(.26, .58, px * 21.); float tone = mix(dot_, dens * .82, t2); float ring = smoothstep(.10 + aa, .05, abs(r - .93)) * .85; float slit = smoothstep(.34, .22, abs(ip.x) / ri * 1.5 + abs(ip.y) / ri * .55) ; tone = max(tone, max(ring, slit)); float hi = smoothstep(.17, .13, length(ip / ri - vec2(-.26 * vS.w, .34))); tone *= 1. - hi; c = mix(c, ink, tone); }
  c = mix(c, ink, smoothstep(.030 + aa, .012, abs(y - yu + .045)) * .55 * step(.06, base)); c *= 1. + uGlow;
  gl_FragColor = vec4(c, A * vS.z * (uMirror < 0. ? .34 : 1.)); }`;

const SHAFT = NOISE + /* glsl */`
varying vec3 vN, vV, vW; varying float vH; uniform float uTime, uK; void main(){ float f = abs(dot(normalize(vN), normalize(vV))), body = smoothstep(.05, .55, f); float hy = vW.y * 4.6 + vnoise(vW.xz * 1.4 + vW.y) * .9 - uTime * .25, fw = min(fwidth(hy), .5), hatch = smoothstep(.30 + fw, .30 - fw, abs(fract(hy) - .5)); float a = body * mix(.10, .34, mix(hatch, .5, smoothstep(.2, .5, fw))) * uK * smoothstep(1., .55, vH) * smoothstep(0., .02, vH); if (a < .004) discard; gl_FragColor = vec4(vec3(.82, .89, .94), a); }`;

export class Domain {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.on = false; this.k = 0; this.level = 0; this.R = 0; this.t = 0; this.eyeT = -9; this.shut = 0; this.shutTo = 0; this.endT = -9; this.spotK = 0; this.spotTo = 0; this.look = V(0, 1, 0); this.lookTo = null; this.full = false; this.pale = { value: 0 }; this.paleTo = 0; this.paleK = 6; this.mood = { value: 0 }; this.moodTo = 0; this.glowD = V(0, .25, -1).normalize(); this.mouthT = -9; this.speed = 1;
    // sân đền vẽ trước tiên để vỏ vực vẽ đè lên được
    world.root.traverse((o) => { if (o.isMesh && !o.material.transparent) o.renderOrder = Math.min(o.renderOrder, -5); });
    const T = shared.uTime, add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.visible = false; scene.add(o); return o; };
    this.shell = add(new THREE.SphereGeometry(1, 64, 40), new FxMaterial({ raw: true, side: THREE.BackSide, depthFunc: THREE.AlwaysDepth, uniforms: { uTime: T, uLevel: { value: 0 }, uSeed: { value: 0 }, uPale: this.pale, uMood: this.mood, uGlowD: { value: this.glowD } }, vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww * vec4(1., 1., .99999, 1.); }`, fragmentShader: SHELL }), -2);
    const fg = new THREE.CircleGeometry(1, 96); fg.rotateX(-Math.PI / 2); this.floor = add(fg, new FxMaterial({ raw: true, uniforms: { uTime: T, uR: { value: 0 }, uO: { value: new THREE.Vector2() }, uHero: { value: new THREE.Vector2() }, uSpot: { value: V() }, uSpotK: { value: 0 }, uSpotR: { value: 3 }, uSeed: { value: 0 }, uPale: this.pale, uMood: this.mood, uGlowD: { value: this.glowD }, uB: { value: this.bases = Array.from({ length: B_MAX }, () => V()) } }, vertexShader: `varying vec2 vW; uniform vec2 uO; uniform float uR; void main(){ vec2 p = uO + position.xz * (uR * 1.35 + 1.); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .022, p.y, 1.); }`, fragmentShader: FLOOR }), -1);
    // mắt: rải đều quanh trời, to nhỏ xen nhau, không đè lên nhau
    const A = new Float32Array(EYES * 4), B = new Float32Array(EYES * 4), P = [], M = [], MC = []; for (let n = 0, tries = 0; n < 26 && tries < 4000; tries++) { const az = rand(TAU), el = Math.asin(rand(.10, .72)), w = n < 5 ? rand(.30, .46) : n < 13 ? rand(.13, .21) : rand(.055, .10), til = rand(-.38, .38), up = V(0, 1, 0), d = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), rt = V().crossVectors(up, d).normalize(), u2 = V().crossVectors(d, rt), ax = rt.multiplyScalar(-Math.cos(til)).addScaledVector(u2, Math.sin(til)), C = []; for (let i = -2; i <= 2; i++) C.push({ d: d.clone().addScaledVector(ax, i / 2.4 * w).normalize(), s: w * .30 }); if (C.some((c) => c.d.y < .03 || MC.some((q) => q.d.angleTo(c.d) < (q.s + c.s) * 1.25))) continue; MC.push(...C); M.push({ d, w, til }); n++; } P.push(...MC);
    for (let n = 0, tries = 0; n < EYES && tries < 14000; tries++) { const az = rand(TAU), el = Math.asin(Math.min(.98, rand() ** 2.1 * .95 + .05)), big = n < 20 ? rand(.080, .128) : n < 78 ? rand(.042, .070) : rand(.018, .036), d = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); if (P.some((q) => q.d.angleTo(d) < (q.s + big) * 1.06)) continue; if (Math.sin(el) < big * .55) continue; P.push({ d, s: big }); const R = rand(21, 30); A.set([d.x * R, d.y * R, d.z * R, big * R], n * 4); B.set([rand(-.42, .42) + (Math.random() < .5 ? 0 : .1), Math.random(), rand(0, .22), Math.random()], n * 4); this.n = ++n; }
    const mA = new Float32Array(M.length * 4), mB = new Float32Array(M.length * 4), mC = new Float32Array(M.length * 2); M.forEach((m, i) => { const R = rand(20, 27); mA.set([m.d.x * R, m.d.y * R, m.d.z * R, m.w * R], i * 4); mB.set([m.til, Math.random(), rand(.10, .55), Math.random()], i * 4); mC.set([m.w > .28 ? rand(.17, .24) : m.w > .12 ? rand(.30, .42) : rand(.42, .62), rand(.25, .85) * (Math.random() < .82 ? 1 : -1)], i * 2); });
    const eyeGeo = () => { const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(2.08, 1.5); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = this.n; return g; }; const u = this.eu = { uTime: T, uT: { value: -9 }, uShut: { value: 0 }, uEnd: { value: 0 }, uLook: { value: this.look }, uGlow: { value: 0 } };
    this.eyes = add(eyeGeo(), new FxMaterial({ raw: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uMirror: { value: 1 } }, vertexShader: EYE_VERT, fragmentShader: EYE_FRAG }), 1); this.mirror = add(this.eyes.geometry, new FxMaterial({ raw: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uMirror: { value: -1 } }, vertexShader: EYE_VERT, fragmentShader: EYE_FRAG }), 0);
    const mg = new THREE.InstancedBufferGeometry(), mb = new THREE.PlaneGeometry(2, 3.2); mg.index = mb.index; mg.setAttribute('position', mb.attributes.position); mg.setAttribute('aA', new THREE.InstancedBufferAttribute(mA, 4)); mg.setAttribute('aB', new THREE.InstancedBufferAttribute(mB, 4)); mg.setAttribute('aC', new THREE.InstancedBufferAttribute(mC, 2)); mg.instanceCount = M.length; this.mu = { uTime: T, uT: { value: -9 }, uShut: u.uShut, uEnd: u.uEnd }; const mm = (k) => new FxMaterial({ raw: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.mu, uMirror: { value: k } }, vertexShader: MOUTH_VERT, fragmentShader: MOUTH_FRAG }); this.mouths = add(mg, mm(1), 1); this.mouthsM = add(mg, mm(-1), 0);
    const sg = new THREE.CylinderGeometry(1.75, 1, 1, 48, 1, true); sg.translate(0, .5, 0); this.shaft = add(sg, new FxMaterial({ raw: true, transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { uTime: T, uK: { value: 0 } }, vertexShader: `varying vec3 vN, vV, vW; varying float vH; void main(){ vH = position.y; vN = normalMatrix * normal; vec4 w = modelMatrix * vec4(position, 1.), mv = viewMatrix * w; vW = w.xyz; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`, fragmentShader: SHAFT }), 4); this.shaft.quaternion.setFromUnitVectors(V(0, 1, 0), SHAFT_DIR);
  }
  /** Vực còn đang phủ: con quái đã tan vào đó nên chưa hiện lại. */
  get dark() { return this.on && !this.closing; }
  /** Mực bắt đầu loang từ điểm p. */
  open(p, o = {}) { this.on = true; this.speed = o.speed ?? 1; this.pale.value = this.paleTo = 0; this.mood.value = this.moodTo = 0; this.mouthT = -9; this.lookTo = null; this.closing = false; this.t = 0; this.eyeT = -9; this.shut = this.shutTo = 0; this.endT = -9; this.spotTo = 0; this.level = 0; this.R = 0; this.full = false; this.floor.material.uniforms.uO.value.set(p.x, p.z); this.look.copy(p).setY(1); const s = rand(50); this.shell.material.uniforms.uSeed.value = this.floor.material.uniforms.uSeed.value = s; this.world.haze(false); this.bases.forEach((b) => b.set(0, 0, 0)); }
  /** Trăm mắt cùng mở; mouths: thêm những cái miệng răng cưa. */
  wake(mouths = false) { this.eyeT = 0; this.endT = -9; if (mouths) this.mouthT = 0; }
  /** Nhắm hết mà vực vẫn còn. */
  sleep() { this.eyeT = this.mouthT = -9; }
  /** Đổi nền: 0 đen đặc, 1 giấy sáng như tranh mực. dir: hướng quầng sáng. mood: tối bốn góc. */
  paper(k, dir, speed = 6, mood = 0) { this.paleTo = k; this.paleK = speed; this.moodTo = mood; if (speed > 30) this.mood.value = mood; if (dir) this.glowD.copy(dir).normalize(); }
  /** Cột sáng rọi xuống điểm p, bán kính r. */
  spot(p, r = 3) { this.spotTo = 1; this.spotP = p; this.spotR = r; }
  /** Khép vực: mắt nhắm dần từng con, mực rút xuống chân trời. */
  close() { if (!this.on || this.closing) return; this.closing = true; this.endT = 0; this.spotTo = 0; this.shutTo = 0; }
  /** Dọn ngay lập tức. */
  kill() { this.on = this.closing = false; this.level = this.R = 0; this._apply(); this.world.veil(false); this.world.haze(true); this.full = false; }
  update(dt, hero) {
    const w = this.world; if (!this.on) { if (this.k > .001) { this.k = damp(this.k, 0, 6, dt); w.voidK = shared.uVoid.value = this.k; if (this.k <= .001) w.voidK = shared.uVoid.value = shared.uPaper.value = 0; } return; } this.t += dt * this.speed; this.pale.value = damp(this.pale.value, this.paleTo, this.paleK, dt); this.mood.value = damp(this.mood.value, this.moodTo, this.paleK, dt); if (this.eyeT > -5) this.eyeT += dt; if (this.mouthT > -5) this.mouthT += dt; if (this.endT > -5) this.endT += dt; this.shut = damp(this.shut, this.shutTo, this.shutTo ? 34 : 22, dt); this.spotK = damp(this.spotK, this.spotTo, 7, dt);
    if (!this.closing) { this.R = this.t < 1.2 ? 46 * clamp(this.t / .62) ** 2.1 : 46; this.level = clamp((this.t - .34) / .62) ** 1.25; if (this.level >= 1 && !this.full) { this.full = true; w.veil(true); } }
    else if (this.endT > .55) { if (this.full) { this.full = false; w.veil(false); } const e = this.endT - .55; this.level = 1 - clamp(e / .60) ** 1.5; this.R = 46 * (1 - clamp((e - .42) / .55)) ** 1.8; if (e > 1.02) { this.kill(); return; } }
    this.k = damp(this.k, this.closing && this.endT > .6 ? 0 : clamp(this.t / .8), 9, dt); w.voidK = this.k; w.paleK = shared.uPaper.value = this.pale.value; shared.uVoid.value = this.k * (1 - this.pale.value); if (this.lookTo) this.look.lerp(this.lookTo, 1 - Math.exp(-6 * dt)); const f = this.floor.material.uniforms; f.uHero.value.set(hero.x, hero.z); if (this.spotP) { f.uSpot.value.set(this.spotP.x, this.spotP.z, 0); f.uSpotR.value = this.spotR; this.shaft.position.set(this.spotP.x, 0, this.spotP.z); this.shaft.scale.set(this.spotR, 34, this.spotR); } this._apply();
  }
  _apply() {
    const on = this.on, vis = on && this.eyeT > -5; this.shell.visible = on && this.level > 0; this.floor.visible = on && this.R > .05; this.eyes.visible = this.mirror.visible = vis; this.shaft.visible = on && this.spotK > .01; this.shell.material.uniforms.uLevel.value = this.level; const f = this.floor.material.uniforms; f.uR.value = this.R; f.uSpotK.value = this.spotK; this.shaft.material.uniforms.uK.value = this.spotK; const u = this.eu; const mv = on && this.mouthT > -5; this.mouths.visible = this.mouthsM.visible = mv; this.mu.uT.value = this.mouthT; u.uT.value = this.eyeT; u.uShut.value = this.shut; u.uEnd.value = Math.max(0, this.endT) / .5;
  }
}
