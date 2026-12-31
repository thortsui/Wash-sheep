// 遊戲規則：不碰畫面、不碰網路，可以直接用 node 測。房主跑 Sim，其他人收快照。
// 座標：公尺，y 往上，大門在 +Z；yaw＝0 面向 +Z，往左轉為正；前方是 (sin yaw, cos yaw)。
import { ROOM, PAD, DESK, GEAR, HOMES, OUTSIDE, MUDPILE, BLOCKS, MAN, TOOLS, WASH, ZONES, SHAPE, KINDS, K, NEWBOOST, HERD } from './config.js';

export const DT = 1 / 30;
const { sin, cos, PI, min, max, abs, atan2, hypot, floor, exp, sign, sqrt } = Math;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), wrap = a => atan2(sin(a), cos(a));
const N = ZONES.length;
/** 羊的狀態。洗羊台上：DROP 剛到、IDLE、SHAKE 甩、TURN 轉身、HOP 小跳、CHEER 洗好了、MELT 融化、RUN 迷你羊一直跑。轉太快被甩出去：FLY 飛出去、DIZZY 頭暈、BACK 走回來、JUMP 跳回台上 */
export const W = { DROP: 0, IDLE: 1, SHAKE: 2, TURN: 3, HOP: 4, CHEER: 5, MELT: 6, RUN: 7, FLY: 8, DIZZY: 9, BACK: 10, JUMP: 11 };
/** 羊被甩出去、還沒回到台上：這時候不能洗，高度 y 從地板算起 */
export const away = w => w.st >= W.FLY;
/** 店裡的羊：STAND 站著、WALK 走動、LEAVE 走下洗羊台、FLEE 跑出大門 */
export const H = { STAND: 0, WALK: 1, LEAVE: 2, FLEE: 3 };
export const TKIND = ['water', 'foam', 'dryer', 'mud'];

/* ================= 場地 ================= */
const w2 = ROOM.wall, X = ROOM.hx, Z = ROOM.hz;
/** 擋視線、擋東西、擋人的盒子 [x0,y0,z0,x1,y1,z1] */
export const WALLS = [
  [-X - w2, 0, -Z - w2, X + w2, ROOM.h, -Z], [-X - w2, 0, -Z, -X, ROOM.h, Z], [X, 0, -Z, X + w2, ROOM.h, Z],
  [-X - w2, 0, Z, -ROOM.gate, ROOM.h, Z + w2], [ROOM.gate, 0, Z, X + w2, ROOM.h, Z + w2], [-ROOM.gate, ROOM.gateH, Z, ROOM.gate, ROOM.h, Z + w2],
];
export const BOXES = BLOCKS.map(b => [b.x - b.hx, 0, b.z - b.hz, b.x + b.hx, b.h, b.z + b.hz]);
const SOLID = [...WALLS.filter(b => b[1] === 0), ...BOXES], ALL = [...WALLS, ...BOXES];
export const onPad = (x, z, g = 0) => hypot(x, z) < PAD.r + g;
/** 洗羊台的檯面現在多高 */
export const topOf = S => PAD.h + (S.rise || 0);
export const ground = (S, x, z) => onPad(x, z) ? topOf(S) : 0;
/** 台上那隻羊的腳底從哪個高度算起 */
export const baseOf = (S, w) => away(w) ? 0 : ground(S, w.x, w.z);
/** 台子升起來以後，矮的東西從旁邊上不去 */
const steep = S => (S.rise || 0) > .15;
/** 跟著台子轉（a 弧度，順時鐘為正），轉太快會往外滑 */
function ride(o, S, dt, slip = .12) { const a = -(S.om || 0) * dt, c = cos(a), s = sin(a), k = 1 + max(0, S.om * S.om - 4) * slip * dt, x = o.x * k, z = o.z * k; o.x = x * c + z * s; o.z = z * c - x * s; }
/** 射線打到盒子的距離；沒打到是 Infinity */
function rayBox(o, d, b, g = 0) {
  let a = 0, e = Infinity; const p = [o.x, o.y, o.z], q = [d.x, d.y, d.z];
  for (let i = 0; i < 3; i++) { const lo = b[i] - g, hi = b[i + 3] + g; if (abs(q[i]) < 1e-7) { if (p[i] < lo || p[i] > hi) return Infinity; continue; } let t0 = (lo - p[i]) / q[i], t1 = (hi - p[i]) / q[i]; if (t0 > t1) [t0, t1] = [t1, t0]; a = max(a, t0); e = min(e, t1); if (a > e) return Infinity; }
  return a;
}
/** 射線打到直立的圓柱（中心在原點） */
function rayCyl(o, d, r, y0, y1) {
  let a = 0, e = Infinity; if (abs(d.y) < 1e-7) { if (o.y < y0 || o.y > y1) return Infinity; } else { let t0 = (y0 - o.y) / d.y, t1 = (y1 - o.y) / d.y; if (t0 > t1) [t0, t1] = [t1, t0]; a = max(a, t0); e = t1; }
  const A = d.x * d.x + d.z * d.z, B = o.x * d.x + o.z * d.z, C = o.x * o.x + o.z * o.z - r * r; if (A < 1e-9) { if (C > 0) return Infinity; } else { const q = B * B - A * C; if (q < 0) return Infinity; const s = sqrt(q); a = max(a, (-B - s) / A); e = min(e, (-B + s) / A); } return a > e ? Infinity : a;
}
/** 會擋住鏡頭的高大東西：整座龍門洗車機、自助機。人走進龍門中間時就不算 */
const TALL = [[-2.72, 0, -Z - 1, 2.72, 4.5, -4.95], ...BLOCKS.filter(b => b.h > 1.5 && !['gantry', 'desk'].includes(b.kind)).map(b => [b.x - b.hx, 0, b.z - b.hz, b.x + b.hx, b.h, b.z + b.hz])], within = (o, b, g) => o.x > b[0] - g && o.x < b[3] + g && o.y < b[4] + g && o.z > b[2] - g && o.z < b[5] + g;
/** 看牆和高大的東西：給鏡頭用，回傳能退多遠 */
export function clearWay(o, d, far, g = .16, S = null) { let t = far; if (S) t = min(t, rayCyl(o, d, PAD.r + g, 0, topOf(S) + g)); for (const b of WALLS) t = min(t, rayBox(o, d, b, g)); for (const b of TALL) if (!within(o, b, g)) t = min(t, rayBox(o, d, b, g)); if (d.y < -1e-4) t = min(t, (o.y - .22) / -d.y); if (o.z < Z && d.y > 1e-4) t = min(t, max(0, (ROOM.h - .2 - o.y) / d.y)); return max(0, t); }
/** 射線打到橢圓球（中心 c、半徑 r），o、d 已經在同一個座標 */
function rayBall(ox, oy, oz, dx, dy, dz, cx, cy, cz, rx, ry, rz) {
  const px = (ox - cx) / rx, py = (oy - cy) / ry, pz = (oz - cz) / rz, vx = dx / rx, vy = dy / ry, vz = dz / rz, a = vx * vx + vy * vy + vz * vz, b = px * vx + py * vy + pz * vz, c = px * px + py * py + pz * pz - 1;
  if (c < 0) return 0; const q = b * b - a * c; if (q < 0) return Infinity; const t = (-b - sqrt(q)) / a; return t >= 0 ? t : Infinity;
}
export const herdR = h => h.kind === K.mini ? HERD.mini : h.kind === K.fake ? HERD.man : h.kind === K.candy ? HERD.r * 1.15 : HERD.r;
/** 目前台上（或迷你羊）的外形大小 */
export const washScale = w => w.kind === K.mini ? .42 : 1;
/** 從 o 往 d 看，最先碰到什麼。not＝要略過的玩家 id；fat＝水柱粗細，讓判定寬一點（只影響羊和人） */
export function trace(S, o, d, far, { not = 0, fat = 0, men = true } = {}) {
  let t = far, hit = null; const set = (q, k, r) => { if (q < t) { t = q; hit = { k, r }; } };
  for (const b of ALL) set(rayBox(o, d, b), 'wall', null); { const h = topOf(S); if (steep(S)) { set(rayCyl(o, d, PAD.r, 0, .3), 'wall', null); set(rayCyl(o, d, .62, 0, h), 'wall', null); set(rayCyl(o, d, PAD.r, h - .26, h), 'wall', null); } else set(rayCyl(o, d, PAD.r, 0, h), 'wall', null); } if (d.y < -1e-6) set(-o.y / d.y, 'floor', null);
  const w = S.w; if (w && w.st !== W.MELT) {
    const s = washScale(w), c = cos(w.yaw), n = sin(w.yaw), ox = o.x - w.x, oy = o.y - w.y - baseOf(S, w), oz = o.z - w.z, lx = (ox * c - oz * n) / s, lz = (ox * n + oz * c) / s, ly = oy / s, dx = (d.x * c - d.z * n) / s, dz = (d.x * n + d.z * c) / s, dy = d.y / s;
    const as = w.kind === K.mini ? fat + WASH.miniAssist : fat, L = w.bare ? [[0, .85, 0, .42, .9, .42]] : SHAPE; for (const [cx, cy, cz, rx, ry, rz] of L) set(rayBall(lx, ly, lz, dx, dy, dz, cx, cy, cz, rx + as / s, ry + as / s, rz + as / s), 'wash', w);
  }
  for (const h of S.herd) { const r = herdR(h), m = h.kind === K.fake, H0 = m ? .85 : r * 1.25; set(rayBall(o.x, o.y, o.z, d.x, d.y, d.z, h.x, H0, h.z, r * .92 + fat, H0, r * .92 + fat), 'herd', h); }
  if (men) for (const p of S.ps) if (p.id !== not) set(rayBall(o.x, o.y, o.z, d.x, d.y, d.z, p.x, p.y + .82, p.z, .36 + fat, .86 + fat * .4, .36 + fat), 'man', p);
  return { t, k: hit?.k || null, r: hit?.r || null, x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
}
/** 視線方向與鏡頭的轉軸點（右肩上方）；準心就是從這裡往前看，所以畫面正中間、瞄準點、命中點是同一條線 */
export const dirOf = (yaw, pitch) => ({ x: sin(yaw) * cos(pitch), y: sin(pitch), z: cos(yaw) * cos(pitch) });
export function pivotOf(p) { const r = { x: -cos(p.yaw), y: 0, z: sin(p.yaw) }, o = { x: p.x, y: p.y + MAN.eye, z: p.z }, k = max(0, min(MAN.shoulder, clearWay(o, r, 1, .14))); return { x: o.x + r.x * k, y: o.y, z: o.z + r.z * k }; }
export const handOf = p => { const s = sin(p.yaw), c = cos(p.yaw); return { x: p.x - c * .27 + s * .34, y: p.y + .86, z: p.z + s * .27 + c * .34 }; };
/** 準心指到哪裡 */
export const aimOf = (S, p, far = 30) => trace(S, pivotOf(p), dirOf(p.yaw, p.pitch), far, { not: p.id });
/** 工具噴嘴的位置與方向：拿在手上就從槍口對準準心指到的地方；掉在地上就照它自己的方向 */
export function nozzle(S, t) {
  const p = t.by && S.ps.find(p => p.id === t.by); if (!p) { const d = dirOf(t.yaw, t.pitch); return { o: { x: t.x + d.x * .35, y: max(.12, t.y + .12 + d.y * .3), z: t.z + d.z * .35 }, d }; }
  const f = dirOf(p.yaw, p.pitch), h = handOf(p), a = aimOf(S, p), o = { x: h.x + f.x * .5, y: h.y + f.y * .5 + .13, z: h.z + f.z * .5 }; let x = a.x - o.x, y = a.y - o.y, z = a.z - o.z; const l = hypot(x, y, z);
  return l < .55 || x * f.x + y * f.y + z * f.z < .3 ? { o: h, d: f } : { o, d: { x: x / l, y: y / l, z: z / l } };
}
/** 這把工具現在噴到什麼 */
export function jet(S, t) {
  const T = TOOLS[t.kind], n = nozzle(S, t), hit = trace(S, n.o, n.d, T.range, { not: t.by, fat: T.fat }), p = t.by && S.ps.find(p => p.id === t.by); if (!p) return { ...n, hit };
  // 槍口比準心低，貼近羊時會先碰到肚子、台子邊緣，或已經超過瞄準點。準心指著台上的羊，中間又沒有別的羊或人，就以準心那一點為準，看到黃色準心就一定洗得到
  const a = aimOf(S, p); if (!a.r || a.r !== hit.r && (a.k !== 'wash' || hit.k === 'herd' || hit.k === 'man')) return { ...n, hit }; const x = a.x - n.o.x, y = a.y - n.o.y, z = a.z - n.o.z, l = max(.05, hypot(x, y, z)); if (l > T.range) return { ...n, hit };
  const d = { x: x / l, y: y / l, z: z / l }; return { o: n.o, d, hit: { ...a, t: max(0, l - T.fat), x: a.x - d.x * T.fat, y: a.y - d.y * T.fat, z: a.z - d.z * T.fat } };
}

/* ================= 清洗 ================= */
/** 現在是第幾步（0～3，4＝全部洗好）和這一步的進度 0～1 */
export function stepOf(w) {
  if (w.kind === K.paper) return { k: 0, p: clamp(w.water / WASH.paper) };
  for (let k = 0; k < 4; k++) { let s = 0; for (const v of w.v) s += clamp(v - k); s /= N; if (s < WASH.done) return { k, p: s / WASH.done }; } return { k: 4, p: 1 };
}
export const needOf = w => WASH.tools[min(3, stepOf(w).k)];
/** 一區的外觀：土、泡泡、濕 */
export const lookOf = v => ({ dirt: 1 - clamp(v), foam: v < 2 ? clamp(v - 1) : clamp(3 - v), wet: v < 3 ? clamp(v * 3) : clamp(4 - v) });

/* ================= 走路（房主和訪客的預測共用） ================= */
/** 圓形推出方塊外 */
function outOf(p, r, L) { for (const b of L) { const cx = clamp(p.x, b[0], b[3]), cz = clamp(p.z, b[2], b[5]), dx = p.x - cx, dz = p.z - cz, d = dx * dx + dz * dz; if (d >= r * r) continue; if (d > 1e-9) { const l = sqrt(d); p.x = cx + dx / l * r; p.z = cz + dz / l * r; } else { const e = [p.x - b[0], b[3] - p.x, p.z - b[2], b[5] - p.z], i = e.indexOf(min(...e)); if (i === 0) p.x = b[0] - r; else if (i === 1) p.x = b[3] + r; else if (i === 2) p.z = b[2] - r; else p.z = b[5] + r; } } }
const bound = (p, r) => { p.x = clamp(p.x, -ROOM.ox + r - (p.z < Z ? 9 : 0), ROOM.ox - r + (p.z < Z ? 9 : 0)); p.z = clamp(p.z, -Z + r, Z + ROOM.out - r); };
export const inside = (p, g = .7) => p.z < Z + g;
/** 台上那隻羊擋人的圓：一前一後 */
function washRings(w) { if (!w || w.st === W.MELT) return []; if (w.kind === K.mini) return [[w.x, w.z, .3]]; if (w.bare) return [[w.x, w.z, .4]]; const s = sin(w.yaw), c = cos(w.yaw); return [[w.x + s * .85, w.z + c * .85, .5], [w.x, w.z, .74], [w.x - s * .72, w.z - c * .72, .76]]; }
export function walk(S, p, mx, mz, dt) {
  const crush = S.over && inside(p), sp = MAN.speed * (crush ? .3 : 1); let vx = mx * sp + p.vx, vz = mz * sp + p.vz;
  if (crush) { const tx = abs(p.x) > 1.2 && p.z < Z - .8 ? 0 : clamp(p.x, -.8, .8), tz = abs(p.x) > 1.6 && p.z < Z - .8 ? Z - 1.4 : Z + 3, l = hypot(tx - p.x, tz - p.z) || 1; vx += (tx - p.x) / l * HERD.crush; vz += (tz - p.z) / l * HERD.crush; }
  const top = topOf(S), y0 = p.y || 0, up = onPad(p.x, p.z) && y0 >= top - PAD.step, far = hypot(p.x, p.z); if (up && S.om) ride(p, S, dt);
  p.x += vx * dt; p.z += vz * dt; const f = exp(-4 * dt); p.vx *= f; p.vz *= f;
  if (S.w) { const y = S.w.y + baseOf(S, S.w); if (y < y0 + 1.7 && y > y0 - 1.9) for (const [x, z, r] of washRings(S.w)) ring(p, x, z, r + MAN.r, away(S.w) ? .3 : 1); }
  for (const h of S.herd) { const r = herdR(h) + MAN.r, k = crush && h.z > p.z ? 0 : h.st === H.FLEE ? .3 : .62; if (k) ring(p, h.x, h.z, r, k); }
  for (const q of S.ps) if (q !== p && q.id !== p.id) ring(p, q.x, q.z, MAN.r * 2, .5);
  outOf(p, MAN.r, SOLID); bound(p, MAN.r);
  // 台子升高時，站在上面的人跟著升，走出邊緣就掉下來；下面的人走不上去，也不會被壓進台子裡
  if (!up && steep(S)) { const d = hypot(p.x, p.z), r = max(d, min(PAD.r + MAN.r, far + 3 * dt)); if (r > d) { if (d < 1e-3) p.z = r; else { p.x *= r / d; p.z *= r / d; } } }
  p.y = onPad(p.x, p.z) && (up || !steep(S)) ? top : max(0, y0 - 6 * dt);
}
function ring(p, x, z, r, k) { const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz); if (d >= r) return 0; const m = (r - d) * k; if (d < 1e-4) { p.x += m; return m; } p.x += dx / d * m; p.z += dz / d * m; return m; }

/** 控制台每顆按鈕的中心（世界座標） */
export const KEYS = DESK.keys.map(({ x, y }) => ({ x: DESK.x + x * DESK.s, y: (DESK.y + y * cos(DESK.tilt) + .06 * sin(DESK.tilt)) * DESK.s, z: DESK.z + (DESK.dz - y * sin(DESK.tilt) + .06 * cos(DESK.tilt)) * DESK.s }));
/** 準心瞄準控制台的哪一顆，-1＝沒有。要走近、站在正面、準心真的壓在按鈕上，中間沒有羊或人擋著 */
export function deskAt(S, p) {
  if (hypot(p.x - DESK.x, p.z - DESK.z) > DESK.reach) return -1; const o = pivotOf(p), d = dirOf(p.yaw, p.pitch); if (d.y * sin(DESK.tilt) + d.z * cos(DESK.tilt) > -.12) return -1; let b = -1, m = DESK.r * DESK.s + .03, far = 0;
  KEYS.forEach((k, i) => { const x = k.x - o.x, y = k.y - o.y, z = k.z - o.z, t = x * d.x + y * d.y + z * d.z, q = hypot(x - d.x * t, y - d.y * t, z - d.z * t); if (t > 0 && q < m) { m = q; b = i; far = t; } }); if (b < 0) return -1;
  const h = trace(S, o, d, far, { not: p.id }); return h.r && h.t < far - .1 ? -1 : b;
}
/** 這顆現在按了有沒有用：沒有羊的空檔不能動，到頂、到底、最快也不行 */
export const deskOk = (S, b) => !!S.w && [S.spin > -3, S.spin !== 0, S.spin < 3, S.lift < 2, S.lift > 0][b];

/** 右手兩顆按鈕現在是什麼。a：'desk' 按控制台（b＝第幾顆，手上有工具也一樣）、'pick' 拿起、'steal' 搶走、'use' 使用；ok＝按了會有效果 */
export function handsOf(S, id) {
  const p = S.ps.find(p => p.id === id); if (!p) return { a: 'pick', ok: false, drop: false }; const t = S.tools.find(t => t.by === id), b = deskAt(S, p); if (b >= 0) return { a: 'desk', b, ok: deskOk(S, b), drop: !!t, tool: t?.kind, on: !!t?.on }; if (t) return { a: 'use', ok: true, drop: true, tool: t.kind, on: t.on };
  const { v, g } = target(S, p); if (v) return { a: 'steal', ok: true, drop: false, who: v.id, tool: armed(S, v).kind }; return { a: 'pick', ok: !!g, drop: false, tool: g && (g.kind || 'mud'), at: g || null };
}
const armed = (S, q) => S.tools.find(t => t.by === q.id);
/** 瞄準的、拿著東西的玩家（3 公尺內） */
function victim(S, p) {
  const ok = q => q && q.id !== p.id && hypot(q.x - p.x, q.z - p.z) <= MAN.steal && armed(S, q) && !(p.lock > 0 && p.lockBy === q.id), h = trace(S, pivotOf(p), dirOf(p.yaw, p.pitch), MAN.steal + 1.5, { not: p.id, fat: .22 });
  return h.k === 'man' && ok(h.r) ? h.r : null;
}
/** 空手時第一顆按鈕的對象：v＝要搶的人，g＝要拿的東西。地上的東西比人更近、更靠近準心時，拿東西優先，不會誤搶 */
function target(S, p) { const v = victim(S, p), g = nearest(S, p); if (v && g && !g.pile) { const q = off(p, g.x, seat(g), g.z), r = off(p, v.x, v.y + 1, v.z); if (q.a < r.a && q.d < r.d) return { v: null, g }; } return { v, g }; }
/** 沒人拿的東西畫面上大概在多高（放大、飄著以後的中心） */
export const seat = t => { if (t.pile) return .6; const h = HOMES[t.id - 1]; return h && abs(t.x - h.x) + abs(t.z - h.z) < .3 && t.y > .9 ? t.y + .35 : t.y + GEAR.float - .1; };
/** 某一點離準心的角度 a（弧度）和離人的水平距離 d */
function off(p, x, y, z) { const o = pivotOf(p), f = dirOf(p.yaw, p.pitch), dx = x - o.x, dy = y - o.y, dz = z - o.z, l = hypot(dx, dy, dz) || 1; return { a: Math.acos(clamp((dx * f.x + dy * f.y + dz * f.z) / l, -1, 1)), d: hypot(x - p.x, z - p.z) }; }
/** 最適合拿的東西：伸手範圍內，最接近準心的；差不多時選近的 */
function nearest(S, p) {
  let b = null, m = 1e9; const at = (r, far) => { const q = off(p, r.x, seat(r), r.z); if (q.d > far) return; const v = q.a + q.d * .06; if (v < m) { m = v; b = r; } };
  for (const t of S.tools) if (!t.by && !t.fly && t.kind !== 'mud') at(t, MAN.reach); at({ ...MUDPILE, y: .8, pile: true }, MUDPILE.reach); return b;
}
/** 箭頭要指的東西，每個人依自己的狀況各算各的。回傳 { tool, by }＝去拿這把（by＝在誰手上）、{ sheep }＝工具對了，去洗羊、null＝不指 */
export function seekOf(S, id) {
  const p = S.ps.find(p => p.id === id); if (!p) return null; const mine = S.tools.find(t => t.by === id);
  if (S.over) {   // 擠爆：最近的、能趕羊的工具；手上已經有東西就不指。先找沒人拿的，都被拿走才指別人手上的
    if (mine) return null; let b = null, m = 1e9; for (const t of S.tools) { if (t.kind === 'mud') continue; const q = t.by && S.ps.find(q => q.id === t.by) || t, d = hypot(q.x - p.x, q.z - p.z) + (t.by ? 100 : 0); if (d < m) { m = d; b = t; } } return b && { tool: b, by: b.by };
  }
  const w = S.w; if (!w || w.st === W.CHEER || w.st === W.MELT) return null; const need = needOf(w); if (mine?.kind === need) return away(w) ? null : { sheep: w }; const t = S.tools.find(t => t.kind === need); return t ? { tool: t, by: t.by } : null;
}

/* ================= 模擬 ================= */
const G = 9.8, avg = v => v.reduce((a, b) => a + b, 0) / v.length;
export class Sim {
  constructor(s) { this.s = s; this.events = []; }
  static create(players = [], seed = 1, round = 1) {
    const S = new Sim({ t: 0, seed: seed >>> 0, round: round & 255, over: 0, overT: 0, nextT: .6, nid: 1, tid: 10, total: 0, spin: 0, om: 0, pang: 0, lift: 0, rise: 0, hot: 0, w: null, herd: [], ps: [], tools: [] });
    HOMES.forEach((h, i) => S.s.tools.push(S.tool(i + 1, h.kind, h))); for (const p of players) S.add(p); return S;
  }
  static load(s) { return new Sim(structuredClone(s)); }
  tool(id, kind, h) { return { id, kind, x: h.x, y: h.y, z: h.z, vx: 0, vy: 0, vz: 0, yaw: h.yaw || 0, pitch: 0, on: false, by: 0, fly: 0, from: 0, t: 0, jam: 0, spin: 0 }; }
  rnd() { const s = this.s; s.seed = s.seed + 0x6D2B79F5 >>> 0; let t = s.seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  R(a, b) { return a + this.rnd() * (b - a); }
  ev(t, o) { this.events.push({ t, at: this.s.t, ...o }); }
  take() { const l = this.events; this.events = []; return l; }
  actor(id) { return this.s.ps.find(p => p.id === id); }
  held(id) { return this.s.tools.find(t => t.by === id) || null; }

  add({ id, dex = 0 }) {
    if (this.actor(id)) return; const n = this.s.ps.length, out = this.s.over > 0, x = [-1.2, 1.2, -2.2, 2.2][n % 4], z = out ? Z + 4.5 : Z - 2;
    const p = { id, x, y: 0, z, yaw: PI, pitch: -.12, mx: 0, mz: 0, vx: 0, vz: 0, mud: 0, wet: 0, foam: 0, lock: 0, lockBy: 0, dex, ack: 0, act: 0 }; this.s.ps.push(p); outOf(p, MAN.r, SOLID); this.ev('join', { id });
  }
  remove(id) { const t = this.held(id); if (t) this.loosen(t, id); this.s.ps = this.s.ps.filter(p => p.id !== id); }
  /** 斷線：站住不動，手上的東西馬上掉回場上，別人才能用 */
  halt(id) { const p = this.actor(id), t = this.held(id); if (p) p.mx = p.mz = 0; if (t) this.loosen(t, id); }
  input(id, mx, mz, yaw, pitch, ack = 0) { const p = this.actor(id); if (!p) return; p.mx = mx; p.mz = mz; p.yaw = wrap(yaw); p.pitch = clamp(pitch, ...MAN.pitch); p.ack = ack; }
  /** 按鈕：0＝拿起／搶走／使用，1＝丟。回傳有沒有做事 */
  act(id, i, yaw, pitch) {
    const S = this.s, p = this.actor(id); if (!p) return false; if (Number.isFinite(yaw)) p.yaw = wrap(yaw); if (Number.isFinite(pitch)) p.pitch = clamp(pitch, ...MAN.pitch);
    const t = this.held(id);
    if (i === 1) { if (!t) return false; this.throw(p, t, false); return true; }
    const b = deskAt(S, p); if (b >= 0) return this.press(id, b);
    if (t) { if (t.kind === 'mud') this.throw(p, t, true); else { t.on = !t.on; this.ev('toggle', { id, tool: t.kind, on: t.on, x: p.x, y: p.y + 1, z: p.z }); } return true; }
    const { v, g: loose } = target(S, p); if (v) { const g = this.held(v.id); this.give(g, p); v.lock = MAN.stealBack; v.lockBy = id; this.ev('steal', { id, from: v.id, tool: g.kind, x: v.x, y: 1, z: v.z }); return true; }
    const g = loose; if (!g) { this.ev('nothing', { id }); return false; }
    const o = g.pile ? this.tool(this.tid(), 'mud', g) : g; if (g.pile) S.tools.push(o); this.give(o, p); this.ev('pick', { id, tool: o.kind, x: p.x, y: 1, z: p.z }); return true;
  }
  /** 控制台：同方向加一段、反方向先減一段，停就馬上停；升降一次一段 */
  press(id, b) {
    const S = this.s, ok = deskOk(S, b), k = KEYS[b]; if (ok) { if (b === 0) S.spin--; else if (b === 1) S.spin = 0; else if (b === 2) S.spin++; else S.lift += b === 3 ? 1 : -1; }
    this.ev('desk', { id, b, ok: ok ? 1 : 0, spin: S.spin, lift: S.lift, x: k.x, y: k.y, z: k.z }); return ok;
  }
  /** 台子回到原本：不轉、最低 */
  level() { const S = this.s; S.spin = S.lift = S.hot = 0; }
  /** 洗羊台：轉動、升降都有加減速；最快轉太久，羊會被甩出去 */
  deck() {
    const S = this.s, w = S.w, to = PAD.spin[abs(S.spin)] * sign(S.spin), a = (S.spin ? PAD.acc : PAD.brake) * DT; S.om += clamp(to - S.om, -a, a); S.pang = wrap(S.pang - S.om * DT);
    const g = PAD.rise[S.lift] - S.rise; S.rise = abs(g) < .003 ? PAD.rise[S.lift] : S.rise + clamp(g * 5 * DT, -PAD.up * DT, PAD.up * DT);
    const seated = w && !away(w) && onPad(w.x, w.z); if (seated) { ride(w, S, DT, 0); w.yaw = wrap(w.yaw - S.om * DT); }
    if (!(seated && abs(S.spin) === 3 && [W.IDLE, W.SHAKE, W.TURN, W.HOP, W.RUN].includes(w.st))) { S.hot = max(0, S.hot - DT * 2); return; }
    const h = S.hot; S.hot += DT; if (S.hot >= PAD.warn) { if (h < PAD.warn) this.ev('dizzy', { x: w.x, y: 1.6 + S.rise, z: w.z }); if (floor(h * 1.8) !== floor(S.hot * 1.8)) this.ev('baa', { x: w.x, y: 1.6 + S.rise, z: w.z, hi: w.kind === K.mini ? 1 : 0 }); } if (S.hot >= PAD.fling) this.fling(w);
  }
  /** 甩飛：找一塊空地落下，飛過去和走回來的路上都沒有機器、控制台擋著，也盡量不要砸到人和羊 */
  fling(w) {
    const S = this.s, wide = w.kind === K.mini ? .5 : 1.35; let b = [0, 4.6], m = -1;
    for (let i = 0; i < 48; i++) { const a = this.R(-PI, PI), r = this.R(4.3, 5.7), x = sin(a) * r, z = cos(a) * r; if (abs(x) > X - 1.6 || abs(z) > Z - 1.7) continue; let ok = true; for (let q = 3; q <= r && ok; q += .3) ok = !BOXES.some(c => hypot(sin(a) * q - clamp(sin(a) * q, c[0], c[3]), cos(a) * q - clamp(cos(a) * q, c[2], c[5])) < wide); if (!ok) continue; const n = l => l.reduce((v, o) => min(v, hypot(o.x - x, o.z - z)), 2.5), v = n(S.ps) + n(S.herd) * .6 + this.rnd() * .5; if (v > m) { m = v; b = [x, z]; } }
    const y = w.y + topOf(S); S.spin = S.hot = 0; Object.assign(w, { st: W.FLY, stT: 0, tx: b[0], tz: b[1], turn: y, y, slow: 0 }); this.ev('fling', { x: w.x, y: y + 1, z: w.z, hi: w.kind === K.mini ? 1 : 0 });
  }
  /** 從現在的位置飛到 tx, tz：T 秒，高度從 a 到 b，中間拱起 arc */
  arc(w, T, a, b, arc) { const k = min(1, w.stT / T), q = min(1, DT / max(DT, T - w.stT + DT)); w.x += (w.tx - w.x) * q; w.z += (w.tz - w.z) * q; w.y = a + (b - a) * k + 4 * arc * k * (1 - k); return k >= 1; }
  tid() { const S = this.s; do S.tid = S.tid % 250 + 10; while (S.tools.some(t => t.id === S.tid)); return S.tid; }
  give(t, p) { Object.assign(t, { by: p.id, fly: 0, from: 0, t: 0, vx: 0, vy: 0, vz: 0, spin: 0 }); }
  /** 放手掉在腳邊 */
  loosen(t, id) { const p = this.actor(id), h = p ? handOf(p) : t; Object.assign(t, { x: h.x, y: h.y, z: h.z, by: 0, from: id, fly: t.kind === 'mud' ? 1 : 0, t: 0, vx: 0, vy: 0, vz: 0, yaw: p ? p.yaw : t.yaw, pitch: 0 }); this.keepIn(t); }
  /** 丟向準心：算好拋物線，準心指到誰就會飛到誰身上 */
  throw(p, t, hard) {
    const a = aimOf(this.s, p, 14), h = handOf(p), v = hard ? MAN.mud : MAN.throw, dx = a.x - h.x, dy = a.y - h.y, dz = a.z - h.z, l = max(.6, hypot(dx, dy, dz)), T = l / v;
    Object.assign(t, { by: 0, from: p.id, fly: hard ? 2 : 1, t: 0, x: h.x, y: h.y, z: h.z, vx: dx / T, vy: clamp(dy / T + G * T / 2, -v, v), vz: dz / T, yaw: p.yaw, pitch: 0, spin: this.R(-5, 5) }); this.ev('throw', { id: p.id, tool: t.kind, on: t.on, hard, x: h.x, y: h.y, z: h.z });
  }

  step() {
    const S = this.s; S.t += DT * 1000; this.deck();
    for (const p of S.ps) { walk(S, p, p.mx, p.mz, DT); p.mud = max(0, p.mud - DT / MAN.mudFade); p.wet = max(0, p.wet - DT / MAN.wetFade); p.foam = max(0, p.foam - DT / MAN.foamFade); p.lock = max(0, p.lock - DT); }
    for (const t of [...S.tools]) if (!t.by) this.loose(t);
    for (const t of S.tools) if (t.on) this.spray(t);
    this.washing(); this.flock(); this.crowd();
  }

  /* ---------- 掉在地上、飛在空中的東西 ---------- */
  keepIn(t) { t.z = clamp(t.z, -Z + .25, Z + ROOM.out - .3); if (t.z < Z) t.x = clamp(t.x, -X + .25, X - .25); else t.x = clamp(t.x, -ROOM.ox + .3, ROOM.ox - .3); }
  home(t) { const h = HOMES[t.id - 1]; if (!h) return; Object.assign(t, { x: h.x, y: h.y, z: h.z, yaw: h.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, fly: 0, from: 0, t: 0, jam: 0, spin: 0 }); this.ev('home', { tool: t.kind, x: h.x, y: h.y, z: h.z }); }
  loose(t) {
    const S = this.s, h = HOMES[t.id - 1], home = h && abs(t.x - h.x) + abs(t.z - h.z) < .3; t.t += DT; if (home && !t.on && !t.fly && !(t.vx || t.vz)) { t.t = 0; return; }
    const f0 = ground(S, t.x, t.z); if (S.om && f0 && t.y < f0 + .3 && !t.by) { ride(t, S, DT); t.yaw = wrap(t.yaw - S.om * DT); } const low = ground(S, t.x, t.z) + .14, air = t.y > low + .02 || t.vy > 0;
    // 開著掉在地上：水管亂甩、泡泡槍打轉、吹風機被自己吹著跑
    if (t.on && !air) {
      const d = dirOf(t.yaw, t.pitch), k = t.kind;
      if (k === 'water') { if (this.rnd() < DT * 3.4) { t.vy = this.R(1.4, 3.4); t.vx = this.R(-2, 2) - d.x * 1.6; t.vz = this.R(-2, 2) - d.z * 1.6; t.spin = this.R(4, 11) * sign(this.rnd() - .5); t.pitch = this.R(-.1, 1.15); } }
      else if (k === 'foam') { t.spin += (3.2 - t.spin) * DT * 2; t.pitch = .45 + .3 * sin(S.t / 420); if (this.rnd() < DT * .8) t.vy = 1.2; }
      else { t.vx += (-d.x * 2.6 - t.vx) * DT * 3; t.vz += (-d.z * 2.6 - t.vz) * DT * 3; if (this.rnd() < DT * 1.2) { t.spin = this.R(-4, 4); t.pitch = this.R(.05, .5); } }
    }
    t.vy -= G * DT; const ox = t.x, oz = t.z, sp = hypot(t.vx, t.vy, t.vz), n = max(1, Math.ceil(sp * DT / .22));
    for (let i = 0; i < n; i++) { t.x += t.vx * DT / n; t.y += t.vy * DT / n; t.z += t.vz * DT / n; if (this.bump(t, ox, oz)) return; }
    t.yaw = wrap(t.yaw + t.spin * DT); if (!air || !t.fly) { const f = exp(-(t.on && t.kind !== 'foam' ? 1.2 : 4.5) * DT); t.vx *= f; t.vz *= f; t.spin *= exp(-(t.on ? .5 : 5) * DT); if (!t.on && hypot(t.vx, t.vz) < .05) t.vx = t.vz = t.spin = 0; }
    // 卡住、掉到場外（門外空地）、沒人要的：回原位。開著的留在場上，只有跑到門外才送回來
    const lost = t.z > Z + .5 ? 6 : t.on ? 1e9 : 45; if (h && !S.over && t.t > lost) this.home(t); if (!Number.isFinite(t.x + t.y + t.z)) this.home(t);
    // 拿不到的地方：架子或機器裡面、太高的地方，待 2.5 秒就回原位；開著的也一樣
    const jam = t.y > 1.8 || [...WALLS, ...BOXES].some(b => t.x > b[0] - .05 && t.x < b[3] + .05 && t.z > b[2] - .05 && t.z < b[5] + .05 && t.y < b[4] - .02 && t.y > b[1]); t.jam = jam && !t.fly ? (t.jam || 0) + DT : 0; if (h && t.jam > 2.5) this.home(t);
    if (S.over === 2 && h && t.z < Z + .6 && t.t > 1.5) this.kickOut(t);
  }
  /** 飛行中撞到東西。回傳 true＝這個東西處理完了（被接住、泥巴碎掉） */
  bump(t, ox, oz) {
    const S = this.s, mud = t.kind === 'mud', gone = (on, id = 0) => { this.splat(t, on, id); S.tools = S.tools.filter(q => q !== t); return true; };
    if (t.fly) for (const p of S.ps) {
      if (p.id === t.from && t.t < .45) continue; if (hypot(p.x - t.x, p.z - t.z) > .52 || t.y < p.y - .1 || t.y > p.y + 1.85) continue;
      if (!(mud && t.fly === 2) && !this.held(p.id)) { this.give(t, p); this.ev('catch', { id: p.id, tool: t.kind, on: t.on, x: p.x, y: 1.1, z: p.z }); return true; }
      if (mud) { p.mud = min(1, p.mud + .9); return gone('man', p.id); }
      const l = hypot(t.x - p.x, t.z - p.z) || 1; t.vx = (t.x - p.x) / l * 2.5; t.vz = (t.z - p.z) / l * 2.5; t.vy = 2; t.fly = 0; this.ev('bounce', { x: t.x, y: t.y, z: t.z, id: p.id }); break;
    }
    const w = S.w; if (t.fly && w && w.st !== W.MELT) {
      const s = washScale(w), l = this.local(w, t); if (SHAPE.some(([x, y, z, a, b, c]) => ((l.x - x) / (a + .1)) ** 2 + ((l.y - y) / (b + .1)) ** 2 + ((l.z - z) / (c + .1)) ** 2 < 1)) { if (mud) { this.soil(w, l); return gone('wash'); } t.vx *= -.35; t.vz *= -.35; t.x = ox; t.z = oz; t.fly = 0; this.ev('bounce', { x: t.x, y: t.y, z: t.z }); if (w.st === W.IDLE && s === 1) { w.st = W.HOP; w.stT = 0; this.ev('baa', { x: w.x, z: w.z, y: 1.5 }); } }
    }
    if (t.fly) for (const h of S.herd) { const r = herdR(h); if (t.y > r * 2.3 || hypot(h.x - t.x, h.z - t.z) > r * .95) continue; const l = hypot(t.vx, t.vz) || 1; h.vx += t.vx / l * 2.2; h.vz += t.vz / l * 2.2; h.push = HERD.shove; if (S.over && mud) this.scare(h); if (mud) { h.mud = 1; return gone('herd'); } t.vx *= -.35; t.vz *= -.35; t.fly = 0; this.ev('bounce', { x: t.x, y: t.y, z: t.z }); break; }
    // 牆、架子、地板、天花板
    for (const b of [...WALLS, ...BOXES]) { const g = .14; if (t.x < b[0] - g || t.x > b[3] + g || t.z < b[2] - g || t.z > b[5] + g || t.y < b[1] - g || t.y > b[4] + g) continue; if (mud) return gone('wall'); if (oz !== undefined && oz + .0 >= b[2] - g && oz <= b[5] + g && t.y > b[4] - .1 && t.vy < 0 && ox > b[0] - g && ox < b[3] + g) { t.y = b[4] + g; t.vy = 0; if (abs(t.vx) + abs(t.vz) < .6) { t.vx = b[3] <= 0 || b[0] + b[3] < 0 ? 1.2 : -1.2; } continue; } const inX = ox >= b[0] - g && ox <= b[3] + g; if (inX) { t.vz *= -.4; t.z = oz; } else { t.vx *= -.4; t.x = ox; } const q = { x: t.x, z: t.z }; outOf(q, .15, [b]); if (t.y < b[4]) { t.x = q.x; t.z = q.z; } t.fly = 0; }
    if (steep(S) && onPad(t.x, t.z, .14) && t.y < topOf(S) - .2) { if (mud) return gone('wall'); const d = hypot(t.x, t.z) || .01, r = PAD.r + .16; t.x *= r / d; t.z *= r / d; t.vx *= -.35; t.vz *= -.35; t.fly = 0; }   // 升高的台子側面
    this.keepIn(t); if (t.z < Z && t.y > ROOM.h - .2) { t.y = ROOM.h - .2; t.vy = min(0, t.vy); } if (t.z > Z + ROOM.out - .5 || (t.z > Z && abs(t.x) > ROOM.ox - .4)) t.fly = 0;
    const f = ground(S, t.x, t.z) + .14; if (t.y <= f && t.vy <= 0) { if (mud) return gone('floor'); t.y = f; if (t.vy < -2.2) { this.ev('clank', { x: t.x, y: t.y, z: t.z }); t.vy *= -.32; } else t.vy = 0; t.fly = 0; }
    return false;
  }
  splat(t, on, id) { this.ev('splat', { on, id, x: t.x, y: t.y, z: t.z }); }
  local(w, p) { const s = washScale(w), c = cos(w.yaw), n = sin(w.yaw), x = p.x - w.x, z = p.z - w.z; return { x: (x * c - z * n) / s, y: (p.y - w.y - baseOf(this.s, w)) / s, z: (x * n + z * c) / s }; }
  /** 泥巴打到台上的羊：最近的一區整個變髒，旁邊的只有很近才會 */
  soil(w, l) {
    if (w.st === W.CHEER) return; if (w.kind === K.paper) { w.water = max(0, w.water - .6); return; } if (w.bare) { w.v.fill(3); return; }
    const d = ZONES.map(([x, y, z]) => hypot(l.x - x, l.y - y, l.z - z)), m = min(...d); d.forEach((q, i) => { if (q === m || q < .5) w.v[i] = 0; });
  }

  /* ---------- 噴水、泡泡、風 ---------- */
  spray(t) {
    const S = this.s, { d, hit } = jet(S, t), k = t.kind; if (hit.k === 'wash') { const f = TOOLS[k].fat; this.scrub(hit.r, k, { x: hit.x + d.x * f, y: hit.y + d.y * f, z: hit.z + d.z * f }, t.by); }
    else if (hit.k === 'herd' && (k !== 'foam' || S.over)) { const h = hit.r; if (k === 'water') h.mud = max(0, h.mud - DT * 1.2); this.shove(h, d, k); }
    else if (hit.k === 'man') { const p = hit.r, l = hypot(d.x, d.z) || 1, f = k === 'dryer' ? 26 : k === 'water' ? 7 : 1; p.vx = clamp(p.vx + d.x / l * f * DT, -5.6, 5.6); p.vz = clamp(p.vz + d.z / l * f * DT, -5.6, 5.6);
      if (k === 'water') { p.mud = max(0, p.mud - DT * 1.8); p.foam = max(0, p.foam - DT * 2); p.wet = 1; } else if (k === 'foam') p.foam = min(1, p.foam + DT * 1.6); else { p.wet = max(0, p.wet - DT * 1.5); p.foam = max(0, p.foam - DT); } }
  }
  /** 水和風推動店裡的羊；快到大門時會自己對準門口走出去 */
  shove(h, d, k) {
    const S = this.s; h.push = HERD.shove; if (S.over) { h.shoo += DT; if (h.shoo >= HERD.shoo) return this.scare(h); } if (h.st === H.FLEE) return;
    let x = d.x, z = d.z; const l = hypot(x, z) || 1; x /= l; z /= l; if (h.z > Z - 4.6 && abs(h.x) < 5.5 && z > -.15) { const gx = clamp(h.x, -.7, .7) - h.x, gz = Z + 2.2 - h.z, g = hypot(gx, gz) || 1; x = x * .35 + gx / g; z = z * .35 + gz / g; }
    const v = HERD[k] || 1, q = hypot(x, z) || 1, e = 1 - exp(-9 * DT); h.vx += (x / q * v - h.vx) * e; h.vz += (z / q * v - h.vz) * e;
  }
  scare(h) { if (h.st === H.FLEE) return; h.st = H.FLEE; h.stT = 0; this.ev('baa', { x: h.x, y: 1.4, z: h.z }); }
  scrub(w, k, at, by) {
    if ([W.DROP, W.CHEER, W.MELT].includes(w.st) || away(w)) return; const q = stepOf(w), need = WASH.tools[min(3, q.k)];
    if (k !== need) { if (by && this.s.t >= (this.nag?.[by] || 0)) { (this.nag ||= {})[by] = this.s.t + 1600; this.ev('wrong', { id: by, need }); } return; }
    if (w.kind === K.paper) { w.water += DT; if (w.water >= WASH.paper) this.finish(w); return; }
    if (w.kind === K.mini) { w.slow = .5; for (let i = 0; i < N; i++) if (w.v[i] >= q.k && w.v[i] < q.k + 1) w.v[i] = min(q.k + 1, w.v[i] + DT / WASH.mini[q.k]); }
    else if (w.bare) for (let i = 0; i < N; i++) w.v[i] = min(4, w.v[i] + DT * .3);
    else { const l = this.local(w, at); for (let i = 0; i < N; i++) { const v = w.v[i]; if (v < q.k || v >= q.k + 1) continue; const z = ZONES[i], m = 1 - hypot(l.x - z[0], l.y - z[1], l.z - z[2]) / WASH.spread; if (m > 0) w.v[i] = min(q.k + 1, v + min(1, m * 1.5) * WASH.rate * DT); } }
    const n = stepOf(w).k; if (n === q.k) return; for (let i = 0; i < N; i++) if (w.v[i] < n) w.v[i] = n;   // 95% 就算過，剩下的補滿
    if (q.k === 2 && w.kind === K.fake) { w.bare = 1; w.v.fill(3); this.ev('reveal', { x: w.x, y: 1, z: w.z }); }
    if (n >= 4) this.finish(w); else this.ev('step', { k: n, x: w.x, y: 1.5 + this.s.rise, z: w.z });
  }
  /** 洗好（或融化）：在場每個人都登記 */
  finish(w) {
    const S = this.s, melt = w.kind === K.paper; w.st = melt ? W.MELT : W.CHEER; w.stT = 0; S.total = min(65535, S.total + 1); const isNew = S.ps.filter(p => !(p.dex >> w.kind & 1)).map(p => p.id); for (const p of S.ps) p.dex |= 1 << w.kind; this.ev('reg', { kind: w.kind, x: w.x, y: 1.6 + S.rise, z: w.z, isNew });
  }

  /* ---------- 台上的羊 ---------- */
  pick() { const S = this.s, l = KINDS.map((k, i) => k.w * (S.ps.some(p => !(p.dex >> i & 1)) ? NEWBOOST : 1)); let r = this.rnd() * l.reduce((a, b) => a + b, 0); for (let i = 0; i < l.length; i++) if ((r -= l[i]) < 0) return i; return 0; }
  spawn(kind = this.pick()) { const S = this.s; this.level(); S.w = { id: this.nid(), kind, st: W.DROP, stT: 0, x: 0, y: 5, z: 0, yaw: this.R(-PI, PI), v: new Array(N).fill(0), water: 0, slow: 0, bare: 0, prank: this.R(...WASH.prank), turn: 0, tx: 0, tz: 0 }; this.ev('come', { kind: 0 }); return S.w; }
  nid() { const S = this.s; do S.nid = S.nid % 250 + 1; while (S.herd.some(h => h.id === S.nid)); return S.nid; }
  washing() {
    const S = this.s, w = S.w;
    if (!w) { if (S.over) return; S.nextT -= DT; if (S.nextT <= 0 && (S.nextT < -6 || !S.herd.some(h => onPad(h.x, h.z, .7)))) this.spawn(); return; }
    w.stT += DT; const to = st => { w.st = st; w.stT = 0; };
    switch (w.st) {
      case W.DROP: w.y = max(0, 5 * (1 - (w.stT / WASH.drop) ** 2)); if (w.stT >= WASH.drop) { w.y = 0; this.ev('land', { x: w.x, y: topOf(S), z: w.z }); to(w.kind === K.mini ? W.RUN : W.IDLE); w.turn = this.R(...WASH.miniTurn); if (w.kind === K.mini) this.goal(w); } break;
      case W.IDLE: if (w.bare) break; w.prank -= DT; if (w.prank > 0) break; w.prank = this.R(...WASH.prank); { const near = S.ps.filter(p => hypot(p.x - w.x, p.z - w.z) < 6), r = this.rnd(), dirty = avg(w.v.map(v => lookOf(v).dirt)); if (near.length && r < .4) { to(W.SHAKE); } else if (r < .7) { to(W.TURN); w.turn = this.R(.8, 2.4) * (this.rnd() < .5 ? -1 : 1); } else { to(W.HOP); if (near.length && dirty > .3) this.kick(w, near); } this.ev('baa', { x: w.x, y: 1.6, z: w.z }); } break;
      case W.SHAKE: { const a = w.stT - DT, b = .55; if (a < b && w.stT >= b) { const l = w.v.map(lookOf), mud = avg(l.map(q => q.dirt)) > .3, wet = avg(l.map(q => q.wet)) > .2; this.ev('shake', { mud, wet, x: w.x, y: topOf(S) + 1.3, z: w.z }); for (const p of S.ps) if (hypot(p.x - w.x, p.z - w.z) < WASH.splash) { if (mud) p.mud = min(1, p.mud + .4); if (wet || !mud) p.wet = 1; } } if (w.stT > 1.2) to(W.IDLE); break; }
      case W.TURN: w.yaw = wrap(w.yaw + w.turn * DT / 1.1); if (w.stT > 1.1) to(W.IDLE); break;
      case W.HOP: w.y = max(0, .55 * sin(PI * clamp(w.stT / .5))); if (w.stT > .5) { w.y = 0; to(W.IDLE); } break;
      case W.CHEER: w.y = w.stT < 1.6 ? .35 * abs(sin(w.stT / 1.6 * PI * 3)) : 0; if (w.stT >= WASH.cheer) { this.join(w); this.after(); } break;
      case W.MELT: if (w.stT >= 3.4) this.after(); break;
      case W.RUN: this.scamper(w); break;
      case W.FLY: w.yaw = wrap(w.yaw + 7 * DT); if (this.arc(w, PAD.air, w.turn, 0, 1.75 - .45 * w.turn)) { this.ev('thud', { x: w.x, y: .1, z: w.z, hi: w.kind === K.mini ? 1 : 0 }); to(W.DIZZY); } break;
      case W.DIZZY: if (w.stT > PAD.daze) to(W.BACK); break;
      case W.BACK: { const d = hypot(w.x, w.z), aim = wrap(atan2(-w.x, -w.z) + sin(w.stT * 3.4) * .5 - w.yaw); w.yaw = wrap(w.yaw + clamp(aim, -4.5 * DT, 4.5 * DT)); if (abs(aim) < 1) { w.x += sin(w.yaw) * PAD.back * DT; w.z += cos(w.yaw) * PAD.back * DT; } outOf(w, w.kind === K.mini ? .32 : .8, SOLID); if (d < PAD.r + 1.1 || w.stT > PAD.lost) { w.tx = w.tz = 0; this.ev('baa', { x: w.x, y: 1.4, z: w.z, hi: w.kind === K.mini ? 1 : 0 }); to(W.JUMP); } break; }
      case W.JUMP: { const a = wrap(atan2(-w.x, -w.z) - w.yaw); if (hypot(w.x, w.z) > .6) w.yaw = wrap(w.yaw + clamp(a, -9 * DT, 9 * DT)); if (this.arc(w, PAD.jump, 0, topOf(S), 1.1 + S.rise * .9)) { w.y = 0; w.prank = this.R(...WASH.prank); w.turn = this.R(...WASH.miniTurn); this.ev('back', { x: w.x, y: topOf(S), z: w.z }); to(w.kind === K.mini ? W.RUN : W.IDLE); if (w.kind === K.mini) this.goal(w); } break; }
    }
  }
  after() { this.level(); this.s.w = null; this.s.nextT = WASH.next; }
  kick(w, near) { const p = near.reduce((a, b) => hypot(a.x - w.x, a.z - w.z) < hypot(b.x - w.x, b.z - w.z) ? a : b), dx = p.x - w.x, dz = p.z - w.z, l = hypot(dx, dz) || 1, t = this.tool(this.tid(), 'mud', { x: w.x + dx / l * 1.5, y: 1.5 + this.s.rise, z: w.z + dz / l * 1.5 }), T = max(.25, (l - 1.5) / 8); Object.assign(t, { fly: 2, t: .1, vx: dx / l * 8, vz: dz / l * 8, vy: (p.y + 1.2 - t.y) / T + G * T / 2 }); this.s.tools.push(t); this.ev('kick', { x: t.x, y: t.y, z: t.z }); }
  /** 迷你羊：離最近的人遠一點的地方當目標 */
  goal(w) { let b = [0, 5], m = -1; const S = this.s; for (let i = 0; i < 7; i++) { const x = this.R(-X + 1.6, X - 1.6), z = this.R(-Z + 1.8, Z - 1.4); if (onPad(x, z, .8)) continue; const d = min(12, ...S.ps.map(p => hypot(p.x - x, p.z - z))) - hypot(w.x - x, w.z - z) * .25; if (d > m) { m = d; b = [x, z]; } } [w.tx, w.tz] = b; }
  /** 迷你羊：一直跑，不會停；被噴到時慢下來，單人也追得到 */
  scamper(w) {
    w.slow = max(0, w.slow - DT); const v = WASH.miniSpeed * (w.slow ? WASH.miniSlow : 1), dx = w.tx - w.x, dz = w.tz - w.z, l = hypot(dx, dz), ox = w.x, oz = w.z, S = this.s, g0 = ground(S, ox, oz), h0 = w.y + g0; w.turn -= DT;
    if (l < .5 || w.turn <= 0) { this.goal(w); w.turn = this.R(...WASH.miniTurn); if (this.rnd() < .3) this.ev('baa', { x: w.x, y: .4, z: w.z, hi: 1 }); } else w.yaw = wrap(w.yaw + clamp(wrap(atan2(dx, dz) - w.yaw), -8 * DT, 8 * DT));
    w.x += sin(w.yaw) * v * DT; w.z += cos(w.yaw) * v * DT; outOf(w, .32, SOLID); if (steep(S) && !g0 && onPad(w.x, w.z, .3)) { const q = (PAD.r + .3) / (hypot(w.x, w.z) || 1); w.x *= q; w.z *= q; } w.x = clamp(w.x, -X + .4, X - .4); w.z = clamp(w.z, -Z + .4, Z - .5); if (hypot(w.x - ox, w.z - oz) < v * DT * .3) { this.goal(w); w.yaw = wrap(w.yaw + 1.2); } w.y = max(.16 * abs(sin(w.stT * 13)), h0 - 6 * DT - ground(S, w.x, w.z));
  }
  join(w) { const a = this.R(-PI, PI), h = { id: w.id, kind: w.kind, x: w.x, z: w.z, yaw: w.yaw, vx: 0, vz: 0, st: H.LEAVE, stT: 0, rest: 0, tx: sin(a) * 5, tz: cos(a) * 4.6, push: 0, shoo: 0, mud: 0 }; this.s.herd.push(h); return h; }

  /* ---------- 店裡的羊群 ---------- */
  spot(h) { for (let i = 0; i < 12; i++) { h.tx = this.R(-X + 1.3, X - 1.3); h.tz = this.R(-Z + 1.4, Z - 1.3); if (!onPad(h.tx, h.tz, 1)) return; } }
  flock() {
    const S = this.s, L = S.herd, slots = HERD.slots;
    if (S.over === 2) { const by = L.filter(h => h.st !== H.FLEE).sort((a, b) => hypot(a.x, a.z - Z) - hypot(b.x, b.z - Z)).slice(0, slots.length), free = slots.map((_, i) => i); for (const h of by) { let b = free[0]; for (const i of free) if (hypot(slots[i][0] - h.x, slots[i][1] + Z - h.z) < hypot(slots[b][0] - h.x, slots[b][1] + Z - h.z)) b = i; free.splice(free.indexOf(b), 1); h.slot = b + 1; } for (const h of L) if (!by.includes(h)) h.slot = 0; }
    for (const h of L) {
      h.stT += DT; h.push = max(0, h.push - DT); if (!h.push) h.shoo = max(0, h.shoo - DT * .2); let vx = 0, vz = 0; const go = (x, z, v) => { const dx = x - h.x, dz = z - h.z, l = hypot(dx, dz); if (l < .25) return true; vx = dx / l * v; vz = dz / l * v; return false; };
      if (h.st === H.FLEE) { if (h.z < Z - .3 && abs(h.x) > ROOM.gate - herdR(h)) go(0, Z - 1.6, HERD.flee); else go(h.z < Z + 1 ? clamp(h.x, -1, 1) : h.x * 1.2, Z + 20, HERD.flee); }
      else if (S.over) {   // 擠滿：先跟著人把他們推出去，再讓幾隻到門口
        const p = S.ps.filter(p => inside(p)).sort((a, b) => hypot(a.x - h.x, a.z - h.z) - hypot(b.x - h.x, b.z - h.z))[0]; if (h.slot && S.over === 2) go(slots[h.slot - 1][0], Z + slots[h.slot - 1][1], 1.7); else if (p) go(p.x * 1.05, p.z - 1.5, 2.7); else go(h.x * .7, min(Z - 1.6, h.z * .7), .7); }
      else if (h.push) { vx = h.vx; vz = h.vz; h.tx = h.x + vx; h.tz = h.z + vz; if (h.z > Z + .25) this.scare(h); }
      else if (h.st === H.STAND) { if (h.stT > h.rest) { h.st = H.WALK; h.stT = 0; this.spot(h); if (this.rnd() < .25) this.ev('baa', { x: h.x, y: 1.4, z: h.z, soft: 1 }); } }
      else if (go(h.tx, h.tz, HERD.walk * (h.kind === K.mini ? 2 : 1)) || h.stT > 9) { h.st = H.STAND; h.stT = 0; h.rest = this.R(...HERD.rest); }
      const e = 1 - exp(-(h.push ? 14 : 5) * DT); if (!h.push || h.st === H.FLEE || S.over) { h.vx += (vx - h.vx) * e; h.vz += (vz - h.vz) * e; } h.x += h.vx * DT; h.z += h.vz * DT; if (h.push && h.st !== H.FLEE) { h.vx *= exp(-2.2 * DT); h.vz *= exp(-2.2 * DT); }
      if (hypot(h.vx, h.vz) > .25) h.yaw = wrap(h.yaw + clamp(wrap(atan2(h.vx, h.vz) - h.yaw), -(h.st === H.FLEE ? 8 : 3.2) * DT, (h.st === H.FLEE ? 8 : 3.2) * DT));
    }
    // 互相推開：越擠越動不了
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, r = herdR(a) + herdR(b), d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; if ((a.st === H.FLEE && a.stT > 2.5) || (b.st === H.FLEE && b.stT > 2.5)) continue; const d = sqrt(d2) || .01, m = min(.12, (r - d) * .5), x = (d2 ? dx / d : 1) * m, z = dz / d * m, wa = a.st === H.FLEE ? .25 : 1, wb = b.st === H.FLEE ? .25 : 1; a.x -= x * wa; a.z -= z * wa; b.x += x * wb; b.z += z * wb; }
      for (const h of L) this.fence(h);
    }
    if (S.w && away(S.w) && S.w.y < 1.2) for (const h of L) for (const [x, z, r] of washRings(S.w)) if (ring(h, x, z, r + herdR(h) * .8, .2)) this.fence(h);   // 甩出來的羊落地、走回去時，旁邊的羊會讓開
    for (const p of S.ps) for (const h of L) { if (S.over && inside(p)) continue; const r = herdR(h) + MAN.r, dx = h.x - p.x, dz = h.z - p.z, d = hypot(dx, dz); if (d < r && d > .01) { h.x += dx / d * (r - d) * .35; h.z += dz / d * (r - d) * .35; this.fence(h); } }
    S.herd = L.filter(h => { if (h.st === H.FLEE && (h.z > Z + 7.2 || h.stT > 14)) { this.ev('left', { kind: h.kind, x: h.x, y: .8, z: h.z }); return false; } return true; });
  }
  /** 牆、洗羊台；沒被趕的羊不會自己走出大門 */
  fence(h) {
    const S = this.s, r = herdR(h) * .86, out = h.st === H.FLEE || h.push > 0 || (S.over === 2 && h.slot), g = ROOM.gate - r;
    if (h.z > Z - r) { if (out && (abs(h.x) < g || h.z > Z + w2 + r)) { if (h.z < Z + w2 + r) h.x = clamp(h.x, -g, g); } else if (h.z > Z + w2) h.z = max(h.z, Z + w2 + r); else h.z = Z - r; }
    h.x = clamp(h.x, -X + r, X - r); h.z = max(h.z, -Z + r); if (h.z < Z) outOf(h, r * .8, BOXES);
    if (h.st === H.LEAVE && !onPad(h.x, h.z, r)) { h.st = H.WALK; h.stT = 0; } if (h.st === H.LEAVE || ((S.over || h.st === H.FLEE) && !steep(S))) return;
    if (onPad(h.x, h.z, r * .85)) { const d = hypot(h.x, h.z) || .01, e = min(PAD.r + r * .85 - d, (steep(S) ? 9 : 3) * DT); h.x += h.x / d * e; h.z += h.z / d * e; if (h.st === H.FLEE || h.push) h.x += (sign(h.x) || 1) * DT * .8; }
  }

  /* ---------- 擠滿與恢復 ---------- */
  count() { return this.s.herd.filter(h => h.st !== H.FLEE).length; }
  /** 地上的工具被羊群踢到門外，沒拿工具的人才有東西可以趕羊 */
  kickOut(t) { const [x, z] = OUTSIDE[t.id - 1]; Object.assign(t, { x, y: .6, z: Z + z, vx: 0, vy: 1.5, vz: 0, fly: 0, t: 0, yaw: PI, pitch: 0 }); this.ev('clank', { x, y: .5, z: t.z }); }
  crowd() {
    const S = this.s, n = this.count(); if (S.over) S.overT += DT;
    if (!S.over) { if (n >= HERD.max && !S.w) { this.level(); S.over = 1; S.overT = 0; this.ev('over', { k: 1 }); } return; }
    if (S.over === 1 && (S.overT > 9 || (S.overT > 1.5 && !S.ps.some(p => inside(p))))) { S.over = 2; for (const t of S.tools) if (!t.by && t.kind !== 'mud' && t.z < Z + .6) this.kickOut(t); for (const p of S.ps) if (inside(p)) { p.x = clamp(p.x, -1, 1); p.z = Z + 4; } this.ev('over', { k: 2 }); }
    if (n <= HERD.ok) { S.over = 0; S.overT = 0; S.nextT = 2.5; for (const h of S.herd) { h.slot = 0; h.shoo = 0; if (h.st !== H.FLEE) { if (h.z > Z - .4) this.scare(h); } } this.ev('over', { k: 0 }); }
  }
}

/* ================= 快照（完整狀態，換房主就靠它） ================= */
const u8 = 0, u16 = 1, u32 = 2, mm = 3, ang = 4, unit = 5, cs = 6, v16 = 7, i8 = 8, f01 = 9, SIZE = [1, 2, 4, 2, 2, 1, 2, 2, 1, 2];
const FP = { id: u8, x: mm, y: mm, z: mm, yaw: ang, pitch: ang, mx: i8, mz: i8, vx: v16, vz: v16, mud: unit, wet: unit, foam: unit, lock: cs, lockBy: u8, dex: u16, ack: u16, act: u8 };
const FT = { id: u8, kind: u8, x: mm, y: mm, z: mm, vx: v16, vy: v16, vz: v16, yaw: ang, pitch: ang, on: u8, by: u8, fly: u8, from: u8, t: cs, jam: cs, spin: v16 };
const FH = { id: u8, kind: u8, x: mm, z: mm, yaw: ang, vx: v16, vz: v16, st: u8, stT: cs, rest: cs, tx: mm, tz: mm, push: cs, shoo: cs, mud: unit, slot: u8 };
const FW = { id: u8, kind: u8, st: u8, stT: cs, x: mm, y: mm, z: mm, yaw: ang, water: cs, slow: cs, bare: u8, prank: cs, turn: v16, tx: mm, tz: mm };
const F0 = { t: u32, seed: u32, round: u8, over: u8, overT: cs, nextT: v16, nid: u8, tid: u8, total: u16, spin: v16, om: v16, pang: ang, lift: u8, rise: mm, hot: cs };
const len = F => Object.values(F).reduce((a, k) => a + SIZE[k], 0), LP = len(FP), LT = len(FT), LH = len(FH), LW = len(FW) + N * 2, L0 = len(F0), MAGIC = 0x57;
const num = v => Number.isFinite(+v) ? +v : 0;
function put(D, o, F, s) {
  for (const k in F) { const v = num(k === 'kind' && F === FT ? TKIND.indexOf(s.kind) : s[k]), t = F[k];
    if (t === u8) D.setUint8(o, v & 255); else if (t === u16) D.setUint16(o, v & 65535); else if (t === u32) D.setUint32(o, Math.round(v) >>> 0); else if (t === mm) D.setInt16(o, clamp(Math.round(v * 1000), -32767, 32767)); else if (t === ang) D.setInt16(o, Math.round(v * 10000)); else if (t === unit) D.setUint8(o, Math.round(clamp(v) * 255)); else if (t === cs) D.setUint16(o, clamp(Math.round(v * 100), 0, 65535)); else if (t === v16) D.setInt16(o, clamp(Math.round(v * 500), -32767, 32767)); else if (t === i8) D.setInt8(o, Math.round(clamp(v, -1, 1) * 127)); else D.setUint16(o, Math.round(v * 10000)); o += SIZE[t]; }
  return o;
}
function get(D, o, F) {
  const s = {}; for (const k in F) { const t = F[k]; s[k] = t === u8 ? D.getUint8(o) : t === u16 ? D.getUint16(o) : t === u32 ? D.getUint32(o) : t === mm ? D.getInt16(o) / 1000 : t === ang ? D.getInt16(o) / 10000 : t === unit ? D.getUint8(o) / 255 : t === cs ? D.getUint16(o) / 100 : t === v16 ? D.getInt16(o) / 500 : t === i8 ? D.getInt8(o) / 127 : D.getUint16(o) / 10000; o += SIZE[t]; }
  if (F === FT) { s.kind = TKIND[s.kind] || 'water'; s.on = !!s.on; } return s;
}
export function pack(S) {
  const n = 5 + L0 + S.ps.length * LP + S.tools.length * LT + S.herd.length * LH + (S.w ? LW : 0), b = new ArrayBuffer(n), D = new DataView(b); D.setUint8(0, MAGIC); D.setUint8(1, S.ps.length); D.setUint8(2, S.tools.length); D.setUint8(3, S.herd.length); D.setUint8(4, S.w ? 1 : 0);
  let o = put(D, 5, F0, S); for (const p of S.ps) o = put(D, o, FP, p); for (const t of S.tools) o = put(D, o, FT, t); for (const h of S.herd) o = put(D, o, FH, h); if (S.w) { o = put(D, o, FW, S.w); for (const v of S.w.v) { D.setUint16(o, Math.round(v * 10000)); o += 2; } } return b;
}
/** 解開快照；長度或種類不對就回傳 null */
export function unpack(b) {
  try {
    const D = new DataView(b); if (D.getUint8(0) !== MAGIC) return null; const np = D.getUint8(1), nt = D.getUint8(2), nh = D.getUint8(3), nw = D.getUint8(4); if (np > 8 || nt > 40 || nh > 60 || nw > 1 || b.byteLength !== 5 + L0 + np * LP + nt * LT + nh * LH + nw * LW) return null;
    const S = get(D, 5, F0); let o = 5 + L0; const many = (n, F, l) => Array.from({ length: n }, () => { const s = get(D, o, F); o += l; return s; }); S.ps = many(np, FP, LP); S.tools = many(nt, FT, LT); S.herd = many(nh, FH, LH); S.w = null;
    if (nw) { S.w = get(D, o, FW); o += len(FW); S.w.v = Array.from({ length: N }, () => { const v = D.getUint16(o) / 10000; o += 2; return v; }); if (S.w.kind >= KINDS.length) return null; } return S.herd.some(h => h.kind >= KINDS.length) ? null : S;
  } catch { return null; }
}
export function packInput(seq, mx, mz, yaw, pitch) { const b = new ArrayBuffer(9), D = new DataView(b); D.setUint8(0, 1); D.setUint16(1, seq); D.setInt8(3, Math.round(mx * 127)); D.setInt8(4, Math.round(mz * 127)); D.setInt16(5, Math.round(wrap(yaw) * 10000)); D.setInt16(7, Math.round(pitch * 10000)); return b; }
export function unpackInput(b) { if (b.byteLength !== 9) return null; const D = new DataView(b); if (D.getUint8(0) !== 1) return null; let mx = D.getInt8(3) / 127, mz = D.getInt8(4) / 127; const l = hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; } return { seq: D.getUint16(1), mx, mz, yaw: D.getInt16(5) / 10000, pitch: D.getInt16(7) / 10000 }; }
