// 特效：全部用程式畫的純色模型和平滑漸層，沒有貼圖，所以不會有雜點或方形邊。
import * as T from 'three';
import { ground } from './sim.js';
import { DIRT } from './view_sheep.js';

const { sin, cos, PI, abs, min, max, exp, random, hypot } = Math, R = (a, b) => a + random() * (b - a), C = new T.Color(), V = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), Z = new T.Vector3(0, 0, 1);
/** 一池粒子：每顆有位置、速度、大小、壽命；超過上限就蓋掉最舊的 */
class Pool {
  constructor(scene, geo, mat, n) { this.m = new T.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.m.count = 0; this.n = n; this.l = []; scene.add(this.m); this.m.setColorAt(0, C.set('#fff')); }
  add(o) { if (this.l.length >= this.n) this.l.shift(); this.l.push({ t: 0, vx: 0, vy: 0, vz: 0, g: 9.8, drag: 0, life: 1, r: .05, grow: 0, ...o }); }
  update(dt, cam) {
    const L = this.l; let k = 0; for (const o of L) { o.t += dt; if (o.t >= o.life) continue; o.vy -= o.g * dt; const f = o.drag ? exp(-o.drag * dt) : 1; o.vx *= f; o.vy *= f; o.vz *= f; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.floor !== false) { const y = ground(o.x, o.z) + o.r * .5; if (o.y < y) { if (o.die) continue; o.y = y; o.vy = abs(o.vy) * .15; o.vx *= .6; o.vz *= .6; } } L[k++] = o; } L.length = k;
    L.forEach((o, i) => { const q = o.t / o.life, s = o.r * (1 + o.grow * q) * (o.pop ? min(1, o.t / .08) : 1) * (q > .7 ? max(.001, (1 - q) / .3) : 1); if (o.flat) { Q.setFromEuler(E.set(o.t * o.sx + o.o, o.t * o.sy, o.o)); S.set(s, s, s); } else { const v = hypot(o.vx, o.vy, o.vz), k = o.line ? min(2.6, 1 + v * .16) : 1; if (k > 1.05) Q.setFromUnitVectors(Z, V.set(o.vx / v, o.vy / v, o.vz / v)); else Q.identity(); S.set(s / Math.sqrt(k), s / Math.sqrt(k), s * k); } M.compose(V.set(o.x, o.y, o.z), Q, S); this.m.setMatrixAt(i, M); this.m.setColorAt(i, C.set(o.c)); });
    this.m.count = L.length; this.m.visible = !!L.length; if (L.length) { this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  }
}
/** vH＝離地高度：靠近地面時漸漸變透明，才不會被地板切出一條直邊；透明度加了看不見的微小抖動，避免一圈圈的色階。
 *  圓形平滑漸層的光暈、水霧、影子：顏色固定，只有透明度往外平滑變 0 */
class Soft {
  constructor(scene, n, flat, order) {
    this.flat = flat; const g = new T.PlaneGeometry(2, 2); if (flat) g.rotateX(-PI / 2); this.c = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aC', this.c);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: flat, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: {}, vertexShader: `attribute vec4 aC;varying vec4 vC;varying vec2 vU;varying float vH;void main(){vC=aC;vU=uv*2.-1.;vH=9.;${flat ? 'gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);' : 'vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*length(instanceMatrix[0].xyz);vH=(inverse(viewMatrix)*c).y-instanceMatrix[1].y;gl_Position=projectionMatrix*c;'}}`, fragmentShader: `varying vec4 vC;varying vec2 vU;varying float vH;void main(){float r=dot(vU,vU);if(r>=1.)discard;float a=vC.a*(1.-r)*(1.-r)*smoothstep(0.,.4,vH);a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.011*min(1.,a*12.);gl_FragColor=vec4(vC.rgb,a);\n#include <colorspace_fragment>\n}` });
    this.m = new T.InstancedMesh(g, m, n); this.m.frustumCulled = false; this.m.renderOrder = order; this.n = n; this.i = 0; scene.add(this.m);
  }
  begin() { this.i = 0; }
  put(x, y, z, sx, sz, c, a) { if (this.i >= this.n) return; C.set(c); M.makeScale(sx, sx, sz); M.elements[5] = this.flat ? sx : ground(x, z); M.elements[12] = x; M.elements[13] = y; M.elements[14] = z; this.m.setMatrixAt(this.i, M); this.c.setXYZW(this.i++, C.r, C.g, C.b, a); }
  end() { this.m.count = this.i; this.m.visible = this.i > 0; this.m.instanceMatrix.needsUpdate = this.c.needsUpdate = true; }
}
/** 水柱、風：沿著 +Z 長 1 的管子，形狀和流動在 shader 裡算 */
function tube(wind) {
  const g = new T.CylinderGeometry(1, 1, 1, wind ? 20 : 12, 24, true); g.rotateX(PI / 2); g.translate(0, 0, .5);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: wind ? T.DoubleSide : T.FrontSide, uniforms: { t: { value: 0 }, len: { value: 1 }, sag: { value: 0 }, open: { value: 1 }, col: { value: new T.Color(wind ? '#dff1ff' : '#58c1ff') }, hot: { value: new T.Color(wind ? '#ffffff' : '#f2fbff') } },
    vertexShader: `uniform float t,len,sag,open;varying float vZ;varying vec3 vN;varying vec3 vE;varying float vA;void main(){vec3 p=position;float z=p.z;vZ=z;vA=atan(p.y,p.x);float r=${wind ? 'mix(.07,.42,z)*(1.+.06*sin(z*14.-t*16.))' : '(.022+.075*z*z*min(1.,len*.3))*(1.+.16*sin(z*len*9.-t*46.)+.1*sin(z*len*17.-t*63.+1.))'};r*=open;p.xy*=r;p.z*=len;vec4 w=modelMatrix*vec4(p,1.);w.y-=sag*z*z;vec4 v=viewMatrix*w;vN=normalize(mat3(modelViewMatrix)*vec3(normal.xy/max(r,.001),0.));vE=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform float t,len,open;uniform vec3 col,hot;varying float vZ;varying vec3 vN;varying vec3 vE;varying float vA;void main(){float f=abs(dot(normalize(vN),vE));${wind ? 'float s=.5+.5*sin(vA*2.+vZ*13.-t*17.);s=smoothstep(.45,1.,s);float a=s*.5*smoothstep(0.,.12,vZ)*(1.-smoothstep(.55,1.,vZ))*smoothstep(.0,.45,f);gl_FragColor=vec4(mix(col,hot,s),a*open);' : 'float k=.5+.5*sin(vZ*len*6.-t*40.);vec3 c=mix(col,hot,smoothstep(.35,.95,f)*.55+k*.2);float a=mix(.82,.5,vZ)*smoothstep(0.,.35,f);gl_FragColor=vec4(c,a*open);'}\n#include <colorspace_fragment>\n}` });
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; return o;
}
const WATER = ['#6ccbff', '#a5e2ff', '#e6f8ff'], FOAM = ['#ffffff', '#fdeefa', '#f3f0ff'], PARTY = ['#ff4b3a', '#ffc62e', '#ff8a2a', '#ffe9a8', '#ff7bb0'];
const one = l => l[random() * l.length | 0];
export class Fx {
  constructor(scene) {
    this.scene = scene; const ball = d => new T.IcosahedronGeometry(1, d); this.k = 1; this.t = 0; this.jets = new Map(); this.shake = 0;
    this.solid = new Pool(scene, ball(3), new T.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0 }), 420); this.foam = new Pool(scene, ball(3), new T.MeshLambertMaterial({ emissive: '#d9c6e6', emissiveIntensity: .35 }), 420);
    this.drop = new Pool(scene, ball(2), new T.MeshBasicMaterial({ transparent: true, opacity: .86 }), 520); this.drop.m.renderOrder = 4; this.paper = new Pool(scene, new T.PlaneGeometry(1.5, 1), new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: '#553311', emissiveIntensity: .4 }), 260);
    this.shade = new Soft(scene, 90, true, 1); this.mist = new Soft(scene, 120, false, 5); this.puffs = []; this.spots = [];
  }
  n(v) { return max(1, Math.round(v * this.k)); }
  /** 噴出來的東西：o 噴嘴、d 方向、h 命中（sim 的 trace 結果）、len 長度 */
  jet(dt, t, o, h, far) {
    let j = this.jets.get(t.id); if (!j) { j = { m: t.kind === 'foam' ? null : tube(t.kind === 'dryer'), open: 0, acc: 0 }; if (j.m) this.scene.add(j.m); this.jets.set(t.id, j); } j.seen = true; j.open = min(1, j.open + dt * 7); const dx = h.x - o.x, dy = h.y - o.y, dz = h.z - o.z, L = hypot(dx, dy, dz) || .01, hit = !!h.k; j.acc += dt; const every = r => { const n = Math.floor(j.acc * r * this.k); return n; };
    if (j.m) { const u = j.m.material.uniforms; j.m.position.copy(o); j.m.quaternion.setFromUnitVectors(Z, V.set(dx / L, dy / L, dz / L)); const l = L * j.open; u.t.value = this.t; u.len.value = l; u.open.value = j.open; u.sag.value = hit ? 0 : L * .11; j.m.scale.set(1, 1, 1); }
    if (t.kind === 'water') { const n = every(90); if (n) { j.acc = 0; for (let i = 0; i < n; i++) { const p = hit ? 1 : R(.8, 1), s = hit ? 1 : .3; this.drop.add({ x: o.x + dx * p, y: o.y + dy * p - (hit ? 0 : L * .1), z: o.z + dz * p, vx: -dx / L * R(.4, 2.4) * s + R(-1.7, 1.7), vy: R(.2, 2.7), vz: -dz / L * R(.4, 2.4) * s + R(-1.7, 1.7), r: R(.018, .045), life: R(.35, .7), c: one(WATER), line: true, die: true }); } if (hit && random() < .5) this.puff(h.x, h.y, h.z, R(.16, .3), '#d8f3ff', .4, .32); } }
    else if (t.kind === 'foam') { const n = every(46); if (n) { j.acc = 0; for (let i = 0; i < n; i++) { const v = R(8, 11), T0 = L / v, a = R(0, 6.3), q = R(0, .11), sx = cos(a) * q; this.foam.add({ x: o.x + sx * (dz / L), y: o.y + sin(a) * q, z: o.z - sx * (dx / L), vx: dx / L * v + R(-.45, .45), vy: dy / L * v + R(-.3, .5), vz: dz / L * v + R(-.45, .45), g: .8, r: R(.035, .085), grow: .7, life: T0 * R(.92, 1.04) + .06, c: one(FOAM), floor: false, pop: true }); if (hit && random() < .45) this.foam.add({ x: h.x + R(-.1, .1), y: h.y + R(-.1, .1), z: h.z + R(-.1, .1), vx: -dx / L * R(.2, 1) + R(-.6, .6), vy: R(0, 1.1), vz: -dz / L * R(.2, 1) + R(-.6, .6), g: 2.4, drag: 1.6, r: R(.05, .11), life: R(.5, 1.1), c: one(FOAM), pop: true }); } } }
    else { const n = every(9); if (n) { j.acc = 0; if (hit && h.k === 'floor') this.puff(h.x, h.y + .1, h.z, R(.25, .5), '#eef7ff', .3, .4); } }
  }
  puff(x, y, z, r, c, a, life, vy = .4) { if (this.puffs.length > 90) this.puffs.shift(); this.puffs.push({ x, y, z, r, c, a, life, t: 0, vy }); }
  burst(n, f) { for (let i = 0; i < this.n(n); i++) f(i, i / n * 2 * PI); }
  /** 泥巴濺開 */
  mud(x, y, z, big = 1) { this.burst(20 * big, (i, a) => this.solid.add({ x, y, z, vx: sin(a) * R(.6, 3), vy: R(.5, 3.4), vz: cos(a) * R(.6, 3), r: R(.03, .085), life: R(.5, 1), c: i % 3 ? DIRT : '#7d5432', line: true })); }
  /** 地上的泥印，慢慢縮小不見 */
  spot(x, y, z) { if (this.spots.length > 26) this.spots.shift(); const l = [[0, 0, R(.26, .36)]]; for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(-.3, .3), d = R(.3, .46); l.push([sin(a) * d, cos(a) * d, R(.07, .15)]); } const g = new T.Group(); for (const [a, b, r] of l) { const m = new T.Mesh(Fx.disc ||= new T.CircleGeometry(1, 26).rotateX(-PI / 2), Fx.ink ||= new T.MeshLambertMaterial({ color: DIRT, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.set(a, 0, b); m.scale.setScalar(r); g.add(m); } g.position.set(x, y + .012, z); this.scene.add(g); this.spots.push({ g, t: 0 }); }
  event(e) {
    const { x, y, z } = e; switch (e.t) {
      case 'splat': this.mud(x, y, z); if (e.on === 'floor') this.spot(x, ground(x, z), z); break; case 'kick': this.mud(x, y, z, .5); break;
      case 'shake': this.burst(70, (i, a) => { const v = R(3, 6.5), o = { x: x + sin(a) * .7, y: y + R(-.3, .4), z: z + cos(a) * .7, vx: sin(a) * v, vy: R(.6, 3.6), vz: cos(a) * v, life: R(.6, 1.1), line: true }; if (e.mud && i % 3) this.solid.add({ ...o, r: R(.035, .08), c: DIRT }); else this.drop.add({ ...o, r: R(.025, .055), c: one(WATER), die: true }); }); break;
      case 'land': this.burst(12, (i, a) => this.puff(x + sin(a) * 1.3, y + .15, z + cos(a) * 1.5, R(.3, .5), '#cdb495', .5, .7, .5)); this.shake = .5; break;
      case 'step': this.burst(16, (i, a) => this.foam.add({ x: x + sin(a) * .9, y: y + R(-.2, .5), z: z + cos(a) * 1.3, vx: sin(a) * 1.4, vy: R(1, 2.4), vz: cos(a) * 1.4, g: 3, r: R(.04, .08), life: .8, c: one(['#fff', '#ffe9a8', '#bfe9ff']) })); break;
      case 'reveal': this.burst(60, (i, a) => this.solid.add({ x: x + sin(a) * .5, y: R(.5, 1.9), z: z + cos(a) * .8, vx: sin(a) * R(1, 4), vy: R(1, 4), vz: cos(a) * R(1, 4), r: R(.08, .2), life: R(.9, 1.6), c: i % 2 ? '#8a5a34' : '#9c6a40' })); break;
      case 'reg': this.burst(110, (i, a) => this.paper.add({ x: x + sin(a) * .5, y: y + .5, z: z + cos(a) * .5, vx: sin(a) * R(.6, 3.4), vy: R(3.2, 7), vz: cos(a) * R(.6, 3.4), g: 4.4, drag: 1.1, r: R(.05, .085), life: R(1.8, 3.2), c: one(PARTY), flat: true, sx: R(4, 11), sy: R(3, 9), o: R(0, 6) })); if (e.kind === 9) this.burst(26, (i, a) => this.solid.add({ x: x + sin(a) * .4, y: R(.4, 1.6), z: z + cos(a) * .7, vx: sin(a) * R(.2, 1.2), vy: R(0, 1), vz: cos(a) * R(.2, 1.2), r: R(.05, .12), life: R(.7, 1.3), c: '#f6ead0' })); this.puff(x, y, z, 1.7, '#ffe08a', .55, .7, .2); break;
      case 'left': this.burst(8, (i, a) => this.puff(x + sin(a) * .5, y - .4, z + cos(a) * .5, R(.3, .5), '#e9ddc8', .5, .6)); break;
      case 'pick': case 'catch': case 'steal': if (x !== undefined) this.puff(x, y, z, .55, e.t === 'steal' ? '#ffb347' : '#fff3c4', .5, .28, 0); break; case 'bounce': this.puff(x, y, z, .35, '#ffffff', .6, .25, 0); break;
    }
  }
  /** shadows＝[{x,y,z,rx,rz,a}] */
  update(dt, shadows, glows = []) {
    this.t += dt; this.shake = max(0, this.shake - dt * 1.6); for (const [k, j] of this.jets) { if (!j.seen) { if (j.m) { this.scene.remove(j.m); j.m.geometry.dispose(); j.m.material.dispose(); } this.jets.delete(k); } else j.seen = false; }
    for (const p of [this.solid, this.foam, this.drop, this.paper]) p.update(dt);
    this.shade.begin(); for (const s of shadows) this.shade.put(s.x, s.y + .015, s.z, s.rx, s.rz ?? s.rx, '#1c2733', s.a ?? .42); this.shade.end();
    this.mist.begin(); this.puffs = this.puffs.filter(p => { p.t += dt; const q = p.t / p.life; if (q >= 1) return false; this.mist.put(p.x, p.y + p.vy * p.t, p.z, p.r * (.7 + .6 * q), 1, p.c, p.a * (1 - q) * min(1, q * 8)); return true; }); for (const g of glows) this.mist.put(g.x, g.y, g.z, g.r, 1, g.c, g.a); this.mist.end();
    this.spots = this.spots.filter(s => { s.t += dt; const q = s.t < .12 ? .5 + s.t / .24 : s.t > 9 ? max(0, 1 - (s.t - 9) / 3) : 1; s.g.scale.set(q || .001, 1, q || .001); if (s.t > 12) { this.scene.remove(s.g); return false; } return true; });
  }
}
