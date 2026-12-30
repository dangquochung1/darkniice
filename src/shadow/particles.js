// Khói mực (alpha) và tàn sáng (cộng màu), vẽ bằng instancing nên mỗi loại chỉ tốn 1 draw call.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { TAU, rand, lerp } from '../core/util.js';

let atlas = null;
export function smokeAtlas() {
  if (atlas) return atlas; const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S);      // nền đen đặc: shader đọc độ đậm ở kênh đỏ
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * 256 + 128, oy = (k >> 1) * 256 + 128;
    for (let i = 0; i < 70; i++) { const a = Math.random() * TAU, r = Math.random() ** .8 * 74, px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r, q = rand(14, 44) * (1 - r / 130); const g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, `rgba(255,255,255,${rand(.10, .26)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px - q, py - q, q * 2, q * 2); }
    // sợi khói mảnh kiểu nét cọ
    x.lineCap = 'round'; for (let i = 0; i < 16; i++) { const a = rand(TAU), r0 = rand(20, 62); let px = ox + Math.cos(a) * r0, py = oy + Math.sin(a) * r0, d = a + rand(-1.2, 1.2); x.strokeStyle = `rgba(255,255,255,${rand(.10, .34)})`; x.lineWidth = rand(1, 4.5); x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 8; j++) { d += rand(-.45, .45); px += Math.cos(d) * 7; py += Math.sin(d) * 7; x.lineTo(px, py); } x.stroke(); }
  }
  const t = atlas = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
}

class Pool {
  constructor(scene, n, material, order) {
    this.n = n; this.k = 0; this.P = []; const base = new THREE.PlaneGeometry(1, 1), g = this.g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    this.a = new Float32Array(n * 4); this.b = new Float32Array(n * 4); this.c = new Float32Array(n * 4);
    for (const [nm, arr] of [['aA', this.a], ['aB', this.b], ['aC', this.c]]) { const at = new THREE.InstancedBufferAttribute(arr, 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nm, at); }
    g.instanceCount = 0; this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  add(o) { if (this.P.length >= this.n) this.P.shift(); this.P.push(o); return o; }
  flush(cnt) { this.g.instanceCount = cnt; for (const k of ['aA', 'aB', 'aC']) { const at = this.g.attributes[k]; at.clearUpdateRanges?.(); at.addUpdateRange?.(0, cnt * 4); at.needsUpdate = true; } }
}

export class Smoke extends Pool {
  constructor(scene, n = 900) {
    super(scene, n, new FxMaterial({
      transparent: true, depthWrite: false, uniforms: { tMap: { value: smokeAtlas() } },
      vertexShader: /* glsl */`attribute vec4 aA, aB, aC; varying vec2 vUv; varying vec4 vC; void main(){ float s = sin(aB.x), c = cos(aB.x); vec2 p = mat2(c, s, -s, c) * position.xy; p.x *= aB.w; vec4 mv = viewMatrix * vec4(aA.xyz, 1.); mv.xy += p * aA.w; vUv = uv * .5 + vec2(mod(aB.z, 2.), floor(aB.z / 2.)) * .5; float near = smoothstep(.35, 1.8, -mv.z); vC = vec4(aC.xyz, aB.y * near); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`uniform sampler2D tMap; varying vec2 vUv; varying vec4 vC; void main(){ float t = texture2D(tMap, vUv).r, th = 1. - min(vC.a, .92), soft = mix(.10, .42, smoothstep(.02, .10, vC.b)), a = smoothstep(th, th + soft + fwidth(t), t) * mix(.94, .55, smoothstep(.02, .10, vC.b)) * smoothstep(0., .12, vC.a); if (a < .01) discard; gl_FragColor = vec4(vC.rgb, a); }`,
    }), 6);
  }
  /** kind: puff mặc định; vel, size0→size1, life, alpha, light (0 đen, 1 xanh nhạt). */
  puff(x, y, z, o = {}) { const l = o.life ?? rand(.7, 1.5); return this.add({ x, y, z, vx: o.vx ?? rand(-.25, .25), vy: o.vy ?? rand(.1, .55), vz: o.vz ?? rand(-.25, .25), s0: o.s0 ?? .3, s1: o.s1 ?? 1.0, r: rand(TAU), vr: rand(-.7, .7), a: o.a ?? .75, life: l, t: 0, v: (Math.random() * 4) | 0, light: o.light ?? 0, drag: o.drag ?? 1.4, st: o.st ?? 1, up: o.up ?? .25 }); }
  burst(p, n, o = {}) { const sp = o.speed ?? 2.5, R = o.r ?? .2; for (let i = 0; i < n; i++) { const a = rand(TAU), e = rand(-.35, 1), c = Math.sqrt(1 - Math.min(1, e * e)), v = sp * rand(.35, 1); this.puff(p.x + Math.cos(a) * c * R, p.y + e * R, p.z + Math.sin(a) * c * R, { vx: Math.cos(a) * c * v, vy: e * v * (o.vyk ?? .8) + (o.rise ?? .2), vz: Math.sin(a) * c * v, s0: (o.s0 ?? .25), s1: (o.s1 ?? 1.2) * rand(.7, 1.3), life: (o.life ?? .8) * rand(.7, 1.3), a: o.a ?? .8, drag: o.drag ?? 3, light: Math.random() < (o.pale ?? .08) ? rand(.3, .8) : 0 }); } }
  update(dt) {
    let w = 0; const P = this.P; for (let i = 0; i < P.length; i++) { const p = P[i]; p.t += dt; if (p.t >= p.life) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.up * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; P[w] = p; const k = p.t / p.life, s = lerp(p.s0, p.s1, 1 - (1 - k) ** 2), a = p.a * Math.min(1, k * 7) * (1 - k) ** 1.25; const j = w * 4; this.a[j] = p.x; this.a[j + 1] = p.y; this.a[j + 2] = p.z; this.a[j + 3] = s; this.b[j] = p.r; this.b[j + 1] = a; this.b[j + 2] = p.v; this.b[j + 3] = p.st; const L = p.light; this.c[j] = .008 + L * .30; this.c[j + 1] = .014 + L * .46; this.c[j + 2] = .028 + L * .56; w++; }
    P.length = w; this.flush(w);
  }
}

export class Sparks extends Pool {
  constructor(scene, n = 500) {
    super(scene, n, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */`attribute vec4 aA, aB, aC; varying vec2 vUv; varying vec4 vC; void main(){ vec4 mv = viewMatrix * vec4(aA.xyz, 1.); vec2 v = (viewMatrix * vec4(aB.xyz, 0.)).xy; float l = length(v); vec2 d = l > 1e-3 ? v / l : vec2(0., 1.); vec2 n = vec2(-d.y, d.x); float sz = aA.w * clamp(-mv.z * .22, .25, 1.); mv.xy += (n * position.x * .72 + d * position.y * (1. + min(l * aB.w, 7.))) * sz; vUv = uv * 2. - 1.; vC = aC; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec4 vC; void main(){ float r = length(vUv), w = fwidth(r) + .02, a = smoothstep(.86 + w, .86 - w, r); if (a < .01) discard; gl_FragColor = vec4(mix(vC.rgb * .85, vec3(1.), smoothstep(.62, .3, r)) * a * vC.a, 1.); }`,
    }), 8);
  }
  spark(x, y, z, o = {}) { return this.add({ x, y, z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0, s: o.s ?? .05, life: o.life ?? rand(.3, .8), t: 0, g: o.g ?? 3, drag: o.drag ?? 2, st: o.st ?? .5, c: o.c ?? [.55, 1.0, 1.35], a: o.a ?? 1 }); }
  burst(p, n, o = {}) { const sp = o.speed ?? 6; for (let i = 0; i < n; i++) { const a = rand(TAU), e = rand(-.3, 1), c = Math.sqrt(1 - Math.min(1, e * e)), v = sp * rand(.25, 1); this.spark(p.x, p.y, p.z, { ...o, vx: Math.cos(a) * c * v, vy: e * v, vz: Math.sin(a) * c * v, s: (o.s ?? .05) * rand(.5, 1.4), life: (o.life ?? .5) * rand(.5, 1.4) }); } }
  update(dt) {
    let w = 0; const P = this.P; for (let i = 0; i < P.length; i++) { const p = P[i]; p.t += dt; if (p.t >= p.life) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .02 && p.g > 0) { p.y = .02; p.vy *= -.35; } P[w] = p; const k = p.t / p.life, j = w * 4; this.a[j] = p.x; this.a[j + 1] = p.y; this.a[j + 2] = p.z; this.a[j + 3] = p.s * (1 - k * .5); this.b[j] = p.vx; this.b[j + 1] = p.vy; this.b[j + 2] = p.vz; this.b[j + 3] = p.st; this.c[j] = p.c[0]; this.c[j + 1] = p.c[1]; this.c[j + 2] = p.c[2]; this.c[j + 3] = p.a * (1 - k) ** 1.5; w++; }
    P.length = w; this.flush(w);
  }
}
