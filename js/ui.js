// HUD and menus. Fully drivable from the pad; keyboard, mouse and touch work too.
const $ = id => document.getElementById(id);
const PS = { a: '✕', x: '□', b: '○', y: '△', LB: 'L1', LT: 'L2', RT: 'R2', start: 'Options' }, XB = { a: 'A', x: 'X', b: 'B', y: 'Y', LB: 'LB', LT: 'LT', RT: 'RT', start: 'Menu' }, KB = { a: 'Space', x: 'J', b: 'K', y: 'R', LB: 'Q', LT: 'Shift', RT: 'K', start: 'Esc' }, TC = { a: 'Jump', x: 'Spin', b: 'Pop', y: 'R', LB: '', LT: 'Crouch', RT: 'Pop', start: 'II' };
export const STAR = '<svg viewBox="0 0 24 24"><path fill="#ffcf3f" stroke="#1b1240" stroke-width="1.6" stroke-linejoin="round" d="M12 1.8l3 6.7 7.2.7-5.4 4.9 1.6 7.2L12 17.6l-6.4 3.7 1.6-7.2L1.8 9.2l7.2-.7z"/></svg>';
const SHARD = on => `<svg viewBox="0 0 20 26" class="${on ? 'on' : ''}"><path fill="#7be9ff" stroke="#1b1240" stroke-width="2" stroke-linejoin="round" d="M10 1.5l7.5 11L10 24.5 2.5 12.500z"/></svg>`;
const COLS = ['#ffcf3f', '#ff5d8f', '#54d6ff', '#8bea6e', '#c58bff'];
const petals = n => `<svg viewBox="0 0 64 64">${COLS.map((c, i) => `<g transform="rotate(${i * 72} 32 32)"><path d="M32 32C25 22 28 7 41 5c6 9 3 21-9 27z" fill="${i < n ? c : '#2b1d66'}" stroke="#1b1240" stroke-width="3" stroke-linejoin="round"/></g>`).join('')}<circle cx="32" cy="32" r="5" fill="#fff8ea" stroke="#1b1240" stroke-width="3"/></svg>`;
export class UI {
  constructor(game) { this.g = game; this.items = []; this.sel = 0; this.back = null; this.rep = 0; this.c = {}; }
  glyph(k, i = 0) { const f = this.g.input.frames[i], pad = f?.pad, S = pad && (this.g.input.last === 'pad' || i) ? (/054c|dual|playstation|wireless controller/i.test(pad.id) ? PS : XB) : this.g.input.last === 'touch' ? TC : this.g.input.last === 'keys' ? KB : XB; return `<kbd class="${k}">${S[k]}</kbd>`; }
  views(rects) { $('hud').innerHTML = rects.map((r, i) => `<div class="view" style="left:${r[0] * 100}%;bottom:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%"><div class="hp"></div><div class="cnt"></div><div class="boss"></div><div class="sign"></div><div class="hint"></div></div>`).join(''); this.v = [...$('hud').children]; this.c = {}; }
  set(i, cls, html) { const k = i + cls; if (this.c[k] === html) return; this.c[k] = html; const e = this.v?.[i]?.querySelector('.' + cls); if (!e) return; if (cls === 'hint' || cls === 'sign') { e.classList.toggle('on', !!html); if (html) e.innerHTML = html; } else e.innerHTML = html; }
  hud() {
    const g = this.g, now = performance.now(); g.players.forEach((p, i) => {
      for (const k of ['hint', 'sign']) { const K = k + 'Was'; if (p[k]) p[K] = [p[k], now]; else if (p[K] && now - p[K][1] < 120) p[k] = p[K][0]; } // frames can outpace simulation steps: no flicker
      this.set(i, 'hp', petals(Math.max(0, p.hp))); const s = g.shardState; this.set(i, 'cnt', `<div>${g.motes}${STAR}</div>${s ? `<div class="sh">${Array.from({ length: s.n }, (_, j) => SHARD(j < s.got)).join('')}</div>` : ''}`);
      const far = g.players[1] && g.players[0].pos.distanceTo(g.players[1].pos) > 32 && p.state !== 'launch';
      this.set(i, 'hint', p.hint === 'spin' ? `${this.glyph('x', i)} Spin to launch` : p.hint ? `${this.glyph('x', i)} ${p.hint}` : far ? `${this.glyph('y', i)} Join your partner` : '');
      this.set(i, 'sign', p.sign ? p.sign.replace(/\{(\w+)\}/g, (_, k) => this.glyph(k, i)) : ''); const b = g.boss; this.set(i, 'boss', b && !b.dead && b.met ? `${b.name}<br>${Array.from({ length: b.maxHp }, (_, j) => `<i class="${j < b.hp ? '' : 'off'}"></i>`).join('')}` : ''); p.hint = p.sign = null;
    });
  }
  banner(t, s = '', ms = 2600) { const b = $('banner'); b.innerHTML = `<b></b><span></span>`; b.children[0].textContent = t; b.children[1].textContent = s; b.classList.add('on'); clearTimeout(this.bt); this.bt = setTimeout(() => b.classList.remove('on'), ms); }
  fade(on) { $('fade').classList.toggle('on', on); }
  open(html, items, back) { const m = $('menu'); this.items = items; this.sel = 0; this.back = back; m.hidden = false; $('hud').style.visibility = 'hidden'; $('banner').classList.remove('on'); m.innerHTML = html + `<ul>${items.map((_, i) => `<li style="width:100%"><button data-i="${i}"></button></li>`).join('')}</ul>${this.foot || ''}`; m.querySelectorAll('button').forEach((b, i) => { b.onmouseenter = () => { this.sel = i; this.paint(); }; b.onclick = () => { this.sel = i; this.go(0); }; }); this.paint(); m.scrollTop = 0; }
  paint() { document.querySelectorAll('#menu button').forEach((b, i) => { const it = this.items[i]; b.innerHTML = `<span>${it.t}</span>${it.v ? `<em>${it.v()}</em>` : ''}`; b.classList.toggle('sel', i === this.sel); if (i === this.sel) b.scrollIntoView?.({ block: 'nearest' }); }); }
  close() { $('menu').hidden = true; $('hud').style.visibility = ''; this.items = []; }
  get isOpen() { return this.items.length > 0; }
  go(d) { const it = this.items[this.sel]; if (!it) return; this.g.audio.start(); this.g.audio.play('ok'); it.f(d); if (this.items.includes(it)) this.paint(); }
  nav(fr, pr, dt) { // called each frame while a menu is open
    this.rep -= dt; const y = (fr.held.dd || fr.my < -0.5 ? 1 : 0) - (fr.held.du || fr.my > 0.5 ? 1 : 0), x = (fr.held.dr || fr.mx > 0.6 ? 1 : 0) - (fr.held.dl || fr.mx < -0.6 ? 1 : 0);
    if (!y && !x) this.rep = 0; else if (this.rep <= 0) { this.rep = this.held ? 0.13 : 0.3; if (y) { this.sel = (this.sel + y + this.items.length) % this.items.length; this.g.audio.play('menu'); this.paint(); } else if (this.items[this.sel].v) this.go(x); } this.held = !!(y || x);
    if (pr.jump || (pr.start && !this.back)) this.go(0); else if ((pr.fire || pr.start) && this.back) this.back();
  }
  title() {
    const g = this.g, n = Object.keys(g.save.stars).length; this.foot = `<div class="foot"><span>${g.input.frames[0].pad ? 'Controller connected' : 'Press any button on a controller to connect it'}</span></div>`;
    this.open(`<h1>Pinwheel</h1><p>Eight small worlds have lost their stars. Run around them, under them and between them to bring the stars home.</p>`, [{ t: n ? 'Continue' : 'Play', v: n ? () => `${n} of 8 stars` : null, f: () => g.begin(1) }, { t: 'Two players', v: () => 'Split screen', f: () => g.begin(2) }, { t: 'Moves and controls', f: () => this.controls(() => this.title()) }, { t: 'Settings', f: () => this.settings(() => this.title()) }]);
  }
  controls(back) {
    this.foot = ''; const k = (...a) => a.map(x => this.glyph(x)).join(''); const R = [[k('a'), 'Jump. Hold for height. Three in a row while running gives the triple jump.'], [k('x'), 'Spin. Knocks enemies away, breaks crates, launches pinflowers. In the air it lifts you once.'], [k('a') + 'hold in the air', 'Glide on the pinwheel.'], [k('LT') + 'in the air', 'Ground pound. Jump right after landing for a pound jump.'], [k('LT', 'a'), 'Long jump while running, backflip while standing.'], ['Reverse, then ' + k('a'), 'Side flip.'], [k('a') + 'on a wall', 'Wall jump. Hold toward a ledge to climb it.'], [k('b', 'RT'), 'Star Popper. Aims itself at what you face.'], [k('LB'), 'Swing the camera behind you. Right stick or arrow keys turn it.'], [k('y'), 'Jump to your partner in co-op.']];
    this.open(`<h2>Moves</h2><dl>${R.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>`, [{ t: 'Back', f: back }], back);
  }
  settings(back) {
    this.foot = ''; const o = this.g.opts, save = () => { this.g.applyOpts(); }, pc = v => Math.round(v * 100) + '%', step = (k, a, b, s) => ({ v: () => pc(o[k]), f: d => { o[k] = d ? Math.max(a, Math.min(b, +(o[k] + d * s).toFixed(2))) : o[k] >= b ? a : +(o[k] + s).toFixed(2); save(); } });
    const tog = k => ({ v: () => (o[k] ? 'On' : 'Off'), f: () => { o[k] = !o[k]; save(); } });
    this.open('<h2>Settings</h2>', [{ t: 'Camera speed', ...step('sens', 0.4, 2, 0.2) }, { t: 'Invert camera', ...tog('invertY') }, { t: 'Camera follow', ...step('follow', 0, 2, 0.5) }, { t: 'Rumble', ...tog('rumble') }, { t: 'Split screen', v: () => (o.split === 'v' ? 'Side by side' : 'Stacked'), f: () => { o.split = o.split === 'v' ? 'h' : 'v'; save(); } }, { t: 'Graphics', v: () => ['Fast', 'Balanced', 'High'][o.quality], f: d => { o.quality = (o.quality + (d || 1) + 3) % 3; save(); } }, { t: 'Music', ...step('music', 0, 1, 0.2) }, { t: 'Effects', ...step('sfx', 0, 1, 0.2) }, { t: 'Reset progress', f: () => this.confirmReset(() => this.settings(back)) }, { t: 'Back', f: back }], back);
  }
  confirmReset(back) { this.foot = ''; this.open('<h2>Reset progress?</h2><p>This clears every star, Moon Petal and collected star, and locks every world but the first. Your settings stay. You can\'t undo it.</p>', [{ t: 'Keep my progress', f: back }, { t: 'Reset everything', f: () => this.g.reset() }], back); }
  pause() {
    this.foot = ''; const g = this.g, r = () => g.resume(); this.open('<h2>Paused</h2>', [{ t: 'Keep playing', f: r }, ...(g.level.def.id !== 'hub' ? [{ t: 'Back to last checkpoint', f: () => { g.players.forEach(p => p.spawn(p.cp.pos, p.cp.up, p.cp.facing)); g.players.forEach((p, i) => g.cams[i].snap(p)); r(); } }, { t: 'Return to the Observatory', f: () => { r(); g.go('hub'); } }] : []), { t: g.players[1] ? 'Drop player two' : 'Add player two', f: () => { g.setPlayers(g.players[1] ? 1 : 2); r(); } }, { t: 'Moves and controls', f: () => this.controls(() => this.pause()) }, { t: 'Settings', f: () => this.settings(() => this.pause()) }], r);
  }
}
