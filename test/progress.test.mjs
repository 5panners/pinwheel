// Unlock order, the difficulty curve, and proof that every boss can be beaten with the moves the player has.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Vector3 } from 'three';
import { GATES, isOpen } from '../js/worlds/hub.js'; import { WORLDS } from '../js/worlds/index.js'; import { TIER } from '../js/bosses.js';
import { Level } from '../js/level.js'; import { Player } from '../js/player.js'; import { Motes } from '../js/entities.js';
test('only the first world starts open, and each star opens the next', () => { const s = {}; GATES.forEach(([id], i) => { assert.deepEqual(GATES.map(g => isOpen(g[0], s)), GATES.map((_, k) => k <= i)); s[id] = 1; }); });
test('worlds and bosses get harder in gate order', () => { GATES.forEach(([id], i) => assert.equal(WORLDS[id].tier, i + 1)); for (let i = 2; i < TIER.length; i++) { const a = TIER[i - 1], b = TIER[i]; assert.ok(b.hp >= a.hp && b.tell < a.tell && b.open < a.open && b.rest < a.rest && b.wave > a.wave && b.orb > a.orb, 'tier ' + i); } });
for (const [id] of GATES) test(`${id} boss can be beaten`, () => {
  const D = 1 / 120, game = { players: [], save: { stars: {}, petals: {} }, gotMote() { }, gotShard() { }, onWake() { }, fx: null, beat: 0, onBossDead() { this.beat++; } }, L = new Level(WORLDS[id], game); game.level = L; L.motes = L.add(new Motes()); WORLDS[id].build(L);
  const p = new Player(L.world, L.grav); game.players.push(p); const a = L.arena.land, b = L.boss, log = []; p.spawn(a.pos.clone().addScaledVector(a.up, .3), a.up, a.fwd); let hp = b.hp, t = 0, cool = 0, hurt = 0, inv = 0; const h0 = p.hurt.bind(p);
  // hurt is counted, not applied; the bot stands its ground, then uses the opening with a real falling stomp
  p.hurt = () => { if (inv <= 0) { hurt++; inv = 1.5; } return false; };
  const drop = (pos, up, h) => { p.spawn(pos.clone().addScaledVector(up, h), up, b.f); p.vel.copy(up).multiplyScalar(-4); cool = 1; };
  for (; t < 400 && !b.dead; t += D) {
    cool -= D; inv -= D; p.invT = 0; const up = b.up;
    if (cool <= 0) { if (b.vul && b.hp > 0) drop(b.pos, up, 6.2); else if (b.fists) { const f = b.fists.find(f => f.stuck && !f.broke); if (f) drop(f.pos, up, 3); } else if (b.rel) { const r = b.rel.find(r => r.on); if (r && t % 3 < D) r.hit('spin'); } else if (b.pil && !b.charging) { const q = b.pil.filter(k => k.up0).sort((x, y) => x.pos.distanceTo(b.pos) - y.pos.distanceTo(b.pos))[0]; if (q) { const o = q.pos.clone().sub(b.center).setLength(1.9); p.spawn(q.pos.clone().add(o), up, b.f); cool = .5; } } }
    L.tick(D); p.step(D, { move: new Vector3() }); p.events.length = 0; if (p.state === 'dead') p.spawn(a.pos, a.up, a.fwd); if (b.hp !== hp) { hp = b.hp; log.push(t.toFixed(0) + 's'); }
  }
  console.log(`  ${id}: ${b.name}, ${b.maxHp} hits at ${log.join(' ')}; ${hurt} hits taken standing still`); assert.ok(b.dead, `hp left ${b.hp}`); assert.equal(game.beat, 1); assert.ok(!b.star.hidden, 'star revealed');
});
