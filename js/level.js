// Level builder: every solid has a collider and a matching mesh; props are instanced; entities register themselves.
import * as THREE from 'three';
import { Collider, CollisionWorld, GravityWorld, Field, newHit } from './sdf.js';
import { shapeGeo, mat, halo } from './render.js';
import { rng } from './kit.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), hit = newHit(), M = new THREE.Matrix4();
const e = new THREE.Euler();
export const quat = r => !r ? Q() : r.isQuaternion ? r : Q().setFromEuler(e.set(r[0], r[1], r[2]));

export class Place { constructor(pos, up, q) { this.pos = pos; this.up = up; this.quat = q; } get fwd() { return V(0, 0, 1).applyQuaternion(this.quat); } off(x, y, z) { return new Place(V(x, y, z).applyQuaternion(this.quat).add(this.pos), this.up, this.quat); } }
export function frame(up, yaw = 0) { // stable orientation with +y along up
  const f = Math.abs(up.y) > 0.98 ? V(0, 0, 1) : V(0, 1, 0); f.addScaledVector(up, -f.dot(up)).normalize(); if (up.y < -0.98) f.negate();
  const x = V().crossVectors(up, f); return Q().setFromRotationMatrix(M.makeBasis(x, up, f)).multiply(Q().setFromAxisAngle(V(0, 1, 0), yaw));
}
// ---- platform motions, relative to the starting pose
const base = c => c.b0 ||= { p: c.pos.clone(), q: c.quat.clone() };
const ax = V(), qq = Q();
export const Motion = {
  slide: (x, y, z, period, ph = 0) => (c, t) => { const b = base(c), k = Math.sin((t / period + ph) * 6.28318); c.pos.set(x, y, z).multiplyScalar(k).applyQuaternion(b.q).add(b.p); },
  spin: (rate, axis = [0, 1, 0]) => (c, t) => { const b = base(c); c.quat.copy(b.q).multiply(qq.setFromAxisAngle(ax.fromArray(axis), rate * t)); },
  orbit: (r, period, ph = 0) => (c, t) => { const b = base(c), a = (t / period + ph) * 6.28318; c.pos.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(b.q).add(b.p); },
  piston: (h, period, ph = 0) => (c, t) => { const b = base(c), k = (t / period + ph) % 1, s = k < 0.4 ? 0 : k < 0.5 ? (k - 0.4) * 10 : k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15, u = s * s * (3 - 2 * s); c.pos.set(0, h * u, 0).applyQuaternion(b.q).add(b.p); },
  attach: parent => (c) => { const o = c.o0 ||= { p: c.pos.clone().sub(parent.pos).applyQuaternion(parent.quat.clone().invert()), q: parent.quat.clone().invert().multiply(c.quat) }; c.pos.copy(o.p).applyQuaternion(parent.quat).add(parent.pos); c.quat.copy(parent.quat).multiply(o.q); },
  // roll around a planet on a great circle
  roll: (center, R, axis, period, ph = 0, r = 1) => { const A = V(...axis).normalize(), s = V(A.y, A.z, A.x).cross(A).normalize(); return (c, t) => { const a = (t / period + ph) * 6.28318; c.pos.copy(s).applyAxisAngle(A, a).multiplyScalar(R + r).add(center); c.quat.setFromAxisAngle(A, a * (R / r + 1)); }; },
};

export class Level {
  constructor(def, game) {
    this.def = def; this.d = 1 + ((def.tier || 1) - 1) * 5 / 7; this.game = game; // d: difficulty, 1 (first world) to 6 (last)
    this.group = new THREE.Group(); this.world = new CollisionWorld(); this.grav = new GravityWorld(); this.ents = []; this.waits = []; this.ways = []; this.anims = []; this.rnd = rng(def.seed || 7); this.places = []; this.R = this.rnd; this.shardsNeeded = {}; this.checkpoints = [];
  }
  solid(shape, dims, o = {}) {
    const c = new Collider(shape, dims, o.pos || V(), quat(o.rot || o.quat), o.surf); if (o.motion) c.motion = o.motion;
    if (o.mesh !== false) { const g = o.geo || shapeGeo(shape, dims, c); const m = new THREE.Mesh(g, o.mat); m.castShadow = o.shadow !== false; m.receiveShadow = true; m.position.copy(c.pos); m.quaternion.copy(c.quat); this.group.add(m); c.mesh = m; }
    if (o.model) { c.mesh = this.model(o.model, new Place(c.pos.clone(), V(0, 1, 0), c.quat.clone())); }
    this.world.add(c); if (c.motion) { c.motion(c, 0, 0); c.pos0.copy(c.pos); c.quat0.copy(c.quat); c.inv.copy(c.quat).invert(); } return c;
  }
  field(o) { return this.grav.add(new Field(o)); }
  planet(r, o = {}) { // bumpy sphere with point gravity
    const amp = o.amp ?? 0, f0 = o.freq ?? 3, s = o.seed ?? 1;
    const f = amp ? (x, y, z) => amp * (Math.sin(x * f0 + s) * Math.cos(y * f0 * 1.1 + s * 2.1) + 0.6 * Math.sin(z * f0 * 1.7 + y * f0 + s * 3.3)) * 0.62 : () => 0;
    const c = amp ? this.solid('planet', { r, amp: amp * 1.1, f }, o) : this.solid('sphere', { r }, o); c.R = r;
    c.field = this.field({ kind: 'point', col: c, r, range: o.range ?? r * 2 + 7, g: o.g ?? 1, pri: o.pri ?? 0 });
    if (o.air) { const h = new THREE.Mesh(new THREE.SphereGeometry(r * 1.16 + 0.6, 48, 32), halo(o.air, o.airK ?? 0.5, 2.6, true)); h.position.copy(c.pos); h.renderOrder = 3; this.group.add(h); }
    return c;
  }
  // a point on a solid's surface, looking in from latitude/longitude (degrees)
  on(col, lat, lon, alt = 0, yaw = 0) {
    const a = lat * Math.PI / 180, b = lon * Math.PI / 180, d = V(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)).applyQuaternion(col.quat), o = d.clone().multiplyScalar(col.bound + 1).add(col.pos);
    if (!this.world.cast(o, d.clone().negate(), col.bound + 2, [col], hit)) hit.p.copy(o);
    return this.place(hit.p.clone(), alt, yaw);
  }
  onTorus(col, th, ph, alt = 0, yaw = 0) { const a = th * Math.PI / 180, b = ph * Math.PI / 180, d = col.d, r = d.R + Math.cos(b) * d.r; return this.place(V(Math.cos(a) * r, Math.sin(b) * d.r, Math.sin(a) * r).applyQuaternion(col.quat).add(col.pos), alt, yaw); }
  place(p, alt = 0, yaw = 0) { const up = V(0, 1, 0); this.grav.at(p, up, null); return new Place(p.addScaledVector(up, alt), up.clone(), frame(up, yaw * Math.PI / 180)); }
  zone(pos, size, o = {}) { // flat-gravity area with local placement helpers
    const L = this, q = quat(o.rot), up = V(0, 1, 0).applyQuaternion(q), f = this.field({ kind: 'flat', pos: V(...pos), quat: q, size: V(...size), ox: o.ox, oz: o.oz, oy: o.oy ?? size[1] - 9, pri: o.pri ?? 1, g: o.g ?? 1 });
    const w = (x, y, z) => V(x, y, z).applyQuaternion(q).add(f.pos), opt = (x, y, z, p) => ({ ...p, pos: w(x, y, z), quat: q.clone().multiply(quat(p.rot)), rot: undefined });
    return { field: f, w, q, up, p: (x, y, z, yaw = 0) => new Place(w(x, y, z), up.clone(), q.clone().multiply(Q().setFromAxisAngle(V(0, 1, 0), yaw * Math.PI / 180))),
      box: (x, y, z, a, b, c, p) => L.solid('box', { x: a, y: b, z: c, rd: p.rd ?? Math.min(0.12, b * 0.6) }, opt(x, y, z, p)), cyl: (x, y, z, r, h, p) => L.solid('cyl', { r, h, rd: p.rd ?? Math.min(0.14, h * 0.6) }, opt(x, y, z, p)), add: (shape, d, x, y, z, p) => L.solid(shape, d, opt(x, y, z, p)) };
  }
  model(parts, place, s = 1, o = {}) { const g = new THREE.Group(); for (const [geo, m] of parts) { const k = new THREE.Mesh(geo, m); k.castShadow = o.cast !== false; k.receiveShadow = true; g.add(k); } g.position.copy(place.pos); g.quaternion.copy(place.quat); g.scale.setScalar(s); this.group.add(g); return g; }
  // many copies in one draw call. col: {shape, dims, y} adds a matching collider to each.
  inst(parts, places, o = {}) {
    if (!places.length) return []; const s0 = o.s ?? 1, sv = o.sv ?? 0.25, out = [], sc = places.map(p => p.s || s0 * (1 + (this.rnd() - 0.5) * 2 * sv));
    const spin = places.map(() => Q().setFromAxisAngle(V(0, 1, 0), o.noYaw ? 0 : this.rnd() * 6.28));
    for (const [g, m] of parts) { const im = new THREE.InstancedMesh(g, m, places.length); im.castShadow = o.cast !== false; im.receiveShadow = true; places.forEach((p, i) => im.setMatrixAt(i, M.compose(p.pos, p.quat.clone().multiply(spin[i]), V(sc[i], sc[i], sc[i])))); im.computeBoundingSphere(); this.group.add(im); out.push(im); }
    if (o.col) places.forEach((p, i) => { const d = {}; for (const k in o.col.d) d[k] = o.col.d[k] * sc[i]; this.world.add(new Collider(o.col.shape, d, p.pos.clone().addScaledVector(p.up, (o.col.y || 0) * sc[i]), p.quat, o.col.surf)); });
    return out;
  }
  // scatter over a rounded body, keeping clear of reserved spots
  scatter(col, n, o = {}) { const out = [], keep = this.places; for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) { const u = this.rnd() * 2 - 1, p = col.shape === 'torus' ? this.onTorus(col, this.rnd() * 360, this.rnd() * 360, o.alt || 0) : this.on(col, Math.asin(u) * 57.2958, this.rnd() * 360, o.alt || 0); if (o.where && !o.where(p)) continue; if (keep.some(k => k.r + (o.r || 0) > k.pos.distanceTo(p.pos))) continue; out.push(p); if (o.r && o.reserve !== false) keep.push({ pos: p.pos, r: o.r }); i++; } return out; }
  keep(place, r = 2) { this.places.push({ pos: place.pos.clone(), r }); return place; }
  add(ent) { ent.L = this; this.ents.push(ent); ent.init?.(); return ent; }
  start(place) { this.spawn = place; this.checkpoint(place, 4); return place; }
  checkpoint(place, r = 4) { this.checkpoints.push({ place, r }); return place; }
  // waypoint on a moving solid (top = height above its centre); b marks a bouncer
  wp(col, top, b) { const p = new Place(col.pos.clone().addScaledVector(V(0, top, 0).applyQuaternion(col.quat), 1), V(0, 1, 0).applyQuaternion(col.quat), col.quat.clone()); p.col = this.world.cols.indexOf(col); p.top = top; p.b = b; return p; }
  way(...places) { this.ways.push(places); } // intended route, replayed by the headless playthrough test
  anim(f) { this.anims.push(f); }
  tick(dt) { this.world.tick(dt); for (const x of this.ents) if (!x.dead) x.tick?.(dt); if ((this.n = (this.n || 0) + 1) % 120 === 0) this.ents = this.ents.filter(x => !x.dead); }
  frame(dt, t, alpha) { for (const c of this.world.dyn) if (c.mesh) { c.mesh.position.lerpVectors(c.pos0, c.pos, alpha); c.mesh.quaternion.slerpQuaternions(c.quat0, c.quat, alpha); } for (const f of this.anims) f(t, dt); for (const x of this.ents) if (!x.dead) x.frame?.(dt, t, alpha); }
  dispose() { this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); }); this.group.removeFromParent(); }
}
