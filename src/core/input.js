// Bàn phím + chuột. Có bộ đệm phím để bấm sớm vẫn ăn chiêu.
export class Input {
  constructor(el) {
    this.down = new Set(); this.buf = new Map(); this.el = el; this.enabled = true;
    this.drag = { x: 0, y: 0 }; this.wheel = 0; this.mouse = { x: 0, y: 0, inside: false }; this._btn = false; this.onKey = null; this.onClick = null;
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    addEventListener('keydown', (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (e.repeat) return; this.down.add(e.code); this.buf.set(e.code, performance.now()); this.onKey?.(e.code, e);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => { this._btn = true; this._moved = 0; this._px = e.clientX; this._py = e.clientY; el.setPointerCapture?.(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true; if (!this._btn) return;
      const dx = e.clientX - this._px, dy = e.clientY - this._py; this._px = e.clientX; this._py = e.clientY; this._moved += Math.abs(dx) + Math.abs(dy); this.drag.x += dx; this.drag.y += dy;
    });
    const up = (e) => { if (this._btn && this._moved < 6) this.onClick?.(e); this._btn = false; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { this._btn = false; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
  }
  held(code) { return this.enabled && this.down.has(code); }
  /** Phím vừa bấm trong `ms` mili giây gần đây; đọc xong thì xóa. */
  take(code, ms = 160) { const t = this.buf.get(code); if (!this.enabled || t === undefined || performance.now() - t > ms) return false; this.buf.delete(code); return true; }
  peek(code, ms = 160) { const t = this.buf.get(code); return this.enabled && t !== undefined && performance.now() - t <= ms; }
  axis() { let x = 0, y = 0; if (this.held('KeyD') || this.held('ArrowRight')) x++; if (this.held('KeyA') || this.held('ArrowLeft')) x--; if (this.held('KeyW') || this.held('ArrowUp')) y++; if (this.held('KeyS') || this.held('ArrowDown')) y--; const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, any: x !== 0 || y !== 0 }; }
  endFrame() { this.drag.x = this.drag.y = 0; this.wheel = 0; }
}
