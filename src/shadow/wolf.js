// Sói bóng tối (mở màn chiêu O dạng H): thân mực, lông và khói cuộn trên lưng, đôi mắt trắng nhỏ.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shadowMaterial, shared } from './materials.js';
import { furMesh } from './fur.js';
import { parts } from './cyclops.js';
import { damp, rand } from '../core/util.js';

const _v = new THREE.Vector3();
export class Wolf {
  constructor(scene, gltf, smoke) {
    this.smoke = smoke; const g = parts(gltf).wolf; this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.mat = shadowMaterial({ ao: true, rim: .55, scale: 2.4, near: 0 }); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; const dis = this.mat.uniforms.uDissolve;
    // lông bết ngả về sau và xuống dưới, dài nhất ở bờm; mặt và chân để gọn
    const mane = (p) => { const d = Math.hypot(p.x / .42, (p.y - 1.0) / .42, (p.z - .35) / .55); return 1 + 1.3 * Math.max(0, 1 - d); };
    this.fur = furMesh(g, 1500, { len: [.05, .15], w: .010, out: .5, dissolve: dis, k: mane, flow: (p, n, o) => o.set(p.x * .5, -.55, -.95).normalize(), keep: (p) => !(p.z > .86 && p.y > .92) && p.y > .30 }); this.root.add(m, this.fur);
    this.eyeM = new FxMaterial({ uniforms: { uG: { value: 1 } }, vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `uniform float uG; void main(){ gl_FragColor = vec4(vec3(1.35, 1.52, 1.62) * uG, 1.); }` });
    this.eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.eyeM); e.position.set(s * .0800, 1.139, .986); e.rotation.set(.05, s * .42, s * .44); e.frustumCulled = false; e.renderOrder = 5; this.root.add(e); return e; });
    this.plume = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new FxMaterial({ raw: true, transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uK: { value: 1 }, uPaper: shared.uPaper }, vertexShader: `varying vec2 vP; void main(){ vP = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vP; uniform float uTime, uK, uPaper; void main(){ vec2 p = vP; float t = uTime * .55; vec2 w = vec2(fbm(p * 1.9 + vec2(0., -t)), fbm(p * 1.9 + vec2(7.3, -t * 1.1))) - .5; vec2 q = p + w * .62; float body = 1. - length((q - vec2(-.02, -.16)) / vec2(.66, .60)), tail = 1. - length((q - vec2(.36, .10)) / vec2(.36, .66)), top = 1. - length((q - vec2(-.04, .34)) / vec2(.42, .38)); float d = max(body, max(tail, top)), n = fbm(p * 4.6 + vec2(w.x * 2., -t * 2.6)); float v = d * 1.25 + (n - .5) * 1.05; float aw = fwidth(v) + .02;
        float a = smoothstep(.02, .20, v) * .40 + smoothstep(.22 - aw, .22 + aw * 2., v) * .34 + smoothstep(.46 - aw, .46 + aw * 2., v) * .26; a *= uK * smoothstep(1., .8, max(abs(p.x), abs(p.y))) * uPaper; if (a < .01) discard; vec3 c = mix(vec3(.30, .32, .34), vec3(.022, .026, .036), smoothstep(.12, .52, v)); gl_FragColor = vec4(c, min(a, .97)); }` })); this.plume.position.set(.10, 1.30, -.45); this.plume.scale.setScalar(1.42); this.plume.frustumCulled = false; this.plume.renderOrder = 2; this.root.add(this.plume);
    this.dis = 1; this.disTo = 1; this.k = 5; this.open = 0; this.openTo = 0; this.pos = new THREE.Vector3(); this.yaw = 0; this.scale = 3; this.t = 0; this.e = 0;
  }
  show(pos, yaw, scale) { this.pos.copy(pos); this.yaw = yaw; this.scale = scale; this.dis = this.disTo = 0; this.open = this.openTo = 0; }
  hide(k = 5) { this.disTo = 1; this.k = k; this.openTo = 0; }
  update(dt) {
    this.t += dt; this.dis = damp(this.dis, this.disTo, this.k, dt); const vis = this.dis < .97; this.root.visible = vis; if (!vis) return; this.open = damp(this.open, this.openTo, 9, dt); const b = Math.sin(this.t * 2.1); this.mat.uniforms.uDissolve.value = this.dis; this.fur.material.uniforms.uGrow.value = 1 + b * .06;
    this.root.position.copy(this.pos); this.root.rotation.set(0, this.yaw, 0); this.root.scale.set(this.scale * (1 + b * .008), this.scale * (1 + b * .012), this.scale); for (const e of this.eyes) e.scale.set(.0185, .0060 * this.open + 1e-4, .010); this.root.updateMatrixWorld(); this.mat.uniforms.uRimGain.value = .32 * shared.uPaper.value ** 3; this.fur.visible = shared.uPaper.value > .05; this.plume.material.uniforms.uK.value = 1 - this.dis;
    this.e += dt * 26 * shared.uPaper.value; const S = this.scale; while (this.e > 1) { this.e--; const z = rand(-1.0, .35); _v.set(rand(-.24, .24), rand(.95, 1.28) - Math.abs(z + .1) * .10, z).applyMatrix4(this.root.matrixWorld); this.smoke.puff(_v.x, _v.y, _v.z, { s0: .16 * S, s1: rand(.38, .62) * S, life: rand(.7, 1.5), a: .85, vx: rand(-.25, .25), vy: rand(.5, 1.6), vz: rand(-1.2, .1) * Math.cos(this.yaw), drag: .8, up: .3 }); }
  }
}
