// 找東西的標示：場上沒人拿的工具各有一個彩色標示；現在該拿的那把（或該洗的羊）用最大的箭頭指，不在畫面裡就貼著邊緣指方向。
// 每個人依自己的狀況各算各的（目標由 sim.js 的 seekOf 決定）。所有標示都避開面板、按鈕、搖桿、提示字和準心。
import { TOOLS, GEAR, MUDPILE, K } from './config.js';
import { W } from './sim.js';
import { I } from './icons.js';
const { atan2, sin, cos, PI, abs, min, max, hypot } = Math, $ = i => document.getElementById(i), CROSS = 24;
const hit = (a, b, g = 4) => a.left < b.right + g && a.right > b.left - g && a.top < b.bottom + g && a.bottom > b.top - g;
class Mark {
  constructor(cls) { const e = this.e = document.createElement('div'); e.className = 'mk ' + cls; e.innerHTML = '<i></i><b></b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22 2.500 6.500Q12 10.500 21.500 6.500Z"/></svg>'; [this.i, this.b, this.a] = e.children; e.style.visibility = 'hidden'; $('marks').append(e); this.t = null; this.r = null; this.s = cls === 'main' ? 34 : 22; this.tip = cls === 'main' ? 30 : 20; }
  /** 換內容，量好大小 */
  set(icon, text, color, cls = '') { const k = icon + text + color + cls; if (k !== this.t) { this.t = k; this.i.innerHTML = I[icon] || ''; this.b.textContent = text; this.b.hidden = !text; this.e.style.setProperty('--c', color); if (this.cls) this.e.classList.remove(this.cls); if (this.cls = cls) this.e.classList.add(cls); this.w = this.e.offsetWidth; this.h = this.e.offsetHeight; } }
  hide() { this.r = null; this.e.style.visibility = 'hidden'; }
  /** 放在 x,y（左上角），箭頭朝 (dx,dy)；r＝連箭頭一起的範圍 */
  put(x, y, dx, dy, r, bounce = 0, ax = 0) { const w = this.w / 2, h = this.h / 2, k = min(w / (abs(dx) || 1e-6), h / (abs(dy) || 1e-6)), o = k + this.tip - this.s / 2 - 2; this.r = r; this.e.style.visibility = 'visible'; this.e.style.transform = `translate(${(x + dx * bounce).toFixed(1)}px,${(y + dy * bounce).toFixed(1)}px)`; this.a.style.transform = `translate(${(w + ax + dx * o - this.s / 2).toFixed(1)}px,${(h + dy * o - this.s / 2).toFixed(1)}px) rotate(${(atan2(dy, dx) - PI / 2).toFixed(3)}rad)`; }
}
export class Guide {
  constructor() { this.main = new Mark('main'); this.chips = {}; this.pile = new Mark('chip'); this.t = 0; this.info = null; }
  hide() { this.main.hide(); this.pile.hide(); for (const k in this.chips) this.chips[k].hide(); this.info = null; }
  /** 最重要的那一個，先排；用掉的範圍加進 used */
  lead(dt, S, me, view, nameOf, used) {
    this.t += dt; const q = view.seek, m = this.main, low = view.h < 360; if (m.low !== low) { m.low = low; m.t = null; m.s = low ? 24 : 34; m.tip = low ? 21 : 30; }   // 橫著拿的小手機用小一號
    const bounce = 2 + 2 * sin(this.t * 6); this.info = null; if (!q) return m.hide(); const H = view.hands; let at, tag = 0;
    if (q.tool) { const t = q.tool, n = TOOLS[t.kind].name, p = t.by && S.ps.find(p => p.id === t.by), grab = p ? H?.a === 'steal' && H.who === t.by : view.near?.id === t.id; m.set(t.kind, p ? grab ? '搶走 ' + n : nameOf(t.by) + ' 拿著' : grab ? '拿起 ' + n : '拿' + n, GEAR.colors[t.kind], grab ? 'near' : ''); at = p ? [p.x, p.y + 1.95, p.z] : [t.x, view.tools.top(t), t.z]; tag = p ? 26 : 0; }
    else { const w = q.sheep; if (w.st === W.DROP) return m.hide(); m.set('sheep', w.kind === K.mini ? '迷你羊' : '髒羊', '#ffd23c'); at = [w.x, w.y + (w.kind === K.mini ? 1.05 : 2.5), w.z]; }
    const s = view.project(...at), on = s && s[0] > 6 && s[0] < view.w - 6 && s[1] > 6 && s[1] < view.h - 6;
    if (q.sheep && on && (q.sheep.kind !== K.mini || view.aim?.k === 'wash')) return m.hide();   // 羊就在眼前，不用再指
    // 先放在名牌上面；上面沒空位就蓋過名牌（名牌會自己收起來），再不行就往下一點
    if (on && (tag ? [26, 0, -26] : [0, -20]).some(k => this.above(m, s[0], s[1] - k, view, used, bounce, k > 0 || !tag && !k ? 110 : 0))) { this.info = { at: 'on', ...q }; return used.push(m.r); }
    if (on && this.beside(m, s[0], s[1] + 24, view, used, bounce)) { this.info = { at: 'on', ...q }; return used.push(m.r); }
    if (!this.edge(m, at, s, view, used, bounce)) { m.set(q.tool ? q.tool.kind : 'sheep', '', q.tool ? GEAR.colors[q.tool.kind] : '#ffd23c'); this.edge(m, at, s, view, used, bounce); }   // 整句放不下就只留圖示
    this.info = { at: m.r ? 'edge' : 'none', ...q }; if (m.r) used.push(m.r);
  }
  /** 其他沒人拿的工具：小標示；走近對準時變大並寫出名稱 */
  rest(S, view, used) {
    const seen = new Set(); for (const t of S.tools) { if (t.kind === 'mud') continue; seen.add(t.id); const m = this.chips[t.id] ||= new Mark('chip'), near = view.near?.id === t.id; if (t.by || view.seek?.tool?.id === t.id) { m.hide(); continue; } m.set(t.kind, near ? '拿起 ' + TOOLS[t.kind].name : '', GEAR.colors[t.kind], near ? 'near' : ''); const s = view.project(t.x, view.tools.top(t), t.z); if (s && this.above(m, s[0], s[1], view, used, 0, near ? 110 : 40)) used.push(m.r); else m.hide(); }
    for (const k in this.chips) if (!seen.has(+k)) this.chips[k].hide(); const m = this.pile; if (!view.near?.pile) return m.hide(); m.set('mud', '拿起 泥巴球', '#e0a56b', 'near'); const s = view.project(MUDPILE.x, 1.35, MUDPILE.z); if (s && this.above(m, s[0], s[1], view, used, 0, 110)) used.push(m.r); else m.hide();
  }
  free(r, view, used) { const c = view.w / 2, d = view.h / 2; return r.left > 3 && r.right < view.w - 3 && r.top > 3 && r.bottom < view.h - 3 && !hit(r, { left: c - CROSS, right: c + CROSS, top: d - CROSS, bottom: d + CROSS }, 0) && !used.some(b => hit(r, b)); }
  /** 放在目標正上方，箭頭朝下；被擋到就往上挪；框可以往旁邊讓，箭頭還是對準目標 */
  above(m, x, y, view, used, bounce, far) { for (let up = 0; up <= far; up += 8) for (const sx of [0, -.35, .35]) { const e = m.w / 2 + 8, cx = min(view.w - e, max(e, x + sx * m.w)), ax = x - cx; if (abs(ax) > max(2, m.w / 2 - 16)) continue; const r = { left: cx - m.w / 2 - 2, right: cx + m.w / 2 + 2, top: y - up - m.h - m.tip - 6, bottom: y - up }; if (this.free(r, view, used)) { m.put(cx - m.w / 2, r.top + 6, 0, 1, r, bounce, ax); return true; } } return false; }
  /** 上方沒有空位：在目標附近找最近的空位，箭頭指回目標 */
  beside(m, x, y, view, used, bounce) { const G = m.tip + 2, k0 = m.h / 2 + G; for (let k = k0; k < 190; k += 14) for (let i = 0; i < 24; i++) { const a = -PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 12, c = cos(a), s = sin(a), px = x + c * (k + abs(c) * m.w / 2), py = y + s * k, r = { left: px - m.w / 2 - G, right: px + m.w / 2 + G, top: py - m.h / 2 - G, bottom: py + m.h / 2 + G }; if (!this.free(r, view, used)) continue; const dx = x - px, dy = y - py, l = hypot(dx, dy) || 1; m.put(px - m.w / 2, py - m.h / 2, dx / l, dy / l, r, bounce); return true; } return false; }
  /** 不在畫面裡：沿著邊緣找離正確方向最近的空位，箭頭指向目標 */
  edge(m, at, s0, view, used, bounce) {
    const v = view.local(...at), behind = v.z > -.2; let dx = v.x, dy = -v.y; if (behind) { dx = dx < 0 ? -1 : 1; dy = .12; } else { const f = Math.tan(view.cam.fov * PI / 360); dx = v.x / -v.z / (f * view.cam.aspect) * view.w; dy = -v.y / -v.z / f * view.h; } const l = hypot(dx, dy) || 1; dx /= l; dy /= l;
    const G = m.tip + 2, W2 = view.w / 2, H2 = view.h / 2, A = atan2(dy, dx); for (let inn = 0; inn < 5; inn++) for (let i = 0; i < 37; i++) {
      const a = A + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 32, c = cos(a), s = sin(a), X = W2 - m.w / 2 - G - 5 - inn * 22, Y = H2 - m.h / 2 - G - 5 - inn * 22; if (X < 0 || Y < 0) break; const k = min(X / (abs(c) || 1e-6), Y / (abs(s) || 1e-6)), x = W2 + c * k, y = H2 + s * k, r = { left: x - m.w / 2 - G, right: x + m.w / 2 + G, top: y - m.h / 2 - G, bottom: y + m.h / 2 + G };
      if (this.free(r, view, used)) { let ux = dx, uy = dy; if (s0 && !behind) { ux = s0[0] - x; uy = s0[1] - y; const q = hypot(ux, uy) || 1; ux /= q; uy /= q; } m.put(x - m.w / 2, y - m.h / 2, ux, uy, r, bounce); return true; }
    }
    m.hide(); return false;
  }
}
