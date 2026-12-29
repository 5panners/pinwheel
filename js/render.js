// Renderer: HDR target, per-view sun and shadows, bloom, grading. Plus the procedural material kit.
import * as THREE from 'three';

// ---------------------------------------------------------------- noise texture (packed for one-tap 3D noise)
function noiseTex() {
  const N = 256, r = new Uint8Array(N * N), d = new Uint8Array(N * N * 4); let s = 1234567;
  for (let i = 0; i < N * N; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; r[i] = (Math.imul(s, 0x9E3779B1) >>> 24); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = r[y * N + x]; d[i + 1] = r[((y - 239 + N) % N) * N + (x - 37 + N) % N]; d[i + 2] = r[(y * N + x * 7) % (N * N)]; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export const G = { // shared uniforms
  uTime: { value: 0 }, uNoise: { value: noiseTex() }, uRim: { value: new THREE.Color(0.5, 0.7, 1) }, uRimK: { value: 0.5 },
  uFocus: { value: new THREE.Vector4(0, 0, 0, 0) }, // xyz: player on screen (ndc) and view depth
  uPush: { value: [new THREE.Vector3(1e5, 0, 0), new THREE.Vector3(1e5, 0, 0)] },
};
export const NOISE = `
uniform sampler2D uNoise; uniform float uTime;
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 uv=(i.xy+vec2(37.,239.)*i.z)+f.xy;vec2 rg=textureLod(uNoise,(uv+.5)/256.,0.).yx;return mix(rg.x,rg.y,f.z);}
float fbm(vec3 p){return noise(p)*.5+noise(p*2.03)*.25+noise(p*4.1)*.125+noise(p*8.2)*.0625+.03;}
float hash(float n){return fract(sin(n)*43758.5453);}
float hash3(vec3 p){return fract(sin(dot(p,vec3(12.98,78.2,37.7)))*43758.5453);}
float line(float x,float w){float d=abs(fract(x-.5)-.5),a=fwidth(x);return 1.-smoothstep(w,w+a*1.5,d);}
vec2 triUV(vec3 p,vec3 n){n=abs(n);return n.y>n.x&&n.y>n.z?p.xz:n.x>n.z?p.zy:p.xy;}
vec3 hexd(vec2 p){vec2 s=vec2(1.,1.7320508);vec4 h=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 k=vec4(p-h.xy*s,p-(h.zw+.5)*s);vec4 q=dot(k.xy,k.xy)<dot(k.zw,k.zw)?vec4(k.xy,h.xy):vec4(k.zw,h.zw+.5);vec2 a=abs(q.xy);return vec3(.5-max(dot(a,s*.5),a.x),q.zw);}
`;
// Standard PBR plus a snippet that may edit: col, rough, metal, emis, bump, using vP/vNl (local) and vW (world).
const cache = new Map();
export function mat(o = {}) {
  const key = JSON.stringify(o); if (cache.has(key)) return cache.get(key);
  const { glsl = '', sway = 0, rim = 1, cast, ...p } = o; if (!p.transparent) delete p.transparent; if (!p.clearcoat) delete p.clearcoat;
  const m = new (p.clearcoat || p.sheen || p.iridescence ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ roughness: 0.65, metalness: 0, envMapIntensity: 1, ...p });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP,vNl,vW;uniform float uTime;uniform vec3 uPush[2];`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vP=position;vNl=normal;
#ifdef USE_INSTANCING
mat4 iM=modelMatrix*instanceMatrix;
#else
mat4 iM=modelMatrix;
#endif
${sway ? `{vec3 w0=(iM*vec4(0.,0.,0.,1.)).xyz;float k=max(0.,position.y);k*=k*${sway.toFixed(3)};
float ph=dot(w0,vec3(.45,.4,.5));vec2 off=vec2(sin(uTime*1.7+ph),cos(uTime*1.3+ph*1.3))*.35;
for(int i=0;i<2;i++){vec3 dv=w0-uPush[i];float dl=length(dv);vec3 lv=(vec4(dv,0.)*iM).xyz;off+=normalize(lv.xz+1e-4)*2.2*smoothstep(1.3,.2,dl);}
transformed.xz+=off*k;}` : ''}
vW=(iM*vec4(transformed,1.)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP,vNl,vW;uniform vec3 uRim;uniform float uRimK;uniform vec4 uFocus;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef USE_INSTANCING
{float gone=smoothstep(uFocus.z-.4,uFocus.z-1.6,vViewPosition.z)*smoothstep(.34,.16,length(-vViewPosition.xy/vViewPosition.z-uFocus.xy)*1.6);gone=max(gone,smoothstep(1.7,.9,vViewPosition.z));
if(gone>.02&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<gone*.93)discard;}
#endif
vec3 col=diffuseColor.rgb,emis=vec3(0.),nl=normalize(vNl);float rough=roughness,metal=metalness,bump=0.;
{${glsl}}
diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>${sway ? '\nnormal=normalize(vNormal);' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${glsl.includes('bump') ? `{vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
vec3 gr=sign(dt)*(dFdx(bump)*r1+dFdy(bump)*r2);normal=normalize(abs(dt)*normal-gr);}` : ''}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=emis;')
      .replace('#include <opaque_fragment>', `{float nv=1.-saturate(dot(normal,normalize(vViewPosition)));outgoingLight+=uRim*uRimK*${rim.toFixed(2)}*nv*nv*nv*(.25+col*1.1);}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => glsl + '|' + sway + '|' + rim;
  cache.set(key, m); return m;
}
export const glow = (color, k = 2, o = {}) => { const key = 'g' + color + k + JSON.stringify(o); if (!cache.has(key)) cache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), ...o })); return cache.get(key); };
// Soft shell: additive fresnel, for atmospheres, force fields and bubbles.
export function halo(color, k = 1, pow = 3, inner = false) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) }, p: { value: pow } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: inner ? THREE.BackSide : THREE.FrontSide,
    vertexShader: 'varying vec3 n,v;void main(){vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-q.xyz;gl_Position=projectionMatrix*q;}',
    fragmentShader: `uniform vec3 c;uniform float p;varying vec3 n,v;void main(){float d=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c*${inner ? 'pow(d,p)' : 'pow(1.-d,p)'},1.);}`,
  });
}

// ---------------------------------------------------------------- geometry matching the collision shapes
export function roundedBox(x, y, z, rd = 0.1, k = 3) {
  rd = Math.min(rd, x, y, z); if (rd < 0.002) return new THREE.BoxGeometry(2 * x, 2 * y, 2 * z);
  const s = 2 * k + 1, g = new THREE.BoxGeometry(1, 1, 1, s, s, s), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), m = new THREE.Vector3();
  const f = (c, H) => { const i = Math.round((c + 0.5) * s), side = i <= k ? -1 : 1, j = i <= k ? k - i : i - k - 1; m.set(0, 0, 0); return [side, j / k]; };
  for (let i = 0; i < P.count; i++) {
    const [sx, a] = f(P.getX(i)), [sy, b] = f(P.getY(i)), [sz, c] = f(P.getZ(i)); v.set(sx * a, sy * b, sz * c);
    if (v.lengthSq() < 1e-9) v.set(N.getX(i), N.getY(i), N.getZ(i)); v.normalize();
    N.setXYZ(i, v.x, v.y, v.z); P.setXYZ(i, sx * (x - rd) + v.x * rd, sy * (y - rd) + v.y * rd, sz * (z - rd) + v.z * rd);
  }
  return g;
}
function lathe(ri, ro, h, rd, seg) {
  const pts = [], arc = (cx, cy, a0) => { for (let i = 0; i <= 4; i++) { const a = a0 + i / 4 * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0, cx + Math.cos(a) * rd), cy + Math.sin(a) * rd)); } };
  rd = Math.max(0.01, Math.min(rd, h, (ro - ri) / 2));
  if (ri <= 0) { pts.push(new THREE.Vector2(0, -h)); arc(ro - rd, -h + rd, -Math.PI / 2); arc(ro - rd, h - rd, 0); pts.push(new THREE.Vector2(0, h)); }
  else { arc(ro - rd, -h + rd, -Math.PI / 2); arc(ro - rd, h - rd, 0); arc(ri + rd, h - rd, Math.PI / 2); arc(ri + rd, -h + rd, Math.PI); pts.push(pts[0].clone()); }
  return new THREE.LatheGeometry(pts, seg);
}
export function shapeGeo(shape, d, col) {
  switch (shape) {
    case 'sphere': return new THREE.IcosahedronGeometry(d.r, d.r > 6 ? 40 : d.r > 2 ? 24 : 12);
    case 'box': return roundedBox(d.x, d.y, d.z, d.rd || 0.02);
    case 'cyl': return lathe(0, d.r, d.h, d.rd || 0.02, d.r > 3 ? 72 : 36);
    case 'tube': return lathe(d.ri, d.ro, d.h, d.rd || 0.02, 80);
    case 'capsule': return new THREE.CapsuleGeometry(d.r, d.h * 2, 16, 40);
    case 'torus': return new THREE.TorusGeometry(d.R, d.r, 40, 120).rotateX(Math.PI / 2);
    case 'planet': {
      const s = Math.min(90, Math.round(24 + d.r * 4)), g = new THREE.BoxGeometry(1, 1, 1, s, s, s), P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); for (const k of 'xyz') v[k] = Math.tan(v[k] * Math.PI / 2); v.normalize(); v.multiplyScalar(d.r + d.f(v.x, v.y, v.z)); P.setXYZ(i, v.x, v.y, v.z); col.fn(d, v, n); N.setXYZ(i, n.x, n.y, n.z); }
      return g;
    }
  }
}

// ---------------------------------------------------------------- pipeline
const FSQ = new THREE.BufferGeometry(); FSQ.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const pass = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 uv_;void main(){uv_=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 uv_;' + fs });

const TMP = new THREE.Vector3();
export class Renderer {
  constructor(canvas, opt = {}) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false;
    this.scale = 1; this.maxDpr = opt.dpr || 1.5; this.quality = opt.quality ?? 1;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.left = s.camera.bottom = -24; s.camera.right = s.camera.top = 24; s.camera.near = 1; s.camera.far = 90; s.bias = -0.0006; s.normalBias = 0.05; s.radius = 3;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444466, 1);
    this.fsScene = new THREE.Scene(); this.fsq = new THREE.Mesh(FSQ); this.fsq.frustumCulled = false; this.fsScene.add(this.fsq); this.fsCam = new THREE.Camera();
    this.down = pass(`uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);vec3 s=min(texture2D(t,uv_+vec2(x,y)*px*1.3).rgb,vec3(24.));if(th>0.){float l=max(s.r,max(s.g,s.b));s*=smoothstep(th*.7,th*1.8,l);s/=1.+l*.06;}c+=s*w;}gl_FragColor=vec4(c/16.,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.upm = pass(`uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(t,uv_+vec2(x,y)*px).rgb*w;}gl_FragColor=vec4(c/16.*k,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.upm.blending = THREE.AdditiveBlending; this.upm.transparent = true;
    this.comp = pass(`uniform sampler2D t,b;uniform float bk,expo,sat,split,time,fade;uniform vec3 tint;uniform vec2 res;uniform float wide;
      vec3 aces(vec3 x){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(B*x,0.,1.);}
      void main(){vec3 c=texture2D(t,uv_).rgb+texture2D(b,uv_).rgb*bk;c*=expo*tint;
      vec2 q=uv_;if(split>0.){if(wide>0.)q.x=fract(q.x*2.);else q.y=fract(q.y*2.);}q=q*2.-1.;c*=1.-.26*smoothstep(.5,1.7,dot(q,q));
      c=aces(c*1.35);float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,sat),0.);
      c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.;gl_FragColor=vec4(c*fade,1.);}`,
      { t: { value: null }, b: { value: null }, bk: { value: 0.5 }, expo: { value: 1 }, sat: { value: 1.12 }, split: { value: 0 }, wide: { value: 1 }, time: { value: 0 }, fade: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, res: { value: new THREE.Vector2() } });
    this.resize();
  }
  setQuality(q) { this.quality = q; const s = q > 1 ? 2048 : q > 0 ? 1536 : 1024; this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.resize(true); }
  resize(force) {
    const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, dpr = Math.min(devicePixelRatio || 1, this.maxDpr) * this.scale, W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    if (!force && this.W === W && this.H === H) return; this.W = W; this.H = H;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false);
    this.hdr?.dispose(); this.mips?.forEach(m => m.dispose());
    this.hdr = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.quality > 0 ? 4 : 0 });
    this.mips = []; for (let i = 1; i <= 6; i++) this.mips.push(new THREE.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { type: THREE.HalfFloatType, depthBuffer: false }));
  }
  fs(m, target) { this.fsq.material = m; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }
  // views: [{cam, focus:Vector3, up:Vector3, side:Vector3, rect:[x,y,w,h] in 0..1}]
  render(scene, views, look) {
    const r = this.r, { W, H } = this; r.info.reset();
    r.setRenderTarget(this.hdr); this.hdr.scissorTest = false; r.setClearColor(0, 1); r.clear();
    for (const v of views) {
      const [x, y, w, h] = v.rect;
      this.hemi.position.copy(v.up);
      this.sun.target.position.copy(v.focus); this.sun.position.copy(v.focus).addScaledVector(v.up, 34).addScaledVector(v.side, 24); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
      this.hdr.viewport.set(x * W, y * H, w * W, h * H); this.hdr.scissor.copy(this.hdr.viewport); this.hdr.scissorTest = true;
      r.setRenderTarget(this.hdr); TMP.copy(v.focus).addScaledVector(v.up, 0.7).applyMatrix4(v.cam.matrixWorldInverse.copy(v.cam.matrixWorld).invert()); G.uFocus.value.set(-TMP.x / TMP.z, -TMP.y / TMP.z, v.fade === false ? -99 : -TMP.z, 0); r.render(scene, v.cam);
    }
    this.hdr.scissorTest = false; this.hdr.viewport.set(0, 0, W, H);
    let src = this.hdr;
    this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.th.value = i ? 0 : look.bloomTh ?? 1.1; this.fs(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.upm.uniforms.t.value = s.texture; this.upm.uniforms.px.value.set(1 / s.width, 1 / s.height); this.upm.uniforms.k.value = 0.85; this.fs(this.upm, this.mips[i - 1]); }
    const u = this.comp.uniforms; u.t.value = this.hdr.texture; u.b.value = this.mips[0].texture; u.bk.value = look.bloom ?? 0.45; u.expo.value = look.exposure ?? 1; u.sat.value = look.sat ?? 1.12; u.split.value = views.length > 1 ? 1 : 0; u.wide.value = views.length > 1 && views[0].rect[2] < 1 ? 1 : 0; u.fade.value = look.fade ?? 1; u.tint.value.set(look.tint ?? 0xffffff);
    r.setRenderTarget(null); this.fs(this.comp, null);
  }
}

// ---------------------------------------------------------------- sky: shader baked once to a cubemap, plus crisp stars
export function makeSky(renderer, o) {
  const sc = new THREE.Scene(), c = k => new THREE.Color(o[k]);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...G, a: { value: c('low') }, b: { value: c('high') }, n1: { value: c('neb1') }, n2: { value: c('neb2') }, sunD: { value: new THREE.Vector3(...(o.sun || [0.5, 0.5, -0.6])).normalize() }, sunC: { value: c('sunColor') }, k: { value: o.nebula ?? 1 } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 a,b,n1,n2,sunD,sunC;uniform float k;${NOISE}
      void main(){vec3 r=normalize(d);float y=r.y*.5+.5;vec3 q=r*2.2;vec3 w=vec3(fbm(q+3.),fbm(q+9.),fbm(q+17.));
      float f=fbm(q*1.3+w*2.4),g=fbm(q*.8-w*1.7+5.);vec3 c=mix(a,b,smoothstep(${(o.edge || [.12, .95]).map(x => x.toFixed(2)).join()},y+(g-.5)*.3));
      float d1=smoothstep(.42,.85,f),d2=smoothstep(.45,.8,g);float bd=dot(r,normalize(vec3(.3,.8,-.45)))*2.6;float band=exp(-bd*bd);
      c+=n1*d1*k*(.35+band)+n2*d2*k*(.25+.8*band);c+=(n1+n2)*.25*k*band*fbm(r*9.+w*3.);c*=1.-.45*min(1.,k*k*6.)*band*smoothstep(.5,.72,fbm(r*5.+w*2.));
      ${o.glsl || ''}
      float s=max(dot(r,sunD),0.);c+=sunC*(pow(s,900.)*14.+pow(s,90.)*.7+pow(s,9.)*.14);gl_FragColor=vec4(max(c,0.),1.);}`,
  });
  const box = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); sc.add(box);
  const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: false }), cam = new THREE.CubeCamera(0.1, 100, rt); cam.update(renderer, sc);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture); pm.dispose(); m.dispose(); box.geometry.dispose();
  // stars
  const N = o.stars ?? 1800, P = new Float32Array(N * 3), C = new Float32Array(N * 3), S = new Float32Array(N), v = new THREE.Vector3(), col = new THREE.Color();
  for (let i = 0; i < N; i++) { v.randomDirection().multiplyScalar(450); v.toArray(P, i * 3); col.setHSL(Math.random() < 0.6 ? 0.6 : Math.random(), 0.5, 0.75).multiplyScalar(0.5 + Math.random() ** 6 * 5); col.toArray(C, i * 3); S[i] = 1.2 + Math.random() ** 8 * 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('s', new THREE.BufferAttribute(S, 1));
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...G }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color;attribute float s;varying vec3 c;uniform float uTime;void main(){c=color*(.75+.25*sin(uTime*2.+position.x));vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww*vec4(1,1,.99999,1);gl_PointSize=s*1.6;}', fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*pow(max(0.,1.-d),2.)*1.6,1.);}' }));
  stars.frustumCulled = false; stars.renderOrder = -1;
  const back = new THREE.Mesh(FSQ, new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { t: { value: rt.texture } }, vertexShader: 'varying vec3 d;void main(){vec3 v=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);d=transpose(mat3(viewMatrix))*v;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec3 d;uniform samplerCube t;void main(){vec3 r=normalize(d);gl_FragColor=vec4(textureLod(t,vec3(-r.x,r.yz),0.).rgb,1.);}' })); back.frustumCulled = false; back.renderOrder = -1000; stars.add(back);
  return { env: env.texture, stars, dispose() { back.material.dispose(); rt.dispose(); env.dispose(); g.dispose(); } };
}
