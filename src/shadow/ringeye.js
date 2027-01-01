// Mắt vòng nét cọ của ảnh 6: đĩa mực nhiều vòng đồng tâm, giữa là con mắt trắng có tròng xám.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { NOISE } from '../core/glsl.js';
import { shared } from './materials.js';
import { damp, rand } from '../core/util.js';

const MAX = 24;
export class RingEyes {
  constructor(scene) {
    this.A = new Float32Array(MAX * 4); this.B = new Float32Array(MAX * 4); const b = new THREE.PlaneGeometry(2, 2), g = this.g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.attributes.position); for (const [n, a] of [['aA', this.A], ['aB', this.B]]) { const at = new THREE.InstancedBufferAttribute(a, 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); } g.instanceCount = 0; this.list = [];
    this.look = { value: new THREE.Vector3() }; const m = new FxMaterial({ raw: true, transparent: true, depthWrite: false, uniforms: { uTime: shared.uTime, uLook: this.look }, vertexShader: `attribute vec4 aA, aB; uniform vec3 uLook; varying vec2 vP, vL; varying vec4 vB; void main(){ vec4 mv = viewMatrix * vec4(aA.xyz, 1.); vec3 t = (viewMatrix * vec4(uLook, 1.)).xyz; vL = normalize(t - mv.xyz).xy; vP = position.xy; vB = aB; mv.xy += position.xy * aA.w; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vP, vL; varying vec4 vB; uniform float uTime; void main(){
        float open = vB.x, sd = vB.y, k = vB.z, a = atan(vP.y, vP.x), r = length(vP) / max(k, .01), aa = fwidth(r) * 1.2 + .002; vec2 e = vec2(cos(a), sin(a)); float R = .90 + (vnoise(e * 3.1 + sd * 9.) - .5) * .10 + (vnoise(vec2(a * 13., sd * 7.)) - .5) * .10; float A = smoothstep(R + aa, R - aa, r); if (A < .01) discard;
        vec3 ink = vec3(.016, .020, .030), paper = vec3(.94, .955, .965), c = ink;
        // vòng cọ: đường sáng mảnh đứt quãng, thưa dần ra ngoài
        float q = (r - .36) * 8.2 + (vnoise(e * 1.6 + sd * 5.) - .5) * .55 + (vnoise(vec2(a * 9., r * 5. + sd * 9.)) - .5) * .16, id = floor(q), f = abs(fract(q) - .5), fw = fwidth(q) + .01, th = mix(.15, .05, smoothstep(.4, .95, r)), on = step(.40, vnoise(vec2(a * 2.6 + id * 7.1 + uTime * .5 * (mod(id, 2.) * 2. - 1.), id * 3.3 + sd * 11.))); if (r > .37) c = mix(c, vec3(.62, .68, .72), smoothstep(th + fw, th - fw, f) * on);
        // con mắt
        vec2 p = vP / max(k, .01); float y = abs(p.y) / max(.36 * sqrt(max(0., 1. - pow(p.x / .36, 2.))) * open, .001); if (r < .36 && open > .02) { float in_ = smoothstep(1. + aa * 3., 1. - aa * 3., y); vec2 ip = p - vL * .085; float ir = length(ip); vec3 w = paper; w = mix(w, vec3(.36, .39, .42), smoothstep(.185 + aa, .185 - aa, ir)); w = mix(w, vec3(.60, .64, .67), smoothstep(.185 + aa, .185 - aa, ir) * step(.5, vnoise(vec2(atan(ip.y, ip.x) * 7., ir * 14. + sd)))); w = mix(w, ink, smoothstep(.022 + aa, .022 - aa, abs(ir - .180))); w = mix(w, paper, smoothstep(.085 + aa, .085 - aa, ir)); w = mix(w, ink, smoothstep(.052 + aa, .052 - aa, ir)); c = mix(ink, w, in_); }
        gl_FragColor = vec4(c + vB.w * vec3(.5, .6, .65), A * .985); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** at(out): hàm đặt vị trí mỗi khung. Trả về đối tượng có close(). */
  add(at, r, o = {}) { const e = { at, r, k: 0, to: 1, open: 0, openTo: 1, seed: Math.random(), wait: o.wait ?? 0, p: new THREE.Vector3(), blink: rand(1, 4), glow: 0 }; e.close = () => { e.to = 0; e.openTo = 0; }; if (this.list.length < MAX) this.list.push(e); return e; }
  update(dt) {
    let w = 0; const L = this.list; for (let i = 0; i < L.length; i++) { const e = L[i]; if ((e.wait -= dt) > 0) { L[w++] = e; const j = (w - 1) * 4; this.A[j + 3] = 0; continue; } e.k = damp(e.k, e.to, e.to ? 11 : 9, dt); if (!e.to && e.k < .03) continue; e.blink -= dt; if (e.blink < -.10) e.blink = rand(1.4, 4); e.open = damp(e.open, e.blink < 0 ? 0 : e.openTo * (e.k > .5 ? 1 : 0), e.blink < 0 ? 40 : 14, dt); e.glow = damp(e.glow, 0, 6, dt); e.at(e.p); L[w] = e; const j = w * 4; this.A[j] = e.p.x; this.A[j + 1] = e.p.y; this.A[j + 2] = e.p.z; this.A[j + 3] = e.r; this.B[j] = e.open; this.B[j + 1] = e.seed; this.B[j + 2] = e.k; this.B[j + 3] = e.glow; w++; }
    L.length = w; this.g.instanceCount = w; this.mesh.visible = w > 0; if (w) { this.g.attributes.aA.needsUpdate = true; this.g.attributes.aB.needsUpdate = true; }
  }
}
