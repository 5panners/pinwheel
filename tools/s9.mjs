// Boss portraits: P=nature,candy,...  A second shot is taken during the opening.
export default async ({ page, open, shot, sim }) => {
  for (const w of (process.env.P || 'nature,candy,egypt,ice,rome,mech,scifi,space').split(',')) {
    await open(w); await page.evaluate(() => { const g = __game; g.begin(1); document.getElementById('banner').style.display = 'none'; const b = g.level.boss, k = g.level.arena.land, p = g.players[0]; p.spawn(k.pos, k.up, k.fwd); g.players[0].hurt = () => false; window.aim = () => { p.facing.copy(b.pos).sub(p.pos); p.facing.addScaledVector(p.up, -p.facing.dot(p.up)).normalize(); g.cams[0].snap(p); }; aim(); });
    await sim(3); await page.evaluate(() => aim()); await sim(.3); await shot('boss_' + w);
    const t = await page.evaluate(() => { const g = __game, b = g.level.boss, p = g.players[0]; let t = 0; for (; t < 60 && !b.vul; t += 1 / 60) { for (const f of b.fists || []) if (f.stuck && !f.broke) f.hit('stomp', null, p); for (const r of b.rel || []) if (r.on) r.hit('spin'); if (b.pil && !b.charging) { const q = b.pil.find(k => k.up0); if (q) { const o = q.pos.clone().sub(b.center).setLength(2); p.spawn(q.pos.clone().add(o), b.up, b.f); } } g.advance(1 / 60); } aim(); return t; }); await sim(.7); await page.evaluate(() => aim()); await sim(.2); await shot('boss_' + w + '_open'); console.log(w, 'opening after', t.toFixed(1));
  }
};
