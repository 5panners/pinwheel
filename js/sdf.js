// Collision world built from signed distance fields.
// Every solid is an exact primitive, so contact normals are smooth: no triangle seams to snag on.
import { Vector3, Quaternion } from 'three';

const _l = new Vector3(), _a = new Vector3(), _q = new Quaternion(), _n = new Vector3();
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// Each shape: (dims, local point, out normal) -> distance
const SHAPES = {
  sphere(d, p, n) {
    const l = p.length();
    if (l > 1e-9) n.copy(p).divideScalar(l); else n.set(0, 1, 0);
    return l - d.r;
  },
  box(d, p, n) {
    const rd = d.rd || 0;
    const qx = Math.abs(p.x) - (d.x - rd), qy = Math.abs(p.y) - (d.y - rd), qz = Math.abs(p.z) - (d.z - rd);
    const sx = p.x < 0 ? -1 : 1, sy = p.y < 0 ? -1 : 1, sz = p.z < 0 ? -1 : 1;
    if (qx <= 0 && qy <= 0 && qz <= 0) {
      if (qx > qy && qx > qz) { n.set(sx, 0, 0); return qx - rd; }
      if (qy > qz) { n.set(0, sy, 0); return qy - rd; }
      n.set(0, 0, sz); return qz - rd;
    }
    n.set(Math.max(qx, 0) * sx, Math.max(qy, 0) * sy, Math.max(qz, 0) * sz);
    const l = n.length(); n.divideScalar(l);
    return l - rd;
  },
  cyl(d, p, n) { // y axis, radius r, half height h, rounding rd
    const rd = d.rd || 0, rad = Math.hypot(p.x, p.z);
    const cx = rad > 1e-9 ? p.x / rad : 1, cz = rad > 1e-9 ? p.z / rad : 0;
    const qr = rad - (d.r - rd), qy = Math.abs(p.y) - (d.h - rd), sy = p.y < 0 ? -1 : 1;
    if (qr <= 0 && qy <= 0) {
      if (qr > qy) { n.set(cx, 0, cz); return qr - rd; }
      n.set(0, sy, 0); return qy - rd;
    }
    const a = Math.max(qr, 0), b = Math.max(qy, 0), l = Math.hypot(a, b);
    n.set(cx * a / l, sy * b / l, cz * a / l);
    return l - rd;
  },
  tube(d, p, n) { // hollow ring: inner radius ri, outer ro, half height h
    const rd = d.rd || 0, rad = Math.hypot(p.x, p.z), mid = (d.ri + d.ro) / 2, ht = (d.ro - d.ri) / 2;
    const cx = rad > 1e-9 ? p.x / rad : 1, cz = rad > 1e-9 ? p.z / rad : 0;
    const s = rad < mid ? -1 : 1, qr = Math.abs(rad - mid) - (ht - rd), qy = Math.abs(p.y) - (d.h - rd), sy = p.y < 0 ? -1 : 1;
    if (qr <= 0 && qy <= 0) {
      if (qr > qy) { n.set(cx * s, 0, cz * s); return qr - rd; }
      n.set(0, sy, 0); return qy - rd;
    }
    const a = Math.max(qr, 0), b = Math.max(qy, 0), l = Math.hypot(a, b);
    n.set(cx * s * a / l, sy * b / l, cz * s * a / l);
    return l - rd;
  },
  capsule(d, p, n) { // y axis, half segment h, radius r
    n.set(p.x, p.y - clamp(p.y, -d.h, d.h), p.z);
    const l = n.length();
    if (l > 1e-9) n.divideScalar(l); else n.set(1, 0, 0);
    return l - d.r;
  },
  torus(d, p, n) { // ring radius R in xz, tube radius r
    const rad = Math.hypot(p.x, p.z) || 1e-9, k = d.R / rad;
    n.set(p.x - p.x * k, p.y, p.z - p.z * k);
    const l = n.length();
    if (l > 1e-9) n.divideScalar(l); else n.set(0, 1, 0);
    return l - d.r;
  },
  planet(d, p, n) { // sphere with a smooth height function of direction
    const l = p.length() || 1e-9, x = p.x / l, y = p.y / l, z = p.z / l, e = 0.004;
    const h = d.f(x, y, z);
    // tangent gradient of the height field, by finite differences
    const gx = (d.f(x + e, y, z) - h) / e, gy = (d.f(x, y + e, z) - h) / e, gz = (d.f(x, y, z + e) - h) / e;
    const rd = gx * x + gy * y + gz * z;
    n.set(x - (gx - rd * x) / l, y - (gy - rd * y) / l, z - (gz - rd * z) / l);
    const nl = n.length(); n.divideScalar(nl);
    return (l - d.r - h) / nl;
  },
};
const BOUND = {
  sphere: d => d.r, box: d => Math.hypot(d.x, d.y, d.z), cyl: d => Math.hypot(d.r, d.h),
  tube: d => Math.hypot(d.ro, d.h), capsule: d => d.h + d.r, torus: d => d.R + d.r, planet: d => d.r + (d.amp || 1),
};

export class Collider {
  constructor(shape, dims, pos, quat, surf) {
    this.shape = shape; this.d = dims; this.fn = SHAPES[shape];
    this.pos = pos ? pos.clone() : new Vector3();
    this.quat = quat ? quat.clone() : new Quaternion();
    this.inv = this.quat.clone().invert();
    this.pos0 = this.pos.clone(); this.quat0 = this.quat.clone(); // pose one tick ago
    this.dq = new Quaternion(); this.moving = false; this.enabled = true;
    this.surf = surf || {}; this.bound = BOUND[shape](dims);
    this.motion = null; this.mesh = null;
  }
  dist(p, out) {
    _l.copy(p).sub(this.pos).applyQuaternion(this.inv);
    const d = this.fn(this.d, _l, out);
    out.applyQuaternion(this.quat);
    return d;
  }
  // Advance to a new pose, remembering the old one so riders can be carried exactly.
  tick(t, dt) {
    if (!this.motion) return;
    this.pos0.copy(this.pos); this.quat0.copy(this.quat);
    this.motion(this, t, dt);
    this.inv.copy(this.quat).invert();
    this.dq.copy(this.quat).multiply(_q.copy(this.quat0).invert());
    this.moving = true;
  }
  carry(p) { // move a world point with the last tick's motion
    return p.sub(this.pos0).applyQuaternion(this.dq).add(this.pos);
  }
  pointVel(p, dt, out) {
    if (!this.moving) return out.set(0, 0, 0);
    // previous location of the material point now at p
    out.copy(p).sub(this.pos).applyQuaternion(_q.copy(this.dq).invert()).add(this.pos0);
    return out.sub(p).multiplyScalar(-1 / dt);
  }
}

export class CollisionWorld {
  constructor() { this.cols = []; this.dyn = []; this.t = 0; }
  add(c) { this.cols.push(c); if (c.motion) this.dyn.push(c); return c; }
  remove(c) {
    c.enabled = false;
    let i = this.cols.indexOf(c); if (i >= 0) this.cols.splice(i, 1);
    i = this.dyn.indexOf(c); if (i >= 0) this.dyn.splice(i, 1);
  }
  tick(dt) { this.t += dt; for (const c of this.dyn) c.tick(this.t, dt); }
  near(p, r, out) {
    out.length = 0;
    for (const c of this.cols) if (c.enabled) {
      const R = c.bound + r;
      if (c.pos.distanceToSquared(p) < R * R) out.push(c);
    }
    return out;
  }
  // Sphere trace. rad > 0 gives a swept-sphere cast. Returns true and fills hit.
  cast(o, dir, max, list, hit, rad = 0, filter) {
    let t = 0;
    for (let i = 0; i < 64; i++) {
      _a.copy(dir).multiplyScalar(t).add(o);
      let m = 1e9, mc = null;
      for (const c of list) {
        if (!c.enabled || (filter && !filter(c))) continue;
        const bd = c.pos.distanceTo(_a) - c.bound - rad; // cheap lower bound
        if (bd > m) continue;
        const d = c.dist(_a, _n) - rad;
        if (d < m) { m = d; mc = c; hit.n.copy(_n); }
      }
      if (m < 0.0015) { hit.t = t; hit.c = mc; hit.p.copy(_a); hit.d = m; return true; }
      t += m;
      if (t > max) return false;
    }
    return false;
  }
}
export const newHit = () => ({ t: 0, c: null, p: new Vector3(), n: new Vector3(), d: 0 });

// ---------------------------------------------------------------- gravity
// A field answers: does it cover p, and which way is up there?
export class Field {
  constructor(o) { Object.assign(this, { pri: 0, range: 20, g: 1 }, o); this.pos ||= new Vector3(); this.quat ||= new Quaternion(); }
  // distance outside the field's surface, for choosing the nearest one. Infinity = not covered.
  up(p, out) {
    const src = this.col || this;
    out.copy(p).sub(src.pos);
    if (this.kind === 'point') {
      const l = out.length() || 1e-6; out.divideScalar(l);
      return l < this.range ? l - (this.r || 0) : Infinity;
    }
    _q.copy(src.quat).invert(); out.applyQuaternion(_q);
    let score = 0;
    if (this.kind === 'flat') { // box volume, constant up = local +y
      const s = this.size;
      if (Math.abs(out.x - (this.ox || 0)) > s.x || Math.abs(out.y - (this.oy || 0)) > s.y || Math.abs(out.z - (this.oz || 0)) > s.z) return Infinity;
      score = this.score ?? 0; out.set(0, 1, 0);
    } else if (this.kind === 'box') { // cube world: up is away from the nearest point of an inset box
      const s = this.size;
      const cx = clamp(out.x, -s.x, s.x), cy = clamp(out.y, -s.y, s.y), cz = clamp(out.z, -s.z, s.z);
      out.set(out.x - cx, out.y - cy, out.z - cz);
      const l = out.length(); if (l > this.range) return Infinity;
      if (l < 1e-5) out.set(0, 1, 0); else out.divideScalar(l);
      score = l - (this.r || 0);
    } else if (this.kind === 'torus') {
      const rad = Math.hypot(out.x, out.z) || 1e-6, k = this.R / rad;
      out.set(out.x - out.x * k, out.y, out.z - out.z * k);
      const l = out.length() || 1e-6; if (l > this.range) return Infinity;
      out.divideScalar(l); score = l - (this.r || 0);
    } else if (this.kind === 'capsule') {
      out.y -= clamp(out.y, -this.h, this.h);
      const l = out.length() || 1e-6; if (l > this.range) return Infinity;
      out.divideScalar(l); score = l - (this.r || 0);
    } else if (this.kind === 'inside') { // stand on the inner wall of a tube
      if (Math.abs(out.y) > this.h) return Infinity;
      out.y = 0; const l = out.length() || 1e-6; if (l > this.r) return Infinity;
      out.divideScalar(-l); score = this.r - l;
    }
    out.applyQuaternion(src.quat);
    return score;
  }
}
const _u = new Vector3();
export class GravityWorld {
  constructor() { this.fields = []; }
  add(f) { this.fields.push(f); return f; }
  // Highest priority wins, then nearest surface. The current field gets a small bonus so borders don't flicker.
  at(p, out, cur) {
    let best = null, bs = Infinity, bp = -1e9;
    for (const f of this.fields) {
      if (f.off || f.pri < bp) continue;
      let s = f.up(p, _u);
      if (s === Infinity) continue;
      if (f === cur) s -= 0.6;
      if (f.pri > bp || s < bs) { best = f; bs = s; bp = f.pri; out.copy(_u); }
    }
    return best;
  }
}
