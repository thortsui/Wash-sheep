// 羊的外觀：台上那一隻（分區的土、泡泡、濕）和店裡的羊群（整群合批成幾次繪製）。花色都在 shader 裡算，不用貼圖。
import * as T from 'three';
import * as SK from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { get } from './assets.js';
import { ZONES, KINDS, K, HERD, PAD } from './config.js';
import { W, H, lookOf, stepOf } from './sim.js';
import { floorAt } from './deck.js';

const { sin, cos, PI, abs, min, max, exp } = Math, N = ZONES.length, clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const V = ([x, y, z]) => `vec3(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)})`, srgb = h => { const c = new T.Color(h); return V([c.r, c.g, c.b]); };
export const DIRT = '#6b4526';

/** 花色：kind 是圖鑑編號，p 是羊身上的位置（公尺） */
const COAT = `
vec3 rainbow(float t){t=fract(t)*6.;vec3 c[7];c[0]=${srgb('#ff5d5d')};c[1]=${srgb('#ffa23c')};c[2]=${srgb('#ffe14d')};c[3]=${srgb('#5fd36b')};c[4]=${srgb('#4fb4ff')};c[5]=${srgb('#a57bff')};c[6]=c[0];int i=int(t);vec3 a=c[0],b=c[1];for(int k=0;k<6;k++)if(k==i){a=c[k];b=c[k+1];}return mix(a,b,smoothstep(0.,1.,t-float(i)));}
float spot(vec3 p,vec3 c,float r){return 1.-smoothstep(r-.05,r+.05,length((p-c)*vec3(1.,1.,.92)));}
vec3 coat(float k,vec3 p){
 if(k<.5)return ${srgb('#fff6e6')};if(k<1.5)return ${srgb('#8d949d')};if(k<2.5)return ${srgb('#d8362a')};if(k<3.5)return ${srgb('#7a4a28')};
 if(k<4.5){float s=max(max(max(spot(p,vec3(.7,1.35,-.85),.42),spot(p,vec3(-.72,1.1,-.35),.46)),max(spot(p,vec3(.62,.95,.2),.34),spot(p,vec3(-.55,1.5,-1.2),.34))),max(max(spot(p,vec3(.1,1.95,-.35),.36),spot(p,vec3(-.3,1.85,.95),.3)),max(spot(p,vec3(.25,.95,-1.45),.34),spot(p,vec3(-.6,1.25,.45),.26))));return mix(${srgb('#fffaf0')},${srgb('#2b2724')},s);}
 if(k<5.5)return ${srgb('#ffbf1f')};if(k<6.5)return rainbow((p.z+1.6)/3.1*.98+p.y*.06);if(k<7.5)return ${srgb('#fff3e0')};
 if(k<8.5)return mix(${srgb('#ff8fc4')},${srgb('#ffd3ea')},smoothstep(.6,2.,p.y));if(k<9.5)return ${srgb('#fbf0d6')};if(k<10.5)return ${srgb('#8a5a34')};return ${srgb('#fff6e6')};}
`;
const WOOLY = 'smoothstep(.95,.55,position.z)';

/* ---------- 替代外形（素材還沒到或載入失敗） ---------- */
function ball(rx, ry, rz, x, y, z, seg = 14) { const g = new T.SphereGeometry(1, seg, seg * .7 | 0); g.scale(rx, ry, rz); g.translate(x, y, z); return g; }
const paint = (g, c = '#fff') => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new T.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
function spareGeo() {
  const strip = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
  const wool = mergeGeometries([ball(.76, .74, 1.05, 0, 1.17, -.42, 22), ball(.3, .2, .3, 0, 1.93, .95)].map(g => strip(paint(g)))), leg = (x, z) => { const g = new T.CylinderGeometry(.11, .1, .7, 8); g.translate(x, .35, z); return g; };
  const skin = mergeGeometries([ball(.3, .36, .45, 0, 1.55, 1.05), leg(-.32, .3), leg(.32, .3), leg(-.32, -.78), leg(.32, -.78)].map(g => strip(paint(g, '#efc9a4')))), eye = mergeGeometries([ball(.06, .07, .05, -.2, 1.62, 1.32, 8), ball(.06, .07, .05, .2, 1.62, 1.32, 8)].map(g => strip(paint(g, '#221a16')))); return { wool, skin, eye };
}
/** 模型 → { wool, skin, eye } 的靜止幾何（公尺、面向 +Z） */
function parts(name) { const A = get(name); if (!A) return spareGeo(); const o = {}; A.root.traverse(m => { if (!m.isMesh) return; const k = ['wool', 'skin', 'eye'].find(k => m.material.name.startsWith(k)) || m.material.name || 'body'; const g = m.geometry.clone(); if (!m.isSkinnedMesh) g.applyMatrix4(m.matrixWorld); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(a)) g.deleteAttribute(a); if (!g.attributes.color) paint(g); else { const c = g.attributes.color, f = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) f.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3); g.setAttribute('color', new T.BufferAttribute(f, 3)); } o[k] = g; }); return o; }

/* ================= 台上的羊 ================= */
/** 把分區髒汙加進材質。mode：wool 羊毛、skin 皮膚、costume 彩衣 */
function soak(m, U, mode) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uZ[${N}];uniform float uPuff;uniform vec4 uGust;uniform float uT;varying vec3 vZ;varying vec3 vP;const vec3 ZP[${N}]=vec3[${N}](${ZONES.map(V).join(',')});`)
      .replace('#include <begin_vertex>', `vec3 transformed=vec3(position);vP=position;{vec3 a=vec3(0.);float w=0.;for(int i=0;i<${N};i++){vec3 d=position-ZP[i];float k=exp(-dot(d,d)*6.5)+1e-5;a+=uZ[i]*k;w+=k;}vZ=a/w;}
      float fat=uPuff${mode === 'wool' ? '-vZ.z*.05' : '*.55'};${mode === 'skin' ? '' : `transformed+=(position-vec3(0.,1.17,-.42))*fat*${WOOLY};`}${mode === 'skin' ? '' : 'if(uGust.w>.01){vec3 d=position-uGust.xyz;float g=uGust.w*exp(-dot(d,d)*2.2);transformed+=normal*g*(.075*sin(uT*30.+position.y*13.+position.z*10.+position.x*6.)-.06);}'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vZ;varying vec3 vP;uniform float uKind;uniform float uShine;${COAT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${mode === 'wool' ? 'diffuseColor.rgb*=coat(uKind,vP);' : ''}
      diffuseColor.rgb*=1.-.3*vZ.z*(1.-vZ.x);diffuseColor.rgb=mix(diffuseColor.rgb,${srgb(DIRT)}*(.82+.22*smoothstep(.4,1.9,vP.y)),smoothstep(.12,.8,vZ.x)*${mode === 'wool' ? '1.' : '.88'});diffuseColor.rgb=mix(diffuseColor.rgb,${srgb('#fdf4ff')},smoothstep(.1,.85,vZ.y)*.8);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.28,max(vZ.z,vZ.y)*.8*(1.-vZ.x));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${mode === 'wool' ? `if(abs(uKind-5.)<.5)totalEmissiveRadiance+=${srgb('#ff9d00')}*(.28+.14*uShine)*(1.-smoothstep(.1,.7,vZ.x));` : ''}`);
  }; m.customProgramCacheKey = () => 'soak-' + mode; return m;
}
export class WashSheep {
  constructor(kind) {
    this.kind = kind; this.group = new T.Group(); this.pose = new T.Group(); this.group.add(this.pose); this.bare = false; this.t = 0; this.mix = Array.from({ length: N }, () => new T.Vector3(1, 0, 0)); this.puff = 0;
    this.U = { uZ: { value: this.mix }, uPuff: { value: 0 }, uKind: { value: kind }, uShine: { value: 0 }, uGust: { value: new T.Vector4() }, uT: { value: 0 } }; this.mats = []; this.build(); this.s = kind === K.mini ? .42 : 1; this.bubbles();
  }
  mat(mode, src) { const m = soak(new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0, normalMap: mode === 'wool' ? src?.normalMap || null : null, side: mode === 'costume' ? T.DoubleSide : T.FrontSide, transparent: true }), this.U, mode); if (src?.map) m.map = src.map; this.mats.push(m); return m; }
  build() {
    const A = get(this.kind === K.paper ? 'sheep_paper' : 'sheep'), B = this.B = {}; let sk = null;
    if (A) { const r = SK.clone(A.root); r.traverse(o => { if (o.isBone) B[o.name] = o; if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = true; if (o.isSkinnedMesh) sk ||= o; const n = o.material.name; if (n === 'eye') { o.material = o.material.clone(); o.material.transparent = true; this.mats.push(o.material); } else o.material = this.mat(n === 'wool' ? 'wool' : 'skin', o.material); }); this.pose.add(r); this.body = r; }
    else { const g = spareGeo(), r = this.body = new T.Group(); for (const k in g) { const m = new T.Mesh(g[k], k === 'eye' ? new T.MeshStandardMaterial({ vertexColors: true, transparent: true }) : this.mat(k)); if (k === 'eye') this.mats.push(m.material); r.add(m); } this.pose.add(r); }
    if (this.kind === K.lion) { const L = get('lion_costume'); let c = null; L?.root.traverse(o => { if (o.isMesh) c = o; }); if (c && sk && c.isSkinnedMesh) { const m = new T.SkinnedMesh(c.geometry, this.mat('costume', c.material)); m.frustumCulled = false; m.bind(sk.skeleton, sk.bindMatrix); sk.parent.add(m); } else { const g = paint(ball(.86, .7, 1.05, 0, 1.3, -.42), '#d8302a'), m = new T.Mesh(g, this.mat('costume')); this.body.add(m); } }
  }
  /** 泡泡：每一區一小群白色圓球，泡泡越多越大，看得出哪裡還沒抹到 */
  bubbles() {
    const m = this.foam = new T.InstancedMesh(new T.IcosahedronGeometry(1, 2), new T.MeshStandardMaterial({ color: '#ffffff', roughness: .25, emissive: '#e9d3f2', emissiveIntensity: .28, transparent: true }), N * 9); m.frustumCulled = false; this.mats.push(m.material); this.seat = []; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { const [x, y, z] = ZONES[i]; for (let j = 0; j < 9; j++) { let dx = r() - .5, dy = r() - .5, dz = r() - .5; const p = new T.Vector3(x + dx * .6, y + dy * .55, z + dz * .75); if (i < 11) { const c = new T.Vector3(0, 1.17, -.42), v = p.clone().sub(c), k = 1 / Math.sqrt((v.x / .78) ** 2 + (v.y / .76) ** 2 + (v.z / 1.06) ** 2); p.copy(c).addScaledVector(v, k); } else if (i === 11) p.set(dx * .5, 1.95 + abs(dy) * .15, .95 + dz * .3); else { p.set((j % 2 ? .3 : -.3) + dx * .2, .25 + abs(dy) * .7, z + dz * .2); } this.seat.push({ i, p, r: .09 + r() * .11, o: r() * 6 }); } }
    this.pose.add(m); this.c = new T.Matrix4();
  }
  /** 露出真面目：羊毛沒了，換成穿咖啡色衣服的人 */
  strip() { this.bare = true; this.body.visible = false; this.foam.visible = false; const A = get('fake_person'); this.B = {}; if (A) { const r = SK.clone(A.root); r.traverse(o => { if (o.isBone) this.B[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.material = o.material.clone(); this.mats.push(o.material); } }); this.pose.add(r); this.man = r; } else { const m = new T.Mesh(paint(ball(.32, .8, .28, 0, .82, 0), '#7a4a28'), new T.MeshStandardMaterial({ vertexColors: true })); this.pose.add(m); this.man = m; } }
  /** 吹風機吹到這一點：附近的羊毛會被吹得抖動 */
  gust(h) { this.group.updateMatrixWorld(); const p = this.pose.worldToLocal(new T.Vector3(h.x, h.y, h.z)); this.U.uGust.value.set(p.x, p.y, p.z, 1); }
  update(dt, w, fade = 1) {
    this.U.uGust.value.w *= exp(-9 * dt); this.U.uT.value = this.t % 60; this.t += dt; const t = this.t, B = this.B, g = this.group, G = w.st >= W.FLY ? 0 : floorAt(w.x, w.z); g.position.set(w.x, G + w.y, w.z); g.rotation.y = w.yaw; if (w.bare && !this.bare) this.strip(); let dry = 0, any = 0;
    for (let i = 0; i < N; i++) { const l = lookOf(w.v[i]), k = 1 - exp(-10 * dt), q = this.mix[i]; let d = l.dirt, a = l.wet; if (this.kind === K.paper) { const p = stepOf(w).p; d = 1 - p; a = clamp(p * 4); } q.x += (d - q.x) * k; q.y += (l.foam - q.y) * k; q.z += (a - q.z) * k; dry += clamp(w.v[i] - 3) / N; any += q.y; }
    const cheer = w.st === W.CHEER ? clamp(w.stT * 2.4) : 0, full = this.kind === K.candy ? .52 : .13; this.puff += ((dry * full * (.55 + .45 * cheer)) + (cheer ? .05 * sin(w.stT * 16) * exp(-w.stT * 2.5) : 0) - this.puff) * (1 - exp(-8 * dt)); this.U.uPuff.value = this.puff; this.U.uShine.value = sin(t * 3);
    for (const m of this.mats) { m.opacity = fade; m.transparent = fade < .98; }
    // 姿勢
    const P = this.pose; let roll = 0, sy = 1, sx = 1, look = sin(t * .9) * .28, nod = sin(t * 1.3) * .08, leg = 0; P.position.set(0, 0, 0); P.rotation.set(0, 0, 0);
    if (w.st === W.SHAKE) { const e = sin(clamp(w.stT / 1.2) * PI); roll = sin(w.stT * 42) * .16 * e; look = -roll * 2.4; } if (w.st === W.HOP) { sy = 1 + sin(clamp(w.stT / .5) * PI) * .08; } if (w.st === W.TURN) leg = sin(t * 14) * .35; if (w.st === W.RUN) leg = sin(t * 24) * .75; if (w.st === W.IDLE && w.stT < .35) sy = 1 - .16 * sin(w.stT / .35 * PI) * exp(-w.stT * 3); if (w.st === W.CHEER) { look = sin(t * 9) * .2; nod = -.18; }
    if (w.st === W.MELT) { const e = clamp(w.stT / 2), k = e * e * (3 - 2 * e); sy = 1 - k * .97; sx = 1 + k * .38; roll = sin(t * 7) * .05 * (1 - k); if (w.stT > 2.6) sx *= max(.001, 1 - (w.stT - 2.6) / .8); }
    // 快被甩飛時搖晃、撐開腿；飛出去翻滾；頭暈時東倒西歪；走回來腳步歪歪的
    const hot = w.hot > PAD.warn - 1 ? clamp((w.hot - PAD.warn + 1) / 1.6) : 0, lean = w.st < W.FLY && w.om ? clamp((abs(w.om) - 1.2) / 3) : 0; if (hot || lean) { roll += sin(t * 21) * .15 * hot + sin(t * 8) * .035 * lean; look = sin(t * 17) * .4 * hot + look * (1 - hot); nod -= .2 * hot; leg = sin(t * 26) * .3 * hot; } let pitch = 0, up = 0;
    if (w.st === W.FLY) { const k = clamp(w.stT / PAD.air); pitch = -k * PI * 2; up = 1.05 * this.s; leg = sin(t * 30) * .8; look = sin(t * 20) * .5; } if (w.st === W.DIZZY) { const e = 1 - .3 * clamp(w.stT / PAD.daze); roll = sin(t * 4.2) * .17 * e; look = sin(t * 5.1) * .7; nod = .15 + cos(t * 5.1) * .2; if (w.stT < .3) sy = 1 - .3 * sin(w.stT / .3 * PI); } if (w.st === W.BACK) { roll = sin(t * 5) * .12; leg = sin(t * 11) * .45; look = sin(t * 4) * .4; nod = .12; } if (w.st === W.JUMP) { sy = 1 + sin(clamp(w.stT / PAD.jump) * PI) * .1; leg = .5; }
    P.scale.set(this.s * sx, this.s * sy, this.s * sx); P.rotation.z = roll; if (up) { P.rotation.x = pitch; P.position.y = up * (1 - cos(pitch)); P.position.z = -up * sin(pitch); } const set = (n, a, v) => { if (B[n]) B[n].rotation[a] = v; };
    if (this.bare) { P.rotation.y = sin(t * 1.4) * .12; if (!up) P.position.y = w.st === W.CHEER ? 0 : abs(sin(t * 5)) * .015; } else { set('neck', 'y', look * .6); set('head', 'y', look * .6); set('neck', 'x', nod); set('tail_0', 'y', sin(t * 8) * .35); set('earL_0', 'z', sin(t * 2.3) * .12); set('earR_0', 'z', -sin(t * 2.3) * .12); set('frontUpperL', 'x', leg); set('backUpperR', 'x', leg); set('frontUpperR', 'x', -leg); set('backUpperL', 'x', -leg); }
    this.foam.visible = !this.bare && any > .02 && this.kind !== K.paper; if (this.foam.visible) { const c = this.c, E = c.elements; this.seat.forEach((s, j) => { const f = this.mix[s.i].y, r = s.r * f * (1.05 + .12 * sin(t * 2.2 + s.o)); c.makeScale(r, r, r); E[12] = s.p.x * (1 + this.puff); E[13] = s.p.y; E[14] = s.p.z; this.foam.setMatrixAt(j, c); }); this.foam.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.foam.dispose(); for (const m of this.mats) m.dispose(); }
}

/* ================= 羊群 ================= */
const MAX = HERD.max + 14;
/** 羊群材質：每隻的種類、泥巴、走路、透明度放在 aK（種類, 泥巴, 走路相位, 走路幅度）和 aA */
function crowdMat(mode, ghost) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, transparent: ghost, side: mode === 'costume' ? T.DoubleSide : T.FrontSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK;attribute float aA;attribute float part;varying vec4 vK;varying vec3 vP;varying float vA;varying float vS;')
      .replace('#include <begin_vertex>', `vec3 transformed=vec3(position);vP=position;vK=aK;vA=aA;vS=part;
      if(position.y<.75&&part>.5){float s=(position.x>0.?1.:-1.)*(position.z>-.2?1.:-1.);transformed.z+=(.75-position.y)*sin(aK.z)*s*aK.w;}
      ${mode === 'man' ? '' : `if(part<.5){float f=(abs(aK.x-8.)<.5?.42:.1);transformed+=(position-vec3(0.,1.17,-.42))*f*${WOOLY};}`}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vK;varying vec3 vP;varying float vA;varying float vS;${COAT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${mode === 'sheep' ? 'if(vS<.5)diffuseColor.rgb*=coat(vK.x,vP);' : ''}
      {float m=1.-smoothstep(vK.y*1.25-.12,vK.y*1.25+.12,length((vP-vec3(.35,1.3,-.2))*vec3(.8,.9,.6)));if(vS<1.5)diffuseColor.rgb=mix(diffuseColor.rgb,${srgb(DIRT)},m*step(.02,vK.y));}${ghost ? 'diffuseColor.a*=vA;' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${mode === 'sheep' ? `if(vS<.5&&abs(vK.x-5.)<.5)totalEmissiveRadiance+=${srgb('#ff9d00')}*(.3+.1*sin(vK.z*.5+vP.y*3.));` : ''}`);
  }; m.customProgramCacheKey = () => 'crowd-' + mode + ghost; return m;
}
class Batch {
  constructor(scene, geo, mode, ghost, max) { const g = geo.clone(); this.k = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a = new T.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('aK', this.k); g.setAttribute('aA', this.a); this.m = new T.InstancedMesh(g, crowdMat(mode, ghost), max); this.m.frustumCulled = false; this.m.castShadow = !ghost; this.m.count = 0; this.m.renderOrder = ghost ? 3 : 0; this.max = max; this.n = 0; scene.add(this.m); }
  begin() { this.n = 0; }
  add(M, kind, mud, ph, amp, a) { const i = this.n; if (i >= this.max) return; this.n++; this.m.setMatrixAt(i, M); this.k.setXYZW(i, kind, mud, ph, amp); this.a.setX(i, a); }
  end() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.m.instanceMatrix.needsUpdate = this.k.needsUpdate = this.a.needsUpdate = true; }
}
const tag = (g, v) => { g.setAttribute('part', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
export class Herd {
  constructor(scene) {
    this.scene = scene; const p = parts('sheep_lite'), sheep = mergeGeometries(Object.entries(p).map(([k, g]) => tag(g.index ? g.toNonIndexed() : g, k === 'wool' ? 0 : k === 'skin' ? 1 : 2))); const one = n => { const A = get(n); if (!A) return null; const q = parts(n), l = Object.values(q).map(g => tag(g.index ? g.toNonIndexed() : g, 1)); return mergeGeometries(l); };
    this.sheep = [new Batch(scene, sheep, 'sheep', false, MAX), new Batch(scene, sheep, 'sheep', true, MAX)]; const lion = get('lion_costume') ? one('lion_costume') : tag(paint(ball(.86, .7, 1.05, 0, 1.3, -.42), '#d8302a').toNonIndexed(), 1); if (lion.attributes.uv) lion.deleteAttribute('uv'); this.lion = [new Batch(scene, lion, 'costume', false, MAX), new Batch(scene, lion, 'costume', true, MAX)];
    const man = get('fake_person') ? this.manGeo() : tag(paint(ball(.32, .8, .28, 0, .82, 0), '#7a4a28').toNonIndexed(), 1); if (man.attributes.uv) man.deleteAttribute('uv'); this.man = [new Batch(scene, man, 'man', false, MAX), new Batch(scene, man, 'man', true, MAX)]; this.all = [...this.sheep, ...this.lion, ...this.man]; this.mem = new Map(); this.M = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.p = new T.Vector3(); this.s = new T.Vector3();
  }
  /** 假扮的人臉有貼圖，合批時把貼圖顏色烤進頂點色 */
  manGeo() { const A = get('fake_person'), l = []; A.root.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(), c = g.attributes.color, uv = g.attributes.uv, n = g.attributes.position.count, f = new Float32Array(n * 3); let px = null; const im = o.material.map?.image; if (im && uv) try { const k = document.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 128, 128); px = x.getImageData(0, 0, 128, 128).data; } catch { } const q = new T.Color(); for (let i = 0; i < n; i++) { let r = c ? c.getX(i) : 1, G = c ? c.getY(i) : 1, b = c ? c.getZ(i) : 1; if (px) { const u = clamp(uv.getX(i), 0, .999) * 128 | 0, v = clamp(uv.getY(i), 0, .999) * 128 | 0, j = (v * 128 + u) * 4; q.setRGB(px[j] / 255, px[j + 1] / 255, px[j + 2] / 255, T.SRGBColorSpace); r *= q.r; G *= q.g; b *= q.b; } f.set([r, G, b], i * 3); } for (const a of Object.keys(g.attributes)) if (!['position', 'normal'].includes(a)) g.deleteAttribute(a); g.setAttribute('color', new T.BufferAttribute(f, 3)); l.push(tag(g.toNonIndexed(), 1)); }); return mergeGeometries(l); }
  /** fade(h)＝這隻擋不擋鏡頭（0～1，1＝不擋） */
  update(dt, list, fade) {
    for (const b of this.all) b.begin(); const seen = new Set();
    for (const h of list) {
      seen.add(h.id); let o = this.mem.get(h.id); if (!o) this.mem.set(h.id, o = { ph: h.id * 1.7, x: h.x, z: h.z, v: 0, a: 1, y: floorAt(h.x, h.z), yaw: h.yaw }); const d = Math.hypot(h.x - o.x, h.z - o.z) / max(dt, .001); o.x = h.x; o.z = h.z; o.v += (min(6, d) - o.v) * (1 - exp(-8 * dt)); o.ph += dt * (2 + o.v * 5.5); o.y += (floorAt(h.x, h.z) - o.y) * (1 - exp(-10 * dt)); const want = fade(h); o.a += (want - o.a) * (1 - exp(-14 * dt));
      const mini = h.kind === K.mini, man = h.kind === K.fake, s = mini ? .42 : 1, amp = clamp(o.v * .55, 0, .75), hop = abs(sin(o.ph)) * amp * (mini ? .1 : .07), breathe = 1 + sin(o.ph * .8) * .008; this.p.set(h.x, o.y + hop, h.z); this.e.set(0, h.yaw, sin(o.ph) * amp * .05 + (h.push > 0 && h.st !== H.FLEE ? sin(o.ph * 3) * .03 : 0)); this.q.setFromEuler(this.e); this.s.set(s, s * breathe, s); this.M.compose(this.p, this.q, this.s);
      const g = o.a < .97 ? 1 : 0, a = o.a; if (man) this.man[g].add(this.M, 10, h.mud, o.ph, amp * .6, a); else { this.sheep[g].add(this.M, h.kind, h.mud, o.ph, amp, a); if (h.kind === K.lion) this.lion[g].add(this.M, h.kind, h.mud, o.ph, 0, a); }
    }
    for (const b of this.all) b.end(); for (const k of [...this.mem.keys()]) if (!seen.has(k)) this.mem.delete(k);
  }
}
/** 首頁和圖鑑用：做一隻洗好的羊 */
export function portrait(kind) { const s = new WashSheep(kind), w = { x: 0, y: 0, z: 0, yaw: 0, kind, st: W.IDLE, stT: 9, v: new Array(N).fill(4), water: 99, bare: 0 }; s.mix.forEach(v => v.set(0, 0, 0)); if (kind === K.fake) w.bare = 1; for (let i = 0; i < 40; i++) s.update(.05, w); if (kind === K.paper) s.mix.forEach(v => v.set(0, 0, 0)); s.w = w; return s; }
