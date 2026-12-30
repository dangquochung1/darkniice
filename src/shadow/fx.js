// Hiệu ứng: cổng bóng tối, vết vuốt, sao va chạm, vương miện mực, tia nhìn, vệt quét tròn.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { damp, rand, TAU, clamp } from '../core/util.js';

const UP = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

class FxPool {
  constructor(scene, make) { this.scene = scene; this.make = make; this.list = []; }
  get() { let o = this.list.find((x) => !x.on); if (!o) { o = this.make(); o.mesh.frustumCulled = false; this.scene.add(o.mesh); this.list.push(o); } o.on = true; o.t = 0; o.mesh.visible = true; return o; }
  update(dt, f) { for (const o of this.list) if (o.on) { o.t += dt; if (f(o, dt)) { o.on = false; o.mesh.visible = false; } } }
}

export class Fx {
  constructor(scene, smoke, sparks) {
    this.scene = scene; this.smoke = smoke; this.sparks = sparks;
    const V = `varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
    // ---- cổng: vực bóng xoáy, mở trên mặt đất dưới bóng địch, trên tường hoặc giữa không trung
    const gateGeo = new THREE.PlaneGeometry(2, 2);
    this.gates = new FxPool(scene, () => { const mat = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uTime: shared.uTime, uOpen: { value: 0 }, uSeed: { value: rand(50) }, uEye: { value: 0 } }, vertexShader: V,
      fragmentShader: NOISE + /* glsl */`varying vec2 vUv; uniform float uTime, uOpen, uSeed, uEye; void main(){ vec2 p = vUv; float r = length(p), a = atan(p.y, p.x);
        float sw = a + r * 2.6 - uTime * 1.1; float n = fbm(vec2(cos(sw), sin(sw)) * 1.6 + r * 2.2 + uSeed); float n2 = fbm(vec2(cos(a), sin(a)) * 3.2 + vec2(uSeed, uTime * .5));
        float R = uOpen * (.66 + (n2 - .5) * .46 + pow(vnoise(vec2(a * 11. / 3.14159 * 3.14159, uSeed + uTime * .4)), 3.) * .16), ga = fwidth(r) + .003; float in_ = smoothstep(ga, -ga, r - R); if (uOpen < .01 || in_ < .004) discard;
        float nw = fwidth(n) + .01, fil = smoothstep(.60 - nw, .60 + nw, n) * smoothstep(.12, .8, r / max(R, .01)); float edge = smoothstep(.030 + ga, .030 - ga, abs(r - R + .05)) * step(.38, n2);
        vec3 c = vec3(.004,.008,.018) + vec3(.018,.044,.074) * fil + vec3(.30,.60,.80) * edge * .8; gl_FragColor = vec4(c, in_ * .97); }` }); const m = new THREE.Mesh(gateGeo, mat); m.renderOrder = 1; return { mesh: m, mat }; });
    // ---- vết vuốt: 4 đường lưỡi liềm song song
    this.claws = new FxPool(scene, () => { const mat = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uN: { value: 4 }, uSeed: { value: 0 } }, vertexShader: V,
      fragmentShader: NOISE + /* glsl */`varying vec2 vUv; uniform float uK, uN, uSeed; void main(){ float A = 0., E = 0.; vec2 p = vUv; for (float i = 0.; i < 5.; i++) { if (i >= uN) break; float o = (i - (uN - 1.) * .5) * .34; float len = 1. - abs(o) * .55; vec2 q = vec2(p.x / len, p.y - o - .34 * (1. - p.x * p.x) + .17 + (vnoise(vec2(p.x * 5., i * 9. + uSeed)) - .5) * .016);
          float head = smoothstep(-.02, .10, uK * 2.6 - (q.x + 1.) * .5 - i * .05), tail = smoothstep(.0, .5, 1.35 + (q.x + 1.) * .5 - uK * 2.35); float w = .085 * (1. - q.x * q.x) * head * tail; if (abs(q.x) < 1. && w > .0025) { float d = abs(q.y), aa = fwidth(q.y) + .002; A = max(A, smoothstep(w * .80 + aa, w * .80 - aa, d)); E = max(E, smoothstep(w * 1.25 + .006 + aa, w * 1.25 + .006 - aa, d) * step(.004, w)); } }
          float a = max(A, E * .9); if (a < .01) discard; vec3 c = mix(vec3(.50,.95,1.35) * 1.5, vec3(.004,.008,.02), A); gl_FragColor = vec4(c, a); }` }); const m = new THREE.Mesh(gateGeo, mat); m.renderOrder = 9; return { mesh: m, mat }; });
    // ---- ngôi sao va chạm kiểu anime
    this.stars = new FxPool(scene, () => { const mat = new FxMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { uK: { value: 0 }, uSeed: { value: 0 }, uDark: { value: 0 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vUv; uniform float uK, uSeed, uDark; void main(){
        float r = length(vUv), a = atan(vUv.y, vUv.x) / 6.28318, k = 1. - (1. - uK) * (1. - uK) * (1. - uK), aa = fwidth(r) * 1.3 + .002; float R = 0., R2 = 0.;
        for (float i = 0.; i < 2.; i++) { float n = i < .5 ? 11. : 23., q = a * n + uSeed * (i + 1.), id = mod(floor(q), n), h = fract(sin(id * 91.7 + uSeed * 7. + i * 3.) * 43758.5), f = abs(fract(q) - .5) * 2.; float L = mix(.30, 1., h * h) * (i < .5 ? 1. : .62), sp = L * pow(max(0., 1. - f * mix(1., 1.8, h)), 2.2); R = max(R, sp); }
        float out_ = max(.085 * (1. - uK), R * (.45 + .62 * k)), in_ = mix(-.2, 1.05, smoothstep(.35, 1., uK)); float A = smoothstep(aa, -aa, r - out_) * smoothstep(-aa, aa, r - in_ * .60), core = smoothstep(aa, -aa, r - out_ * .62);
        if (A < .01) discard; vec3 c = mix(mix(vec3(.40, .74, 1.0), vec3(.004, .009, .022), step(.5, uDark)), vec3(1.05, 1.28, 1.42), core); gl_FragColor = vec4(c, A); }` }); const m = new THREE.Mesh(gateGeo, mat); m.renderOrder = 10; return { mesh: m, mat }; });
    // ---- vương miện mực dựng đứng quanh điểm nện
    const crown = new THREE.CylinderGeometry(1, .78, 1, 40, 6, true); crown.translate(0, .5, 0);
    this.crowns = new FxPool(scene, () => { const mat = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uSeed: { value: 0 } }, vertexShader: NOISE + `varying vec2 vUv; uniform float uK, uSeed; void main(){ vUv = uv; vec3 p = position; float n = vnoise(vec2(uv.x * 18., uSeed)); p.y *= .35 + n * 1.1; p.xz *= 1. + p.y * .25; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vUv; uniform float uK, uSeed; void main(){ float n = fbm(vec2(vUv.x * 22., vUv.y * 2.2 - uK * 1.6 + uSeed)); float a = smoothstep(uK * .9 + vUv.y * .55 - .05, uK * .9 + vUv.y * .55 + .14, n + .12) * (1. - uK); if (a < .01) discard; vec3 c = mix(vec3(.006,.012,.026), vec3(.35,.65,.85), smoothstep(.62,.78,n) * .7); gl_FragColor = vec4(c, a * .95); }` }); const m = new THREE.Mesh(crown, mat); m.renderOrder = 5; return { mesh: m, mat }; });
    // ---- tia nhìn: dải luôn quay về camera, lõi sáng viền mực
    const bg = new THREE.PlaneGeometry(2, 1, 1, 24); bg.translate(0, .5, 0);
    this.beams = new FxPool(scene, () => { const mat = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uW: { value: .1 }, uK: { value: 0 }, uSeed: { value: rand(9) } }, vertexShader: NOISE + `varying vec2 vUv; uniform vec3 uA, uB; uniform float uW, uTime, uSeed; void main(){ float y = position.y; vec3 d = uB - uA, p = uA + d * y; vec3 s = normalize(cross(d, cameraPosition - p)); float w = uW * (.55 + .45 * smoothstep(0., .12, y)) * (1. + (vnoise(vec2(y * 7. - uTime * 9., uSeed)) - .5) * .7); p += s * position.x * w; p += s * (vnoise(vec2(y * 4. - uTime * 6., uSeed * 3.)) - .5) * .10 * sin(y * 3.14159); vUv = vec2(position.x, y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `varying vec2 vUv; uniform float uK; void main(){ float x = abs(vUv.x); float aa = fwidth(x) + .01, core = smoothstep(.38 + aa, .38 - aa, x), ink = smoothstep(.80 + aa, .80 - aa, x); vec3 c = mix(vec3(.004,.010,.022), vec3(.62,1.05,1.4) * 1.7, core); float a = ink * uK * smoothstep(0., .03, vUv.y); if (a < .01) discard; gl_FragColor = vec4(c, a); }` }); const m = new THREE.Mesh(bg, mat); m.renderOrder = 8; return { mesh: m, mat }; });
    // ---- vệt quét tròn: một nhát cọ chạy quanh người
    const rg = new THREE.RingGeometry(.25, 1, 96, 1); rg.rotateX(-Math.PI / 2);
    this.sweeps = new FxPool(scene, () => { const mat = new FxMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uSeed: { value: 0 }, uDir: { value: 1 }, uVoid: shared.uVoid }, vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vP; uniform float uK, uSeed, uDir, uVoid; void main(){ float r = length(vP), a = fract(atan(vP.y, vP.x) * uDir / 6.28318 + .5), head = uK * 1.75, tail = max(0., uK * 1.9 - .75), u = (a - tail) / max(head - tail, .01); if (a > head || a < tail) discard; float n = vnoise(vec2(a * 6. + uSeed, r * 26.)) * .6 + vnoise(vec2(a * 17. + uSeed, r * 60.)) * .4, w = sin(clamp(u, 0., 1.) * 3.14159) , mid = .74, th = .24 * pow(w, .6), d = abs(r - mid) / max(th, .001), aa = fwidth(d) + .01; float A = smoothstep(1. + aa, 1. - aa, d) * step(.30 + .35 * (1. - w) + .22 * d, n + .12); if (A < .01) discard; float ed = smoothstep(.78, .90, d) * step(mid, r); vec3 c = mix(vec3(.005, .009, .020), vec3(.60, .98, 1.25), max(ed, step(.80, n) * .8)); gl_FragColor = vec4(c, A); }` }); const m = new THREE.Mesh(rg, mat); m.renderOrder = 6; return { mesh: m, mat }; });
  }
  /** Mở một cổng bóng. normal: hướng mặt cổng. Trả về đối tượng có close(). */
  gate(pos, normal, r, o = {}) { const g = this.gates.get(); g.mesh.position.copy(pos); g.mesh.quaternion.setFromUnitVectors(_v.set(0, 0, 1), normal); g.r = r; g.ry = o.ry ?? 1; g.open = 0; g.to = 1; g.k = o.k ?? 9; g.follow = o.follow ?? null; g.life = o.life ?? 7; g.mat.uniforms.uSeed.value = rand(50); g.close = (k = 7) => { g.to = 0; g.k = k; }; return g; }
  claw(pos, quat, size, o = {}) { const c = this.claws.get(); c.mesh.position.copy(pos); c.mesh.quaternion.copy(quat); c.mesh.scale.set(size * (o.flip ? -1 : 1), size, size); c.dur = o.dur ?? .34; c.mat.uniforms.uSeed.value = rand(99); c.mat.uniforms.uN.value = o.n ?? 4; return c; }
  star(pos, size, o = {}) { const s = this.stars.get(); s.mesh.position.copy(pos); s.mesh.scale.setScalar(size); s.dur = o.dur ?? .26; s.mat.uniforms.uSeed.value = rand(99); s.mat.uniforms.uDark.value = o.dark ?? 0; return s; }
  sweep(pos, r, o = {}) { const s = this.sweeps.get(); s.mesh.position.copy(pos); s.mesh.rotation.set(o.tilt ?? 0, o.yaw ?? rand(TAU), 0, 'YXZ'); s.mesh.scale.setScalar(r / .74); s.dur = o.dur ?? .40; s.mat.uniforms.uSeed.value = rand(99); s.mat.uniforms.uDir.value = o.dir ?? 1; return s; }
  crown(pos, r, h, o = {}) { const c = this.crowns.get(); c.mesh.position.copy(pos); c.mesh.rotation.y = rand(TAU); c.r = r; c.h = h; c.dur = o.dur ?? .7; c.mat.uniforms.uSeed.value = rand(99); return c; }
  beam(w = .1) { const b = this.beams.get(); b.a = b.mat.uniforms.uA.value; b.b = b.mat.uniforms.uB.value; b.mat.uniforms.uW.value = w; b.k = 0; b.to = 1; b.end = () => { b.to = 0; }; return b; }
  /** Gói va chạm chung: sao + khói + tàn sáng. */
  hit(pos, power = 1, o = {}) { this.star(pos, .8 + power * .75, { dark: o.dark ?? (power > 1.2 ? .8 : .25), dur: .2 + power * .06 }); this.smoke.burst(pos, 5 + power * 7 | 0, { speed: 2.4 + power * 1.6, s0: .22, s1: .75 + power * .35, life: .6 }); this.sparks.burst(pos, 6 + power * 8 | 0, { speed: 4 + power * 2.5, s: .035, life: .42 }); }
  slam(pos, r, o = {}) { this.crown(pos, r, r * .75, { dur: .75 }); this.smoke.burst(_v.copy(pos).setY(pos.y + .1), 16 + r * 7 | 0, { speed: r * 3.4, vyk: .3, s0: .4, s1: 1.5, life: 1.0, r: r * .4, pale: .14 }); this.sparks.burst(pos, 18, { speed: 7, s: .045, life: .6 }); }
  update(dt) {
    this.gates.update(dt, (g) => { g.life -= dt; if (g.life <= 0 && g.to) g.close(); g.open = damp(g.open, g.to, g.k, dt); g.mat.uniforms.uOpen.value = g.open; if (g.follow) g.mesh.position.set(g.follow.x, g.mesh.position.y, g.follow.z); g.mesh.scale.set(g.r, g.r * g.ry, g.r); return g.to === 0 && g.open < .02; });
    this.claws.update(dt, (c) => { const k = c.t / c.dur; c.mat.uniforms.uK.value = Math.min(1, k); return k >= 1; });
    this.beams.update(dt, (b) => { b.k = damp(b.k, b.to, b.to ? 20 : 14, dt); b.mat.uniforms.uK.value = b.k; return b.to === 0 && b.k < .02; });
    this.sweeps.update(dt, (s) => { const k = s.t / s.dur; s.mat.uniforms.uK.value = Math.min(1, k); return k >= 1; });
    this.stars.update(dt, (s) => { const k = s.t / s.dur; s.mat.uniforms.uK.value = Math.min(1, k); return k >= 1; });
    this.crowns.update(dt, (c) => { const k = c.t / c.dur; const e = 1 - (1 - k) ** 3; c.mat.uniforms.uK.value = Math.min(1, k); c.mesh.scale.set(c.r * (.35 + e * .75), c.h * Math.sin(Math.min(1, k * 1.15 + .15) * Math.PI) ** .6 + .01, c.r * (.35 + e * .75)); return k >= 1; });
  }
}
