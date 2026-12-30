// 特效：全部用程式畫的純色模型和平滑漸層，沒有貼圖，所以不會有雜點或方形邊。
import * as T from 'three';
import { ground } from './sim.js';
import { DIRT } from './view_sheep.js';
import { SPRAY, PAD } from './config.js';

const { sin, cos, PI, abs, min, max, exp, random, hypot } = Math, R = (a, b) => a + random() * (b - a), C = new T.Color(), V = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), Z = new T.Vector3(0, 0, 1);
/** 一池粒子：每顆有位置、速度、大小、壽命；超過上限就蓋掉最舊的 */
class Pool {
  constructor(scene, geo, mat, n) { this.m = new T.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.m.count = 0; this.n = n; this.l = []; scene.add(this.m); this.m.setColorAt(0, C.set('#fff')); }
  add(o) { if (this.l.length >= this.n) this.l.shift(); this.l.push({ t: 0, vx: 0, vy: 0, vz: 0, g: 9.8, drag: 0, life: 1, r: .05, grow: 0, ...o }); }
  update(dt, cam) {
    const L = this.l; let k = 0; for (const o of L) { o.t += dt; if (o.t >= o.life) { o.end?.(o); continue; } o.vy -= o.g * dt; const f = o.drag ? exp(-o.drag * dt) : 1; o.vx *= f; o.vy *= f; o.vz *= f; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.floor !== false) { const y = ground(o.x, o.z) + o.r * .5; if (o.y < y) { if (o.die) { o.end?.(o); continue; } o.y = y; o.vy = abs(o.vy) * .15; o.vx *= .6; o.vz *= .6; } } L[k++] = o; } L.length = k;
    L.forEach((o, i) => { const q = o.t / o.life, s = o.r * (1 + o.grow * q) * (o.pop ? min(1, o.t / .08) : 1) * (o.keep ? 1 + .06 * sin(o.t * 9 + o.x * 9) + (q > .93 ? (q - .93) * 4 : 0) : q > .7 ? max(.001, (1 - q) / .3) : 1); if (o.flat) { Q.setFromEuler(E.set(o.t * o.sx + o.o, o.t * o.sy, o.o)); S.set(s, s, s); } else { const v = hypot(o.vx, o.vy, o.vz), k = o.line ? min(2.6, 1 + v * .16) : 1; if (k > 1.05) Q.setFromUnitVectors(Z, V.set(o.vx / v, o.vy / v, o.vz / v)); else Q.identity(); S.set(s / Math.sqrt(k), s / Math.sqrt(k), s * k); } M.compose(V.set(o.x, o.y, o.z), Q, S); this.m.setMatrixAt(i, M); this.m.setColorAt(i, C.set(o.c)); });
    this.m.count = L.length; this.m.visible = !!L.length; if (L.length) { this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  }
}
/** vH＝離地高度：靠近地面時漸漸變透明，才不會被地板切出一條直邊；透明度加了看不見的微小抖動，避免一圈圈的色階。
 *  圓形平滑漸層的光暈、水霧、影子：顏色固定，只有透明度往外平滑變 0 */
class Soft {
  constructor(scene, n, flat, order, mode = 'soft') {
    this.flat = flat; const g = new T.PlaneGeometry(2, 2); if (flat) g.rotateX(-PI / 2); this.c = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aC', this.c);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: flat, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: {}, vertexShader: `attribute vec4 aC;varying vec4 vC;varying vec2 vU;varying float vH;void main(){vC=aC;vU=uv*2.-1.;vH=9.;${flat ? 'gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);' : 'vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*length(instanceMatrix[0].xyz);vH=(inverse(viewMatrix)*c).y-instanceMatrix[1].y;gl_Position=projectionMatrix*c;'}}`, fragmentShader: `varying vec4 vC;varying vec2 vU;varying float vH;void main(){float r=dot(vU,vU);if(r>=1.)discard;${{ ring: 'float q=sqrt(r),b=(q-.72)/.085,s=(1.-r)*(1.-r);float a=vC.a*min(1.,exp(-b*b)+.42*s+.5*exp(-b*b*.12)*s);', wave: 'float q=sqrt(r),b=(q-.8)/.1;float a=vC.a*(exp(-b*b)*(1.-smoothstep(.9,1.,q))+.16*smoothstep(.2,.8,q)*(1.-smoothstep(.8,.9,q)))*smoothstep(0.,.25,vH);', pool: 'float q=sqrt(r);float a=vC.a*(1.-smoothstep(.7,.98,q));vec2 h=vU-vec2(-.28,-.34);float g=exp(-dot(h,h)*9.)*.55+exp(-pow((q-.74)/.1,2.))*.35;' }[mode] || 'float a=vC.a*(1.-r)*(1.-r)*smoothstep(0.,.4,vH);'}a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.011*min(1.,a*12.);gl_FragColor=vec4(${mode === 'pool' ? 'mix(vC.rgb,vec3(.93,.985,1.),g)' : 'vC.rgb'},a);\n#include <colorspace_fragment>\n}` });
    this.m = new T.InstancedMesh(g, m, n); this.m.frustumCulled = false; this.m.renderOrder = order; this.n = n; this.i = 0; scene.add(this.m);
  }
  begin() { this.i = 0; }
  put(x, y, z, sx, sz, c, a) { if (this.i >= this.n) return; C.set(c); M.makeScale(sx, sx, sz); M.elements[5] = this.flat ? sx : ground(x, z); M.elements[12] = x; M.elements[13] = y; M.elements[14] = z; this.m.setMatrixAt(this.i, M); this.c.setXYZW(this.i++, C.r, C.g, C.b, a); }
  end() { this.m.count = this.i; this.m.visible = this.i > 0; this.m.instanceMatrix.needsUpdate = this.c.needsUpdate = true; }
}
/** 水柱、風：沿著 +Z 的管子，形狀、流動都在 shader 裡算。
 *  水柱很粗：邊緣藍、中間白的平滑漸層，一節一節往前衝。自己噴的時候準心附近變透明，看得到羊身上洗到哪裡 */
const NOISE = '(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.012', EYE = { value: new T.Vector3(1, 1, 1) };
function tube(wind) {
  const g = new T.CylinderGeometry(1, 1, 1, wind ? 28 : 24, 40, true); g.rotateX(PI / 2); g.translate(0, 0, .5);
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: wind ? T.DoubleSide : T.FrontSide, uniforms: { eye: EYE, t: { value: 0 }, len: { value: 1 }, sag: { value: 0 }, open: { value: 1 }, own: { value: 0 }, r0: { value: .06 }, r1: { value: wind ? SPRAY.wind : SPRAY.water } },
    vertexShader: `uniform float t,len,sag,open,r0,r1;varying float vZ;varying vec3 vN;varying vec3 vE;varying vec3 vX;varying vec2 vR;varying float vD;void main(){vX=normalize(mat3(modelViewMatrix)*vec3(0.,0.,1.));vec3 p=position;float z=p.z,d=z*len;vZ=z;vR=p.xy;float vA=atan(p.y,p.x);float r=${wind ? 'mix(r0,r1,pow(z,.8))*(1.+.09*sin(d*4.6-t*15.))' : 'mix(r0,r1,smoothstep(-.1,1.1,d))*(1.+.13*sin(d*5.2-t*27.)+.07*sin(d*9.7-t*41.+1.)+.05*sin(vA*3.+d*3.-t*9.))'};r*=.35+.65*open;p.xy*=r;p.z*=len;vec4 w=modelMatrix*vec4(p,1.);w.y-=sag*z*z;vec4 v=viewMatrix*w;vN=normalize(mat3(modelViewMatrix)*vec3(normal.xy/max(r,.001),0.));vE=normalize(-v.xyz);vD=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: `uniform vec3 eye;uniform float t,len,open,own;varying float vZ;varying vec3 vN;varying vec3 vE;varying vec3 vX;varying vec2 vR;varying float vD;void main(){float vA=atan(vR.y,vR.x);vec3 E=vE-vX*dot(vE,vX);float f=abs(dot(normalize(vN),normalize(E+1e-5))),d=vZ*len,c0=length(gl_FragCoord.xy-eye.xy)/eye.z;float hole=mix(1.,mix(${SPRAY.clear.toFixed(2)},1.,smoothstep(.02,.055,c0)),own)*smoothstep(.5,1.6,vD);
      ${wind ? 'float s=smoothstep(.35,1.,.5+.5*sin(vA*3.+d*2.6-t*15.)),q=pow(.5+.5*sin(d*4.6-t*15.),5.);vec3 c=mix(vec3(.30,.66,.93),vec3(.93,.985,1.),clamp(s*.55+q*.6,0.,1.));float a=(s*.5+q*.62+.12)*smoothstep(0.,.1,vZ)*(1.-smoothstep(.62,1.,vZ))*smoothstep(0.,.4,f);' : 'float b=.5+.5*sin(d*5.2-t*27.),k=.5+.5*sin(vA*4.+d*2.2-t*13.);float w=smoothstep(.3,1.,f)*.62+b*.2+k*.16*f;vec3 c=mix(vec3(.02,.33,.86),vec3(.10,.62,1.),smoothstep(0.,.45,w));c=mix(c,vec3(.93,.985,1.),smoothstep(.42,.98,w));float a=smoothstep(.02,.4,f)*mix(.93,.6,smoothstep(.6,1.,vZ))*smoothstep(0.,.03,vZ)*(1.-smoothstep(.93,1.,vZ));'}
      a=a*hole*open;gl_FragColor=vec4(c,a+${NOISE}*min(1.,a*12.));\n#include <colorspace_fragment>\n}` });
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; return o;
}
/** 水珠、亮片：邊緣是原本的顏色，中間漸漸變亮，加一個小亮點 */
const dropMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 vN;varying vec3 vE;varying vec3 vC;void main(){mat4 m=modelViewMatrix*instanceMatrix;vec4 v=m*vec4(position,1.);vN=normalize(mat3(viewMatrix)*(mat3(instanceMatrix)*normal));vE=normalize(-v.xyz);vC=instanceColor;gl_Position=projectionMatrix*v;}', fragmentShader: `varying vec3 vN;varying vec3 vE;varying vec3 vC;void main(){vec3 n=normalize(vN);float f=max(0.,dot(n,normalize(vE)));vec3 c=mix(vC,vec3(1.),.5*f*f*(.6+.4*n.y));c=mix(c,vec3(1.),smoothstep(.88,.97,dot(n,normalize(vec3(-.4,.6,.7)))));gl_FragColor=vec4(c,.9*smoothstep(0.,.3,f));\n#include <colorspace_fragment>\n}` });
/** 透明的大泡泡：中間透、邊緣亮，帶一點粉藍漸層 */
const bubbleMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 vN;varying vec3 vE;varying vec3 vC;void main(){mat4 m=modelViewMatrix*instanceMatrix;vec4 v=m*vec4(position,1.);vN=normalize(mat3(m)*normal);vE=normalize(-v.xyz);vC=instanceColor;gl_Position=projectionMatrix*v;}', fragmentShader: `varying vec3 vN;varying vec3 vE;varying vec3 vC;void main(){vec3 n=normalize(vN);float f=max(0.,dot(n,normalize(vE))),e=pow(1.-f,1.8);vec3 c=mix(vec3(1.),mix(vC,vec3(.62,.84,1.),.5+.5*n.y),.3+.7*e);float h=smoothstep(.93,.98,dot(n,normalize(vec3(-.45,.6,.66))));float a=mix(.3+.62*e,1.,h);gl_FragColor=vec4(mix(c,vec3(1.),h),a+${NOISE});\n#include <colorspace_fragment>\n}` });
const WATER = ['#2fa4ff', '#62c4ff', '#a9e4ff', '#eafaff'], FOAM = ['#ffffff', '#fdeefa', '#f3f0ff'], BUB = ['#ff5cb8', '#a873ff', '#ff8fd0', '#4fb4ff'], PARTY = ['#ff4b3a', '#ffc62e', '#ff8a2a', '#ffe9a8', '#ff7bb0'];
const one = l => l[random() * l.length | 0];
export class Fx {
  constructor(scene) {
    this.scene = scene; const ball = d => new T.IcosahedronGeometry(1, d); this.k = 1; this.t = 0; this.jets = new Map(); this.shake = 0;
    this.solid = new Pool(scene, ball(3), new T.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0 }), 420); this.foam = new Pool(scene, ball(3), new T.MeshLambertMaterial({ emissive: '#d9c6e6', emissiveIntensity: .35 }), 420);
    this.drop = new Pool(scene, ball(2), dropMat(), 520); this.drop.m.renderOrder = 4; this.paper = new Pool(scene, new T.PlaneGeometry(1.5, 1), new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: '#553311', emissiveIntensity: .4 }), 260);
    this.shade = new Soft(scene, 90, true, 1); this.mist = new Soft(scene, 120, false, 5); this.ring = new Soft(scene, 8, true, 2, 'ring'); this.flat = new Soft(scene, 40, true, 3, 'wave'); this.wave = new Soft(scene, 50, false, 6, 'wave'); this.wet = new Soft(scene, 34, true, 1, 'pool'); this.bub = new Pool(scene, ball(3), bubbleMat(), 240); this.bub.m.renderOrder = 5; this.waves = []; this.pools = []; this.puffs = []; this.spots = [];
  }
  /** 畫面中心和高度（像素）：水柱靠近準心時要變透明 */
  eye(r) { const v = r.getDrawingBufferSize(this.sz ||= new T.Vector2()); EYE.value.set(v.x / 2, v.y / 2, v.y); }
  /** 擴散的圈：flat＝平貼地面，不然就正對鏡頭 */
  hoop(x, y, z, r, c, a = .9, life = .42, flat = false) { if (this.waves.length > 80) this.waves.shift(); this.waves.push({ x, y, z, r, c, a, life, flat, t: 0 }); }
  /** 地上的水窪：噴在附近會慢慢變大，幾秒後乾掉。靠近台子邊緣就縮小，不會懸空 */
  puddle(x, z) {
    const o = this.pools.find(p => hypot(p.x - x, p.z - z) < .55); if (o) { o.t = min(o.t, .5); o.big = min(1.15, o.big + .05); return; } if (this.pools.length >= 34) this.pools.shift(); const e = min(abs(abs(x) - PAD.hx), abs(abs(z) - PAD.hz)), near = abs(x) < PAD.hx + 1.2 && abs(z) < PAD.hz + 1.2; this.pools.push({ x, z, y: ground(x, z), big: .5, r: 0, max: near ? max(.2, e * .95) : 2, t: 0, s: R(.75, 1) });
  }
  /** 大水泵冒的水氣和接頭噴的水珠 */
  steam(x, y, z, h) { this.puff(x + R(-.2, .2), y, z + R(-.2, .2), R(.3, .5), '#f1faff', .5, .9, .9); if (random() < this.k) this.drop.add({ x: h.x, y: h.y, z: h.z, vx: R(.3, 1.4), vy: R(.5, 1.8), vz: R(-1, 1), r: R(.02, .045), life: .6, c: one(WATER), line: true, die: true }); }
  n(v) { return max(1, Math.round(v * this.k)); }
  /** 噴出來的東西：o 噴嘴、h 命中（沒命中時 h.k 是空的）、own＝自己噴的、r＝工具放大倍率 */
  jet(dt, t, o, h, { own = false, r = 1 } = {}) {
    let j = this.jets.get(t.id); if (!j) { j = { m: t.kind === 'foam' ? null : tube(t.kind === 'dryer'), open: 0, acc: 0, w: 0 }; if (j.m) this.scene.add(j.m); this.jets.set(t.id, j); } j.seen = true; j.open = min(1, j.open + dt * 7); const dx = h.x - o.x, dy = h.y - o.y, dz = h.z - o.z, L = hypot(dx, dy, dz) || .01, X = dx / L, Y = dy / L, Z0 = dz / L, hit = !!h.k; j.acc += dt; j.w -= dt; const every = q => Math.floor(j.acc * q * this.k), by = own ? .6 : 1;
    if (j.m) { const u = j.m.material.uniforms; j.m.position.copy(o); j.m.quaternion.setFromUnitVectors(Z, V.set(X, Y, Z0)); u.t.value = this.t % 100; u.len.value = L * j.open; u.open.value = j.open; u.own.value = own ? 1 : 0; if (t.kind === 'water') u.r1.value = own ? SPRAY.own : SPRAY.water; u.r0.value = (t.kind === 'dryer' ? .1 : .05) * r; u.sag.value = hit ? 0 : L * .11; }
    if (t.kind === 'water') {
      const n = every(130); if (n) { j.acc = 0; for (let i = 0; i < n; i++) {
        const w = random(); if (w < .3) { const p = R(.08, .95), a = R(0, 6.3), q = SPRAY.water * min(1, p * L / 1.9) * .9; this.drop.add({ x: o.x + dx * p + cos(a) * q * Z0, y: o.y + dy * p + sin(a) * q, z: o.z + dz * p - cos(a) * q * X, vx: X * R(3, 7) + R(-.8, .8), vy: Y * 5 + R(0, 1.8), vz: Z0 * R(3, 7) + R(-.8, .8), r: R(.03, .085), life: R(.3, .6), c: one(WATER), line: true, die: true }); }   // 沿路甩出來的大水滴
        else if (w < .42) this.drop.add({ x: o.x, y: o.y, z: o.z, vx: X * R(1, 4) + R(-1.5, 1.5), vy: Y * 2 + R(-.3, 2), vz: Z0 * R(1, 4) + R(-1.5, 1.5), r: R(.02, .05), life: R(.2, .4), c: one(WATER), line: true, die: true });   // 槍口水花
        else { const p = hit ? .98 : R(.85, 1), s = hit ? 1 : .35, a = R(0, 6.3), v = R(1.8, 5.6) * s; this.drop.add({ x: o.x + dx * p, y: o.y + dy * p - (hit ? 0 : L * .1), z: o.z + dz * p, vx: -X * R(.3, 2) * s + cos(a) * v * (abs(Z0) + .3), vy: abs(sin(a)) * v * .9 + R(.2, 1.4), vz: -Z0 * R(.3, 2) * s - cos(a) * v * (abs(X) + .3), r: R(.035, .13), life: R(.4, .85), c: one(WATER), line: true, die: true, end: random() > .2 ? null : q => this.puddle(q.x, q.z) }); } } }
      if (j.w < 0) { j.w = .11; this.puff(o.x + X * .12, o.y + Y * .12, o.z + Z0 * .12, .2 + .05 * r, '#dcf4ff', .55, .2, 0); if (hit) { this.puff(h.x, h.y, h.z, R(.35, .6), '#cfeeff', .42 * by, .45); this.hoop(h.x, h.y, h.z, R(1, 1.4), '#8fd6ff', .55, .45); if (h.k === 'floor') this.hoop(h.x, ground(h.x, h.z) + .04, h.z, R(.9, 1.3), '#ffffff', .85, .5, true); else this.hoop(h.x - X * .1, h.y - Y * .1, h.z - Z0 * .1, R(.5, .85), '#f2fbff', .8 * by, .38); this.puddle(h.x + R(-.35, .35) - X * .3, h.z + R(-.35, .35) - Z0 * .3); } }
    } else if (t.kind === 'foam') {
      const n = every(80); if (n) { j.acc = 0; for (let i = 0; i < n; i++) {
        const v = R(6.5, 11), T0 = L / v, a = R(0, 6.3), q = R(0, .13) * r, sx = cos(a) * q, big = random(), P = { x: o.x + sx * Z0, y: o.y + sin(a) * q, z: o.z - sx * X, vx: X * v + R(-.8, .8), vy: Y * v + R(-.5, .8), vz: Z0 * v + R(-.8, .8), g: .6, life: T0 * R(.9, 1.03) + .05, floor: false, pop: true }; if (big < .55) this.foam.add({ ...P, r: R(.035, .1), grow: .8, c: one(FOAM) }); else this.bub.add({ ...P, r: big > .9 ? R(.13, .2) : R(.05, .12), grow: .5, c: one(BUB) });
        if (hit && h.k !== 'floor' && random() < .34) { const b = R(0, 6.3), u = R(.05, .5); this.bub.add({ x: h.x + cos(b) * u * (abs(Z0) + .15) - X * .05, y: h.y + sin(b) * u * .8, z: h.z - cos(b) * u * (abs(X) + .15) - Z0 * .05, vx: 0, vy: -.05, vz: 0, g: 0, floor: false, pop: true, keep: true, life: R(.7, 2), c: one(BUB), end: q => this.plop(q), r: R(.05, .15) * (own ? .85 : 1) }); }   // 黏在羊身上，過一下才破掉
        if (hit && random() < .3) this.bub.add({ x: h.x, y: h.y, z: h.z, vx: -X * R(.3, 1.6) + R(-1.2, 1.2), vy: R(.3, 1.7), vz: -Z0 * R(.3, 1.6) + R(-1.2, 1.2), g: -.35, drag: 1.4, r: R(.04, .13), life: R(.8, 1.7), c: one(BUB), keep: true, pop: true, end: q => this.plop(q) }); } }
      if (j.w < 0) { j.w = .2; if (hit) this.puff(h.x, h.y, h.z, R(.35, .5), '#ffe6f6', .34 * by, .4); }
    } else {
      const n = every(26); if (n) { j.acc = 0; for (let i = 0; i < n; i++) { const p = R(0, .5), a = R(0, 6.3), q = R(.08, .4) * (p + .3), v = R(8, 13); this.drop.add({ x: o.x + dx * p + cos(a) * q * Z0, y: o.y + dy * p + sin(a) * q, z: o.z + dz * p - cos(a) * q * X, vx: X * v, vy: Y * v, vz: Z0 * v, g: 0, r: R(.012, .026), life: max(.08, (1 - p) * L / v), c: i % 2 ? '#ffffff' : '#a9ddff', line: true, floor: false }); } }   // 氣流線
      if (j.w < 0) { j.w = .13; if (hit) { this.hoop(h.x - X * .1, max(.25, h.y - Y * .1), h.z - Z0 * .1, R(.55, .9), '#e3f5ff', .6 * by, .36); if (h.k === 'floor') this.puff(h.x, h.y + .15, h.z, R(.35, .6), '#eef7ff', .4, .45); else if (h.k !== 'wall' && random() < .8) { const a = R(0, 6.3); this.foam.add({ x: h.x, y: h.y, z: h.z, vx: X * 1.5 + cos(a) * 1.6, vy: R(.6, 2), vz: Z0 * 1.5 + sin(a) * 1.6, g: 1.6, drag: 1.6, r: R(.03, .07), life: R(.6, 1.1), c: '#fff8ee' }); } } }
    }
  }
  /** 泡泡破掉：一圈小水珠 */
  plop(q) { if (random() > .5 * this.k + .2) return; this.hoop(q.x, q.y, q.z, q.r * 2, '#ffffff', .8, .16); for (let i = 0; i < 3; i++) { const a = R(0, 6.3); this.drop.add({ x: q.x, y: q.y, z: q.z, vx: cos(a) * 1.1, vy: sin(a) * 1.1 + .4, vz: R(-.8, .8), r: .014, life: .22, c: '#ffe3f5', floor: false }); } }
  /** 亮片：往外散開的彩色小球，換步驟、登記、搶到東西時用 */
  glitter(x, y, z, n, v, cs, r0 = .035) { this.burst(n, (i, a) => { const q = R(.5, 1) * v, e = R(-.3, 1.3); this.drop.add({ x, y, z, vx: sin(a) * q * cos(e), vy: sin(e) * q + 1, vz: cos(a) * q * cos(e), g: 5, drag: 1.2, r: R(r0, r0 * 2.1), life: R(.5, .95), c: one(cs), floor: false }); }); }
  puff(x, y, z, r, c, a, life, vy = .4) { if (this.puffs.length > 90) this.puffs.shift(); this.puffs.push({ x, y, z, r, c, a, life, t: 0, vy }); }
  burst(n, f) { for (let i = 0; i < this.n(n); i++) f(i, i / n * 2 * PI); }
  /** 泥巴濺開 */
  mud(x, y, z, big = 1) { if (big >= 1) { this.hoop(x, y, z, .95, '#8a5c36', .85, .3); this.puff(x, y, z, .7, '#8a5c36', .5, .3); } this.burst(38 * big, (i, a) => this.solid.add({ x, y, z, vx: sin(a) * R(.6, 3), vy: R(.5, 3.4), vz: cos(a) * R(.6, 3), r: R(.035, .12), life: R(.5, 1), c: i % 3 ? DIRT : '#7d5432', line: true })); }
  /** 地上的泥印，慢慢縮小不見 */
  spot(x, y, z) { if (this.spots.length > 26) this.spots.shift(); const l = [[0, 0, R(.26, .36)]]; for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(-.3, .3), d = R(.3, .46); l.push([sin(a) * d, cos(a) * d, R(.07, .15)]); } const g = new T.Group(); for (const [a, b, r] of l) { const m = new T.Mesh(Fx.disc ||= new T.CircleGeometry(1, 26).rotateX(-PI / 2), Fx.ink ||= new T.MeshLambertMaterial({ color: DIRT, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.set(a, 0, b); m.scale.setScalar(r); g.add(m); } g.position.set(x, y + .012, z); this.scene.add(g); this.spots.push({ g, t: 0 }); }
  event(e) {
    const { x, y, z } = e; switch (e.t) {
      case 'splat': this.mud(x, y, z); if (e.on === 'floor') this.spot(x, ground(x, z), z); break; case 'kick': this.mud(x, y, z, .5); break;
      case 'shake': this.hoop(x, y, z, 2.6, e.mud ? '#c9a27c' : '#eafaff', .9, .5); this.hoop(x, ground(x, z) + .05, z, 3.2, '#ffffff', .7, .6, true); this.burst(120, (i, a) => { const v = R(3, 6.5), o = { x: x + sin(a) * .7, y: y + R(-.3, .4), z: z + cos(a) * .7, vx: sin(a) * v, vy: R(.6, 3.6), vz: cos(a) * v, life: R(.6, 1.1), line: true }; if (e.mud && i % 3) this.solid.add({ ...o, r: R(.035, .08), c: DIRT }); else this.drop.add({ ...o, r: R(.03, .09), c: one(WATER), die: true, end: i % 6 ? null : q => this.puddle(q.x, q.z) }); }); break;
      case 'land': this.burst(12, (i, a) => this.puff(x + sin(a) * 1.3, y + .15, z + cos(a) * 1.5, R(.3, .5), '#cdb495', .5, .7, .5)); this.shake = .5; break;
      case 'step': this.hoop(x, ground(x, z) + .05, z, 3, '#ffe27a', 1, .7, true); this.hoop(x, y + .3, z, 2.3, '#fff3b8', .95, .5); this.glitter(x, y + .3, z, 46, 5.4, ['#ffd23c', '#fff1a8', '#ffffff', '#7fd8ff', '#ff9fd6']); this.burst(26, (i, a) => this.foam.add({ x: x + sin(a) * .9, y: y + R(-.2, .5), z: z + cos(a) * 1.3, vx: sin(a) * 1.4, vy: R(1, 2.4), vz: cos(a) * 1.4, g: 3, r: R(.04, .08), life: .8, c: one(['#fff', '#ffe9a8', '#bfe9ff']) })); break;
      case 'reveal': this.burst(60, (i, a) => this.solid.add({ x: x + sin(a) * .5, y: R(.5, 1.9), z: z + cos(a) * .8, vx: sin(a) * R(1, 4), vy: R(1, 4), vz: cos(a) * R(1, 4), r: R(.08, .2), life: R(.9, 1.6), c: i % 2 ? '#8a5a34' : '#9c6a40' })); break;
      case 'reg': this.hoop(x, ground(x, z) + .05, z, 4, '#ffd23c', 1, .9, true); this.hoop(x, y + .4, z, 3, '#ffe88a', 1, .6); this.glitter(x, y + .6, z, 60, 6.5, ['#ffd23c', '#fff1a8', '#ff7a5c', '#ffffff'], .04); this.burst(190, (i, a) => this.paper.add({ x: x + sin(a) * .5, y: y + .5, z: z + cos(a) * .5, vx: sin(a) * R(.6, 3.4), vy: R(3.2, 7), vz: cos(a) * R(.6, 3.4), g: 4.4, drag: 1.1, r: R(.05, .085), life: R(1.8, 3.2), c: one(PARTY), flat: true, sx: R(4, 11), sy: R(3, 9), o: R(0, 6) })); if (e.kind === 9) this.burst(26, (i, a) => this.solid.add({ x: x + sin(a) * .4, y: R(.4, 1.6), z: z + cos(a) * .7, vx: sin(a) * R(.2, 1.2), vy: R(0, 1), vz: cos(a) * R(.2, 1.2), r: R(.05, .12), life: R(.7, 1.3), c: '#f6ead0' })); this.puff(x, y, z, 1.7, '#ffe08a', .55, .7, .2); break;
      case 'left': this.hoop(x, .05, z, 2, '#fff0c2', .9, .55, true); this.glitter(x, y, z, 24, 4, ['#ffd23c', '#ffffff', '#ffb0d6']); this.burst(14, (i, a) => this.puff(x + sin(a) * .5, y - .4, z + cos(a) * .5, R(.3, .5), '#e9ddc8', .5, .6)); break;
      case 'pick': case 'catch': case 'steal': if (x === undefined) break; { const st = e.t === 'steal', c = st ? '#ff8a3c' : e.t === 'catch' ? '#7fe0ff' : '#ffe27a'; this.puff(x, y, z, st ? .9 : .65, st ? '#ffb347' : '#fff3c4', .55, .3, 0); this.hoop(x, y, z, st ? 1.7 : e.t === 'catch' ? 1.4 : 1, c, 1, .36); if (st) this.hoop(x, y, z, 1.1, '#fff1c9', 1, .5); if (e.t !== 'pick') this.glitter(x, y, z, st ? 34 : 24, st ? 5.4 : 4.2, st ? ['#ff6a3c', '#ffd23c', '#ffffff'] : ['#7fe0ff', '#ffffff', '#ffe27a']); } break;
    }
  }
  /** shadows＝[{x,y,z,rx,rz,a}] */
  update(dt, shadows, glows = [], rings = []) {
    this.ring.begin(); for (const r of rings) this.ring.put(r.x, r.y + .025, r.z, r.r, r.r, r.c, r.a); this.ring.end();
    this.t += dt; this.shake = max(0, this.shake - dt * 1.6); for (const [k, j] of this.jets) { if (!j.seen) { if (j.m) { this.scene.remove(j.m); j.m.geometry.dispose(); j.m.material.dispose(); } this.jets.delete(k); } else j.seen = false; }
    for (const p of [this.solid, this.foam, this.drop, this.paper, this.bub]) p.update(dt);
    this.wave.begin(); this.flat.begin(); this.waves = this.waves.filter(w => { w.t += dt; const q = w.t / w.life; if (q >= 1) return false; const e = 1 - (1 - q) * (1 - q), r = w.r * (.18 + .82 * e); (w.flat ? this.flat : this.wave).put(w.x, w.y, w.z, r, r, w.c, w.a * (1 - q) * min(1, q * 9)); return true; }); this.wave.end(); this.flat.end();
    this.wet.begin(); this.pools = this.pools.filter(p => { p.t += dt; if (p.t > 4.5) return false; const r = min(p.max, p.big * p.s); p.r += (r - p.r) * (1 - exp(-5 * dt)); this.wet.put(p.x, p.y + .018, p.z, p.r + .001, p.r * .86, '#4db8f5', .5 * (p.t > 2.6 ? 1 - (p.t - 2.6) / 1.9 : 1)); return true; }); this.wet.end();
    this.shade.begin(); for (const s of shadows) this.shade.put(s.x, s.y + .015, s.z, s.rx, s.rz ?? s.rx, '#1c2733', s.a ?? .42); this.shade.end();
    this.mist.begin(); this.puffs = this.puffs.filter(p => { p.t += dt; const q = p.t / p.life; if (q >= 1) return false; this.mist.put(p.x, p.y + p.vy * p.t, p.z, p.r * (.7 + .6 * q), 1, p.c, p.a * (1 - q) * min(1, q * 8)); return true; }); for (const g of glows) this.mist.put(g.x, g.y, g.z, g.r, 1, g.c, g.a); this.mist.end();
    this.spots = this.spots.filter(s => { s.t += dt; const q = s.t < .12 ? .5 + s.t / .24 : s.t > 9 ? max(0, 1 - (s.t - 9) / 3) : 1; s.g.scale.set(q || .001, 1, q || .001); if (s.t > 12) { this.scene.remove(s.g); return false; } return true; });
  }
}
