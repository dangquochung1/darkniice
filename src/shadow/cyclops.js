// Độc nhãn (chiêu U dạng H): cái đầu khổng lồ một mắt xoáy ốc, cười ngoác hai hàm răng khối.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shadowMaterial, shared } from './materials.js';
import { furMesh } from './fur.js';
import { clamp, damp, noise1 } from '../core/util.js';

const EYE = new THREE.Vector3(0, .285, .47), R = .565, HINGE = new THREE.Vector3(0, .02, -.35);
/** Lấy các khối theo tên trong mô hình. */
export function parts(gltf) { const out = {}; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); out[o.name.replace(/\d+$/, '')] = g; } }); return out; }

const IRIS = NOISE + /* glsl */`
varying vec3 vP; uniform float uTime, uDissolve, uRage; uniform vec2 uLook; void main(){
  vec3 n = normalize(vP); if (uDissolve > .6) discard; vec2 p = n.xy / max(.35, n.z * .6 + .4), q = p - uLook * .22; float r = length(q), a = atan(q.y, q.x) / 6.28318, aa = fwidth(r) + .002;
  // lòng trắng xám, sẫm dần ra mép, có vết nứt mảnh
  float edge = length(p); vec3 c = mix(vec3(.80, .82, .83), vec3(.36, .38, .41), smoothstep(.20, .98, edge)); float scr = vnoise(vec2(atan(p.y, p.x) * 9., edge * 2.2)), cr = smoothstep(.030, .012, abs(scr - .5)) * smoothstep(.52, .80, edge); c *= 1. - .55 * cr; c *= .93 + .10 * step(.5, vnoise(p * vec2(3., 17.) + 3.));
  // tròng: vòng xoáy ốc nét cọ, càng vào giữa càng dày
  float R0 = .47 - .07 * uRage, w = r / R0; if (w < 1.06) { float s = pow(w, .82) * 5.2 - a - uTime * (.22 + uRage * 1.6), f = abs(fract(s) - .5), wob = (vnoise(vec2(a * 12.566, floor(s) * 3.)) - .5) * .20, fw = fwidth(pow(w, .82) * 5.2) * .9 + .01, th = mix(.30, .15, w) + wob * .5; float ln = smoothstep(th + fw, th - fw, f); vec3 ic = mix(vec3(.52, .54, .56), vec3(.70, .72, .73), w); ic = mix(ic, vec3(.030, .034, .045), ln); ic = mix(ic, vec3(.030, .034, .045), smoothstep(.10 + aa * 2., .10 - aa * 2., w)); ic = mix(ic, vec3(.030, .034, .045), smoothstep(.05, .02, abs(w - .985))); c = mix(c, ic, smoothstep(1. + aa * 2., 1. - aa * 2., w)); }
  c *= mix(.30, 1., smoothstep(-.10, .34, n.z)) * mix(.62, 1., smoothstep(.95, .35, n.y + .25)); gl_FragColor = vec4(c, 1.); }`;

export class Cyclops {
  constructor(scene, gltf) {
    const P = parts(gltf); this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.mat = shadowMaterial({ ao: true, rim: .50, scale: 1.0, bone: .86, near: 0, fogK: .25, flat: .62, swirl: [EYE.x - HINGE.x, EYE.y - HINGE.y], side: THREE.DoubleSide }); const dis = this.mat.uniforms.uDissolve;
    const flow = (p, n, o) => { o.set(-(p.y - EYE.y), p.x, -.55).normalize().multiplyScalar(.95).addScaledVector(n, .1); }, keep = (p, n) => p.z < .74 && !(Math.hypot(p.x, p.y - EYE.y) < .60 && p.z > .3);
    const half = (g) => { const h = new THREE.Group(); h.position.copy(HINGE); g.translate(-HINGE.x, -HINGE.y, -HINGE.z); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.castShadow = true; const back = (f) => (p, n, o) => { p.add(HINGE); const r = f(p, n, o); p.sub(HINGE); return r; }; h.add(m, furMesh(g, 460, { len: [.16, .52], w: .030, out: .42, flow: back(flow), keep: back(keep), dissolve: dis })); this.root.add(h); return h; };
    this.up = half(P.up); this.low = half(P.low); const ball = new THREE.SphereGeometry(R, 48, 32); this.iris = new FxMaterial({ raw: true, uniforms: { uTime: shared.uTime, uLook: { value: new THREE.Vector2() }, uRage: { value: 0 }, uDissolve: dis }, vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: IRIS });
    this.eye = new THREE.Group(); this.eye.position.copy(EYE).sub(HINGE); this.up.add(this.eye); const e = new THREE.Mesh(ball, this.iris); e.frustumCulled = false; this.eye.add(e); this.lidM = shadowMaterial({ rim: .5, scale: 2.2, near: 0, fogK: .25, flat: .5, side: THREE.DoubleSide }); this.lidM.uniforms.uDissolve = dis; const cap = new THREE.SphereGeometry(R * 1.045, 40, 14, 0, Math.PI * 2, 0, Math.PI * .505); this.lids = [1, -1].map((s) => { const l = new THREE.Mesh(cap, this.lidM); l.frustumCulled = false; l.userData.s = s; if (s < 0) l.scale.y = -1; this.eye.add(l); return l; });
    this.dis = 1; this.disTo = 1; this.k = 7; this.open = 0; this.openTo = 0; this.jaw = 0; this.jawTo = 0; this.jk = 14; this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.roll = 0; this.scale = 1; this.t = 0; this.shake = 0; this.rage = 0;
  }
  show(pos, yaw, scale) { this.pos.copy(pos); this.yaw = yaw; this.scale = scale; this.dis = 1; this.disTo = 0; this.k = 7; this.open = this.openTo = 0; this.jaw = this.jawTo = 0; this.pitch = this.roll = this.shake = this.rage = 0; }
  hide(k = 6) { this.disTo = 1; this.k = k; }
  get on() { return this.root.visible; }
  update(dt) {
    this.t += dt; this.dis = damp(this.dis, this.disTo, this.k, dt); const vis = this.dis < .97; this.root.visible = vis; if (!vis) return; this.open = damp(this.open, this.openTo, 13, dt); this.jaw = damp(this.jaw, this.jawTo, this.jk, dt); this.shake = damp(this.shake, 0, 6, dt); const u = this.mat.uniforms; u.uDissolve.value = this.dis; const s = this.shake;
    this.root.position.copy(this.pos); this.root.position.x += noise1(this.t * 30, 1) * .12 * s; this.root.position.y += noise1(this.t * 30, 2) * .12 * s + Math.sin(this.t * 1.7) * .03 * this.scale; this.root.rotation.set(this.pitch, this.yaw, this.roll + noise1(this.t * .6, 3) * .05, 'YXZ'); this.root.scale.setScalar(this.scale); this.low.rotation.x = this.jaw * .66; this.up.rotation.x = -this.jaw * .36;
    const o = clamp(this.open, 0, 1.15); this.lids[0].rotation.x = -o * 1.12; this.lids[1].rotation.x = o * .98; this.iris.uniforms.uRage.value = this.rage; this.iris.uniforms.uLook.value.set(noise1(this.t * .8, 5) * .25, -.15 + noise1(this.t * .7, 6) * .2);
  }
}
