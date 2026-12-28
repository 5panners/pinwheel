// Headless screenshots: node tools/shot.mjs script.mjs   (script exports default async ({page, shot, sim}) => ...)
import { createRequire } from 'node:module'; import path from 'node:path'; import { serve } from './serve.mjs';
const require = createRequire('/'), { chromium } = require('playwright'); const port = 8200 + Math.floor(Math.random() * 700), srv = await serve(port), W = +process.env.W || 1280, H = +process.env.H || 720;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await b.newPage({ viewport: { width: W, height: H } });
page.port = port; const errs = []; page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) errs.push(m.text().slice(0, 1500)); }); page.on('pageerror', e => errs.push(e.stack));
const open = async (w = 'hub', q = '') => { await page.goto(`http://localhost:${port}/?shot&dpr=1&w=${w}${q}`); try { await page.waitForFunction('window.__ready', null, { timeout: 90000 }); } catch { console.log('NOT READY', errs.join('\n')); throw new Error('boot'); } };
const shot = async name => { await page.evaluate(() => { const g = window.__game; g.view(0.0001); g.draw(0.016); }); await page.screenshot({ path: path.join('shots', name + '.png'), timeout: 120000 }); };
// sim(seconds, {mx,my,held,...}, player): run the simulation without drawing
const sim = (s, v = {}, i = 0) => page.evaluate(([s, v, i]) => { const g = window.__game; g.input.virtual[i] = v; for (let t = 0; t < s; t += 1 / 60) g.advance(1 / 60); g.input.virtual[i] = null; }, [s, v, i]);
try { await (await import(path.resolve(process.argv[2]))).default({ page, open, shot, sim }); } catch (e) { console.log('FAIL', e.message); } if (errs.length) console.log([...new Set(errs)].slice(0, 6).join('\n---\n')); await b.close(); srv.close();
