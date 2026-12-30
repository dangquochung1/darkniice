// Dạng thường: con quái đánh thay cô bé.
// L lặn vào bóng, U hai vòng xoáy gom địch rồi nắm đấm trời giáng, I rắn bóng, O vực trăm mắt.
import * as THREE from 'three';
import { clamp, ease, lerp, pick, rand, TAU, tween } from '../core/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DOWN = V(0, -1, 0), _a = V(), _b = V(), _c = V();

export const normal = {
  J() { this.attack(); }, K() { this.jump(); }, L() { this.dive(); }, U() { this.castU(); }, I() { this.castI(); }, O() { this.castO(); },
  methods: {
    // ------------------------------------------------------------ L: Ảnh Độn, giữ phím thì còn lặn, nhả phím thì trồi lên
    dive() { const { hero, scripts } = this.g; if (this.diving || hero.dashing || this.cd.L > 0) return; this.diving = true; this.surface = false; this.last = 'L'; scripts.run(this._dive(), 'L'); },
    *_dive() {
      const g = this.g, { hero, pool, decoy, demon, audio, input, dummies, eyes, rig, smoke } = g, free0 = !g.axis().any, had = decoy.on && decoy.life < 6.8, y0 = hero.yaw; let moved = 0, left = false, pk = null; const seen = new Set(); hero.stopClip(); hero.lock = 0;
      try {
        if (!hero.grounded) { hero.vel.set(0, -24, 0); hero.noGrav = 0; yield (dt, t) => hero.grounded || t > .7; if (!hero.grounded) { hero.pos.y = 0; hero.vel.y = 0; hero.grounded = true; } }
        const A = hero.pos.clone(); audio.play('sink'); pool.reset(A); pool.want = .80; hero.play('sink', { lock: 0 }); hero.sinkTo = 1; hero.glide = 15; demon.setMode('sunk'); smoke.burst(_a.copy(A).setY(.15), 8, { speed: 3, s1: .7, vyk: .15 });
        pk = [-1, 1].map(() => eyes.add({ pos: A.clone().setY(-.3), r: .125, open: .92, glow: .7, halo: 0, speed: 16 }));
        const down = () => input.held('KeyL') && !this.surface && g.state === 'play';
        yield (dt, t) => {
          hero.glide = lerp(15, 9.6, clamp(t / .35)); moved += hero.speed * dt; const c = rig.cam, k = Math.min(1, hero.sink) * (1 + Math.sin(t * 5) * .10); _a.setFromMatrixColumn(c.matrixWorld, 0).setY(0).normalize(); pk.forEach((e, i) => { e.pos.copy(hero.pos).addScaledVector(_a, (i ? 1 : -1) * .175).addScaledVector(hero.vel, .02).setY(-.22 + .235 * k); });
          if (!left && (moved > 1 || t > .30)) { left = true; decoy.spawn(A, y0, 7); }
          for (const d of dummies.near(hero.pos, .95)) if (!seen.has(d) && hero.sink > .7 && t > .12) { seen.add(d); this.area(d.pos, 1, 70, { list: [d], power: .6, up: 2.6, mark: 1, shake: .10, stop: .015 }); }
          return t > .20 && !down();
        };
        if (!left && had && free0 && !g.axis().any) { hero.sinkTo = 0; hero.sink = 0; this.swap(); demon.setMode('fight'); return; }
        this._emerge();
      } finally { hero.sinkTo = 0; hero.glide = 0; pool.want = 0; this.diving = false; this.surface = false; this.cd.L = .16; pk?.forEach((e) => { e.want = 0; e.speed = 30; eyes.remove(e); }); }
    },
    /** Trồi lên khỏi vũng bóng, nước mực bắn tung, địch đứng gần bị hất văng. */
    _emerge() {
      const { hero, demon, fx, audio, smoke } = this.g, p = hero.pos.clone(); hero.play('rise', { lock: 0 }); hero.vel.y = 3.1; hero.pos.y = .01; hero.grounded = false; hero.springs.reset(); demon.pos.copy(p).setY(-.6); demon.scale = .12; demon.dis = .5; if (this.possess > 0) demon.setMode('possess'); this.rouse(1.8); audio.play('emerge'); fx.crown(p.setY(0), 1.7, 1.5, { dur: .55 }); smoke.burst(_a.copy(p).setY(.35), 12, { speed: 4.2, s1: .9, vyk: 1.1, life: .6 });
      this.area(p, 2.5, 165, { power: 1.3, knock: 6.5, up: 4.2, mark: 1, shake: .22 });
    },

    // ------------------------------------------------------------ U: Thiên Quyền
    castU() { const { hero, scripts, decoy } = this.g, { P } = this.crowd(18); this.begin('U'); hero.wantYaw = Math.atan2(P.x - hero.pos.x, P.z - hero.pos.z); hero.play('gather', { lock: .62 }); this.rouse(3); if (!this.g.domain.dark) this.g.demon.setMode('watch'); const echo = decoy.on; scripts.run(this._u(P.clone(), echo)); },
    *_u(C, echo) {
      const g = this.g, { vortex, hands, dummies, fx, rig, audio, hero, smoke } = g, { F, Lt } = this.axes(hero.pos, C), S = 2.2; rig.assist(C, 1.15, .46, 2.6, { tilt: .22, up: .3 }); const cam = _a.copy(rig.cam.position).sub(C).setY(0).normalize().clone();
      // hai vòng xoáy mở hai bên đám đông, miệng quay vào giữa
      const at = [-1, 1].map((s) => C.clone().addScaledVector(Lt, s * 5).setY(1.75)), vx = at.map((p, i) => vortex.open(p, Lt.clone().multiplyScalar(i ? -.66 : .66).addScaledVector(cam, .70).addScaledVector(UP, .10), 2.35, { k: 8, depth: .9, life: 4 })); audio.play('vortex'); yield .30;
      const T = dummies.near(C, 5.8), H = T.map((d) => dummies.hold(d, 2.4, 26)), L0 = T.map((d) => (d.pos.x - C.x) * Lt.x + (d.pos.z - C.z) * Lt.z), F0 = T.map((d) => (d.pos.x - C.x) * F.x + (d.pos.z - C.z) * F.z), fin = T.map((_, i) => { const a = i * 2.4, r = i ? .30 + Math.sqrt(i) * .30 : 0; return [Math.cos(a) * r * .8, Math.sin(a) * r]; });
      const hs = [-1, 1].map((s, i) => { const h = hands.get({ side: s, scale: S, pose: 'open' }); h.auto = () => { h.anchor.copy(at[i]).addScaledVector(vx[i].n, -.9); h.anchorTan.copy(vx[i].n); }; h.auto(); h.armR = 1.25; h.armTension = .46; h.smoke = 1.1; h.twitch = .02; h.slim = 1; return { h, s, back: Lt.clone().multiplyScalar(s).addScaledVector(UP, .10).normalize() }; }), dir = F.clone().multiplyScalar(.97).addScaledVector(UP, -.10).normalize();
      const put = (x, w, f = 0, y = 0) => x.h.place(_b.copy(C).addScaledVector(Lt, x.s * w).addScaledVector(F, -.74 * S + f).setY(.52 * S + y).clone(), dir, x.back); for (const x of hs) { put(x, 4.7, -.3, .8); x.h.show(16); } audio.play('whoosh', 1.6); yield tween(.20, (e) => { for (const x of hs) put(x, lerp(4.7, 4.1, e), lerp(-.3, 0, e), .8 * (1 - e)); }, ease.outCubic);
      // hai bàn tay áp cạnh xuống sân, gom mọi thứ vào giữa như gom đồ trên mặt bàn
      audio.play('drag'); let puff = 0; yield tween(.52, (e, t, dt) => { const w = lerp(4.1, 1.0, e), in_ = w - .42; for (const x of hs) put(x, w); T.forEach((d, i) => { const l = L0[i], q = clamp((4.1 - w) / 3.1), a = Math.abs(l) > in_ ? Math.sign(l) * Math.max(in_, 0) : l; H[i].to.set(C.x, 0, C.z).addScaledVector(Lt, lerp(a, fin[i][0], q ** 3)).addScaledVector(F, lerp(F0[i], fin[i][1], q * q)); if (Math.abs(l) > in_) d.tx += -Math.sign(l) * Lt.x * dt * 6; }); puff -= dt; if (puff <= 0) { puff = .035; for (const x of hs) { _c.copy(C).addScaledVector(Lt, x.s * (w - .2)).addScaledVector(F, rand(-1.5, 1.7)); smoke.puff(_c.x, .15, _c.z, { s0: .3, s1: 1.2, life: .6, a: .6, vx: -x.s * Lt.x * 3, vz: -x.s * Lt.z * 3, vy: .5, light: rand() < .3 ? .5 : 0 }); } } }, ease.inOut);
      for (const x of hs) x.h.setPose('cup', 16); this.area(C, 1, 170, { list: T.filter((d) => d.alive), power: 1.1, mark: 1, shake: .4 }); audio.play('clap'); yield .06;
      // vòng xoáy thứ ba mở trên đầu, nắm đấm giáng xuống
      rig.assist(C, 1.35, .50, 5.4, { tilt: .03, up: 1.35 }); const top = C.clone().setY(6.5), vt = vortex.open(top, DOWN.clone().addScaledVector(cam, .85), 3.1, { k: 11, depth: 1.0, life: 4 }); audio.play('vortex', 1.3); yield .26; const fist = (scale, from, wh) => { const h = hands.get({ side: pick([-1, 1]), scale, pose: 'fist' }); h.anchor.copy(top).addScaledVector(UP, 1.4); h.anchorTan.copy(DOWN); h.auto = () => { h.anchor.copy(top).addScaledVector(UP, 1.4); }; h.armR = 1.12; h.armTension = .34; h.slim = 1; h.smoke = 1.6; h.place(C.clone().setY(from), DOWN, _c.copy(F).negate().addScaledVector(Lt, wh).clone()); h.show(30); return h; };
      const Sf = 3.0, h = fist(Sf, 9.2, .25), y1 = .93 * Sf; yield .10; for (const x of hs) { x.h.setPose('open', 14); } audio.play('whoosh', 2.4); yield tween(.15, (e) => { h.pos.y = lerp(9.2, y1, e); for (const x of hs) put(x, lerp(1.0, 2.3, e), -e * .5, e * .3); }, ease.inCubic);
      for (const d of T) d.vsq -= 11; H.forEach((q) => dummies.release(q)); g.impact(.12); g.flash(.45); fx.slam(C, 4.4); fx.crown(C, 6.4, 1.7, { dur: .8 }); fx.star(_a.copy(C).setY(.8), 6, { dark: 1, dur: .4 }); audio.play('slam', 2); audio.play('crush'); this.area(C, 3.6, 950, { power: 2.4, up: 6, knock: 2.6, mark: 2, dark: 1, shake: 1.2, stop: .13, gain: 5 }); for (const x of hs) x.h.hide(8); vx.forEach((v) => { v.close(6); }); yield tween(.10, (e) => { h.pos.y = y1 - Math.sin(e * Math.PI) * .10; });
      yield .26; h.hide(6); vt.close(5); yield tween(.30, (e) => { h.pos.y = y1 + e * 2.6; }, ease.inQuad);
      if (echo && this.g.decoy.on) { const v2 = vortex.open(top, DOWN.clone().addScaledVector(cam, .5), 2.1, { k: 13, life: 2 }), h2 = fist(1.8, 8.4, -.2), y2 = .93 * 1.8; yield .08; yield tween(.13, (e) => { h2.pos.y = lerp(8.4, y2, e); }, ease.inCubic); fx.slam(C, 2.8); this.area(C, 2.7, 430, { power: 1.8, up: 4.5, knock: 2, mark: 1, dark: .8, shake: .6, stop: .07 }); yield .2; h2.hide(7); v2.close(6); }
    },

    // ------------------------------------------------------------ I: Ảnh Xà
    castI() {
      const { hero, dummies, scripts } = this.g, { P } = this.crowd(12, 3.4), y = Math.atan2(P.x - hero.pos.x, P.z - hero.pos.z); this.begin('I'); hero.wantYaw = y; hero.play('u', { lock: .62 }); this.rouse(3.2); if (!this.g.domain.dark) this.g.demon.setMode('watch'); this.g.rig.assist(P, 2.5, .52, -.7, { tilt: .04, up: .42, side: .75 });
      const T = dummies.near(hero.pos, 12).sort((a, b) => a.pos.distanceToSquared(P) - b.pos.distanceToSquared(P)).slice(0, 8); scripts.run(this._i(T, P.clone()));
    },
    *_i(T, C) {
      const g = this.g, { snakes, dummies, fx, audio, hero } = g; yield .22; T = T.filter((d) => d.alive); audio.play('rise'); const none = !T.length, spots = none ? [0, 1, 2].map((i) => { const F = hero.forward(V()); return V(C.x + F.z * (i - 1) * 1.7, 0, C.z - F.x * (i - 1) * 1.7); }) : null;
      const cam = g.rig.cam.position; const S = (none ? spots : T).map((d, i) => { const p = none ? d : d.pos, dir = i % 2 ? 1 : -1, end = Math.atan2(cam.z - p.z, cam.x - p.x) - dir * rand(.95, 1.25), gate = fx.gate(V(p.x, .032, p.z), UP, 1.25, { k: 11 }), s = snakes.get(none ? null : d, { at: none ? d : null, scale: rand(1.10, 1.24), ttl: 5, dir, end }); return { d: none ? null : d, s, gate, H: none ? null : dummies.hold(d, 4, 10), wait: i * .045, tick: rand(.02, .10), n: 0 }; }), live = () => S.filter((x) => x.d && x.d.alive).map((x) => x.d);
      // bò lên quấn 2,5 vòng; đầu qua tới mặt mục tiêu thì thè lưỡi liên hồi
      const lick = (dt) => { for (const x of S) if (x.s.grow > .80 && (x.tick -= dt) <= 0) { x.tick = rand(.36, .44); x.n++; x.s.flick(); if (x.n < 4) audio.play('hiss'); } if (this._gone(S)) return; };
      const T1 = .92; let c1 = false; yield (dt, t) => { for (const x of S) { const k = clamp((t - x.wait) / T1); x.s.grow = ease.inOut(k) * .985; if (x.gate.mesh && x.d) x.gate.mesh.position.set(x.d.pos.x, .032, x.d.pos.z); } if (!c1 && t > .55) { c1 = true; this.area(C, 1, 80, { list: live(), power: .5, mark: 1, shake: .14, stop: .02 }); } lick(dt); return t >= T1 + S.length * .045; };
      yield (dt, t) => { lick(dt); return t > .62; };
      // siết ba nhịp
      for (let r = 0; r < 3; r++) { audio.play('squeeze'); yield tween(.15, (e, t, dt) => { for (const x of S) { x.s.tight = lerp(r * .30, (r + 1) * .30 + .1 * Math.sin(t * Math.PI), e); if (x.H) x.H.to.y = .10 + r * .05; } lick(dt); }, ease.outCubic); for (const d of live()) { d.vsq -= 6; d.spin += rand(-2, 2); } this.area(C, 1, 105, { list: live(), power: .6, mark: r === 1 ? 1 : 0, shake: .16, stop: .02 }); yield .06; }
      // há miệng lấy đà rồi cắn
      for (const x of S) x.s.mouthTo = 1.15; yield tween(.20, (e) => { for (const x of S) x.s.lunge = -.75 * e; }, ease.outCubic); audio.play('whoosh', 1.2); yield tween(.065, (e) => { for (const x of S) x.s.lunge = lerp(-.75, 1, e); }, ease.inQuad); for (const x of S) { x.s.mouthTo = .12; x.s.flash = .35; } audio.play('bite'); g.flash(.18); this.area(C, 1, 460, { list: live(), power: 1.7, up: 3.4, mark: 1, dark: .8, shake: .55, stop: .08, gain: 4 }); yield .20;
      for (const x of S) { if (x.H) dummies.release(x.H); x.s.end(6); x.gate.close(4); } yield tween(.35, (e) => { for (const x of S) { x.s.tight = .9 - e * 1.4; x.s.lunge = 1 - e; } });
    },
    /** Mục tiêu bị xóa giữa chừng thì con rắn quấn nó tan theo. */
    _gone(S) { let all = true; for (const x of S) { if (x.d && !x.d.alive) { if (!x.s.disTo) x.s.end(9); } else all = false; } return all; },

    // ------------------------------------------------------------ O: Bách Nhãn Vực
    castO() { const { hero, scripts, hud } = this.g; if (!hero.grounded) { hero.pos.y = 0; hero.vel.y = 0; hero.grounded = true; } const { P } = this.crowd(13); this.begin('O'); this.ulting = true; hero.vel.set(0, 0, 0); hero.wantYaw = hero.yaw = Math.atan2(P.x - hero.pos.x, P.z - hero.pos.z); hero.play('veil', { lock: 1.5 }); hud.cinema(true); const self = this; scripts.run((function* () { try { yield* self._o(P); } finally { self._endO(); } })(), 'O'); },
    /** Trả lại quyền điều khiển, vực vẫn còn. */
    _freeO() { if (!this.ulting) return; const { hero, rig, hud } = this.g; this.ulting = false; rig.stop(); hud.cinema(false); hero.lock = 0; },
    _endO() { const { hero, domain, demon } = this.g; this._freeO(); this.g.black = 0; hero.mood = { browSad: .55 }; hero.gazeAt = null; domain.close(); this.fight = 2; if (!this.diving) demon.setMode(this.possess > 0 ? 'possess' : 'fight'); },
    /** Trăm mắt cùng nhắm: màn hình tối đen một nhịp. Trong lúc tối thì gọi swap() để đổi cảnh. */
    *_blink(dark, swap) { const g = this.g, d = g.domain; d.shutTo = 1; g.audio.play('blink'); yield .10; g.black = 1; yield .05; swap(); yield dark; g.black = 0; g._black = .25; d.shutTo = 0; d.eu.uGlow.value = .30; g.scripts.run(tween0(.5, (k) => { d.eu.uGlow.value = .30 * (1 - k); })); },
    *_o(P) {
      const g = this.g, { hero, domain, rig, dummies, audio, hands, fx, demon } = g, yaw = hero.yaw, F = V(Math.sin(yaw), 0, Math.cos(yaw)), Lt = V(F.z, 0, -F.x), base = hero.pos.clone(); hero.mood = { eyeClose: 1, browSad: .7 }; demon.setMode('sunk'); domain.open(base); audio.play('void');
      rig.play((t, o) => { const k = ease.inOut(clamp(t / 1.7)); o.pos.copy(base).addScaledVector(F, 2.9 - k * .35).addScaledVector(Lt, .75 - k * .35).addScaledVector(UP, .62 + k * .10); o.at.copy(base).addScaledVector(UP, 1.18 + k * .62); o.fov = 50 + k * 16; o.roll = .03 - k * .03; }, .22, .75); yield 1.06;
      // mở mắt: cô bé và trăm con mắt cùng lúc
      domain.wake(); hero.mood = { eyeWide: .9, browSad: .25 }; audio.play('eyes', 1.6); audio.play('open'); g.flash(.16); rig.addShake(.22); yield .74; this._freeO(); this.rouse(1);
      // cột sáng ghim cả đám, không ai đi đâu được
      const C = P.clone(), T = dummies.near(C, 7.5), R = clamp(1.7 + Math.sqrt(T.length) * .42, 2.2, 3.9), look = C.clone().setY(1.2); domain.spot(C, R); domain.lookTo = look; rig.assist(C, 5.2, .38, 2.6, { tilt: .05, up: .75 }); audio.play('beam'); const H = T.map((d, i) => { const h = dummies.hold(d, 9, 3.2), a = Math.atan2(d.pos.z - C.z, d.pos.x - C.x) , r = Math.min(R * .72, Math.hypot(d.pos.x - C.x, d.pos.z - C.z)); h.to.set(C.x + Math.cos(a) * r, 0, C.z + Math.sin(a) * r); void i; return h; }), live = () => T.filter((d) => d.alive); yield .80;
      // lần một: quanh cột sáng đã mọc lên một vòng tay
      const N = 11, ring = []; const mk = () => { for (let i = 0; i < N; i++) { const a = i / N * TAU + rand(-.12, .12), o = V(Math.cos(a), 0, Math.sin(a)), S = rand(.80, 1.45), h = hands.get({ side: i % 2 ? 1 : -1, scale: S, pose: pick(['reach', 'spread', 'hang']), lod: i % 3 ? 'lo' : 'thin' }), y = rand(1.7, 2.9), rr = R + rand(.7, 1.5); h.ttl = 9; h.twitch = .22; h.armR = 1.15; h.smoke = .25; h.auto = () => { h.anchor.copy(C).addScaledVector(o, rr + .5).setY(-.10); h.anchorTan.copy(UP); }; h.auto(); domain.bases[i].set(h.anchor.x, h.anchor.z, S * .46); h.place(V().copy(C).addScaledVector(o, rr).setY(y * .82), _a.copy(o).multiplyScalar(-.75).addScaledVector(UP, .66).normalize().clone(), _b.copy(o).addScaledVector(UP, .6).normalize().clone()); h.show(60); h.dis = 0; ring.push({ h, o, rr, y, S }); } };
      yield* this._blink(.17, mk); audio.play('sting'); this.area(C, 1, 190, { list: live(), power: .8, mark: 1, shake: .3 }); yield tween(.95, (e, t) => { for (const x of ring) { x.h.pos.copy(C).addScaledVector(x.o, x.rr - e * .16).setY(x.y * .82 + Math.sin(t * 9 + x.S * 20) * .03); } });
      // lần hai: tay đã tóm lấy từng người
      const S2 = []; yield* this._blink(.18, () => { const L = live().slice(0, 8), n = L.length > 5 ? 2 : 3; for (const d of L) { const s = this.shackle(d, n, 5); s.H.to.copy(d.pos); s.grab(); for (const h of s.hs) { h.dis = 0; } S2.push(s); } const cd = V().copy(rig.cam.position).sub(C).setY(0).normalize(); for (const x of ring) { if (x.o.dot(cd) > .62) { x.h.disTo = 1; x.h.disK = 60; domain.bases[ring.indexOf(x)].set(0, 0, 0); continue; } x.h.setPose('over', 60); x.rr = R * .62; x.y += .7; x.h.pos.copy(C).addScaledVector(x.o, x.rr).setY(x.y * .86); x.h._basis(_a.copy(x.o).multiplyScalar(-.55).addScaledVector(UP, -.75).normalize(), _b.copy(x.o).multiplyScalar(.6).addScaledVector(UP, .7).normalize(), x.h.quat); } });
      audio.play('sting', 1.3); this.area(C, 1, 320, { list: live(), power: 1.1, mark: 1, shake: .45 }); for (const d of live()) d.vsq -= 5; yield tween(.85, (e, t) => { for (const s of S2) if (s.d.alive) { s.d.tx += Math.sin(t * 40 + s.d.phase) * .02; } for (const x of ring) x.h.pos.y = x.y * .86 - e * .12; });
      // lần ba: hai bàn tay khổng lồ bóp nát
      let big = []; yield* this._blink(.30, () => { for (const x of ring) { x.h.disTo = 1; x.h.disK = 60; } domain.bases.forEach((b) => b.set(0, 0, 0)); const Sb = 2.5; big = [-1, 1].map((s) => { const h = hands.get({ side: s, scale: Sb, pose: 'cup' }), A = V().copy(C).addScaledVector(Lt, s * 5.2).setY(-.6); h.auto = () => { h.anchor.copy(A); h.anchorTan.copy(UP).addScaledVector(Lt, s * .4); }; h.auto(); h.armR = 1.3; h.slim = 1; h.ttl = 4; const dir = _a.copy(UP).multiplyScalar(.55).addScaledVector(F, .82).normalize().clone(), back = Lt.clone().multiplyScalar(s).addScaledVector(UP, .16); h.place(V().copy(C).addScaledVector(Lt, s * 2.5).addScaledVector(F, -1.15).setY(.9), dir, back); h.show(60); h.dis = 0; return { h, s }; }); });
      audio.play('sting', 1.5); yield tween(.34, (e, t) => { for (const x of big) x.h.pos.copy(C).addScaledVector(Lt, x.s * (lerp(2.5, 2.1, e) + Math.sin(t * 60) * .012)).addScaledVector(F, -1.15).setY(.9); });
      g.impact(.15); g.flash(.30); for (const x of big) x.h.setPose('grab', 26); audio.play('crush'); audio.play('slam', 2); yield tween(.07, (e) => { for (const x of big) x.h.pos.copy(C).addScaledVector(Lt, x.s * lerp(2.1, .80, e)).addScaledVector(F, -1.15).setY(.9); });
      for (const s of S2) s.free(10); H.forEach((h) => dummies.release(h)); this.area(C, 1, 2100, { list: live(), power: 2.6, up: 7.5, knock: 3, mark: 2, dark: 1, shake: 1.4, stop: .16, gain: 10, fx: false }); fx.star(_a.copy(C).setY(1.2), 7, { dark: 1, dur: .5 }); fx.slam(C, 4.2); g.smoke.burst(_a.copy(C).setY(1), 34, { speed: 8, s0: .6, s1: 2.4, life: 1 }); g.sparks.burst(_a.copy(C).setY(1.2), 40, { speed: 11, s: .06, life: .8 }); yield .42; for (const x of big) { x.h.setPose('open', 10); x.h.hide(6); } yield .25;
    },
  },
};

/** tween chạy độc lập, không cần kịch bản mẹ. */
function* tween0(dur, f) { yield tween(dur, f); }
