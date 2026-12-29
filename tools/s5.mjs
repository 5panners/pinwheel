import { view } from './s3.mjs';
export default async ({ page, open, shot, sim }) => {
    await open('candy'); await page.evaluate(() => { __game.begin(2); document.getElementById('banner').style.display = 'none'; }); await sim(1); await sim(.6, { my: 1, mx: .5 }); await sim(.4, { my: 1, held: { jump: true } }, 1); await shot('coop');
    await page.evaluate(() => { const g = __game; g.opts.split = 'h'; g.layout(); }); await shot('coop_h');
    await page.evaluate(() => { const g = __game, p = g.players[0], f = g.level.ents.find(e => e.isFlower); f.awake = true; f.grow = 1; g.setPlayers(1); p.spawn(f.pos.clone(), f.up, f.place.fwd); g.cams[0].snap(p); }); await sim(.5); await shot('flower'); await sim(.2, { held: { spin: true } }); await sim(.5); await shot('launch');
    await page.evaluate(() => { document.getElementById('hud').style.display = ''; __game.freecam = null; __game.state = 'title'; __game.load('hub'); __game.ui.title(); }); await shot('title');
};
