// 洗羊台會動的部分（轉盤、升降柱、燈、轉太快的氣流）和控制台、頭暈的星星。全部用程式畫，純色或平滑漸層，沒有貼圖檔。
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAD, DESK, K } from './config.js';
import { ground, deskOk, W } from './sim.js';

const { PI, sin, cos, abs, min, max, exp, sign } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), soft = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** 這一刻畫面上的檯面高度和轉速：影子、水珠、羊的腳底都用它。由 View 每幀更新 */
export const now = { rise: 0, om: 0 };
export const floorAt = (x, z) => ground(now, x, z);
const C = new T.Color(), KEEP = ['position', 'normal', 'color'];
const dye = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); C.set(c); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k); return g; };
const at = (g, x, y, z) => g.translate(x, y, z), cyl = (r0, r1, h, c, y, n = 48) => dye(at(new T.CylinderGeometry(r0, r1, h, n), 0, y, 0), c);
/** 圓角、倒邊的方塊，中心在原點 */
function slab(w, h, d, r, c) { const s = new T.Shape(), b = min(.03, d / 3), x = w / 2 - b, y = h / 2 - b, q = max(.005, r - b); s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -PI / 2, 0); s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, PI / 2); s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, PI / 2, PI); s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, PI, PI * 1.5); return dye(at(new T.ExtrudeGeometry(s, { depth: d - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 6 }), 0, 0, -d / 2 + b), c); }
/** 按鈕上的圖案，半徑約 1。cw＝在面板上看是順時鐘，和從上往下看台子一致 */
function sign_(k) {
  const l = []; const tri = (...p) => { const s = new T.Shape(); p.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); l.push(s); };
  if (k === 'stop') tri([-.62, -.62], [.62, -.62], [.62, .62], [-.62, .62]);
  else if (k === 'up' || k === 'down') { const m = k === 'up' ? 1 : -1, p = [[0, .82], [.78, 0], [.3, 0], [.3, -.74], [-.3, -.74], [-.3, 0], [-.78, 0]].map(([x, y]) => [x, y * m]); tri(...(m > 0 ? p.reverse() : p)); }
  else { const m = k === 'cw' ? 1 : -1, a0 = PI * .88, a1 = -PI * .42, s = new T.Shape(), n = 26, f = (r, a) => [cos(a) * r * m, sin(a) * r]; for (let i = 0; i <= n; i++) s[i ? 'lineTo' : 'moveTo'](...f(.8, a0 + (a1 - a0) * i / n)); for (let i = n; i >= 0; i--) s.lineTo(...f(.46, a0 + (a1 - a0) * i / n)); s.closePath(); l.push(s); const e = f(.63, a1), d = [sin(a1) * m, -cos(a1)], o = [cos(a1) * m, sin(a1)]; tri([e[0] + o[0] * .46 - d[0] * .02, e[1] + o[1] * .46 - d[1] * .02], [e[0] + d[0] * .62, e[1] + d[1] * .62], [e[0] - o[0] * .46 - d[0] * .02, e[1] - o[1] * .46 - d[1] * .02]); }
  return new T.ShapeGeometry(l);
}
const NOISE = '(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.012';

/** 轉盤、升降柱、邊燈、氣流 */
export class Deck {
  constructor(scene) {
    const g = this.g = new T.Group(), l = [], R = PAD.r - .05, h = PAD.h, n = 12;
    for (let i = 0; i < n; i++) l.push(dye(at(new T.CylinderGeometry(R, R, .26, 5, 1, false, i / n * 2 * PI, 2 * PI / n), 0, h - .13, 0), i % 2 ? '#e2382a' : '#fff1d8'));   // 紅白相間，轉多快一眼就看得出來
    l.push(cyl(.62, .62, .012, '#ffc62e', h + .002), cyl(.44, .44, .014, '#e2382a', h + .004)); const rim = new T.TorusGeometry(R, .055, 10, 72); rim.rotateX(PI / 2); l.push(dye(at(rim, 0, h - .05, 0), '#ffc62e')); l.push(cyl(R - .25, R - .7, .12, '#b8791a', h - .3));
    // 升降柱：平常藏在台座和地板底下，升起來才露出來。黃黑相間，看得出升了多高
    for (let i = 0; i < 7; i++) l.push(cyl(.62, .62, .2, i % 2 ? '#2b3440' : '#ffc21f', h - .36 - i * .2, 32)); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; l.push(dye(at(new T.CylinderGeometry(.09, .09, 1.4, 16), sin(a) * 1.25, h - .95, cos(a) * 1.25), '#c9d6df')); }
    const m = new T.Mesh(mergeGeometries(l), new T.MeshLambertMaterial({ vertexColors: true })); m.castShadow = m.receiveShadow = true; g.add(m);
    const b = []; for (let i = 0; i < n; i++) { const a = (i + .5) / n * 2 * PI, s = new T.SphereGeometry(.085, 12, 8); s.scale(1, .8, 1); b.push(at(s, sin(a) * (R - .2), h + .015, cos(a) * (R - .2))); } this.lamp = new T.Mesh(mergeGeometries(b), new T.MeshBasicMaterial({ color: '#ffd84a' })); g.add(this.lamp); scene.add(g);
    // 氣流：繞著台子的弧形帶子，頭亮尾淡、上下邊緣平滑消失
    const A = []; for (let i = 0; i < 7; i++) { const r = 1.75 + (i * 37 % 10) * .1, y = .35 + i * .27, w = .1 + (i % 3) * .05, a0 = i * 2.4, N = 40, L = 1.5 + (i % 3) * .35, p = [], u = [], ix = []; for (let j = 0; j <= N; j++) for (const v of [0, 1]) { const a = a0 + j / N * L; p.push(sin(a) * r, y + (v - .5) * w * 2, cos(a) * r); u.push(j / N, v); } for (let j = 0; j < N; j++) { const q = j * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); o.setIndex(ix); A.push(o); }
    this.wind = new T.Mesh(mergeGeometries(A), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { k: { value: 0 }, dir: { value: 1 }, hot: { value: 0 } }, vertexShader: 'varying vec2 vU;varying float vD;varying float vF;void main(){vU=uv;vec4 v=modelViewMatrix*vec4(position,1.);vD=-v.z;vF=dot(normalize(mat3(modelViewMatrix)*vec3(position.x,0.,position.z)),normalize(v.xyz));gl_Position=projectionMatrix*v;}',
      fragmentShader: `uniform float k,dir,hot;varying vec2 vU;varying float vD;varying float vF;void main(){float u=dir>0.?vU.x:1.-vU.x,v=1.-abs(vU.y*2.-1.);float a=k*smoothstep(0.,.75,u)*(1.-smoothstep(.93,1.,u))*v*v*(3.-2.*v)*smoothstep(.6,1.6,vD)*smoothstep(.02,.5,abs(vF));vec3 c=mix(mix(vec3(.18,.58,.95),vec3(1.,.32,.12),hot),vec3(1.),smoothstep(.55,1.,u)*v*.85);gl_FragColor=vec4(c,a+${NOISE}*min(1.,a*12.));\n#include <colorspace_fragment>\n}` })); this.wind.renderOrder = 4; this.wind.frustumCulled = false; this.wind.visible = false; scene.add(this.wind); this.a = this.t = this.acc = 0;
    // 頭暈的星星
    const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI + PI / 2, r = i % 2 ? .46 : 1; s[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } s.closePath(); const G = new T.ExtrudeGeometry(s, { depth: .24, bevelSize: .1, bevelThickness: .1, bevelSegments: 2 }); G.translate(0, 0, -.12); this.stars = new T.InstancedMesh(G, new T.MeshLambertMaterial({ color: '#ffd21f', emissive: '#ff9d00', emissiveIntensity: .45 }), 6); this.stars.frustumCulled = false; this.stars.visible = false; this.sk = 0; scene.add(this.stars); this.M = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.p = new T.Vector3(); this.s = new T.Vector3();
  }
  update(dt, S, fx) {
    this.t += dt; const { rise = 0, pang = 0, om = 0, hot = 0, w } = S, v = abs(om), warn = hot > PAD.warn, k = soft(1.2, 4, v); this.g.position.y = rise; this.g.rotation.y = pang;
    const on = .5 + .5 * sin(this.t * (warn ? 16 : 3 + v * 3)); this.lamp.material.color.set(warn ? '#ff2a1a' : '#ffd84a').multiplyScalar(warn ? .45 + on * .55 : .8 + on * .2);
    this.a -= om * 1.25 * dt; const u = this.wind.material.uniforms; u.k.value = k * .85; u.dir.value = om > 0 ? -1 : 1; u.hot.value += ((warn ? 1 : 0) - u.hot.value) * (1 - exp(-5 * dt)); this.wind.visible = k > .02; this.wind.position.y = PAD.h + rise; this.wind.rotation.y = this.a;
    // 轉得快，羊身上和台上的水往外甩
    if (fx && v > 1.2 && w && w.y < .8 && w.st !== W.DROP && w.st < W.FLY) { this.acc += dt * k * 120 * fx.k; const n = this.acc | 0; this.acc -= n; for (let i = 0; i < n; i++) fx.sling(PAD.h + rise, om, Math.random() < .55 ? .95 : 2.3); }
    // 星星繞著頭轉
    const o = w && [W.DIZZY, W.BACK].includes(w.st); this.sk += ((o ? w.st === W.DIZZY ? 1 : .8 : 0) - this.sk) * (1 - exp(-7 * dt)); this.stars.visible = this.sk > .03; if (o) { const s = w.kind === K.mini ? .42 : 1, f = w.bare ? 0 : .95 * s; this.o = [w.x + sin(w.yaw) * f, w.y + (w.bare ? 1.95 : 2.3 * s) + .12, w.z + cos(w.yaw) * f, w.bare ? .42 : max(.36, .62 * s)]; }
    if (this.stars.visible && this.o) { for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI + this.t * 3.6, r = this.o[3]; this.M.compose(this.p.set(this.o[0] + sin(a) * r, this.o[1] + sin(a * 2 + this.t * 2) * .07, this.o[2] + cos(a) * r), this.q.setFromEuler(this.e.set(0, this.t * 4 + i, 0)), this.s.setScalar(.15 * this.sk * (i % 2 ? .75 : 1))); this.stars.setMatrixAt(i, this.M); } this.stars.instanceMatrix.needsUpdate = true; }
  }
}

/** 控制台：紅色檯座、斜面板、五顆大按鈕，旁邊的格子顯示現在轉幾段、升幾段 */
export class Desk {
  constructor(scene) {
    const g = this.g = new T.Group(), l = [], add = (o, x, y, z, rx = 0) => { if (rx) o.rotateX(rx); l.push(at(o, x, y, z)); }; g.position.set(DESK.x, 0, DESK.z); g.scale.setScalar(DESK.s);
    add(slab(2.02, .12, .78, .05, '#b8791a'), 0, .06, 0); add(slab(1.86, .74, .6, .08, '#d92f22'), 0, .47, 0); add(slab(1.94, .07, .68, .03, '#ffc62e'), 0, .8, 0); for (const s of [-1, 1]) add(slab(.13, .7, .66, .05, '#ffc62e'), s * .93, .46, 0);
    for (const s of [-1, 1]) add(slab(.09, .62, .5, .04, '#b02418'), s * .92, 1.08, -.04); add(slab(1.8, .56, .2, .04, '#b02418'), 0, 1.05, -.2);
    const F = this.f = new T.Group(); F.position.set(0, DESK.y, DESK.dz); F.rotation.x = -DESK.tilt; F.updateMatrix(); const face = (o, x, y, z) => { at(o, x, y, z); o.applyMatrix4(F.matrix); l.push(o); };
    face(slab(2.04, .98, .1, .1, '#ffc62e'), 0, 0, -.06); face(slab(1.92, .86, .06, .07, '#1d3a57'), 0, 0, .005); face(slab(1.3, .8, .02, .05, '#2a5276'), -.27, 0, .04); face(slab(.56, .8, .02, .05, '#2a5276'), .67, 0, .04); g.add(F);
    this.keys = DESK.keys.map((k, i) => { const ring = new T.TorusGeometry(DESK.r + .005, .028, 10, 36); face(dye(ring, '#f4f7fa'), k.x, k.y, .05); const cap = new T.CylinderGeometry(DESK.r - .025, DESK.r, .1, 36); cap.rotateX(PI / 2); const top = new T.SphereGeometry(DESK.r - .025, 32, 8, 0, 2 * PI, 0, PI / 2); top.rotateX(PI / 2); top.scale(1, 1, .16); top.translate(0, 0, .05); const pic = sign_(k.k); pic.scale(.118, .118, 1); pic.translate(0, 0, .082); const o = new T.Mesh(mergeGeometries([dye(cap, k.color), dye(top, k.color), dye(pic, '#ffffff')]), new T.MeshLambertMaterial({ vertexColors: true, emissive: k.color, emissiveIntensity: 0 })); o.position.set(k.x, k.y, .07); F.add(o); return { o, p: 0, k: 0 }; });
    for (const s of [-1, 1]) add(dye(new T.CylinderGeometry(.075, .085, .1, 20), '#2b3440'), s * .9, 1.5, -.24); const m = new T.Mesh(mergeGeometries(l), new T.MeshLambertMaterial({ vertexColors: true })); m.castShadow = m.receiveShadow = true; g.add(m);
    const b = []; for (const s of [-1, 1]) { const d = new T.SphereGeometry(.07, 16, 10, 0, 2 * PI, 0, PI / 2); d.scale(1, 1.5, 1); b.push(at(d, s * .9, 1.55, -.24)); } this.lamp = new T.Mesh(mergeGeometries(b), new T.MeshBasicMaterial()); g.add(this.lamp);
    this.pip = new T.InstancedMesh(new T.BoxGeometry(1, 1, .03), new T.MeshBasicMaterial(), 6); const M = new T.Matrix4(); for (let i = 0; i < 3; i++) { this.pip.setMatrixAt(i, M.makeScale(.3, .09, 1).setPosition(-.28 + (i - 1) * .36, .25, .065)); this.pip.setMatrixAt(i + 3, M.makeScale(.09, .16, 1).setPosition(.88, -.22 + i * .21, .065)); } for (let i = 0; i < 6; i++) this.pip.setColorAt(i, C.set('#000')); this.pip.frustumCulled = false; F.add(this.pip);
    // 正面的字：用程式寫在畫布上
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d92f22'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#ffe9b0'; x.font = '900 84px "Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('洗羊台控制', 256, 68); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const p = new T.Mesh(new T.PlaneGeometry(1.5, .375), new T.MeshLambertMaterial({ map: t })); p.position.set(0, .46, .303); g.add(p); this.t = 0; scene.add(g);
  }
  hit(b) { const k = this.keys[b]; if (k) k.p = 1; }
  /** aim＝自己準心瞄準的那顆，-1＝沒有 */
  update(dt, S, aim) {
    this.t += dt; const warn = S.hot > PAD.warn, on = .5 + .5 * sin(this.t * 16); this.lamp.material.color.set(warn ? '#ff2a1a' : S.spin ? '#ffc62e' : '#4be08a').multiplyScalar(warn ? .4 + .6 * on : 1);
    this.keys.forEach((k, i) => { k.p = max(0, k.p - dt * 4.5); const w = aim === i ? 1 : 0; k.k += (w - k.k) * (1 - exp(-16 * dt)); const ok = deskOk(S, i), stop = i === 1 && warn; k.o.position.z = .07 - .055 * sin(min(1, k.p * 1.4) * PI / 2); k.o.scale.setScalar(1 + k.k * .1); k.o.material.emissiveIntensity = k.k * (ok ? .55 + .2 * sin(this.t * 7) : .12) + (stop ? on * .8 : 0); });
    const n = abs(S.spin), c = S.spin > 0 ? '#3dff9a' : '#5cc0ff'; for (let i = 0; i < 3; i++) { const j = S.spin < 0 ? 2 - i : i; this.pip.setColorAt(i, C.set(j < n ? warn && on > .5 ? '#ff3a24' : c : '#0f2233')); this.pip.setColorAt(i + 3, C.set(i <= S.lift ? '#ffb52e' : '#0f2233')); } this.pip.instanceColor.needsUpdate = true;
  }
}
