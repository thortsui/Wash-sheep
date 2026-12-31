// 選單畫面：首頁、等待室、配對、換房主、玩法、各種提示。只負責 DOM，動作交給 main.js 的 act。
import { drawQR } from './qr.js';
import { GAME, MATCH, MAN, WASH, TOOLS, HERD } from './config.js';
import { I } from './icons.js';
import * as dex from './dex.js';
const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
/** 房號：全形轉半形，去掉其他字（從聊天貼上時常有） */
const digits = v => v.normalize('NFKC').replace(/\D/g, '').slice(0, 6);
export class Ui {
  constructor(act) {
    this.act = act; this.pics = []; const on = (i, f) => $(i).addEventListener('click', () => { act.click(); f(); }), nm = () => $('name').value, join = () => { document.activeElement?.blur(); act.join(nm(), digits($('code').value)); };
    $('hform').addEventListener('submit', e => { e.preventDefault(); document.activeElement?.blur(); if (!$('hlink').hidden) { act.click(); act.join(nm(), this.linkCode); } });
    on('bhost', () => act.host(nm())); on('bsolo', () => act.solo(nm())); on('bjoin', join); on('bmatch', () => act.match()); on('bother', () => { act.clearLink(); this.home('', null); }); $('name').addEventListener('input', () => this.err(''));
    const fix = e => { if (e.isComposing) return; const t = e.target, v = digits(t.value); if (t.value !== v) t.value = v; }; $('code').addEventListener('input', fix); $('code').addEventListener('compositionend', fix); $('code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); join(); } });
    on('bstart', () => act.start()); on('bexit', () => this.ask(true)); on('bcopy', () => this.copy()); on('bguide', () => this.guide(true)); on('mguide', () => this.guide(true)); on('mcancel', () => act.leave()); on('mleave', () => act.leave()); on('msafe', () => this.consent(true)); on('mpc', () => act.instead('solo')); on('mroom', () => act.instead('host')); on('bcancel', () => act.cancel());
    on('cono', () => this.consent(false)); on('cook', () => { this.consent(false); act.agree(); }); on('ano', () => this.ask(false)); on('ayes', () => { this.ask(false); act.leave(); }); on('aguide', () => { this.ask(false); this.guide(true); }); on('gclose', () => this.guide(false)); on('gok', () => this.guide(false)); on('bmenu', () => this.ask(true)); on('bdex', () => { dex.show(); act.pause(); }); on('dclose', () => { $('dex').hidden = true; act.pause(); });
    $('bdex').innerHTML = I.dex; $('bfull').innerHTML = I.full; $('bmenu').innerHTML = I.exit; $('bmute').addEventListener('click', () => this.mute(act.mute())); $('bfull').hidden = !document.fullscreenEnabled; on('bfull', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => { }); });
    addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('dex').hidden) $('dclose').click(); else if (!$('guide').hidden) $('gclose').click(); else if (!$('ask').hidden) $('ano').click(); }); this.fillGuide();
  }
  /** 有卡片蓋著時不能操作遊戲 */
  get covered() { return ['guide', 'dex', 'ask', 'consent', 'busy', 'migrate'].some(i => !$(i).hidden); }
  fillGuide() {
    const h = t => el('h3', '', t), ul = (...l) => { const u = el('ul', 'dots'); u.append(...l.map(t => el('li', '', t))); return u; }, f = el('ul', 'flow'); f.append(...WASH.steps.map((t, i) => { const li = el('li'); li.innerHTML = I[WASH.tools[i]]; li.append(el('span', '', `${i + 1} ${t}`), el('small', '', TOOLS[WASH.tools[i]].name)); return li; }));
    $('gbody').replaceChildren(h('照順序洗，和洗車一樣'), f, ul('噴到哪裡就乾淨到哪裡，整隻羊都要噴到，才會進下一步。', '每種工具只有 1 把，洗好的羊會登記進圖鑑，總共 12 種。'),
      h('操作'), ul('手機：左手推搖桿走路，滑畫面轉視角，右手按兩顆按鈕。', '電腦：WASD 走路，滑鼠轉視角，左鍵或 E 是第一顆，右鍵或 Q 是第二顆。', '第一顆：拿起、打開、關掉。按一下打開，再按一下才會關。', '第二顆：把手上的東西丟出去。開著丟，它會自己繼續噴。', '對準拿著東西的人，第一顆會變成「搶走」。'),
      h('洗羊台控制台'), ul('走到台子旁邊的紅色控制台，準心對準大按鈕，按第一顆。手上拿著工具也能按。', '順時鐘、逆時鐘各有三段速度，再按一次更快；按反方向會先變慢。「停止」馬上停。', '高度有三段，按上升、下降一次動一段。換下一隻羊會回到原本的樣子。', '用最快轉太久，羊會頭暈飛出去，要等牠自己走回台上。看到紅燈閃就快按停止。'),
      h('小心'), ul('泥巴球丟到羊，那裡要重洗；丟到人，畫面會被泥巴遮住，沖水就乾淨。', `洗好的羊會留在店裡。滿 ${HERD.max} 隻會把大家擠出去，要從大門把羊趕到剩 ${HERD.ok} 隻。`, '平常也可以用水或風，把羊趕出大門。'));
  }
  guide(v) { $('guide').hidden = !v; if (v) $('gbody').scrollTop = 0; else this.act.taught(); this.act.pause(); }
  face(i) { const e = el('i', 'face'); if (Number.isInteger(i) && this.pics[i]) e.style.backgroundImage = `url(${this.pics[i]})`; else e.textContent = '？'; return e; }
  skins(pics, v) { this.pics = pics; for (const b of document.querySelectorAll('.skins')) b.replaceChildren(...MAN.names.map((n, i) => { const e = el('button'); e.type = 'button'; e.append(this.face(i), el('span', '', n)); e.addEventListener('click', () => { this.act.click(); this.act.skin(e.classList.contains('on') ? null : i); }); return e; })); this.skin(v); }
  skin(v) { for (const b of document.querySelectorAll('.skins')) [...b.children].forEach((e, i) => { e.classList.toggle('on', i === v); e.setAttribute('aria-pressed', i === v); }); }
  mute(v) { $('bmute').innerHTML = v ? I.off : I.on; $('bmute').setAttribute('aria-label', v ? '打開聲音' : '靜音'); }
  screen(n) { for (const i of ['home', 'lobby', 'match']) $(i).hidden = i !== n; const to = n ? $(n).querySelector('.bar0') : document.body; if ($('tools').parentNode !== to) to.append($('tools')); $('bmenu').hidden = n !== null; document.body.dataset.at = n || 'game'; this.sig = this.msig = ''; }
  home(name, code) { if (name && !$('name').value) $('name').value = name; this.linkCode = code || null; $('lcode').textContent = code || ''; $('hlink').hidden = !code; $('hnew').hidden = !!code; }
  err(t) { $('herr').textContent = t || ''; if (t) $('herr').scrollIntoView({ block: 'nearest' }); }
  busy(t, p, cancel, sub) { $('busy').hidden = !t; if (!t) return; $('btext').textContent = t; $('bsub').textContent = sub || ''; $('bsub').hidden = !sub; $('bcancel').hidden = !cancel; $('bbar').parentNode.hidden = p == null; if (p != null) $('bbar').style.transform = `scaleX(${p})`; }
  ask(v) { $('asktext').textContent = this.act.offline() ? '要離開洗羊店嗎？' : '要離開房間嗎？'; $('ask').hidden = !v; this.act.pause(); }
  consent(v, read = this.act.agreed()) { $('consent').hidden = !v; if (v) { $('cono').hidden = read; $('cook').textContent = read ? '知道了' : '同意並配對'; } }
  async copy() { const t = this.link; let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { const a = el('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { } a.remove(); } $('bcopy').textContent = ok ? '已複製！' : '複製失敗'; clearTimeout(this.ct); this.ct = setTimeout(() => $('bcopy').textContent = '複製連結', 2000); }
  item(p, r, me, isHost) { const li = el('li', [p.id === me && 'me', !p.on && 'off'].filter(Boolean).join(' ')); li.append(this.face(p.own || p.in ? p.skin : null), el('span', '', p.name)); if (p.id === me) li.append(el('em', '', '你')); if (!r.match && p.id === r.hostId) li.append(el('em', '', '房主')); if (!p.on) li.append(el('em', '', '斷線')); if (isHost && p.id !== me) { const b = el('button', '', '請離'); b.type = 'button'; b.setAttribute('aria-label', '請離 ' + p.name); b.addEventListener('click', () => this.act.kick(p.id)); li.append(b); } return li; }
  lobby(r, me, isHost, link) {
    if (this.link !== link) { this.link = link; drawQR($('qr'), link, { size: 720, dark: '#0b4152' }); } const sig = JSON.stringify([r, me, isHost]); if (sig === this.sig) return; this.sig = sig; const play = r.phase === 'play'; $('rcode').textContent = r.code; $('pn').textContent = `${r.players.filter(p => p.on).length}／${GAME.maxPlayers}`; $('plist').replaceChildren(...r.players.map(p => this.item(p, r, me, isHost)));
    $('ptip').textContent = play ? '遊戲進行中，選好造型就可以進去。' : isHost ? '朋友掃 QR Code 或輸入房號就能加入，一個人也可以開始。' : '等房主按開始。中途也可以加入。'; $('bstart').textContent = play ? '進入遊戲' : isHost ? '開始遊戲' : '等房主開始'; $('bstart').disabled = !play && !isHost;
  }
  /** 配對等待。r 是 null 代表還在找；wait＝等了幾毫秒；far＝有人在等但網路連不過去 */
  match(r, me, isHost, wait, far) {
    const on = r ? r.players.filter(p => p.on).length : 0, w = Math.floor(wait / 1000), go = r?.count > 0, alone = far && on < 2; $('mnum').replaceChildren(...(go ? [el('b', '', r.count), ' 秒後開始'] : r ? [el('b', '', `${on}／${MATCH.need}`), ' 人'] : ['正在找人…'])); $('mstat').textContent = go ? '準備開店！' : `已等 ${w < 60 ? w + ' 秒' : Math.floor(w / 60) + ' 分 ' + w % 60 + ' 秒'}，${MATCH.few} 人以上就會開始倒數`;
    $('mslow').hidden = go || wait < (alone ? 12000 : MATCH.slow); $('mwhy').textContent = alone ? '有人在等，但你們的網路連不起來。可以換成 Wi-Fi 或行動網路再配對，或先玩別的。' : '現在人比較少，要不要先玩別的？'; const sig = JSON.stringify([r?.players, me, isHost]); if (sig === this.msig) return; this.msig = sig;
    $('mlist').replaceChildren(...Array.from({ length: MATCH.need }, (_, i) => r?.players[i] ? this.item(r.players[i], r, me, isHost) : el('li', 'none', '等人中')));
  }
  migrate(m, nameOf, me) {
    const on = m && (m.state === 'waiting' || m.state === 'chosen'); $('migrate').hidden = !on; if (!on) return; this.ask(false); $('mleft').textContent = m.left > 0 ? m.left : '…'; $('mhead').textContent = m.why === 'left' || m.why === 'hidden' ? '房主離開，正在選擇新的房主' : m.why === 'moved' ? '正在換新的房主' : '房主離開或斷線，正在選擇新的房主';
    $('mtext').textContent = m.state === 'chosen' ? `新房主是 ${nameOf(m.newHostId)}${m.newHostId === me ? '（你）' : ''}。${m.left > 0 ? '倒數結束後從剛才的進度繼續。' : '正在連線，請稍等…'}` : m.left <= 0 || m.late ? '還沒接上，再等一下…' : m.why === 'lost' ? '可能是房主離開了，也可能是你的網路斷了。' : '羊和進度都會保留。';
  }
}
