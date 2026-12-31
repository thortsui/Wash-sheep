// 工作人員和工具的外觀：走路、拿東西、身上的泥巴和泡泡；工具在手上、架上、地上；水管用繩子模擬，亂噴時會真的甩動。
import * as T from 'three';
import * as SK from 'three/addons/utils/SkeletonUtils.js';
import { get, info } from './assets.js';
import { MAN, HOMES, GEAR } from './config.js';
import { dirOf, handOf } from './sim.js';
import { floorAt } from './deck.js';
import { DIRT } from './view_sheep.js';

const { sin, cos, PI, abs, min, max, exp, hypot } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), wrap = a => Math.atan2(sin(a), cos(a)), Q = new T.Quaternion(), V1 = new T.Vector3(), V2 = new T.Vector3(), UP = new T.Vector3(0, 1, 0), M4 = new T.Matrix4();
const COLOR = ['#2f6fb3', '#e8752a', '#2d9c57', '#d23a2c'];
/** 泥巴、濕、泡泡加在身上：平滑的圓形，沒有雜點 */
function stain(m, U) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;');
    const c = new T.Color(DIRT); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;uniform vec3 uSt;float bl(vec3 c,float r){return 1.-smoothstep(r-.02,r+.02,length(vQ-c));}').replace('#include <color_fragment>', `#include <color_fragment>
    {float k=uSt.x*1.15;float m=max(max(bl(vec3(.05,1.02,.12),.26*k),bl(vec3(-.12,1.38,.14),.17*k)),max(max(bl(vec3(.16,.55,.05),.2*k),bl(vec3(-.1,.75,-.12),.24*k)),bl(vec3(.1,1.4,-.1),.2*k)));diffuseColor.rgb*=1.-.22*uSt.y;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)}),m*step(.03,uSt.x));}`); }; m.customProgramCacheKey = () => 'stain'; return m;
}
export class Man {
  constructor(skin) {
    this.skin = skin; const id = 'player_' + MAN.skins[skin], A = get(id); this.I = info(id); this.group = new T.Group(); this.pose = new T.Group(); this.group.add(this.pose); this.B = {}; this.mats = []; this.U = { uSt: { value: new T.Vector3() } }; this.t = skin * 2; this.ph = 0; this.v = 0; this.yaw = null; this.hold = 0; this.lx = this.lz = null; this.y = null;
    if (A) { const r = SK.clone(A.root); r.traverse(o => { if (o.isBone) this.B[o.name] = o; if (o.isMesh) { const m = o.material = stain(new T.MeshStandardMaterial({ map: o.material.map, vertexColors: !!o.geometry.attributes.color, roughness: .8 }), this.U); this.mats.push(m); o.frustumCulled = false; o.castShadow = true; } }); this.pose.add(r); } else this.spare(skin);
    this.rest = {}; for (const k in this.B) this.rest[k] = this.B[k].quaternion.clone(); this.want = {}; for (const [k, q] of Object.entries(this.I?.holdPose || {})) this.want[k] = new T.Quaternion(...q);
    this.foam = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ color: '#fff', roughness: .3, emissive: '#e9d3f2', emissiveIntensity: .28 }), 16); this.foam.frustumCulled = false; this.pose.add(this.foam); this.foam.visible = false;
  }
  spare(i) { const add = (g, c, x, y, z, n) => { const m = new T.Mesh(g, stain(new T.MeshStandardMaterial({ color: c, roughness: .8 }), this.U)); this.mats.push(m.material); m.castShadow = true; const h = new T.Group(); h.position.set(x, y, z); h.add(m); if (n) { this.B[n] = h; h.name = n; } this.pose.add(h); return m; }, limb = (l, r) => { const g = new T.CapsuleGeometry(r, l, 4, 8); g.translate(0, -l / 2, 0); return g; }; add(new T.CapsuleGeometry(.19, .3, 5, 10), COLOR[i], 0, .88, 0); add(new T.SphereGeometry(.2, 16, 12), '#f0c8a0', 0, 1.33, 0, 'head'); add(new T.SphereGeometry(.21, 16, 8, 0, 7, 0, 1.5), COLOR[i], 0, 1.37, 0); add(limb(.42, .075), '#33404d', -.1, .56, 0, 'upperLegR'); add(limb(.42, .075), '#33404d', .1, .56, 0, 'upperLegL'); add(limb(.34, .055), COLOR[i], -.25, 1.1, 0, 'upperArmR'); add(limb(.34, .055), COLOR[i], .25, 1.1, 0, 'upperArmL'); }
  /** p＝玩家狀態，held＝有沒有拿東西 */
  update(dt, p, held) {
    this.t += dt; const g = this.group, B = this.B, d = this.lx === null ? 0 : hypot(p.x - this.lx, p.z - this.lz) / max(dt, .001); this.lx = p.x; this.lz = p.z; this.v += (min(6, d) - this.v) * (1 - exp(-12 * dt)); const go = clamp(this.v / MAN.speed), G = p.y ?? 0; this.y = this.y === null ? G : this.y + (G - this.y) * (1 - exp(-14 * dt)); this.ph += dt * (5 + this.v * 2.1) * (go > .05 ? 1 : 0);
    g.position.set(p.x, this.y, p.z); this.yaw = this.yaw === null ? p.yaw : this.yaw + wrap(p.yaw - this.yaw) * (1 - exp(-22 * dt)); g.rotation.y = this.yaw; this.hold += ((held ? 1 : 0) - this.hold) * (1 - exp(-14 * dt)); this.U.uSt.value.set(p.mud, p.wet, p.foam);
    const back = p.mx * sin(p.yaw) + p.mz * cos(p.yaw) < -.1 ? -1 : 1, s = sin(this.ph) * .75 * go * back, c = cos(this.ph) * go, idle = sin(this.t * 1.7) * .025, pt = clamp(-(p.pitch || 0) * .32, -.3, .35); this.pose.position.y = abs(c) * .035 * go; this.pose.rotation.x = .07 * go * back;
    for (const k in this.want) if (B[k]) B[k].quaternion.slerpQuaternions(this.rest[k], this.want[k], this.hold); const set = (n, x, z = 0) => { const b = B[n]; if (b) b.rotation.set(x, 0, z); };
    set('upperLegR', s); set('upperLegL', -s); set('lowerLegR', max(0, -s) * .9 + .05 * go); set('lowerLegL', max(0, s) * .9 + .05 * go); if (this.hold < .5 || !this.want.upperArmR) { set('upperArmR', held ? -.9 : -s * .8 + idle, held ? 0 : -.06); set('upperArmL', s * .8 - idle, .06); } set('chest', pt + idle); set('head', pt * .6 + idle);
    const f = this.foam; f.visible = p.foam > .05; if (f.visible) for (let i = 0; i < 16; i++) { const a = i * 2.4, r = (.05 + (i % 4) * .018) * clamp(p.foam * 1.6 - i * .03), y = i < 9 ? 1.42 + (i % 3) * .07 : .85 + (i % 5) * .09, R = i < 9 ? .15 - (i % 3) * .03 : .22; M4.makeScale(r, r, r); M4.elements[12] = sin(a) * R; M4.elements[13] = y; M4.elements[14] = cos(a) * R; f.setMatrixAt(i, M4); } if (f.visible) f.instanceMatrix.needsUpdate = true;
  }
  /** 右手握把的世界位置 */
  hand(v) { const b = this.B[this.I?.handBone || '']; if (b && this.I.attach) { b.updateWorldMatrix(true, false); return v.set(...this.I.attach.pos).applyMatrix4(b.matrixWorld); } const p = this.p; return p ? v.set(...Object.values(handOf(p))) : this.group.localToWorld(v.set(-.27, .86, .34)); }
  dispose() { this.foam.dispose(); for (const m of this.mats) m.dispose(); }
}

/* ---------- 工具 ---------- */
const TOOLCOLOR = { water: '#ffc21f', foam: '#ff86b8', dryer: '#ff6aa8', mud: DIRT };
function toolMesh(kind) {
  const A = get(kind === 'mud' ? 'mudball' : 'tool_' + kind); if (A) { const r = A.root.clone(); r.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); } }); return r; } const g = new T.Group(), m = c => new T.MeshStandardMaterial({ color: c, roughness: .5 }), add = (geo, c, x, y, z, rx = 0) => { const o = new T.Mesh(geo, m(c)); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); };
  if (kind === 'mud') { add(new T.IcosahedronGeometry(.13, 2), DIRT, 0, 0, 0); return g; } add(new T.CylinderGeometry(.035, .04, .2, 10), '#3a3a40', 0, 0, 0); const c = TOOLCOLOR[kind]; if (kind === 'water') { add(new T.CylinderGeometry(.05, .05, .3, 12), c, 0, .13, .1, PI / 2); add(new T.CylinderGeometry(.02, .02, .5, 10), '#555b66', 0, .13, .5, PI / 2); } else if (kind === 'foam') { add(new T.CylinderGeometry(.15, .1, .4, 16), c, 0, .18, .3, PI / 2); add(new T.SphereGeometry(.13, 14, 10), '#8fd4ff', 0, .36, .02); } else { add(new T.CylinderGeometry(.12, .16, .4, 16), c, 0, .28, .22, PI / 2); } return g;
}
export const muzzleOf = k => info('tool_' + k)?.muzzle || { water: [0, .13, .75], foam: [0, .18, .54], dryer: [0, .29, .41] }[k];
/** 模型的底和前後中心（原點在握把）：飄著時才不會陷進架子或地板，轉的時候繞著自己的中心 */
const shapeOf = k => { const I = info('tool_' + k); return { low: I?.min?.[1] ?? { water: -.1, foam: -.11, dryer: -.18 }[k] ?? -.13, mid: I?.min ? (I.min[2] + I.max[2]) / 2 : k === 'mud' ? 0 : .25 }; };
const hoseOf = () => info('tool_water')?.hose || [0, -.1, -.06];
export class Tools {
  /** from＝水管從大水泵的哪裡接出來 */
  constructor(scene, from) { this.scene = scene; this.m = new Map(); this.hoses = [new Hose(scene, from.clone(), 0)]; }
  /** aim(t)＝拿在手上時槍口要指的方向，room(t)＝槍口前面還有多少空間；near＝準心對到、可以拿的那把的 id，fade(t)＝擋在鏡頭前要多透明 */
  update(dt, tools, men, aim, { room = () => 9, near = 0, clock = performance.now() / 1000, eye = V1.set(0, 0, 0).clone(), fade = () => 1 } = {}) {
    const seen = new Set(); for (const t of tools) {
      seen.add(t.id); const mud = t.kind === 'mud'; let o = this.m.get(t.id); if (!o) { o = { g: toolMesh(t.kind), kind: t.kind, q: new T.Quaternion(), p: new T.Vector3(), s: 0, up: 0, hot: 0, mats: [], ...shapeOf(t.kind) }; o.g.traverse(m => { if (m.isMesh && m.material.emissive) o.mats.push(m.material); }); this.scene.add(o.g); this.m.set(t.id, o); }
      const g = o.g, m = t.by && men.get(t.by), was = o.held; o.held = !!m; const want = m ? GEAR.hand : mud ? GEAR.ball : GEAR.world; o.s = o.s ? o.s + (want - o.s) * (1 - exp(-12 * dt)) : want; const hot = !m && t.id === near ? 1 : 0; o.hot += (hot - o.hot) * (1 - exp(-12 * dt)); const S = o.s * (1 + o.hot * (.1 + .04 * sin(clock * 7)));
      if (m) {
        m.hand(g.position); const d = aim(t); V1.set(d.x, d.y, d.z); if (mud) g.position.addScaledVector(V1, .1); M4.lookAt(V1, V2.set(0, 0, 0), UP); Q.setFromRotationMatrix(M4); o.q.slerp(Q, 1 - exp(-24 * dt)); if (t.on) g.position.addScaledVector(V1, sin(performance.now() / 14) * .006);
        if (!mud) g.position.addScaledVector(V1, -clamp(muzzleOf(t.kind)[2] * S + .12 - room(t), 0, .4));   // 貼近羊時把槍往回收，槍口才不會插進羊身體
        o.up = 0;
      } else {
        const h = HOMES[t.id - 1], rack = h && hypot(t.x - h.x, t.z - h.z) < .1 && abs(t.y - h.y) < .15, G = floorAt(t.x, t.z), low = -o.low * GEAR.world * 1.12, rest = !mud && !t.on && !t.fly && (rack || t.y < G + .3), d = dirOf(t.yaw, t.pitch), bob = sin(clock * 2.6 + t.id * 2) * GEAR.bob; if (was || t.fly) o.up = min(o.up, .1);
        // 沒人拿：在架上或離地飄著，側面朝著看的人慢慢擺動，遠遠就看得出是哪一種。開著亂噴的保持真正的方向，只墊高不陷進地板
        const up = rest ? (rack ? 1.14 + low - t.y : max(low + .12, GEAR.float) - .14 - (t.y - G - .14)) + bob : mud ? 0 : t.y < G + low + .05 ? G + low + .05 - t.y : 0; o.up += (up - o.up) * (1 - exp(-(rest ? 9 : 20) * dt));
        if (rest) { const a = Math.atan2(eye.x - t.x, eye.z - t.z) + PI / 2 + sin(clock * .9 + t.id) * .4; V1.set(sin(a), .12, cos(a)).normalize(); } else V1.set(d.x, d.y, d.z);
        M4.lookAt(V1, V2.set(0, 0, 0), UP); Q.setFromRotationMatrix(M4); o.q.slerp(Q, 1 - exp(-(t.on ? 26 : 8) * dt)); if (!t.on && t.fly) o.q.multiply(Q.setFromAxisAngle(V2.set(1, 0, 0), dt * 9));
        o.back = (o.back || 0) + ((rest ? o.mid * S : 0) - (o.back || 0)) * (1 - exp(-9 * dt)); g.position.set(t.x, t.y + o.up, t.z).addScaledVector(V1.set(0, 0, 1).applyQuaternion(o.q), -o.back);
      }
      for (const k of o.mats) { k.emissive.set('#ffffff'); k.emissiveIntensity = o.hot * .16; const a = m ? 1 : fade(t); o.a = (o.a ?? 1) + (a - (o.a ?? 1)) * (1 - exp(-12 * dt)); const see = o.a < .98; if (k.transparent !== see) { k.transparent = see; k.needsUpdate = true; } k.opacity = o.a; k.depthWrite = o.a > .5; }
      g.scale.setScalar(S); g.quaternion.copy(o.q); g.updateMatrixWorld(); if (t.kind === 'water') { const h = this.hoses[t.id - 1]; if (h) h.update(dt, V1.set(...hoseOf()).applyMatrix4(g.matrixWorld), t.on, !t.by); }
    }
    for (const [k, o] of this.m) if (!seen.has(k)) { this.scene.remove(o.g); for (const m of o.mats) m.dispose(); this.m.delete(k); }
  }
  /** 現在畫多大（1＝模型原本大小） */
  size(t) { return this.m.get(t.id)?.s || 1; }
  /** 畫面上槍口指的方向 */
  dir(t) { return new T.Vector3(0, 0, 1).applyQuaternion(this.m.get(t.id).q); }
  /** 工具上緣的世界高度：標示放在這上面 */
  top(t) { const o = this.m.get(t.id), I = info('tool_' + t.kind); return (o ? o.g.position.y : t.y + .6) + (I?.max?.[1] ?? .35) * (o?.s || GEAR.world) + .12; }
  /** 噴嘴的世界位置 */
  muzzle(t, v) { const o = this.m.get(t.id); return o && t.kind !== 'mud' ? v.set(...muzzleOf(t.kind)).applyMatrix4(o.g.matrixWorld) : v.set(t.x, t.y, t.z); }
}
/** 水管：一串點的繩子模擬，再畫成管子。只是畫面，不影響規則 */
const SEG = 26, SIDE = 6;
class Hose {
  constructor(scene, from, i) {
    this.a = from; this.p = Array.from({ length: SEG }, (_, k) => new T.Vector3(from.x * (1 - k * .004), from.y * (1 - k / SEG), from.z + k * .05)); this.o = this.p.map(v => v.clone()); this.t = i; const g = this.g = new T.BufferGeometry(); this.pos = new T.BufferAttribute(new Float32Array(SEG * SIDE * 3), 3); this.nor = new T.BufferAttribute(new Float32Array(SEG * SIDE * 3), 3); g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); const ix = []; for (let s = 0; s < SEG - 1; s++) for (let k = 0; k < SIDE; k++) { const a = s * SIDE + k, b = s * SIDE + (k + 1) % SIDE; ix.push(a, b, a + SIDE, b, b + SIDE, a + SIDE); } g.setIndex(ix);
    this.m = new T.Mesh(g, new T.MeshStandardMaterial({ color: '#2a2d33', roughness: .55 })); this.m.frustumCulled = false; this.m.castShadow = true; scene.add(this.m);
  }
  update(dt, end, on, wild) {
    end = (this.e ||= new T.Vector3()).copy(end);   // 傳進來的是共用的暫存向量，下面會改到，先存一份
    this.t += dt; const P = this.p, O = this.o, n = SEG - 1, far = this.a.distanceTo(end), L = max(2.6, far * 1.12 + .5) / n; dt = min(dt, .033); if (P[n].distanceTo(end) > 4) for (let i = 0; i <= n; i++) { P[i].lerpVectors(this.a, end, i / n); O[i].copy(P[i]); }
    for (let i = 1; i < n; i++) { const v = P[i], o = O[i], x = (v.x - o.x) * .94, y = (v.y - o.y) * .94, z = (v.z - o.z) * .94; o.copy(v); v.x += x; v.y += y - 9.8 * dt * dt; v.z += z; if (on && wild) { const k = i / n, a = this.t * 17 - i * .8; v.x += sin(a) * .03 * k; v.z += cos(a * .9) * .03 * k; v.y += max(0, sin(a * .7 + 1)) * .03 * k; } }
    for (let r = 0; r < 5; r++) { P[0].copy(this.a); P[n].copy(end); for (let i = 0; i < n; i++) { V1.subVectors(P[i + 1], P[i]); const d = V1.length() || .001, k = (d - L) / d * .5; if (i) P[i].addScaledVector(V1, k); if (i < n - 1) P[i + 1].addScaledVector(V1, -k); } for (let i = 1; i < n; i++) { const f = floorAt(P[i].x, P[i].z) + .035; if (P[i].y < f) { P[i].y = f; O[i].x += (P[i].x - O[i].x) * .5; O[i].z += (P[i].z - O[i].z) * .5; } } } P[0].copy(this.a); P[n].copy(end);
    // 畫之前先把折角抹平，甩動時才像軟管
    const Q = this.q ||= P.map(() => new T.Vector3()); P.forEach((v, i) => Q[i].copy(v)); for (let r = 0; r < 3; r++) for (let i = 1; i < n; i++) Q[i].multiplyScalar(2).add(Q[i - 1]).add(Q[i + 1]).multiplyScalar(.25);
    const A = this.pos.array, N = this.nor.array, R = .036; for (let i = 0; i <= n; i++) { V1.subVectors(Q[min(n, i + 1)], Q[max(0, i - 1)]).normalize(); V2.set(-V1.z, 0, V1.x); if (V2.lengthSq() < .001) V2.set(1, 0, 0); V2.normalize(); const bx = V1.y * V2.z - V1.z * V2.y, by = V1.z * V2.x - V1.x * V2.z, bz = V1.x * V2.y - V1.y * V2.x; for (let k = 0; k < SIDE; k++) { const a = k / SIDE * 2 * PI, c = cos(a), s = sin(a), j = (i * SIDE + k) * 3, x = V2.x * c + bx * s, y = V2.y * c + by * s, z = V2.z * c + bz * s; N[j] = x; N[j + 1] = y; N[j + 2] = z; A[j] = Q[i].x + x * R; A[j + 1] = Q[i].y + y * R; A[j + 2] = Q[i].z + z * R; } } this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
