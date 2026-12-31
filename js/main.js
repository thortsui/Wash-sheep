// 進入點：把 session（遊戲與連線）、view（3D）、hud、ui、輸入、聲音接起來。
import { VERSION, KINDS, K, TOOLS, MAN, WASH } from './config.js';
import { Sim, W } from './sim.js';
import { createSession, loadName, saveName, blankName, codeFromUrl, linkFor, okCode, loadSkin, saveSkin } from './session.js';
import { View } from './view.js';
import { Hud } from './hud.js';
import { Ui } from './ui.js';
import { Input } from './input.js';
import * as snd from './sound.js';
import * as dex from './dex.js';
import { hex } from './net.js';

const q = new URLSearchParams(location.search), $ = i => document.getElementById(i), T = q.has('debug') ? window.WASH_TEST ||= {} : {}, secret = hex(16), flag = (k, v) => { try { if (v) localStorage.setItem(k, '1'); return localStorage.getItem(k) === '1'; } catch { return false; } };
const view = new View($('gl')), hud = new Hud(); let s = null, frame = null, mig = null, mode = 'home', seq = 0, ready = false, skin = loadSkin(), agreed = flag('washMatchOk'), taught = flag('washTaught'), yaw = Math.PI, pitch = -.12, fresh = true, wrongT = 0, freeze = false;
const room = () => s?.room || null, meP = () => room()?.players.find(p => p.id === s.me), nameOf = id => room()?.players.find(p => p.id === id)?.name || '玩家', playing = () => mode === 'game' && !!s && !mig && !ui.covered, gate = () => input.enable(playing());

/* 首頁和等待室背景：三個人正在洗一隻羊 */
const menu = (() => {
  const S = Sim.create([{ id: 1 }, { id: 2 }, { id: 3 }], 7), w = S.spawn(K.white), at = [[-2.6, 1.5, 'water'], [2.7, .7, 'foam'], [1.7, 3.1, 'dryer']]; Object.assign(w, { st: W.IDLE, stT: 5, y: 0, yaw: .55, prank: 999 }); w.v = w.v.map((_, i) => [.1, .9, 1.9, 1.6][i % 4]);
  S.s.ps.forEach((p, i) => { const [x, z, k] = at[i], t = S.s.tools.find(t => t.kind === k), dx = -x, dz = -z; Object.assign(p, { x, z, yaw: Math.atan2(dx, dz), pitch: -.04 }); S.give(t, p); t.on = i < 2; });
  [[K.red, -6, -2], [K.cow, 5.6, -3], [K.candy, -5, -5], [K.gold, 4.2, -5.2], [K.mini, -3.6, 3.4], [K.lion, 6.6, 1.6]].forEach(([kind, x, z], i) => { const h = S.join({ id: 100 + i, kind, x, z, yaw: Math.atan2(-x * .4, 6 - z) }); h.st = 0; }); return S.s;
})();
const TRYING = { unreachable: '房主還沒回應，可能切到別的 App 了。請他打開遊戲畫面，這裡會自動再試，最久 1 分鐘。', nobody: '還找不到這個房間。請房主打開遊戲畫面，這裡會自動再試。', nat: '找到房主了，但網路還連不起來，正在再試一次。', signal: '媒合服務還沒回應，正在再試。' };

const act = {
  click() { snd.unlock(); snd.play('tap', .6); }, mute() { snd.unlock(); snd.setMuted(!snd.isMuted()); return snd.isMuted(); }, pause: gate, agreed: () => agreed, offline: () => !!s?.offline,
  taught() { taught = flag('washTaught', true) || true; },
  /** 沒填回傳 ''（房主會自動取名）；太長回傳 null */
  name(v) { const n = saveName(v) || (blankName(v) ? '' : null); if (n === null) { ui.err('名字最多 8 個字'); $('name').focus(); return null; } $('name').value = n; return n; },
  host(v) { const n = this.name(v); if (n !== null) this.enter(n, x => x.host(), '正在開房間'); }, solo(v) { const n = this.name(v); if (n !== null) this.enter(n, x => x.solo(), '準備中', true); },
  join(v, c) { const n = this.name(v); if (n === null) return; if (!okCode(c)) return ui.err('房號是 6 位數字'); this.enter(n, x => x.join(c, { patient: c === ui.linkCode }), '正在加入房間 ' + c); },
  async enter(name, go, text, offline = false) {
    const my = ++seq; ui.err(''); ui.busy(text, null, true); this.drop(); const old = s; s = null; old?.leave(); const x = this.pend = make(name, offline); x.on('trying', e => { if (my === seq) ui.busy(text, null, true, TRYING[e.why]); });
    try { await go(x); if (my !== seq) { x.leave(); return; } this.pend = null; s = x; mig = null; ui.busy(null); if (!offline) try { history.replaceState(null, '', linkFor(x.code).replace(location.origin, '') + (q.has('debug') ? '&debug' : '')); } catch { } refresh(); }
    catch (e) { if (my !== seq) return; this.pend = null; ui.busy(null); home(); ui.err((e.code && e.message) || '連線失敗，請再試一次'); if (!e.code) console.error(e); }
  },
  match() { if (!agreed) return ui.consent(true); seq++; ui.err(''); saveName($('name').value); this.drop(); const old = s; s = null; old?.leave(); this.clearLink(); const x = s = make('', false, true); mig = null; refresh(); x.match().catch(e => { if (s !== x) return; s = null; home(); ui.err(e.code ? e.message : '連線失敗，請再試一次'); if (!e.code) console.error(e); }); },
  agree() { if (agreed) return; agreed = flag('washMatchOk', true) || true; this.match(); }, instead(to) { this.leave(); to === 'solo' ? this.solo($('name').value) : this.host($('name').value); },
  skin(v) { if (s && room() && s.setSkin(v) === false) return; skin = v; saveSkin(v); ui.skin(v); }, start() { if (!s) return; if (room()?.phase === 'play') s.enter(); else s.start(); }, kick(id) { s?.kick(id); },
  drop() { const x = this.pend; this.pend = null; x?.leave(); }, cancel() { seq++; this.drop(); ui.busy(null); home(); }, clearLink() { const u = new URLSearchParams(location.search); u.delete('room'); try { history.replaceState(null, '', location.pathname + (u.size ? '?' + u : '')); } catch { } },
  /** 畫面一換，連點的第二下會按到首頁的按鈕，先擋一下 */
  leave() { if (!s) return; const x = s; x.leave(); if (s === x) { s = null; this.clearLink(); home(); } $('shield').hidden = false; setTimeout(() => $('shield').hidden = true, 300); },
};
const ui = new Ui(act); ui.mute(snd.isMuted());
const input = new Input({ zone: $('zone'), stick: $('stick'), knob: $('knob'), look: $('look'), buttons: hud.btn, onLook(a, b) { yaw = Math.atan2(Math.sin(yaw + a), Math.cos(yaw + a)); pitch = Math.max(MAN.pitch[0], Math.min(MAN.pitch[1], pitch + b)); }, onPress(i) {
  snd.unlock(); if (!playing()) return; const h = hud.hands; send(); if (i === 1 && h && !h.drop) return hud.say('手上沒有東西可以丟', 1.4); if (i === 0 && h && !h.ok && h.a !== 'desk') hud.say('走近一點，才拿得到東西', 1.6); s.press(i); navigator.vibrate?.(10);
}, onLock() { } });

function make(name, offline, match) {
  const o = { name, skin, dex: dex.bits() }; if (match) Object.assign(o, { match, secret, slotPrefix: T?.slotPrefix }); if (offline) o.offline = true; else if (T?.transport) o.transport = T.transport; const x = createSession(o), mine = f => (...a) => { if (s === x) f(...a); };
  x.on('change', mine(refresh)); x.on('event', mine(event)); x.on('seek', mine(refresh)); x.on('error', mine(e => { if (mode === 'game') hud.say(e.msg || '發生錯誤'); }));
  x.on('migrate', mine(m => { mig = m.state === 'waiting' || m.state === 'chosen' ? m : null; ui.migrate(m, nameOf, x.me); gate(); if (m.state === 'resumed' && m.newHostId && mode === 'game') hud.say(m.newHostId === x.me ? '你是新的房主' : '新房主：' + nameOf(m.newHostId)); }));
  x.on('end', mine(e => { s = null; mig = null; ui.migrate(null); ui.ask(false); if (['left', 'kicked'].includes(e.why)) act.clearLink(); home(); if (e.why !== 'left') ui.err(e.msg); })); return x;
}
function to(m) { if (mode === m) return; mode = m; frame = null; fresh = true; view.fx?.clear?.(); hud.show(m === 'game'); if (m !== 'game') { $('dex').hidden = $('guide').hidden = true; } ui.screen(m === 'game' ? null : m); if (m === 'game' && !taught) ui.guide(true); gate(); }
function home() { mode = ''; to('home'); ui.consent(false); ui.home(loadName(), codeFromUrl()); }
/** 依房間狀態決定畫面：配對、等待室、遊戲中 */
function refresh() { if (!s) return; const r = room(); if (s.mt && r?.phase !== 'play') { to('match'); return waiting(); } if (!r) return; if (r.phase === 'play' && meP()?.in) return to('game'); to('lobby'); ui.lobby(r, s.me, s.isHost, s.link || linkFor(r.code)); }
function waiting() { if (mode === 'match' && s) ui.match(room(), s.me, s.isHost, s.since ? Date.now() - s.since : 0, s.far); } setInterval(waiting, 500);

const near = e => { if (e.x === undefined) return 1; const c = view.cam.position; return 1 / (1 + Math.max(0, Math.hypot(e.x - c.x, e.z - c.z) - 3) * .13); };
function event(e) {
  if (e.t === 'reg') { const n = dex.add(e.kind); if (mode === 'game') hud.register(e.kind, n, dex.pic(e.kind), dex.size()); snd.play('done', .7); if (n) setTimeout(() => snd.play('new_kind', .7), 500); if (e.kind === K.paper) snd.play('paper_melt', .8); }
  if (mode !== 'game') return; view.fx.event(e); const v = near(e), me = s.me;
  switch (e.t) {
    case 'toggle': snd.play(e.on ? 'switch_on' : 'switch_off', v); break; case 'pick': case 'catch': snd.play('pick', v); if (e.t === 'catch' && e.id === me) hud.say(`接到${TOOLS[e.tool].name}了！`, 1.6); break;
    case 'steal': snd.play('steal', v); if (e.from === me) { hud.say(`${nameOf(e.id)} 搶走了你的${TOOLS[e.tool].name}！`); navigator.vibrate?.(60); } else if (e.id === me) hud.say(`搶到${TOOLS[e.tool].name}了！`, 1.6); break;
    case 'throw': snd.play('throw', v); break; case 'splat': if (e.on === 'man' && e.id === me) { snd.play('mud_hit_face', 1); hud.say('被泥巴丟到了！沖水就乾淨', 2); navigator.vibrate?.(80); } else snd.play('mud_hit', v); break;
    case 'baa': snd.play(e.hi ? 'baa_mini' : 'baa' + (1 + Math.random() * 3 | 0), v * (e.soft ? .3 : .6)); break; case 'shake': snd.play('shake', v); break; case 'land': snd.play('hop', v); break; case 'bounce': case 'clank': snd.play('hop', v * .4, .7); break;
    case 'wrong': if (e.id === me && performance.now() > wrongT) { wrongT = performance.now() + 1500; hud.say(`這個步驟沒有用，現在要用${TOOLS[e.need].name}`, 1.8, e.need); } break;
    case 'step': if (e.k < 4) hud.say(`第 ${e.k + 1} 步：${WASH.steps[e.k]}`, 1.8); snd.play('new_kind', .35, 1.3); break; case 'reveal': hud.say('咦？是假扮羊的人！', 2.6); break;
    case 'desk': view.desk.hit(e.b); snd.play('tap', v); if (e.ok) snd.play(e.b === 1 || e.b === 4 ? 'switch_off' : 'switch_on', v, [.95, 1, .95 + Math.abs(e.spin) * .12, .9 + e.lift * .15, 1][e.b]); else if (e.id === me) hud.say(!frame?.w ? '等下一隻羊來再按' : ['已經最快了', '台子已經停了', '已經最快了', '已經最高了', '已經最低了'][e.b], 1.4); break;
    case 'dizzy': hud.say('羊快被甩飛了！快按「停止」', 2); navigator.vibrate?.(60); break;
    case 'fling': hud.say('羊被甩飛了！等牠走回台上', 3); snd.play('throw', 1, .7); snd.play(e.hi ? 'baa_mini' : 'baa2', 1, 1.25); navigator.vibrate?.(120); break;
    case 'thud': snd.play('mud_hit', v, .7); snd.play('hop', v, .7); break; case 'back': hud.say('羊回來了，繼續洗！', 1.8); snd.play('hop', v); break;
    case 'over': if (e.k === 0) { hud.say('店裡恢復了，繼續洗羊！', 3); snd.play('done', .6); } else { snd.play('baa2', 1, .8); if (e.k === 1) navigator.vibrate?.(120); } break;
  }
}
/** 搖桿方向以鏡頭為準換成世界方向；人永遠面向鏡頭前方 */
function send() { const i = playing() ? input.read() : { x: 0, y: 0 }, a = Math.sin(yaw), b = Math.cos(yaw); s.input({ mx: a * i.y - b * i.x, mz: b * i.y + a * i.x, yaw, pitch }); }
const skinIn = id => mode === 'game' ? room()?.players.find(p => p.id === id)?.skin || 0 : (id - 1) % 4;
let last = performance.now(), perfT = 0, sumMs = 0, nMs = 0;
function loop(now) {
  requestAnimationFrame(loop); const ms = Math.max(0, now - last); last = now; if (document.hidden || freeze) return; const dt = Math.min(.05, ms / 1000); view.measure(ms); if (ms < 500) { sumMs += ms; nMs++; } if ((perfT += dt) > 1 && nMs) { perfT = 0; s?.reportPerf({ frameMs: sumMs / nMs }); sumMs = nMs = 0; }
  const game = mode === 'game'; if (game && s && !mig && !fresh) send(); const f = s?.frame(now); if (game && f) frame = f; const S = game ? frame : menu; if (!S) return; const me = game && S.ps.find(p => p.id === s?.me);
  if (game && me && fresh) { yaw = me.yaw; pitch = me.pitch; fresh = false; } view.update(mig ? 0 : dt, S, { me: s?.me, skinOf: skinIn, mode: me ? 'play' : 'menu' });
  const v = {}; if (game) { hud.update(dt, S, s?.me, view, nameOf, input); for (const t of S.tools) if (t.on) v[t.kind] = Math.max(v[t.kind] || 0, near(t)); } snd.jets(mig ? {} : v); view.render();
}
document.addEventListener('pointerdown', () => snd.unlock(), { passive: true }); document.addEventListener('keydown', () => snd.unlock());
(async () => {
  ui.busy('載入中', 0); try { await view.load(p => ui.busy('載入中', p)); const p = view.shoot(); dex.setPics(p.dex); ui.skins(p.skins, skin); } catch (e) { console.error(e); ui.busy('載入失敗，請重新整理網頁', null); return; }
  if (q.has('q')) { view.lock = true; view.setLevel(+q.get('q') || 0); } ui.busy(null); home(); snd.music(true); last = performance.now(); requestAnimationFrame(loop); ready = true;
})();
if (q.has('debug')) window.wash = { VERSION, KINDS, view, hud, ui, act, input, snd, dex, menu, event, get s() { return s; }, get frame() { return frame; }, get ready() { return ready; }, get mode() { return mode; }, get look() { return { yaw, pitch }; }, set look(v) { yaw = v.yaw; pitch = v.pitch; }, set freeze(v) { freeze = v; } };
