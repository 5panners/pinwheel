// Everything alive or interactive.
import * as THREE from 'three';
import { mat, glow, halo, roundedBox, G } from './render.js';
import { rotateToward, flatten } from './player.js';
import { Collider, newHit } from './sdf.js';
import { pinwheel } from './character.js';
import { K, T, sph, cyl, lathe, merge, METAL } from './kit.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0);
const a = V(), b = V(), c = V(), d = V(), u = V(), q = Q(), M = new THREE.Matrix4(), hit = newHit(), list = [];
const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; p?.add(o); return o; };
export function starGeo(r = 1, depth = 0.35, k = 0.52) { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const an = i / 10 * 6.28318 + 1.5708, l = i % 2 ? r * k : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(an) * l, Math.sin(an) * l); } return new THREE.ExtrudeGeometry(s, { depth: depth * r, bevelSize: r * 0.16, bevelThickness: r * 0.16, bevelSegments: 4, curveSegments: 2 }).translate(0, 0, -depth * r / 2); }
const alive = p => p.state !== 'dead';
const basis = (o, up, f) => { a.crossVectors(up, f).normalize(); o.setFromRotationMatrix(M.makeBasis(a, up, c.crossVectors(a, up))); return o; };
class Ent { constructor(place) { this.pos = place?.pos.clone() || V(); this.up = place?.up.clone() || V(0, 1, 0); this.place = place; } get game() { return this.L.game; } get ps() { return this.L.game.players; } near(r = 1e9) { let best = null, bd = r; for (const p of this.ps) if (alive(p)) { const l = p.pos.distanceTo(this.pos); if (l < bd) { bd = l; best = p; } } this.nd = bd; return best; } }
const core = (p, o) => o.copy(p.pos).addScaledVector(p.up, 0.65);

// ------------------------------------------------------------------ motes: the small collectable
export class Motes extends Ent {
  constructor() { super(); this.list = []; }
  init() { const g = starGeo(0.17, 0.4), n = 700; this.im = new THREE.InstancedMesh(g, mat({ color: '#ffffff', roughness: 0.2, emissive: '#ffffff', emissiveIntensity: 0.0, glsl: 'emis=col*.85;' }), n); this.im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); this.im.count = 0; this.im.frustumCulled = false; this.L.group.add(this.im); this.pal = ['#ffd23f', '#ff6fae', '#5fe0ff', '#9dff7a', '#c79bff'].map(k => new THREE.Color(k)); }
  add(place, h = 0.7) { this.list.push({ pos: place.pos.clone().addScaledVector(place.up, h), up: place.up.clone(), c: this.list.length % 5, t: Math.random() * 6, s: 1 }); }
  line(places) { for (const p of places) this.add(p); }
  spill(pos, up, n) { for (let i = 0; i < n; i++) { const v = V().randomDirection().multiplyScalar(3.2).addScaledVector(up, 5.5); this.list.push({ pos: pos.clone().addScaledVector(up, 0.4), up: up.clone(), v, c: (Math.random() * 5) | 0, t: 0, s: 1, ttl: 14, free: 0.45 }); } }
  tick(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]; m.t += dt; if (m.free > 0) m.free -= dt; if (m.ttl && (m.ttl -= dt) < 0) { this.list.splice(i, 1); continue; }
      let best = null, bd = 9; for (const p of this.ps) if (alive(p)) { const l = core(p, a).distanceToSquared(m.pos); if (l < bd) { bd = l; best = p; } }
      if (best && !(m.free > 0)) { core(best, a); if (bd < 0.4) { this.list.splice(i, 1); this.game.gotMote(best, m); continue; } m.pull = Math.min(26, (m.pull || 5) + dt * 48); b.copy(a).sub(m.pos).normalize(); m.pos.addScaledVector(b, m.pull * dt); m.v = null; }
      else if (m.v) { if (!m.rest) { m.v.addScaledVector(m.up, -20 * dt); m.pos.addScaledVector(m.v, dt); if (m.v.dot(m.up) < 0) { this.L.world.near(m.pos, 1.5, list); for (const k of list) { const l = k.dist(m.pos, u); if (l < 0.35) { m.pos.addScaledVector(u, 0.35 - l); const vn = m.v.dot(u); m.v.addScaledVector(u, -1.5 * vn).multiplyScalar(0.7); if (Math.abs(vn) < 1.4) m.rest = true; } } } } }
    }
  }
  frame(dt, t) { const n = Math.min(700, this.list.length); this.im.count = n; for (let i = 0; i < n; i++) { const m = this.list[i]; q.setFromUnitVectors(Y, m.up).multiply(b2(m.t * 2.4 + i)); const s = m.ttl && m.ttl < 3 && Math.sin(m.ttl * 22) > 0.3 ? 0 : 1; this.im.setMatrixAt(i, M.compose(a.copy(m.pos).addScaledVector(m.up, m.v ? 0 : Math.sin(m.t * 2.2) * 0.08), q, b.set(s, s, s))); this.im.setColorAt(i, this.pal[m.c]); } this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor.needsUpdate = true; }
}
const bq = Q(); const b2 = an => bq.setFromAxisAngle(Y, an);

// ------------------------------------------------------------------ spark shards: five of them wake a pinflower
export class Shard extends Ent {
  constructor(place, group, h = 1.1) { super(place); this.group = group; this.pos.addScaledVector(this.up, h); this.isShard = true; }
  init() { const g = this.o = new THREE.Group(); mesh(new THREE.OctahedronGeometry(0.34, 0).scale(0.72, 1.25, 0.72), mat({ color: '#8ff4ff', roughness: 0.05, emissive: '#35c8ff', emissiveIntensity: 1.6, flatShading: true }), g); const r = mesh(new THREE.TorusGeometry(0.56, 0.03, 8, 40), glow('#8ff4ff', 2.4), g); this.r = r; r.castShadow = false; g.position.copy(this.pos); this.L.group.add(g); (this.L.shardsNeeded[this.group] ||= { n: 0, got: 0 }).n++; }
  tick() { for (const p of this.ps) if (alive(p) && core(p, a).distanceTo(this.pos) < 1.15) { this.dead = true; this.o.removeFromParent(); const s = this.L.shardsNeeded[this.group]; s.got++; this.game.gotShard(p, this, s); return; } }
  frame(dt, t) { q.setFromUnitVectors(Y, this.up); this.o.quaternion.copy(q).multiply(b2(t * 1.8)); this.r.rotation.x = t * 1.3; this.o.position.copy(this.pos).addScaledVector(this.up, Math.sin(t * 2) * 0.12); if (Math.random() < dt * 5) this.game.fx?.trail(this.pos, '#7be9ff', 0.35, 0.8, 1.5, 0.5); }
}
// ------------------------------------------------------------------ pinflower: the launcher between places
export class Flower extends Ent {
  constructor(place, o) { super(place); Object.assign(this, { r: 1.9, colors: ['#ffd23f', '#ff5d8f', '#4fd8ff', '#8dff8a', '#c58bff'] }, o); this.awake = !this.need; this.grow = this.awake ? 1 : 0; this.isFlower = true; }
  init() {
    const g = this.o = new THREE.Group(); g.position.copy(this.pos); g.quaternion.copy(this.place.quat); this.L.group.add(g);
    mesh(lathe([[0, 0], [1.25, 0], [1.3, .08], [1.1, .16], [.9, .2], [0, .2]], 40), mat({ color: '#fff3d6', roughness: .35, metalness: .3 }), g); mesh(new THREE.TorusGeometry(1.12, .045, 8, 48).rotateX(1.5708).translate(0, .17, 0), this.lamp = glow(this.colors[0], 2.5), g).castShadow = false;
    this.w = pinwheel(this.colors, 1.55, 0.8); this.w.rotation.x = -1.5708; this.w.position.y = 0.95; g.add(this.w); this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.0, 9, 32, 1, true).translate(0, 4.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { ...G, c: { value: new THREE.Color(this.colors[0]) }, k: { value: 1 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 c;uniform float uTime,k;void main(){float h=p.y/9.;float a=atan(p.x,p.z);float s=.5+.5*sin(a*5.+p.y*1.6-uTime*5.);gl_FragColor=vec4(c*(.12+.5*s*s)*(1.-h)*(1.-h)*k,1.);}' })); g.add(this.beam); this.v = 1;
  }
  tick(dt) {
    if (!this.awake) { const s = this.L.shardsNeeded[this.need]; if (s && s.got >= s.n) this.wake(); return; }
    this.grow = Math.min(1, this.grow + dt * 1.6); this.ready = null; if (this.grow < 1) return;
    for (const p of this.ps) if (alive(p) && p.state !== 'launch' && p.pos.distanceTo(this.pos) < this.r) { p.hint = this.hint || 'spin'; this.ready = p; if (p.spinT > 0.1) { if (this.action) this.action(p); else this.fire(p); } }
  }
  wake() { this.awake = true; this.game.fx?.burst(this.pos, 60, '#ffe28a', 9, 0.4, 1.2, this.up); this.game.fx?.ring(this.pos, this.up, '#ffe28a', 5, 0.8); this.game.sfx?.('wake', this.pos); this.game.onWake?.(this); }
  curve(from) { const t = this.to, dd = from.distanceTo(t.pos), k = Math.max(5, dd * 0.42), e = t.pos.clone().addScaledVector(t.up, 2.6); return new THREE.CubicBezierCurve3(from.clone(), from.clone().addScaledVector(this.up, k * (this.arc || 1)), e.clone().addScaledVector(t.up, k * 0.9), e); }
  fire(p) { const dd = p.pos.distanceTo(this.to.pos); p.startLaunch(this.curve(p.pos), 1.0 + dd / 42, this.to.up); p.launchCp = this.to; this.game.fx?.burst(this.pos, 50, this.colors[1], 10, 0.4, 1, this.up); this.game.fx?.ring(this.pos, this.up, this.colors[0], 6, 0.7); this.v = 6; this.game.onLaunch?.(p, this); }
  frame(dt, t) { const s = this.grow, e = s * (1 + 0.35 * Math.sin(s * 3.14)); this.w.scale.setScalar(Math.max(0.12, e)); this.beam.visible = s > 0.3; this.beam.material.uniforms.k.value = s * (this.ready ? 1.7 : 1); this.v += ((this.ready ? 3.2 : 1) - this.v) * dt * 2; this.w.children.forEach(() => { }); this.w.rotation.z += dt * this.v * 2.4 * s; this.w.position.y = 0.3 + 0.65 * s + Math.sin(t * 2) * 0.06 * s; }
}
// ------------------------------------------------------------------ big star, moon petals
export class Star extends Ent {
  constructor(place, o = {}) { super(place); this.pos.addScaledVector(this.up, 1.7); this.hidden = !!o.hidden; this.isStar = true; }
  init() { const g = this.o = new THREE.Group(); this.m = mesh(starGeo(0.85, 0.32), mat({ color: '#ffcf3a', metalness: 0.35, roughness: 0.16, clearcoat: 1, emissive: '#ff9d1a', emissiveIntensity: 0.55 }), g); for (const s of [-1, 1]) { const e = mesh(sph(1, 16).scale(.07, .15, .05), mat({ color: '#1a1020', roughness: .1 }), g); e.position.set(s * .17, .06, .31); } const h = new THREE.Mesh(sph(1.6, 32), halo('#ffc04a', 1.1, 2.4, true)); g.add(h); g.position.copy(this.pos); g.visible = !this.hidden; this.L.group.add(g); }
  reveal() { this.hidden = false; this.o.visible = true; this.game.fx?.burst(this.pos, 90, '#ffd76a', 11, 0.5, 1.4, this.up); this.game.sfx?.('wake'); }
  tick() { if (this.hidden) return; for (const p of this.ps) if (alive(p) && core(p, a).distanceTo(this.pos) < 1.5) { this.dead = true; this.o.visible = false; this.game.gotStar?.(p, this); return; } }
  frame(dt, t) { this.o.quaternion.setFromUnitVectors(Y, this.up).multiply(b2(t * 1.5)); this.o.position.copy(this.pos).addScaledVector(this.up, Math.sin(t * 1.8) * 0.16); if (!this.hidden && Math.random() < dt * 14) this.game.fx?.trail(this.pos, '#ffd76a', 0.5, 1.1, 2, 1.1); }
}
export class Gate extends Ent { constructor(group, star) { super(); this.g = group; this.s = star; } tick() { const s = this.L.shardsNeeded[this.g]; if (s.got >= s.n) { this.dead = true; this.s.reveal(); this.game.onGate?.(); } } }
export class Petal extends Ent {
  constructor(place, id, h = 0.95) { super(place); this.id = id; this.pos.addScaledVector(this.up, h); this.isPetal = true; }
  init() { const g = this.o = new THREE.Group(); const had = this.game.hasPetal?.(this.id); this.m = mesh(new THREE.TorusGeometry(0.34, 0.13, 14, 36, 4.3), mat({ color: had ? '#7a86a8' : '#e9f0ff', metalness: 0.6, roughness: 0.12, clearcoat: 1, emissive: '#93a8ff', emissiveIntensity: had ? 0.1 : 0.7, transparent: had, opacity: had ? 0.5 : 1 }), g); g.position.copy(this.pos); this.L.group.add(g); }
  tick() { for (const p of this.ps) if (alive(p) && core(p, a).distanceTo(this.pos) < 1.15) { this.dead = true; this.o.removeFromParent(); this.game.gotPetal?.(p, this); return; } }
  frame(dt, t) { this.o.quaternion.setFromUnitVectors(Y, this.up).multiply(b2(t * 2)); if (Math.random() < dt * 6) this.game.fx?.trail(this.pos, '#b9c8ff', 0.4, 0.9, 1.6, 0.4); }
}
// ------------------------------------------------------------------ crates
const CRATES = {
  wood: ['#b97a45', '#ffd08a'], metal: ['#8f98ad', '#ff8a3c'], ice: ['#a8e6ff', '#ffffff'], candy: ['#ff9ccf', '#fff3f8'], neon: ['#2b3358', '#36f0ff'], rock: ['#7a6f95', '#c9a8ff'],
};
export class Crate extends Ent {
  constructor(place, kind = 'wood', n = 5) { super(place); this.kind = kind; this.n = n; this.hitR = 0.6; }
  init() {
    const [k, t] = CRATES[this.kind], s = 0.55; this.pos.addScaledVector(this.up, s); this.col = this.L.world.add(new Collider('box', { x: s, y: s, z: s, rd: .06 }, this.pos, this.place.quat, { crate: this }));
    const g = this.o = new THREE.Group(); mesh(roundedBox(s * .94, s * .94, s * .94, .04), mat({ color: k, roughness: this.kind === 'ice' ? .08 : .7, metalness: this.kind === 'metal' ? .8 : 0, glsl: this.kind === 'wood' ? 'vec2 u=triUV(vP,nl);float n=noise(vec3(u.x*3.,u.y*26.,3.));col*=.65+n*.6;float l=line(u.y*3.2,.035);col*=1.-.6*l;' : 'vec2 u=triUV(vP,nl);col*=.85+.3*noise(vP*5.);' }), g);
    const e = []; for (const x of [-1, 1]) for (const y of [-1, 1]) { e.push(T(roundedBox(s, .075, .075, .025), 0, x * s * .9, y * s * .9), T(roundedBox(.075, s, .075, .025), x * s * .9, 0, y * s * .9), T(roundedBox(.075, .075, s, .025), x * s * .9, y * s * .9, 0)); } mesh(merge(e), mat({ color: t, roughness: .4, metalness: this.kind === 'metal' ? .7 : 0, emissive: this.kind === 'neon' ? t : '#000000', emissiveIntensity: 1.2 }), g);
    const st = []; for (let i = 0; i < 6; i++) { const m = starGeo(.17, .15); const r = [[0, 0, 0], [0, 1.5708, 0], [0, 3.1416, 0], [0, -1.5708, 0], [-1.5708, 0, 0], [1.5708, 0, 0]][i]; m.translate(0, 0, s * .95); m.applyQuaternion(Q().setFromEuler(new THREE.Euler(...r))); st.push(m); } mesh(merge(st), mat({ color: '#ffd76a', emissive: '#ffb52a', emissiveIntensity: .6, roughness: .3 }), g);
    g.position.copy(this.pos); g.quaternion.copy(this.place.quat); this.L.group.add(g);
  }
  hit() { if (this.dead) return; this.dead = true; this.L.world.remove(this.col); this.o.removeFromParent(); const [k, t] = CRATES[this.kind]; this.game.fx?.chunks(this.pos, this.up, [k, t], 16); this.game.fx?.puff(this.pos, this.up, 6, '#ffffff', 3, .4); this.game.sfx?.('crate', this.pos); this.L.motes.spill(this.pos, this.up, this.n); return true; }
}
// ------------------------------------------------------------------ Grumblets: patrol, notice, charge
const FOES = {
  acorn: { body: '#9a5b34', cap: '#5b3a26', eye: '#ffe07a' }, tin: { body: '#d98d4a', cap: '#6d7488', eye: '#ff6a3c' }, frost: { body: '#eaf7ff', cap: '#57b7ff', eye: '#2f7dff' }, jelly: { body: '#ff5f9e', cap: '#fff0a8', eye: '#ffffff' }, drone: { body: '#2c3566', cap: '#dfe8ff', eye: '#35f3ff' }, moon: { body: '#6f5fa0', cap: '#3a2f5e', eye: '#ffb0ff' },
};
export class Foe extends Ent {
  constructor(place, kind, o = {}) { super(place); this.kind = kind; this.home = place.pos.clone(); this.vel = V(); this.f = place.fwd; this.hp = o.hp || 1; this.r = 0.55; this.hitR = 0.6; this.state = 'walk'; this.t = Math.random() * 3; this.ph = 0; this.roam = o.roam || 6; this.vy = 0; this.sq = 0; this.fly = V(); }
  init() {
    const F = FOES[this.kind], g = this.o = new THREE.Group(), B = this.b = new THREE.Group(); g.add(B); this.L.group.add(g); const k = this.kind;
    const body = mat({ color: F.body, roughness: k === 'tin' ? .3 : k === 'jelly' ? .15 : .6, metalness: k === 'tin' ? .9 : k === 'drone' ? .5 : 0, clearcoat: k === 'jelly' ? 1 : 0, emissive: k === 'jelly' ? F.body : '#000000', emissiveIntensity: .25, glsl: k === 'acorn' ? 'col*=.75+.4*noise(vP*vec3(9.,2.,9.));' : k === 'frost' ? 'bump=noise(vP*14.)*.03;' : k === 'moon' ? 'float n=fbm(vP*4.);col*=.5+n;bump=n*.09;' : '' }), cap = mat({ color: F.cap, roughness: .55, metalness: k === 'tin' ? .8 : 0 });
    mesh(lathe([[0, .1], [.3, .11], [.47, .25], [.52, .47], [.43, .72], [.22, .88], [0, .92]], 28), body, B);
    if (k === 'acorn' || k === 'moon') mesh(merge([lathe([[0, .66], [.56, .62], [.57, .72], [.42, .92], [.16, 1.06], [0, 1.08]], 24), T(cyl(.03, .05, .25, 8), 0, 1.03, 0, .3)]), cap, B); else if (k === 'tin') { mesh(merge([lathe([[0, .84], [.3, .82], [.3, .9], [.12, .95], [0, .95]], 20), T(new THREE.TorusGeometry(.13, .035, 8, 20), 0, .5, -.68), T(cyl(.03, .03, .2, 8), 0, .5, -.45, -1.57)]), cap, B); } else if (k === 'frost') mesh(merge([0, 1, 2, 3, 4].map(i => T(new THREE.ConeGeometry(.09, .42, 6), Math.sin(i * 1.26) * .2, .98 - (i % 2) * .06, Math.cos(i * 1.26) * .2, Math.cos(i * 1.26) * .4, 0, -Math.sin(i * 1.26) * .4))), mat({ color: F.cap, roughness: .08, emissive: F.cap, emissiveIntensity: .4, flatShading: true }), B); else if (k === 'jelly') mesh(T(K.cream()[0][0].clone(), 0, .82, 0, 0, 0, 0, .42), cap, B); else mesh(merge([T(new THREE.TorusGeometry(.56, .06, 8, 32).rotateX(1.57), 0, .45, 0), T(cyl(.02, .02, .3, 6), 0, .88, 0), T(sph(.06), 0, 1.2, 0)]), glow('#ff4fd8', 1.6), B);
    for (const s of [-1, 1]) { const e = mesh(sph(1, 14).scale(.1, .13, .05), glow(F.eye, 1.5), B); e.position.set(s * .16, .54, .44); e.rotation.y = s * .32; const p = mesh(sph(1, 10).scale(.045, .07, .03), mat({ color: '#120b18', roughness: .1 }), B); p.position.set(s * .155, .53, .487); const br = mesh(roundedBox(.11, .03, .03, .02), mat({ color: '#2a1a26' }), B); br.position.set(s * .17, .69, .45); br.rotation.set(0, s * .3, -s * .42); }
    this.feet = [-1, 1].map(s => { const f = mesh(sph(1, 14).scale(.16, .1, .22), cap, g); f.position.set(s * .23, .08, .05); return f; }); if (k === 'drone') this.feet.forEach(f => f.visible = false);
  }
  tick(dt) {
    const p = this.near(40); if (!p && !this.vy && this.state !== 'fly') return; this.t -= dt; this.sq *= Math.exp(-dt * 9);
    this.L.grav.at(this.pos, u, null); if (u.lengthSq() > .5) { q.setFromUnitVectors(this.up, u); this.f.applyQuaternion(q); this.up.copy(u); flatten(this.f, this.up).normalize(); }
    if (this.state === 'fly') { this.pos.addScaledVector(this.fly, dt); this.fly.addScaledVector(this.up, -14 * dt); this.spinA = (this.spinA || 0) + dt * 20; if (this.t < 0) this.pop(); return; }
    let sp = 0; const d2 = p ? p.pos.distanceTo(this.pos) : 99;
    if (this.state === 'stun') { if (this.t < 0) this.state = 'walk'; }
    else if (this.state === 'alert') { this.face(p, 14, dt); if (this.t < 0) { this.state = 'chase'; this.t = 3.2; } }
    else if (this.state === 'chase') { sp = 5.1; this.face(p, 2.6, dt); if (this.t < 0 || !p || d2 > 13) { this.state = 'stun'; this.t = .9; } }
    else { sp = 1.6; if (this.t < 0) { this.t = 1.4 + Math.random() * 2.5; this.turn = (Math.random() - .5) * 2; } this.f.applyAxisAngle(this.up, (this.turn || 0) * dt); if (this.pos.distanceTo(this.home) > this.roam) { a.copy(this.home).sub(this.pos); flatten(a, this.up).normalize(); rotateToward(this.f, a, 3 * dt, this.up); } if (p && d2 < 7.5 && Math.abs(a.copy(p.pos).sub(this.pos).dot(this.up)) < 3) { this.state = 'alert'; this.t = .5; this.vy = 4.5; this.game.sfx?.('alert', this.pos); } }
    const W = this.L.world; W.near(this.pos, 2.5, list);
    a.copy(this.pos).addScaledVector(this.f, .75).addScaledVector(this.up, .6); const edge = !W.cast(a, d.copy(this.up).negate(), 1.8, list, hit, 0, k => !k.surf.ghost) || hit.c.surf.hazard;
    if (sp && !edge) this.pos.addScaledVector(this.f, sp * dt); else if (sp && edge && this.vy <= 0) { this.f.applyAxisAngle(this.up, 4 * dt); }
    this.ph += sp * dt * 2.6; this.vy -= 24 * dt; this.pos.addScaledVector(this.up, this.vy * dt);
    a.copy(this.pos).addScaledVector(this.up, .6); if (W.cast(a, d.copy(this.up).negate(), .64 + Math.max(0, -this.vy * dt), list, hit, 0, k => !k.surf.ghost) && this.vy <= 0) { this.pos.copy(hit.p); this.vy = 0; if (hit.c.moving) hit.c.carry(this.pos); }
    for (const k of list) { if (k.surf.ghost) continue; a.copy(this.pos).addScaledVector(this.up, .8); const l = k.dist(a, u) - .5; if (l < 0 && Math.abs(u.dot(this.up)) < .6) { this.pos.addScaledVector(u, -l); if (sp && u.dot(this.f) < -.5 && this.state === 'walk') this.f.reflect(u); } }
    if (this.vy < -30) { this.dead = true; this.o.removeFromParent(); }
    for (const pl of this.ps) if (alive(pl) && pl.state !== 'launch') {
      a.copy(pl.pos).sub(this.pos); const h = a.dot(this.up), hor = Math.sqrt(Math.max(0, a.lengthSq() - h * h));
      if (hor < 1 && h > .42 && h < 1.15 && pl.vel.dot(pl.up) < 0 && (pl.state === 'air' || pl.state === 'pound')) { const pound = pl.state === 'pound'; if (!pound) pl.bounceOff(pl.inpJump ? 15 : 10.5); this.hit(pound ? 'pound' : 'stomp', null, pl); this.game.sfx?.('stomp', this.pos); return; }
      if (hor < .85 && h > -.9 && h < .9 && this.state !== 'stun' && !(pl.spinT > 0)) if (pl.hurt(this.pos, this)) { this.state = 'stun'; this.t = 1.2; }
    }
  }
  face(p, r, dt) { if (!p) return; a.copy(p.pos).sub(this.pos); flatten(a, this.up); if (a.lengthSq() > .01) rotateToward(this.f, a.normalize(), r * dt, this.up); }
  hit(kind, dir, pl) {
    if (this.dead || this.state === 'fly') return false; this.hp--; this.sq = kind === 'stomp' || kind === 'pound' ? -.75 : -.3;
    if (this.hp > 0) { this.state = 'stun'; this.t = 1.4; return true; }
    if (kind === 'stomp' || kind === 'pound') { this.pop(); return true; }
    this.state = 'fly'; this.t = .5; this.fly.copy(dir || this.f).setLength(13).addScaledVector(this.up, 7); return true;
  }
  pop() { this.dead = true; this.o.removeFromParent(); const F = FOES[this.kind]; a.copy(this.pos).addScaledVector(this.up, .5); this.game.fx?.puff(a, this.up, 12, '#ffffff', 3.5, .5); this.game.fx?.chunks(a, this.up, [F.body, F.cap], 9); this.game.fx?.burst(a, 18, '#ffd76a', 7, .25, .6, this.up); this.game.sfx?.('pop', this.pos); this.L.motes.spill(this.pos, this.up, 4); }
  frame(dt, t) {
    const g = this.o; g.position.copy(this.pos); basis(g.quaternion, this.up, this.f); if (this.state === 'fly') g.quaternion.multiply(q.setFromAxisAngle(a.set(1, 0, 0), this.spinA || 0));
    const w = this.ph, ch = this.state === 'chase'; this.b.position.y = Math.abs(Math.sin(w)) * .07 + (this.kind === 'drone' ? .25 + Math.sin(t * 3) * .06 : 0); this.b.rotation.z = Math.sin(w) * .12; this.b.rotation.x = ch ? .22 : this.state === 'stun' ? Math.sin(t * 9) * .1 : 0; const s = 1 + this.sq + Math.sin(t * 3 + this.home.x) * .015; this.b.scale.set(1 / Math.sqrt(Math.max(.2, s)), Math.max(.2, s), 1 / Math.sqrt(Math.max(.2, s)));
    this.feet.forEach((f, i) => { const k = w + i * 3.14; f.position.z = .05 + Math.sin(k) * .2; f.position.y = .08 + Math.max(0, Math.cos(k)) * .14; });
  }
}
// ------------------------------------------------------------------ orbs and turrets
export class Orb extends Ent {
  constructor(pos, vel, o = {}) { super(); this.pos.copy(pos); this.vel = vel; this.ttl = o.ttl || 4; this.r = o.r || .35; this.color = o.color || '#ff4fb0'; this.follow = o.follow !== false; this.hitR = .35; }
  init() { this.o = new THREE.Mesh(sph(this.r, 16), glow(this.color, 3)); this.L.group.add(this.o); this.L.grav.at(this.pos, this.up, null); }
  tick(dt) { this.ttl -= dt; if (this.follow) { b.copy(this.up); this.L.grav.at(this.pos, this.up, null); this.vel.applyQuaternion(q.setFromUnitVectors(b, this.up)); } this.pos.addScaledVector(this.vel, dt); for (const p of this.ps) if (alive(p) && core(p, a).distanceTo(this.pos) < this.r + .45) { if (p.spinT > 0) { this.kill(); return; } if (p.hurt(this.pos, this)) this.kill(); } this.L.world.near(this.pos, .5, list); for (const k of list) if (!k.surf.ghost && k !== this.own && k.dist(this.pos, u) < this.r * .6) this.ttl = 0; if (this.ttl <= 0) this.kill(); }
  hit() { this.kill(); return true; } kill() { if (this.dead) return; this.dead = true; this.o.removeFromParent(); this.game.fx?.burst(this.pos, 10, this.color, 4, .25, .4); }
  frame(dt, t) { this.o.position.copy(this.pos); this.o.scale.setScalar(1 + Math.sin(t * 20) * .12); if (Math.random() < dt * 40) this.game.fx?.trail(this.pos, this.color, .3, .35, 1.4, .1); }
}
export class Turret extends Ent {
  constructor(place, o = {}) { super(place); this.t = 1 + Math.random(); this.color = o.color || '#ff4fb0'; this.shell = o.shell || '#dfe6f5'; this.f = place.fwd; this.hitR = .8; this.hp = 2; this.range = o.range || 15; }
  init() { const g = this.o = new THREE.Group(); mesh(lathe([[0, 0], [.75, 0], [.7, .25], [.4, .4], [.35, .6], [0, .6]], 8), mat({ color: this.shell, metalness: .5, roughness: .35, flatShading: true }), g); const h = this.h = new THREE.Group(); h.position.y = .95; g.add(h); mesh(sph(.5, 24), mat({ color: this.shell, metalness: .4, roughness: .25 }), h); mesh(T(new THREE.TorusGeometry(.26, .08, 10, 24), 0, 0, .45), mat({ color: '#2a2f4a', metalness: .6, roughness: .3 }), h); this.eye = mesh(T(sph(.2), 0, 0, .43), glow(this.color, 2.4), h); g.position.copy(this.pos); g.quaternion.copy(this.place.quat); this.L.group.add(g); this.col = this.L.world.add(new Collider('capsule', { r: .52, h: .45 }, a.copy(this.pos).addScaledVector(this.up, .7), this.place.quat)); }
  tick(dt) { const p = this.near(this.range); this.t -= dt; if (!p) return; a.copy(p.pos).sub(this.pos); flatten(a, this.up); if (a.lengthSq() > .1) rotateToward(this.f, a.normalize(), 2.6 * dt, this.up); if (this.t < 0) { this.t = 2.1; b.copy(this.pos).addScaledVector(this.up, .85).addScaledVector(this.f, .75); const o = new Orb(b, this.f.clone().multiplyScalar(7.5), { color: this.color }); o.own = this.col; this.L.add(o); this.rec = 1; this.game.sfx?.('zap', this.pos); } }
  hit(k) { if (this.dead) return false; this.hp -= k === 'pound' || k === 'spin' ? 2 : 1; this.rec = 1; this.game.fx?.burst(this.pos, 10, this.color, 5, .25, .4, this.up); if (this.hp <= 0) { this.dead = true; this.L.world.remove(this.col); this.o.removeFromParent(); a.copy(this.pos).addScaledVector(this.up, .8); this.game.fx?.chunks(a, this.up, [this.shell, this.color], 14); this.game.fx?.puff(a, this.up, 10, '#ffffff', 4, .5); this.game.sfx?.('pop', this.pos); this.L.motes.spill(this.pos, this.up, 7); } return true; }
  frame(dt) { this.rec = (this.rec || 0) * Math.exp(-dt * 8); b.copy(this.f).applyQuaternion(q.copy(this.place.quat).invert()); this.h.rotation.y = Math.atan2(b.x, b.z); this.h.position.z = 0; this.h.scale.setScalar(1 + this.rec * .18); this.eye.scale.setScalar(this.t < .5 ? 1.25 + Math.sin(this.t * 40) * .15 : 1); }
}
// ------------------------------------------------------------------ player's Star Popper bolts
export class Bolt extends Ent {
  constructor(p, L, color) { super(); this.own = p; core(p, this.pos).addScaledVector(p.facing, .7); this.up.copy(p.up); this.vel = p.facing.clone().multiplyScalar(27); this.ttl = .75; this.color = color; let best = null, bs = 12; for (const e of L.ents) if (e.hitR && !e.dead && !(e instanceof Bolt) && e.state !== 'fly') { a.copy(e.pos).sub(this.pos); const l = a.length(); if (l > 13) continue; a.divideScalar(l); const k = a.dot(p.facing); if (k < .55) continue; const s = l * (2 - k); if (s < bs) { bs = s; best = e; } } this.tg = best; }
  init() { this.o = new THREE.Mesh(starGeo(.2, .4), glow(this.color, 3)); this.L.group.add(this.o); }
  tick(dt) { this.ttl -= dt; b.copy(this.up); if (this.L.grav.at(this.pos, this.up, null)) this.vel.applyQuaternion(q.setFromUnitVectors(b, this.up)); if (this.tg && !this.tg.dead) { a.copy(this.tg.pos).addScaledVector(this.tg.up, this.tg.isBoss ? 2 : .4).sub(this.pos).normalize(); const s = this.vel.length(); b.copy(this.vel).divideScalar(s); rotateToward(b, a, 9 * dt); this.vel.copy(b).multiplyScalar(s); } this.pos.addScaledVector(this.vel, dt);
    for (const e of this.L.ents) if (e.hitR && !e.dead && e !== this && !(e instanceof Bolt) && e.pos.distanceTo(this.pos) < e.hitR + .55) { if (e.hit?.('shot', b.copy(this.vel).normalize(), this.own)) { this.end(); return; } }
    this.L.world.near(this.pos, .4, list); for (const k of list) if (!k.surf.ghost && k.dist(this.pos, u) < .06) { if (k.surf.crate) k.surf.crate.hit('shot'); this.ttl = 0; } if (this.ttl <= 0) this.end(); }
  end() { this.dead = true; this.o.removeFromParent(); this.game.fx?.burst(this.pos, 12, this.color, 5, .28, .4); this.game.sfx?.('tick', this.pos); }
  frame(dt, t) { this.o.position.copy(this.pos); this.o.quaternion.setFromUnitVectors(Y, this.up).multiply(b2(t * 25)); this.game.fx?.trail(this.pos, this.color, .3, .25, 1.6, .06); }
}
// ------------------------------------------------------------------ platforms with behaviour (wrap a collider)
export class Faller extends Ent { // shakes when stood on, drops, comes back
  constructor(col, o = {}) { super(); this.c = col; this.wait = o.wait || .7; this.t = -1; col.b1 = col.pos.clone(); this.q0 = col.quat.clone(); this.v = 0; }
  init() { this.c.motion = (c) => { c.pos.copy(c.b1).addScaledVector(this.dn, this.y || 0); }; this.c.motion(this.c); this.L.world.dyn.push(this.c); }
  get dn() { return this._d ||= V(0, -1, 0).applyQuaternion(this.q0); }
  tick(dt) { if (this.t < 0) { this.y = (this.y || 0) * Math.exp(-dt * 6); if (this.ps.some(p => p.ground === this.c)) { this.t = 0; this.game.sfx?.('crumble', this.c.pos); } return; } this.t += dt; if (this.t > this.wait) { this.v += 22 * dt; this.y = (this.y || 0) + this.v * dt; } else this.y = .06 + Math.sin(this.t * 60) * .03; if (this.t > this.wait + 1.3) this.c.enabled = false; if (this.t > this.wait + 3.2) { this.t = -1; this.v = 0; this.y = 0; this.c.enabled = true; this.back = 0; } }
  frame(dt) { const m = this.c.mesh; m.visible = this.c.enabled; this.back = Math.min(1, (this.back ?? 1) + dt * 4); m.scale.setScalar(this.back); }
}
export class Blinker extends Ent { // on/off to a beat
  constructor(cols, o = {}) { super(); this.cols = cols; this.per = o.period || 3.2; this.ph = o.phase || 0; this.on = o.on || .55; }
  tick(dt) { this.t = ((this.L.world.t / this.per) + this.ph) % 1; const on = this.t < this.on; for (const c of this.cols) c.enabled = on; }
  frame(dt) { const k = this.t < this.on ? (this.t > this.on - .16 ? .55 + .45 * Math.sin(this.t * 190) : 1) : .06; this.k = (this.k ?? 1) + (k - (this.k ?? 1)) * Math.min(1, dt * 22); for (const c of this.cols) if (c.mesh) { c.mesh.scale.set(1, .15 + this.k * .85, 1); c.mesh.visible = this.k > .1; } }
}
export class Laser extends Ent { // hazard beam between two points; period 0 = always on
  constructor(p1, p2, o = {}) { super(); this.p1 = p1; this.p2 = p2; this.o_ = o; this.pos.copy(p1).lerp(p2, .5); }
  init() { const o = this.o_, l = this.p1.distanceTo(this.p2); q.setFromUnitVectors(Y, a.copy(this.p2).sub(this.p1).normalize()); this.c = this.L.world.add(new Collider('capsule', { r: .1, h: l / 2 }, this.pos, q, { hazard: 1, nocam: 1, nowall: 1 })); if (o.motion) { this.c.motion = o.motion; this.L.world.dyn.push(this.c); } const g = this.c.mesh = new THREE.Group(); const m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, l, 10), glow(o.color || '#ff2f6a', 5)); g.add(m); const m2 = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, l, 14), halo(o.color || '#ff2f6a', 1.3, 1.2, true)); m2.material.side = 0; g.add(m2); this.beam = g; for (const s of [-1, 1]) { const e = mesh(roundedBox(.22, .16, .22, .06), mat({ color: '#e8ecfa', metalness: .5, roughness: .3 })); e.position.y = s * l / 2; if (o.motion) g.add(e); else { e.position.copy(s < 0 ? this.p1 : this.p2); e.quaternion.copy(q); this.L.group.add(e); } } g.position.copy(this.pos); g.quaternion.copy(q); this.L.group.add(g); }
  tick() { const o = this.o_; if (o.period) { const k = (this.L.world.t / o.period + (o.phase || 0)) % 1; this.c.enabled = k < (o.on || .5); this.warn = k > .86; } }
  frame(dt, t) { this.beam.visible = this.c.enabled || (this.warn && Math.sin(t * 60) > 0); this.beam.children[0].scale.x = this.beam.children[0].scale.z = this.c.enabled ? 1 + Math.sin(t * 40) * .15 : .15; this.beam.children[1].visible = this.c.enabled; }
}
export class Pad extends Ent { // visual squash for bouncy solids
  constructor(col, mesh_) { super(); this.c = col; this.m = mesh_ || col.mesh; col.surf.pad = this; this.s = 0; this.v = 0; this.k0 = this.m.scale.x; } boing() { this.v = -9; }
  frame(dt) { this.v += (-this.s * 300 - this.v * 12) * dt; this.s += this.v * dt; const s = 1 + Math.max(-.6, this.s); this.m.scale.set(this.k0 / Math.sqrt(s), this.k0 * s, this.k0 / Math.sqrt(s)); }
}
export class Sign extends Ent { constructor(place, text) { super(place); this.text = text; } init() { const g = this.o = new THREE.Group(); mesh(merge([cyl(.05, .07, .9, 8), T(roundedBox(.55, .34, .06, .06), 0, 1.15, 0, -.12)]), mat({ color: '#c98d56', roughness: .7 }), g); mesh(T(starGeo(.2, .15), 0, 1.15, .07, -.12), glow('#ffd76a', 1.4), g); g.position.copy(this.pos); g.quaternion.copy(this.place.quat); this.L.group.add(g); } tick() { for (const p of this.ps) if (p.pos.distanceTo(this.pos) < 2.6) p.sign = this.text; } }
// ------------------------------------------------------------------ boss: King Grumble
export class Boss extends Ent {
  constructor(place, planet, star) { super(place); this.pl = planet; this.star = star; this.hp = 3; this.state = 'wait'; this.t = 1.5; this.f = place.fwd; this.hitR = 2.2; this.isBoss = true; this.h = 0; this.waves = []; this.sq = 0; this.n = 0; }
  init() {
    const g = this.o = new THREE.Group(), B = this.b = new THREE.Group(); g.add(B); this.L.group.add(g); const k = mat({ color: '#51407f', roughness: .6, glsl: 'float n=fbm(vP*1.6);col*=.45+n*1.1;bump=n*.22;float c=smoothstep(.02,.0,abs(noise(vP*1.3)-.5));emis=vec3(1.,.25,.85)*c*1.6;' });
    mesh(lathe([[0, .2], [1.4, .25], [2.15, 1], [2.3, 1.9], [1.9, 3], [1, 3.6], [0, 3.75]], 48), k, B); mesh(merge([0, 1, 2, 3, 4, 5, 6].map(i => T(new THREE.ConeGeometry(.28, 1.1, 5), Math.sin(i * .9) * 1.05, 3.9, Math.cos(i * .9) * 1.05, Math.cos(i * .9) * .25, 0, -Math.sin(i * .9) * .25)).concat(T(new THREE.TorusGeometry(1.1, .2, 10, 40).rotateX(1.57), 0, 3.45, 0))), mat({ color: '#ffcb52', metalness: 1, roughness: .2 }), B);
    this.gem = mesh(T(new THREE.OctahedronGeometry(.62), 0, 4.35, 0), this.gm = new THREE.MeshBasicMaterial({ color: 0x552266 }), B);
    this.eyes = [-1, 1].map(s => { const e = mesh(sph(1, 20).scale(.42, .5, .2), glow('#ffb0ff', 1.8), B); e.position.set(s * .75, 2.25, 1.88); e.rotation.y = s * .34; const p = mesh(sph(1, 14).scale(.18, .26, .12), mat({ color: '#120b18', roughness: .1 }), B); p.position.set(s * .72, 2.2, 2.06); const br = mesh(roundedBox(.55, .13, .16, .08), mat({ color: '#2b1f4a' }), B); br.position.set(s * .8, 2.85, 1.85); br.rotation.set(0, s * .3, -s * .42); return e; });
    mesh(T(new THREE.TorusGeometry(.6, .1, 8, 24, 3.14), 0, 1.1, 2.12, -.15), mat({ color: '#1c1230' }), B); this.feet = [-1, 1].map(s => { const f = mesh(sph(1, 20).scale(.7, .4, .95), k, g); f.position.set(s * 1.1, .35, .2); return f; }); this.hands = [-1, 1].map(s => { const f = mesh(sph(.65, 20), k, g); f.position.set(s * 2.9, 1.5, .5); return f; });
    this.col = this.L.world.add(new Collider('sphere', { r: 1.9 }, this.pos, null, { nomantle: 1, nowall: 1, nocam: 1 })); this.sync();
  }
  sync() { this.col.pos.copy(this.pos).addScaledVector(this.up, this.h + 1.75); }
  tick(dt) {
    const p = this.near(30); this.t -= dt; this.sq *= Math.exp(-dt * 6); const D = this.pl.pos; this.up.copy(this.pos).sub(D).normalize(); flatten(this.f, this.up).normalize();
    if (!p) return; if (!this.met) { this.met = true; this.game.onBoss?.(this); }
    a.copy(p.pos).sub(this.pos); flatten(a, this.up).normalize(); const rage = 3 - this.hp;
    if (this.state === 'wait') { rotateToward(this.f, a, 3 * dt, this.up); if (this.t < 0) { this.n++; this.state = this.n % 3 === 0 ? 'spit' : 'jump'; this.t = this.state === 'spit' ? 1.6 : 1.1; this.k = 0; this.axis = V().crossVectors(this.up, a).normalize(); this.ang = Math.min(.8, p.pos.distanceTo(this.pos) / this.pl.R * .85); if (this.state === 'jump') this.game.sfx?.('bossjump', this.pos); } }
    else if (this.state === 'jump') { const k = 1 - this.t / 1.1, k0 = this.k; this.k = Math.min(1, k); this.h = Math.sin(this.k * Math.PI) * 5.5; q.setFromAxisAngle(this.axis, this.ang * (this.k - k0)); this.pos.sub(D).applyQuaternion(q).add(D); this.f.applyQuaternion(q); if (this.t <= 0) { this.h = 0; this.sq = -.35; this.shock(rage); this.combo = (this.combo || 0) + 1; if (this.combo > Math.min(2, rage)) { this.combo = 0; this.state = 'dizzy'; this.t = 4.2; } else { this.state = 'wait'; this.t = .45; } } }
    else if (this.state === 'spit') { rotateToward(this.f, a, 1.6 * dt, this.up); const i = Math.floor((1.6 - this.t) / .3); if (i > (this.si ?? -1) && i < 5) { this.si = i; const dir = this.f.clone().applyAxisAngle(this.up, (i - 2) * .32); this.L.add(new Orb(this.pos.clone().addScaledVector(this.up, .9).addScaledVector(dir, 2.6), dir.multiplyScalar(8 + rage), { color: '#ff5fd0', r: .42, ttl: 3.5 })); this.game.sfx?.('zap', this.pos); this.sq = -.1; } if (this.t < 0) { this.si = -1; this.state = 'wait'; this.t = .8; } }
    else if (this.state === 'dizzy') { if (this.t < 0) { this.state = 'wait'; this.t = .6; } }
    else if (this.state === 'hurt') { if (this.t < 0) { if (this.hp <= 0) return this.finish(); this.state = 'wait'; this.t = .8; for (let i = 0; i < 2; i++) this.L.add(new Foe(this.L.on(this.pl, Math.random() * 120 - 60, Math.random() * 360), 'moon')); } }
    this.sync();
    for (const w of this.waves) { w.a += dt * w.s; for (const pl of this.ps) if (alive(pl)) { b.copy(pl.pos).sub(D); const r = b.length(), an = Math.acos(Math.max(-1, Math.min(1, b.divideScalar(r).dot(w.d)))); if (Math.abs(an - w.a) * this.pl.R < .45 && r - this.pl.R < .75) pl.hurt(b.copy(w.d).multiplyScalar(this.pl.R).add(D), this); } if (w.a > 2.6) { w.m.removeFromParent(); w.off = true; } } this.waves = this.waves.filter(w => !w.off);
    for (const pl of this.ps) if (alive(pl) && this.state !== 'hurt' && core(pl, b).distanceTo(this.col.pos) < 2.85) {
      const ds = b.sub(this.col.pos).length(), top = b.normalize().dot(this.up) > .55; if (!top && ds > 2.45) continue; if (this.state === 'dizzy') { if (top && pl.vel.dot(pl.up) < .5) { this.hit('stomp', null, pl); } } else if (top) { pl.bounceOff(13); this.sq = -.12; } else pl.hurt(this.pos, this);
    }
  }
  shock(rage) { const n = rage > 1 ? 2 : 1; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 8, 96).rotateX(1.5708), glow('#ff7ae0', 3)); this.L.group.add(m); this.waves.push({ d: this.up.clone(), a: .12 - i * .35, s: .62 + rage * .08, m }); } this.game.fx?.puff(this.pos, this.up, 26, '#cdbcff', 9, .9, .8); this.game.fx?.ring(this.pos, this.up, '#ff9ae8', 8, .6); this.game.sfx?.('slam', this.pos); this.game.shake?.(this.pos, 1); }
  hit(kind, dir, pl) { if (this.state !== 'dizzy') { if (kind === 'shot') { this.game.sfx?.('clank', this.pos); return true; } return false; } if (kind === 'shot') { this.sq = -.05; return true; } this.hp--; this.state = 'hurt'; this.t = 1.3; this.sq = -.55; pl?.bounceOff(16); if (pl) { a.copy(pl.pos).sub(this.pos); flatten(a, this.up).normalize(); pl.vel.addScaledVector(a, 6); pl.invT = Math.max(pl.invT, 1); } b.copy(this.pos).addScaledVector(this.up, 3); this.game.fx?.burst(b, 80, '#ff9af0', 12, .5, 1.1, this.up); this.game.sfx?.('bosshit', this.pos); this.game.shake?.(this.pos, .9); this.game.onBossHit?.(this); return true; }
  finish() { this.dead = true; for (const w of this.waves) w.m.removeFromParent(); this.L.world.remove(this.col); this.o.removeFromParent(); b.copy(this.pos).addScaledVector(this.up, 2); this.game.fx?.burst(b, 160, '#ffd76a', 16, .6, 1.6, this.up); this.game.fx?.puff(b, this.up, 40, '#ffffff', 10, 1.2, 1); this.game.fx?.chunks(b, this.up, ['#51407f', '#ffcb52', '#ff7ae0'], 40); this.L.motes.spill(this.pos, this.up, 30); this.star.reveal(); this.game.onBossDead?.(this); for (const e of this.L.ents) if (e instanceof Foe) e.pop(); }
  frame(dt, t) { const g = this.o; g.position.copy(this.pos).addScaledVector(this.up, this.h); basis(g.quaternion, this.up, this.f); const s = 1 + this.sq + Math.sin(t * 2.2) * .02 + (this.h > .2 ? .08 : 0); this.b.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); const dz = this.state === 'dizzy'; this.b.rotation.set(dz ? .22 + Math.sin(t * 5) * .08 : this.state === 'jump' ? -.12 : 0, 0, dz ? Math.sin(t * 4) * .16 : 0); this.gm.color.set(dz ? '#7dffb0' : '#ff3fa8').multiplyScalar(dz ? 3 + Math.sin(t * 14) * 1.5 : .7); this.eyes.forEach(e => { e.scale.y = dz ? .3 : 1; }); this.hands.forEach((h, i) => { const s2 = i ? 1 : -1; h.position.set(s2 * (dz ? 2.4 : 2.9), dz ? .7 : 1.6 + Math.sin(t * 2 + i) * .2 + (this.h > .2 ? 1.6 : 0), .6); }); if (dz && Math.random() < dt * 12) { a.copy(this.pos).addScaledVector(this.up, 4.8); this.game.fx?.trail(a, '#ffe27a', .7, .8, 2, 1.8); }
    for (const w of this.waves) { const R = this.pl.R + .35, A = Math.max(.01, w.a); w.m.visible = w.a > 0; w.m.position.copy(this.pl.pos).addScaledVector(w.d, R * Math.cos(A)); w.m.quaternion.setFromUnitVectors(Y, w.d); const r = R * Math.sin(A); w.m.scale.set(r, 11, r); } }
}
