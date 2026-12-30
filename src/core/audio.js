// Âm thanh tạo hoàn toàn bằng WebAudio, không cần file nhạc.
import { rand } from './util.js';
export class AudioSys {
  constructor() { this.on = true; this.ctx = null; this.last = {}; try { this.on = localStorage.getItem('da-anh-mute') !== '1'; } catch { /* không có bộ nhớ thì thôi */ } }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; let c; try { c = this.ctx = new C(); } catch { return; }
    this.master = c.createGain(); this.master.gain.value = this.on ? .75 : 0; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination);
    const n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // vang nhẹ kiểu sân đền rộng
    const L = c.sampleRate * 2.4, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); for (let i = 0; i < L; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .32; this.rev.connect(rg).connect(this.master); this._ambient();
  }
  toggle() { this.on = !this.on; try { localStorage.setItem('da-anh-mute', this.on ? '0' : '1'); } catch { /* bỏ qua */ } if (this.master) this.master.gain.setTargetAtTime(this.on ? .75 : 0, this.ctx.currentTime, .05); return this.on; }
  _ambient() { const c = this.ctx, w = c.createBufferSource(); w.buffer = this.noise; w.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .7; const g = c.createGain(); g.gain.value = .035; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .09; lg.gain.value = 220; l.connect(lg).connect(f.frequency); l.start(); w.connect(f).connect(g).connect(this.master); w.start(); for (const [fr, a] of [[55, .030], [82.6, .016], [110.4, .010]]) { const o = c.createOscillator(), og = c.createGain(), t = c.createOscillator(), tg = c.createGain(); o.type = 'sine'; o.frequency.value = fr; og.gain.value = a; t.frequency.value = rand(.05, .16); tg.gain.value = a * .6; t.connect(tg).connect(og.gain); t.start(); o.connect(og).connect(this.master); og.connect(this.rev); o.start(); } const bell = () => { if (this.ctx.state === 'running') this._bell(rand(.6, 1) * .05, 392); setTimeout(bell, rand(14, 30) * 1000); }; setTimeout(bell, 4000); }
  _bell(a, f) { for (const [k, g, d] of [[1, 1, 4.5], [2.01, .5, 3], [2.76, .35, 2.2], [5.4, .15, 1.2]]) this._tone('sine', f * k, f * k, a * g, .004, d, true); }
  _env(g, a, at, dur) { const t = this.ctx.currentTime; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(a, .0002), t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + dur); return t + at + dur; }
  _tone(type, f0, f1, a, at, dur, wet = false, delay = 0) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; const t = c.currentTime + delay; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + at + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(a, .0002), t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + dur); o.connect(g).connect(this.master); if (wet) g.connect(this.rev); o.start(t); o.stop(t + at + dur + .05); return o; }
  _noise(type, f0, f1, q, a, at, dur, wet = false, delay = 0) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = rand(.85, 1.15); f.type = type; f.Q.value = q; const t = c.currentTime + delay; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + at + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(a, .0002), t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + dur); s.connect(f).connect(g).connect(this.master); if (wet) g.connect(this.rev); s.start(t, rand(0, 1.2)); s.stop(t + at + dur + .05); }
  play(n, p = 1) {
    const c = this.ctx; if (!c || !this.on || c.state !== 'running') return; const now = c.currentTime; if (now - (this.last[n] ?? -1) < .035) return; this.last[n] = now; const N = this._noise.bind(this), T = this._tone.bind(this);
    switch (n) {
      case 'whoosh': N('bandpass', 380 / p, 1500 / p, 1.1, .20, .05, .16); N('lowpass', 260, 120, .8, .22 * p, .03, .22); break;
      case 'hit': N('bandpass', 1900, 420, .8, .30, .002, .09); T('sine', 150, 46, .42, .002, .16); N('highpass', 3800, 2400, .6, .08, .001, .05); break;
      case 'slam': T('sine', 96, 27, .85, .003, .55, true); N('lowpass', 900, 70, .8, .60, .002, .42, true); N('bandpass', 2300, 500, .6, .20, .001, .10); break;
      case 'crush': T('sine', 130, 24, .8, .002, .5, true); for (let i = 0; i < 6; i++) N('bandpass', rand(900, 3400), rand(300, 900), 3, .26, .001, .05, false, i * .028 + rand(.012)); break;
      case 'bite': for (let i = 0; i < 4; i++) N('bandpass', 2600 - i * 420, 700, 2.4, .36, .001, .05, true, i * .018); T('sawtooth', 92, 30, .34, .003, .42, true); break;
      case 'eyes': for (const [f, d] of [[1244, 0], [1318, .05], [1864, .10], [2489, .16]]) T('sine', f, f * 1.012, .045, .012, .8, true, d); N('bandpass', 5200, 7600, 5, .05, .10, .4, true); break;
      case 'beam': { const a = T('sawtooth', 196, 184, .085, .05, 1.25, true); T('square', 293, 311, .035, .05, 1.2, true); T('sine', 1568, 1480, .03, .05, 1.2, true); N('bandpass', 1800, 2600, 4, .10, .08, 1.15); void a; break; }
      case 'roar': { const o = T('sawtooth', 74, 38, .34, .09, .95, true), l = c.createOscillator(), g = c.createGain(); l.frequency.value = 27; g.gain.value = 34; l.connect(g).connect(o.frequency); l.start(); l.stop(now + 1.2); N('bandpass', 320, 170, 1.8, .55, .08, .85, true); N('bandpass', 1100, 520, 3, .16, .06, .6, true); break; }
      case 'rise': N('lowpass', 90, 700, 1.2, .40, .22, .30, true); T('sine', 42, 88, .30, .20, .30); break;
      case 'drag': N('bandpass', 160, 420, 1.6, .42, .16, .40, true); T('triangle', 58, 44, .24, .1, .45); break;
      case 'cast': T('triangle', 220, 440, .10, .02, .26, true); T('sine', 659, 622, .05, .02, .5, true); N('bandpass', 900, 2400, 2, .10, .06, .2); break;
      case 'ult': T('sine', 55, 36, .55, .05, 1.6, true); this._bell(.16, 196); N('lowpass', 200, 1400, 1, .30, .7, .5, true); break;
      case 'mask': this._bell(.11, 523); T('sine', 311, 207, .10, .1, .8, true); break;
      case 'unmask': T('sine', 330, 82, .16, .02, .7, true); N('bandpass', 1500, 200, 1, .18, .02, .5, true); break;
      case 'full': this._bell(.10, 659); break;
      case 'jump': N('bandpass', 500, 1300, 1.2, .16, .02, .13); T('sine', 180, 330, .08, .01, .12); break;
      case 'dash': N('bandpass', 700, 260, .9, .36, .015, .24); T('sine', 140, 58, .22, .01, .22); break;
      case 'swap': T('sine', 880, 220, .12, .004, .28, true); T('sine', 220, 880, .10, .004, .28, true); N('bandpass', 2600, 500, 1.4, .30, .004, .3, true); break;
      case 'flick': N('highpass', 2600, 4200, .8, .30, .001, .05); T('square', 520, 130, .10, .001, .07); break;
      case 'step': N('lowpass', 700, 240, .8, .05 * p, .002, .06); break;
      case 'ui': T('triangle', 660, 880, .06, .004, .08); break;
      case 'deny': T('triangle', 160, 120, .08, .004, .12); break;
      case 'sink': N('lowpass', 900, 120, 1.4, .42, .02, .34, true); T('sine', 170, 44, .26, .01, .34); for (let i = 0; i < 4; i++) T('sine', rand(240, 420), rand(520, 900), .035, .004, .05, true, .08 + i * .06); break;
      case 'emerge': N('lowpass', 140, 1500, 1, .52, .02, .22, true); T('sine', 62, 150, .34, .01, .20); for (let i = 0; i < 6; i++) N('bandpass', rand(900, 2600), rand(400, 900), 3, .10, .002, .06, true, .06 + i * .035); break;
      case 'vortex': T('sawtooth', 64 * p, 210 * p, .09, .30, .55, true); N('bandpass', 260, 2100 * p, 2.6, .24, .34, .45, true); T('sine', 880 * p, 220, .05, .05, .9, true); break;
      case 'clap': N('lowpass', 1300, 120, .8, .60, .002, .26, true); T('sine', 110, 38, .60, .002, .30, true); break;
      case 'hiss': N('highpass', 5200, 7400, .7, .13, .015, .13, true); N('bandpass', 3100, 4200, 5, .07, .01, .10, true, .05); break;
      case 'squeeze': N('bandpass', 260, 700, 6, .34, .03, .14); T('sawtooth', 70, 104, .10, .03, .16, true); break;
      case 'void': T('sine', 74, 24, .55, .30, 1.5, true); N('lowpass', 1400, 60, 1, .42, .25, 1.1, true); T('sine', 1480, 370, .03, .3, 1.4, true); break;
      case 'blink': N('lowpass', 420, 60, 1, .34, .01, .12); T('sine', 58, 36, .50, .006, .40, true); break;
      case 'open': for (let i = 0; i < 9; i++) T('sine', rand(900, 2600), rand(1000, 2900), .028, .005, .35, true, i * .02); T('triangle', 98, 147, .20, .02, .9, true); break;
      case 'sting': for (const f of [233, 247, 349, 370]) T('sawtooth', f, f * .985, .040 * p, .008, .9, true); N('highpass', 3000, 6000, 1, .08, .002, .22, true); break;
      case 'caw': for (let i = 0; i < 5; i++) { const f = rand(620, 980) * (p > 1 ? 1.1 : 1), d = i * rand(.03, .07); T('sawtooth', f, f * .62, .055, .012, .13, true, d); N('bandpass', f * 1.9, f * 1.2, 5, .11, .01, .12, true, d); } break;
      case 'wing': for (let i = 0; i < 4; i++) N('bandpass', 520 * p, 170, .9, .26, .02, .10, false, i * .055); N('lowpass', 420, 110, .9, .30, .03, .26); break;
      case 'spear': for (let i = 0; i < 5; i++) { N('highpass', 2400, 5200, 1, .11, .002, .07, false, i * .012); T('triangle', 420, 90, .09, .002, .10, false, i * .012); } N('lowpass', 1200, 160, .9, .36, .004, .16); break;
      case 'pop': for (let i = 0; i < 10; i++) T('sine', rand(190, 360), rand(520, 820), .05, .004, .07, true, i * .022); break;
      case 'beam2': { T('sawtooth', 98, 131, .10, .08, 1.0, true); T('square', 587, 622, .022, .05, 1.0, true); N('bandpass', 2600, 5200, 3, .07, .1, .95, true); break; }
      case 'laugh': for (let i = 0; i < 7; i++) { const f = 150 * p * (1 - i * .035), d = i * .085; T('sawtooth', f * 1.25, f * .8, .085, .008, .070, true, d); N('bandpass', f * 5, f * 3.4, 4, .10, .008, .06, true, d); } break;
      case 'chomp': for (let i = 0; i < 3; i++) N('bandpass', 2100 - i * 380, 620, 2.6, .32, .001, .045, true, i * .016); T('sine', 120, 42, .42, .002, .20); break;
      case 'growl': { const o = T('sawtooth', 58 * p ** .3, 41, .20 * Math.min(1.4, p), .16, 1.0, true); void o; for (let i = 0; i < 10; i++) N('lowpass', rand(180, 340), 90, 2, .16, .015, .07, false, i * .085); T('sine', 44, 33, .34, .1, 1.1, true); break; }
      case 'tug': N('bandpass', 1700, 900, 7, .14, .004, .12, true); T('triangle', 205, 188, .10, .004, .18, true); break;
      case 'chain': for (let i = 0; i < 6; i++) { T('square', rand(1300, 3100), rand(900, 2100), .030, .001, .16, true, i * .018); N('bandpass', rand(2400, 5200), 1500, 6, .16, .001, .06, true, i * .02); } T('sine', 140, 50, .40, .002, .22, true); break;
      case 'plop': N('lowpass', 600, 160, 1, .16, .003, .12); T('sine', 210, 90, .12, .003, .12); break;
    }
  }
}
