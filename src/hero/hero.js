// Cô bé: vật lý di chuyển, hòa dáng, chớp mắt, mặt nạ, tan biến.
import * as THREE from 'three';
import * as SkeletonUtils from '../../vendor/jsm/utils/SkeletonUtils.js';
import { Rig, Springs, L, N, mix } from './rig.js';
import { idle, ref, puppet, run, air, dash, CLIPS } from './poses.js';
import { dress, toonMaterial, outlineMaterial, heroUniforms } from './look.js';
import { FxMaterial } from '../core/grade.js';
import { shadowMaterial } from '../shadow/materials.js';
import { damp, dampAngle, clamp, lerp, wrapPi, noise1, rand } from '../core/util.js';
import { ARENA_R } from '../world/world.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const G = 19.5;
export function buildSprings(rig) { const s = new Springs(rig); s.collide('thighL', 'shinL', .085, { only: ['hem'] }); s.collide('thighR', 'shinR', .085, { only: ['hem'] }); s.collide('shinL', 'footL', .088, { only: ['hem'] }); s.collide('shinR', 'footR', .088, { only: ['hem'] }); s.collide('footL', 'toeL', .052, { only: ['hem'], ext: .5 }); s.collide('footR', 'toeR', .052, { only: ['hem'], ext: .5 }); s.collide('hips', 'chest', .135, { only: ['braid', 'sleeve'] }); s.collide('chest', 'neck', .092, { only: ['braid'] }); s.collideAt('chest', [.055, 1.12, .045], [.055, .88, .102], .122, { only: ['braid'] }); return s; }

export class Hero {
  constructor(scene, gltf, maskGltf, tex = {}) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root); this.model = gltf.scene; this.root.add(this.model); this.meshes = [];
    this.look = dress(this.model, tex); this.outlines = this.look.outlines; this.meshes = this.look.meshes; this.skin = this.meshes.find((m) => m.isSkinnedMesh); this.eyeB = [];
    this.model.traverse((o) => { if (o.isBone && (o.name === 'eyeL' || o.name === 'eyeR')) this.eyeB.push(o); }); this.gaze = new THREE.Vector2(); this.gazeAt = null; this.mood = { browSad: .55 }; this.faceNow = {};
    this.rig = new Rig(this.model); this.springs = buildSprings(this.rig);
    // mặt nạ cáo
    this.mask = new THREE.Group(); scene.add(this.mask); this.maskWear = 0; this.maskTo = 0; this.maskGlow = { value: 0 };
    if (maskGltf) {
      const C = { map: tex.maskT, noData: true, free: true, shade: [.80, .80, .92], shade2: [.60, .60, .78], rim: .12 }, M = { mask: toonMaterial(C), deco: toonMaterial({ ...C, side: THREE.DoubleSide }), glow: new FxMaterial({ transparent: true, depthWrite: false, uniforms: { uK: this.maskGlow }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vUv; uniform float uK; void main(){ vec2 p = (vUv - .5) * 2.; float r = length(p), a = fwidth(r) + .01, ring = smoothstep(.050 + a, .050 - a, abs(r - .20)); vec3 c = mix(vec3(1.25, 1.45, 1.6), vec3(.03, .06, .12), max(ring, smoothstep(.085 + a, .085 - a, r))); gl_FragColor = vec4(c, uK * smoothstep(.40 + a, .40 - a, r)); }' }) }, line = outlineMaterial({ color: 0x241c30, width: 1.3, noData: true, free: true });
      const all = []; maskGltf.scene.traverse((o) => { if (o.isMesh) all.push(o); }); for (const o of all) { const k = o.material.name; o.material = M[k]; o.castShadow = k !== 'glow'; o.frustumCulled = false; o.renderOrder = k === 'glow' ? 5 : 3; if (k === 'glow') this.maskEyes = o; if (k === 'mask') { const l = new THREE.Mesh(o.geometry, line); l.frustumCulled = false; l.renderOrder = 3; o.parent.add(l); } } this.mask.add(maskGltf.scene);
    }
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = Math.PI; this.wantYaw = Math.PI; this.speed = 0; this.grounded = true; this.jumps = 0; this.phase = 0; this.moving = false; this.turn = 0; this.time = 0;
    this.v = new Float32Array(N); this.b = new Float32Array(N); this.c = new Float32Array(N); this.clip = null; this.clipT = 0; this.clipW = 0; this.old = null; this.lock = 0; this.root_ = 0; this.dis = 0; this.disTo = 0; this.hidden = false; this.pose = 'normal'; this.wRef = 0; this.wPup = 0; this.wAir = 0; this.wRun = 0; this.wDash = 0; this.dashing = false; this.noGrav = 0; this.hist = []; this.blink = 2; this.lean = 0; this.maxSpeed = 4.7; this.sink = 0; this.sinkTo = 0; this.glide = 0; this.onStep = null; this.onLand = null;
  }
  bone(n) { return this.rig.bones[n].o; }
  bonePos(n, out) { return out.setFromMatrixPosition(this.bone(n).matrixWorld); }
  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  play(name, o = {}) { const c = CLIPS[name]; if (this.clip) { this.old = { c: this.clip, t: this.clipT, w: this.clipW }; } this.clip = c; this.clipT = 0; this.clipW = 0; this.clipSpeed = o.speed ?? 1; this.clipName = name; this.lock = o.lock ?? c.dur * .7; }
  stopClip() { if (this.clip) { this.old = { c: this.clip, t: this.clipT, w: this.clipW }; this.clip = null; } this.lock = 0; }
  get busy() { return this.lock > 0 || this.dashing; }
  face(yaw, k = 99) { this.wantYaw = yaw; if (k >= 99) this.yaw = yaw; }
  /** axis: hướng đi trong thế giới {x,z,any}. */
  move(dt, ax, control) {
    // glide > 0: đang lướt trong bóng, đi nhanh và bẻ lái gắt hơn chạy thường
    const want = control && ax.any && (this.glide || !this.busy) ? this.glide || this.maxSpeed : 0; const mvx = want ? ax.x * want : 0, mvz = want ? ax.z * want : 0; const k = this.glide ? 15 : this.grounded ? (want ? 11 : 9) : 3.2;
    if (!this.dashing) { this.vel.x = damp(this.vel.x, mvx + (this.push ? this.push.x : 0), k, dt); this.vel.z = damp(this.vel.z, mvz + (this.push ? this.push.z : 0), k, dt); }
    if (this.push) { this.push.multiplyScalar(Math.exp(-8 * dt)); if (this.push.lengthSq() < .01) this.push = null; }
    if (want) this.wantYaw = Math.atan2(ax.x, ax.z); const py = this.yaw; this.yaw = dampAngle(this.yaw, this.wantYaw, this.busy ? 18 : 12, dt); this.turn = damp(this.turn, clamp(wrapPi(this.yaw - py) / Math.max(dt, 1e-3) * .16, -1, 1), 8, dt);
    if (this.noGrav > 0) { this.noGrav -= dt; this.vel.y = damp(this.vel.y, 0, 16, dt); } else if (!this.grounded) this.vel.y -= G * dt * (this.vel.y < 0 ? 1.18 : 1);
    if (!this.dashing) this.pos.addScaledVector(this.vel, dt); if (this.pos.y <= 0 && this.vel.y <= 0) { if (!this.grounded) { const v = -this.vel.y; this.grounded = true; this.jumps = 0; this.airDash = 0; if (v > 3.5) { if (!this.clip) this.play('land', { lock: 0 }); this.onLand?.(v); } } this.pos.y = 0; this.vel.y = 0; } else if (this.pos.y > .001) this.grounded = false;
    const r = Math.hypot(this.pos.x, this.pos.z), lim = ARENA_R - 2.75; if (r > lim) { this.pos.x *= lim / r; this.pos.z *= lim / r; } this.speed = Math.hypot(this.vel.x, this.vel.z); this.moving = want > 0;
  }
  animate(dt, playing = true) {
    this.time += dt; const t = this.time, v = this.v; this.lock = Math.max(0, this.lock - dt); const sp = clamp(this.speed / 4.7, 0, 1.25);
    this.wRun = damp(this.wRun, this.grounded && this.speed > .35 ? 1 : 0, 11, dt); this.wAir = damp(this.wAir, this.grounded || this.dashing ? 0 : 1, 13, dt); this.wDash = damp(this.wDash, this.dashing ? 1 : 0, 26, dt); this.wRef = damp(this.wRef, this.pose === 'ref' ? 1 : 0, this.pose === 'ref' ? 2.6 : 8, dt); this.wPup = damp(this.wPup, this.pose === 'puppet' ? 1 : 0, 6, dt);
    const st = lerp(.60, .42, Math.min(sp, 1)), A = lerp(.13, .235, Math.min(sp, 1)), cyc = 2 * A / st; const ph0 = this.phase; this.phase = (this.phase + this.speed * dt / Math.max(cyc, .1)) % 1; if (this.wRun > .5 && this.wPup < .5 && ((ph0 < .5) !== (this.phase < .5))) this.onStep?.(this.phase < .5 ? 'R' : 'L', sp);
    idle(v, t); if (this.wRun > .002) mix(v, run(this.b, this.phase, Math.min(sp, 1), this.turn), this.wRun); if (this.wPup > .002) { puppet(this.b, t); const l = Math.min(sp, 1); this.b[L.hipR] += .30 * l; this.b[L.hd] -= .18 * l; this.b[L.RH + 2] -= .7 * l; this.b[L.LH + 2] -= .7 * l; mix(v, this.b, this.wPup); } if (this.wRef > .002) mix(v, ref(this.b, t), this.wRef); if (this.wAir > .002) mix(v, air(this.b, this.vel.y, t), this.wAir * (1 - this.wPup * .7)); if (this.wDash > .002) mix(v, dash(this.b, 1), this.wDash);
    const mv = this.wRun * .92; if (this.old) { this.old.w -= dt / this.old.c.out; if (this.old.w <= 0) this.old = null; else this.old.c.apply(v, this.old.t, this.old.w, mv); }
    if (this.clip) { const c = this.clip; this.clipT += dt * this.clipSpeed; const end = this.clipT >= c.dur; this.clipW = end ? this.clipW - dt / c.out : Math.min(1, this.clipW + dt / c.in); if (end && this.clipW <= 0) this.clip = null; else c.apply(v, Math.min(this.clipT, c.dur), clamp(this.clipW), Math.max(mv, this.wAir)); }
    this.sink += clamp(this.sinkTo - this.sink, -dt / .13, dt / .16); const sk = this.sink; heroUniforms.uClipY.value = sk > .001 ? this.pos.y + .015 : -99;
    this.rig.apply(v); this.root.position.copy(this.pos); this.root.position.y += this.wPup * .16 * (1 - this.wAir) - sk * sk * (3 - 2 * sk) * 1.62; this.root.rotation.y = this.yaw; this.dis = damp(this.dis, this.disTo, 16, dt); heroUniforms.uDis.value = this.dis; heroUniforms.uTimeH.value = t; this.root.visible = !this.hidden && this.dis < .98 && sk < .995; this.mask.visible = this.root.visible; this.root.updateMatrixWorld(true); this.springs.update(dt);
    this._face(dt);
    this._mask(dt); this.hist.push(new Float32Array(v)); if (this.hist.length > 40) this.hist.shift();
  }
  /** Biểu cảm, chớp mắt và hướng nhìn. mood: {tên biểu cảm: mức}. gazeAt: điểm trong thế giới, bỏ trống thì nhìn thẳng. */
  _face(dt) {
    this.blink -= dt; if (this.blink < -.16) this.blink = rand(1.8, 5.2); const b = this.blink < 0 ? Math.sin(clamp(-this.blink / .16) * Math.PI) : 0, k = 1 - Math.exp(-dt * 14);
    for (const n in this.look.morphs) { let v = this.faceNow[n] || 0; v += ((this.mood[n] || 0) - v) * k; this.faceNow[n] = v; this.look.setMorph(n, n === 'eyeClose' ? Math.max(v, b) : v); }
    let gx = noise1(this.time * .45, 21) * .35, gy = noise1(this.time * .38, 22) * .22; if (this.gazeAt) { this.bonePos('head', _a); const d = _b.copy(this.gazeAt).sub(_a).normalize().applyQuaternion(_q.copy(this.root.quaternion).multiply(this.rig.bones.head.D).invert()); gx = clamp(d.x * 1.5, -1, 1); gy = clamp(d.y * 1.4, -.8, .8); }
    this.gaze.x = damp(this.gaze.x, gx, 9, dt); this.gaze.y = damp(this.gaze.y, gy, 9, dt); for (const e of this.eyeB) e.rotation.set(-this.gaze.y * .12, this.gaze.x * .17, 0);
  }
  /** Mặt nạ bám tay trái, khi đeo thì bay lên mặt. */
  _mask(dt) {
    this.maskWear = damp(this.maskWear, this.maskTo, 11, dt); const w = this.maskWear, B = this.rig.bones, h = B.handL.o, hd = B.head.o; const S = this.rig.side.L;
    // tay: treo dưới các ngón; mặt: che trước mặt
    this.bonePos('handL', _a); const fing = _p.copy(S.dH).applyQuaternion(_q.copy(B.handL.D)).applyQuaternion(this.root.quaternion); const mA = this._ma ||= new THREE.Vector3(), mB = this._mb ||= new THREE.Vector3(), qA = this._qa ||= new THREE.Quaternion(), qB = this._qb ||= new THREE.Quaternion();
    mA.copy(_a).addScaledVector(fing, .115); mA.y -= .075; const sw = this.maskSw ||= { x: 0, z: 0, vx: 0, vz: 0, px: mA.x, pz: mA.z }; const ax = (mA.x - sw.px) / Math.max(dt, .004), az = (mA.z - sw.pz) / Math.max(dt, .004); sw.px = mA.x; sw.pz = mA.z; sw.vx += (-sw.x * 60 - sw.vx * 5 - ax * 3.2) * dt; sw.vz += (-sw.z * 60 - sw.vz * 5 - az * 3.2) * dt; sw.x = clamp(sw.x + sw.vx * dt, -.7, .7); sw.z = clamp(sw.z + sw.vz * dt, -.7, .7);
    qA.setFromEuler(new THREE.Euler(sw.z - .15, this.yaw + .55, -sw.x + .12, 'XYZ')); const f = this.faceOff ||= new THREE.Vector3(0, .053, .099); mB.copy(f).applyQuaternion(_q.copy(B.head.D)).add(B.head.P); mB.applyMatrix4(this.root.matrixWorld); qB.copy(this.root.quaternion).multiply(B.head.D);
    this.mask.position.lerpVectors(mA, mB, w); this.mask.quaternion.slerpQuaternions(qA, qB, w); const s = lerp(.98, 1.34, w); this.mask.scale.setScalar(s); if (this.maskEyes) this.maskEyes.visible = this.maskGlow.value > .01;
  }
  teleport(p, yaw) { this.pos.copy(p); if (yaw !== undefined) { this.yaw = this.wantYaw = yaw; } this.springs.reset(); }
}

/** Thế Thân: bản sao bóng của cô bé, chép lại dáng với độ trễ. */
export class Decoy {
  constructor(scene, hero, eyes) {
    this.hero = hero; this.eyes = eyes; this.root = new THREE.Group(); scene.add(this.root); this.model = SkeletonUtils.clone(hero.model); this.root.add(this.model); this.mat = shadowMaterial({ smoky: .35, wobble: .006, scale: 5, rim: .75 }); const drop = [];
    this.model.traverse((o) => { if (o.isMesh) { if (o.name.endsWith('_line') || /^(Eyes|Lining)/.test(o.name)) { drop.push(o); return; } o.material = this.mat; o.frustumCulled = false; o.castShadow = true; } }); drop.forEach((o) => o.removeFromParent());
    this.rig = new Rig(this.model); this.springs = buildSprings(this.rig); this.pos = new THREE.Vector3(); this.yaw = 0; this.on = false; this.dis = 1; this.disTo = 1; this.life = 0; this.v = new Float32Array(N); this.root.visible = false; this.delay = 14; this.e = null; this.anchor = new THREE.Vector3();
  }
  spawn(pos, yaw, life = 7) { this.on = true; this.pos.copy(pos); this.yaw = yaw; this.life = life; this.dis = .9; this.disTo = 0; this.springs.reset(); if (!this.e) this.e = [-1, 1].map((s) => this.eyes.add({ pos: new THREE.Vector3(), r: .026, open: 1, glow: 1.4, halo: 0, bias: .05 })); this.e.forEach((x) => { x.want = 1; x.dying = false; if (!this.eyes.list.includes(x)) this.eyes.list.push(x); }); }
  end() { this.on = false; this.disTo = 1; this.e?.forEach((x) => { x.want = 0; }); }
  update(dt) {
    if (this.on && (this.life -= dt) <= 0) this.end(); this.dis = damp(this.dis, this.disTo, 8, dt); this.root.visible = this.dis < .96; if (!this.root.visible) return; const h = this.hero.hist, src = h[Math.max(0, h.length - 1 - this.delay)]; if (src) { this.v.set(src); } this.rig.apply(this.v); this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.mat.uniforms.uDissolve.value = this.dis; this.root.updateMatrixWorld(true); this.springs.update(dt);
    const B = this.rig.bones, f = this.hero.eyeOff ||= [new THREE.Vector3(-.0488, .078, .100), new THREE.Vector3(.0488, .078, .100)]; this.e?.forEach((x, i) => { x.pos.copy(f[i]).applyQuaternion(B.head.D).add(B.head.P).applyMatrix4(this.root.matrixWorld); }); this.anchor.setFromMatrixPosition(B.chest.o.matrixWorld);
  }
}
