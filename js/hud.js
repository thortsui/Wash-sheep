// 遊戲中的畫面：準心、步驟進度、兩顆按鈕、提示、名牌、圖鑑登記卡、泥巴遮住畫面。只讀狀態。
import { WASH, TOOLS, HERD, KINDS, K, DESK, PAD } from './config.js';
import { stepOf, needOf, handsOf, away, W, H } from './sim.js';
import { I } from './icons.js';
import { Guide } from './guide.js';
const $ = i => document.getElementById(i), set = (e, k, v) => { if (e[k] !== v) e[k] = v; }, { sin, cos, PI, min, max } = Math, clamp = v => min(1, max(0, v));
/** 圓滑的泥巴形狀：n 個凸點的封閉曲線，純色 */
function blob(seed, n = 9) { const p = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, r = 37 + 11 * sin(seed * 3.1 + i * 2.3); return [50 + cos(a) * r, 50 + sin(a) * r]; }), m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = v => v.map(x => x.toFixed(1)).join(' '); let d = 'M' + f(m(p[n - 1], p[0])); p.forEach((q, i) => { d += `Q${f(q)} ${f(m(q, p[(i + 1) % n]))}`; }); return d + 'Z'; }
/* [左%, 上%, 大小(vmax), 出現門檻]：先邊緣，髒得多才有中間 */
const MUD = [[4, 8, 34, 0], [96, 14, 38, 0], [8, 88, 40, .05], [93, 92, 42, .05], [50, 2, 26, .15], [1, 50, 28, .2], [100, 55, 28, .2], [42, 97, 30, .25], [33, 34, 17, .45], [64, 62, 19, .5], [70, 30, 12, .6], [36, 68, 11, .65]];
const SUDS = [[3, 20, 15], [9, 7, 10], [97, 30, 14], [91, 8, 11], [4, 78, 16], [97, 80, 17], [14, 96, 11], [85, 97, 12], [55, 1, 10], [60, 99, 9]], DROPS = [[8, 24, 3.4], [16, 60, 2.6], [90, 38, 3.2], [82, 70, 2.4], [28, 10, 2.4], [70, 12, 3], [24, 86, 2.8], [76, 90, 2.4]];
export class Hud {
  constructor() {
    this.btn = [$('b1'), $('b2')]; $('steps').replaceChildren(...WASH.steps.map(t => { const d = document.createElement('div'), i = document.createElement('i'), s = document.createElement('span'); s.textContent = t; d.append(i, s); return d; })); this.steps = [...$('steps').children]; this.tags = new Map(); this.guide = new Guide(); this.t = 0; this.sayT = this.cardT = 0; this.queue = [];
    const ns = 'http://www.w3.org/2000/svg', mk = (l, d, c, extra = '') => l.map(([x, y, s], i) => { const v = document.createElementNS(ns, 'svg'); v.setAttribute('viewBox', '0 0 100 100'); v.style.cssText = `left:${x}%;top:${y}%;width:${s}vmax;height:${s}vmax;margin:${-s / 2}vmax;display:none`; v.innerHTML = `<path d="${d(i)}" fill="${c}"/>${extra}`; $('screenfx').append(v); return v; });
    const ring = 'M50 5a45 45 0 1 0 .01 0Z'; this.suds = mk(SUDS, () => ring, '#fbf3ff', '<path d="M50 5a45 45 0 1 0 .01 0Z" fill="none" stroke="#e2cdf0" stroke-width="4"/><circle cx="34" cy="32" r="9" fill="#fff"/>'); this.drops = mk(DROPS, () => 'M50 4C70 36 82 52 82 66a32 32 0 0 1-64 0C18 52 30 36 50 4Z', '#8fd8ff', '<ellipse cx="38" cy="64" rx="7" ry="11" fill="#e6f8ff"/>'); this.mud = mk(MUD, i => blob(i + 1), '#6b4526');
  }
  show(v) { $('hud').hidden = !v; if (!v) { this.queue.length = 0; $('card').hidden = $('say').hidden = $('over').hidden = true; this.sayT = this.cardT = 0; this.guide.hide(); } }
  /** 一句提示，2 秒多 */
  /** need＝這句話講的是「現在要用哪一種」：步驟換了就馬上收掉，不會和「現在用：」矛盾 */
  say(t, s = 2.4, need = null) { this.sayNeed = need; const e = $('say'); set(e, 'textContent', t); e.hidden = false; this.sayT = s; }
  /** 圖鑑登記卡 */
  register(kind, isNew, pic, n) { this.queue.push({ kind, isNew, pic, n }); }
  update(dt, S, me, view, nameOf, input) {
    this.t += dt; const p = S.ps.find(p => p.id === me), w = S.w, n = S.herd.filter(h => h.st !== H.FLEE).length;   // 正在跑出大門的不算，和規則一樣
    // 步驟
    const live = w && w.st !== W.DROP, done = w && [W.CHEER, W.MELT].includes(w.st), q = live ? stepOf(w) : { k: 0, p: 0 }; this.steps.forEach((e, i) => { const v = done || i < q.k ? 1 : live && i === q.k ? q.p : 0, c = done || i < q.k ? 'done' : live && i === q.k ? 'now' : ''; set(e, 'className', c); const t = v.toFixed(2); if (e.v !== t) { e.v = t; e.firstChild.style.setProperty('--k', t); } });
    if (this.sayNeed && this.sayNeed !== (live && !done && !S.over ? needOf(w) : null)) { this.sayNeed = null; this.sayT = 0; $('say').hidden = true; }
    set($('need'), 'textContent', S.over ? '先把羊趕出大門' : w && away(w) ? '羊頭暈了，等牠走回台上' : S.hot > PAD.warn ? '羊快飛出去了，按「停止」！' : done ? '洗好了！' : live ? `現在用：${TOOLS[needOf(w)].name}` : '下一隻髒羊快來了'); set($('count'), 'textContent', `店裡 ${n}／${HERD.max} 隻`); $('count').classList.toggle('full', n >= HERD.ok);
    const o = $('over'); o.hidden = !S.over; if (S.over) { set(o.children[0], 'textContent', '店裡擠爆了，把羊趕出大門！'); set(o.children[1], 'textContent', S.over === 1 ? '羊要把大家擠出去了' : `用水或風噴門口的羊，還要趕 ${Math.max(1, n - HERD.ok)} 隻`); }
    // 按鈕
    if (p) { const h = handsOf(S, me), [a, b] = this.btn, mud = h.tool === 'mud', T = TOOLS[h.tool]; const key = h.a === 'desk' && DESK.keys[h.b]; const txt = key ? key.name : h.a === 'steal' ? '搶走' : h.a === 'pick' ? '拿起' : mud ? '用力丟' : h.on ? T.off : T.on, ic = key ? key.k : h.a === 'steal' ? 'steal' : h.a === 'pick' ? (h.ok ? h.tool : 'hand') : h.tool; this.face(a, txt, ic); this.face(b, '丟', 'toss'); a.classList.toggle('dim', !h.ok); a.classList.toggle('live', h.a === 'use' && !!h.on); a.classList.toggle('steal', h.a === 'steal'); a.classList.toggle('desk', !!key); if (key) a.style.setProperty('--k', key.color); b.classList.toggle('dim', !h.drop); b.setAttribute('aria-disabled', !h.drop); a.setAttribute('aria-disabled', !h.ok); this.hands = h;
      const A = view.aim, held = h.a === 'use' && !mud, on = A?.k === 'wash' && live && !done && !away(w); const far = on && held && Math.hypot(A.x - p.x, A.z - p.z) > T.range; this.far = far && h.on ? (this.far || 0) + dt : 0; if (this.far > 1.2) { this.far = -2; this.say(`${T.name}噴不到，走近一點`, 1.6); } $('cross').className = h.a === 'steal' || (key && h.ok) ? 'hit' : on && held && !far ? h.tool === needOf(w) ? 'hit' : 'bad' : '';
      this.splash(p); }
    document.body.classList.toggle('touch', input.touch);
    $('keys').hidden = !!(input.touch || input.locked || matchMedia('(pointer:coarse)').matches);
    // 提示
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) $('say').hidden = true;
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) $('card').hidden = true; if (this.cardT <= 0 && this.queue.length) { const c = this.queue.shift(), e = $('card'), x = e.children[1].children, Q = KINDS[c.kind]; e.children[0].hidden = !c.pic; if (c.pic) e.children[0].src = c.pic; x[0].textContent = c.isNew ? `圖鑑登記　新！${c.n}／${KINDS.length}` : '圖鑑登記'; x[1].textContent = Q.name; x[2].textContent = Q.tip; e.hidden = false; this.cardT = c.isNew ? 4.2 : 2.6; }
    const used = this.taken(); this.guide.lead(dt, S, me, view, nameOf, used); this.names(S, me, view, nameOf, used); this.guide.rest(S, view, used);
  }
  face(b, t, ic) { set(b.children[1], 'textContent', t); if (b.ic !== ic) { b.ic = ic; b.children[0].innerHTML = I[ic] || I.hand; } }
  /** 泥巴、泡泡、水滴遮住畫面 */
  splash(p) {
    const put = (l, f) => l.forEach((e, i) => { const k = f(i); if (Math.abs((e.k ?? -1) - k) < .01) return; e.k = k; e.style.display = k > .02 ? 'block' : 'none'; e.style.transform = `scale(${k.toFixed(3)})`; });
    put(this.mud, i => clamp((p.mud - MUD[i][3]) * 2.6)); put(this.suds, i => clamp((p.foam - .1 - i * .04) * 2.4)); put(this.drops, i => p.wet > .3 ? clamp((p.wet - .3 - i * .05) * 3) : 0);
  }
  /** 面板、提示、按鈕、搖桿佔掉的範圍。提示一出現或換字就馬上重量 */
  taken() { const k = ['say', 'card', 'over', 'keys'].map(i => $(i).hidden ? '' : $(i).textContent).join('|') + innerWidth + 'x' + innerHeight; if (k !== this.kk || (this.kt = (this.kt || 0) + 1) % 8 === 0) { this.kk = k; this.keep = [...document.querySelectorAll('.top>*,#tools,.act,#stick')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect()); } return [...this.keep]; }
  /** 其他人的名字：不壓到面板、按鈕，也不互相重疊 */
  names(S, me, view, nameOf, used) {
    const seen = new Set(), l = S.ps.filter(p => p.id !== me).map(p => ({ p, d: Math.hypot(p.x - view.cam.position.x, p.z - view.cam.position.z) })).sort((a, b) => a.d - b.d);
    for (const { p } of l) { seen.add(p.id); let e = this.tags.get(p.id); if (!e) { e = document.createElement('div'); $('labels').append(e); this.tags.set(p.id, e); } const n = nameOf(p.id); if (e.textContent !== n) { e.textContent = n; e.w = 0; } e.w ||= e.offsetWidth; const s = view.project(p.x, p.y + 1.95, p.z), W0 = e.w || 60, r = s && { left: s[0] - W0 / 2, right: s[0] + W0 / 2, top: s[1] - 22, bottom: s[1] }, ok = r && r.left > 2 && r.right < view.w - 2 && r.top > 2 && r.bottom < view.h - 2 && !used.some(b => r.left < b.right + 3 && r.right > b.left - 3 && r.top < b.bottom + 3 && r.bottom > b.top - 3); e.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { used.push(r); e.style.transform = `translate(${r.left.toFixed(1)}px,${r.top.toFixed(1)}px)`; } }
    for (const [id, e] of this.tags) if (!seen.has(id)) { e.remove(); this.tags.delete(id); }
  }
}
