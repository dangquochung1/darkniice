// Những con mắt: đĩa xanh nhạt phát sáng, đồng tử đen nhỏ, quầng mí tối. Tất cả vẽ chung 1 lần.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { damp, noise1, clamp } from '../core/util.js';

const MAX = 180; const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
export class EyeField {
  constructor(scene) {
    this.list = []; const base = new THREE.PlaneGeometry(2, 2), g = this.g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position);
    this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4); this.c = new Float32Array(MAX * 4); for (const [n, arr] of [['aA', this.a], ['aB', this.b], ['aC', this.c]]) { const at = new THREE.InstancedBufferAttribute(arr, 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); }
    g.instanceCount = 0; this.time = 0;
    const m = new FxMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec4 aA, aB, aC; varying vec2 vP; varying vec4 vB, vC; void main(){ vP = position.xy * 1.55; vB = aB; vC = aC; vec4 mv = viewMatrix * vec4(aA.xyz, 1.); float s = sin(aC.x), c = cos(aC.x); mv.xy += mat2(c, s, -s, c) * position.xy * 1.55 * aA.w; mv.z += aC.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`varying vec2 vP; varying vec4 vB, vC; // vB: open, lookx, looky, glow
        void main(){
          float open = vB.x, r = length(vP), aa = fwidth(r) * .9 + .002; vec2 p = vP;
          float x2 = p.x * p.x, almond = smoothstep(.80, .50, open);      // mở nửa chừng thì khóe mắt nhọn lại
          float lidU = open * 1.12 * mix(sqrt(max(0., 1. - x2 * .82)), max(0., 1.08 - x2), almond), lidD = open * 1.02 * mix(sqrt(max(0., 1. - x2 * .90)), max(0., 1.02 - x2), almond);
          float slit = smoothstep(aa, -aa, p.y - lidU) * smoothstep(aa, -aa, -p.y - lidD) * step(.01, open);
          float ball = smoothstep(.97 + aa, .97 - aa, r) * slit;
          vec2 look = vB.yz; float pr = length(p - look * .34);
          float pup = smoothstep(.232 + aa, .232 - aa, pr); float ring = smoothstep(.075 + aa, .065 - aa, abs(pr - .235));
          vec3 col = mix(vec3(.30,.50,.68), vec3(.56,.77,.92), smoothstep(1., .30, r - look.y * .1));
          col *= .86 + .14 * smoothstep(-.9, .6, p.y); col = mix(col, vec3(.35,.52,.68), ring * .45);
          col = mix(col, vec3(.006,.012,.022), pup); col = mix(col, vec3(.10,.17,.25), smoothstep(.070 + aa, .070 - aa, pr) * .8);
          col *= 1. + vB.w * 1.1 * (1. - pup);
          col = mix(col, vec3(.42,.62,.76), smoothstep(.10, -.02, lidU - p.y) * .45);
          float halo = smoothstep(1.5, .92, r) * .92 * smoothstep(0., .25, open + .12);
          // hốc mắt: vành tối sát tròng, rồi mí dưới xám xanh như trong tranh
          vec2 e = vec2(p.x * 1.02, (p.y + .13) * .93); float er = length(e), lid = smoothstep(1.08 - aa, 1.08 + aa, r) * smoothstep(1.32 + aa, 1.32 - aa, er) * smoothstep(.55, -.35, p.y + abs(p.x) * .25) * smoothstep(.9, 1., vC.w) * smoothstep(.05, .5, open);
          float a = max(ball, max(halo * vC.w, lid * .95)) * vC.z;
          vec3 c = mix(mix(vec3(.008,.014,.027), vec3(.034,.070,.104) * (.8 + .5 * smoothstep(1.30, 1.16, er)), lid), col, ball); if (a < .01) discard; gl_FragColor = vec4(c, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
  }
  /** Tạo một mắt. parent: Object3D (tùy chọn) để gắn theo; pos: toạ độ cục bộ hoặc thế giới. */
  add(o) { const e = { pos: new THREE.Vector3().copy(o.pos), parent: o.parent ?? null, r: o.r ?? .3, open: 0, want: o.open ?? 1, look: new THREE.Vector3(), lx: 0, ly: 0, glow: o.glow ?? 0, alpha: 1, halo: o.halo ?? 1, bias: o.bias ?? 0, tilt: o.tilt ?? 0, speed: o.speed ?? 9, seed: Math.random() * 100, blink: Math.random() * 5 + 1, dead: false, target: o.target ?? null, scale: 1, world: new THREE.Vector3() }; if (this.list.length < MAX) this.list.push(e); return e; }
  remove(e) { e.want = 0; e.dying = true; }
  update(dt, cam, focus) {
    this.time += dt; _r.setFromMatrixColumn(cam.matrixWorld, 0); _u.setFromMatrixColumn(cam.matrixWorld, 1); let w = 0; const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const e = L[i]; e.blink -= dt; if (e.blink < -.12) e.blink = 1.5 + Math.random() * 6; const want = e.blink < 0 && !e.dying ? Math.min(.05, e.want) : e.want; e.open = damp(e.open, want, e.blink < 0 ? 40 : e.speed, dt); if (e.dying && e.open < .02) continue; L[w] = e;
      if (e.parent) { e.parent.updateWorldMatrix(true, false); _v.copy(e.pos).applyMatrix4(e.parent.matrixWorld); e.pscale = e.parent.matrixWorld.getMaxScaleOnAxis(); } else { _v.copy(e.pos); e.pscale = 1; } e.world.copy(_v);
      const t = e.target || focus; if (t) { _c.copy(t).sub(_v).normalize(); const lx = _c.dot(_r), ly = _c.dot(_u); e.lx = damp(e.lx, clamp(lx, -1, 1) + noise1(this.time * 1.7, e.seed) * .12, 7, dt); e.ly = damp(e.ly, clamp(ly, -1, 1) + noise1(this.time * 1.3, e.seed + 9) * .12, 7, dt); }
      const j = w * 4; this.a[j] = _v.x; this.a[j + 1] = _v.y; this.a[j + 2] = _v.z; this.a[j + 3] = e.r * e.pscale * e.scale; this.b[j] = e.open; this.b[j + 1] = e.lx; this.b[j + 2] = e.ly; this.b[j + 3] = e.glow; this.c[j] = e.tilt; this.c[j + 1] = e.bias * e.pscale; this.c[j + 2] = e.alpha; this.c[j + 3] = e.halo; w++;
    }
    L.length = w; this.g.instanceCount = w; for (const k of ['aA', 'aB', 'aC']) this.g.attributes[k].needsUpdate = true;
  }
}
