import * as THREE from 'three';
import { Renderer, makeSky, G } from './render.js';
import { Player, flatten } from './player.js';
import { ChaseCamera } from './camera.js';
import { Input } from './input.js';
import { Character, SKINS } from './character.js';
import { FX } from './fx.js';
import { Level } from './level.js';
import { Motes, Bolt } from './entities.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { WORLDS } from './worlds/index.js';
import { GATES, isOpen } from './worlds/hub.js';

const DT = 1 / 120, V = () => new THREE.Vector3(), a = V(), b = V(), c = V();
const SAVE_V = 2; // raise this to start everyone from a fresh save
const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

class Game {
  constructor() {
    const qs = new URLSearchParams(location.search); this.shot = qs.has('shot');
    this.canvas = document.getElementById('c'); this.input = new Input(this.canvas); this.audio = new Audio(); this.ui = new UI(this);
    const coarse = matchMedia('(pointer:coarse)').matches;
    this.opts = store.get('pinwheel-opts', { sens: 1, invertY: false, follow: 1, rumble: true, split: 'v', quality: coarse ? 0 : 1, music: 0.6, sfx: 0.8 }); this.save = store.get('pinwheel-save', {}); if (this.save.v !== SAVE_V) this.wipe();
    this.R = new Renderer(this.canvas, { keep: this.shot, dpr: +qs.get('dpr') || 1.5, quality: this.opts.quality }); this.players = []; this.chars = []; this.cams = []; this.motes = 0; this.acc = 0; this.time = 0; this.state = 'title'; this.stop = 0; this.ft = 16;
    this.input.onlost = i => { if (this.state === 'play') { this.pause(); this.ui.banner('Controller lost', 'Press a button to reconnect', 2500); } };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play' && !this.shot) this.pause(); });
    this.canvas.addEventListener('click', () => { this.audio.start(); if (this.state === 'play' && this.input.last === 'keys') { try { this.canvas.requestPointerLock?.()?.catch?.(() => { }); } catch { /* not allowed here */ } } });
    addEventListener('keydown', () => this.audio.start());
    this.applyOpts();
  }
  applyOpts() { const o = this.opts; store.set('pinwheel-opts', o); this.input.noRumble = !o.rumble; this.audio.vol = { music: o.music, sfx: o.sfx }; this.audio.setVol(); if (this.R.quality !== o.quality) this.R.setQuality(o.quality); if (this.players.length) this.layout(); }
  layout() { this.rects = this.players.length < 2 ? [[0, 0, 1, 1]] : this.opts.split === 'v' ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : [[0, 0.5, 1, 0.5], [0, 0, 1, 0.5]]; this.ui.views(this.rects); }
  setPlayers(n) {
    const L = this.level; while (this.players.length > n) { this.players.pop(); const ch = this.chars.pop(); ch.root.removeFromParent(); ch.blob.removeFromParent(); this.cams.pop(); G.uPush.value[1].set(1e5, 0, 0); if (this.input.pads[1] !== null) this.input.pads[1] = null; }
    while (this.players.length < n) { const i = this.players.length, p = new Player(L.world, L.grav, i), ch = this.chars0?.[i] || new Character(i); (this.chars0 ||= [])[i] = ch; ch.onstep = (f, r) => this.step(p, ch, f, r); this.players.push(p); this.chars.push(ch); this.cams.push(new ChaseCamera()); L.group.add(ch.root, ch.blob); this.place(p, i); } this.layout();
  }
  place(p, i) { const o = this.players[0], s = i && o.state !== undefined && this.level.live ? { pos: o.cp.pos, up: o.cp.up, fwd: o.cp.facing } : this.level.spawn; const x = a.crossVectors(s.up, s.fwd).normalize(); const q = s.pos.clone().addScaledVector(x, i ? 1.5 : 0).addScaledVector(s.up, 0.5); p.world = this.level.world; p.grav = this.level.grav; p.spawn(q, s.up, s.fwd); p.setCheckpoint(q, s.up, s.fwd); this.cams[i].snap(p); }
  load(id) {
    const def = WORLDS[id]; this.level?.dispose(); this.sky?.stars.removeFromParent(); this.sky?.dispose(); this.scene = new THREE.Scene(); const L = this.level = new Level(def, this); this.boss = null; this.shardState = null; this.scene.add(L.group);
    const T = def.theme; this.look = { ...T.look }; this.sky = makeSky(this.R.r, T.sky); this.scene.environment = this.sky.env; this.scene.environmentIntensity = T.env ?? 0.5; if (T.fog) this.scene.fog = new THREE.FogExp2(T.fog[0], T.fog[1]); this.scene.add(this.sky.stars, this.R.sun, this.R.sun.target, this.R.hemi);
    this.R.sun.color.set(T.sun[0]); this.R.sun.intensity = T.sun[1]; this.R.hemi.color.set(T.hemi[0]); this.R.hemi.groundColor.set(T.hemi[1]); this.R.hemi.intensity = T.hemi[2]; G.uRim.value.set(T.rim[0]); G.uRimK.value = T.rim[1];
    this.fx = new FX(this.scene); L.motes = L.add(new Motes()); def.build(L); if (!this.shot) this.audio.music(def.music); this.players.forEach((p, i) => { L.group.add(this.chars[i].root, this.chars[i].blob); this.place(p, i); p.cheer = false; }); L.live = true; this.acc = 0;
  }
  async go(id) { if (this.busy) return; this.busy = true; this.ui.fade(true); await new Promise(r => setTimeout(r, 380)); this.load(id); this.frame(performance.now(), true); this.ui.fade(false); this.state = 'play'; this.busy = false; const d = this.level.def; this.ui.banner(d.name, d.sub, 3000); store.set('pinwheel-save', this.save); }
  begin(n) { this.ui.close(); this.state = 'play'; this.setPlayers(n); this.players.forEach((p, i) => { this.place(p, i); }); this.ui.banner(this.level.def.name, this.level.def.sub, 3200); }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; document.exitPointerLock?.(); this.ui.pause(); }
  resume() { this.ui.close(); this.state = 'play'; this.input.consume(0); this.input.consume(1); this.layout(); }

  // ------------------------------------------------------------ simulation
  tick(first) {
    const L = this.level; this.time += DT; L.tick(DT);
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i], f = this.input.frames[i], pr = first ? this.input.consume(i) : {}; const live = this.state === 'play' && !p.cheer;
      this.cams[i].moveVec(live ? f.mx : 0, live ? f.my : 0, p.up, b); const inp = { move: b, jump: live && f.held.jump, crouch: live && f.held.crouch, jumpP: live && pr.jump, spinP: live && pr.spin, crouchP: live && pr.crouch }; p.inpJump = inp.jump;
      p.fireT = (p.fireT || 0) - DT; if (live && (pr.fire || (f.held.fire && p.fireT < -0.06)) && p.fireT <= 0 && p.state !== 'launch' && p.state !== 'dead') { p.fireT = 0.2; L.add(new Bolt(p, L, SKINS[i].glow)); this.chars[i].fired(); this.sfx('fire'); this.input.rumble(i, 0.1, 0.35, 50); }
      if (live && pr.warp && this.players[1]) { const o = this.players[1 - i]; if (o.state === 'ground') { a.copy(o.pos).addScaledVector(o.up, 1.4); p.spawn(a, o.up, o.facing); p.setCheckpoint(o.cp.pos, o.cp.up, o.cp.facing); this.fx.burst(a, 40, SKINS[i].glow, 7, 0.4, 0.8, o.up); this.sfx('wake'); this.cams[i].snap(p); } }
      p.step(DT, inp); this.combat(p, i); this.events(p, i);
      if (p.grounded) for (const k of L.checkpoints) if (k.place !== p.cpk && p.pos.distanceTo(k.place.pos) < k.r) { p.cpk = k.place; p.setCheckpoint(k.place.pos.clone().addScaledVector(k.place.up, 0.3), k.place.up, k.place.fwd); }
    }
    if (this.players[1]) this.buddies(...this.players);
  }
  buddies(p, q) { // soft push; land on a friend for a boost
    if ([p, q].some(x => x.state === 'dead' || x.state === 'launch' || x.state === 'mantle')) return; a.copy(q.pos).sub(p.pos); const h = a.dot(p.up); flatten(a, p.up); const l = a.length(); if (l > 0.74 || Math.abs(h) > 1.35) return;
    for (const [t, u, s] of [[p, q, -h], [q, p, h]]) if (s > 0.75 && t.vel.dot(t.up) < -1) { t.bounceOff(t.inpJump ? 17 : 12); this.chars[u.id].event('squash'); this.sfx('boing'); return; }
    if (l > 1e-3) { a.multiplyScalar((0.74 - l) * 0.5 / l); q.pos.add(a); p.pos.sub(a); }
  }
  combat(p, i) {
    if (p.spinT > 0) { if (!p.spun || p.spinT > p.lastSpin) p.spun = new Set(); p.lastSpin = p.spinT; a.copy(p.pos).addScaledVector(p.up, 0.6); for (const e of this.level.ents) if (e.hitR && !e.dead && !p.spun.has(e) && !(e instanceof Bolt) && e.pos.distanceTo(a) < 1.35 + e.hitR) { p.spun.add(e); if (e.hit?.('spin', c.copy(e.pos).sub(p.pos).normalize(), p)) this.bang(i, 0.055); } } else p.spun = null;
  }
  bang(i, t = 0.05) { if (!this.shot) this.stop = t; this.input.rumble(i, 0.5, 0.6, 90); this.cams[i].kick = -2.5; }
  events(p, i) {
    const ch = this.chars[i], F = this.fx, C = this.cams[i], ru = (s, w, t) => this.input.rumble(i, s, w, t);
    for (const [t, x] of p.events) {
      ch.event(t, x);
      if (t === 'jump') { this.sfx('jump', x); F.puff(p.pos, p.up, 5, this.dust, 1.8, 0.26, 0.4); if (x === 'wall') F.puff(p.pos, p.wallN, 7, this.dust, 2, 0.3); if (x === 'long') ru(0.2, 0.4, 90); }
      else if (t === 'land') { this.sfx('land', x); if (x > 7) { F.puff(p.pos, p.up, Math.min(14, x), this.dust, 2.4, 0.3, 0.45); ru(Math.min(0.5, x * 0.02), 0.2, 60); } }
      else if (t === 'touch') { const s = x?.surf; if (p.state === 'pound' || p.poundLandT > 0) { if (s?.crate) { s.crate.hit('pound'); p.landCrate = true; } } }
      else if (t === 'pound') { this.sfx('pound'); F.ring(p.pos, p.up, '#ffffff', 3.4, 0.4, 0.9); F.puff(p.pos, p.up, 18, this.dust, 5, 0.45, 0.6); C.shake = 0.75; ru(0.9, 0.5, 170); for (const e of this.level.ents) if (e.hitR && !e.dead && !(e instanceof Bolt) && e.pos.distanceTo(p.pos) < 2.6 + e.hitR * 0.5) e.hit?.('pound', c.copy(e.pos).sub(p.pos).normalize(), p); if (x?.surf.onPound) x.surf.onPound(p, x); if (p.landCrate) { p.landCrate = false; p.bounceOff(9); } }
      else if (t === 'boing') { this.sfx('boing'); x.surf.pad?.boing(); F.ring(p.pos, p.up, '#ffffff', 2, 0.35); ru(0.3, 0.5, 90); }
      else if (t === 'hurt') { this.sfx('hurt'); C.shake = 0.8; ru(0.8, 0.8, 220); a.copy(p.pos).addScaledVector(p.up, 0.7); F.burst(a, 14, '#ff6a6a', 6, 0.28, 0.5, p.up); }
      else if (t === 'die') { this.sfx('die'); ru(1, 1, 350); a.copy(p.pos).addScaledVector(p.up, 0.7); F.burst(a, 50, SKINS[i].glow, 9, 0.4, 1, p.up); }
      else if (t === 'respawn') { C.snap(p); a.copy(p.pos).addScaledVector(p.up, 0.7); F.burst(a, 30, SKINS[i].glow, 6, 0.3, 0.8, p.up); }
      else if (t === 'spin') { this.sfx('spin'); ru(0.15, 0.4, 90); } else if (t === 'launch') { this.sfx('launch'); ru(0.7, 1, 500); C.kick = 9; } else if (t === 'launchend') { if (p.launchCp) { const k = p.launchCp; p.setCheckpoint(k.pos.clone().addScaledVector(k.up, 0.4), k.up, k.fwd); if (p.field?.kind === 'flat') { p.facing.copy(k.fwd); C.recT = 0.7; } p.launchCp = null; } }
      else if (['skid', 'slide', 'glide', 'wall', 'mantle', 'bonk', 'poundstart', 'flip'].includes(t)) { this.sfx(t); if (t === 'skid') F.puff(p.pos, p.up, 8, this.dust, 2.4, 0.3); }
    }
    p.events.length = 0;
  }
  step(p, ch, f, r) { this.sfx('step', r); if (r > 0.8) this.fx.puff(ch.feet[f].getWorldPosition(c), p.up, 1, this.dust, 0.7, 0.2, 0.35); }
  get dust() { return this.level.def.theme.dust || '#fff2dc'; }
  sfx(n, k) { if (!this.shot) this.audio.play(n, k?.isVector3 ? 1 : k); }
  shake(pos, k) { this.players.forEach((p, i) => { const d = p.pos.distanceTo(pos); this.cams[i].shake = Math.max(this.cams[i].shake, k * Math.max(0, 1 - d / 30)); this.input.rumble(i, k * 0.8, 0.4, 200); }); }
  // ------------------------------------------------------------ progress
  gotMote(p) { this.motes++; this.save.motes++; this.sfx('mote'); a.copy(p.pos).addScaledVector(p.up, 0.8); this.fx.burst(a, 3, '#ffe28a', 3, 0.18, 0.35); p.fed = (p.fed || 0) + 1; if (p.fed >= 20) { p.fed = 0; if (p.hp < p.maxHp) p.hp++; } }
  gotShard(p, e, s) { this.shardState = s; this.sfx('shard', s.got); this.fx.burst(e.pos, 36, '#8ff4ff', 8, 0.35, 0.9, e.up); this.fx.ring(e.pos, e.up, '#8ff4ff', 3, 0.5); this.bang(p.id, 0.06); }
  wipe() { this.save = { v: SAVE_V, stars: {}, petals: {}, motes: 0 }; this.motes = 0; store.set('pinwheel-save', this.save); }
  async reset() { if (this.busy) return; this.busy = true; this.ui.fade(true); await new Promise(r => setTimeout(r, 380)); this.wipe(); this.state = 'title'; this.load('hub'); this.ui.title(); this.ui.fade(false); this.busy = false; } // settings are kept
  hasPetal(id) { return !!this.save.petals[id]; }
  gotPetal(p, e) { this.save.petals[e.id] = 1; store.set('pinwheel-save', this.save); this.sfx('wake'); this.fx.burst(e.pos, 50, '#b9c8ff', 8, 0.4, 1, e.up); const n = Object.keys(this.save.petals).filter(k => k.startsWith(this.level.def.id)).length; this.ui.banner('Moon Petal', `${n} of 3 in this world`, 1800); }
  onWake() { this.shardState = null; this.ui.banner('A pinflower woke up', 'Find it and spin to launch', 2200); }
  onGate() { this.shardState = null; this.ui.banner('The star is free', 'Go and get it!', 2200); }
  onBoss(b) { this.boss = b; this.ui.banner(b.name, b.tip, 3200); const m = this.level.def.music; if (!this.shot) this.audio.music({ ...m, bpm: m.bpm + 22, root: m.root - 3, perc: 1.3, lead: 'square' }); }
  onBossHit(b) { if (b.hp > 0) this.sfx('wake'); }
  onBossDead(b) { this.boss = null; if (!this.shot) this.audio.music(this.level.def.music); this.ui.banner(`${b.name} is beaten!`, 'Grab the star', 2600); }
  onFlip() { this.ui.banner('Gravity is about to flip', '', 1100); }
  gotStar(p, e) { const id = this.level.def.id, i = GATES.findIndex(g => g[0] === id), nx = GATES[i + 1]; this.opened = nx && !isOpen(nx[0], this.save.stars) ? nx[1] : null; this.save.stars[id] = 1; store.set('pinwheel-save', this.save); this.sfx('star'); this.fx.burst(e.pos, 140, '#ffd76a', 13, 0.55, 1.6, e.up); for (const q of this.players) { q.cheer = true; q.invT = 99; } this.cheerT = 4.6; this.ui.banner('Star rescued!', this.opened ? `${this.opened} is now open` : Object.keys(this.save.stars).length >= GATES.length ? 'All eight stars are home. You did it!' : `${Object.keys(this.save.stars).length} of ${GATES.length} are home`, 4200); this.players.forEach((q, i) => { this.cams[i].cheer = true; }); }

  // ------------------------------------------------------------ frame
  frame(now, force) {
    const raw = Math.min(0.1, Math.max(0.0001, (now - (this.last || now)) / 1000 || 0.016)); this.last = now; this.advance(raw); this.draw(raw);
    if (!this.shot && !force) { // adaptive resolution
      this.ft += (raw * 1000 - this.ft) * 0.05; this.ftn = (this.ftn || 0) + 1; if (this.ftn > 90) { if (this.ft > 21 && this.R.scale > 0.55) { this.R.scale = Math.max(0.55, this.R.scale * 0.86); this.ftn = 0; this.capped = this.R.scale; } else if (this.ft < 12.5 && this.R.scale < 1 && !this.capped) { this.R.scale = Math.min(1, this.R.scale * 1.1); this.ftn = 0; } }
    }
  }
  advance(dt) {
    const fr = this.input.poll(this.players.length > 1); if (this.players.length > 1 || this.input.joinReq === null) { /* nothing to join */ } if (this.input.joinReq !== null && this.state === 'play' && this.players.length === 1) { this.input.pads[1] = this.input.joinReq; this.input.frames[1].was = { start: true, jump: true }; this.input.consume(1); this.setPlayers(2); this.ui.banner('Player two joined', 'Land on each other for a boost', 2200); } this.input.joinReq = null;
    if (this.ui.isOpen) { const pr = this.input.consume(0); this.ui.nav(fr[0], pr, dt); if (pr.jump || pr.start) this.audio.start(); }
    else if (this.state === 'play' && (fr[0].pressed.start || fr[1].pressed.start)) { fr[0].pressed.start = fr[1].pressed.start = false; this.pause(); }
    if (this.state === 'pause' || !this.level) return; if (this.cheerT > 0) { this.cheerT -= dt; if (this.cheerT <= 0) { this.cams.forEach(c => { c.cheer = false; }); this.go('hub'); } }
    if (this.stop > 0) { this.stop -= dt; return this.view(dt); }
    this.acc += dt; let n = 0; while (this.acc >= DT && n < 14) { this.tick(n === 0); this.acc -= DT; n++; } if (n >= 14) this.acc = 0; this.view(dt);
  }
  view(dt) {
    const al = this.acc / DT, L = this.level; G.uTime.value = this.time; L.frame(dt, this.time, al); this.fx.update(dt);
    this.players.forEach((p, i) => {
      const ch = this.chars[i], C = this.cams[i], f = this.input.frames[i]; ch.update(p, dt, al, L.world); G.uPush.value[i].copy(ch.lf.pos);
      if (C.cheer) { C.idle = 9; b.copy(p.facing).negate(); C.recT = 0; C.zoom += (0.62 - C.zoom) * Math.min(1, dt * 2); a.copy(C.fwd).cross(b); C.fwd.applyAxisAngle(C.up, Math.max(-1, Math.min(1, (a.dot(C.up) || 0.3) * 2.2)) * dt); } else C.zoom += (1 - C.zoom) * Math.min(1, dt * 3);
      const [, , w, h] = this.rects[i]; C.cam.aspect = (innerWidth * w) / (innerHeight * h); C.dist = this.rects.length > 1 ? 8.8 : 8;
      const pr = f.pressed.recenter; f.pressed.recenter = false; C.update(dt, p, { pos: ch.lf.pos, up: p.bodyUp, facing: ch.lf.facing }, this.state === 'play' ? f.cx : 0, this.state === 'play' ? f.cy : 0, pr, L.world, this.opts);
      if (p.spinT > 0 && Math.random() < 0.7) { ch.hands[i % 2].getWorldPosition(a); this.fx.trail(a, SKINS[i].glow, 0.32, 0.35); } if (p.state === 'launch') for (let k = 0; k < 3; k++) { a.copy(ch.root.position); this.fx.trail(a, SKINS[i].petals[k], 0.5, 0.9, 2, 0.4); } if (p.gliding && Math.random() < 0.4) { ch.wheel.getWorldPosition(a); this.fx.trail(a, '#ffffff', 0.2, 0.4, 0.8, 0.5); } if (p.wallSliding && Math.random() < 0.5) this.fx.puff(ch.hands[0].getWorldPosition(a), p.wallN, 1, this.dust, 1, 0.2); if (p.skidT > 0 || (p.crouching && p.grounded && p.vel.length() > 5)) this.fx.puff(p.pos, p.up, 1, this.dust, 1.6, 0.28);
    });
    this.level.def.update?.(this, dt); if (this.players.length) this.ui.hud();
  }
  draw(dt) {
    if (!this.level) return; this.R.resize(); this.fx.setH(this.R.H * (this.rects?.[0][3] ?? 1)); let views;
    if (this.state === 'title' || !this.players.length || this.freecam) { const C = this.tcam ||= new THREE.PerspectiveCamera(46, 1, 0.1, 900); C.aspect = innerWidth / innerHeight; if (this.freecam) this.freecam(C); else this.level.def.title?.(C, this.time); C.updateProjectionMatrix(); C.updateMatrixWorld(); const u = this.freeUp || V().set(0, 1, 0); views = [{ cam: C, focus: this.freeFocus || V().set(0, 12, 0), up: u, side: c.set(1, 0, 0.6).normalize(), fade: false, rect: [0, 0, 1, 1] }]; }
    else views = this.players.map((p, i) => ({ cam: this.cams[i].cam, focus: this.chars[i].lf.pos, up: this.cams[i].up, side: this.cams[i].side, rect: this.rects[i] }));
    this.R.render(this.scene, views, this.look);
  }
}

const game = window.__game = new Game();
(async () => {
  try { await document.fonts.ready; await new Promise(r => setTimeout(r, 30)); game.load(new URLSearchParams(location.search).get('w') || 'hub'); if (!game.shot) { game.ui.title(); const loop = t => { requestAnimationFrame(loop); game.frame(t); }; requestAnimationFrame(loop); } else { game.ui.close(); } document.getElementById('load').classList.add('off'); window.__ready = true; }
  catch (e) { document.getElementById('loadmsg').textContent = 'The game could not start: ' + e.message; throw e; }
})();
