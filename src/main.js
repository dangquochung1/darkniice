// Điểm vào: tải tài nguyên, ghép các hệ thống và chạy vòng lặp.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { Renderer, QUALITY } from './core/renderer.js';
import { Input } from './core/input.js';
import { CameraRig } from './core/camera.js';
import { AudioSys } from './core/audio.js';
import { Scripts, damp, clamp, rand, wrapPi } from './core/util.js';
import { World, ARENA_R } from './world/world.js';
import { Smoke, Sparks } from './shadow/particles.js';
import { EyeField } from './shadow/eyes.js';
import { HandSystem } from './shadow/hand.js';
import { Demon } from './shadow/demon.js';
import { Fx } from './shadow/fx.js';
import { Vortexes, InkPool } from './shadow/vortex.js';
import { Snakes } from './shadow/snake.js';
import { Domain } from './shadow/domain.js';
import { Tendrils } from './shadow/tendrils.js';
import { Ravens } from './shadow/ravens.js';
import { RingEyes } from './shadow/ringeye.js';
import { Crags } from './shadow/crag.js';
import { Cyclops } from './shadow/cyclops.js';
import { Wolf } from './shadow/wolf.js';
import { Wave } from './shadow/wave.js';
import { Stag, Chains } from './shadow/stag.js';
import { shared } from './shadow/materials.js';
import { Dummies } from './dummy/scarecrow.js';
import { Hero, Decoy } from './hero/hero.js';
import { heroUniforms } from './hero/look.js';
import { Skills } from './skills/base.js';
import { Tableau } from './title.js';
import { Hud } from './ui/hud.js';

const $ = (s) => document.querySelector(s), ui = $('#ui'), go = $('#go');
// cỡ file (byte) chỉ dùng cho thanh tải
const MODELS = { hero: 2547000, mask: 366939, hand: 332531, hand_lo: 85379, demon: 319607, wolf: 364003, maw: 402339, cyclops: 475027, stag: 450267 };
const TEXTURES = { sky: 'sky', stone: 'stone', skin: 'skin', eyes: 'eyes', hair: 'hair', haori: 'haori', silk: 'silk', maskT: 'mask' }, HERO_TEX = ['skin', 'eyes', 'hair', 'haori', 'silk', 'maskT'];

/** Mô hình GLB nằm trong file JSON (base64), do tools/pack_models.py tạo: trang chia sẻ công khai không phát file .glb. */
async function fetchModel(name, onProgress) {
  const r = await fetch(`assets/models/${name}.json`); if (!r.ok) throw new Error(`Không tải được mô hình ${name}: ${r.status}`);
  const reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onProgress(Math.min(.97, n / MODELS[name])); }
  const bin = atob(JSON.parse(await new Blob(parts).text()).glb), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function load(onProgress) {
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader(), out = {}, got = {}, weight = {}; for (const k in TEXTURES) weight[k] = .5; for (const k in MODELS) weight[k] = Math.max(.5, MODELS[k] / 8e5); const keys = Object.keys(weight), total = keys.reduce((a, k) => a + weight[k], 0);
  const tick = (k, v) => { got[k] = v; onProgress(keys.reduce((a, q) => a + weight[q] * (got[q] || 0), 0) / total); };
  await Promise.all(keys.map(async (k) => {
    if (k in MODELS) out[k] = await gl.parseAsync(await fetchModel(k, (v) => tick(k, v)), ''); else { const t = await tl.loadAsync(`assets/tex/${TEXTURES[k]}.webp`); t.colorSpace = THREE.SRGBColorSpace; if (HERO_TEX.includes(k)) { t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16; } out[k] = t; }
    tick(k, 1);
  })); return out;
}

async function main() {
  const A = await load((p) => { $('#load i').style.transform = `scaleX(${p.toFixed(3)})`; });
  const renderer = new Renderer($('#view')), scene = new THREE.Scene(), g = { scene, renderer, state: 'title', time: 0, freeze: 0, darkTo: 0, monoTo: 0, black: 0, _black: 0, _fade: 1, _flash: 0, _impact: 0 }; window.__game = g;
  g.world = new World(scene, { pano: A.sky, stone: A.stone }); g.world.gloomTo = 0; g.smoke = new Smoke(scene, 1100); g.sparks = new Sparks(scene, 520); g.eyes = new EyeField(scene); g.hands = new HandSystem(scene, A.hand.scene, A.hand_lo.scene, g.smoke); g.demon = new Demon(scene, A.demon.scene, g.hands, g.eyes, g.smoke); g.fx = new Fx(scene, g.smoke, g.sparks); g.dummies = new Dummies(scene, g.eyes); g.scripts = new Scripts(); g.vortex = new Vortexes(scene); g.pool = new InkPool(scene); g.snakes = new Snakes(scene, g.scripts); g.domain = new Domain(scene, g.world); g.ravens = new Ravens(scene); g.rings = new RingEyes(scene); g.cyclops = new Cyclops(scene, A.cyclops); g.wolf = new Wolf(scene, A.wolf); g.wave = new Wave(scene, A.maw, g.smoke); g.stag = new Stag(scene, A.stag); g.chains = new Chains(scene); g.crags = new Crags(scene, g.domain); g.input = new Input($('#view')); g.rig = new CameraRig(g.world); g.audio = new AudioSys(); g.hero = new Hero(scene, A.hero, A.mask, Object.fromEntries(HERO_TEX.map((k) => [k, A[k]]))); g.decoy = new Decoy(scene, g.hero, g.eyes); g.tendrils = new Tendrils(scene, g.hero, g.smoke); g.skills = new Skills(g); g.tableau = new Tableau(g); g.hud = new Hud(g, ui);
  const { hero, input, rig, audio, hud, dummies, tableau, skills, demon, world } = g; renderer.onResize = () => rig.resize(renderer.aspect); rig.resize(renderer.aspect);
  const qs = $('#quality'), pref = { get() { try { return localStorage.getItem('da-anh-net'); } catch { return null; } }, set(v) { try { localStorage.setItem('da-anh-net', v); } catch { /* khung cách ly không cho lưu */ } } };
  qs.innerHTML = Object.entries(QUALITY).map(([k, q]) => `<option value="${k}">${q.name}</option>`).join(''); renderer.onQuality = (q) => { const s = world.sun.shadow; if (s.mapSize.x !== q.map) { s.mapSize.set(q.map, q.map); s.map?.dispose(); s.map = null; } }; qs.value = QUALITY[pref.get()] ? pref.get() : 'auto'; if (qs.value !== 'auto') renderer.setQuality(qs.value); qs.addEventListener('change', () => { renderer.setQuality(qs.value); pref.set(qs.value); qs.blur(); });
  g.flash = (a) => { g._flash = Math.max(g._flash, a); }; g.impact = (d) => { g._impact = Math.max(g._impact, d); };
  g.axis = () => { if (g.state !== 'play') return { x: 0, z: 0, any: false }; const a = input.axis(), s = Math.sin(rig.yaw), c = Math.cos(rig.yaw); return { x: c * a.x - s * a.y, z: -s * a.x - c * a.y, any: a.any }; };
  dummies.onHit = (d, n, o) => hud.damage(d, n, o); dummies.onLand = (d) => { g.smoke.burst(d.pos, 5, { speed: 2, s1: .7, vyk: .2, pale: .5 }); audio.play('plop'); };
  hero.onStep = (s, k) => { audio.play('step', k); if (k > .7) { const p = hero.bonePos('foot' + s, _v); g.smoke.puff(p.x, p.y, p.z, { s0: .08, s1: .34, a: .22, life: .4, light: .7, vy: .2 }); } }; hero.onLand = () => { audio.play('plop'); g.smoke.burst(hero.pos, 6, { speed: 1.8, s1: .5, vyk: .1, pale: .6, a: .35 }); };

  const warm = () => {
    const p = new THREE.Vector3(0, -80, 0), U = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), f = g.fx; for (const lod of ['hi', 'lo', 'thin']) { const h = g.hands.get({ lod }); h.anchor.copy(p); h.place(p, U, new THREE.Vector3(0, 0, 1)); h.dis = .2; if (lod === 'hi') g.stag.drip(h); h.hide(60); }
    g.snakes.get(null, { at: p, ttl: .01 }); g.vortex.open(p, U, 1, { life: .01 }); f.gate(p, U, 1, { life: .01 }); f.claw(p, q, 1); f.star(p, 1); f.crown(p, 1, 1); f.sweep(p, 1); f.beam().end(); g.smoke.puff(0, -80, 0, { life: .05 }); g.sparks.spark(0, -80, 0, { life: .05 }); demon.imp({ pos: p }).hide(); g.rings.add((o) => o.copy(p), 1).close();
    const off = []; scene.traverse((o) => { if (!o.visible) { off.push(o); o.visible = true; } }); try { renderer.gl.compile(scene, rig.cam); renderer.render(scene, rig.cam, 0); } catch (e) { console.warn('làm nóng shader', e); } off.forEach((o) => { o.visible = false; });
  };
  warm();

  // ---------------------------------------------------------------- màn mở đầu
  const enterTitle = () => { g.state = 'title'; hero.teleport(_v.set(0, 0, 0), 0); hero.stopClip(); hero.vel.set(0, 0, 0); g.decoy.end(); tableau.exit(30); tableau.enter({ yaw: 0, snap: true, fast: true }); rig.play((t, o) => tableau.shot(o, Math.sin(t * .16) * .25 + .25, .24), 0, 1.5); rig.shotW = 1; rig.yaw = 0; rig.pitch = .24; ui.classList.add('title'); };
  // trang được cập nhật giữa chừng thì sân tập vẫn còn nguyên
  let saved = null; const hot = window.claude?.hot; hot?.snapshot?.(() => ({ on: g.state === 'play', mv: dummies.moving, d: dummies.list.map((d) => [Math.round(d.home.x * 100) / 100, Math.round(d.home.z * 100) / 100]) })); hot?.ready?.((s) => { if (s?.on && Array.isArray(s.d)) saved = s; });
  let begun = false; const begin = () => { if (begun || go.disabled) return; begun = true; audio.start(); audio.play('ult'); g.state = 'play'; tableau.exit(5); rig.stop(); ui.classList.remove('title'); g.flash(.25); setTimeout(() => { if (dummies.list.length) return; if (saved) { for (const [x, z] of saved.d) dummies.add(+x || 0, +z || 0); dummies.moving = $('#mv').checked = !!saved.mv; } else dummies.formation('pack', 5, hero.pos, Math.PI); }, 500); window.focus(); $('#view').focus?.(); };
  enterTitle(); ui.classList.add('ready'); go.disabled = false; go.textContent = 'Bấm chuột hoặc phím bất kỳ để bắt đầu'; go.addEventListener('click', begin);

  // ---------------------------------------------------------------- ảnh chờ khi đứng yên
  let afk = 0, idle = false; const helpEl = $('#help');
  const startIdle = () => { if (idle || g.state !== 'play') return; const fits = (y) => { const F = _v.set(Math.sin(y), 0, Math.cos(y)), cx = hero.pos.x + F.x * 4, cz = hero.pos.z + F.z * 4; if (Math.hypot(cx, cz) > 12.6) return false; return !dummies.list.some((d) => { const dx = d.pos.x - hero.pos.x, dz = d.pos.z - hero.pos.z, f = dx * F.x + dz * F.z, l = Math.abs(dx * F.z - dz * F.x); return f > -.6 && f < 4.6 && l < .55 + f * .38; }); }; const yaw = [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3, Math.PI].find(fits); if (yaw === undefined) { afk = 1; return; } idle = true; hero.wantYaw = yaw; g.skills.fight = 0; tableau.enter({ yaw }); rig.play((t, o) => tableau.shot(o, Math.sin(t * .14) * .25 + .2, .12), 2.6, .9); ui.classList.add('idle'); };
  const stopIdle = () => { afk = 0; if (!idle) return; idle = false; tableau.exit(7); rig.stop(); ui.classList.remove('idle'); }; g.startIdle = startIdle; g.stopIdle = stopIdle;

  // ---------------------------------------------------------------- bù nhìn
  const act = { add() { const F = hero.forward(_v), n = dummies.list.length; for (let i = 0; i < 14; i++) { const a = i ? rand(-1.3, 1.3) : 0, r = 3 + i * .3, s = Math.sin(hero.yaw + a), c = Math.cos(hero.yaw + a), x = hero.pos.x + s * r, z = hero.pos.z + c * r; if (Math.hypot(x, z) < ARENA_R - 3.4 && !dummies.list.some((d) => Math.hypot(d.home.x - x, d.home.z - z) < .95)) { dummies.add(x, z); break; } } if (dummies.list.length === n) hud.toast(n >= 24 ? 'Đã đủ 24 con, sân không chứa thêm được' : 'Chỗ này chật quá, đi ra chỗ khác rồi thêm'); void F; }, del() { let b = null, bd = 1e9; for (const d of dummies.list) { const q = d.pos.distanceTo(hero.pos); if (q < bd) { bd = q; b = d; } } if (b) { g.smoke.burst(b.chest, 14, { speed: 3, s1: 1, pale: .4 }); dummies.remove(b); } }, clear() { for (const d of dummies.list) g.smoke.burst(d.chest, 8, { speed: 3, s1: 1, pale: .4 }); dummies.clear(); }, one() { dummies.formation('one', 1, hero.pos, hero.yaw); }, line() { dummies.formation('line', 6, hero.pos, hero.yaw); }, ring() { dummies.formation('ring', 8, hero.pos, hero.yaw); }, pack() { dummies.formation('pack', 7, hero.pos, hero.yaw); }, zero() { dummies.total = 0; dummies.list.forEach((d) => { d.dmg = 0; }); hud.dps.length = 0; }, help() { if (helpEl.open) helpEl.close(); else { helpEl.showModal(); helpEl.scrollTop = 0; } }, close() { helpEl.close(); }, photo() { idle ? stopIdle() : startIdle(); }, mute() { $('#mute').textContent = audio.toggle() ? 'Tắt tiếng' : 'Bật tiếng'; } }; g.act = act;
  $('#mute').textContent = audio.on ? 'Tắt tiếng' : 'Bật tiếng'; ui.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; audio.start(); audio.play('ui'); afk = 0; act[b.dataset.a]?.(); b.blur(); }); if (innerHeight < 680 || innerWidth < 1000) $('#panel').open = false; $('#panel summary').addEventListener('click', (e) => { afk = 0; e.currentTarget.blur(); }); $('#nocd').addEventListener('change', (e) => { skills.noCd = e.target.checked; for (const k in skills.cd) skills.cd[k] = 0; e.target.blur(); }); $('#mv').addEventListener('change', (e) => { dummies.moving = e.target.checked; e.target.blur(); });
  const KEY = { KeyB: 'add', KeyN: 'del', Tab: 'help', KeyT: 'photo', KeyM: 'mute' }; input.onKey = (c) => { if (g.state === 'title') { if (!/^(F\d+|Tab|Alt|Meta|Control|Shift)/.test(c)) { begin(); input.buf.clear(); } return; } if (c !== 'KeyT' && c !== 'KeyM') stopIdle(); if (KEY[c]) act[KEY[c]](); };
  const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), nd = new THREE.Vector2(); input.onClick = (e) => { if (g.state === 'title') { begin(); return; } stopIdle(); if (g.skills.ulting) return; nd.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(nd, rig.cam); const p = ray.ray.intersectPlane(pl, new THREE.Vector3()); if (p && Math.hypot(p.x, p.z) < ARENA_R - 3 && !dummies.add(p.x, p.z)) hud.toast('Đã đủ 24 con, sân không chứa thêm được'); };
  addEventListener('pointermove', (e) => { tableau.parallax.tx = e.clientX / innerWidth * 2 - 1; tableau.parallax.ty = 1 - e.clientY / innerHeight * 2; });

  // ---------------------------------------------------------------- vòng lặp
  const step = (raw) => {
    const real = clamp(raw, 0, 1 / 20); let dt = real; if (g.freeze > 0) { g.freeze -= real; dt = real * .05; } if (helpEl.open) dt = 0; g.time += dt; shared.uTime.value += dt; const ax = g.axis();
    if (g.state === 'play' && !idle) { const active = ax.any || input.down.size || Math.abs(input.drag.x) + Math.abs(input.drag.y) > 0 || skills.ulting || skills.diving || g.domain.on || skills.form === 'night' || skills.fight > 0 || !hero.grounded || helpEl.open; afk = active ? 0 : afk + real; if (afk > 5) startIdle(); } if (idle && (ax.any || Math.abs(input.drag.x) + Math.abs(input.drag.y) > 3)) stopIdle();
    if (dt > 0) {
      skills.update(dt); hero.move(dt, ax, g.state === 'play' && !skills.ulting && !idle); g.scripts.update(dt); tableau.update(dt); hero.animate(dt); g.decoy.update(dt); demon.update(dt, hero, rig.cam, tableau.on ? rig.cam.position : (dummies.target(hero.pos, hero.yaw, 12)?.chest ?? rig.cam.position)); demon.updateImps(dt); g.hands.update(dt); dummies.update(dt, hero); g.fx.update(dt); g.vortex.update(dt); g.pool.update(dt, hero.pos); g.snakes.update(dt, rig.cam); g.domain.update(dt, hero.pos); g.tendrils.update(dt); g.ravens.update(dt, hero); g.rings.update(dt); g.cyclops.update(dt); g.wolf.update(dt); g.wave.update(dt); g.stag.update(dt); g.crags.update(dt); g.chains.update(dt, g.time);
    }
    rig.update(real, g.state === 'play' && !idle ? input : null, hero); g.eyes.update(dt, rig.cam, rig.cam.position); g.smoke.update(dt); g.sparks.update(dt); world.gloom.value = damp(world.gloom.value, world.gloomTo, 2.4, dt); world.update(dt, hero.pos); light(real);
    const P = world.push.value; P[0].set(hero.pos.x, 0, hero.pos.z, .75); for (let i = 1; i < 6; i++) { const h = g.hands.all[i - 1]; if (h && h.busy && h.pos.y < 1.6) P[i].set(h.pos.x, 0, h.pos.z, 1.1 * h.scale + .4); else P[i].set(0, -99, 0, 0); }
    const f = renderer.fx; g._flash = damp(g._flash, 0, 9, real); g._impact = Math.max(0, g._impact - real); f.flash = g._flash * .55; f.impact = g._impact > 0 ? 1 : 0; f.dark = damp(f.dark, g.darkTo, 3, real); f.mono = damp(f.mono, g.monoTo, 5, real); world.mono.value = f.mono; g._fade = damp(g._fade, 0, 2.2, real); g._black = damp(g._black, g.black, 42, real); f.fade = Math.max(g._fade, g._black); f.aberr = damp(f.aberr, g._impact > 0 ? .035 : 0, 14, real); hud.update(real, rig.cam); input.endFrame(); renderer.render(scene, rig.cam, g.time);
  };
  // ánh sáng chính trên người cô bé luôn chếch trước trái máy quay, viền sáng thì theo mặt trăng thật
  let keyYaw = null; const light = (dt) => { const c = rig.cam.position, y = Math.atan2(c.x - hero.pos.x, c.z - hero.pos.z) - .62; keyYaw = keyYaw === null || Math.abs(wrapPi(y - keyYaw)) > 1.6 ? y : keyYaw + wrapPi(y - keyYaw) * (1 - Math.exp(-dt * 2.4)); const u = heroUniforms; u.uKey.value.set(Math.sin(keyYaw) * .62, .72, Math.cos(keyYaw) * .62).normalize().transformDirection(rig.cam.matrixWorldInverse); u.uMoonV.value.copy(MOON).transformDirection(rig.cam.matrixWorldInverse); u.uFoot.value = hero.pos.y; u.uDark.value = world.gloom.value * .55 * (1 - world.voidK); }; g.step = step; let last = performance.now(); g.auto = true; const loop = (now) => { const raw = Math.max(0, (now - last) / 1000); last = now; if (g.auto) { step(raw); renderer.adapt(raw); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); window.__ready = true;
}
const _v = new THREE.Vector3(), MOON = new THREE.Vector3(.325, .385, -.865).normalize();
main().catch((e) => { console.error(e); go.textContent = 'Không tải được game'; const p = document.createElement('p'); p.className = 'lead'; p.textContent = location.protocol === 'file:' ? 'Trình duyệt chặn mở trực tiếp từ ổ đĩa. Hãy chạy qua máy chủ web, xem README.' : 'Hãy tải lại trang. Nếu vẫn lỗi, bật tăng tốc phần cứng (WebGL2) trong trình duyệt.'; $('#start').append(p); });
