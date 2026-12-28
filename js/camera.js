// Gravity-aware orbit camera. Its frame is carried along the surface, so "up" on the stick stays "up" on screen.
import * as THREE from 'three';
import { rotateToward, flatten } from './player.js';
import { newHit } from './sdf.js';
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), q = new THREE.Quaternion(), m = new THREE.Matrix4(), hit = newHit(), list = [];
const solid = col => !col.surf.ghost && !col.surf.nocam;

export class ChaseCamera {
  constructor() { this.cam = new THREE.PerspectiveCamera(58, 1, 0.1, 900); this.up = V().set(0, 1, 0); this.fwd = V().set(0, 0, 1); this.focus = V(); this.side = V().set(1, 0, 0.4).normalize(); this.pitch = 0.42; this.dist = 9; this.cur = 9; this.idle = 9; this.shake = 0; this.zoom = 1; this.recT = 0; this.kick = 0; }
  snap(p) { this.up.copy(p.bodyUp); this.fwd.copy(p.facing); this.focus.copy(p.pos).addScaledVector(p.bodyUp, 1.1); flatten(this.side, this.up); if (this.side.lengthSq() < 0.01) this.side.copy(this.fwd); this.side.normalize(); this.cur = this.dist; this.pitch = 0.42; }
  // stick -> world move vector on the player's own ground plane
  moveVec(x, y, up, out) {
    q.setFromUnitVectors(this.up, up); a.copy(this.fwd).applyQuaternion(q); flatten(a, up).normalize(); b.crossVectors(a, up);
    return out.set(0, 0, 0).addScaledVector(a, y).addScaledVector(b, x);
  }
  update(dt, p, r, lx, ly, recenter, world, opt) {
    const launching = p.state === 'launch';
    // 1. carry the frame with the player's up
    c.copy(this.up); rotateToward(this.up, r.up, Math.max(2.6 * dt, this.up.angleTo(r.up) * (1 - Math.exp(-dt * 9))), a.crossVectors(this.fwd, this.up).normalize());
    q.setFromUnitVectors(c, this.up); this.fwd.applyQuaternion(q); flatten(this.fwd, this.up).normalize(); this.side.applyQuaternion(q); flatten(this.side, this.up).normalize();
    // 2. right stick
    const inv = opt.invertY ? -1 : 1, sens = opt.sens ?? 1;
    this.yawV = (this.yawV || 0) + (-lx * 3.1 * sens - (this.yawV || 0)) * (1 - Math.exp(-dt * 16)); this.pitV = (this.pitV || 0) + (-ly * inv * 1.9 * sens - (this.pitV || 0)) * (1 - Math.exp(-dt * 16));
    let yaw = this.yawV * dt; this.pitch = Math.max(-0.35, Math.min(1.25, this.pitch + this.pitV * dt));
    if (Math.abs(lx) + Math.abs(ly) > 0.05) this.idle = 0; else this.idle += dt;
    // 3. gentle auto-follow; none when running at the camera
    a.copy(p.vel); flatten(a, this.up); const sp = a.length();
    if (this.idle > 0.7 && sp > 1.5 && !p.wallSliding) { a.divideScalar(sp); const s = b.crossVectors(this.fwd, a).dot(this.up), co = this.fwd.dot(a); yaw += s * Math.min(1, sp / 8) * (co > -0.5 ? 1.35 : 0.5) * dt * (opt.follow ?? 1); if (this.idle > 2) this.pitch += (0.42 - this.pitch) * 0.5 * dt; }
    if (recenter) this.recT = 0.45;
    if (this.recT > 0) { this.recT -= dt; a.copy(r.facing); flatten(a, this.up).normalize(); c.copy(this.fwd); rotateToward(this.fwd, a, this.fwd.angleTo(a) * (1 - Math.exp(-dt * 13)), this.up); this.pitch += (0.4 - this.pitch) * (1 - Math.exp(-dt * 10)); }
    if (launching) { a.copy(p.vel); flatten(a, this.up); if (a.lengthSq() > 9) { a.normalize(); rotateToward(this.fwd, a, 1.6 * dt, this.up); } }
    if (yaw) this.fwd.applyQuaternion(q.setFromAxisAngle(this.up, yaw));
    // 4. focus point: tight sideways, lazy vertically so jumps don't pump the view
    a.copy(r.pos).addScaledVector(r.up, 1.15).sub(this.focus); const h = a.dot(this.up); a.addScaledVector(this.up, -h);
    const air = p.state === 'air' && !p.wallSliding, far = Math.abs(h) > 2.2, vr = launching ? 14 : air ? (h < 0 ? 9 : far ? 7 : 2.2) : 8;
    this.focus.addScaledVector(a, 1 - Math.exp(-dt * (launching ? 14 : 16))).addScaledVector(this.up, h * (1 - Math.exp(-dt * vr)));
    // 5. place, avoiding geometry
    const falling = air && p.groundDist > 5 ? 0.22 : 0; this.fallP = (this.fallP || 0) + (falling - (this.fallP || 0)) * Math.min(1, dt * 2.5);
    const pt = this.pitch + this.fallP, want = (launching ? 15 : this.dist) * this.zoom * (1 + Math.max(0, pt - 0.5) * 0.25);
    c.copy(this.fwd).multiplyScalar(-Math.cos(pt)).addScaledVector(this.up, Math.sin(pt)).normalize();
    let max = want;
    if (world) { world.near(this.focus, want + 1, list); if (world.cast(this.focus, c, want, list, hit, 0.32, solid) && hit.t > 0) max = Math.max(1.6, hit.t); }
    this.cur += (max - this.cur) * (1 - Math.exp(-dt * (max < this.cur ? 26 : 3.2)));
    this.cam.position.copy(this.focus).addScaledVector(c, this.cur);
    b.copy(this.focus).addScaledVector(this.up, 0.35); m.lookAt(this.cam.position, b, this.up); this.cam.quaternion.setFromRotationMatrix(m);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    if (this.shake > 0) { const s = this.shake * this.shake * 0.35, t = performance.now() * 0.03; this.cam.position.x += Math.sin(t * 1.7) * s; this.cam.position.y += Math.sin(t * 2.3) * s; this.cam.position.z += Math.cos(t * 1.9) * s; }
    const fov = (launching ? 74 : 58 + Math.max(0, sp - 9) * 1.1) + this.kick; this.kick *= Math.exp(-dt * 6);
    this.cam.fov += (fov - this.cam.fov) * Math.min(1, dt * 6); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
  }
}
