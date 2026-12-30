// Thực thể sau lưng cô bé: khối đen nhiều thùy, nhiều mắt, "răng" giọt sáng, viền tan thành sợi khói.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { shadowMaterial, shared } from './materials.js';
import { NOISE } from '../core/glsl.js';
import { smokeAtlas } from './particles.js';
import { damp, dampAngle, rand, lerp, clamp, noise1, TAU, wrapPi } from '../core/util.js';

// vị trí mắt đo từ tranh gốc: x, y, bán kính (đơn vị thân quái, nhìn chính diện)
const EYES = [[-1.07, .52, .150], [.36, .42, .200], [1.02, .56, .118], [.74, -.10, .172], [-.52, .86, .085], [-.95, -.28, .110], [.20, -.62, .095], [1.36, .10, .080]];
const BACK = [[.42, .46, .165], [-.55, .30, .140], [.05, -.22, .115], [-.92, .56, .110], [.92, .02, .130], [-.12, .86, .090], [.62, -.62, .085]];   // mắt mọc sau lưng để nhìn từ phía nào cũng bị nó nhìn lại
const DROPS = [[-.62, -.10, 2.35], [-.42, -.02, 1.75], [-.22, -.06, .95], [-.70, -.30, 3.05], [-.52, -.42, 3.9], [-.33, -.30, 5.4]];
const _mi = new THREE.Matrix4(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _n = new THREE.Vector3();

function strandMesh(geo, count) {
  // sợi khói mọc ra từ bề mặt thân, mềm và tan dần về ngọn
  const p = geo.attributes.position, nn = geo.attributes.normal, idx = geo.index.array, tri = idx.length / 3, cum = new Float32Array(tri); let s = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < tri; i++) { a.fromBufferAttribute(p, idx[i * 3]); b.fromBufferAttribute(p, idx[i * 3 + 1]); c.fromBufferAttribute(p, idx[i * 3 + 2]); s += b.sub(a).cross(c.sub(a)).length(); cum[i] = s; }
  const seg = 7, pos = [], ix = []; for (let i = 0; i <= seg; i++) { pos.push(-1, i / seg, 0, 1, i / seg, 0); if (i < seg) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const A = new Float32Array(count * 4), B = new Float32Array(count * 4);
  for (let k = 0; k < count; k++) { const r = Math.random() * s; let lo = 0, hi = tri - 1; while (lo < hi) { const m = (lo + hi) >> 1; cum[m] < r ? lo = m + 1 : hi = m; } const i = idx[lo * 3]; a.fromBufferAttribute(p, i); b.fromBufferAttribute(nn, i); A.set([a.x - b.x * .05, a.y - b.y * .05, a.z - b.z * .05, rand(.18, .62)], k * 4); B.set([b.x, b.y, b.z, Math.random()], k * 4); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = count;
  const m = new FxMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uAlpha: { value: 1 }, uGrow: { value: 1 }, uTail: { value: 0 }, uTether: { value: new THREE.Vector3() } },
    vertexShader: NOISE + /* glsl */`attribute vec4 aA, aB; uniform float uTime, uGrow, uTail; uniform vec3 uTether; varying float vT, vR, vE; void main(){ float t = position.y; vT = t; vR = aB.w; vec3 n = normalize(aB.xyz); float L = aA.w * uGrow * mix(1., .12, smoothstep(.12, .75, clamp((-.5 - aA.y) / 1.2, 0., 1.)) * step(.05, length(uTether))); float tl = clamp((-.5 - aA.y) / 1.2, 0., 1.) * uTail; vec3 R0 = aA.xyz; float tb = clamp((-.5 - aA.y) / 1.2, 0., 1.); R0.y += tl * .62; R0.xz *= 1. - tl * .30; R0 += uTether * pow(tb, 1.45); R0.y -= sin(tb * 3.14159) * .10 * length(uTether);
      vec3 sw = vec3(sin(uTime * .8 + aB.w * 40. + t * 3.), mix(.55, -1.1, smoothstep(.15, -.45, n.y)) + .4 * sin(uTime * .5 + aB.w * 17.), cos(uTime * .7 + aB.w * 23. + t * 2.5));
      vec3 c = R0 + n * L * t + sw * L * .55 * t * t; vec3 c2 = R0 + n * L * (t + .05) + sw * L * .55 * (t + .05) * (t + .05);
      vec3 nv = normalize(normalMatrix * n); vec4 m0 = modelViewMatrix * vec4(c, 1.); vE = smoothstep(.62, .22, abs(dot(nv, normalize(-m0.xyz)))); vec4 m1 = modelViewMatrix * vec4(c2, 1.); vec2 d = normalize(m1.xy - m0.xy + 1e-5); float w = (.012 + .040 * aB.w) * (1. - t) * length(modelMatrix[0].xyz); m0.xy += vec2(-d.y, d.x) * position.x * w; gl_Position = projectionMatrix * m0; }`,
    fragmentShader: /* glsl */`varying float vT, vR, vE; uniform float uAlpha; void main(){ float a = smoothstep(0., .25, 1. - vT) * .95 * uAlpha * smoothstep(.15, .5, vE); if (a < .01) discard; gl_FragColor = vec4(mix(vec3(.007,.013,.026), vec3(.10,.20,.28), vR * vR * vT * .8), a); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; return mesh;
}

/** Mây khói bám quanh viền thân: chỉ hiện ở mép nhìn nghiêng, nên thân có viền mềm như nét cọ mà không che mắt và răng. */
function cloudMesh(geo, count) {
  const p = geo.attributes.position, nn = geo.attributes.normal, base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); const A = new Float32Array(count * 4), B = new Float32Array(count * 4), P = [], a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let k = 0; k < count; k++) { let best = 0, bd = -1; for (let t = 0; t < 12; t++) { const i = (Math.random() * p.count) | 0; a.fromBufferAttribute(p, i); const d = P.reduce((m, q) => Math.min(m, q.distanceToSquared(a)), 1e9); if (d > bd) { bd = d; best = i; } } a.fromBufferAttribute(p, best); b.fromBufferAttribute(nn, best); P.push(a.clone()); A.set([a.x + b.x * .02, a.y + b.y * .02, a.z + b.z * .02, rand(.75, 1.35)], k * 4); B.set([b.x, b.y, b.z, Math.random()], k * 4); }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = count;
  const m = new FxMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uAlpha: { value: 1 }, uTail: { value: 0 }, uTether: { value: new THREE.Vector3() }, tMap: { value: smokeAtlas() } },
    vertexShader: /* glsl */`attribute vec4 aA, aB; uniform float uTime, uTail; uniform vec3 uTether; varying vec2 vUv; varying float vA, vR; void main(){ vec3 q = aA.xyz, n = normalize(aB.xyz); float tl = clamp((-.5 - q.y) / 1.2, 0., 1.) * uTail; q.y += tl * .62; q.xz *= 1. - tl * .30; float tb = clamp((-.5 - aA.y) / 1.2, 0., 1.); q += uTether * pow(tb, 1.45); q.y -= sin(tb * 3.14159) * .10 * length(uTether); q += n * (.05 + .04 * sin(uTime * .6 + aB.w * 30.)); vec4 mv = modelViewMatrix * vec4(q, 1.); vec3 nv = normalize(normalMatrix * n); vA = smoothstep(.62, .20, abs(dot(nv, normalize(-mv.xyz)))); vR = aB.w; float r = aB.w * 6.28 + uTime * (aB.w - .5) * .35, s = sin(r), c = cos(r), S = aA.w * (1. - .62 * tb) * mix(1., .0, smoothstep(.35, .8, tb) * step(.05, length(uTether))) * length(modelMatrix[0].xyz) * (1. + .08 * sin(uTime * .9 + aB.w * 50.)); mv.xy += mat2(c, s, -s, c) * position.xy * S; float k = floor(aB.w * 3.999); vUv = uv * .5 + vec2(mod(k, 2.), floor(k / 2.)) * .5; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`uniform sampler2D tMap; uniform float uAlpha; varying vec2 vUv; varying float vA, vR; void main(){ float t = texture2D(tMap, vUv).r, th = mix(.95, .30, vA * uAlpha), aw = fwidth(t) + .03; float a = smoothstep(th - aw, th + aw, t) * .96; if (a < .01) discard; vec3 c = mix(vec3(.030, .070, .108), vec3(.0075, .0135, .026), smoothstep(th + .02, th + .10, t)); gl_FragColor = vec4(c, a); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; return mesh;
}

function dropGeometry() { const pts = [], n = 16; for (let i = 0; i <= n; i++) { const t = i / n; const r = t < .24 ? Math.sqrt(Math.max(0, 1 - ((t - .12) / .12) ** 2)) * .13 : .115 * (1 - (t - .24) / .76) ** 1.7 * .8; pts.push(new THREE.Vector2(Math.max(r, .0005), t)); } return new THREE.LatheGeometry(pts, 10); }

export class Demon {
  constructor(scene, src, hands, eyes, smoke) {
    this.scene = scene; this.hands = hands; this.eyeField = eyes; this.smoke = smoke; this.root = new THREE.Group(); scene.add(this.root);
    let body, imp; src.traverse((o) => { if (o.isMesh) o.name.startsWith('body') ? body = o : imp = o; }); this.impGeo = imp.geometry;
    this.mat = shadowMaterial({ ao: true, smoky: .85, wobble: .16, scale: 1.25, rim: .42, sway: .5, side: THREE.DoubleSide }); this.body = new THREE.Mesh(body.geometry, this.mat); this.body.frustumCulled = false; this.root.add(this.body);
    this.strands = strandMesh(body.geometry, 420); this.clouds = cloudMesh(body.geometry, 90); this.root.add(this.clouds, this.strands);
    const ray = new THREE.Raycaster(), hit = (x, y) => { ray.set(_v.set(x, y, 5), _w.set(0, 0, -1)); const h = ray.intersectObject(probe)[0]; return h ? h.point.z : .4; }; const probe = new THREE.Mesh(body.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); probe.updateMatrixWorld();
    this.probe = probe; const hitB = (x, y) => { ray.set(_v.set(x, y, -5), _w.set(0, 0, 1)); const h = ray.intersectObject(probe)[0]; return h ? h.point.z : -.4; };
    this.eyes = [...EYES.map((e) => [...e, 1]), ...BACK.map((e) => [...e, -1])].map(([x, y, r, f]) => { const e = eyes.add({ pos: new THREE.Vector3(x, y, f > 0 ? hit(x, y) + .02 : hitB(x, y) - .02), parent: this.root, r, open: 0, bias: .10, glow: .12 }); e.home = e.pos.clone(); e.r0 = r; e.f = f; return e; }); this.face = 0;
    // răng giọt sáng
    this.maw = new THREE.Group(); this.maw.position.set(-.46, -.22, hit(-.46, -.22) + .03); this.root.add(this.maw); const dg = dropGeometry(); this.dropMat = new FxMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: 1 } }, vertexShader: `varying float vY; varying vec3 vN, vV; void main(){ vY = position.y; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`, fragmentShader: `varying float vY; varying vec3 vN, vV; uniform float uA; void main(){ float g = smoothstep(.95, .12, vY), f = 1. - abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(.10,.20,.30), mix(vec3(.80,.96,1.04) * 1.12, vec3(.22,.42,.60), pow(f, 1.6)), g * g); gl_FragColor = vec4(c, g * uA); }` });
    this.drops = DROPS.map(([x, y, a]) => { const m = new THREE.Mesh(dg, this.dropMat); m.renderOrder = 5; m.scale.setScalar(.42); m.userData = { x: x + .46, y: y + .22, a: a - Math.PI / 2 }; this.maw.add(m); return m; });
    this.pos = new THREE.Vector3(0, 1.6, -1); this.yaw = 0; this.pitch = 0; this.scale = .4; this.dis = 1; this.fade = 1; this.mawOpen = 0; this.time = 0; this.mode = 'hidden'; this.want = { off: new THREE.Vector3(0, 1.5, -1.1), scale: .4, dis: 1, eyes: 0, k: 5, face: 0, sx: 0, sy: 0 }; this.behind = 0; this.tail = 0; this.anger = 0; this.imps = [];
  }
  /** off: vị trí so với chủ nhân (x phải, y lên, z trước). */
  setMode(m, o) {
    if (m === this.mode) return; this.mode = m; const w = this.want; const set = (x, y, z, s, d, e, k, sx = 0, sy = 0) => { w.off.set(x, y, z); w.scale = s; w.dis = d; w.eyes = e; w.k = k; w.sx = sx; w.sy = sy; };
    if (m === 'hidden') set(0, 1.2, -.6, .15, 1, 0, 4); else if (m === 'lurk') set(-.10, 1.60, -.88, .36, .10, 6, 6, .90, .10); else if (m === 'fight') set(0, 1.90, -1.20, .49, .0, 7, 8, 1.78, .52);
    else if (m === 'loom') set(...(o?.off ?? [-.9, 4.1, -1.9]), o?.scale ?? 1.06, 0, 8, 2.2); else if (m === 'watch') set(-.05, 1.50, -.95, .26, .0, 6, 8, 1.12, -.12); else if (m === 'sunk') set(0, -1.1, -.35, .22, 1, 0, 9); else if (m === 'ult') set(0, 5.4, -3.6, 2.7, 0, 8, 4); else if (m === 'possess') set(0, 2.15, -.95, .68, 0, 8, 6, 1.95, .55);
  }
  /** Đặt mắt và răng đúng chỗ trong tranh khi hiện nguyên hình: cam và các tia d tính trong không gian thân. */
  setFace(cam, eyes, drops, snap) {
    const R = this._ray ||= new THREE.Raycaster(), C = _v.fromArray(cam).clone(), at = (d) => { const D = new THREE.Vector3().fromArray(d), L = D.length(); D.divideScalar(L); R.set(C, D); const h = R.intersectObject(this.probe)[0], t = h ? h.distance : (.30 - C.z) / D.z; return { p: C.clone().addScaledVector(D, t - .03), k: t / L }; };
    this.eyes.forEach((e, i) => { const q = eyes[i]; if (!q || e.f < 0) { e.tab = null; return; } const { p, k } = at(q.d); e.tab = { p, r: q.r * k }; }); this.tabDrops = drops.map((q) => { const { p, k } = at(q.d); p.addScaledVector(_w.copy(C).sub(p).normalize(), .13); return { p, a: q.a - Math.PI / 2, s: q.s * k * .165 }; }); if (snap) this.face = 1;
  }
  /** Đuôi quái luôn cắm vào lưng cô bé, trừ lúc hiện nguyên hình. */
  _tether(host, dt) {
    const T = this.mat.uniforms.uTether.value, k = 1 - this.tail; if (k < .01) T.set(0, 0, 0); else { const s = Math.sin(host.yaw), c = Math.cos(host.yaw); _w.set(host.pos.x - s * .10, host.pos.y + 1.02, host.pos.z - c * .10).applyMatrix4(_mi.copy(this.root.matrixWorld).invert()).sub(_v.set(.10, -1.75, -.42)); const L = _w.length(); if (L > 14) _w.multiplyScalar(14 / L); T.copy(_w).multiplyScalar(k); } this.strands.material.uniforms.uTether.value.copy(T); this.clouds.material.uniforms.uTether.value.copy(T);
  }
  /** Điểm neo cánh tay trên thân: side ±1. */
  shoulder(out, side, y = -.26) { return out.set(side * .92, y, .12).applyMatrix4(this.root.matrixWorld); }
  /** Tâm miệng trong thế giới; hoặc vị trí thân cần đứng để miệng nằm đúng điểm p. */
  mawPos(out) { return out.copy(this.maw.position).applyMatrix4(this.root.matrixWorld); }
  bodyForMaw(out, p, yaw, scale) { const m = this.maw.position, s = Math.sin(yaw), c = Math.cos(yaw), x = m.x * scale, y = m.y * scale, z = (m.z + .1) * scale; return out.set(p.x - (c * x + s * z), p.y - y, p.z - (-s * x + c * z)); }
  snap(host) { this._target(host); this.pos.copy(this._p); this.yaw = host.yaw; this.scale = this.want.scale; }
  _target(host) { const o = this.want.off, s = Math.sin(host.yaw), c = Math.cos(host.yaw); this._p = this._p || new THREE.Vector3(); const w = this.want, x = o.x + this.behind * w.sx, y = o.y + this.behind * w.sy, z = o.z * (1 - this.behind * .45); return this._p.set(host.pos.x + c * x + s * z, host.pos.y + y, host.pos.z - s * x + c * z); }
  update(dt, host, cam, focus) {
    this.time += dt; const w = this.want, t = this.time; let p = this._target(host); const ov = this.over; if (ov) p = ov.pos; const K = ov ? ov.k : w.k; this.pos.x = damp(this.pos.x, p.x, K, dt); this.pos.y = damp(this.pos.y, p.y + Math.sin(t * 1.15) * .07 * this.scale * 1.4 * (1 - this.face * .72), K, dt); this.pos.z = damp(this.pos.z, p.z, K, dt); this.yaw = dampAngle(this.yaw, ov ? ov.yaw : host.yaw, K * .8, dt); this.scale = damp(this.scale, ov ? ov.scale : w.scale, K * .7, dt); this.dis = damp(this.dis, w.dis, 5, dt); this.anger = damp(this.anger, 0, 3, dt); this.mawOpen = damp(this.mawOpen, this.mawWant ?? 0, 9, dt);
    // tránh che nhân vật: khi quái nằm giữa camera và cô bé thì mờ dần
    let f = 1; if (this.mode === 'ult' || this.mode === 'loom') this.behind = damp(this.behind, 0, 5, dt); if (cam && !ov && this.mode !== 'ult' && this.mode !== 'loom') { _v.copy(cam.position).sub(host.pos).setY(0).normalize(); const behind = -(_v.x * Math.sin(host.yaw) + _v.z * Math.cos(host.yaw)); this.behind = damp(this.behind, clamp((behind + .15) / .7), 5.5, dt); const near = cam.position.distanceTo(this.pos) - this.scale * 1.5; f *= clamp((near - .3) / 1.2, .12, 1); } this.fade = damp(this.fade, f, 6, dt);
    const r = this.root; r.position.copy(this.pos); const st = 1 - this.face * .7; r.rotation.set(this.pitch + Math.sin(t * .7) * .035 * st, this.yaw, Math.sin(t * .9) * .045 * st, 'YXZ'); r.scale.setScalar(this.scale * (1 + this.anger * .12)); r.updateMatrixWorld(); r.visible = this.dis < .97;
    const u = this.mat.uniforms; u.uDissolve.value = this.dis; u.uFade.value = this.fade; u.uWobble.value = .16 + this.anger * .25; this._tether(host, dt); this.tail = damp(this.tail, this.mode === 'loom' || this.mode === 'ult' ? 1 : 0, 4, dt); u.uTail.value = this.strands.material.uniforms.uTail.value = this.clouds.material.uniforms.uTail.value = this.tail; this.clouds.material.uniforms.uAlpha.value = (1 - this.dis) * lerp(.15, 1, this.fade); this.strands.material.uniforms.uAlpha.value = (1 - this.dis) * lerp(.35, 1, this.fade); this.strands.material.uniforms.uGrow.value = 1 + this.anger * .8;
    this.face = damp(this.face, this.mode === 'loom' ? 1 : 0, 5, dt); const fc = this.face; this.eyes.forEach((e, i) => { e.want = r.visible && !(this.mode === 'loom' && !e.tab) && (e.f > 0 ? i < w.eyes : this.behind > .3 && this.mode !== 'loom' && this.mode !== 'ult' && i - EYES.length < w.eyes) ? 1 + this.anger * .15 : 0; e.alpha = lerp(.55, 1, this.fade); e.glow = .12 + this.anger * .9; e.pos.copy(e.home); e.r = e.r0; if (e.tab && fc > .01) { e.pos.lerp(e.tab.p, fc); e.r = lerp(e.r0, e.tab.r, fc); } e.pos.y += noise1(t * .5, i) * .03 * (1 - fc * .7); e.target = this.eyeTarget || focus || null; });
    const mo = this.mawOpen, vis = r.visible && w.eyes >= 5; this.maw.visible = vis; this.dropMat.uniforms.uA.value = (1 - this.dis) * lerp(.4, 1, this.fade); this.drops.forEach((m, i) => { const d = m.userData, k = 1 + mo * 1.15 + noise1(t * 1.6, i) * .10; m.position.set(d.x * k, d.y * k, .05 + mo * .1); m.rotation.set(-.35, 0, d.a); m.scale.setScalar(.42 * (1 + mo * .55)); const q = this.tabDrops?.[i]; if (q && fc > .01) { _w.copy(q.p).sub(this.maw.position); m.position.lerp(_w, fc); m.rotation.set(-.35 * (1 - fc), 0, d.a + wrapPi(q.a - d.a) * fc); m.scale.setScalar(lerp(m.scale.x, q.s, fc)); } });
    if (this.smoke && r.visible && this.fade > .3) { this._e = (this._e || 0) + dt * (5 + this.scale * 9 + this.anger * 30); while (this._e > 1) { this._e--; const a = rand(TAU), S = this.scale; _v.set(Math.cos(a) * rand(.7, 1.25), rand(-1.1, .8), rand(-.6, .2)).applyMatrix4(r.matrixWorld); this.smoke.puff(_v.x, _v.y, _v.z, { s0: .5 * S, s1: 1.5 * S, life: rand(.8, 1.7), a: .55 * this.fade, vx: rand(-.2, .2), vy: rand(-.1, .45), vz: rand(-.2, .2) }); } }
  }

  // ---- tiểu quỷ một mắt có chân xúc tu
  imp(o = {}) {
    let m = this.imps.find((x) => !x.busy && x.dis > .95); if (!m) { m = { mesh: new THREE.Mesh(this.impGeo, shadowMaterial({ ao: true, smoky: .55, wobble: .05, scale: 2.2, rim: .5, sway: 1 })), pos: new THREE.Vector3(), eye: null }; m.mesh.frustumCulled = false; this.scene.add(m.mesh); this.imps.push(m); }
    Object.assign(m, { busy: true, dis: 1, disTo: 0, yaw: o.yaw ?? 0, pitch: 0, roll: 0, scale: o.scale ?? .5, seed: Math.random() * 100, auto: null, eyeTarget: o.target ?? null, bob: o.bob ?? .06, k: 8, ttl: 7 }); m.pos.copy(o.pos); if (m.eye) this.eyeField.remove(m.eye); m.eye = this.eyeField.add({ pos: new THREE.Vector3(.02, .05, .47), parent: m.mesh, r: o.r ?? .23, open: o.open ?? 1, tilt: o.tilt ?? 0, bias: .16, glow: .2, target: o.target }); m.hide = () => { m.disTo = 1; m.eye.want = 0; }; return m;
  }
  updateImps(dt) {
    for (const m of this.imps) { if (!m.busy) continue; if ((m.ttl -= dt) <= 0 && m.disTo === 0) m.hide(); m.dis = damp(m.dis, m.disTo, m.k, dt); m.auto?.(dt); m.mesh.visible = m.dis < .97; m.mesh.material.uniforms.uDissolve.value = m.dis; m.mesh.position.copy(m.pos); m.mesh.position.y += Math.sin(this.time * 2.3 + m.seed) * m.bob; m.mesh.rotation.set(m.pitch, m.yaw, m.roll + Math.sin(this.time * 1.7 + m.seed) * .08, 'YXZ'); m.mesh.scale.setScalar(m.scale); if (m.disTo === 1 && m.dis > .96) { m.busy = false; m.mesh.visible = false; if (m.eye) { this.eyeField.remove(m.eye); m.eye = null; } } }
  }
}
