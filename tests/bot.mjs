// 測試用的自動玩家：會走到旁邊、瞄準指定的點、照步驟洗羊。只用公開的按鈕，不直接改進度
import { ZONES, WASH, ROOM, MAN, DESK } from '../js/config.js'; import { dirOf, pivotOf, handsOf, stepOf, needOf, jet, W, DT, KEYS, baseOf, away } from '../js/sim.js';
const { atan2, hypot, sin, cos } = Math;
export function face(p, x, y, z) { for (let i = 0; i < 6; i++) { const o = pivotOf(p), dx = x - o.x, dy = y - o.y, dz = z - o.z; p.yaw = atan2(dx, dz); p.pitch = Math.max(-1.05, Math.min(.95, atan2(dy, hypot(dx, dz)))); } }
export const run = (S, sec, f) => { const l = []; for (let i = 0; i < sec / DT; i++) { if (f && f(i) === false) break; S.step(); l.push(...S.take()); } return l; };
export const put = (S, id, x, z) => Object.assign(S.actor(id), { x, z, y: 0, vx: 0, vz: 0, mx: 0, mz: 0 });
/** 讓 id 拿到某種工具（真的走拿起的流程） */
export function grab(S, id, kind, n = 0) { const p = S.actor(id); const o = S.held(id); if (o) { o.on = false; S.act(id, 1); o.kind === 'mud' ? S.s.tools = S.s.tools.filter(q => q !== o) : S.home(o); } const t = S.s.tools.filter(t => t.kind === kind && !t.by)[n]; put(S, id, t.x * .86, t.z); face(p, t.x, .9, t.z); if (!S.act(id, 0)) throw Error('拿不到 ' + kind); if (S.held(id)?.kind !== kind) throw Error('拿錯 ' + S.held(id)?.kind); return S.held(id); }
export const zoneAt = (w, i, base = Math.hypot(w.x, w.z) < 2 ? .34 : 0) => { const [x, y, z] = ZONES[i], s = w.kind === 11 ? .42 : 1, c = cos(w.yaw), n = sin(w.yaw); return { x: w.x + (x * c + z * n) * s, y: base + w.y + y * s, z: w.z + (-x * n + z * c) * s }; };
/** 對準最需要洗的那一區：繞一圈找噴得到的位置站（真人也是繞著走） */
export function scrubAim(S, id) {
  const w = S.s.w, k = stepOf(w).k, p = S.actor(id); let b = 0, m = 9; w.v.forEach((v, i) => { if (v < m) { m = v; b = i; } }); const z = zoneAt(w, b, baseOf(S.s, w)), mini = w.kind === 11, r = mini ? 2.2 : 3.2; let best = null, d0 = 9;
  for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI, x = w.x + sin(a) * r, y = w.z + cos(a) * r; if (Math.abs(x) > 9.4 || Math.abs(y) > 7.4) continue; put(S, id, x, y); face(p, z.x, z.y, z.z); const t = S.held(id), h = t && t.kind !== 'mud' ? jet(S.s, t).hit : null; if (h && h.k !== 'wash') continue; const d = h ? hypot(h.x - z.x, h.y - z.y, h.z - z.z) : 1; if (d < d0) { d0 = d; best = [x, y]; } }
  if (best) put(S, id, ...best); face(p, z.x, z.y, z.z); return k;
}
/** 從頭洗到登記，回傳事件 */
export function washAll(S, id, max = 200) {
  const ev = []; let i = 0; while (S.s.w && [W.DROP].includes(S.s.w.st)) { S.step(); ev.push(...S.take()); }
  while (S.s.w && ![W.CHEER, W.MELT].includes(S.s.w.st)) { if (i++ > max / DT) throw Error('洗不完 kind=' + S.s.w.kind + ' ' + JSON.stringify(stepOf(S.s.w))); if (away(S.s.w)) { S.step(); ev.push(...S.take()); continue; } const need = needOf(S.s.w); let t = S.held(id); if (!t || t.kind !== need) { if (t?.on) S.act(id, 0); t = grab(S, id, need); } scrubAim(S, id); if (!t.on) S.act(id, 0); S.step(); ev.push(...S.take()); }
  ev.sec = i * DT; return ev;
}
/** 像真人一樣用走的追迷你羊：不瞬移，準心轉動有速度上限和誤差，換工具也要走過去拿。回傳花了幾秒 */
export function chase(S, id, max = 150) {
  const p = S.actor(id), w = S.s.w, turn = (y, h) => { const d = Math.atan2(sin(y - p.yaw), cos(y - p.yaw)); p.yaw += Math.max(-4.5 * DT, Math.min(4.5 * DT, d)); p.pitch += Math.max(-3 * DT, Math.min(3 * DT, h - p.pitch)); }, look = (x, y, z) => { const q = { ...p }; face(q, x, y, z); turn(q.yaw, q.pitch); }, walkTo = (x, z, near) => { let dx = x - p.x, dz = z - p.z; const l = hypot(dx, dz); if (l < near) { p.mx = p.mz = 0; return true; } if (Math.abs(p.x) < 3 && Math.abs(p.z) < 3 && S.s.w.kind !== 11) dx += 2; p.mx = dx / l; p.mz = dz / l; return false; };
  for (let i = 0; i < max / DT; i++) {
    if (S.s.w !== w || w.st === W.CHEER) { p.mx = p.mz = 0; return i * DT; } const need = needOf(w), t = S.held(id), g = S.s.tools.find(t => t.kind === need);
    if (t && t.kind !== need) { if (t.on) S.act(id, 0); S.act(id, 1); } else if (!t) { look(g.x, g.y, g.z); if (walkTo(g.x, g.z, 1.7) && handsOf(S.s, id).tool === need) S.act(id, 0); }
    else { if (!t.on) S.act(id, 0); const e = .12; look(w.x + sin(i / 9) * e, .4 + sin(i / 13) * e, w.z + cos(i / 11) * e); walkTo(w.x, w.z, 3); } S.step(); S.take();
  }
  throw Error('追不到：' + JSON.stringify(stepOf(w)));
}
/** 走到控制台前面，準心對準第 b 顆；push 會真的按下去 */
export function atDesk(S, id, b, dx = 0, dz = 1.5) { const k = KEYS[b]; put(S, id, k.x + dx - .3, DESK.z + dz); face(S.actor(id), k.x, k.y, k.z); return S.actor(id); }
export function push(S, id, b) { atDesk(S, id, b); return S.act(id, 0); }
