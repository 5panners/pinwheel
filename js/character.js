// Nib: procedural model and animation. Feet are planted by distance travelled, so they never skate.
import * as THREE from 'three';
import { mat, glow, roundedBox, G } from './render.js';
import { newHit } from './sdf.js';
import { TUNE } from './player.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V(), b = V(), c = V(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), hit = newHit(), UP = V(0, 1, 0), list = [];
export const SKINS = [
  { suit: '#ff7a2f', trim: '#fff2d8', fur: '#ffd9a0', ear: '#ff9d6b', boot: '#3f62c4', petals: ['#ffd23f', '#ff5d8f', '#4fd8ff', '#8dff8a'], glow: '#ffc64a' },
  { suit: '#17b3a3', trim: '#f2fbff', fur: '#c9b8ef', ear: '#ff8fc7', boot: '#6a2f7d', petals: ['#c58bff', '#5cf0e0', '#ff9be0', '#fff07a'], glow: '#7dfcff' },
];
const lerp = (x, y, k) => x + (y - x) * k, sm = (dt, r) => 1 - Math.exp(-dt * r);

function limb(m, r) { const g = new THREE.CylinderGeometry(r, r * 1.08, 1, 12, 1).translate(0, 0.5, 0); return new THREE.Mesh(g, m); }
function stretch(mesh, from, to) { a.copy(to).sub(from); const l = a.length() || 1e-4; mesh.position.copy(from); mesh.scale.set(1, l, 1); mesh.quaternion.setFromUnitVectors(UP, a.divideScalar(l)); }

export function petalGeo(r = 0.3, w = 0.16, curl = 0.09) { // one curled pinwheel sail
  const g = new THREE.PlaneGeometry(1, 1, 6, 6), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) + 0.5, v = P.getY(i) + 0.5; const wd = w * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.95)) ** 0.7; P.setXYZ(i, u * r, (v - 0.12) * wd * 1.7, Math.sin(v * 2.4) * curl * (0.3 + u)); }
  g.computeVertexNormals(); return g;
}
export function pinwheel(colors, r = 0.3, k = 1) {
  const g = new THREE.Group(), pg = petalGeo(r, r * 0.62, r * 0.32), n = colors.length;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(pg, mat({ color: colors[i], side: 2, roughness: 0.35, emissive: colors[i], emissiveIntensity: 0.35 * k })); m.rotation.z = i / n * Math.PI * 2; m.castShadow = true; g.add(m); }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(r * 0.17, 16, 12), mat({ color: '#ffe9a8', metalness: 0.9, roughness: 0.25 })); hub.position.z = r * 0.12; g.add(hub); return g;
}

export class Character {
  constructor(skin = 0) {
    const S = this.skin = SKINS[skin];
    const suit = mat({ color: S.suit, roughness: 0.55, sheen: 1, sheenColor: S.trim, sheenRoughness: 0.5, glsl: 'bump=noise(vP*60.)*.0004;' }), trim = mat({ color: S.trim, roughness: 0.6 }), fur = mat({ color: S.fur, roughness: 0.8, sheen: 1, sheenColor: '#ffe9c8', sheenRoughness: 0.5, emissive: S.fur, emissiveIntensity: 0.1 }),
      ear = mat({ color: S.ear, roughness: 0.75 }), boot = mat({ color: S.boot, roughness: 0.4 }), sole = mat({ color: '#2b2436', roughness: 0.8 }), dark = mat({ color: '#0d0a14', roughness: 0.06, envMapIntensity: 1.6, rim: 0.2 }), metal = mat({ color: '#e9c46a', metalness: 1, roughness: 0.28 }), glass = mat({ color: '#7fe3ff', metalness: 0.2, roughness: 0.05, emissive: '#2aa8e0', emissiveIntensity: 0.5 });
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); // root at body centre so flips look right
    const add = (p, g, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
    const sph = new THREE.SphereGeometry(1, 28, 20);
    // torso
    const body = this.body = new THREE.Group(); this.tilt.add(body);
    const prof = [[0, -.24], [.13, -.235], [.215, -.18], [.245, -.08], [.232, .04], [.19, .15], [.13, .22], [0, .24]].map(p => new THREE.Vector2(...p));
    add(body, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(24), 28), suit);
    add(body, sph, trim, 0, 0.0, 0.085, 0.165, 0.185, 0.165);
    add(body, new THREE.TorusGeometry(0.238, 0.028, 10, 32).rotateX(Math.PI / 2), boot, 0, -0.1, 0); add(body, roundedBox(.05, .038, .016, .012), metal, 0, -0.1, 0.262);
    this.scarf = add(body, new THREE.TorusGeometry(0.15, 0.062, 12, 28).rotateX(Math.PI / 2), boot, 0, 0.2, 0.0, 1, 0.85, 1);
    this.tails = [0, 1].map(i => { const g = new THREE.Group(); g.position.set(i ? 0.07 : -0.05, 0.2, -0.15); body.add(g); const m = [0, 1, 2].map(j => { const s = add(g, roundedBox(0.05 - j * .005, 0.075, 0.014, 0.012), j === 2 ? trim : boot); return s; }); return { g, m, r: [0, 0, 0] }; });
    // backpack
    const pack = this.pack = new THREE.Group(); pack.position.set(0, 0.03, -0.25); body.add(pack);
    add(pack, roundedBox(0.13, 0.15, 0.075, 0.05), metal); add(pack, roundedBox(0.09, 0.05, 0.02, 0.02), glow(S.glow, 1.6), 0, 0.03, -0.07);
    for (const s of [-1, 1]) add(pack, new THREE.CapsuleGeometry(0.036, 0.14, 6, 12), boot, s * 0.14, 0, 0);
    this.arm = new THREE.Group(); pack.add(this.arm); this.mast = add(this.arm, new THREE.CylinderGeometry(0.014, 0.018, 1, 8).translate(0, 0.5, 0), metal);
    this.wheel = pinwheel(S.petals, 0.27); this.arm.add(this.wheel);
    // head
    const head = this.head = new THREE.Group(); body.add(head);
    add(head, sph, fur, 0, 0.27, 0, 0.325, 0.285, 0.3); this.face = add(head, sph, trim, 0, 0.215, 0.12, 0.225, 0.165, 0.2);
    add(head, sph, dark, 0, 0.262, 0.318, 0.036, 0.026, 0.024);
    this.mouth = add(head, new THREE.TorusGeometry(0.045, 0.009, 6, 16, Math.PI).rotateZ(Math.PI), dark, 0, 0.215, 0.309);
    this.eyes = [-1, 1].map(s => { const e = new THREE.Group(); e.position.set(s * 0.125, 0.32, 0.245); e.rotation.y = s * 0.36; e.rotation.x = -0.12; head.add(e); add(e, sph, dark, 0, 0, 0, 0.062, 0.088, 0.034); add(e, sph, mat({ color: S.suit, emissive: S.suit, emissiveIntensity: 0.5, roughness: .3 }), 0, -0.032, 0.016, 0.04, 0.042, 0.021); add(e, sph, glow('#ffffff', 1.5), -s * 0.014 + 0.012, 0.036, 0.027, 0.02, 0.025, 0.01); add(e, sph, glow('#ffffff', 1.1), -0.02, -0.036, 0.034, 0.009); return e; });
    for (const s of [-1, 1]) add(head, sph, ear, s * 0.215, 0.215, 0.19, 0.045, 0.03, 0.03);
    // hood cap and goggles
    add(head, new THREE.SphereGeometry(1, 28, 16, 0, 6.3, 0, 1.25).rotateX(-0.5), suit, 0, 0.285, -0.022, 0.345, 0.31, 0.32);
    for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * 0.1, 0.505, 0.185); g.rotation.x = -0.72; g.rotation.y = s * .2; head.add(g); add(g, new THREE.TorusGeometry(0.072, 0.021, 10, 24), metal); add(g, sph, glass, 0, 0, 0, 0.068, 0.068, 0.026); }
    add(head, new THREE.TorusGeometry(0.33, 0.018, 8, 40).rotateX(Math.PI / 2 - 0.42), boot, 0, 0.40, -0.03, .97, 1, .93);
    // ears: three springy segments
    this.ears = [-1, 1].map(s => { const base = new THREE.Group(); base.position.set(s * 0.17, 0.5, -0.06); head.add(base); let p = base; const seg = []; for (let j = 0; j < 3; j++) { const g = new THREE.Group(); g.position.y = j ? 0.15 : 0; p.add(g); const w = [0.068, 0.074, 0.054][j]; add(g, sph, j === 2 ? suit : fur, 0, 0.085, 0, w, 0.125, w * 0.6); add(g, sph, ear, 0, 0.085, 0.022, w * 0.62, 0.1, w * 0.42); seg.push(g); p = g; } return { s, base, seg, x: 0, z: 0, vx: 0, vz: 0 }; });
    // limbs
    this.legs = [-1, 1].map(() => { const l = limb(boot, 0.052); l.castShadow = true; this.tilt.add(l); return l; }); this.arms = [-1, 1].map(() => { const l = limb(suit, 0.048); l.castShadow = true; this.tilt.add(l); return l; });
    this.feet = [-1, 1].map(() => { const g = new THREE.Group(); this.tilt.add(g); add(g, sph, boot, 0, 0.085, 0.045, 0.1, 0.09, 0.155); add(g, sph, sole, 0, 0.034, 0.045, 0.106, 0.034, 0.162); add(g, new THREE.TorusGeometry(0.072, 0.026, 8, 20).rotateX(Math.PI / 2), trim, 0, 0.165, -0.015); return g; });
    this.hands = [-1, 1].map(s => { const g = new THREE.Group(); this.tilt.add(g); add(g, sph, trim, 0, 0, 0, 0.088, 0.08, 0.092); add(g, sph, trim, -s * 0.06, 0.02, 0.045, 0.034, 0.034, 0.045); add(g, new THREE.TorusGeometry(0.062, 0.024, 8, 18), boot, 0, 0, -0.06); return g; });
    // gadget: the Star Popper
    const gun = this.gun = new THREE.Group(); this.hands[1].add(gun); add(gun, new THREE.LatheGeometry([[.03, 0], [.045, .1], [.04, .2], [.075, .3], [.1, .34], [.085, .345], [.03, .2]].map(p => new THREE.Vector2(...p)), 20).rotateX(Math.PI / 2), metal, 0, 0.05, 0); this.muzzle = add(gun, sph, glow(S.glow, 3), 0, 0.05, 0.24, 0.045); add(gun, sph, glass, 0, 0.12, 0.08, 0.055); gun.scale.setScalar(0);
    // spin halo
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 8, 48, 4.6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.glow).multiplyScalar(2.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.halo.scale.y = 0.35; this.root.add(this.halo);
    // landing marker
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { o: { value: 0.5 }, c: { value: new THREE.Color(S.glow) } }, vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float o;uniform vec3 c;void main(){float d=length(u);float r=smoothstep(.12,.0,abs(d-.86));gl_FragColor=vec4(c*r*.6,max((1.-smoothstep(.2,1.,d))*o,r*.55*step(.2,o-.35)));}' })); this.blob.renderOrder = 2;
    this.t = Math.random() * 9; this.phase = 0; this.sq = 0; this.sqV = 0; this.flip = 0; this.flipK = null; this.spinY = 0; this.gunT = 0; this.wheelA = 0; this.wheelV = 0; this.vLast = V(); this.lf = { pos: V(), up: V(0, 1, 0), facing: V(0, 0, 1) }; this.blink = 2; this.roll = 0;
    this.P = { hy: 0.5, pit: 0, rol: 0, yaw: 0, hp: 0, hyw: 0, hr: 0, f: [V(), V()], fp: [0, 0], h: [V(), V()], mouth: 1 }; this.lookT = 0; this.lookY = 0;
  }
  event(type, x) {
    if (type === 'jump') { this.sqV += 7; this.flip = 0; this.flipK = { 3: [1, 0, 0.62], back: [-1, 0, 0.72], side: [0, 1, 0.55], poundjump: [0, 2, 0.6] }[x] || null; this.flipT = 0; }
    else if (type === 'land') this.sqV -= Math.min(10, 2 + x * 0.42); else if (type === 'pound') this.sqV -= 13; else if (type === 'poundstart') { this.flipK = [1, 0, 0.2]; this.flipT = 0; } else if (type === 'squash') this.sqV -= 9; else if (type === 'boing') this.sqV += 10;
    if (type === 'land' || type === 'pound' || type === 'mantle' || type === 'hurt') this.flipK = null;
  }
  fired() { this.gunT = 0.9; this.recoil = 1; }
  // alpha: interpolation between the last two simulation ticks
  update(p, dt, alpha, world) {
    this.t += dt; const F = this.lf, P = this.P, t = this.t;
    F.pos.copy(p.prev.pos).lerp(p.pos, alpha); F.up.copy(p.prev.up).lerp(p.bodyUp, alpha).normalize(); F.facing.copy(p.prev.facing).lerp(p.facing, alpha); F.facing.addScaledVector(F.up, -F.facing.dot(F.up)).normalize();
    F.pos.addScaledVector(p.up, p.stepOff);
    const mid = 0.62; this.root.position.copy(F.pos).addScaledVector(p.up, mid);
    if (this.dirS === undefined) this.dirS = F.facing.clone(); // slight smoothing on heading only for the model
    this.dirS.lerp(F.facing, sm(dt, 26)).addScaledVector(F.up, -this.dirS.dot(F.up)); if (this.dirS.lengthSq() < 0.01) this.dirS.copy(F.facing); this.dirS.normalize();
    a.crossVectors(F.up, this.dirS); M.makeBasis(a, F.up, this.dirS); this.root.quaternion.setFromRotationMatrix(M);
    const inv = q.copy(this.root.quaternion).invert().clone();
    b.copy(p.vel).applyQuaternion(inv); const vy = p.vel.dot(p.up), spd = Math.hypot(b.x, b.z), run = Math.min(1.25, spd / TUNE.run), st = p.state;
    // ---------- target pose (feet y is relative to ground; everything relative to the root centre)
    let hy = 0.5, pit = 0, rol = 0, yaw = 0, hp = 0, hyw = 0, rate = 18; const f = [[-0.115, 0, 0.0], [0.115, 0, 0.0]], fp = [0, 0], h = [[-0.3, 0.42, 0.06], [0.3, 0.42, 0.06]]; let mouth = 1;
    if (st === 'ground') {
      if (p.skidT > 0) { pit = -0.42; hy = 0.42; f[0][2] = 0.3; f[1][2] = 0.08; h[0] = [-0.42, 0.7, -0.1]; h[1] = [0.42, 0.75, 0.05]; yaw = 0.35; hp = 0.2; rate = 24; }
      else if (p.crouching) { hy = 0.33; pit = spd > 3 ? -0.3 : 0.25; hp = -0.2; if (spd > 3) { f[0][2] = 0.34; f[1][2] = 0.26; h[0] = [-0.34, 0.24, -0.25]; h[1] = [0.34, 0.24, -0.25]; } else { this.phase += dt * spd * 1.5; for (let i = 0; i < 2; i++) { const s = Math.sin(this.phase * 6.28 + i * 3.14); f[i][2] = s * 0.12 * Math.min(1, spd); f[i][1] = Math.max(0, Math.cos(this.phase * 6.28 + i * 3.14)) * 0.05 * Math.min(1, spd); } h[0][1] = h[1][1] = 0.27; } }
      else if (spd > 0.35) {
        const D = lerp(0.56, 0.34, Math.min(1, run)), L = 0.13 + 0.25 * Math.min(1, run); this.phase += dt * spd * D / (2 * L); rate = 60;
        for (let i = 0; i < 2; i++) {
          const k = (this.phase + i * 0.5) % 1; let z, y, r;
          if (k < D) { const u = k / D; z = L * (1 - 2 * u); y = 0; r = u > 0.7 ? (u - 0.7) * 1.6 : -0.25 * (1 - u) * run; }
          else { const u = (k - D) / (1 - D), e = u * u * (3 - 2 * u); z = -L + 2 * L * e - Math.sin(u * 3.14) * 0.06 * run; y = Math.sin(u * 3.14) * (0.07 + 0.2 * run); r = 0.9 * run * (1 - u) * Math.sin(Math.min(1, u * 2) * 1.57) - 0.3 * u * run; }
          f[i][2] = z - 0.03; f[i][1] = y; f[i][0] *= 1 - 0.35 * run; fp[i] = r;
          const s = Math.sin((this.phase + (1 - i) * 0.5) * 6.283 + 0.9); h[i] = [(i ? 1 : -1) * (0.29 - 0.03 * run), 0.44 + 0.1 * run * Math.max(0, s) + 0.03 * run, 0.05 + s * (0.1 + 0.23 * run)];
          if (this.stepK?.[i] === 0 && k < D && run > 0.3) this.onstep?.(i, run); (this.stepK ||= [1, 1])[i] = k < D ? 1 : 0;
        }
        const bob = Math.cos(this.phase * 12.566 - D * 6.283); hy = 0.5 - 0.03 * run - 0.035 * run * bob + 0.02 * run; pit = 0.06 + 0.25 * run; hp = -0.18 * run; rol = -p.lean * 0.3; yaw = Math.sin(this.phase * 6.283) * 0.13 * run; hyw = -yaw * 0.8;
      } else { // idle
        const br = Math.sin(t * 2.1); hy = 0.5 + br * 0.008; h[0][1] += br * 0.012; h[1][1] += br * 0.012; h[0][0] -= 0.01; pit = 0.02; hp = br * 0.02; this.lookT -= dt; if (this.lookT < 0) { this.lookT = 1.5 + Math.random() * 3; this.lookY = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 1.3; } hyw = this.lookY; rate = 12; this.phase = 0.1;
        if (world) for (let i = 0; i < 2; i++) { // plant each foot on what is under it
          a.set(f[i][0], 0.45 - mid, 0).applyQuaternion(this.root.quaternion).add(this.root.position); if (world.cast(a, c.copy(F.up).negate(), 0.9, p.near, hit, 0, k => !k.surf.ghost)) { const y = 0.45 - hit.t; if (y > -0.22 && y < 0.3) { f[i][1] = y; hy = Math.min(hy, 0.5 + y * 0.8 + 0.02); } }
        }
      }
      if (p.poundLandT > 0) { hy = 0.3; pit = 0.35; f[0][0] = -0.2; f[1][0] = 0.2; h[0] = [-0.42, 0.25, 0.15]; h[1] = [0.42, 0.25, 0.15]; }
    } else if (st === 'air') {
      const up = Math.max(-1, Math.min(1, vy / 9)); rate = 16;
      if (p.gliding) { hy = 0.42; const s = Math.sin(t * 5) * 0.05; h[0] = [-0.13, 1.04, -0.03]; h[1] = [0.13, 1.04, -0.03]; f[0] = [-0.12, 0.08, -0.12 + s]; f[1] = [0.12, 0.0, -0.17 - s]; fp[0] = fp[1] = 0.5; pit = 0.12 + run * 0.15; rol = Math.sin(t * 2.5) * 0.06; hp = -0.15; }
      else if (p.wallSliding) { hy = 0.52; pit = -0.12; h[0] = [-0.22, 0.95, 0.34]; h[1] = [0.24, 0.6, 0.36]; f[0] = [-0.13, 0.2, 0.2]; f[1] = [0.13, -0.02, 0.18]; fp[0] = fp[1] = -0.9; hp = -0.3; hyw = 0.5; }
      else if (p.jumpKind === 'long') { pit = 1.05 - Math.max(0, -up) * 0.7; h[0] = [-0.24, 0.72, 0.42]; h[1] = [0.24, 0.72, 0.42]; f[0] = [-0.13, 0.25, -0.42]; f[1] = [0.13, 0.17, -0.5]; fp[0] = fp[1] = 1.3; hp = -0.75; hy = 0.5; }
      else if (p.jumpKind === 'hurt') { pit = -0.5; h[0] = [-0.45, 0.8, 0.2]; h[1] = [0.45, 0.8, 0.2]; f[0][2] = 0.3; f[1][2] = 0.24; mouth = -1; }
      else if (this.flipK && this.flipT < 1) { hy = 0.5; f[0] = [-0.14, 0.26, 0.13]; f[1] = [0.14, 0.26, 0.13]; h[0] = [-0.24, 0.4, 0.22]; h[1] = [0.24, 0.4, 0.22]; hp = 0.35; rate = 26; }
      else if (up > 0) { const L = p.jumpKind === 2 ? 1 : 0, R = 1 - L; f[L] = [L ? 0.12 : -0.12, 0.27, 0.16]; f[R] = [R ? 0.12 : -0.12, -0.03, -0.1]; fp[R] = 0.7; h[R] = [R ? 0.26 : -0.26, 1.02, 0.12]; h[L] = [L ? 0.36 : -0.36, 0.38, -0.12]; pit = 0.08; hp = -0.22; }
      else { const w = Math.sin(t * 17) * 0.06 * Math.min(1, -vy / 14); f[0] = [-0.17, 0.12, 0.13]; f[1] = [0.17, 0.02, -0.1]; fp[0] = -0.2; h[0] = [-0.46, 0.78 + w, 0.02]; h[1] = [0.46, 0.78 - w, 0.02]; hp = 0.25; pit = -0.03; rate = 10; }
      if (p.jumpKind === 0 && p.airT < 0.12) rate = 8;
    } else if (st === 'pound') { hy = 0.44; f[0] = [-0.15, 0.3, 0.3]; f[1] = [0.15, 0.3, 0.3]; fp[0] = fp[1] = -0.5; h[0] = [-0.4, 0.95, 0]; h[1] = [0.4, 0.95, 0]; hp = 0.2; rate = 26; }
    else if (st === 'mantle') { const k = p.mant.t; pit = 0.3; h[0] = [-0.24, lerp(1.0, 0.35, k), 0.36]; h[1] = [0.24, lerp(1.0, 0.35, k), 0.36]; f[0] = [-0.13, 0.25 * k + 0.05, 0.12]; f[1][1] = -0.05; rate = 26; }
    else if (st === 'launch') { pit = 0.55; h[0] = [-0.5, 0.95, 0.1]; h[1] = [0.5, 0.95, 0.1]; f[0] = [-0.14, 0.05, -0.3]; f[1] = [0.14, 0.0, -0.36]; fp[0] = fp[1] = 1; hp = -0.4; }
    if (p.cheer) { const s = Math.abs(Math.sin(t * 7)); hy = 0.5 + s * 0.12; f[0][1] = f[1][1] = s * 0.14; h[0] = [-0.3, 1.12, 0.05]; h[1] = [0.3, 1.12, 0.05]; pit = 0; hp = -0.3; hyw = 0; }
    if (p.spinT > 0) { h[0] = [-0.56, 0.6, 0]; h[1] = [0.56, 0.6, 0]; rate = 40; }
    this.gunT -= dt; const gs = this.gunT > 0 ? 1 : 0; if (gs && !(p.spinT > 0)) { h[1] = [0.2, 0.55, 0.42]; }
    this.gun.scale.setScalar(lerp(this.gun.scale.x, gs * 1.25, sm(dt, 22)) || 1e-4); this.recoil = (this.recoil || 0) * Math.exp(-dt * 14); this.gun.position.z = -this.recoil * 0.12; this.muzzle.scale.setScalar(0.045 + this.recoil * 0.12);
    // ---------- blend and apply
    const k = sm(dt, rate), kb = sm(dt, 15); P.hy = lerp(P.hy, hy, sm(dt, 26)); P.pit = lerp(P.pit, pit, kb); P.rol = lerp(P.rol, rol, kb); P.yaw = lerp(P.yaw, yaw, kb); P.hp = lerp(P.hp, hp, sm(dt, 11)); P.hyw = lerp(P.hyw, hyw, sm(dt, 7)); P.mouth = lerp(P.mouth, mouth, kb);
    for (let i = 0; i < 2; i++) { P.f[i].lerp(a.fromArray(f[i]), k); P.fp[i] = lerp(P.fp[i], fp[i], k); P.h[i].lerp(a.fromArray(h[i]), k); }
    // squash and stretch spring
    this.sqV += (-this.sq * 420 - this.sqV * 24) * dt; this.sq += this.sqV * dt; const sq = Math.max(-0.42, Math.min(0.3, this.sq)) + (st === 'air' ? Math.min(0.1, Math.abs(vy) * 0.004) : 0), sy = 1 + sq, sx = 1 / Math.sqrt(sy);
    // whole-body rotation: flips, spin attack, launch corkscrew
    let fx = 0, fz = 0, sw = 0; if (this.flipK) { this.flipT = Math.min(1, this.flipT + dt / this.flipK[2]); const e = 1 - (1 - this.flipT) ** 1.7; fx = this.flipK[0] * e * 6.283; sw = this.flipK[1] * e * 6.283; if (this.flipT >= 1) this.flipK = null; }
    if (p.spinT > 0) { const e = 1 - p.spinT / TUNE.spinTime; sw = (1 - (1 - e) ** 2) * 12.566; }
    if (st === 'launch') { this.roll += dt * 11; } else this.roll = 0;
    this.tilt.rotation.set(fx, sw, 0, 'YXZ'); if (st === 'launch') { a.copy(p.vel).applyQuaternion(inv).normalize(); this.tilt.quaternion.setFromUnitVectors(UP, a).multiply(q.setFromAxisAngle(UP, this.roll)); }
    const base = -mid * (this.flipK || st === 'launch' ? 1 : 1); this.tilt.scale.set(sx, sy, sx); this.tilt.position.y = mid * (sy - 1) * 1;
    const B = this.body; B.position.set(0, base + P.hy, 0); B.rotation.set(P.pit, P.yaw, P.rol, 'YXZ');
    this.head.position.set(0, 0.2, 0); this.head.rotation.set(P.hp, P.hyw, -P.rol * 0.7, 'YXZ');
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1; this.feet[i].position.set(P.f[i].x, base + P.f[i].y, P.f[i].z); this.feet[i].rotation.x = P.fp[i]; this.feet[i].rotation.y = s * 0.14;
      a.set(s * 0.1, -0.15, 0).applyEuler(B.rotation).add(B.position); b.set(0, 0.15, -0.015).applyEuler(this.feet[i].rotation).add(this.feet[i].position); stretch(this.legs[i], c.copy(a), b);
      // hands ride with the torso lean
      this.hands[i].position.set(P.h[i].x, P.h[i].y - 0.5, P.h[i].z).applyEuler(B.rotation).add(B.position); a.set(s * 0.19, 0.12, 0).applyEuler(B.rotation).add(B.position); b.copy(this.hands[i].position); stretch(this.arms[i], c.copy(a), b); this.hands[i].rotation.set(gs && i ? 0 : -0.4, gs && i ? -0.1 : 0, 0);
    }
    // blink, mouth
    this.blink -= dt; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.5; const bl = this.blink < 0.11 || (p.invT > 1.1 && p.jumpKind === 'hurt') ? 0.08 : 1; for (const e of this.eyes) e.scale.y = lerp(e.scale.y, bl, sm(dt, 45)); this.mouth.scale.set(1, P.mouth, 1);
    // springy ears and scarf, driven by local acceleration
    a.copy(p.vel).sub(this.vLast).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 90).applyQuaternion(inv); this.vLast.copy(p.vel); const lv = b.copy(p.vel).applyQuaternion(inv);
    for (const e of this.ears) {
      const tx = -0.16 - Math.min(1.25, Math.max(-0.5, lv.z * 0.085)) + Math.max(-0.5, Math.min(0.5, vy * 0.03)) + Math.sin(t * 1.7 + e.s) * 0.03, tz = -e.s * (0.2 - Math.max(-0.55, Math.min(0.25, vy * 0.035))) + (p.spinT > 0 ? -e.s * 0.9 : 0);
      e.vx += ((tx - e.x) * 150 - e.vx * 11 - a.z * 0.55) * dt; e.vz += ((tz - e.z) * 150 - e.vz * 11 + a.x * 0.4) * dt; e.x += e.vx * dt; e.z += e.vz * dt; e.x = Math.max(-1.9, Math.min(0.8, e.x)); e.base.rotation.set(0, 0, 0);
      e.seg[0].rotation.set(e.x * 0.45, 0, e.z * 0.7); e.seg[1].rotation.set(e.x * 0.42 + e.vx * 0.012, 0, e.z * 0.3); e.seg[2].rotation.set(e.x * 0.4 + e.vx * 0.024, 0, e.z * 0.35);
    }
    const lift = Math.min(1.5, spd * 0.15 + Math.max(0, -vy) * 0.12); this.tails.forEach((s, i) => { let y = 0, z = 0, ang = 0; s.m.forEach((m, j) => { s.r[j] = lerp(s.r[j], 0.25 + lift + Math.sin(t * (9 + run * 6) - j * 1.1 + i) * (0.06 + run * 0.16) * (j + 1) * 0.6, sm(dt, 16 - j * 4)); ang = s.r[j]; m.rotation.x = ang; m.position.set(0, y - Math.cos(ang) * 0.07, z - Math.sin(ang) * 0.07); y -= Math.cos(ang) * 0.14; z -= Math.sin(ang) * 0.14; }); });
    // pinwheel: idles on the back, swings overhead to glide
    const gl = p.gliding ? 1 : 0; this.gl = lerp(this.gl || 0, gl, sm(dt, 14)); this.wheelV = lerp(this.wheelV, gl ? 34 : p.spinT > 0 ? 40 : st === 'launch' ? 30 : 0.8 + spd * 1.5, sm(dt, 7)); this.wheelA += this.wheelV * dt;
    const ml = 0.12 + this.gl * 0.95; this.mast.scale.y = ml; this.arm.position.set(0, 0.1, -0.03 * (1 - this.gl)); this.arm.rotation.x = (1 - this.gl) * -1.25 + this.gl * (-P.pit + 0.22); this.wheel.position.set(0, ml, 0); this.wheel.rotation.set(-Math.PI / 2 + (1 - this.gl) * 0.0, 0, this.wheelA, 'YXZ'); this.wheel.scale.setScalar(0.85 + this.gl * 1.25);
    // halo, flicker, marker
    const hm = this.halo.material; hm.opacity = p.spinT > 0 ? Math.sin(p.spinT / TUNE.spinTime * 3.14) * 0.9 : 0; this.halo.visible = hm.opacity > 0.01; this.halo.rotation.y = -t * 22;
    this.tilt.visible = st !== 'dead' && !(p.invT > 0 && Math.sin(t * 40) > 0.35);
    this.updateBlob(p, F, world);
  }
  updateBlob(p, F, world) {
    const B = this.blob; B.visible = false; if (!world || p.state === 'dead' || p.state === 'launch') return;
    a.copy(F.pos).addScaledVector(p.up, 0.5); world.near(F.pos, 14, list);
    if (world.cast(a, c.copy(p.up).negate(), 14, list, hit, 0, k => !k.surf.ghost)) { B.visible = true; B.position.copy(hit.p).addScaledVector(hit.n, 0.03); B.quaternion.setFromUnitVectors(b.set(0, 0, 1), hit.n); const d = Math.max(0, hit.t - 0.5), s = 0.4 + Math.min(0.35, d * 0.035); B.scale.setScalar(s); B.material.uniforms.o.value = d > 0.15 ? 0.6 : 0.42; }
  }
}
