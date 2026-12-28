// Particles and ground rings.
import * as THREE from 'three';
import { G } from './render.js';
const col = new THREE.Color(), v = new THREE.Vector3(), Zp = new THREE.Vector3(0, 0, 1);
class Pool {
  constructor(n, additive) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.v = new Float32Array(n * 3); this.g = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.dr = new Float32Array(n);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('c', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('s', new THREE.BufferAttribute(this.s, 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 900 }, ...G },
      vertexShader: 'attribute vec4 c;attribute float s;varying vec4 k;uniform float h;void main(){k=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=s<=0.?0.:min(260.,s*h*projectionMatrix[1][1]*.5/-p.z);}',
      fragmentShader: additive ? 'varying vec4 k;void main(){vec2 q=gl_PointCoord*2.-1.;float d=length(q);float st=max(0.,1.-abs(q.x*q.y)*22.)*max(0.,1.-d);float a=pow(max(0.,1.-d),2.5)*1.4+st*.8;gl_FragColor=vec4(k.rgb*a*k.a,1.);}'
        : 'varying vec4 k;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float l=.95+.16*(-q.y*.7+q.x*-.3);gl_FragColor=vec4(k.rgb*l,k.a*.62*smoothstep(1.,.0,d));}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  add(p, vel, c, a, s0, s1, life, grav, drag = 1) { const i = this.i = (this.i + 1) % this.n; p.toArray(this.p, i * 3); vel.toArray(this.v, i * 3); this.c[i * 4] = c.r; this.c[i * 4 + 1] = c.g; this.c[i * 4 + 2] = c.b; this.c[i * 4 + 3] = a; this.dr[i] = drag; this.s0[i] = s0; this.s1[i] = s1; this.life[i] = this.max[i] = life; this.a0 ||= new Float32Array(this.n); this.a0[i] = a; if (grav) grav.toArray(this.g, i * 3); else this.g[i * 3] = this.g[i * 3 + 1] = this.g[i * 3 + 2] = 0; }
  update(dt) {
    for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { this.s[i] = 0; continue; } this.life[i] -= dt; const k = 1 - Math.max(0, this.life[i]) / this.max[i], d = Math.exp(-dt * this.dr[i]); for (let j = 0; j < 3; j++) { const q = i * 3 + j; this.v[q] = this.v[q] * d + this.g[q] * dt; this.p[q] += this.v[q] * dt; } this.s[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * (1 - (1 - k) ** 2); this.c[i * 4 + 3] = this.a0[i] * Math.min(1, (1 - k) * 2.2); }
    for (const k in this.geo.attributes) this.geo.attributes[k].needsUpdate = true;
  }
}
export class FX {
  constructor(scene) {
    this.soft = new Pool(700, false); this.spark = new Pool(1500, true); scene.add(this.soft.mesh, this.spark.mesh);
    this.rings = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2 })); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: 1, d: 1, r: 1 }; }); this.ri = 0;
  }
  setH(h) { this.soft.mesh.material.uniforms.h.value = this.spark.mesh.material.uniforms.h.value = h; }
  puff(p, up, n = 6, color = '#ffffff', sp = 2, size = 0.3, life = 0.5) { col.set(color); for (let i = 0; i < n; i++) { v.randomDirection(); v.addScaledVector(up, -v.dot(up) * 0.75 + 0.25 * Math.random()).multiplyScalar(sp * (0.5 + Math.random() * 0.7)); this.soft.add(p, v, col, 0.75, size * 0.5, size * (1.2 + Math.random()), life * (0.6 + Math.random() * 0.7), null, 4); } }
  burst(p, n = 16, color = '#ffd76a', sp = 6, size = 0.22, life = 0.7, up = null, k = 2.2) { const g = up ? up.clone().multiplyScalar(-9) : null; for (let i = 0; i < n; i++) { col.set(color).offsetHSL((Math.random() - 0.5) * 0.08, 0, 0).multiplyScalar(k * (0.6 + Math.random() * 0.8)); v.randomDirection().multiplyScalar(sp * (0.35 + Math.random() * 0.8)); if (up) v.addScaledVector(up, sp * 0.5); this.spark.add(p, v, col, 1, size * (0.6 + Math.random()), 0, life * (0.5 + Math.random() * 0.8), g, 2.2); } }
  trail(p, color, size = 0.3, life = 0.45, k = 1.6, jit = 0.12) { col.set(color).multiplyScalar(k); v.randomDirection().multiplyScalar(jit); const q = p.clone().add(v); v.multiplyScalar(3); this.spark.add(q, v, col, 1, size, 0, life, null, 1); }
  chunks(p, up, colors, n = 10) { const g = up.clone().multiplyScalar(-16); for (let i = 0; i < n; i++) { col.set(colors[i % colors.length]); v.randomDirection().multiplyScalar(4 + Math.random() * 3).addScaledVector(up, 4); this.soft.add(p, v, col, 1, 0.16 + Math.random() * 0.2, 0.02, 0.7 + Math.random() * 0.3, g, 0.6); } }
  ring(p, n, color, r = 2.5, d = 0.45, k = 1.6) { const o = this.rings[this.ri = (this.ri + 1) % 10]; o.t = 0; o.d = d; o.r = r; o.m.material.color.set(color).multiplyScalar(k); o.m.position.copy(p).addScaledVector(n, 0.12); o.m.quaternion.setFromUnitVectors(Zp, n); o.m.visible = true; }
  update(dt) { this.soft.update(dt); this.spark.update(dt); for (const o of this.rings) if (o.m.visible) { o.t += dt / o.d; const e = 1 - (1 - Math.min(1, o.t)) ** 3; o.m.scale.setScalar(0.2 + e * o.r); o.m.material.opacity = (1 - e) * 0.9; if (o.t >= 1) o.m.visible = false; } }
}
