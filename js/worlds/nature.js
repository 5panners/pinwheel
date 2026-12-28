import { V, E, range, shards, launch, arc, ringOf, foes, crates, backdrop, ringMat } from './common.js';
import { K, vec } from '../kit.js'; import { mat } from '../render.js'; import { Motion } from '../level.js';
const GRASS = mat({ color: '#5fae3f', roughness: .92, glsl: `float n=fbm(vP*.55),m=fbm(vP*2.6+7.);col=mix(${vec('#469a3c')},${vec('#a6d64e')},smoothstep(.2,.8,n+(m-.5)*.3));
float d=smoothstep(.60,.70,fbm(vP*.42+21.)+(m-.5)*.12);vec3 dirt=mix(${vec('#8a5a36')},${vec('#d6a468')},m);col=mix(col,dirt,d);col=mix(col,col*1.25,step(.78,noise(vP*7.))*(1.-d));bump=m*.10+noise(vP*11.)*.03-d*.06;` });
const TURF = mat({ color: '#6cba45', roughness: .92, glsl: `float n=fbm(vP*.8),m=noise(vP*4.);float edge=vP.y+(noise(vec3(vP.xz*1.7,2.))-.5)*.5;vec3 g=mix(${vec('#3d8f3a')},${vec('#a8dc52')},n*.7+m*.3);vec3 e=mix(${vec('#6e4630')},${vec('#b07a4b')},fbm(vP*vec3(1.4,4.,1.4)));float k=max(step(.5,nl.y),smoothstep(-.02,.06,edge-.12));col=mix(e,g,k);bump=m*.05+(1.-k)*noise(vP*vec3(3.,8.,3.))*.12;` });
const BARK = mat({ color: '#8d5f3f', roughness: .95, glsl: `float a=atan(vP.x,vP.z);float n=noise(vec3(a*7.,vP.y*.7,1.))*.7+noise(vec3(a*19.,vP.y*2.1,4.))*.3;col=mix(${vec('#4b3024')},${vec('#b98456')},n);float mo=smoothstep(.52,.7,fbm(vP*.6+3.)+nl.x*.12);col=mix(col,${vec('#6fae45')},mo);bump=n*.22*(1.-mo*.7);` });
const LEAF = mat({ color: '#7fd050', roughness: .5, side: 2, glsl: `float v=smoothstep(.03,.0,abs(fract((abs(vP.x)+vP.z)*1.1)-.5)-.02);col=mix(col*.75,${vec('#c4f06a')},smoothstep(-1.5,1.5,vP.z))*(1.+v*.25);bump=-v*.02;` });
export default {
  id: 'nature', name: 'Mossback Meadow', sub: 'Everything here grows, including the grudges', seed: 11,
  theme: { sky: { low: '#a9e2ff', high: '#1b62d2', neb1: '#fff0dc', neb2: '#5aa8ff', sunColor: '#fff0c0', nebula: .10, stars: 200, sun: [.5, .55, -.6], glsl: 'float cl=smoothstep(.52,.68,fbm(r*vec3(2.6,6.,2.6)+w*.7));c=mix(c,mix(vec3(.75,.85,1.),vec3(1.25,1.2,1.15),smoothstep(.5,.8,f)),cl*.85);' }, look: { bloom: .32, exposure: .95, sat: 1.14 }, env: .42, fog: ['#bfe0f0', .0032], sun: ['#fff0cf', 3.3], hemi: ['#cfeaff', '#7a8f4a', 1.0], rim: ['#fff3b0', .35], dust: '#e8d3a4' },
  music: { bpm: 104, root: 60, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 3, 4, 0, 5, 3, 1, 4], pad: 'triangle', lead: 'triangle', perc: .5 },
  build(L) {
    // 1. Home meadow
    const P = L.planet(13, { amp: .55, freq: 3, mat: GRASS, air: '#a8e4ff', airK: .55 }), on = (a, b, h, y) => L.on(P, a, b, h, y);
    const s = L.keep(L.start(on(70, 0, .3)), 3);
    const log = L.solid('capsule', { r: 3.6, h: 13 }, { pos: V(46, 26, 30), rot: [0, .5, 1.45], mat: BARK }); L.field({ kind: 'capsule', col: log, h: 13, r: 3.6, range: 12 });
    const m1 = L.planet(3.4, { pos: V(4, 40, 44), mat: GRASS, amp: .15, range: 9, air: '#a8e4ff', airK: .4 }), m2 = L.planet(2.6, { pos: V(4, 45, 52.4), mat: TURF, range: 8 }), m3 = L.planet(4.2, { pos: V(11, 47, 60), mat: GRASS, amp: .2, range: 11, air: '#a8e4ff', airK: .4 });
    shards(L, 'a', [on(20, 60), on(5, 170), on(-45, -60), on(-15, -130, 0), on(-70, 40)]); const f1 = on(-28, 100);
    const land1 = L.on(m1, 60, 180, .2); launch(L, f1, land1, { need: 'a' });
    const caps = L.scatter(P, 5, { r: 2.2, alt: -.1 }); L.inst(K.mushroom(), [], {}); caps.forEach((c, i) => { const g = L.model(K.mushroom(i % 2 ? '#e8435a' : '#7a6bf0'), c, 1.25); const k = L.solid('cyl', { r: 1.1, h: .42, rd: .35 }, { pos: c.pos.clone().addScaledVector(c.up, 1.05), quat: c.quat, mesh: false, surf: { bounce: 19 } }); L.add(new E.Pad(k, g)); ringOf(L, c.off(0, 4.2, 0), .8, 5); });
    crates(L, 'wood', [on(48, 40), on(45, 46), on(-10, 20), on(-14, 25), on(-55, 150)]);
    foes(L, 'acorn', [on(15, 85), on(0, 150), on(-40, -80), on(-20, -110), on(-62, 60)]); L.add(new E.Sign(on(62, 25, 0, 200), 'Collect five blue shards to wake the pinflower. {x} spins, {a} jumps.')); arc(L, P, 60, 60, -20, 60, 9); arc(L, P, 0, 180, -50, -60, 10); arc(L, P, 40, -40, 0, -120, 8);
    const isl = L.solid('cyl', { r: 1.7, h: .35, rd: .3 }, { pos: on(12, -20, 3.3).pos, quat: on(12, -20).quat, mat: TURF }); L.add(new E.Petal(L.place(isl.pos.clone().addScaledVector(on(12, -20).up, .35)), 'nature-0'));
    L.inst(K.tree(), L.scatter(P, 13, { r: 2.4, alt: -.1 }), { s: 1, sv: .2, col: { shape: 'capsule', d: { r: .34, h: 1.2 }, y: 1.3 } }); L.inst(K.tree('#e58a3c', '#ffd45a', 5), L.scatter(P, 4, { r: 2.4, alt: -.1 }), { s: .85, col: { shape: 'capsule', d: { r: .34, h: 1.2 }, y: 1.3 } });
    L.inst(K.rock('#a39b94', 3, '#7cba4e'), L.scatter(P, 12, { r: 1.4 }), { s: .75, sv: .5, col: { shape: 'sphere', d: { r: .8 }, y: -.05 } });
    const dirt = p => true; L.inst(K.grass(), L.scatter(P, 1500, { where: dirt }), { cast: false, sv: .4 }); for (const [c, m] of [['#ff6fa8', '#ffd84a'], ['#ffffff', '#ffb52a'], ['#8f8bff', '#fff3a0']]) L.inst(K.flower(c, m), L.scatter(P, 90, { r: .2, reserve: false }), { cast: false, sv: .3 });
    L.hops = [[m1, m2], [m2, m3]];
    // 2. Hopping moonlets
    const f2 = L.on(m3, -20, 40); launch(L, f2, L.place(log.pos.clone().add(V(0, 3.6, 0).applyQuaternion(log.quat.clone())).add(V(-6, 3, 0)), 0)); L.checkpoints.pop();
    const p2 = f2; for (const m of [m1, m3]) { L.inst(K.grass(), L.scatter(m, 160), { cast: false }); L.inst(K.flower(), L.scatter(m, 24), { cast: false }); } L.inst(K.tree(), [L.on(m3, 80, 200, -.1)], { s: .8, col: { shape: 'capsule', d: { r: .34, h: 1.2 }, y: 1.3 } });
    ringOf(L, L.on(m2, 90, 0), 1.2, 6); foes(L, 'acorn', [L.on(m3, 10, 180)], { roam: 4 }); L.add(new E.Petal(L.on(m1, -80, 0), 'nature-1'));
    // 3. The rolling log
    const lp = (y, ang, h = 0) => { const a = ang * Math.PI / 180, d = V(Math.sin(a), 0, Math.cos(a)).applyQuaternion(log.quat), q = log.pos.clone().add(V(0, y, 0).applyQuaternion(log.quat)).addScaledVector(d, 3.6); return L.place(q, h); };
    const land3 = L.checkpoint(lp(-9, 0, .2)); L.ents.find(e => e.isFlower && e.place === p2).to = land3; L.keep(land3, 3);
    shards(L, 'c', [lp(-4, 120), lp(0, -90), lp(5, 180), lp(8, 40), lp(12, -120)]); foes(L, 'acorn', [lp(-2, 60), lp(3, -60), lp(6, 90), lp(9, -30)], { roam: 5 }); crates(L, 'wood', [lp(1, 30), lp(2.4, 30), lp(-6, 180)]);
    range(16, i => L.motes.add(lp(-7 + i, i * 36))); range(5, i => { const c = lp(-5 + i * 3.6, 100 + i * 137); L.keep(c, 1); L.model(K.mushroom(i % 2 ? '#f0a83c' : '#e8435a'), c, .45); }); L.inst(K.grass(), range(260, () => lp(L.rnd() * 28 - 14, L.rnd() * 360)), { cast: false, s: .8 }); L.inst(K.flower('#ffffff'), range(30, () => lp(L.rnd() * 26 - 13, L.rnd() * 360)), { cast: false });
    // 4. The great tree
    const Z = L.zone([-46, 20, 34], [16, 20, 16], { oy: 11 }), top = L.checkpoint(Z.p(0, 0, 7.4, 180)); launch(L, lp(12.5, 40), top, { need: 'c' });
    Z.cyl(0, -1.2, 0, 10, 1.2, { mat: TURF, rd: .7 }); L.model([[K.rock('#8a6a52', 4)[0][0].clone().scale(8.6, 6, 8.6), mat({ color: '#7b563e', roughness: .95, glsl: 'float n=fbm(vP*.7);col*=.5+n;bump=n*.6;' })]], Z.p(0, -4, 0)); Z.cyl(0, 10.3, 0, 2.3, 10.3, { mat: BARK, surf: { nomantle: 1 } });
    const step = i => { const a = (i * 40 + 80) * Math.PI / 180, r = i === 10 ? 5.6 : 4.9; return [Math.cos(a) * r, 1.5 + i * 1.75, Math.sin(a) * r]; }; const ways = [Z.p(...((a) => [a[0], 0, a[2]])([5.5, 0, 6]))];
    for (let i = 0; i < 11; i++) { const [x, y, z] = step(i); if (i === 5) { const c = Z.p(x, y - 1.3, z), g = L.model(K.mushroom('#7a6bf0'), c, 1.25); const k = Z.cyl(x, y - .25, z, 1.2, .42, { mesh: false, rd: .35, mat: BARK, surf: { bounce: 17 } }); L.add(new E.Pad(k, g)); ways.push(L.wp(k, .42, true)); continue; } else if (i === 3 || i === 8) Z.box(x, y - .2, z, 1.5, .2, 1.5, { mat: LEAF, rot: [0, -i * .7, 0], rd: .18, motion: Motion.slide(0, .7, 0, 4, i / 8) }); else { const c = Z.cyl(x, y - .25, z, 1.45, .25, { mat: i % 2 ? TURF : LEAF, rd: .2 }); if (i === 7) L.add(new E.Faller(c)); } ways.push(Z.p(x, y, z)); if (i % 2) L.motes.add(Z.p(x, y, z)); }
    Z.cyl(0, 20.4, 0, 3.8, .8, { mat: TURF, rd: .5 }); ways.push(Z.p(0, 21.2, 2)); L.way(...ways); L.add(new E.Star(Z.p(0, 21.2, 0))); L.inst(K.tree('#58b548', '#ffe36a', 3), range(9, i => Z.p(Math.cos(i * .7) * 7.6, 15.4 + (i % 3), Math.sin(i * .7) * 7.6)), { s: 1.35 });
    L.inst(K.grass(), range(420, () => { const a = L.rnd() * 6.28, r = Math.sqrt(L.rnd()) * 9.2; return Z.p(Math.cos(a) * r, 0, Math.sin(a) * r); }), { cast: false }); L.inst(K.flower('#ff6fa8'), range(50, () => { const a = L.rnd() * 6.28, r = 3 + L.rnd() * 6; return Z.p(Math.cos(a) * r, 0, Math.sin(a) * r); }), { cast: false }); L.inst(K.tree(), [Z.p(-7, 0, 3), Z.p(-5, 0, -6.5), Z.p(7.5, 0, -3)], { s: .9 }); foes(L, 'acorn', [Z.p(-4, 0, 5), Z.p(4, 0, -5)]); L.add(new E.Petal(Z.p(0, 0, -8.6), 'nature-2')); crates(L, 'wood', [Z.p(8, 0, 2), Z.p(-8, 0, 0)]);
    backdrop(L, [[[-150, 60, -190], 46, mat({ color: '#8fd0a8', roughness: 1, glsl: 'col*=.7+fbm(vP*.12)*.7;' }), ringMat('#ffe3b0', '#c98f6a')], [[190, 10, -120], 22, mat({ color: '#f0b48a', roughness: 1 })]]);
  },
};
