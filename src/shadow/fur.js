// Lông và vệt cọ mọc quanh viền khối: chỉ hiện ở mép nhìn nghiêng nên bóng dáng xù như nét bút lông mà bên trong vẫn đen gọn.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { shared } from './materials.js';
import { rand } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3();
let base = null;
export function strip(seg = 7) { if (base) return base; const pos = [], ix = []; for (let i = 0; i <= seg; i++) { pos.push(-1, i / seg, 0, 1, i / seg, 0); if (i < seg) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } base = { pos: new THREE.Float32BufferAttribute(pos, 3), ix: new THREE.BufferAttribute(new Uint16Array(ix), 1) }; return base; }

export const FUR_FRAG = /* glsl */`varying float vT, vR, vE; uniform float uDissolve, uVoid, uPaper; void main(){ float a = smoothstep(.18, .30, vE) * step(vT, 1. - uDissolve * 1.1); if (a < .02) discard; vec3 c = mix(vec3(.0060, .0105, .021), mix(vec3(.10, .20, .28), vec3(.34, .52, .62), uVoid), smoothstep(.82, .97, vR) * vT * (1. - uPaper * .92)); gl_FragColor = vec4(c, a * .97); }`;

/**
 * Rải `count` sợi lên bề mặt. o.len: [ngắn, dài]; o.w: độ rộng; o.flow(p, n, out): hướng sợi ngả theo; o.keep(p, n): bỏ sợi ở chỗ không cần.
 * Trả về lưới; mesh.material.uniforms.uGrow kéo dài sợi, uDissolve làm sợi rụng dần.
 */
export function furMesh(geo, count, o = {}) {
  const p = geo.attributes.position, nn = geo.attributes.normal, idx = geo.index.array, tri = idx.length / 3, cum = new Float32Array(tri); let s = 0;
  for (let i = 0; i < tri; i++) { _a.fromBufferAttribute(p, idx[i * 3]); _b.fromBufferAttribute(p, idx[i * 3 + 1]); _c.fromBufferAttribute(p, idx[i * 3 + 2]); s += _b.sub(_a).cross(_c.sub(_a)).length(); cum[i] = s; }
  const A = new Float32Array(count * 4), B = new Float32Array(count * 4), F = new Float32Array(count * 3), len = o.len ?? [.1, .3];
  for (let k = 0, tries = 0; k < count && tries < count * 20; tries++) {
    const r = Math.random() * s; let lo = 0, hi = tri - 1; while (lo < hi) { const m = (lo + hi) >> 1; cum[m] < r ? lo = m + 1 : hi = m; } const i = idx[lo * 3]; _a.fromBufferAttribute(p, i); _b.fromBufferAttribute(nn, i); if (o.keep && !o.keep(_a, _b)) continue; const sink = len[0] * .25; _f.set(0, -1, 0); o.flow?.(_a, _b, _f);
    A.set([_a.x - _b.x * sink, _a.y - _b.y * sink, _a.z - _b.z * sink, rand(len[0], len[1]) * (o.k?.(_a) ?? 1)], k * 4); B.set([_b.x, _b.y, _b.z, Math.random()], k * 4); F.set([_f.x, _f.y, _f.z], k * 3); k++;
  }
  const g = new THREE.InstancedBufferGeometry(), S = strip(); g.setAttribute('position', S.pos); g.setIndex(S.ix); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aF', new THREE.InstancedBufferAttribute(F, 3)); g.instanceCount = count;
  const m = new FxMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, uPaper: shared.uPaper, uGrow: { value: 1 }, uDissolve: o.dissolve ?? { value: 0 }, uW: { value: o.w ?? .02 }, uOut: { value: o.out ?? .55 } },
    vertexShader: /* glsl */`attribute vec4 aA, aB; attribute vec3 aF; uniform float uTime, uGrow, uW, uOut; varying float vT, vR, vE; vec3 at(float t, vec3 n){ float L = aA.w * uGrow; vec3 sw = vec3(sin(uTime * 1.9 + aB.w * 40. + t * 3.), .5 * cos(uTime * 1.4 + aB.w * 17.), sin(uTime * 1.3 + aB.w * 29. + t * 2.4)) * .20; return aA.xyz + n * L * uOut * t * (1. - .45 * t) + (aF + sw) * L * t * mix(.35, 1., t); }
      void main(){ float t = position.y; vT = t; vR = aB.w; vec3 n = normalize(aB.xyz), c = at(t, n), c2 = at(t + .06, n); vec3 nv = normalize(normalMatrix * n); vec4 m0 = modelViewMatrix * vec4(c, 1.), m1 = modelViewMatrix * vec4(c2, 1.); vE = smoothstep(.66, .20, abs(dot(nv, normalize(-m0.xyz)))); vec2 d = normalize(m1.xy - m0.xy + 1e-5); float w = uW * (.35 + .65 * fract(aB.w * 7.3)) * pow(1. - t, .8) * length(modelMatrix[0].xyz); m0.xy += vec2(-d.y, d.x) * position.x * w; gl_Position = projectionMatrix * m0; }`,
    fragmentShader: FUR_FRAG,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = o.order ?? 3; return mesh;
}
