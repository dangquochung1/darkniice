// Giao diện: lá bùa chiêu thức, thanh bóng tối, số sát thương, bảng bù nhìn.
import * as THREE from 'three';
import { CD, NAMES, SHORT } from '../skills/base.js';
import { rand } from '../core/util.js';

const I = (p) => `<svg viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`;
const ICON = {
  J: I('<path d="M12 5c5 10 6 22 1 36 8-11 9-26-1-36zM21 4c5 11 6 25 1 40 8-13 9-29-1-40zM30 5c5 11 6 24 0 38 9-12 10-27 0-38zM38 8c4 9 5 20-1 31 8-10 9-22 1-31z"/>'),
  K: I('<path d="M24 4l9 11h-5v9h-8v-9h-5z"/><path d="M7 30c2-3 5-2 6 1l2 4c5 3 13 3 18 0l2-4c1-3 4-4 6-1 1 6-6 14-17 14S6 36 7 30z"/>'),
  L: I('<path d="M4 31c4-7 12-9 21-9 11 0 19 3 19 9 0 7-9 11-21 11-9 0-13-2-17-4-3-2-4-4-2-7z"/><g class="lo"><circle cx="19" cy="28" r="5"/><circle cx="32" cy="28" r="5"/></g><circle cx="19.8" cy="28" r="2.1"/><circle cx="32.8" cy="28" r="2.1"/><path d="M2 14h13l-1 2H2zM6 7h17l-1 2H6zM21 14h9l-1 2h-8z"/>'),
  U: I('<path d="M17 3h14v10l3 3v9c0 4-4 6-10 6s-10-2-10-6v-9l3-3z"/><g class="lo"><path d="M18 17h2v7h-2zM23 17h2v8h-2zM28 17h2v7h-2z"/></g><path d="M12 45C3 43 1 33 8 28c-3 6 0 10 5 11 3 1 3 5-1 6zM36 45c9-2 11-12 4-17 3 6 0 10-5 11-3 1-3 5 1 6zM16 36h16l-3 3H19z"/>'),
  I: I('<path d="M31 4c6 0 10 3 11 7l-5 3-8-1c-4 0-6 2-5 4 2 3 14 2 15 10 1 6-6 9-14 9-7 0-13 0-13 2 0 3 9 3 20 2l-1 4C18 46 6 46 6 38c0-6 7-7 15-7 7 0 11-1 11-3 0-4-14-2-16-10C14 10 22 4 31 4z"/><path d="M41 12l5 0-2 1.500 2 2-6-1.500z"/><circle class="lo" cx="34" cy="8.500" r="1.600"/>'),
  O: I('<path d="M4 25c8-13 32-13 40 0-8 12-32 12-40 0z"/><circle cx="24" cy="25" r="7.600" class="lo"/><circle cx="24" cy="25" r="3.200"/><path d="M4 9c3-4 10-4 13 0-3 4-10 4-13 0zM29 7c3-4 11-4 14 0-3 4-11 4-14 0zM5 42c3-4 9-4 12 0-3 3-9 3-12 0zM30 42c3-4 10-4 13 0-3 4-10 4-13 0z"/><g class="lo"><circle cx="10.500" cy="9" r="1.500"/><circle cx="36" cy="7" r="1.600"/><circle cx="11" cy="42" r="1.400"/><circle cx="36.500" cy="42" r="1.500"/></g>'),
  H: I('<path d="M8 3l9 9c4-2 10-2 14 0l9-9c2 9 2 15-1 21-2 10-8 18-15 21C17 42 11 34 9 24 6 18 6 12 8 3z"/><g class="lo"><path d="M12 22c4-1 7 0 9 4-4 1-8 0-9-4zM36 22c-4-1-7 0-9 4 4 1 8 0 9-4zM22 34h4l-2 3z"/></g>'),
};
// hình thẻ của dạng H
const ICON_N = {
  J: I('<path d="M22 46C6 38 4 20 8 3c2 14 6 26 17 34zM26 44C15 32 15 16 19 1c1 15 4 26 11 36zM30 43c-4-12-2-26 5-38-1 14-1 25 0 35zM35 43c0-10 4-21 12-29-4 11-6 20-7 29z"/>'),
  K: I('<path d="M22 20C18 11 11 6 1 5c1 4 3 6 6 8-3 0-4 0-6-1 1 5 5 8 9 9-2 1-4 1-6 1 3 4 7 6 11 6-1 2-3 3-5 3 4 3 9 3 12 0zM26 20c4-9 11-14 21-15-1 4-3 6-6 8 3 0 4 0 6-1-1 5-5 8-9 9 2 1 4 1 6 1-3 4-7 6-11 6 1 2 3 3 5 3-4 3-9 3-12 0zM21 20h6l1 14-4 11-4-11z"/>'),
  L: I('<path d="M46 17c-4-4-9-5-13-3C28 9 18 4 4 5c4 2 7 4 9 7-3-1-6-1-9 0 5 1 9 4 11 7-3 0-5 0-8 2 6 0 11 2 15 6l-15 8 10-1-4 6 9-6c7 0 12-4 14-11l3-4z"/><circle class="lo" cx="36.500" cy="17.500" r="1.400"/>'),
  U: I('<path d="M24 2c13 0 22 9 22 22s-9 22-22 22S2 37 2 24 11 2 24 2z"/><g class="lo"><circle cx="24" cy="17" r="10.500"/><path d="M7 28c10 7 24 7 34 0-1 9-8 14-17 14S8 37 7 28z"/></g><path d="M24 9.500a7.500 7.500 0 1 0 7.500 7.500h-2.200a5.300 5.300 0 1 1-5.300-5.300zM24 13.700a3.300 3.300 0 1 0 3.300 3.300h-2a1.300 1.300 0 1 1-1.300-1.300zM12.500 30l3 6 1.500-4.500zM20 32l3 6 2-6zM29 31.700l3 5.300 2-7zM18 41l3-5 2.500 5.600zM26.500 41.500l2.500-5 3 3.800z"/>'),
  I: I('<circle cx="24" cy="24" r="13"/><circle cx="24" cy="24" r="9" class="lo"/><circle cx="24" cy="24" r="5.200"/><circle cx="24" cy="24" r="2.200" class="lo"/><path d="M22.600 1h2.800l-.6 8h-1.600zM22.600 47h2.800l-.6-8h-1.600zM1 22.600v2.800l8-.6v-1.600zM47 22.600v2.800l-8-.6v-1.600zM6.700 8.700l2-2 5.100 6.200-1 1zM41.300 8.700l-2-2-5.100 6.200 1 1zM6.700 39.300l2 2 5.100-6.200-1-1zM41.300 39.300l-2 2-5.100-6.200 1-1z"/>'),
  O: I('<path d="M21 22C14 21 8 18 6 11c-2-1-3-4-3-7 1 2 3 4 4 4 0-3 0-5 2-7 0 5 1 9 3 11 1-3 1-6 3-8 0 6 1 11 8 14zM27 22c7-1 13-4 15-11 2-1 3-4 3-7-1 2-3 4-4 4 0-3 0-5-2-7 0 5-1 9-3 11-1-3-1-6-3-8 0 6-1 11-8 14z"/><path d="M24 17l5 4 1 6 13 4 5 9-7-2 1 8-6-6-2 6-4-6-3 7-3-6-3 6-3-7-4 6-2-6-6 6 1-8-7 2 5-9 13-4 1-6z"/><g class="lo"><path d="M19.500 25l3 1.500-2.500 1zM28.500 25l-3 1.500 2.500 1z"/></g>'),
}; ICON_N.H = ICON.H;
const SK = ['J', 'K', 'L', 'U', 'I', 'O', 'H'];
const fmt = (n) => Math.round(n).toLocaleString('vi-VN'); const _v = new THREE.Vector3();

export class Hud {
  constructor(g, root) {
    this.g = g; this.root = root; const $ = (s) => root.querySelector(s); this.$ = $;
    $('#skills').innerHTML = SK.map((k, i) => { const n = NAMES.normal[k]; return `${i === 3 || i === 6 ? '<i class="gap"></i>' : ''}<button class="ofuda" data-k="${k}" aria-label="${n}, phím ${k}"><span class="ink"></span><span class="ic">${ICON[k]}</span><b>${k}</b><small>${SHORT[n] ?? n}</small><em></em></button>`; }).join('');
    this.slot = {}; root.querySelectorAll('.ofuda').forEach((b) => { const k = b.dataset.k; this.slot[k] = { b, ink: b.querySelector('.ink'), em: b.querySelector('em') }; const key = 'Key' + k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); g.input.down.add(key); g.input.buf.set(key, performance.now()); b.setPointerCapture?.(e.pointerId); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => g.input.down.delete(key)); b.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') g.input.buf.set(key, performance.now()); }); });
    this.nums = Array.from({ length: 44 }, () => { const d = document.createElement('div'); d.className = 'num'; $('#nums').append(d); return { d, t: 9, p: new THREE.Vector3(), vx: 0 }; }); this.ni = 0; this.dps = []; this.fps = 60; this.t = 0;
  }
  damage(d, n, o) { const s = this.nums[this.ni = (this.ni + 1) % this.nums.length]; s.p.copy(d.chest); s.p.x += rand(-.35, .35); s.p.y += rand(.3, .75); s.p.z += rand(-.35, .35); s.t = 0; s.vx = rand(-26, 26); s.big = n >= 500 || o.crit; s.d.textContent = fmt(n); s.d.className = 'num on' + (n >= 1500 ? ' huge' : s.big ? ' big' : ''); this.dps.push([this.g.time, n]); }
  cast(k, name, mood) { const e = this.$('#cast'); e.innerHTML = `<span>${name}</span>${mood ? `<i>${mood}</i>` : ''}`; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); const s = this.slot[k]?.b; if (s) { s.classList.remove('use'); void s.offsetWidth; s.classList.add('use'); } }
  deny(k) { const s = this.slot[k]?.b; if (s) { s.classList.remove('deny'); void s.offsetWidth; s.classList.add('deny'); } this.g.audio.play('deny'); }
  toast(t) { const e = this.$('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this._to); this._to = setTimeout(() => e.classList.remove('on'), 2600); }
  cinema(on) { this.root.classList.toggle('cinema', on); }
  update(dt, cam) {
    const g = this.g, s = g.skills, max = CD[s.form]; this.t += dt; for (const k in max) { const c = s.cd[k], x = this.slot[k], r = Math.min(1, c / max[k]); if (r !== x.r) { x.r = r; x.ink.style.transform = `scaleY(${r.toFixed(3)})`; x.em.textContent = c > 1 ? Math.ceil(c) : ''; x.b.classList.toggle('cd', c > 0); } }
    if (s.form !== this._form) { this._form = s.form; const N = s.form === 'night'; this.root.classList.toggle('night', N); for (const k of SK) { const b = this.slot[k].b, n = NAMES[s.form][k]; b.querySelector('.ic').innerHTML = (N ? ICON_N : ICON)[k]; b.querySelector('small').textContent = SHORT[n] ?? n; b.setAttribute('aria-label', `${n}, phím ${k}`); } }
    const gg = s.gauge; if (gg !== this._g || s.noCd !== this._nc) { this._g = gg; this._nc = s.noCd; this.$('#gauge i').style.transform = `scaleX(${gg / 100})`; this.slot.H.ink.style.transform = `scaleY(${s.noCd ? 0 : 1 - gg / 100})`; this.slot.H.b.classList.toggle('ready', (gg >= 100 || s.noCd) && s.form === 'normal');  }
    if (s.count !== this._c) { this._c = s.count; const c = this.$('#combo'); c.classList.toggle('on', s.count > 1); if (s.count > 1) { c.querySelector('b').textContent = s.count; c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); } } this.$('#decoy').classList.toggle('on', g.decoy.on);
    const w = innerWidth, h = innerHeight; for (const n of this.nums) { if (n.t > .95) { if (n.on) { n.on = false; n.d.className = 'num'; } continue; } n.on = true; n.t += dt; _v.copy(n.p).project(cam); if (_v.z > 1) { n.d.style.opacity = 0; continue; } const k = n.t / .95, y = -54 * (1 - (1 - k) ** 3); n.d.style.transform = `translate(${((_v.x * .5 + .5) * w + n.vx * k).toFixed(1)}px,${((-_v.y * .5 + .5) * h + y).toFixed(1)}px) translate(-50%,-50%) scale(${(k < .12 ? 1.7 - k * 5.8 : 1).toFixed(3)})`; n.d.style.opacity = k > .6 ? (1 - k) / .4 : 1; }
    this._st = (this._st || 0) - dt; this._fa = (this._fa || 0) + 1; this._ft = (this._ft || 0) + dt; if (this._st <= 0) { this._st = .3; while (this.dps.length && this.dps[0][0] < g.time - 5) this.dps.shift(); const sum = this.dps.reduce((a, x) => a + x[1], 0); this.$('#st-dps').textContent = fmt(sum / 5); this.$('#st-total').textContent = fmt(g.dummies.total); this.$('#st-n').textContent = g.dummies.list.length; this.fps = this._fa / this._ft; this._fa = this._ft = 0; this.$('#fps').textContent = `${Math.round(this.fps)} FPS · ${g.renderer.pw}×${g.renderer.ph}`; }
  }
}
