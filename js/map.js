// 洗羊店的場景：店面、洗羊台、機器、過年裝飾。沒有貼圖的東西全部合併成一次繪製，手機才跑得動。素材沒到時用簡單的牆和地板代替。
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { get, info } from './assets.js';
import { ROOM, PAD, BLOCKS, HOMES, MUDPILE, GEAR } from './config.js';

const { PI } = Math, H = PI / 2, X = 10, Z = 8;
/** 擺設：[名稱, x, y, z, 轉幾度(弧度), 縮放]。沿牆放，不佔走道；會擋人的寫在 config 的 BLOCKS */
const PUT = [
  ['map_shop', 0, 0, 0], ['map_platform', 0, 0, 0], ['map_gantry', 0, 0, -6.55],
  ...BLOCKS.filter(b => b.kind === 'tank').map(b => ['map_water_tank', b.x, 0, b.z, b.yaw]), ...HOMES.map(h => ['map_stand', h.x, 0, h.z, h.yaw]), ['mud_pile', MUDPILE.x, 0, MUDPILE.z, 0, GEAR.pile], ...[[-.55, .78, .35], [.35, .92, .1], [-.1, 1.05, -.35], [1.25, .2, .75], [-1.2, .2, .8]].map(([x, y, z], i) => ['mudball', MUDPILE.x + x, y, MUDPILE.z + z, i, GEAR.ball]), ...BLOCKS.filter(b => b.name).map(b => [b.name, b.x, 0, b.z, b.yaw]),
  ['map_sign', 0, 5.6, 8.5], ['map_banner', 0, 4.7, -3.85],
  ['map_couplet_right', 4.95, 2.3, 8.43], ['map_couplet_left', -4.95, 2.3, 8.43], ['map_couplet_top', 0, 4.83, 8.43], ['map_couplet_right', -4.95, 2.3, 7.93, PI], ['map_couplet_left', 4.95, 2.3, 7.93, PI], ['map_couplet_top', 0, 4.5, 7.93, PI],
  ['map_couplet_right', 9.93, 2.8, -2.6, -H, .8], ['map_couplet_left', -9.93, 2.8, .6, H, .8],
  ['map_bucket', -9.4, 0, -1.4, .4], ['map_bucket', 9.4, 0, 4.4, 1], ['map_bucket', -4.2, 0, -7.4], ['map_bucket', 9.4, 0, -4.6, 2],
  ...[-7.5, -5, -2.5, 2.5, 5, 7.5].map(x => ['map_lantern', x, 4.7, 4]), ...[-7.5, -5, 5, 7.5].map(x => ['map_lantern', x, 4.7, -4]), ['map_lantern_string', -6.2, 4.85, 0, H], ['map_lantern_string', 6.2, 4.85, 0, H],
  ['map_lantern', -4.4, 4.5, 8.9], ['map_lantern', 4.4, 4.5, 8.9], ['map_firecracker', -5.75, 3.7, 8.6], ['map_firecracker', 5.75, 3.7, 8.6], ['map_firecracker', -9.75, 3.7, 6.4, H], ['map_firecracker', 9.75, 3.7, 6, -H],
  ['map_red_envelope', 7, 0, -7.5], ['map_ingot', 9.45, 0, 5.7, -1.2], ['map_ingot', -9.45, 0, 4.5, 1.1], ['map_ingot', 4, 0, -7.5, .3],
  ['map_pineapple', -9.8, 3.7, -4.1, H], ['map_pineapple', 9.8, 3.7, -4.6, -H], ['map_fu', -5.4, 4.3, -7.9], ['map_fu', 5.4, 4.3, -7.9], ['map_fu', -9.9, 4.4, 3.2, H], ['map_fu', 9.9, 4.4, 3.4, -H], ['map_knot', -7.6, 4.4, -7.9], ['map_knot', 7.6, 4.4, -7.9], ['map_knot', -9.9, 4.4, -2, H], ['map_knot', 9.9, 4.4, .4, -H],
];
const KEEP = ['position', 'normal', 'color'];
const flat = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new T.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); for (const q of Object.keys(g.attributes)) if (!KEEP.includes(q)) g.deleteAttribute(q); return g; };
const box = (x0, y0, z0, x1, y1, z1, c) => { const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return flat(g, c); };
/** 沒有店面模型時的牆、地板 */
const spareShop = () => [box(-14, -.3, -8.2, 14, 0, 18, '#dbe4ea'), box(-X - .3, 0, -Z - .3, X + .3, 5, -Z, '#8cc7d3'), box(-X - .3, 0, -Z, -X, 5, Z, '#8cc7d3'), box(X, 0, -Z, X + .3, 5, Z, '#8cc7d3'), box(-X, 0, Z, -ROOM.gate - .2, 5, Z + .4, '#3096ad'), box(ROOM.gate + .2, 0, Z, X, 5, Z + .4, '#3096ad'), box(-ROOM.gate - .2, ROOM.gateH, Z, ROOM.gate + .2, 5, Z + .4, '#c12f28')];
const SPARE = {
  map_shop: spareShop, map_platform: () => { const g = new T.CylinderGeometry(PAD.r, PAD.r + .05, .3, 8); g.rotateY(PI / 8); g.translate(0, .15, 0); return [flat(g, '#ffc83c')]; }, map_stand: () => [box(-.35, 0, -.35, .35, 1, .35, '#5b6672')], map_water_tank: () => { const g = new T.CylinderGeometry(.7, .62, 1.5, 24); g.translate(0, .75, 0); const w = new T.CylinderGeometry(.6, .6, .04, 24); w.translate(0, 1.51, 0); return [flat(g, '#2f7fd0'), flat(w, '#4cc4ff')]; },
  mud_pile: () => { const g = new T.SphereGeometry(1, 16, 8, 0, 7, 0, H); g.scale(.95, .6, .8); return [flat(g, '#6b4526')]; }, map_lantern: () => { const g = new T.SphereGeometry(.3, 14, 10); g.scale(1, .85, 1); g.translate(0, -.5, 0); return [flat(g, '#e0281c')]; },
  map_gantry: () => [box(-2.6, 0, -1.3, -1.3, 4, 1.3, '#2f6fb3'), box(1.3, 0, -1.3, 2.6, 4, 1.3, '#2f6fb3'), box(-2.6, 3.4, -1.3, 2.6, 4.2, 1.3, '#d23a2c')],
};
/** 烤成世界座標、頂點色的幾何 */
function bake(o, m) { let g = o.geometry.clone(); g.applyMatrix4(m); const c = g.attributes.color, b = o.material.color; if (!c) return flat(g, b); const f = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) f.set([c.getX(i) * b.r, c.getY(i) * b.g, c.getZ(i) * b.b], i * 3); g.setAttribute('color', new T.BufferAttribute(f, 3)); for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; }
/** 門外：馬路和對街的店家，純色方塊 */
function street() {
  const l = [box(-60, -.34, -50, 60, -.04, 60, '#b9c2c4'), box(-60, -.2, 19, 60, -.02, 27, '#78828a')], C = ['#f0c987', '#e59a80', '#a9cdb8', '#f1dfb8', '#d9a0a0', '#9fc3d6']; for (let x = -56; x < 56; x += 6) l.push(box(x, -.1, 22.8, x + 3, 0, 23.1, '#f4f0e2'));
  for (let i = 0, x = -44; x < 44; i++) { const w = 6 + (i * 7 % 4), h = 6 + (i * 5 % 5); l.push(box(x, 0, 30, x + w - .3, h, 38, C[i % 6]), box(x + .4, 2.7, 29, x + w - .7, 3.1, 30, i % 2 ? '#d23a2c' : '#ffbf3a'), box(x + 1, 0, 29.9, x + w - 1.3, 2.5, 30, '#4d5a66')); x += w; } return l;
}
export function buildShop(scene) {
  const G = new T.Group(), paint = street(), lamp = [], M = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3();
  for (const [n, x, y, z, r = 0, s = 1] of PUT) {
    M.compose(new T.Vector3(x, y, z), q.setFromAxisAngle(up, r), one.setScalar(s)); const A = get(n); if (!A) { for (const g of SPARE[n]?.() || []) { g.applyMatrix4(M); paint.push(g); } continue; }
    A.root.traverse(o => { if (!o.isMesh) return; const m = new T.Matrix4().multiplyMatrices(M, o.matrixWorld), mat = o.material; if (!mat.map) { (mat.name === 'lamp' ? lamp : paint).push(bake(o, m)); return; } const k = new T.Mesh(o.geometry, mat); k.name = n; k.matrixAutoUpdate = false; k.matrix.copy(m); k.receiveShadow = ['floor', 'tile'].includes(mat.name); G.add(k); });
  }
  for (const [l, m] of [[paint, new T.MeshLambertMaterial({ vertexColors: true })], [lamp, new T.MeshLambertMaterial({ vertexColors: true, emissive: '#ff3a18', emissiveIntensity: .42 })]]) if (l.length) { const k = new T.Mesh(mergeGeometries(l), m); k.receiveShadow = true; G.add(k); } scene.add(G); return G;
}
/** 大水泵：開水時輪子轉、活塞上下、指針跳、整台抖。會動的零件寫在 manifest 的 moving，所以不能和店面烘成一塊 */
export class Pump {
  constructor(scene) {
    const b = BLOCKS.find(b => b.kind === 'pump'), I = info('map_water_pump'), A = get('map_water_pump'), g = this.g = new T.Group(); this.base = new T.Vector3(b.x, 0, b.z); this.k = this.t = this.ph = this.puffT = 0; this.parts = []; g.position.copy(this.base); g.rotation.y = b.yaw;
    if (A) { const r = A.root.clone(true); r.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.add(r); for (const m of I.moving || []) { const o = r.getObjectByName(m.node); if (o) this.parts.push({ ...m, o, p: o.position[m.axis] }); } }
    else { const m = c => new T.MeshLambertMaterial({ color: c }), add = (geo, c, x, y, z) => { const o = new T.Mesh(geo, m(c)); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; }; add(new T.BoxGeometry(1.4, .9, 1.1), '#ffc21f', 0, .5, 0); add(new T.CylinderGeometry(.35, .35, .7, 20), '#2f7fd0', 0, 1.3, 0); this.parts.push({ type: 'spin', axis: 'z', speed: 5, o: add(new T.TorusGeometry(.3, .06, 10, 24), '#e0402c', 0, .7, .62) }); }
    scene.add(g); g.updateMatrixWorld(true); this.hose = g.localToWorld(new T.Vector3(...(I?.hose || [-.8, .7, .57]))); this.top = g.localToWorld(new T.Vector3(0, 2, 0));
  }
  update(dt, on, fx) {
    this.t += dt; this.k += ((on ? 1 : 0) - this.k) * (1 - Math.exp(-5 * dt)); const { k, t, base: B, g } = this; this.ph += dt * k;
    for (const m of this.parts) { const { o } = m; if (m.type === 'spin') o.rotation[m.axis] += m.speed * 1.6 * k * dt; else if (m.type === 'swing') o.rotation[m.axis] = m.range[0] + (-1.2 - m.range[0]) * k + Math.sin(t * 31) * .08 * k; else o.position[m.axis] = m.p + (m.range[0] + (m.range[1] - m.range[0]) * (.5 - .5 * Math.cos(this.ph * m.hz * 2 * PI))) * Math.min(1, k * 3); }
    g.position.set(B.x + Math.sin(t * 53) * .011 * k, Math.abs(Math.sin(t * 37)) * .016 * k, B.z + Math.sin(t * 47) * .011 * k); const q = Math.sin(t * 15.7) * k; g.scale.set(1 + q * .012, 1 - q * .016, 1 + q * .012);
    if (on && fx && (this.puffT -= dt) < 0) { this.puffT = .16; fx.steam(this.top.x + .2, this.top.y + .1, this.top.z, this.hose); }
  }
}
