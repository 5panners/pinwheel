import test from 'node:test'; import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import { Collider, CollisionWorld, GravityWorld, Field, newHit } from '../js/sdf.js';
import { Player, TUNE } from '../js/player.js';
const v = (x, y, z) => new Vector3(x, y, z), DT = 1 / 120;
const rep = {};
function rig(build) {
  const w = new CollisionWorld(), g = new GravityWorld(); build(w, g);
  const p = new Player(w, g);
  const sim = (sec, f = {}) => { const n = Math.round(sec / DT); for (let i = 0; i < n; i++) { w.tick(DT); const o = typeof f === 'function' ? f(i, i * DT) : f; p.step(DT, { move: v(0, 0, 0), ...o, ...(i ? { ...(typeof f === 'function' ? {} : { jumpP: false, spinP: false, crouchP: false }) } : {}) }); } };
  return { w, g, p, sim };
}
const flat = (w, g) => { w.add(new Collider('box', { x: 200, y: 1, z: 200 }, v(0, -1, 0))); g.add(new Field({ kind: 'flat', size: v(500, 500, 500) })); };
const stand = r => { r.p.spawn(v(0, 0.3, 0), v(0, 1, 0), v(0, 0, 1)); r.sim(0.5); assert.ok(r.p.grounded); };
function apex(r, hold, height) { let m = 0, t = 0; for (let i = 0; i < 240; i++) { r.w.tick(DT); r.p.step(DT, { move: v(0, 0, 0), jump: i * DT < hold, jumpP: i === 0 }); const h = height(r.p.pos); if (h > m) { m = h; t = i * DT; } if (i > 10 && r.p.grounded) break; } return [m, t]; }

test('acceleration, braking and top speed', () => {
  const r = rig(flat); stand(r); let t95 = 0, i = 0;
  while (r.p.vel.length() < TUNE.run * 0.95 && i < 500) { r.sim(DT, { move: v(1, 0, 0) }); i++; } t95 = i * DT;
  r.sim(0.5, { move: v(1, 0, 0) }); assert.ok(Math.abs(r.p.vel.length() - TUNE.run) < 0.01);
  i = 0; const x0 = r.p.pos.x; while (r.p.vel.length() > 0.01 && i < 500) { r.sim(DT); i++; }
  console.log(`  to run ${t95.toFixed(2)}s, stop ${(i * DT).toFixed(2)}s in ${(r.p.pos.x - x0).toFixed(2)}m`);
  assert.ok(t95 < 0.3 && i * DT < 0.3);
  r.sim(1, { move: v(0.4, 0, 0) }); assert.ok(Math.abs(r.p.vel.length() - 0.4 * TUNE.run) < 0.05, 'analog speed');
});
test('variable jump height', () => {
  const r = rig(flat); stand(r); const [lo] = apex(r, 0.02, p => p.y); r.sim(0.6); const [hi, t] = apex(r, 1, p => p.y);
  console.log(`  tap ${lo.toFixed(2)}m, held ${hi.toFixed(2)}m, apex ${t.toFixed(2)}s`); assert.ok(hi > lo * 1.8 && hi > 2.2 && hi < 3);
});
test('same jump on sphere, cube, donut, and spinning ground', () => {
  const r0 = rig(flat); stand(r0); const [ref] = apex(r0, 1, p => p.y);
  const cases = {
    sphere3: [(w, g) => { w.add(new Collider('sphere', { r: 3 })); g.add(new Field({ kind: 'point', r: 3, range: 30 })); }, v(0, 3.2, 0), v(0, 1, 0), p => p.length() - 3],
    sphere20side: [(w, g) => { w.add(new Collider('sphere', { r: 20 })); g.add(new Field({ kind: 'point', r: 20, range: 60 })); }, v(-20.2, 0, 0), v(-1, 0, 0), p => p.length() - 20],
    cube: [(w, g) => { w.add(new Collider('box', { x: 5, y: 5, z: 5, rd: 1 })); g.add(new Field({ kind: 'box', size: v(4, 4, 4), r: 1, range: 20 })); }, v(0, -5.2, 0), v(0, -1, 0), p => -p.y - 5],
    donut: [(w, g) => { w.add(new Collider('torus', { R: 10, r: 3 })); g.add(new Field({ kind: 'torus', R: 10, r: 3, range: 20 })); }, v(7 - .2, 0, 0), v(-1, 0, 0), p => Math.hypot(Math.hypot(p.x, p.z) - 10, p.y) - 3],
  };
  for (const [k, [b, s, u, h]] of Object.entries(cases)) { const r = rig(b); r.p.spawn(s, u, v(0, 0, 1)); r.sim(0.5); assert.ok(r.p.grounded, k); const [m] = apex(r, 1, h); console.log(`  ${k} ${m.toFixed(2)} vs ${ref.toFixed(2)}`); assert.ok(Math.abs(m / ref - 1) < 0.06, k); }
});
test('laps of a small planet stay grounded at constant speed', () => {
  const r = rig((w, g) => { w.add(new Collider('planet', { r: 6, amp: 0.3, f: (x, y, z) => 0.15 * Math.sin(5 * x) * Math.cos(4 * z) })); g.add(new Field({ kind: 'point', r: 6, range: 30 })); });
  r.p.spawn(v(0, 6.5, 0), v(0, 1, 0), v(0, 0, 1)); r.sim(0.6); let air = 0;
  for (let i = 0; i < 1500; i++) { r.w.tick(DT); r.p.step(DT, { move: r.p.facing.clone() }); if (!r.p.grounded) air++; if (i > 60) assert.ok(Math.abs(r.p.vel.length() - TUNE.run) < 0.2); }
  assert.equal(air, 0);
});
test('coyote time and jump buffer', () => {
  const b = (w, g) => { w.add(new Collider('box', { x: 3, y: 1, z: 3 }, v(0, -1, 0))); w.add(new Collider('box', { x: 100, y: 1, z: 100 }, v(0, -9, 0))); g.add(new Field({ kind: 'flat', size: v(99, 99, 99) })); };
  for (const [late, ok] of [[0.07, true], [0.2, false]]) {
    const r = rig(b); stand(r); let i = 0; while (r.p.grounded && i++ < 400) r.sim(DT, { move: v(1, 0, 0) }); r.sim(late, { move: v(1, 0, 0) }); r.sim(DT, { move: v(1, 0, 0), jumpP: true, jump: true });
    assert.equal(r.p.vel.y > 5, ok, 'late ' + late);
  }
  const r = rig(b); stand(r); apexUntilNear(r); r.sim(0.3, i => ({ jump: true, jumpP: i === 0 })); assert.ok(r.p.vel.y > 0 || r.p.pos.y > 0.5, 'buffered');
});
function apexUntilNear(r) { r.sim(DT, { jumpP: true, jump: true }); let i = 0; while (!(r.p.vel.y < 0 && r.p.pos.y < 0.8) && i++ < 400) r.sim(DT, { jump: false }); }
test('no tunnelling at pound speed through a thin floor', () => {
  const r = rig((w, g) => { w.add(new Collider('box', { x: 5, y: 0.05, z: 5 }, v(0, 0, 0))); g.add(new Field({ kind: 'flat', size: v(500, 500, 500) })); });
  for (let k = 0; k < 40; k++) { r.p.spawn(v(0, 20 + k * 0.013, 0), v(0, 1, 0), v(0, 0, 1)); r.sim(0.1); r.sim(DT, { crouchP: true, crouch: true }); r.sim(1.4); assert.ok(r.p.grounded && Math.abs(r.p.pos.y - 0.05) < 0.01, 'y ' + r.p.pos.y); }
});
test('riding a moving, rotating platform has no drift', () => {
  const r = rig((w, g) => {
    const c = new Collider('box', { x: 4, y: 0.5, z: 4 }, v(0, 0, 0)); c.motion = (c, t) => { c.pos.set(Math.sin(t) * 6, Math.sin(t * 1.7) * 3, Math.cos(t * .6) * 5); c.quat.setFromAxisAngle(v(0, 1, 0), t * 1.2); }; w.add(c); g.add(new Field({ kind: 'flat', size: v(500, 500, 500) }));
  });
  r.w.tick(DT); const c = r.w.cols[0]; r.p.spawn(c.pos.clone().add(v(2, 0.52, 1)), v(0, 1, 0), v(0, 0, 1)); r.sim(0.3);
  const l0 = r.p.pos.clone().sub(c.pos).applyQuaternion(c.inv); r.sim(10); const l1 = r.p.pos.clone().sub(c.pos).applyQuaternion(c.inv);
  console.log('  drift over 10s', l0.distanceTo(l1).toExponential(1)); assert.ok(r.p.grounded && l0.distanceTo(l1) < 0.01);
});
test('steps, walls, wall jump, mantle', () => {
  const r = rig((w, g) => { flat(w, g); w.add(new Collider('box', { x: 2, y: 0.15, z: 5 }, v(5, 0.15, 0))); w.add(new Collider('box', { x: 2, y: 0.95, z: 5 }, v(-6, 0.95, 0))); w.add(new Collider('box', { x: 1, y: 10, z: 5 }, v(12, 10, 0))); });
  stand(r); r.sim(0.6, { move: v(1, 0, 0) }); assert.ok(Math.abs(r.p.pos.y - 0.3) < 0.01, 'step up ' + r.p.pos.y);
  r.sim(2, { move: v(1, 0, 0) }); assert.ok(Math.abs(r.p.pos.x - 10.62) < 0.02, 'wall ' + r.p.pos.x);
  r.sim(0.45, i => ({ move: v(1, 0, 0), jump: true, jumpP: i === 0 })); assert.ok(r.p.wallT > 0, 'touching wall'); r.sim(0.1, { move: v(1, 0, 0) });
  r.sim(0.1, i => ({ move: v(0, 0, 0), jump: true, jumpP: i === 0 })); assert.ok(r.p.vel.x < -5 && r.p.vel.y > 5, 'wall jump');
  let top = 0, seen = false; r.p.spawn(v(-3, 0.1, 9), v(0, 1, 0), v(-1, 0, 0)); r.w.add(new Collider('box', { x: 2, y: 1.6, z: 2 }, v(-6, 1.6, 9))); r.sim(0.1);
  for (let i = 0; i < 130; i++) { r.w.tick(DT); r.p.step(DT, { move: v(-1, 0, 0), jump: i < 60, jumpP: i === 0 }); top = Math.max(top, r.p.pos.y); seen ||= r.p.state === 'mantle'; }
  assert.ok(seen && Math.abs(top - 3.2) < 0.01, 'mantle 3.2m wall: ' + top);
});
test('move set heights and distances', () => {
  const run = v(0, 0, 1), out = {};
  const go = (name, f) => { const r = rig(flat); stand(r); let y = 0, z0 = null, z1 = 0; for (let i = 0; i < 500; i++) { r.w.tick(DT); const o = f(i, r); r.p.step(DT, { move: v(0, 0, 0), ...o }); if (!r.p.grounded) { if (z0 === null) z0 = r.p.pos.z; y = Math.max(y, r.p.pos.y); z1 = r.p.pos.z; } } out[name] = `${y.toFixed(1)}m high, ${(z1 - z0).toFixed(1)}m far`; return y; };
  go('run jump', i => ({ move: run, jump: i > 60, jumpP: i === 60 }));
  go('long jump', i => ({ move: run, crouch: i > 58 && i < 70, crouchP: i === 58, jump: i > 60, jumpP: i === 60 }));
  go('backflip', i => ({ crouch: i < 70, jump: i > 60, jumpP: i === 60 }));
  go('jump+spin', (i, r) => ({ move: run, jump: i > 60, jumpP: i === 60, spinP: i === 115 }));
  go('jump+spin+glide', (i, r) => ({ move: run, jump: (i > 60 && i < 110) || i >= 135, jumpP: i === 60 || i === 135, spinP: i === 115 }));
  console.log(' ', out);
});
