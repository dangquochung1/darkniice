// Bối cảnh: sân đền hoang trên đỉnh đồi trong sương sớm, ngược sáng như bức tranh gốc.
import * as THREE from 'three';
import { FxMaterial } from '../core/grade.js';
import { mergeGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';
import { NOISE, noiseUniform } from '../core/glsl.js';
import { TAU, lerp, smooth, clamp } from '../core/util.js';

export const ARENA_R = 15.5;               // bán kính sân đấu
export const COURT_R = 9.5;                // sân lát đá
const HORIZON = new THREE.Color('#dbeaf0');

// ---- số ngẫu nhiên có hạt giống để cảnh luôn giống nhau mỗi lần mở
let _s = 7; const rnd = () => { _s = (_s * 16807) % 2147483647; return _s / 2147483647; };
const rr = (a, b) => a + rnd() * (b - a);

const hnoise = (x, z) => Math.sin(x * .13 + 1.7) * Math.cos(z * .11 - .6) * .6 + Math.sin(x * .31 - z * .27) * .25 + Math.sin(x * .7 + z * .9) * .06;
/** Độ cao mặt đất tại (x, z). Trong sân thì phẳng tuyệt đối để chiến đấu không bị lệch. */
export function groundHeight(x, z) {
  const r = Math.hypot(x, z);
  const rise = smooth(ARENA_R - .5, 26, r) * (.35 + hnoise(x, z) * 1.3);
  const drop = Math.max(0, r - 27); return rise - drop * drop * .035;
}

function canvasTex(w, h, draw, opt = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opt.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8;
  if (opt.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export class World {
  constructor(scene, tex) {
    this.scene = scene; this.time = { value: 0 }; this.gloom = { value: 0 };
    this.root = new THREE.Group(); scene.add(this.root);
    scene.fog = new THREE.FogExp2(HORIZON.getHex(), 0.0125);
    this.walls = []; this.mono = { value: 0 }; this.voidK = 0; this.paleK = 0; this.hazes = []; this.veiled = this.hazeOff = false;
    this._sky(tex.pano); this._lights(); this._ground(tex.stone); this._grass(); this._walls(); this._torii(); this._lanterns(); this._tree(); this._posts(); this._petals(); this._mist(); this._hills();
  }

  // ------------------------------------------------------------------ bầu trời
  _sky(pano) {
    const m = this.skyMat = new FxMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { tPano: { value: pano }, uTime: this.time, uGloom: this.gloom, uMoonDir: { value: new THREE.Vector3(.325, .385, -.865).normalize() } },
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: NOISE + /* glsl */`
        varying vec3 vD; uniform sampler2D tPano; uniform float uTime, uGloom; uniform vec3 uMoonDir;
        void main(){
          vec3 d = normalize(vD); float el = asin(clamp(d.y, -1., 1.)) * 57.2958, az = atan(d.x, -d.z) / 3.14159265;
          float u = abs(az) < .5 ? .5 + az : (az > 0. ? 1.5 - az : -.5 - az);
          float v = clamp((el + 5.0) / 58.0, .004, .996);
          vec3 p = texture2D(tPano, vec2(u, v)).rgb;
          float l = dot(p, vec3(.3,.59,.11));
          // mây trôi chậm phía trên
          vec2 q = d.xz / (abs(d.y) + .22);
          float c = fbm(q * 1.6 + vec2(uTime * .006, uTime * .003)); float c2 = fbm(q * 4.2 - vec2(uTime * .011, 0.));
          vec3 top = mix(vec3(.050,.125,.205), vec3(.30,.48,.58), smoothstep(.35,.78,c * .72 + c2 * .28));
          vec3 col = mix(p, top, smoothstep(34., 56., el));
          // trăng khổng lồ mờ sau sương
          float a = acos(clamp(dot(d, uMoonDir), -1., 1.)) * 57.2958;
          vec3 side = normalize(cross(uMoonDir, vec3(0.,1.,0.))); vec2 mp = vec2(dot(d, side), dot(d, cross(side, uMoonDir))) * 9.0;
          float crater = fbm(mp * 1.7 + 3.1);
          float disc = smoothstep(10.6, 10.25, a);
          vec3 moon = mix(vec3(.74,.86,.92), vec3(1.10,1.16,1.18), smoothstep(.28,.62,crater));
          float veil = smoothstep(.30,.72, fbm(q * 1.1 + vec2(uTime * .01, 0.))) * .55 + smoothstep(26., 12., el) * .35;
          col = mix(col, moon, disc * (1. - veil * .75));
          col += vec3(.42,.58,.66) * (exp(-max(a - 10.3, 0.) * .16) * .34 + exp(-max(a - 10.3, 0.) * .045) * .16) * (1. - disc);
          // chân trời sáng rực như tranh gốc
          col = mix(col, vec3(.86,.94,.97), exp(-max(el + 2., 0.) * .17) * .72);
          // khi quái hiện nguyên hình, trời tối sầm lại
          vec3 dark = mix(vec3(.020,.045,.085), vec3(.10,.19,.27), smoothstep(.3,.8,c)) + col * .10;
          col = mix(col, dark, uGloom * (1. - disc * .35));
          gl_FragColor = vec4(col, 1.);
        }` });
    const s = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; this.root.add(s); this.sky = s;
  }

  _lights() {
    this.hemi = new THREE.HemisphereLight('#cfe6f2', '#27455c', 1.75); this.root.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#f3fbff', 2.1);
    sun.position.set(5, 15, -17); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
    const c = sun.shadow.camera; c.left = -15; c.right = 15; c.top = 15; c.bottom = -15; c.near = 1; c.far = 60;
    this.root.add(sun, sun.target);
    this.fill = new THREE.DirectionalLight('#9cc6dc', .55); this.fill.position.set(-6, 7, 12); this.root.add(this.fill);
  }

  // ------------------------------------------------------------------ mặt đất
  _ground(stone) {
    const g = new THREE.CircleGeometry(60, 160, 0, TAU);
    // chia lại lưới theo vòng tròn để có đủ đỉnh
    const rings = 90, seg = 140, pos = [], uv = [], idx = [];
    for (let i = 0; i <= rings; i++) { const r = 62 * (i / rings) ** 1.35; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, groundHeight(x, z), z); uv.push(x, z); } }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.dispose(); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    stone.wrapS = stone.wrapT = THREE.RepeatWrapping; stone.anisotropy = 8;
    const m = new THREE.MeshLambertMaterial({ map: stone });
    m.onBeforeCompile = (s) => {
      s.uniforms.uGloom = this.gloom; Object.assign(s.uniforms, noiseUniform);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uGloom;' + NOISE)
        .replace('#include <map_fragment>', /* glsl */`
          float r = length(vW.xz); float n = fbm(vW.xz * .55), n2 = fbm(vW.xz * 2.7 + 4.);
          vec3 st = texture2D(map, vW.xz * vec2(.188, .2175) + vec2(.31, .37)).rgb; float l = dot(st, vec3(.3,.59,.11));
          st = mix(vec3(l), st, .55) * mix(.62, 1.02, n) * vec3(.72,.86,.96);
          st = mix(st, vec3(.045,.10,.115), smoothstep(.52,.72,n2) * .55 * smoothstep(3., 9., r));
          vec3 soil = mix(vec3(.020,.048,.066), vec3(.070,.135,.150), n2) * (.75 + .5 * n);
          float ring = r + (n - .5) * 4.2 + (n2 - .5) * 1.6;
          diffuseColor.rgb = mix(st, soil, smoothstep(8.4, 9.8, ring));
          // vòng họa tiết chìm giữa sân
          float ang = atan(vW.z, vW.x); float rg = smoothstep(.055,.02,abs(r - 4.6)) + smoothstep(.04,.015,abs(r - 5.0)) + smoothstep(.035,.01,abs(r - 1.55));
          rg += smoothstep(.035,.012,abs(mod(ang + .3927 * .5, .3927) - .19635) * r) * step(4.6, r) * step(r, 5.0);
          diffuseColor.rgb *= 1. - .42 * clamp(rg, 0., 1.) * smoothstep(.25,.5,n + .1);`);
    };
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; this.root.add(mesh); this.ground = mesh;
  }

  // ------------------------------------------------------------------ cỏ
  _grass() {
    const N = 26000, seg = 3, pos = [], idx = [];
    for (let i = 0; i <= seg; i++) { const t = i / seg, w = (1 - t ** 1.6) * .5; pos.push(-w, t, 0, w, t, 0); }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const A = new Float32Array(N * 4), B = new Float32Array(N * 4); let k = 0;
    for (let tries = 0; k < N && tries < N * 8; tries++) {
      const r = Math.sqrt(rnd()) * 40, a = rnd() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const clump = Math.sin(x * .9 + 1.3) * Math.cos(z * .8) * .5 + Math.sin(x * .33 - z * .41) * .5;
      const edge = r + clump * 1.5;
      if (edge < COURT_R + .1 && !(rnd() < .012 && r > 3)) continue;
      if (rnd() > .55 + clump * .45 + (r > 16 ? .2 : 0)) continue;
      const small = edge < COURT_R + 1.4; const h = small ? rr(.10, .28) : rr(.28, .62) * (1 + smooth(14, 22, r) * .9);
      A.set([x, groundHeight(x, z) - .02, z, rnd() * TAU], k * 4); B.set([h, rr(.018, .042) * (h > .6 ? 1.35 : 1), rr(.15, .75), rnd()], k * 4); k++;
    }
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(A.subarray(0, k * 4), 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(B.subarray(0, k * 4), 4)); g.instanceCount = k;
    this.push = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)) };
    const m = this.grassMat = new FxMaterial({
      side: THREE.DoubleSide, fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: this.time, uPush: this.push, uGloom: this.gloom },
      vertexShader: NOISE + /* glsl */`
        attribute vec4 aP, aQ; uniform float uTime; uniform vec4 uPush[6]; varying float vT, vR, vG;
        #include <fog_pars_vertex>
        void main(){
          float t = position.y; vT = t; vR = aQ.w; float h = aQ.x;
          vec3 dir = vec3(cos(aP.w), 0., sin(aP.w)); vec3 root = aP.xyz;
          float gust = vnoise(root.xz * .16 + vec2(uTime * .55, uTime * .23)); vG = gust;
          vec2 wind = vec2(.75, .30) * (gust - .32) * 1.15 + vec2(sin(uTime * 2.1 + root.x * 3. + aQ.w * 6.), cos(uTime * 1.7 + root.z * 2.)) * .05;
          vec2 bend = dir.zx * vec2(1., -1.) * aQ.z * .35 + wind;
          for (int i = 0; i < 6; i++) { vec2 e = root.xz - uPush[i].xz; float q = length(e); float f = smoothstep(uPush[i].w, 0., q); bend += normalize(e + 1e-4) * f * 1.6; }
          float L = min(length(bend), 1.35); bend *= L / max(length(bend), 1e-4);
          vec3 p = root + dir * position.x * aQ.y; p.xz += bend * t * t * h; p.y += t * h * (1. - .30 * L * t);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        varying float vT, vR, vG; uniform float uGloom;
        #include <common>
        #include <fog_pars_fragment>
        void main(){
          vec3 a = vec3(.012,.030,.046), b = mix(vec3(.085,.185,.215), vec3(.22,.36,.39), vR * vR);
          vec3 c = mix(a, b, vT * vT * (.65 + vG * .8)) + vec3(.20,.29,.31) * smoothstep(.62, 1., vT) * vG * .55;
          c *= 1. - uGloom * .55; gl_FragColor = vec4(c, 1.);
          #include <fog_fragment>
        }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.root.add(mesh);
  }

  // ------------------------------------------------------------------ tường đổ
  _walls() {
    const plaster = canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#aebfc6'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h, r = rr(4, 60); c.fillStyle = rnd() < .5 ? `rgba(40,66,84,${rr(.01, .05)})` : `rgba(225,238,242,${rr(.01, .05)})`; c.beginPath(); c.ellipse(x, y, r, r * rr(.3, 1), rnd() * 3, 0, TAU); c.fill(); }
      for (let i = 0; i < 90; i++) { const x = rnd() * w, l = rr(60, 380); const g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, `rgba(18,36,52,${rr(.12, .42)})`); g.addColorStop(1, 'rgba(18,36,52,0)'); c.fillStyle = g; c.fillRect(x, 0, rr(3, 26), l); }
      const g = c.createLinearGradient(0, h * .55, 0, h); g.addColorStop(0, 'rgba(14,32,44,0)'); g.addColorStop(1, 'rgba(14,32,44,.78)'); c.fillStyle = g; c.fillRect(0, h * .55, w, h * .45);
      c.lineCap = 'round';
      for (let i = 0; i < 26; i++) { let x = rnd() * w, y = rnd() * h; c.strokeStyle = `rgba(16,30,42,${rr(.35, .8)})`; c.lineWidth = rr(.8, 2.6); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += rr(-26, 26); y += rr(4, 30); c.lineTo(x, y); } c.stroke(); }
      for (let i = 0; i < 9; i++) { const x = rnd() * w, y = rnd() * h * .8, r = rr(14, 58); c.fillStyle = '#5f7079'; c.beginPath(); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, q = r * rr(.6, 1.1); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .7); } c.fill(); c.strokeStyle = 'rgba(20,34,46,.7)'; c.lineWidth = 2; for (let k = -2; k < 3; k++) { c.beginPath(); c.moveTo(x - r * .7, y + k * 8); c.lineTo(x + r * .7, y + k * 8 + rr(-3, 3)); c.stroke(); } }
    }, { repeat: true });
    const wood = [], roof = [], body = [];
    const box = (w, h, d, x, y, z, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); const m = new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z); g.applyMatrix4(m); return g; };
    const spec = [[-Math.PI * .5 - .62, 7.6, 3.1], [-Math.PI * .5 + .62, 7.6, 3.2], [Math.PI + .12, 8.4, 2.9], [-.12, 8.4, 3.0], [Math.PI * .5 + .95, 6.4, 2.7], [Math.PI * .5 - .95, 6.4, 2.8]];
    for (const [ang, len, H] of spec) {
      const R = 13.6, cx = Math.cos(ang) * R, cz = Math.sin(ang) * R, inward = new THREE.Vector3(-Math.cos(ang), 0, -Math.sin(ang));
      const M = new THREE.Matrix4().makeRotationY(Math.atan2(inward.x, inward.z)).setPosition(cx, 0, cz);
      const n = 26, D = .34, topY = [], seed = rr(0, 9); const breakL = rr(.0, .10), breakR = rr(.88, 1.0), notch = rr(.3, .7), nw = rr(.05, .11);
      for (let i = 0; i <= n; i++) { const t = i / n; let y = H; const dn = Math.abs(t - notch); if (dn < nw) y -= (1 - dn / nw) ** .6 * H * .42; if (t < breakL + .05) y -= (1 - t / (breakL + .05)) * H * .5; if (t > breakR - .05) y -= ((t - breakR + .05) / (1.05 - breakR)) * H * .55; y += y < H - .02 ? Math.sin(i * 7.3 + seed) * .13 : 0; topY.push(y); }
      // thân tường có mép gãy
      const pos = [], uv = [], idx = []; const quad = (a, b, c, d, ua, ub, uc, ud) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(...ua, ...ub, ...uc, ...ud); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      for (let i = 0; i < n; i++) {
        const x0 = (i / n - .5) * len, x1 = ((i + 1) / n - .5) * len, y0 = topY[i], y1 = topY[i + 1], u0 = (x0 + len) / 6 + seed, u1 = (x1 + len) / 6 + seed;
        for (const s of [1, -1]) { const z = D / 2 * s; const A = [x0, -.2, z], B = [x1, -.2, z], C = [x1, y1, z], E = [x0, y0, z]; const ua = [u0, 0], ub = [u1, 0], uc = [u1, y1 / 3.2], ud = [u0, y0 / 3.2]; s > 0 ? quad(A, B, C, E, ua, ub, uc, ud) : quad(B, A, E, C, ub, ua, ud, uc); }
        quad([x0, y0, D / 2], [x1, y1, D / 2], [x1, y1, -D / 2], [x0, y0, -D / 2], [u0, .5], [u1, .5], [u1, .56], [u0, .56]);
      }
      for (const [x, y, s] of [[-len / 2, topY[0], -1], [len / 2, topY[n], 1]]) { const a = [x, -.2, D / 2], b = [x, -.2, -D / 2], c = [x, y, -D / 2], d = [x, y, D / 2]; s > 0 ? quad(a, b, c, d, [0, 0], [.06, 0], [.06, .8], [0, .8]) : quad(b, a, d, c, [0, 0], [.06, 0], [.06, .8], [0, .8]); }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals(); bg.applyMatrix4(M); body.push(bg);
      // cột gỗ và xà
      for (let i = 0; i <= 4; i++) { const t = i / 4, x = (t - .5) * len * .985, j = Math.round(t * n), y = topY[j] + .02; wood.push(box(.2, y + .2, D + .10, x, y / 2 - .1, 0).applyMatrix4(M)); }
      wood.push(box(len, .16, D + .08, 0, .34, 0).applyMatrix4(M)); wood.push(box(len, .13, D + .06, 0, H * .52, 0, 0, rr(-.004, .004)).applyMatrix4(M));
      // mái ngói trên những đoạn còn nguyên
      for (let i = 0; i < n * 2; i++) {
        const t = (i + .5) / (n * 2), j = Math.floor(t * n), y = Math.min(topY[j], topY[j + 1] ?? 9); if (y < H - .03 || rnd() < .035) continue; const x = (t - .5) * len, w = len / (n * 2);
        for (const s of [1, -1]) { const c = new THREE.CylinderGeometry(w * .36, w * .40, .74, 7, 1, false); c.rotateX(Math.PI / 2 + s * .50); c.translate(x, y + .20, s * .30); roof.push(c.applyMatrix4(M)); const p = new THREE.BoxGeometry(w * 1.04, .05, .76); p.rotateX(s * .50); p.translate(x, y + .15, s * .30); roof.push(p.applyMatrix4(M)); }
        const cap = new THREE.CylinderGeometry(.11, .11, w * 1.05, 8); cap.rotateZ(Math.PI / 2); cap.translate(x, y + .42, 0); roof.push(cap.applyMatrix4(M));
      }
      this.walls.push({ center: new THREE.Vector3(cx, 0, cz).addScaledVector(inward, D / 2), normal: inward.clone(), tangent: new THREE.Vector3(inward.z, 0, -inward.x), len, height: H, angle: ang });
    }
    const add = (gs, mat) => { const m = new THREE.Mesh(mergeGeometries(gs.map((g) => g.index ? g.toNonIndexed() : g)), mat); m.castShadow = m.receiveShadow = true; this.root.add(m); return m; };
    add(body, this.wallMat = new THREE.MeshLambertMaterial({ map: plaster, color: '#d8e6ec' })); add(wood, new THREE.MeshLambertMaterial({ color: '#1c2c39' })); add(roof, new THREE.MeshLambertMaterial({ color: '#2a4254', flatShading: false }));
    // gạch ngói vụn dưới chân tường
    const rub = []; for (let i = 0; i < 90; i++) { const w = this.walls[(rnd() * 6) | 0], g = new THREE.DodecahedronGeometry(rr(.06, .24), 0); g.scale(1, rr(.4, .8), rr(.6, 1.2)); g.rotateY(rnd() * 6); const x = rr(-.55, .55) * w.len, z = rr(-.9, 1.1); g.translate(w.center.x + w.tangent.x * x + w.normal.x * z, .03, w.center.z + w.tangent.z * x + w.normal.z * z); rub.push(g); }
    add(rub, new THREE.MeshLambertMaterial({ color: '#5d7480', flatShading: true }));
  }

  _torii() {
    const red = [], blk = [], rope = [], paper = []; const P = (g, x, y, z, arr) => { g.translate(x, y, z); arr.push(g); };
    const Z = 0; for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(.25, .30, 6.2, 16); g.rotateZ(s * .045); P(g, s * 2.75, 3.0, Z, red); P(new THREE.CylinderGeometry(.37, .42, .85, 16), s * 2.88, .35, Z, blk); }
    const beam = (w, h, d, y, lift, arr, flare = 0) => { const n = 24, g = new THREE.BoxGeometry(w, h, d, n, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.abs(p.getX(i)) / (w / 2); p.setY(i, p.getY(i) + lift * t ** 2.4); if (flare && p.getY(i) > 0) p.setX(i, p.getX(i) * (1 + flare * t)); } g.computeVertexNormals(); P(g, 0, y, Z, arr); };
    beam(8.0, .30, .46, 6.12, .34, red); beam(8.6, .22, .66, 6.40, .42, blk, .02); beam(6.9, .30, .26, 4.72, 0, red); P(new THREE.BoxGeometry(.42, 1.0, .20), 0, 5.4, Z, red); P(new THREE.BoxGeometry(.62, .86, .10), 0, 5.42, .16, blk);
    for (const s of [-1, 1]) for (const k of [-1, 1]) P(new THREE.BoxGeometry(.16, .16, .5), s * 2.68 + k * .32, 4.72, Z, blk);
    // dây thừng shimenawa
    const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20 * 2 - 1; pts.push(new THREE.Vector3(t * 2.55, 4.42 - (1 - t * t) * .52, .02)); }
    const curve = new THREE.CatmullRomCurve3(pts); for (const o of [0, Math.PI]) { const q = []; for (let i = 0; i <= 90; i++) { const t = i / 90, p = curve.getPoint(t), a = t * 52 + o, r = .075 * Math.sin(t * Math.PI) ** .35 + .01; q.push(new THREE.Vector3(p.x, p.y + Math.cos(a) * r, p.z + Math.sin(a) * r)); } rope.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 180, .075, 6)); }
    for (let i = 0; i < 4; i++) { const t = .2 + i * .2, p = curve.getPoint(t); let y = p.y - .12; for (let k = 0; k < 4; k++) { const g = new THREE.PlaneGeometry(.17, .24); g.rotateZ(.25); P(g, p.x + (k % 2 ? .085 : -.02), y - .1, .09 + k * .004, paper); y -= .185; } }
    const grp = new THREE.Group(); grp.position.set(0, 0, -17.5); const add = (gs, mat) => { const m = new THREE.Mesh(mergeGeometries(gs.map((g) => g.index ? g.toNonIndexed() : g)), mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); };
    add(red, new THREE.MeshLambertMaterial({ color: '#7b3034' })); add(blk, new THREE.MeshLambertMaterial({ color: '#16222d' })); add(rope, new THREE.MeshLambertMaterial({ color: '#b9b49b' })); add(paper, new THREE.MeshLambertMaterial({ color: '#f2f8fa', side: THREE.DoubleSide, emissive: '#5a6a72' }));
    grp.position.y = groundHeight(0, -17.5) - .1; this.root.add(grp); this.torii = grp;
  }

  _lanterns() {
    const stone = [], glow = []; this.flames = [];
    const L = [[-6.6, -8.2], [6.6, -8.2], [-9.6, 5.6], [9.6, 5.6]];
    for (const [x, z] of L) {
      const y0 = groundHeight(x, z); const add = (g, y, ry = 0) => { g.rotateY(ry); g.translate(x, y0 + y, z); stone.push(g); };
      add(new THREE.CylinderGeometry(.42, .5, .24, 6), .1); add(new THREE.CylinderGeometry(.17, .23, 1.05, 10), .72); add(new THREE.CylinderGeometry(.40, .24, .20, 6), 1.33);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + TAU / 12; const g = new THREE.BoxGeometry(.07, .40, .07); g.translate(x + Math.cos(a) * .27, y0 + 1.62, z + Math.sin(a) * .27); stone.push(g); }
      add(new THREE.CylinderGeometry(.10, .62, .32, 6), 1.98); add(new THREE.CylinderGeometry(.60, .56, .07, 6), 1.83); const f = new THREE.SphereGeometry(.10, 8, 6); f.scale(1, 1.5, 1); add(f, 2.24);
      const c = new THREE.CylinderGeometry(.19, .19, .34, 6, 1, true); c.translate(x, y0 + 1.62, z); glow.push(c); this.flames.push(new THREE.Vector3(x, y0 + 1.62, z));
    }
    const m = new THREE.Mesh(mergeGeometries(stone.map((g) => g.toNonIndexed())), new THREE.MeshLambertMaterial({ color: '#6d838e', flatShading: true })); m.castShadow = m.receiveShadow = true; this.root.add(m);
    this.glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.9, 2.0, 2.6), side: THREE.DoubleSide }); this.root.add(new THREE.Mesh(mergeGeometries(glow), this.glowMat));
  }

  // ------------------------------------------------------------------ cây hoa trắng
  _tree() {
    const parts = [], tips = []; const grow = (p, d, len, rad, depth) => {
      const n = 5, pts = [p.clone()]; const q = p.clone(), dir = d.clone(); for (let i = 0; i < n; i++) { dir.x += rr(-.22, .22); dir.z += rr(-.22, .22); dir.y += rr(-.10, .14) + (depth > 1 ? .03 : 0); dir.normalize(); q.addScaledVector(dir, len / n); pts.push(q.clone()); }
      const curve = new THREE.CatmullRomCurve3(pts), segs = 8, rs = depth > 2 ? 5 : 8; const g = new THREE.TubeGeometry(curve, segs, 1, rs); const pos = g.attributes.position; for (let i = 0; i <= segs; i++) { const c = curve.getPointAt(i / segs), r = rad * lerp(1, .58, i / segs) * (depth === 0 ? 1 + .8 * Math.max(0, .25 - i / segs) * 3 : 1); for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; pos.setXYZ(k, c.x + (pos.getX(k) - c.x) * r, c.y + (pos.getY(k) - c.y) * r, c.z + (pos.getZ(k) - c.z) * r); } } g.computeVertexNormals(); parts.push(g);
      if (depth >= 2) for (let i = 1; i <= n; i++) if (rnd() < .92) tips.push([pts[i], depth]); if (depth >= 4) return;
      const kids = depth === 0 ? 4 : rnd() < .5 ? 3 : 2; for (let i = 0; i < kids; i++) { const nd = dir.clone(); const a = i / kids * TAU + rr(-.5, .5); const sp = depth === 0 ? .95 : .75; nd.x += Math.cos(a) * sp; nd.z += Math.sin(a) * sp; nd.y += rr(-.12, .32); nd.normalize(); grow(q, nd, len * rr(.62, .82), rad * .56, depth + 1); }
    };
    const base = new THREE.Vector3(-15.5, 0, -11.5); base.y = groundHeight(base.x, base.z) - .2; grow(base, new THREE.Vector3(.28, 1, .16), 3.1, .42, 0);
    const trunk = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ color: '#1a2733' })); trunk.castShadow = true; this.root.add(trunk);
    const tex = canvasTex(256, 256, (c) => { for (let i = 0; i < 26; i++) { const x = rr(40, 216), y = rr(40, 216), r = rr(13, 25), a0 = rnd() * 6, sh = rr(0, 1); for (let k = 0; k < 5; k++) { const a = a0 + k / 5 * TAU; c.save(); c.translate(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62); c.rotate(a); const g = c.createLinearGradient(-r * .6, 0, r * .6, 0); g.addColorStop(0, sh < .5 ? '#a9c8d8' : '#c6dbe6'); g.addColorStop(1, sh < .25 ? '#cfe1ea' : '#ffffff'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, r * .62, r * .42, 0, 0, TAU); c.fill(); c.restore(); } c.fillStyle = '#6f93a8'; c.beginPath(); c.arc(x, y, r * .16, 0, TAU); c.fill(); } });
    const N = tips.length * 7, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), null, N); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color(); let k = 0;
    for (const [p, d] of tips) for (let i = 0; i < 7; i++) { V.set(p.x + rr(-.55, .55), p.y + rr(-.35, .45), p.z + rr(-.55, .55)); E.set(rr(-1.2, 1.2), rnd() * 6.3, rr(-1, 1)); const s = rr(.38, .85) * (d > 3 ? .9 : 1); M.compose(V, Q.setFromEuler(E), S.setScalar(s)); im.setMatrixAt(k, M); const b = rr(.62, 1.05); im.setColorAt(k++, C.setRGB(b * .90, b * .98, b * 1.04)); }
    const bm = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .45, side: THREE.DoubleSide, emissive: '#5c7f93', emissiveIntensity: .55 }); bm.onBeforeCompile = (s) => { s.uniforms.uTime = this.time; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n float ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z; transformed.x += sin(uTime * 1.3 + ph) * .07; transformed.y += cos(uTime * 1.7 + ph) * .05;`); };
    im.material = bm; im.castShadow = false; im.frustumCulled = false; this.root.add(im);
  }

  // ------------------------------------------------------------------ cọc gỗ, bia mộ như góc dưới tranh gốc
  _posts() {
    const gs = []; const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d, 1, 4, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * rr(.88, 1.08)); g.computeVertexNormals(); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y + groundHeight(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); gs.push(g); };
    const cross = (x, z, h, ry, tilt) => { box(.22, h, .16, x, h * .45, z, 0, ry, tilt); box(.95, .12, .07, x, h * .72, z + .06, 0, ry, tilt + .10); box(.88, .11, .07, x, h * .46, z + .06, 0, ry, tilt - .05); };
    this.postSpots = [[-4.4, -12.6, 2.0, .2, .03], [5.4, -13.2, 1.7, -.2, -.06], [-8.6, -13.8, 1.9, .5, -.05], [9.4, -12.2, 1.5, -.5, .07], [-12.4, .8, 1.6, 1.3, .06], [12.2, 1.2, 1.7, -1.3, -.05]];
    for (const [x, z, h, ry, t] of this.postSpots) { cross(x, z, h, ry, t); box(.13, h * .8, .1, x + rr(.8, 1.4), h * .32, z + rr(-.4, .4), rr(-.1, .1), ry, rr(-.2, .2)); }
    for (let i = 0; i < 12; i++) { const a = rnd() * TAU, r = rr(17, 24), x = Math.cos(a) * r, z = Math.sin(a) * r; box(rr(.10, .16), rr(1.2, 2.2), .05, x, .7, z, rr(-.12, .12), rnd() * 3, rr(-.16, .16)); }
    const m = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshLambertMaterial({ color: '#22384a' })); m.castShadow = m.receiveShadow = true; this.root.add(m);
  }

  _petals() {
    const N = 260, g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(.066, .048, 2, 1); { const p = base.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * .35); }
    g.index = base.index; g.setAttribute('position', base.attributes.position); const A = new Float32Array(N * 4); for (let i = 0; i < N; i++) A.set([rr(-17, 17), rnd() * 9, rr(-17, 17), rnd()], i * 4); g.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = N;
    const m = new FxMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uTime: this.time, uGloom: this.gloom, uMono: this.mono }, vertexShader: /* glsl */`attribute vec4 aP; uniform float uTime; varying float vS; varying vec2 vQ; mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,s,0,-s,c);} mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s,0,1,0,s,0,c);} 
      void main(){ float t = uTime * (.42 + aP.w * .4); vec3 p = aP.xyz; p.y = mod(p.y - t, 9.0); p.x = mod(p.x + uTime * .55 + sin(t * 1.4 + aP.w * 40.) * .7 + 17., 34.) - 17.; p.z += cos(t * 1.1 + aP.w * 27.) * .8;
      vec3 q = ry(t * 2. + aP.w * 9.) * rx(t * 3.1 + aP.w * 20.) * position; vS = .72 + .38 * abs(sin(t * 3.1 + aP.w * 20.)); vQ = position.xy / vec2(.033, .024); gl_Position = projectionMatrix * viewMatrix * vec4(p + q * (1. + aP.w * .5), 1.); }`,
      fragmentShader: /* glsl */`varying float vS; varying vec2 vQ; uniform float uGloom, uMono; void main(){
        // cánh hoa: gốc nhọn, đầu tròn có khía; ở dạng H thì cháy thành tro đen
        float x = vQ.x, w = sqrt(max(0., 1. - x * x)) * mix(.30, 1., smoothstep(-1., .35, x)), d = min(w - abs(vQ.y), (.93 - x) * 1.4 + abs(vQ.y) * 1.1 - .10), a = clamp(d / max(fwidth(d), 1e-3) + .5, 0., 1.); if (a < .02) discard;
        gl_FragColor = vec4(mix(vec3(.80, .91, .97) * vS * (1. - uGloom * .4), vec3(.010, .012, .018), smoothstep(.25, .75, uMono)), a); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.root.add(mesh);
  }

  _mist() {
    const N = 26, g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv);
    const A = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const a = i / N * TAU + rr(-.2, .2), r = rr(17, 30); A.set([Math.cos(a) * r, rr(.2, 1.4), Math.sin(a) * r, rnd()], i * 4); } g.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = N;
    const m = new FxMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: this.time, uGloom: this.gloom }, vertexShader: /* glsl */`attribute vec4 aP; uniform float uTime; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = aP.w; vec3 c = aP.xyz; float a = uTime * .008 * (aP.w > .5 ? 1. : -1.); c.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * c.xz; vec4 mv = viewMatrix * vec4(c, 1.); mv.xy += position.xy * vec2(15. + aP.w * 9., 3.6 + aP.w * 2.4); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: NOISE + /* glsl */`varying vec2 vUv; varying float vS; uniform float uTime, uGloom; void main(){ vec2 p = vUv - .5; float n = fbm(vUv * vec2(3.5, 1.6) + vec2(uTime * .02 + vS * 10., vS * 7.)); float a = smoothstep(.5, .05, length(p * vec2(1., 1.05))) * smoothstep(.22, .72, n) * .42; gl_FragColor = vec4(mix(vec3(.80,.90,.94), vec3(.05,.10,.16), uGloom * .9), a); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -1; this.root.add(mesh); this.hazes.push(mesh);      // sương ở ngoài sân nên vẽ trước mọi hiệu ứng trong sân
  }

  /** Dải núi và rừng thông mờ dần trong sương để cảnh có chiều sâu. */
  _hills() {
    const layer = (R, base, amp, col, seed, trees) => { const n = 360, pos = [], idx = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; let h = base + amp * (Math.sin(a * 3 + seed) * .5 + Math.sin(a * 7 + seed * 2.1) * .3 + Math.sin(a * 17 + seed * 3.3) * .12); if (trees) h += Math.abs(((i * 3 + seed * 10) % 5) - 2.5) * trees * (Math.sin(a * 11 + seed) > -.2 ? 1 : .2); const x = Math.cos(a) * R, z = Math.sin(a) * R; pos.push(x, h, z, x, -40, z); if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new FxMaterial({ side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(col) }, uH: { value: base }, uGloom: this.gloom }, vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, fragmentShader: `varying float vY; uniform vec3 uC; uniform float uH, uGloom; void main(){ vec3 c = mix(vec3(.80,.90,.94), uC, smoothstep(uH - 13., uH + 5., vY)); gl_FragColor = vec4(mix(c, c * .12 + vec3(.01,.02,.04), uGloom), 1.); }` }); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -5; this.root.add(mesh); };
    layer(210, 9, 13, '#a9c6d4', 1.3, 0); layer(150, 2, 8, '#86aabd', 4.1, .5); layer(95, -5, 4.5, '#5f8aa0', 2.2, .9);
  }

  /** Bức tường gần điểm p nhất (để quái chui ra). */
  nearestWall(p, maxDist = 99) {
    let best = null, bd = maxDist; for (const w of this.walls) { const dx = p.x - w.center.x, dz = p.z - w.center.z; const along = clamp(dx * w.tangent.x + dz * w.tangent.z, -w.len * .4, w.len * .4), dist = Math.hypot(dx - w.tangent.x * along, dz - w.tangent.z * along); if (dist < bd) { bd = dist; best = { wall: w, along, dist }; } } return best;
  }

  update(dt, focus) {
    this.time.value += dt; const t = this.time.value; const f = .86 + Math.sin(t * 9) * .05 + Math.sin(t * 23.7) * .05; this.glowMat.color.setRGB(.9 * f, 2.0 * f, 2.6 * f);
    if (focus) { this.sun.target.position.set(focus.x * .6, 0, focus.z * .6); this.sun.position.set(5 + focus.x * .6, 15, -17 + focus.z * .6); }
    const g = this.gloom.value; this.hemi.intensity = lerp(1.75, .62, g); this.sun.intensity = lerp(2.1, .75, g); this.scene.fog.color.copy(HORIZON).lerp(_dark, g * .92).lerp(_void, this.voidK * (1 - this.paleK)).lerp(_pale, this.voidK * this.paleK); this.scene.fog.density = .0125 * (1 - .52 * this.voidK * this.paleK);
  }
  /** Ẩn sân đền khi đang ở trong vực tối; đèn vẫn giữ. */
  veil(on) { this.veiled = on; this._show(); }
  /** Sương vẽ sau cùng nên phải tắt trước khi mực dâng. */
  haze(on) { this.hazeOff = !on; this._show(); }
  _show() { for (const o of this.root.children) if (o.isMesh || o.isGroup) o.visible = !this.veiled && !(this.hazeOff && this.hazes.includes(o)); }
}
const _dark = new THREE.Color('#0a1622'), _void = new THREE.Color(.004, .007, .014), _pale = new THREE.Color('#c9cdd0');
