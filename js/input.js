// Devices -> per-player frames. Gamepads first; keyboard/mouse and touch as fallbacks.
const BTN = { jump: [0], spin: [2], fire: [1, 7], crouch: [6], recenter: [4, 11], warp: [3], start: [9], select: [8], du: [12], dd: [13], dl: [14], dr: [15] };
const KEYS = [
  { x: ['KeyD', 'KeyA'], y: ['KeyW', 'KeyS'], cx: ['ArrowRight', 'ArrowLeft'], cy: ['ArrowUp', 'ArrowDown'], jump: ['Space'], spin: ['KeyJ', 'KeyE'], fire: ['KeyK', 'KeyF'], crouch: ['ShiftLeft', 'KeyC'], recenter: ['KeyQ'], warp: ['KeyR'], start: ['Escape', 'Enter', 'KeyP'], select: [] },
];
const blank = () => ({ mx: 0, my: 0, cx: 0, cy: 0, held: {}, pressed: {}, was: {} });
export class Input {
  constructor(el) {
    this.keys = new Set(); this.pads = [null, null]; this.frames = [blank(), blank()]; this.kbOwner = 0; this.mouse = [0, 0]; this.last = 'keys'; this.touch = null; this.joinReq = null; this.virtual = [null, null];
    addEventListener('keydown', e => { if (e.repeat) return; this.keys.add(e.code); this.last = 'keys'; if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    addEventListener('mousemove', e => { if (document.pointerLockElement === el) { this.mouse[0] += e.movementX; this.mouse[1] += e.movementY; } });
    el.addEventListener('mousedown', e => { if (document.pointerLockElement === el) this.keys.add(e.button === 2 ? 'KeyF' : 'KeyJ'); }); addEventListener('mouseup', e => this.keys.delete(e.button === 2 ? 'KeyF' : 'KeyJ')); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('gamepaddisconnected', e => { const i = this.pads.indexOf(e.gamepad.index); if (i >= 0) { this.pads[i] = null; this.onlost?.(i); } });
    this.initTouch();
  }
  static stick(x, y) { // radial deadzone, then a slight curve for fine walking control
    const l = Math.hypot(x, y); if (l < 0.17) return [0, 0]; const k = Math.min(1, (l - 0.17) / 0.75), s = (k * 0.55 + k * k * 0.45) / l; return [x * s, y * s];
  }
  poll(coop) {
    let gps = []; try { gps = [...navigator.getGamepads()].filter(g => g && g.connected); } catch { /* blocked by the host page */ }
    // Any active, unassigned pad claims a seat: the first gets player 1, the second offers to join.
    for (const g of gps) if (!this.pads.includes(g.index) && g.buttons.some(b => b.pressed)) {
      if (this.pads[0] === null) { this.pads[0] = g.index; } else if (this.pads[1] === null) { if (coop) this.pads[1] = g.index; else if (g.buttons[9]?.pressed || g.buttons[0]?.pressed) this.joinReq = g.index; }
    }
    // With one pad and two players, player 2 is on the keyboard.
    this.kbOwner = coop && this.pads[1] === null && this.pads[0] !== null ? 1 : 0;
    for (let i = 0; i < 2; i++) {
      const f = this.frames[i]; f.mx = f.my = f.cx = f.cy = 0; const h = {};
      const g = gps.find(g => g.index === this.pads[i]);
      if (g) {
        const [x, y] = Input.stick(g.axes[0] || 0, g.axes[1] || 0), [cx, cy] = Input.stick(g.axes[2] || 0, g.axes[3] || 0); f.mx = x; f.my = -y; f.cx = cx; f.cy = -cy;
        for (const k in BTN) h[k] = BTN[k].some(b => g.buttons[b] && (g.buttons[b].pressed || g.buttons[b].value > 0.35));
        if (x || y || Object.values(h).some(Boolean)) this.last = 'pad'; f.pad = g;
      } else f.pad = null;
      if (i === this.kbOwner) {
        const K = KEYS[0], ax = p => (this.keys.has(p[0]) ? 1 : 0) - (this.keys.has(p[1]) ? 1 : 0); let x = ax(K.x), y = ax(K.y); if (x && y) { x *= 0.7071; y *= 0.7071; }
        if (x || y) { f.mx = x; f.my = y; } f.cx += ax(K.cx) + this.mouse[0] * 0.09; f.cy += ax(K.cy) - this.mouse[1] * 0.09; this.mouse[0] = this.mouse[1] = 0;
        for (const k in K) if (!['x', 'y', 'cx', 'cy'].includes(k)) h[k] ||= K[k].some(c => this.keys.has(c));
        h.du ||= this.keys.has('ArrowUp') || this.keys.has('KeyW'); h.dd ||= this.keys.has('ArrowDown') || this.keys.has('KeyS'); h.dl ||= this.keys.has('ArrowLeft') || this.keys.has('KeyA'); h.dr ||= this.keys.has('ArrowRight') || this.keys.has('KeyD');
      }
      if (i === 0 && this.touch) { const t = this.touch; if (t.mx || t.my) { f.mx = t.mx; f.my = t.my; } f.cx += t.cx; f.cy += t.cy; t.cx = t.cy = 0; for (const k in t.h) h[k] ||= t.h[k]; }
      const v = this.virtual[i]; if (v) { Object.assign(f, { mx: v.mx || 0, my: v.my || 0, cx: v.cx || 0, cy: v.cy || 0 }); for (const k in v.held || {}) h[k] = v.held[k]; }
      for (const k in h) { if (h[k] && !f.was[k]) f.pressed[k] = true; } f.was = h; f.held = h;
    }
    return this.frames;
  }
  consume(i) { const p = this.frames[i].pressed; this.frames[i].pressed = {}; return p; }
  rumble(i, strong, weak, ms) { const v = this.frames[i].pad?.vibrationActuator; if (!v || this.noRumble) return; try { v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch { /* unsupported */ } }
  initTouch() {
    if (!matchMedia('(pointer:coarse)').matches) return;
    const root = document.getElementById('touch'); if (!root) return; const t = this.touch = { mx: 0, my: 0, cx: 0, cy: 0, h: {} }; root.hidden = false; const ids = {};
    const knob = root.querySelector('i'), pad = root.querySelector('.stick');
    root.addEventListener('pointerdown', e => { e.preventDefault(); this.last = 'touch'; const b = e.target.closest('button'); if (b) { t.h[b.dataset.k] = true; ids[e.pointerId] = { b: b.dataset.k }; } else if (e.clientX < innerWidth * 0.45) { ids[e.pointerId] = { s: 1, x: e.clientX, y: e.clientY }; pad.style.left = e.clientX - 60 + 'px'; pad.style.top = e.clientY - 60 + 'px'; } else ids[e.pointerId] = { c: 1, x: e.clientX, y: e.clientY }; try { root.setPointerCapture(e.pointerId); } catch { } });
    root.addEventListener('pointermove', e => { const d = ids[e.pointerId]; if (!d) return; if (d.s) { let x = (e.clientX - d.x) / 50, y = (e.clientY - d.y) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } [t.mx, t.my] = [x, -y]; knob.style.transform = `translate(${x * 36}px,${y * 36}px)`; } else if (d.c) { t.cx += (e.clientX - d.x) * 0.12; t.cy -= (e.clientY - d.y) * 0.12; d.x = e.clientX; d.y = e.clientY; } });
    const end = e => { const d = ids[e.pointerId]; if (!d) return; if (d.b) t.h[d.b] = false; if (d.s) { t.mx = t.my = 0; knob.style.transform = ''; } delete ids[e.pointerId]; }; root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  }
}
