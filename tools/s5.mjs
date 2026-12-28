import { view } from './s3.mjs';
export default async ({ page, open, shot, sim }) => {
  if (process.env.P === 'boss') {
    await open('space'); await page.evaluate(() => { const g = __game; g.begin(1); document.getElementById('banner').style.display = 'none'; const b = g.level.ents.find(e => e.isBoss), k = g.level.checkpoints.at(-1).place; g.players[0].spawn(k.pos, k.up, k.fwd); g.players[0].facing.copy(b.pos).sub(k.pos); g.cams[0].snap(g.players[0]); });
    await sim(.5); await page.evaluate(() => { const g = __game, p = g.players[0], b = g.level.ents.find(e => e.isBoss); p.facing.copy(b.pos).sub(p.pos).normalize(); p.facing.addScaledVector(p.up, -p.facing.dot(p.up)).normalize(); g.cams[0].snap(p); }); await sim(.4); await shot('boss1');
    const r = await page.evaluate(() => { // scripted fight: wait for the dizzy phase, land on the crown
      const g = __game, p = g.players[0], b = g.level.ents.find(e => e.isBoss), log = []; let last = 3; for (let i = 0; i < 60 * 120 && !b.dead; i++) { p.hp = 5; if (b.state === 'dizzy' && b.t < 3 && !p.dropped) { p.dropped = 1; p.spawn(b.pos.clone().addScaledVector(b.up, 8), b.up, b.f); } if (b.state !== 'dizzy') p.dropped = 0; g.advance(1 / 60); if (b.hp !== last) { last = b.hp; log.push(`${(i / 60).toFixed(0)}s hp ${b.hp}`); } } const s = g.level.ents.find(e => e.isStar); p.spawn(s.pos.clone(), s.up, p.facing); g.advance(1 / 60); return log.join(', ') + ' dead ' + b.dead + ' star ' + JSON.stringify(g.save.stars); }); console.log(r); await sim(2.2); await shot('star');
  } else {
    await open('candy'); await page.evaluate(() => { __game.begin(2); document.getElementById('banner').style.display = 'none'; }); await sim(1); await sim(.6, { my: 1, mx: .5 }); await sim(.4, { my: 1, held: { jump: true } }, 1); await shot('coop');
    await page.evaluate(() => { const g = __game; g.opts.split = 'h'; g.layout(); }); await shot('coop_h');
    await page.evaluate(() => { const g = __game, p = g.players[0], f = g.level.ents.find(e => e.isFlower); f.awake = true; f.grow = 1; g.setPlayers(1); p.spawn(f.pos.clone(), f.up, f.place.fwd); g.cams[0].snap(p); }); await sim(.5); await shot('flower'); await sim(.2, { held: { spin: true } }); await sim(.5); await shot('launch');
    await page.evaluate(() => { document.getElementById('hud').style.display = ''; __game.freecam = null; __game.state = 'title'; __game.load('hub'); __game.ui.title(); }); await shot('title');
  }
};
