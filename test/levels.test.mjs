// Builds every world without a screen, then checks spawns, launches, pickups and platforming routes with the real controller.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Vector3 } from 'three';
import { Level } from '../js/level.js'; import { Player, flatten } from '../js/player.js'; import { Motes, Faller } from '../js/entities.js'; import { newHit } from '../js/sdf.js'; import { WORLDS } from '../js/worlds/index.js';
const DT = 1 / 120, V = () => new Vector3(), hit = newHit(), list = [];
function build(id) { const game = { players: [], save: { stars: {}, petals: {} }, motes: 0, gotMote() { }, gotShard() { }, onWake() { }, fx: null }; const L = new Level(WORLDS[id], game); game.level = L; L.motes = L.add(new Motes()); WORLDS[id].build(L); const p = new Player(L.world, L.grav); game.players.push(p); return { L, p, game }; }
const run = (L, p, sec, f = () => ({})) => { for (let i = 0; i < sec / DT; i++) { L.world.tick(DT); for (const e of L.ents) if (e instanceof Faller || e.cols) e.tick(DT); p.step(DT, { move: V(), ...f(i) }); p.events.length = 0; if (p.state === 'dead') return false; } return true; };
for (const id of Object.keys(WORLDS)) test(id, () => {
  const { L, p } = build(id), bad = [], hopsOk = [];
  p.invT = 1e9; p.spawn(L.spawn.pos.clone().addScaledVector(L.spawn.up, .5), L.spawn.up, L.spawn.fwd); run(L, p, 1); if (!p.grounded) bad.push('spawn not grounded');
  const nearest = (pos, up) => { L.world.near(pos, 6, list); const o = pos.clone().addScaledVector(up, .1); return L.world.cast(o, up.clone().negate(), 8, list, hit, 0, c => !c.surf.ghost && !c.surf.hazard) ? hit.t : 99; };
  let n = 0; for (const e of L.ents) if (e.isShard || e.isPetal || (e.isStar && id !== 'space')) { n++; const h = nearest(e.pos, e.up); if (h > 4.5 || h < .3) bad.push(`${e.constructor.name} ${e.group || e.id || ''} height ${h.toFixed(2)}`); L.world.near(e.pos, 2, list); for (const c of list) if (!c.motion && c.dist(e.pos, V()) < -.05) bad.push(`${e.constructor.name} ${e.group || e.id || ''} buried in ${c.shape}`); }
  for (const e of L.ents) if (e.isFlower && e.to) { p.spawn(e.pos.clone().addScaledVector(e.up, .5), e.up, e.place.fwd); run(L, p, .6); if (!p.grounded) bad.push('flower base not grounded ' + (e.need || '')); if (p.pos.distanceTo(e.pos) > 1.8) bad.push('flower blocked ' + (e.need || '') + p.pos.distanceTo(e.pos).toFixed(1)); p.invT = 1e9; p.startLaunch(e.curve(p.pos), 1.5, e.to.up); run(L, p, 5); if (!p.grounded || p.pos.distanceTo(e.to.pos) > 5) bad.push(`launch ${e.need || 'free'} lands ${p.pos.distanceTo(e.to.pos).toFixed(1)}m off, ${p.state}`); }
  // routes: try a few human strategies per hop; waits for movers, steers to where they are now, uses bouncers
  const at = (M, P, o) => (P.col === undefined ? o.copy(P.pos) : o.set(0, P.top, 0).applyQuaternion(M.world.cols[P.col].quat).add(M.world.cols[P.col].pos));
  for (const [wi, w] of L.ways.entries()) for (let i = 0; i + 1 < w.length; i++) {
    if (w[i].b) continue; const A = w[i], legs = [w[i + 1]]; if (legs[0].b) legs.push(w[i + 2]); let ok = false, best = 99, tries = 0; const d = V(), tp = V(), tries_ = [];
    for (const delay of [0.4, 1.1, 2.3, 3.4, 4.6, 6]) for (const m of ['jump', 'spin', 'glide']) for (const jumpAt of [.05, .15, .3, .45]) tries_.push([jumpAt, m, delay]);
    for (const [jumpAt, m, delay] of tries_) {
      const { L: M, p: q } = L.fresh || (L.fresh = build(id)); run(M, q, 4); at(M, A, tp); q.spawn(tp.addScaledVector(A.up, .25), A.up, A.fwd); q.invT = 1e9; tries++; let leg = 0, won = false, t = -delay, j = 0, glid = false;
      for (let k = 0; k < (delay + 4) / DT && !won; k++) {
        t += DT; M.world.tick(DT); for (const e of M.ents) if (e instanceof Faller || e.cols) e.tick(DT);
        const B = legs[leg]; at(M, B, tp); d.copy(tp).sub(q.pos); const h = -d.dot(q.up); flatten(d, q.up); const far = d.length(), o = { move: V() };
        if (t < 0) { at(M, A, tp); d.copy(tp).sub(q.pos); flatten(d, q.up); if (d.length() > .25) o.move.copy(d).setLength(.4); }
        else { if (far > .25) o.move.copy(d).setLength(Math.min(1, far * .7)); if (q.grounded && far < 1.9 && Math.abs(h) < 1 && !B.b && t > .1) { won = true; break; }
          if (t > jumpAt && q.grounded && !j) { j = 1; o.jumpP = true; } else if (j && q.grounded && q.sinceLand > .1) j = 0; o.jump = !!j; const vy = q.vel.dot(q.up); if (m !== 'jump' && !q.grounded && vy < -1 && q.airSpin && q.airT > .3) o.spinP = true; if (m === 'glide' && !q.airSpin && vy < 0) { o.jumpP = !glid; glid = true; o.jump = true; } }
        q.step(DT, o); if (q.events.some(e => e[0] === 'boing') && B.b) { leg = 1; } q.events.length = 0; if (q.state === 'dead') break; if (t > 0) best = Math.min(best, q.pos.distanceTo(tp));
      }
      if (won) { ok = true; break; }
    } if (!ok) bad.push(`route ${wi} hop ${i}->${i + 1} failed after ${tries} tries (closest ${best.toFixed(1)}m)`);
  }
  // planet to planet: stand at the closest point, jump (and spin) and let the other gravity catch you
  for (const [ai, bi] of (L.hops || []).map(h => h.map(c => L.world.cols.indexOf(c)))) { let ok = 0, tries = 0; const { L: M, p: q } = build(id); for (let k = 0; k < 14; k++) { run(M, q, .73); const A = M.world.cols[ai], B = M.world.cols[bi], u = B.pos.clone().sub(A.pos).normalize(); q.spawn(A.pos.clone().addScaledVector(u, A.R + .6), u, new Vector3(0, .1, 1)); q.invT = 1e9; run(M, q, .35); tries++; run(M, q, 2.6, i => ({ jumpP: !i, jump: true, spinP: i === 40 })); if (q.grounded && q.field.col === B) ok++; } if (!ok) bad.push(`no hop ${ai}->${bi}`); else hopsOk.push(`${ok}/${tries}`); }
  // the slide: steer lane to lane, jump the gaps
  if (L.lane) { const { L: M, p: q } = build(id); q.spawn(L.lane[0].pos.clone(), L.lane[0].up, L.lane[0].fwd); q.invT = 1e9; let i = 1, won = 0, top = 0; for (let k = 0; k < 40 / DT; k++) { M.world.tick(DT); const T = L.lane[i].pos.clone().sub(q.pos); flatten(T, q.up); if (T.length() < 1.2 || T.z < 0) { if (i === L.lane.length - 1) { won = q.grounded; if (won) break; } else i++; } const o = { move: T.clone().normalize() }; if (q.grounded) { const f = q.pos.clone().addScaledVector(q.up, .6).addScaledVector(q.vel, .09); M.world.near(f, 5, list); if (!M.world.cast(f, q.up.clone().negate(), 2.4, list, hit)) { o.jumpP = true; } } o.jump = true; q.step(DT, o); q.events.length = 0; top = Math.max(top, q.vel.length()); if (q.state === 'dead') break; } if (!won) bad.push(`slide failed at lane ${i} of ${L.lane.length - 1}`); console.log(`  slide top speed ${top.toFixed(1)} m/s`); }
  if (hopsOk.length) console.log('  planet hops', hopsOk.join(' '));
  console.log(`  ${id}: ${n} goals, ${L.world.cols.length} solids, ${L.ways.reduce((s, w) => s + w.length - 1, 0)} hops`); for (const b of bad) console.log('    FAIL ' + id + ': ' + b); assert.equal(bad.length, 0);
});
