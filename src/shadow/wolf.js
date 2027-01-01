// Sói bóng tối (mở màn chiêu O dạng H): cúi thấp rình mồi, lông bờm xù, khói cuộn dọc sống lưng, đôi mắt trắng nhỏ.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shadowMaterial, shared } from './materials.js';
import { furMesh } from './fur.js';
import { parts } from './cyclops.js';
import { damp } from '../core/util.js';

/** Vị trí mắt trong mô hình (x là nửa khoảng cách hai mắt), để camera ngắm đúng chỗ. */
export const WOLF_EYE = new THREE.Vector3(.0900, 1.062, 1.104);
// các lớp khói, từ đuôi lên bờm: tâm (x, y, z), nửa bề ngang, nửa chiều cao, độ đậm
const LAYERS = [[.06, .62, -.85, .80, .80, .94], [.10, 1.05, -.95, .90, 1.04, 1.], [.10, 1.24, -.50, 1.06, 1.18, 1.], [.04, 1.36, -.08, 1.08, 1.12, 1.], [.04, .46, -.10, .96, .60, .84], [.00, 1.16, .40, .92, .90, .97]];

const SMOKE = NOISE + /* glsl */`varying vec2 vP; varying vec2 vS; uniform float uTime, uK, uPaper; void main(){
  vec2 p = vP; float t = uTime * .34 + vS.x * 17.; vec2 q = p * vec2(1.7, 1.25) + vec2(vS.x * 31., -t);
  vec2 w = vec2(fbm(q), fbm(q + vec2(5.2, 1.3))) - .5; vec2 r = q * 1.8 + w * 2.8 + vec2(0., -t * .7); vec2 w2 = vec2(fbm(r), fbm(r + vec2(8.3, 2.8))) - .5;      // hai tầng xoáy cho ngọn khói uốn cong
  vec2 m = p + w * vec2(.62, .50) + w2 * .30; m.x -= .20 * max(m.y, 0.); float e = 1. - length(vec2(m.x / .60, (m.y + .16) / (m.y > -.16 ? .84 : .62)));
  float strand = 1. - abs(2. * fbm(r * 1.25 + w2 * 2.2) - 1.), v = e + (strand - .62) * .55 - (1. - vS.y);
  float a = smoothstep(-.02, .34, v) * smoothstep(1., .82, max(abs(p.x), abs(p.y))) * uK * uPaper; if (a < .008) discard;
  vec3 c = mix(vec3(.46, .47, .48), vec3(.024, .027, .036), pow(smoothstep(-.02, .74, v + (strand - .60) * .9), .62)); gl_FragColor = vec4(c, min(a, .985)); }`;

export class Wolf {
  constructor(scene, gltf) {
    const g = parts(gltf).wolf; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.mat = shadowMaterial({ ao: true, rim: .55, scale: 2.4, near: 0 }); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; const dis = this.mat.uniforms.uDissolve;
    // lông bết ngả về sau và xuống dưới, dài nhất ở bờm; mặt và chân để gọn
    const mane = (p) => { const d = Math.hypot(p.x / .46, (p.y - 1.02) / .50, (p.z - .42) / .58); return 1 + 1.7 * Math.max(0, 1 - d) + (p.y > 1.25 && p.z < .7 ? .8 : 0); };
    this.fur = furMesh(g, 2200, { len: [.05, .16], w: .011, out: .55, dissolve: dis, k: mane, flow: (p, n, o) => o.set(p.x * .7, p.y > 1.2 ? .10 : -.60, -.85).normalize(), keep: (p) => !(p.z > .98 && Math.abs(p.x) < .16) && p.y > .30 }); this.root.add(m, this.fur);
    this.eyeM = new FxMaterial({ uniforms: { uG: { value: 1 } }, vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `uniform float uG; void main(){ gl_FragColor = vec4(vec3(1.35, 1.52, 1.62) * uG, 1.); }` });
    this.eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.eyeM); e.position.set(s * WOLF_EYE.x, WOLF_EYE.y, WOLF_EYE.z); e.rotation.set(.12, s * .42, s * .40); e.frustumCulled = false; e.renderOrder = 5; this.root.add(e); return e; });
    // khói: mỗi lớp một tấm luôn quay về ống kính, vẽ từ sau ra trước nên thân chìm dần vào khói mà đầu vẫn rõ
    const P = [], S = [], C = [], ix = []; LAYERS.forEach(([x, y, z, hx, hy, k], i) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(a, b, 0); C.push(x, y, z, hx, hy); S.push(i * .173 + .07, k); } const o = i * 4; ix.push(o, o + 1, o + 2, o, o + 2, o + 3); });
    const sg = new THREE.BufferGeometry(), cb = new THREE.InterleavedBuffer(new Float32Array(C), 5); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2)); sg.setAttribute('aC', new THREE.InterleavedBufferAttribute(cb, 3, 0)); sg.setAttribute('aH', new THREE.InterleavedBufferAttribute(cb, 2, 3)); sg.setIndex(ix);
    this.plume = new THREE.Mesh(sg, new FxMaterial({ raw: true, transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uK: { value: 1 }, uPaper: shared.uPaper }, vertexShader: `attribute vec3 aC; attribute vec2 aS, aH; varying vec2 vP, vS; void main(){ vP = position.xy; vS = aS; vec4 mv = modelViewMatrix * vec4(aC, 1.); mv.xy += position.xy * aH * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * mv; }`, fragmentShader: SMOKE })); this.plume.frustumCulled = false; this.plume.renderOrder = 4; this.root.add(this.plume);
    this.dis = 1; this.disTo = 1; this.k = 5; this.open = 0; this.openTo = 0; this.pos = new THREE.Vector3(); this.yaw = 0; this.scale = 3; this.t = 0;
  }
  show(pos, yaw, scale) { this.pos.copy(pos); this.yaw = yaw; this.scale = scale; this.dis = this.disTo = 0; this.open = this.openTo = 0; }
  hide(k = 5) { this.disTo = 1; this.k = k; this.openTo = 0; }
  update(dt) {
    this.t += dt; this.dis = damp(this.dis, this.disTo, this.k, dt); const vis = this.dis < .97; this.root.visible = vis; if (!vis) return; this.open = damp(this.open, this.openTo, 9, dt); const b = Math.sin(this.t * 2.1); this.mat.uniforms.uDissolve.value = this.dis; this.fur.material.uniforms.uGrow.value = 1 + b * .06;
    this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); this.root.scale.set(this.scale * (1 + b * .008), this.scale * (1 + b * .012), this.scale); for (const e of this.eyes) e.scale.set(.0190, .0068 * this.open + 1e-4, .010); this.root.updateMatrixWorld(); this.mat.uniforms.uRimGain.value = .32 * shared.uPaper.value ** 3; this.fur.visible = shared.uPaper.value > .05; this.plume.visible = shared.uPaper.value > .02; this.plume.material.uniforms.uK.value = 1 - this.dis;
  }
}
