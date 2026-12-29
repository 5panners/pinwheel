// Character controller. Runs at a fixed 120 Hz. All feel-defining numbers are in TUNE.
import { Vector3, Quaternion } from 'three';
import { newHit } from './sdf.js';

export const TUNE = {
  radius: 0.38, height: 1.3, step: 0.35, ringR: 0.27,
  walkable: 0.62,          // min normal.up, about 52 degrees
  run: 8.6, crouchWalk: 2.4,
  accel: 52, decel: 38, overDecel: 16, slideDecel: 9,
  turnSlow: 26, turnFast: 11,      // rad/s at zero and full speed
  skidSpeed: 5.4, skidCos: -0.4, skidDecel: 48,
  airAccel: 26, airDrag: 3.5, airTurn: 9,
  gravity: 33, fallMul: 1.32, cutMul: 2.6, apexMul: 0.62, apexV: 1.8, terminal: 27,
  coyote: 0.10, buffer: 0.13, chain: 0.20,
  jump1: 12.9, jump2: 14.4, jump3: 17.4, side: 16.4, back: 16.6, long: 12, longSpeed: 15, pound: 17.6,
  wallUp: 13, wallOut: 8.2, wallSlide: 3.2, wallGrace: 0.13, wallLock: 0.2,
  spinTime: 0.42, spinCd: 0.62, spinLift: 8.2,
  glideTime: 1.6, glideFall: 1.7, glideDelay: 0.09, glidePop: 3.2,
  poundWind: 0.2, poundSpeed: 26, poundWindow: 0.38,
  iceGrip: 0.17, uprightRate: 6.5,
};
const T = TUNE;
const V = () => new Vector3();
const n = V(), a = V(), b = V(), c = V(), oldUp = V(), wishD = V(), velH = V(), dir = V(), flat = V();
const q = new Quaternion(), hit = newHit(), hit2 = newHit();
const EPS = 1e-6;

export function rotateToward(v, target, maxAng, axisHint) { // rotate unit v toward unit target
  const cos = Math.max(-1, Math.min(1, v.dot(target))), ang = Math.acos(cos);
  if (ang <= maxAng) return v.copy(target);
  c.crossVectors(v, target);
  if (c.lengthSq() < 1e-8) { if (axisHint) c.copy(axisHint); else c.set(v.y, -v.x, 0.01); }
  return v.applyQuaternion(q.setFromAxisAngle(c.normalize(), maxAng)).normalize();
}
export const flatten = (v, up) => v.addScaledVector(up, -v.dot(up));

export class Player {
  constructor(world, grav, id = 0) {
    this.world = world; this.grav = grav; this.id = id;
    this.pos = V(); this.vel = V(); this.up = V().set(0, 1, 0); this.bodyUp = V().set(0, 1, 0);
    this.facing = V().set(0, 0, 1); this.groundN = V().set(0, 1, 0); this.wallN = V(); this.carryVel = V();
    this.prev = { pos: V(), up: V().set(0, 1, 0), facing: V().set(0, 0, 1) };
    this.near = []; this.events = [];
    this.cp = { pos: V(), up: V().set(0, 1, 0), facing: V().set(0, 0, 1) };
    this.maxHp = 5; this.reset();
  }
  reset() {
    this.state = 'air'; this.field = null; this.ground = null; this.jumpKind = 0; this.hp = this.maxHp;
    this.airT = 0; this.sinceLand = 9; this.coyoteT = 0; this.bufT = 0; this.skidT = 0; this.wallT = 0; this.lockT = 0;
    this.spinT = 0; this.spinCdT = 0; this.airSpin = true; this.glideLeft = T.glideTime; this.glideArm = 0; this.gliding = false; this.popped = false;
    this.poundT = 0; this.poundLandT = 0; this.stunT = 0; this.invT = 0; this.lostT = 0; this.crouching = false;
    this.wallSliding = false; this.stepOff = 0; this.cut = false; this.launch = null; this.mant = null; this.deadT = 0; this.landV = 0; this.lean = 0;
    this.groundDist = 0; this.maxAirH = 0; this.squash = 0; this.hazT = 0;
  }
  get grounded() { return this.state === 'ground'; }
  spawn(pos, up, facing) {
    this.pos.copy(pos); this.up.copy(up); this.bodyUp.copy(up);
    this.facing.copy(facing); flatten(this.facing, up);
    if (this.facing.lengthSq() < 1e-4) { this.facing.set(up.y, up.z, up.x); flatten(this.facing, up); }
    this.facing.normalize(); this.vel.set(0, 0, 0); this.carryVel.set(0, 0, 0);
    this.reset(); this.savePrev();
  }
  setCheckpoint(pos, up, facing) { this.cp.pos.copy(pos); this.cp.up.copy(up); this.cp.facing.copy(facing); }
  savePrev() { this.prev.pos.copy(this.pos); this.prev.up.copy(this.bodyUp); this.prev.facing.copy(this.facing); }
  emit(type, x) { this.events.push([type, x]); }

  // inp: { move:Vector3 (world, length 0..1), jump, crouch, jumpP, spinP, crouchP }  P = pressed since last tick
  step(dt, inp) {
    this.savePrev();
    const w = this.world;
    this.invT -= dt; this.spinCdT -= dt; this.sinceLand += dt; this.lockT -= dt; this.wallT -= dt; this.poundLandT -= dt; this.stunT -= dt; this.hazT -= dt;
    if (this.spinT > 0) this.spinT -= dt;
    this.bufT = inp.jumpP ? T.buffer : this.bufT - dt;
    this.stepOff *= Math.exp(-dt * 18);

    if (this.state === 'dead') { this.deadT -= dt; if (this.deadT <= 0) { this.spawn(this.cp.pos, this.cp.up, this.cp.facing); this.invT = 1.5; this.emit('respawn'); } return; }
    if (this.state === 'launch') return this.stepLaunch(dt);
    w.near(this.pos, 3.2, this.near);
    if (this.state === 'mantle') return this.stepMantle(dt);

    // 1. ride whatever we stand on, before anything else moves us
    if (this.grounded && this.ground) {
      const g = this.ground;
      if (!g.enabled) this.leaveGround();
      else if (g.moving) {
        g.pointVel(this.pos, dt, this.carryVel); g.carry(this.pos);
        this.vel.applyQuaternion(g.dq); this.facing.applyQuaternion(g.dq);
      } else this.carryVel.set(0, 0, 0);
      if (g.surf.belt) { a.copy(g.surf.belt).applyQuaternion(g.quat); this.pos.addScaledVector(a, dt); this.carryVel.add(a); }
    }
    this.updateGravity(dt, false);
    const up = this.up;

    // 2. intent
    wishD.copy(inp.move); flatten(wishD, up);
    let mag = Math.min(1, inp.move.length());
    if (wishD.lengthSq() < 1e-5 || mag < 0.04) { mag = 0; wishD.set(0, 0, 0); } else wishD.normalize();
    if (this.stunT > 0) mag = 0;

    if (inp.spinP && this.spinCdT <= 0 && this.stunT <= 0) {
      this.spinT = T.spinTime; this.spinCdT = T.spinCd; this.emit('spin');
      if (this.state === 'air' || this.state === 'pound') {
        if (this.state === 'pound') { this.state = 'air'; this.vel.set(0, 0, 0); }
        if (this.airSpin) { this.airSpin = false; const vy = this.vel.dot(up); if (vy < T.spinLift) this.vel.addScaledVector(up, T.spinLift - vy); this.cut = false; this.floaty = true; }
      }
    }
    if (this.grounded) this.moveGround(dt, inp, mag); else if (this.state === 'pound') this.movePound(dt); else this.moveAir(dt, inp, mag);
    if (this.state === 'mantle') return;

    // 3. integrate, then resolve contacts
    this.pos.addScaledVector(this.vel, dt);
    this.collide(dt, mag);
    this.updateGravity(dt, true);
    this.probeGround(dt);
    if (this.state === 'air' && mag > 0.3) this.tryMantle();

    // 4. out of every gravity field, or fallen into a kill volume
    if (!this.field) { this.lostT += dt; if (this.lostT > 1.6) this.die('void'); } else this.lostT = 0;
    rotateToward(this.bodyUp, up, Math.max(T.uprightRate * dt), a.crossVectors(this.facing, up).normalize());
  }

  updateGravity(dt, moved) {
    oldUp.copy(this.up);
    const f = this.grav.at(this.pos, this.up, this.field);
    if (!f) { this.up.copy(oldUp); this.field = null; return; }
    if (f === this.field) {
      // Same field: carry velocity and heading along the curve, so arcs and speed match flat ground.
      if (oldUp.distanceToSquared(this.up) > 1e-14) { q.setFromUnitVectors(oldUp, this.up); this.vel.applyQuaternion(q); this.facing.applyQuaternion(q); }
    } else {
      // New field: keep world velocity (real momentum), pivot about the body's centre.
      if (this.field && (!this.grounded || oldUp.dot(this.up) < 0)) {
        const h = T.height / 2; this.pos.addScaledVector(oldUp, h).addScaledVector(this.up, -h);
        this.glideLeft = T.glideTime; this.airSpin = true; this.popped = false;
        if (oldUp.dot(this.up) < 0.7) this.emit('flip');
      }
      this.field = f;
    }
    flatten(this.facing, this.up);
    if (this.facing.lengthSq() < 1e-4) { this.facing.copy(oldUp); flatten(this.facing, this.up); if (this.facing.lengthSq() < 1e-4) { this.facing.set(this.up.y, this.up.z, this.up.x); flatten(this.facing, this.up); } }
    this.facing.normalize();
  }

  moveGround(dt, inp, mag) {
    const up = this.up, surf = this.ground?.surf || {};
    velH.copy(this.vel); flatten(velH, up);
    let sp = velH.length();
    if (sp > EPS) dir.copy(velH).divideScalar(sp); else dir.copy(this.facing);
    const wasCrouch = this.crouching; this.crouching = inp.crouch && this.stunT <= 0;
    if (this.crouching && !wasCrouch && sp > 4.5) this.emit('slide');
    let max = this.crouching ? T.crouchWalk : T.run; if (surf.slow) max *= surf.slow;
    if (surf.ice) {
      // Low grip: steer the velocity vector instead of the heading.
      a.copy(wishD).multiplyScalar(max * 1.18 * mag).sub(velH);
      const l = a.length(), s = Math.min(l, (mag > 0 ? T.accel : T.decel * 0.35) * T.iceGrip * dt);
      if (l > EPS) velH.addScaledVector(a, s / l);
      a.copy(this.groundN); flatten(a, up); velH.addScaledVector(a, T.gravity * 0.62 * dt); velH.clampLength(0, 15.5); // slopes pull you along
      if (mag > 0) rotateToward(this.facing, wishD, 12 * dt, up); else if (velH.length() > 4) rotateToward(this.facing, b.copy(velH).normalize(), 6 * dt, up);
      this.skidT = 0;
    } else if (this.skidT > 0) {
      sp -= T.skidDecel * dt; this.skidT -= dt;
      if (sp < 1 || mag === 0) { this.skidT = 0; if (mag > 0) { dir.copy(wishD); sp = 2.5; } sp = Math.max(sp, 0); }
      velH.copy(dir).multiplyScalar(sp); if (mag > 0) this.facing.copy(wishD);
    } else if (mag > 0) {
      const cos = dir.dot(wishD);
      if (sp > T.skidSpeed && cos < T.skidCos && !this.crouching) { this.skidT = 0.26; this.emit('skid'); }
      else {
        const turn = T.turnSlow + (T.turnFast - T.turnSlow) * Math.min(1, sp / T.run);
        const crossUp = a.crossVectors(dir, wishD).dot(up);
        if (sp < 1.2) dir.copy(wishD); else rotateToward(dir, wishD, turn * dt, up);
        this.lean += (crossUp * Math.min(1, sp / T.run) - this.lean) * Math.min(1, dt * 10);
        const goal = max * mag;
        if (sp < goal) sp = Math.min(goal, sp + T.accel * (1.12 - 0.78 * sp / T.run) * dt);
        else sp = Math.max(goal, sp - (this.crouching ? T.slideDecel : T.overDecel) * dt);
      }
      velH.copy(dir).multiplyScalar(sp); this.facing.copy(dir);
    } else {
      sp = Math.max(0, sp - (this.crouching ? T.slideDecel : T.decel) * dt); velH.copy(dir).multiplyScalar(sp);
      this.lean *= Math.exp(-dt * 10);
    }
    flatten(this.facing, up).normalize();
    this.vel.copy(velH);
    if (this.bufT > 0 && this.stunT <= 0) this.groundJump(inp, sp);
  }

  groundJump(inp, sp) {
    let kind = 1, v = T.jump1;
    if (this.skidT > 0) { kind = 'side'; v = T.side; this.facing.copy(wishD.lengthSq() > 0.1 ? wishD : this.facing); this.vel.copy(this.facing).multiplyScalar(4.5); }
    else if (this.poundLandT > 0) { kind = 'poundjump'; v = T.pound; }
    else if (inp.crouch && sp > 4) { kind = 'long'; v = T.long; this.vel.copy(this.facing).multiplyScalar(T.longSpeed); }
    else if (inp.crouch) { kind = 'back'; v = T.back; this.vel.copy(this.facing).multiplyScalar(-3.4); }
    else if (this.sinceLand < T.chain && this.jumpKind === 1) { kind = 2; v = T.jump2; }
    else if (this.sinceLand < T.chain && this.jumpKind === 2 && sp > 5.5) { kind = 3; v = T.jump3; }
    this.jumpWith(kind, v);
  }
  jumpWith(kind, v, cuttable = true) {
    const up = this.up, vy = this.vel.dot(up);
    this.vel.addScaledVector(up, v - vy);
    if (this.carryVel.lengthSq() > 0) { // keep platform momentum, but a sinking lift never weakens a jump
      const cy = this.carryVel.dot(up); this.vel.add(this.carryVel); if (cy < 0) this.vel.addScaledVector(up, -cy); this.carryVel.set(0, 0, 0);
    }
    this.jumpKind = kind; this.startAir(); this.cut = !cuttable; this.bufT = 0; this.emit('jump', kind);
  }
  startAir() {
    this.state = 'air'; this.ground = null; this.airT = 0; this.coyoteT = 0; this.skidT = 0; this.crouching = false; this.gliding = false;
    this.glideArm = 0; this.floaty = false; this.airSpin = true; this.glideLeft = T.glideTime; this.popped = false; this.wallSliding = false; this.lean = 0;
  }
  leaveGround() { // walked off an edge
    this.vel.add(this.carryVel); this.carryVel.set(0, 0, 0);
    const vy = this.vel.dot(this.up); if (vy < 0) this.vel.addScaledVector(this.up, -vy);
    this.startAir(); this.coyoteT = T.coyote; this.jumpKind = 0; this.cut = true;
  }

  moveAir(dt, inp, mag) {
    const up = this.up; this.airT += dt; this.coyoteT -= dt;
    let vy = this.vel.dot(up);
    velH.copy(this.vel).addScaledVector(up, -vy);
    // --- jumps available in the air
    if (this.bufT > 0 && this.stunT <= 0) {
      if (this.coyoteT > 0) { this.vel.copy(velH); return this.groundJump(inp, velH.length()); }
      if (this.wallT > 0) {
        this.vel.copy(this.wallN); flatten(this.vel, up).normalize(); this.facing.copy(this.vel); this.vel.multiplyScalar(T.wallOut);
        this.jumpWith('wall', T.wallUp); this.lockT = T.wallLock; this.wallT = 0; return;
      }
    }
    if (inp.jumpP) this.glideArm = 1e-4;
    if (inp.crouchP && this.airT > 0.06 && this.stunT <= 0) { this.state = 'pound'; this.poundT = T.poundWind; this.gliding = false; this.emit('poundstart'); this.vel.set(0, 0, 0); return; }

    // --- horizontal: accelerate the velocity vector, never brake momentum above run speed that you hold into
    const lock = this.lockT > 0 ? 0.12 : 1, ctl = this.jumpKind === 'long' ? 0.42 : 1;
    if (mag > 0) {
      const sp = velH.length(), top = Math.max(T.run * mag, Math.min(sp, velH.dot(wishD)));
      a.copy(wishD).multiplyScalar(top).sub(velH);
      const l = a.length(); if (l > EPS) velH.addScaledVector(a, Math.min(l, T.airAccel * lock * ctl * dt) / l);
      if (this.jumpKind !== 'back' && this.jumpKind !== 'long' && this.lockT <= 0) rotateToward(this.facing, wishD, T.airTurn * dt, up);
    } else { const l = velH.length(); if (l > EPS) velH.multiplyScalar(Math.max(0, l - T.airDrag * ctl * lock * dt) / l); }

    // --- vertical
    if (!inp.jump) { if (vy > 0 && !this.floaty) this.cut = true; this.glideArm = 0; this.gliding = false; }
    let g = T.gravity * (this.field ? this.field.g : 0.4);
    if (vy <= 0) g *= T.fallMul; else if (this.cut && this.jumpKind !== 0 && this.jumpKind !== 'bounce' && !this.floaty) g *= T.cutMul;
    if (Math.abs(vy) < T.apexV && inp.jump) g *= T.apexMul;
    if (this.glideArm > 0 && inp.jump) {
      this.glideArm += dt;
      // a press just above the floor is a buffered jump, not a glide
      const landing = vy < 0 && this.groundDist < -vy * T.buffer + 0.1 && !this.gliding;
      if (this.glideArm > T.glideDelay && this.glideLeft > 0 && vy < 2.2 && !this.wallSliding && !landing) {
        if (!this.gliding) { this.gliding = true; this.emit('glide'); if (!this.popped) { this.popped = true; vy = Math.max(vy, T.glidePop); } }
        this.glideLeft -= dt;
      } else if (this.glideLeft <= 0) this.gliding = false;
    }
    const term = this.gliding ? T.glideFall : T.terminal;
    vy -= g * dt * (this.gliding && vy > 0 ? 0.35 : 1);
    if (vy < -term) vy = this.gliding ? vy + (-term - vy) * Math.min(1, dt * 14) : -term;

    // --- wall slide
    const into = this.wallT > T.wallGrace - 0.02 && mag > 0.2 ? -wishD.dot(this.wallN) : 0;
    const ws = into > 0.35 && vy < 0 && this.airT > 0.15 && !this.gliding && this.groundDist > 0.7;
    if (ws) { if (!this.wallSliding) this.emit('wall'); vy = Math.max(vy, -T.wallSlide); this.facing.copy(this.wallN).negate(); flatten(this.facing, up).normalize(); }
    this.wallSliding = ws;
    this.vel.copy(velH).addScaledVector(up, vy);
  }

  movePound(dt) {
    if (this.poundT > 0) { this.poundT -= dt; this.vel.set(0, 0, 0); if (this.poundT <= 0) this.vel.copy(this.up).multiplyScalar(-T.poundSpeed); }
    else this.vel.copy(this.up).multiplyScalar(-T.poundSpeed);
    this.airT += dt;
  }

  collide(dt) {
    const up = this.up, G = this.grounded;
    let haz = null;
    for (let it = 0; it < 4; it++) {
      let any = false;
      for (let s = 0; s < 2; s++) {
        const off = s ? T.height - T.radius : T.step + T.radius;
        for (const col of this.near) {
          if (!col.enabled || col.surf.ghost) continue;
          a.copy(this.pos).addScaledVector(up, off);
          const d = col.dist(a, n) - T.radius;
          if (d >= 0) continue;
          any = true;
          if (col.surf.hazard) haz = col;
          let nu = n.dot(up), depth = -d;
          if (G && Math.abs(nu) < 0.94) { // on foot, walls only push sideways
            flat.copy(n).addScaledVector(up, -nu); const fl = flat.length(); n.copy(flat).divideScalar(fl); depth = Math.min(depth / fl, 0.3); nu = 0;
          }
          this.pos.addScaledVector(n, depth);
          col.pointVel(a, dt, b);
          const vn = b.sub(this.vel).negate().dot(n); // relative normal speed
          if (vn < 0) {
            this.vel.addScaledVector(n, -vn);
            if (nu < -0.5 && !G) this.emit('bonk');
          }
          if (!G && Math.abs(nu) < 0.3 && !col.surf.nowall) { this.wallN.copy(n); this.wallT = T.wallGrace; this.wallCol = col; }
        }
      }
      if (!any) break;
    }
    if (haz) this.hurt(haz.pos, haz);
  }

  // Five downward rays: the centre gives smooth height on curves, the ring forgives ledges.
  probeGround(dt) {
    const up = this.up, vy = this.vel.dot(up), start = T.step + 0.17;
    const reach = this.grounded ? 0.34 : 0.02;
    b.copy(up).negate();
    a.crossVectors(up, this.facing).normalize();
    let ok = false, best = 1e9;
    for (let i = 0; i < 5; i++) {
      const o = V0.copy(this.pos).addScaledVector(up, start);
      if (i === 1) o.addScaledVector(this.facing, -T.ringR); else if (i === 2) o.addScaledVector(this.facing, T.ringR);
      else if (i === 3) o.addScaledVector(a, T.ringR); else if (i === 4) o.addScaledVector(a, -T.ringR);
      if (this.world.cast(o, D0.copy(b), 6, this.near, hit, 0, notGhost) && hit.d > -0.02) {
        if (i === 0) this.groundDist = Math.max(0, hit.t - start);
        if (hit.t <= start + reach && hit.t > 0.12 && hit.n.dot(up) > T.walkable && hit.t < best) {
          best = hit.t; ok = true; hit2.c = hit.c; hit2.n.copy(hit.n); hit2.p.copy(hit.p);
          if (i === 0) break;
        }
      } else if (i === 0) this.groundDist = 99;
    }
    this.teeter = false;
    if (this.grounded) {
      if (!ok) return this.leaveGround();
      this.snap(start - best); this.ground = hit2.c; this.groundN.copy(hit2.n); this.airT = 0;
      if (hit2.c.surf.hazard) this.hurt(hit2.p, hit2.c);
      return;
    }
    if (!ok) return;
    let rel = vy;
    if (hit2.c.moving) rel -= hit2.c.pointVel(this.pos, dt, a).dot(up);
    if (rel > 0.3) return;
    this.snap(start - best, true); this.land(hit2, -vy);
  }
  snap(h, land) { this.pos.addScaledVector(this.up, h); if (Math.abs(h) > (land ? 0.1 : 0.045)) this.stepOff -= h; }

  land(h, speed) {
    const surf = h.c.surf, pound = this.state === 'pound', up = this.up;
    this.landV = speed;
    if (surf.hazard) return this.hurt(h.p, h.c);
    this.emit('touch', h.c);
    if (surf.bounce) {
      flatten(this.vel, up); this.ground = h.c; this.jumpWith('bounce', surf.bounce * (pound ? 1.3 : 1), false); this.floaty = true; this.emit('boing', h.c); return;
    }
    const kind = this.jumpKind;
    this.state = 'ground'; this.ground = h.c; this.groundN.copy(h.n); this.sinceLand = 0; this.gliding = false; this.wallSliding = false; this.wallT = 0; this.floaty = false;
    if (h.c.moving) { a.copy(h.c.pos).sub(h.c.pos0).divideScalar(1 / 120); flatten(a, up); this.vel.sub(a); }
    flatten(this.vel, up);
    if (!(kind === 1 || kind === 2)) this.jumpKind = 0;
    if (pound) { this.vel.set(0, 0, 0); this.poundLandT = T.poundWindow; this.stunT = 0.05; this.emit('pound', h.c); }
    else this.emit('land', speed);
  }

  tryMantle() {
    if (this.wallT < T.wallGrace - 0.02 || this.wallCol?.surf.nomantle) return;
    const up = this.up, vy = this.vel.dot(up);
    if (vy > 3.5 || -wishD.dot(this.wallN) < 0.35 || this.lockT > 0) return;
    const o = V0.copy(this.pos).addScaledVector(up, 1.8).addScaledVector(this.wallN, -(T.radius + 0.28));
    if (!this.world.cast(o, D0.copy(up).negate(), 1.4, this.near, hit, 0, notGhost)) return;
    const h = 1.8 - hit.t;
    if (hit.t < 0.03 || h < 0.36 || hit.n.dot(up) < 0.8 || hit.c.surf.hazard || hit.c.surf.bounce) return;
    // headroom
    a.copy(hit.p).addScaledVector(up, T.height * 0.62);
    for (const col of this.near) if (!col.surf.ghost && col.dist(a, n) < T.radius * 0.8) return;
    this.mant = { t: 0, from: this.pos.clone(), to: hit.p.clone(), col: hit.c, h };
    this.facing.copy(this.wallN).negate(); flatten(this.facing, up).normalize();
    this.state = 'mantle'; this.vel.set(0, 0, 0); this.gliding = false; this.emit('mantle');
  }
  stepMantle(dt) {
    const m = this.mant; m.t += dt / (0.16 + m.h * 0.1);
    if (m.col.moving) { m.col.carry(m.from); m.col.carry(m.to); }
    const k = Math.min(1, m.t), ky = 1 - (1 - Math.min(1, k * 1.45)) ** 2, kx = Math.max(0, (k - 0.35) / 0.65) ** 1.4;
    a.copy(m.to).sub(m.from); const h = a.dot(this.up); a.addScaledVector(this.up, -h);
    this.pos.copy(m.from).addScaledVector(this.up, h * ky).addScaledVector(a, kx);
    this.updateGravity(dt); rotateToward(this.bodyUp, this.up, T.uprightRate * dt);
    if (k >= 1) { this.state = 'ground'; this.ground = m.col; this.sinceLand = 0; this.jumpKind = 0; this.vel.copy(this.facing).multiplyScalar(3); this.carryVel.set(0, 0, 0); this.wallT = 0; }
  }

  startLaunch(curve, dur, end) { this.launch = { curve, dur, t: 0, end }; this.state = 'launch'; this.ground = null; this.gliding = false; this.skidT = 0; this.crouching = false; this.spinT = 0; this.vel.set(0, 0, 0); this.emit('launch'); }
  stepLaunch(dt) {
    const l = this.launch; l.t = Math.min(1, l.t + dt / l.dur);
    const k = l.t * l.t * (3 - 2 * l.t) * 0.6 + l.t * 0.4;
    a.copy(this.pos); l.curve.getPoint(k, this.pos);
    this.vel.copy(this.pos).sub(a).divideScalar(dt);
    const f = this.grav.at(this.pos, b, this.field);
    if (f && l.t > 0.55) { this.up.copy(b); this.field = f; } else if (l.end && l.t > 0.4) this.up.copy(l.end);
    rotateToward(this.bodyUp, this.up, 3.2 * dt, this.facing);
    c.copy(this.vel); flatten(c, this.up); if (c.lengthSq() > 0.5) { c.normalize(); rotateToward(this.facing, dir.copy(c), 6 * dt); } flatten(this.facing, this.up).normalize();
    if (l.t >= 1) { this.launch = null; this.startAir(); this.jumpKind = 0; this.vel.clampLength(0, 9); this.field = f || this.field; this.emit('launchend'); }
  }

  hurt(from, src) {
    if (this.invT > 0 || this.state === 'dead' || this.state === 'launch') return false;
    this.hp--; this.invT = 1.6; this.emit('hurt', src);
    if (this.hp <= 0) { this.die('hp'); return true; }
    a.copy(this.pos).sub(from); flatten(a, this.up); if (a.lengthSq() < 0.01) a.copy(this.facing).negate(); a.normalize();
    this.vel.copy(a).multiplyScalar(5.5).addScaledVector(this.up, 9.5); this.facing.copy(a).negate();
    this.startAir(); this.jumpKind = 'hurt'; this.cut = false; this.stunT = 0.42; return true;
  }
  bounceOff(v = 11.5) { this.carryVel.set(0, 0, 0); this.jumpWith('bounce', v, false); this.floaty = true; } // from enemies' heads and friends
  die(why) { if (this.state === 'dead') return; this.state = 'dead'; this.deadT = 1.25; this.hp = 0; this.vel.set(0, 0, 0); this.emit('die', why); }
}
const V0 = V(), D0 = V();
const notGhost = col => !col.surf.ghost;
