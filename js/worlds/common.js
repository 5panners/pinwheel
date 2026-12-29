import * as THREE from 'three';
import { Place, frame } from '../level.js';
import * as E from '../entities.js';
import * as B from '../bosses.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export { E, B, Place, frame };
export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// Five shards that wake one pinflower.
export function shards(L, group, places, h) { places.forEach(p => { L.keep(p, 1.6); L.add(new E.Shard(p, group, h)); }); }
export function launch(L, place, to, o = {}) { L.keep(place, 3); L.checkpoints.some(c => c.place === to) || L.checkpoint(to, 4); L.keep(to, 3); return L.add(new E.Flower(place, { to, ...o })); }
export const arc = (L, col, lat0, lon0, lat1, lon1, n) => L.motes.line(range(n, i => L.on(col, lat0 + (lat1 - lat0) * i / (n - 1), lon0 + (lon1 - lon0) * i / (n - 1))));
export function ringOf(L, place, r, n, h = 0.7) { for (let i = 0; i < n; i++) { const a = i / n * 6.283; L.motes.add(place.off(Math.cos(a) * r, 0, Math.sin(a) * r), h); } }
export const foes = (L, kind, places, o) => places.forEach((p, i) => L.add(new E.Foe(p, kind, { hp: L.d > 3 && i % 3 === 0 ? 2 : 1, ...o }))); // later worlds mix in tougher ones
export const crates = (L, kind, places) => places.forEach(p => { L.keep(p, 1.2); L.add(new E.Crate(p, kind)); });
// far scenery: planets with no collision
export function backdrop(L, list) { for (const [pos, r, m, ring] of list) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m); o.position.set(...pos); L.group.add(o); if (ring) { const k = new THREE.Mesh(new THREE.RingGeometry(r * 1.4, r * 2.1, 96), ring); k.position.copy(o.position); k.rotation.set(1.9, 0.4, 0); L.group.add(k); } L.anim(t => { o.rotation.y = t * 0.01; }); } }
export const ringMat = (c, c2) => new THREE.ShaderMaterial({ side: 2, transparent: true, depthWrite: false, uniforms: { a: { value: new THREE.Color(c) }, b: { value: new THREE.Color(c2) } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b;void main(){float r=length(p.xy);float s=.5+.5*sin(r*.7)*sin(r*1.7+1.);gl_FragColor=vec4(mix(a,b,s),.25+.5*s);}' });

// The last stop of a world: a planet with a boss on top, crates for health, and the star he is guarding.
export function bossPlanet(L, Kind, pos, r, o) {
  const X = L.planet(r, { pos: V(...pos), mat: o.mat, air: o.air, airK: .6, amp: 0, range: r + 22 }), land = L.checkpoint(L.on(X, 38, 90, .3)); L.arena = { land };
  const star = L.add(new E.Star(L.on(X, 60, 90, .2), { hidden: true })); L.boss = L.add(new Kind({ place: L.on(X, 90, 0), planet: X, tier: L.def.tier, star })); crates(L, o.crate, [[-10, 60], [-14, 68], [-35, 180], [-50, 300], [5, 230], [0, 330]].map(([a, b]) => L.on(X, a, b))); L.ents.filter(e => e instanceof E.Crate).slice(-6).forEach(c => { c.n = 9; });
  L.motes.line(range(18, i => L.on(X, -5, i * 20))); return { X, land };
}
