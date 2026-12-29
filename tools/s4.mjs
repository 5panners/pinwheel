import { view } from './s3.mjs';
const O = { egypt: [26, 24, -26, 0, 4, 2], rome: [26, 24, -26, 0, 4, 2], nature: [26, 24, -26, 0, 4, 2], mech: [26, 22, -24, 2, 2, 2], ice: [26, 24, -26, 0, 3, 2], candy: [28, 24, -26, 0, 1, 2], scifi: [24, 22, -24, 0, 3, 2], space: [22, 26, -26, 6, 12, 4] };
export default async ({ page, open, shot, sim }) => {
  for (const w of (process.env.WL || Object.keys(O).join()).split(',')) { await open(w); await page.evaluate(() => { __game.begin(1); document.getElementById('banner').style.display = 'none'; }); await sim(1); await sim(.5, { my: 1 }); await shot(w + '_a'); const o = O[w]; await view(page, o.slice(0, 3), o.slice(3)); await shot(w + '_b'); }
};
