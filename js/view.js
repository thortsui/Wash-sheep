// 畫面主體：場景、鏡頭、把狀態畫出來、自動畫質。只讀狀態，不改規則。
import * as T from 'three';
import { loadList, loadSet, names, CORE } from './assets.js';
import { buildShop, Pump } from './map.js';
import { WashSheep, Herd, portrait } from './view_sheep.js';
import { Man, Tools } from './view_people.js';
import { Fx } from './fx.js';
import { Deck, Desk, now } from './deck.js';
import { SPRAY, MAN, TOOLS, K, KINDS, GEAR } from './config.js';
import { dirOf, pivotOf, clearWay, aimOf, nozzle, trace, ground, baseOf, away, herdR, washScale, W, handsOf, seekOf } from './sim.js';

const { sin, cos, PI, min, max, hypot, exp } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), V = new T.Vector3();
/* 由低到高：像素比上限、陰影貼圖、粒子量 */
const LEVELS = [{ dpr: .8, shadow: 0, fx: .4 }, { dpr: 1.1, shadow: 0, fx: .65 }, { dpr: 1.5, shadow: 1024, fx: 1 }, { dpr: 2, shadow: 2048, fx: 1 }];
export class View {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.toneMapping = T.NoToneMapping; this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap;
    const s = this.scene = new T.Scene(); s.background = new T.Color('#bfe2ee'); s.fog = new T.Fog('#bfe2ee', 34, 80); this.cam = new T.PerspectiveCamera(62, 1, .08, 120);
    s.add(new T.HemisphereLight('#fffaf0', '#b9a48e', 2.1)); const d = this.sun = new T.DirectionalLight('#fff0d6', 1.75); d.position.set(7, 17, 11); d.target.position.set(0, 0, 1); const c = d.shadow.camera; c.left = c.bottom = -15; c.right = c.top = 15; c.near = 2; c.far = 40; d.shadow.normalBias = .05; d.shadow.bias = -.0006; s.add(d, d.target);
    this.men = new Map(); this.wash = null; this.level = 2; this.cap = 3; this.lock = false; this.sum = this.n = this.good = 0; this.dist = MAN.cam; this.orbit = 0; this.t = 0; this.eye = null; this.aim = null;
    canvas.addEventListener('webglcontextlost', e => e.preventDefault()); addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
  }
  async load(on) {
    await loadList(); await loadSet([...CORE, ...names().filter(n => !CORE.includes(n))], on); this.shop = buildShop(this.scene); this.herd = new Herd(this.scene); this.pump = new Pump(this.scene); this.deck = new Deck(this.scene); this.desk = new Desk(this.scene); this.tools = new Tools(this.scene, this.pump.hose); this.fx = new Fx(this.scene);
    const m = navigator.deviceMemory || 4, c = navigator.hardwareConcurrency || 4; this.setLevel(m <= 2 || c <= 4 ? 1 : 2);
  }
  setLevel(i) { this.level = i = clamp(i, 0, 3); const L = LEVELS[i], S = this.sun.shadow; this.sun.castShadow = !!L.shadow; if (L.shadow && S.mapSize.x !== L.shadow) { S.mapSize.set(L.shadow, L.shadow); S.map?.dispose(); S.map = null; } if (this.fx) this.fx.k = L.fx; this.resize(); }
  resize() { const w = this.w = innerWidth, h = this.h = innerHeight; this.r.setPixelRatio(min(devicePixelRatio || 1, LEVELS[this.level].dpr)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.tall = h > w; this.cam.fov = this.tall ? 72 : 58; this.cam.updateProjectionMatrix(); }
  /** 依實測幀時間調整畫質；分頁切走的長幀不算 */
  measure(ms) { if (ms > 250 || this.lock) return; this.sum += ms; if (++this.n < 60) return; const a = this.sum / this.n; this.n = this.sum = 0; if (a > 26 && this.level > 0) { this.cap = this.level - 1; this.setLevel(this.level - 1); this.good = 0; } else if (a < 18.5) { if (++this.good >= 10 && this.level < this.cap) { this.good = 0; this.setLevel(this.level + 1); } } else this.good = 0; }

  /** 羊擋在鏡頭和自己中間，或貼到鏡頭：變透明。回傳透明度，1＝不擋 */
  blocked(x, z, r, h) {
    const c = this.cam.position, p = this.eye; if (!p) return 1; const dx = p.x - c.x, dz = p.z - c.z, k = clamp(((x - c.x) * dx + (z - c.z) * dz) / (dx * dx + dz * dz || 1)), d = hypot(c.x + dx * k - x, c.z + dz * k - z), y = c.y + (p.y - c.y) * k;
    if (y > h + .15) return 1; return (d < r + .12 && k < .97) || hypot(c.x - x, c.z - z) - r < .35 ? .16 : 1;
  }
  /** S＝要畫的狀態（session.frame()），me＝自己的 id，skinOf(id)＝造型 */
  update(dt, S, { me = 0, skinOf = () => 0, mode = 'menu' } = {}) {
    this.t += dt; now.rise = S.rise || 0; now.om = S.om || 0; const sh = [], glow = [], self = mode === 'play' && S.ps.find(p => p.id === me); if (self) this.follow(dt, self, S); else this.circle(dt); for (const o of this.signs ||= this.shop.children.filter(o => /banner|couplet/.test(o.name))) o.visible = !!self; /* 選單時收起布條和春聯，標題後面才不會疊到字 */ this.cam.updateMatrixWorld();
    // 人
    for (const p of S.ps) { const sk = skinOf(p.id); let o = this.men.get(p.id); if (o && o.skin !== sk) { this.dropMan(p.id); o = null; } if (!o) { o = new Man(sk); this.scene.add(o.group); this.men.set(p.id, o); } o.p = p; o.update(dt, p, S.tools.some(t => t.by === p.id)); o.group.visible = !(self && p.id === me && this.dist < .85); sh.push({ x: p.x, y: o.y, z: p.z, rx: .42, a: .5 }); }
    for (const id of [...this.men.keys()]) if (!S.ps.some(p => p.id === id)) this.dropMan(id);
    // 台上的羊
    const w = S.w; if (this.wash && (!w || w.id !== this.washId || w.kind !== this.wash.kind)) { this.scene.remove(this.wash.group); this.wash.dispose(); this.wash = null; } if (w && !this.wash) { this.wash = new WashSheep(w.kind); this.washId = w.id; this.scene.add(this.wash.group); this.wfade = 1; }
    if (w) {
      const s = washScale(w), G = baseOf(S, w), f = !self ? 1 : min(this.blocked(w.x, w.z, w.bare ? .4 : .8 * s, (w.bare ? 1.6 : 2) * s + G + w.y), w.bare || s < 1 ? 1 : this.blocked(w.x - sin(w.yaw) * .8, w.z - cos(w.yaw) * .8, .75, 2.2 + G + w.y), w.bare || s < 1 ? 1 : this.blocked(w.x + sin(w.yaw) * .9, w.z + cos(w.yaw) * .9, .5, 2.3 + G + w.y)); this.wfade += (f - this.wfade) * (1 - exp(-14 * dt)); this.wash.update(dt, { ...w, hot: S.hot, om: S.om }, this.wfade);
      if (w.st !== W.MELT) sh.push({ x: w.x, y: away(w) ? ground(S, w.x, w.z) : G, z: w.z, rx: (w.bare ? .45 : 1.25) * s * clamp(1 - w.y * .13, .3, 1), a: .5 * clamp(1 - w.y * .15, .2, 1) });
    }
    this.pulp(w?.st === W.MELT ? w : null, w?.st === W.MELT ? clamp(w.stT / 1.6) * (w.stT > 2.6 ? max(0, 1 - (w.stT - 2.6) / .8) : 1) : 0);
    this.herd.update(dt, S.herd, h => self ? this.blocked(h.x, h.z, herdR(h) * .92, herdR(h) * 2.35) : 1); for (const h of S.herd) { sh.push({ x: h.x, y: ground(S, h.x, h.z), z: h.z, rx: herdR(h) * 1.15, a: .42 }); if (h.kind === K.gold) glow.push({ x: h.x, y: 1.2, z: h.z, r: 1.7, c: '#ffd45a', a: .16 }); }
    // 工具：槍口跟著準心；噴的東西從畫面上的噴嘴連到規則算出來的命中點
    this.fx.eye(this.r);
    const jets = new Map(), rings = [], hands = this.hands = self ? handsOf(S, me) : null, seek = this.seek = self ? seekOf(S, me) : null, near = this.near = hands?.a === 'pick' && hands.at ? hands.at : null; this.tools.update(dt, S.tools, this.men, t => { const n = nozzle(S, t); jets.set(t.id, n); if (!self || t.by !== me || !t.on) return n.d; const { x, y, z } = n.d, k = hypot(x, z) || 1, [r, u] = SPRAY.tilt[t.kind], q = y < 0 ? u * (1 + y) * (1 + y) : u; return { x: x - z / k * r + x / k * y * q, y: y - k * q, z: z + x / k * r + z / k * y * q }; }, { near: near?.id, clock: this.t, eye: this.cam.position, fade: t => self ? min(1, this.blocked(t.x, t.z, .62, ground(S, t.x, t.z) + (t.y > ground(S, t.x, t.z) + .6 ? 2 : 1.6)) + .1) : 1, room: t => { const n = jets.get(t.id), h = trace(S, n.o, n.d, 3, { not: t.by, men: false }); return h.k && h.k !== 'floor' ? h.t + .5 : 9; } });
    // 沒人拿的工具底下有光圈：三種顏色，現在要用的最大最亮
    if (self) for (const t of S.tools) if (!t.by && !t.fly && t.kind !== 'mud') { const w = seek?.tool === t, q = .5 + .5 * sin(this.t * (w ? 5 : 2.6)); rings.push({ x: t.x, y: ground(S, t.x, t.z), z: t.z, r: w ? 1.28 + q * .16 : 1.05, c: GEAR.colors[t.kind], a: w ? .85 + q * .15 : near === t ? .9 : .6 }); }
    if (near?.pile) rings.push({ x: near.x, y: 0, z: near.z, r: 2.1, c: '#ffc83c', a: .7 });
    for (const t of S.tools) {
      if (!t.by && t.y < 3.5) sh.push({ x: t.x, y: ground(S, t.x, t.z), z: t.z, rx: t.kind === 'mud' ? .26 : .5, a: .4 }); if (!t.on) continue; const T0 = TOOLS[t.kind], n = jets.get(t.id) || nozzle(S, t), h = trace(S, n.o, n.d, T0.range, { not: t.by, fat: T0.fat }), o = this.tools.muzzle(t, V).clone();
      if (!h.k && self && t.by === me) { const a = pivotOf(self), f = dirOf(self.yaw, self.pitch); h.x = a.x + f.x * T0.range * .95; h.y = a.y + f.y * T0.range * .95; h.z = a.z + f.z * T0.range * .95; } else if (!h.k) { h.x = o.x + n.d.x * T0.range * .8; h.y = o.y + n.d.y * T0.range * .8; h.z = o.z + n.d.z * T0.range * .8; } this.fx.jet(dt, t, o, h, { own: !!self && t.by === me, r: this.tools.size(t), dir: this.tools.dir(t) }); if (t.kind === 'dryer' && h.k === 'wash' && this.wash) this.wash.gust(h);
    }
    this.pump.update(dt, S.tools.some(t => t.kind === 'water' && t.on), this.fx); this.aim = self ? aimOf(S, self) : null; this.deck.update(dt, S, this.fx); this.desk.update(dt, S, hands?.a === 'desk' ? hands.b : -1); this.fx.update(dt, sh, glow, rings);
  }
  dropMan(id) { const o = this.men.get(id); if (o) { this.scene.remove(o.group); o.dispose(); this.men.delete(id); } }
  /** 融化的紙漿：一灘純色、邊緣平滑 */
  pulp(w, k) {
    if (!this.pool) { const g = new T.Shape(), n = 140; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, r = 1 + .1 * sin(a * 3) + .07 * sin(a * 5 + 1); g[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } this.pool = new T.Mesh(new T.ShapeGeometry(g, 1).rotateX(-PI / 2), new T.MeshLambertMaterial({ color: '#f1e4c4', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.scene.add(this.pool); }
    const p = this.pool; p.visible = k > .01; if (w) { p.position.set(w.x, ground(now, w.x, w.z) + .03, w.z); p.rotation.y = w.yaw; p.scale.set(1.75 * k + .001, 1, 1.75 * k + .001); }
  }
  /** 第三人稱背後鏡頭：鏡頭、準心、瞄準射線在同一條線上（pivotOf → dirOf），碰到牆就往前縮 */
  follow(dt, p, S) {
    const o = pivotOf(p), d = dirOf(p.yaw, p.pitch), far = clearWay(o, { x: -d.x, y: -d.y, z: -d.z }, MAN.cam * (this.tall ? 1.12 : 1), .16, S); this.py = this.py === undefined ? p.y : this.py + (p.y - this.py) * (1 - exp(-12 * dt)); const lift = this.py - p.y, k = this.fx.shake, c = this.cam.position;
    this.dist = far < this.dist ? far : this.dist + (far - this.dist) * (1 - exp(-6 * dt)); c.set(o.x - d.x * this.dist, o.y + lift - d.y * this.dist, o.z - d.z * this.dist); this.eye = { x: p.x, y: p.y + 1.1, z: p.z }; this.cam.lookAt(c.x + d.x, c.y + d.y, c.z + d.z); if (k > 0) c.y += sin(this.t * 60) * k * k * .05;
  }
  /** 選單：在店裡慢慢看著洗羊台 */
  circle(dt) { this.orbit += dt; const a = sin(this.orbit * .16) * .3, r = this.tall ? 9.2 : 8.2, x = this.tall ? 0 : -1.7; this.eye = null; this.dist = MAN.cam; this.cam.position.set(sin(a) * r, this.tall ? 2.5 : 2.2, 3 + cos(a) * r * .72); this.cam.lookAt(x + sin(a) * 1.2, this.tall ? 1.5 : 1.7, -1); }
  render() { this.r.render(this.scene, this.cam); }
  /** 世界座標 → 螢幕像素；在鏡頭後面回傳 null */
  project(x, y, z) { V.set(x, y, z).project(this.cam); return V.z > 1 ? null : [(V.x * .5 + .5) * this.w, (-V.y * .5 + .5) * this.h]; }

  /** 世界座標 → 鏡頭座標（x 右、y 上、z 負的是前面） */
  local(x, y, z) { V.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse); return { x: V.x, y: V.y, z: V.z }; }

  /** 拍縮圖：圖鑑 12 種、4 個角色。畫完還原 */
  shoot(size = 200) {
    const R = this.r, s = new T.Scene(), c = new T.PerspectiveCamera(30, 1, .1, 50), old = R.getSize(new T.Vector2()), pr = R.getPixelRatio(), out = { dex: [], skins: [] }, k = document.createElement('canvas'), x = k.getContext('2d'), on = R.shadowMap.enabled; k.width = k.height = size; s.background = new T.Color('#ffeccb'); s.add(new T.HemisphereLight('#fffaf0', '#b9a48e', 2.4)); const d = new T.DirectionalLight('#fff', 1.7); d.position.set(3, 5, 5); s.add(d); R.setPixelRatio(1); R.setSize(size, size, false); R.shadowMap.enabled = false;
    const snap = () => { R.render(s, c); x.drawImage(R.domElement, 0, 0, size, size); return k.toDataURL('image/webp', .86); };
    KINDS.forEach((_, i) => { const o = portrait(i), y = i === K.fake ? .82 : i === K.mini ? .45 : i === K.lion ? 1.15 : 1.05; s.add(o.group); o.group.rotation.y = i === K.fake ? .1 : .75; c.position.set(0, y + .45, i === K.candy ? 7.6 : i === K.fake ? 4 : i === K.mini ? 3.3 : 6.7); c.lookAt(0, y, 0); out.dex.push(snap()); s.remove(o.group); o.dispose(); });
    MAN.skins.forEach((_, i) => { const m = new Man(i); m.update(.016, { x: 0, y: 0, z: 0, yaw: .25, pitch: 0, mx: 0, mz: 0, mud: 0, wet: 0, foam: 0 }, false); s.add(m.group); c.position.set(0, 1.28, 1.75); c.lookAt(0, 1.2, 0); out.skins.push(snap()); s.remove(m.group); m.dispose(); });
    R.setPixelRatio(pr); R.setSize(old.x, old.y, false); R.shadowMap.enabled = on; return out;
  }
}
