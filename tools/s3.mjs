export const view = (page, pos, look, up = [0, 1, 0], fov = 55) => page.evaluate(([p, l, u, f]) => { const g = __game; g.freeUp = g.freeUp?.clone?.().set(...u) || g.players[0].up.clone().set(...u); g.freeFocus = g.freeUp.clone().set(...l); g.freecam = C => { C.position.set(...p); C.up.set(...u); C.lookAt(...l); C.fov = f; C.aspect = innerWidth / innerHeight; }; }, [pos, look, up, fov]);
export default async ({ page, open, shot, sim }) => {
  await open('nature'); await page.evaluate(() => { __game.begin(1); document.getElementById('banner').style.display = 'none'; }); await sim(1); await shot('n1'); await sim(1.3, { my: 1 }); await shot('n2');
  await view(page, [30, 26, -26], [2, 6, 4]); await shot('n3'); await view(page, [-20, 36, 66], [-46, 27, 34]); await shot('n4'); await view(page, [30, 40, 66], [40, 27, 34]); await shot('n5');
};
