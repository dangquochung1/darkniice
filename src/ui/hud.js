// Giao diện: lá bùa chiêu thức, thanh bóng tối, tâm trạng quái, số sát thương, bảng bù nhìn.
import * as THREE from 'three';
import { MOODS } from '../hero/skills.js';
import { rand, clamp } from '../core/util.js';

const I = (p) => `<svg viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`;
const ICON = {
  J: I('<path d="M12 5c5 10 6 22 1 36 8-11 9-26-1-36zM21 4c5 11 6 25 1 40 8-13 9-29-1-40zM30 5c5 11 6 24 0 38 9-12 10-27 0-38zM38 8c4 9 5 20-1 31 8-10 9-22 1-31z"/>'),
  K: I('<path d="M24 4l9 11h-5v9h-8v-9h-5z"/><path d="M7 30c2-3 5-2 6 1l2 4c5 3 13 3 18 0l2-4c1-3 4-4 6-1 1 6-6 14-17 14S6 36 7 30z"/>'),
  L: I('<path d="M22 13c7-4 17-1 19 7 2 9-4 17-13 17-7 0-12-4-12-11 0-6 2-10 6-13zm-1 9c4 2 8 2 11-1M20 27c4 2 9 2 13-1M21 32c3 2 7 2 10 0" /><path d="M3 15h10l-1 2H3zM1 23h12v2H1zM4 32h11l1 2H4z"/>'),
  U: I('<ellipse cx="24" cy="39" rx="20" ry="5"/><path d="M11 37c-1-8-4-11-3-19 1-3 4-2 4 1l2 9 1 9zM22 37c-1-10-2-18-1-26 0-4 5-4 6 0 0 9 0 17-1 26zM33 37l2-10c1-3 1-6 2-9 1-3 4-3 4 0 0 7-3 11-4 19z"/>'),
  I: I('<path d="M2 21C9 9 39 9 46 21 39 33 9 33 2 21z"/><circle cx="24" cy="21" r="9.4" class="lo"/><circle cx="24" cy="21" r="3.6"/><path d="M13 31c0 5-3 6-2 12 1-5 4-6 4-11zM23 33c0 5-1 6 0 12 2-5 2-7 2-12zM34 31c0 5 3 6 2 12-1-5-4-6-4-11z"/>'),
  O: I('<path d="M24 3c13 0 21 9 21 21s-8 21-21 21S3 36 3 24 11 3 24 3z"/><g class="lo"><path d="M24 20c-3-4-3-7 0-13 3 6 3 9 0 13zM24 28c3 4 3 7 0 13-3-6-3-9 0-13zM17 21c-5 0-7-2-10-8 6 2 9 4 10 8zM31 27c5 0 7 2 10 8-6-2-9-4-10-8zM31 21c1-4 4-6 10-8-3 6-5 8-10 8zM17 27c-1 4-4 6-10 8 3-6 5-8 10-8z"/></g>'),
  H: I('<path d="M8 3l9 9c4-2 10-2 14 0l9-9c2 9 2 15-1 21-2 10-8 18-15 21C17 42 11 34 9 24 6 18 6 12 8 3z"/><g class="lo"><path d="M12 22c4-1 7 0 9 4-4 1-8 0-9-4zM36 22c-4-1-7 0-9 4 4 1 8 0 9-4zM22 34h4l-2 3z"/></g>'),
};
const SK = [['J', 'Dạ Thủ'], ['K', 'Nhảy'], ['L', 'Ảnh Độn'], ['U', 'Phược Ảnh'], ['I', 'Bách Nhãn'], ['O', 'Dạ Thực'], ['H', 'Mặt Nạ']];
const fmt = (n) => Math.round(n).toLocaleString('vi-VN'); const _v = new THREE.Vector3();

export class Hud {
  constructor(g, root) {
    this.g = g; this.root = root; const $ = (s) => root.querySelector(s); this.$ = $;
    $('#skills').innerHTML = SK.map(([k, n], i) => `${i === 3 || i === 6 ? '<i class="gap"></i>' : ''}<button class="ofuda" data-k="${k}" aria-label="${n}, phím ${k}"><span class="ink"></span>${ICON[k]}<b>${k}</b><small>${n}</small><em></em></button>`).join('');
    this.slot = {}; root.querySelectorAll('.ofuda').forEach((b) => { const k = b.dataset.k; this.slot[k] = { b, ink: b.querySelector('.ink'), em: b.querySelector('em') }; b.addEventListener('click', () => { g.input.buf.set('Key' + k, performance.now()); b.blur(); }); });
    this.nums = Array.from({ length: 44 }, () => { const d = document.createElement('div'); d.className = 'num'; $('#nums').append(d); return { d, t: 9, p: new THREE.Vector3(), vx: 0 }; }); this.ni = 0; this.dps = []; this.fps = 60; this.t = 0;
  }
  damage(d, n, o) { const s = this.nums[this.ni = (this.ni + 1) % this.nums.length]; s.p.copy(d.chest); s.p.x += rand(-.35, .35); s.p.y += rand(.3, .75); s.p.z += rand(-.35, .35); s.t = 0; s.vx = rand(-26, 26); s.big = n >= 500 || o.crit; s.d.textContent = fmt(n); s.d.className = 'num on' + (n >= 1500 ? ' huge' : s.big ? ' big' : ''); this.dps.push([this.g.time, n]); }
  cast(k, name, mood) { const e = this.$('#cast'); e.innerHTML = `<span>${name}</span>${mood ? `<i>${mood}</i>` : ''}`; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); const s = this.slot[k]?.b; if (s) { s.classList.remove('use'); void s.offsetWidth; s.classList.add('use'); } }
  deny(k) { const s = this.slot[k]?.b; if (s) { s.classList.remove('deny'); void s.offsetWidth; s.classList.add('deny'); } this.g.audio.play('deny'); }
  toast(t) { const e = this.$('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this._to); this._to = setTimeout(() => e.classList.remove('on'), 2600); }
  cinema(on) { this.root.classList.toggle('cinema', on); }
  update(dt, cam) {
    const g = this.g, s = g.skills; this.t += dt; const max = { U: 5.5, I: 6.5, O: 16, L: .75 }; for (const k in max) { const c = s.cd[k], x = this.slot[k], r = c / max[k]; if (r !== x.r) { x.r = r; x.ink.style.transform = `scaleY(${r.toFixed(3)})`; x.em.textContent = c > 1 ? Math.ceil(c / (s.possess > 0 && k !== 'L' ? 2.2 : 1)) : ''; x.b.classList.toggle('cd', c > 0); } }
    const gg = s.gauge; if (gg !== this._g) { this._g = gg; this.$('#gauge i').style.transform = `scaleX(${gg / 100})`; this.slot.H.ink.style.transform = `scaleY(${1 - gg / 100})`; this.slot.H.b.classList.toggle('ready', gg >= 100 && s.possess <= 0); this.root.classList.toggle('possess', s.possess > 0); }
    if (s.mood !== this._m) { this._m = s.mood; const m = this.$('#mood'); m.dataset.m = s.mood; m.querySelector('b').textContent = MOODS[s.mood].name; m.querySelector('small').textContent = MOODS[s.mood].hint; m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop'); }
    if (s.count !== this._c) { this._c = s.count; const c = this.$('#combo'); c.classList.toggle('on', s.count > 1); if (s.count > 1) { c.querySelector('b').textContent = s.count; c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); } } this.$('#decoy').classList.toggle('on', g.decoy.on);
    const w = innerWidth, h = innerHeight; for (const n of this.nums) { if (n.t > .95) { if (n.on) { n.on = false; n.d.className = 'num'; } continue; } n.on = true; n.t += dt; _v.copy(n.p).project(cam); if (_v.z > 1) { n.d.style.opacity = 0; continue; } const k = n.t / .95, y = -54 * (1 - (1 - k) ** 3); n.d.style.transform = `translate(${((_v.x * .5 + .5) * w + n.vx * k).toFixed(1)}px,${((-_v.y * .5 + .5) * h + y).toFixed(1)}px) translate(-50%,-50%) scale(${(k < .12 ? 1.7 - k * 5.8 : 1).toFixed(3)})`; n.d.style.opacity = k > .6 ? (1 - k) / .4 : 1; }
    this._st = (this._st || 0) - dt; this._fa = (this._fa || 0) + 1; this._ft = (this._ft || 0) + dt; if (this._st <= 0) { this._st = .3; while (this.dps.length && this.dps[0][0] < g.time - 5) this.dps.shift(); const sum = this.dps.reduce((a, x) => a + x[1], 0); this.$('#st-dps').textContent = fmt(sum / 5); this.$('#st-total').textContent = fmt(g.dummies.total); this.$('#st-n').textContent = g.dummies.list.length; this.fps = this._fa / this._ft; this._fa = this._ft = 0; this.$('#fps').textContent = `${Math.round(this.fps)} FPS · ${Math.round(g.renderer.quality * 100)}%`; }
  }
}
