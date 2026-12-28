// All sound is synthesised: effects, and a small generative score per world.
const NOTE = n => 440 * 2 ** ((n - 69) / 12);
export class Audio {
  constructor() { this.ctx = null; this.vol = { music: 0.6, sfx: 0.8 }; this.mote = 0; this.moteT = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const x = this.ctx = new C();
    const comp = x.createDynamicsCompressor(); comp.threshold.value = -16; comp.connect(x.destination); this.master = comp; this.sfxG = x.createGain(); this.musG = x.createGain(); this.sfxG.connect(comp); this.musG.connect(comp);
    const rev = this.rev = x.createConvolver(), n = x.sampleRate * 2.6, ir = x.createBuffer(2, n, x.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.8; } rev.buffer = ir; const rg = x.createGain(); rg.gain.value = 0.35; rev.connect(rg); rg.connect(this.musG); this.sfxRev = x.createGain(); this.sfxRev.gain.value = 0.12; this.sfxG.connect(this.sfxRev); this.sfxRev.connect(rev);
    const nb = this.noise = x.createBuffer(1, x.sampleRate, x.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.setVol(); if (this.want) this.music(this.want);
  }
  setVol() { if (!this.ctx) return; this.sfxG.gain.value = this.vol.sfx * 0.8; this.musG.gain.value = this.vol.music * 0.5; }
  tone(f0, f1, d, type = 'sine', g = 0.3, at = 0, out = this.sfxG, atk = 0.004) { const x = this.ctx, t = x.currentTime + at, o = x.createOscillator(), a = x.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + atk); a.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(a); a.connect(out); o.start(t); o.stop(t + d + 0.02); }
  hiss(d, f0, f1, g = 0.2, q = 1, at = 0, type = 'bandpass', out = this.sfxG) { const x = this.ctx, t = x.currentTime + at, s = x.createBufferSource(), f = x.createBiquadFilter(), a = x.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(f); f.connect(a); a.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02); }
  play(n, k = 1) {
    if (!this.ctx || this.vol.sfx <= 0) return; const T = (...a) => this.tone(...a), H = (...a) => this.hiss(...a), r = 0.96 + Math.random() * 0.08;
    switch (n) {
      case 'jump': { const b = { 1: 300, 2: 360, 3: 440, side: 400, back: 380, long: 260, wall: 340, poundjump: 420, bounce: 330 }[k] || 300; T(b * r, b * 2.1 * r, 0.16, 'triangle', 0.26); H(0.09, 900, 2400, 0.06); if (k === 3 || k === 'back' || k === 'side' || k === 'poundjump') T(b * 1.5, b * 3, 0.3, 'sine', 0.12, 0.05); break; }
      case 'land': H(0.09, 500, 130, 0.22 * Math.min(1, k / 12), 0.8); T(130, 60, 0.09, 'sine', 0.2 * Math.min(1, k / 14)); break;
      case 'step': H(0.04, 700 * r, 300, 0.05 * k, 1.2); break; case 'skid': H(0.2, 1700, 700, 0.12, 2); break; case 'slide': H(0.35, 900, 500, 0.1, 1); break;
      case 'spin': H(0.32, 600, 3800, 0.2, 2.5); T(520, 1250, 0.24, 'sine', 0.15); T(780, 1900, 0.24, 'sine', 0.08, 0.04); break;
      case 'glide': for (let i = 0; i < 5; i++) H(0.07, 800, 1500, 0.09, 2, i * 0.07); T(330, 500, 0.3, 'sine', 0.08); break;
      case 'wall': H(0.12, 900, 400, 0.1); break; case 'mantle': T(250, 420, 0.12, 'triangle', 0.14); break; case 'bonk': T(180, 90, 0.1, 'square', 0.07); break;
      case 'poundstart': T(600, 1100, 0.18, 'triangle', 0.16); break; case 'pound': T(150, 38, 0.32, 'sine', 0.6); H(0.25, 900, 90, 0.4, 0.7); break;
      case 'boing': T(160, 620, 0.28, 'triangle', 0.3); T(170, 640, 0.3, 'sine', 0.2, 0.03); break; case 'hurt': T(520, 160, 0.26, 'sawtooth', 0.16); T(390, 120, 0.3, 'square', 0.07); break; case 'die': [520, 440, 350, 220].forEach((f, i) => T(f, f * 0.93, 0.22, 'triangle', 0.22, i * 0.12)); break;
      case 'mote': { const t = this.ctx.currentTime; this.mote = t - this.moteT < 0.7 ? Math.min(14, this.mote + 1) : 0; this.moteT = t; const s = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33][this.mote], f = NOTE(76 + s); T(f, f, 0.18, 'sine', 0.13); T(f * 2, f * 2, 0.1, 'sine', 0.05); break; }
      case 'shard': [0, 4, 7, 12].slice(0).forEach((s, i) => { const f = NOTE(72 + s + k * 2); T(f, f, 0.4, 'sine', 0.15, i * 0.06); T(f * 2.01, f * 2.01, 0.25, 'sine', 0.05, i * 0.06); }); break;
      case 'wake': [0, 4, 7, 11, 14, 19].forEach((s, i) => { const f = NOTE(67 + s); T(f, f, 0.8, 'triangle', 0.13, i * 0.08); T(f * 2, f * 2, 0.6, 'sine', 0.06, i * 0.08); }); break;
      case 'launch': H(1.1, 300, 5200, 0.3, 1.5); T(180, 1300, 0.9, 'sawtooth', 0.09); [0, 7, 12, 19, 24].forEach((s, i) => T(NOTE(60 + s), NOTE(60 + s), 0.5, 'triangle', 0.13, i * 0.06)); break;
      case 'star': [[0, 0], [4, .13], [7, .26], [12, .39], [7, .56], [12, .69], [16, .82], [19, 1.0], [24, 1.18]].forEach(([s, t]) => { const f = NOTE(65 + s); T(f, f, 0.6, 'triangle', 0.2, t); T(f * 1.5, f * 1.5, 0.5, 'sine', 0.08, t); T(f / 2, f / 2, 0.6, 'sine', 0.14, t); }); break;
      case 'crate': H(0.14, 1500, 260, 0.35, 0.8); T(220, 90, 0.1, 'square', 0.12); break; case 'pop': T(300, 900, 0.1, 'sine', 0.26); H(0.15, 2200, 500, 0.18); break; case 'stomp': T(420, 110, 0.13, 'square', 0.12); T(200, 700, 0.18, 'sine', 0.2, 0.05); break;
      case 'fire': T(900 * r, 260, 0.13, 'square', 0.08); T(1500 * r, 500, 0.1, 'sine', 0.13); break; case 'zap': T(700, 200, 0.18, 'sawtooth', 0.07); break; case 'tick': T(1400, 800, 0.05, 'sine', 0.08); break; case 'clank': T(1900, 1700, 0.14, 'square', 0.04); break; case 'alert': T(500, 900, 0.09, 'square', 0.06); T(900, 1100, 0.1, 'square', 0.05, 0.09); break; case 'crumble': H(0.4, 300, 120, 0.25, 1); break;
      case 'bossjump': T(120, 420, 0.5, 'sawtooth', 0.14); break; case 'slam': T(110, 28, 0.6, 'sine', 0.9); H(0.5, 700, 60, 0.5, 0.6); break; case 'bosshit': T(700, 90, 0.5, 'sawtooth', 0.2); T(350, 60, 0.6, 'square', 0.12); break; case 'menu': T(660, 660, 0.06, 'triangle', 0.12); break; case 'ok': T(660, 660, 0.08, 'triangle', 0.15); T(990, 990, 0.16, 'triangle', 0.15, 0.07); break; case 'flip': H(0.4, 400, 1800, 0.13, 3); break;
    }
  }
  // cfg: {bpm, root, scale:[..], chords:[degrees], pad, arp, lead, perc}
  music(cfg) {
    this.want = cfg; clearInterval(this.timer); if (!this.ctx || !cfg) return; const x = this.ctx, bus = x.createGain(); if (this.bus) { const o = this.bus; o.gain.setTargetAtTime(0, x.currentTime, 0.3); setTimeout(() => o.disconnect(), 1800); } this.bus = bus; bus.connect(this.musG); const send = x.createGain(); send.gain.value = 0.55; bus.connect(send); send.connect(this.rev);
    let step = 0, next = x.currentTime + 0.12; const s16 = 60 / cfg.bpm / 4, S = cfg.scale, deg = d => cfg.root + S[((d % S.length) + S.length) % S.length] + 12 * Math.floor(d / S.length); let seed = cfg.root * 97; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const motif = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 ? rnd() < 0.62 : rnd() < 0.2) ? Math.floor(rnd() * 7) : null);
    this.timer = setInterval(() => {
      if (x.state !== 'running') { next = x.currentTime + 0.1; return; } if (next < x.currentTime - 0.3) next = x.currentTime + 0.05;
      while (next < x.currentTime + 0.25) {
        const at = next - x.currentTime, bar = Math.floor(step / 16), b = step % 16, ch = cfg.chords[bar % cfg.chords.length], sect = Math.floor(bar / 8) % 3, d = s16 * 16;
        if (b === 0) { for (const k of [0, 2, 4, 6]) this.tone(NOTE(deg(ch + k)), NOTE(deg(ch + k)), d * 1.25, cfg.pad || 'triangle', 0.045, at, bus, d * 0.3); this.tone(NOTE(deg(ch) - 24), NOTE(deg(ch) - 24), d * 0.7, 'triangle', 0.17, at, bus, 0.02); } if (b === 10) this.tone(NOTE(deg(ch + 4) - 24), NOTE(deg(ch + 4) - 24), s16 * 5, 'triangle', 0.11, at, bus);
        if (b % 2 === 0) { const k = [0, 2, 4, 7, 4, 2, 6, 4][b / 2], f = NOTE(deg(ch + k) + 12); this.tone(f, f, 0.32, cfg.arp || 'sine', 0.06, at, bus); }
        const m = motif[(step + (bar % 4 === 3 ? 5 : 0)) % 32]; if (sect && m !== null) { const f = NOTE(deg(ch + m) + 12 + (sect === 2 ? 12 : 0)); this.tone(f, f, 0.55, cfg.lead || 'triangle', 0.075, at, bus); this.tone(f * 2, f * 2, 0.3, 'sine', 0.022, at, bus); }
        if (cfg.perc) { if (b % 8 === 0) this.tone(120, 42, 0.16, 'sine', 0.3 * cfg.perc, at, bus); if (b % 8 === 4) this.hiss(0.1, 2600, 1300, 0.11 * cfg.perc, 0.8, at, 'bandpass', bus); if (b % 2 === 0) this.hiss(0.03, 8000, 7000, 0.05 * cfg.perc * (b % 4 ? 1 : 0.5), 1, at, 'highpass', bus); }
        step++; next += s16;
      }
    }, 60);
  }
}
