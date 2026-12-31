// 房間：開房、加入、選造型、開始、中途加入、斷線重連、房主離開後接續。畫面只透過這裡和遊戲溝通。改自 Sheep year game 的 session.js。
//
// 換房主的做法（細節在各函式）：
// - 每台裝置都有自己的位址（node.addr），名單裡大家都看得到，所以房主不見時可以直接互連，不必等房號釋放。
// - epoch 是「第幾任房主」。交棒就加一；兩個房主碰到時，epoch 大的留下（一樣大就看 id 小的），另一個變成一般玩家。
// - 快照就是完整狀態，每個人手上都有；人選照房主廣播的效能分數排，所以大家算出來一樣。
// - 房號只是別名，新房主在背景接手；權杖由房間密碼 sid 算出，同房的人才能接手。
import { VERSION, GAME, NET, AUTO, MATCH } from './config.js';
import { Sim, DT, pack, unpack, packInput, unpackInput, walk, wrap, clamp, onPad, baseOf } from './sim.js';

import { NetError, WHY, Bucket, Timeline, peerTransport, offlineTransport, wait, hex, newCode, okCode, okAddr, parse, b64, unb64, hash } from './net.js';
import { Matching, tidy } from './match.js';
export { WHY, okCode } from './net.js';

const noop = () => { }, clock = () => performance.now(), num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b, okSkin = v => Number.isInteger(v) && v >= 0 && v < GAME.skins.length, okDex = v => Number.isInteger(v) && v >= 0 && v < 4096;

/* ================= 名字與網址 ================= */
/** 整理名字：去掉控制字元、隱形字元、改變文字方向的字元，頭尾空白；1～8 個字。不合格回傳 null */
export function cleanName(v) {
  if (typeof v !== 'string' || v.length > 200) return null;
  const s = strip(v), l = [...s];
  return l.length >= 1 && l.length <= 8 ? s : null;
}
const strip = v => v.normalize('NFC').replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u3164\uffa0\u115f\u1160]/gu, '').replace(/\s+/g, ' ').replace(/\p{M}{3,}/gu, '').trim();
/** 名字欄等於沒填（空的，或只有空白和隱形字元）：由房主自動取名 */
export const blankName = v => typeof v !== 'string' || (v.length <= 200 && !strip(v));
const local = k => { try { return globalThis[k] || null; } catch { return null; } };
export const loadName = () => { try { return cleanName(local('localStorage').getItem('washName')) || ''; } catch { return ''; } };
/** 存自己取的名字；沒填就清掉以前存的，下次名字欄還是空白。自動取的名字不可以存進來 */
export const saveName = v => { const n = cleanName(v); try { if (n) local('localStorage').setItem('washName', n); else if (blankName(v)) local('localStorage').removeItem('washName'); } catch { } return n; };
/** 網址裡的房號（掃 QR Code 進來）；沒有就回傳 null */
export const codeFromUrl = (search = location.search) => { const c = new URLSearchParams(search).get('room'); return okCode(c) ? c : null; };
/** 上次選的造型；沒選過是 null */
export const loadSkin = () => { try { const v = local('localStorage').getItem('washSkin'), n = v === null ? null : +v; return okSkin(n) ? n : null; } catch { return null; } };
export const saveSkin = v => { try { okSkin(v) ? local('localStorage').setItem('washSkin', v) : local('localStorage').removeItem('washSkin'); } catch { } };
export const linkFor = code => (typeof location === 'undefined' ? '' : location.origin + location.pathname) + '?room=' + code;

/** o：{ name, transport?, store?, offline?, skin?, match?, dex? }。offline＝單人玩：完全不連網，沒有房號和 QR Code，用 solo() 開始。
 *  skin＝選好的造型（0～3，null 是自動分配）。dex＝我收集到的種類（位元），房主用來提高還沒收集到的機率。
 *  match＝自由配對：用 match() 開始，名字一律不送出去；secret 是這次開網頁的隨機碼，slotPrefix 給測試換槽位用 */
export const createSession = (o = {}) => new Session(o);

export class Session {
  constructor({ name, transport, store, version = VERSION, offline = false, skin = null, dex = 0, match = false, secret, slotPrefix } = {}) {
    Object.assign(this, { name: match ? null : cleanName(name), mt: !!match, skin: okSkin(skin) ? skin : null, secret: secret || hex(16), slotPrefix, skip: new Map(), since: 0, offline: !!offline, tr: offline ? offlineTransport() : transport || null, dex: okDex(dex) ? dex : 0, store: store === undefined ? local('sessionStorage') : store, ver: String(version), ev: {}, asleep: false, perf: { ms: 16.7, n: 0 } });
    this.reset();
  }
  reset() { Object.assign(this, { st: 'idle', me: null, R: null, V: null, node: null, sid: null, epoch: 0, seats: new Map(), waiters: new Set(), fresh: 0, sim: null, prev: null, acc: 0, tl: new Timeline(), snap: null, evq: [], wire: null, heard: 0, hold: null, M: null, ui: null, alias: null, seq: 0, in: { mx: 0, mz: 0, yaw: Math.PI, pitch: -.12 }, pred: null, hist: [], last: Date.now(), t: {}, gen: (this.gen || 0) + 1, dirty: false, phase0: null, round0: 0, probes: [], goAt: 0, due: 0, tending: false, tendN: 0, deaf: false, far: false }); }

  /* ---------- 對外 ---------- */
  on(t, f) { (this.ev[t] ||= []).push(f); return this; }
  off(t, f) { this.ev[t] = (this.ev[t] || []).filter(g => g !== f); return this; }
  emit(t, ...a) { for (const f of this.ev[t] || []) try { f(...a); } catch (e) { console.error(e); } }
  get isHost() { return this.st === 'host'; }
  get code() { return this.R && !this.offline && !this.mt ? this.R.code : null; }
  /** 給 QR Code 用的網址 */
  get link() { return this.R && !this.offline && !this.mt ? linkFor(this.R.code) : null; }
  get room() { return this.V; }
  get paused() { return !!this.ui; }
  fail(code) { this.emit('error', { code, msg: WHY[code] || code }); return false; }

  async host() {
    this.begin(); const gen = this.gen;
    try {
      const node = await this.openNode(gen); this.sid = hex(8); let code;
      for (let i = 0; ; i++) { code = newCode(); try { this.alias = await node.claim(NET.prefix + code, this.aliasToken(), () => this.canClaim()); break; } catch (e) { if (e.code !== 'taken' || i > 5) throw e; } }
      if (gen !== this.gen) { node.close(); throw new NetError('left'); }
      this.token = hex(16); this.me = 1; this.epoch = 1;
      this.R = this.newRoom(code);
      this.st = 'host'; this.t.alias = Date.now() + 30000; this.saveSeat(); this.go(); this.sync(); return code;
    } catch (e) { this.abort(gen); throw e; }
  }
  newRoom(code, more = {}) { const p = this.player(1, this.name, hash(this.token), this.node.addr); p.dx = this.dex; this.wear(p, this.skin); return { rev: 0, sid: this.sid, code, epoch: 1, phase: 'lobby', hostId: 1, players: [p], round: 0, nextId: 2, gone: [], ban: [], ...more }; }
  /** 加入。找不到、沒回應會自動再試並發 trying 事件；wait 是最久試多久（用連結進來的人房號不會打錯，等久一點）。自己開的房間如果已經沒人了，就用原房號重新開好 */
  async join(code, { patient = false } = {}) {
    if (!okCode(code)) throw new NetError('code'); this.begin(); const gen = this.gen, old = this.readSeat(); this.token = old && old.code === code && /^[0-9a-f]{32}$/.test(old.token) ? old.token : hex(16);
    try {
      await this.openNode(gen); let addr = NET.prefix + code, refs = 0, none = 0, nat = 0, r; const t0 = Date.now(), own = this.token === old?.token && /^[0-9a-f]{16}$/.test(old?.sid) ? old.sid : null;
      for (; ;) {   // 換房主途中、房主切去別的 App 時會暫時連不上，所以多試幾次
        r = await this.attempt(addr, none ? NET.redial : NET.dial, {}); if (gen !== this.gen) throw new NetError('left'); if (r.k === 'ok') { this.go(); return code; }
        if (r.k === 'no' && r.why !== 'nobody') throw new NetError(WHY[r.why] ? r.why : 'unreachable'); if (r.k === 'ref' && r.host && refs++ < 3) { addr = r.host; continue; }
        if (r.code === 'nobody' || r.k === 'no') none++; else if (r.code === 'nat') nat++; else if (r.code === 'unreachable') nat = 0; addr = NET.prefix + code;
        if (own && none && r.code === 'nobody') return await this.reopen(code, own, gen);
        const left = (none && !patient ? NET.try : nat ? NET.dial * 2 : NET.tryLong) - (Date.now() - t0), why = nat ? 'nat' : none ? 'nobody' : r.code === 'signal' ? 'signal' : 'unreachable';   // 媒合服務說沒這個房號，下一次常常不回話，所以記得它說過
        if (left <= 0 || nat > 1) throw new NetError(why); this.emit('trying', { why, left }); await wait(1300); if (gen !== this.gen) throw new NetError('left');
      }
    } catch (e) { this.abort(gen); throw e; }
  }
  /** 房主重新整理，或分頁被手機收掉又回來：房裡沒別人，原房號就沒人接。用同一個房間密碼重新登記，傳出去的連結才不會失效。萬一其實有人接手了，會照一般規則讓給任期較新的房主 */
  async reopen(code, sid, gen) {
    this.sid = sid; const a = await this.node.claim(NET.prefix + code, this.aliasToken(), () => this.canClaim()).catch(e => { throw e.code === 'taken' ? new NetError('nobody') : e; }); if (gen !== this.gen) { a.close(); throw new NetError('left'); }
    this.alias = a; this.me = 1; this.epoch = 1; this.R = this.newRoom(code); this.st = 'host'; this.t.led = Date.now(); this.t.alias = Date.now() + 5000; this.saveSeat(); this.go(); this.sync(); return code;
  }
  /** 自己離開。房主離開時會先通知大家，由剩下的人接續 */
  leave() {
    if (this.st === 'idle') return;
    if (this.st === 'host') { this.saveSeat({ code: this.R.code, token: this.token }); for (const s of this.seats.values()) this.put(s.link, { k: 'bye', why: 'left' }); } else this.put(this.wire, { k: 'bye' });
    this.finish('left');
  }

  /** 選造型：0～3，null＝自動分配。進場後鎖定；中途加入的人在按「進入遊戲」之前還能改 */
  setSkin(v) { if (!okSkin(v)) v = null; if (this.R && this.p(this.me)?.in) return false; this.skin = v; if (this.isHost) { this.wear(this.p(this.me), v); this.sync(); } else if (this.st === 'guest') this.put(this.wire, { k: 'skin', v }); return true; }
  wear(p, v) { p.own = okSkin(v); if (p.own) p.skin = v; }
  /** 單人玩：開離線房，馬上開始 */
  async solo() { if (!this.offline) throw new Error('solo() 只能用在 offline 的房間'); await this.host(); return this.start(); }
  /** 房主開始 */
  start() { if (!this.isHost || this.mt) return this.fail('host'); if (this.R.phase !== 'lobby' || this.hold) return false; return this.begin_(); }
  /** 中途加入的人選好造型後進場 */
  enter() { const p = this.p(this.me); if (!p || p.in || this.R.phase !== 'play') return false; if (this.isHost) this.letIn(p); else this.put(this.wire, { k: 'enter' }); return true; }
  letIn(p) { if (p.in || !this.sim) return; p.in = true; this.sim.add({ id: p.id, dex: p.dx }); this.sync(); }
  kick(id) { if (!this.isHost) return this.fail('host'); const p = this.p(id); if (!p || id === this.me) return false; const s = this.seats.get(id); if (s) { this.put(s.link, { k: 'bye', why: 'kicked' }); this.shut(s); } if (p.h) { this.R.ban.push(p.h); if (this.R.ban.length > 20) this.R.ban.shift(); } this.drop(id, false); return true; }
  input({ mx = 0, mz = 0, yaw = 0, pitch = 0 } = {}) { if (![mx, mz, yaw, pitch].every(Number.isFinite)) return; const l = Math.hypot(mx, mz), k = l > 1 ? 1 / l : 1; this.in = { mx: mx * k, mz: mz * k, yaw: wrap(yaw), pitch }; }
  /** 右手按鈕：0＝拿起／搶走／使用，1＝丟 */
  press(i) {
    if (!(i === 0 || i === 1) || !this.R || this.R.phase !== 'play' || this.ui) return false; const { yaw, pitch } = this.in;
    if (this.isHost) return !!this.sim && !this.hold && this.sim.act(this.me, i, yaw, pitch); if (this.st !== 'guest') return false; this.put(this.wire, slim({ k: 's', i, y: yaw, h: pitch })); return true;
  }
  reportPerf({ frameMs } = {}) { if (num(frameMs, .5, 5000)) { this.perf.ms += (frameMs - this.perf.ms) * (this.perf.n++ < 5 ? .5 : .08); } }
  /** 效能分數：每秒幀數為主，核心數和記憶體為輔；頁面在背景就是 0 */
  score() { if (this.hidden) return 0; if (this.fixedScore != null) return this.fixedScore; const n = typeof navigator === 'undefined' ? {} : navigator; return Math.round(Math.min(120, 1000 / this.perf.ms) + Math.min(8, n.hardwareConcurrency || 4) + Math.min(8, n.deviceMemory || 4)); }

  /* ---------- 生命週期 ---------- */
  begin() { if (this.st !== 'idle') throw new NetError('busy'); this.reset(); this.st = 'joining'; }
  async openNode(gen) { const node = await (this.tr || peerTransport()).open(); if (gen !== this.gen) { node.close(); throw new NetError('left'); } this.node = node; node.onlink = l => this.meet(l); return node; }
  abort(gen) { if (gen !== this.gen) return; const n = this.node; clearInterval(this.timer); this.unwatch && this.unwatch(); this.reset(); n && n.close(); }
  go() { this.last = Date.now(); clearInterval(this.timer); this.timer = setInterval(() => this.run(), 16); this.watch(); }
  finish(why) { const n = this.node, a = this.alias; if (this.M) this.M.done = true; clearInterval(this.timer); this.unwatch && this.unwatch(); if (why === 'kicked' && !this.mt) this.saveSeat(null); const ui = this.ui; this.reset(); setTimeout(() => { a && a.close(); n && n.close(); }, 350); if (ui && why !== 'left') this.emit('migrate', { state: 'failed', left: 0, newHostId: null, why }); this.emit('end', { why, msg: WHY[why] || why }); }
  /** sid 只有房主才記，重新載入後能把自己的房間開回來 */
  saveSeat(v = { code: this.R && this.R.code, token: this.token, sid: this.st === 'host' ? this.sid : undefined }) { if (this.offline || this.mt) return; try { v ? this.store.setItem('washSeat', JSON.stringify(v)) : this.store.removeItem('washSeat'); } catch { } }
  readSeat() { try { return JSON.parse(this.store.getItem('washSeat')); } catch { return null; } }
  aliasToken() { return hash(this.sid + ':alias'); }
  /** 別名斷線後能不能自動登記回去：睡著過的房主不行，可能已經有新房主 */
  canClaim() { return this.st === 'host' && Date.now() - this.last < NET.quiet && !this.asleep; }

  /** 頁面切到背景、關掉、回來 */
  watch() {
    this.unwatch && this.unwatch(); if (typeof document === 'undefined') return;
    const vis = () => document.hidden ? this.hide() : this.show(), bye = () => this.pagehide(), back = () => { if (!document.hidden) this.show(); };
    document.addEventListener('visibilitychange', vis); addEventListener('pagehide', bye); addEventListener('pageshow', back); this.unwatch = () => { document.removeEventListener('visibilitychange', vis); removeEventListener('pagehide', bye); removeEventListener('pageshow', back); this.unwatch = null; };
    this.hidden = document.hidden;
  }
  hide() { this.hidden = true; this.in.mx = this.in.mz = 0; if (this.st === 'guest') this.put(this.wire, { k: 'perf', v: 0 }); const g = this.gen; clearTimeout(this.hideT); this.hideT = setTimeout(() => { if (g === this.gen && this.hidden && this.st === 'host' && this.mates().length) this.stepDown(null, 'hidden'); }, NET.hidden); }
  show() { this.hidden = false; clearTimeout(this.hideT); this.t.perf = this.t.tend = 0; this.run(); }
  pagehide() { if (this.st === 'host') { if (this.mates().length) this.stepDown(null, 'left'); else if (this.alias) this.alias.close(); } else if (this.st === 'guest') this.put(this.wire, { k: 'away' }); }

  /** 主迴圈（每 16 毫秒；frame() 也會呼叫） */
  run() {
    if (this.asleep || this.st === 'idle' || this.st === 'joining') return; const t = Date.now(), gap = t - this.last; this.last = t; if (gap > 2000) this.woke(gap); if (this.st === 'idle') return;
    if (this.st === 'host') this.pump(gap); else if (this.st === 'guest') this.pushInput(t);
    if (t - (this.t.beat || 0) >= NET.tick) { this.t.beat = t; this.beat(t); }
  }
  /** 計時器停了一陣子（鎖屏、切走）。房主停太久就不能再當房主；訪客先聽聽看房主還在不在 */
  woke(gap) {
    const t = Date.now(); this.node.wake(); if (this.st === 'host') { if (gap > NET.quiet - 200 && this.mates().length) return this.stepDown(null, 'hidden'); for (const s of this.seats.values()) s.heard = t; if (this.hold) this.hold.until += gap; }
    else if (this.st === 'guest') this.heard = Math.max(this.heard, t - NET.quiet + 1500);
    if (this.ui) { this.ui.t0 += gap; this.ui.until += gap; } if (this.M) this.M.t0 += gap;
  }
  beat(t) {
    if (this.ui) this.tickUi(t); const ping = t - (this.t.ping || 0) >= NET.ping; if (ping) this.t.ping = t;
    if (t - (this.t.perf || 0) > 3000) { this.t.perf = t; const v = this.score(); if (this.st === 'host') { const p = this.p(this.me); if (Math.abs(p.score - v) >= 3) { p.score = v; this.sync(); } } else if (this.st === 'guest') this.put(this.wire, { k: 'perf', v }); }
    if (this.evq.length && this.st !== 'host') this.flushEvents();
    if (this.st === 'host') {
      for (const s of [...this.seats.values()]) if (t - s.heard > NET.quiet) this.lose(s, true); else if (ping) this.put(s.link, { k: 'p', t });
      if (this.hold) { if (t >= this.hold.until) this.resume(); } else for (const p of [...this.R.players]) if (!p.on && t - p.lostAt > (this.idle_() ? MATCH.lost : NET.grace)) this.drop(p.id, true);
      if (this.mt) { this.tickMatch(t); if (this.st !== 'host') return; }
      while (this.probes.length && this.probes[0].at <= t) { const q = this.probes.shift(); this.suspect(q.addr); }
      if (!this.offline && !this.mt && !this.aliasBusy && t >= (this.t.alias || 0)) this.keepAlias();
    } else if (this.st === 'guest') {
      if (ping) this.put(this.wire, { k: 'p', t }); if (t - this.heard < 1000) this.answer();
      if (t - this.heard > NET.quiet) this.migrate({ why: 'lost' });
    } else if (this.st === 'migrate' && this.idle_() && t - this.M.t0 > 12000 && !this.hidden) this.rematch();   // 還在等人而已，接不上就重新找
    else if (this.st === 'migrate' && t - this.M.t0 > NET.giveUp && !this.hidden) this.finish('timeout');
  }

  /* ---------- 房間資料 ---------- */
  p(id) { return this.R && this.R.players.find(p => p.id === id); }
  /** auto＝沒填名字；in＝已經進場；dx＝收集到的種類 */
  player(id, name, h, a) { return { id, name: name || this.number(AUTO.human), auto: !name, on: true, in: false, skin: this.freeSkin(), own: false, dx: 0, score: 60, h, a, wait: false, lostAt: 0 }; }
  /** 其他真人（不含電腦） */
  mates() { return this.R ? this.R.players.filter(p => p.id !== this.me && (p.on || p.wait)) : []; }
  newId() { const R = this.R; for (; ;) { const i = R.nextId; R.nextId = i % 250 + 1; if (!this.p(i) && !R.gone.some(g => g.id === i)) return i; } }
  taken(v) { return !!this.R && this.R.players.some(p => p.name === v); }
  unique(n) { if (!this.taken(n)) return n; let i = 2; while (this.taken(n + i)) i++; return n + i; }
  /** 沒人用的最小號碼：玩家1、玩家2… */
  number(k) { let i = 1; while (this.taken(k + i)) i++; return k + i; }
  freeSkin() { const c = GAME.skins.map((_, i) => (this.R ? this.R.players : []).filter(p => p.skin === i).length), m = Math.min(...c), l = c.map((n, i) => n === m ? i : -1).filter(i => i >= 0); return l[Math.random() * l.length | 0]; }
  /** 房主改了資料之後呼叫：整理、廣播、通知畫面 */
  sync(first) {
    const R = this.R; if (!R || !this.isHost) return; R.rev++; R.hostId = this.me; R.epoch = this.epoch;
    const m = { k: 'room', r: R }; if (first) m.snap = b64(pack(this.sim.s)); for (const s of this.seats.values()) this.put(s.link, m); this.changed();
  }
  changed() {
    const R = this.R; this.V = { rev: R.rev, code: R.code, phase: R.phase, hostId: R.hostId, round: R.round, match: this.mt, count: R.count ?? null, players: R.players.map(({ id, name, on, in: i, skin, own, score }) => ({ id, name, on, in: i, skin, own: !!own, score })) };
    const ph = R.phase, old = this.phase0; this.phase0 = ph; this.emit('change', this.V); if (ph !== old) this.emit('phase', ph, old);
  }
  /** 名單移除。keep＝記住他，回來時用同一個 id 和名字 */
  drop(id, keep) { const R = this.R, p = this.p(id); if (!p) return; const s = this.seats.get(id); if (s) this.shut(s); R.players = R.players.filter(q => q !== p); if (keep && p.h) { R.gone = R.gone.filter(g => g.h !== p.h); R.gone.push({ id, h: p.h, name: p.name, auto: p.auto, skin: p.skin, own: p.own }); if (R.gone.length > 12) R.gone.shift(); } if (this.sim) this.sim.remove(id); this.sync(); }

  /** 開始：在場的人都進場 */
  begin_() {
    const R = this.R; R.round++; R.phase = 'play'; const on = R.players.filter(p => p.on); for (const p of R.players) p.in = p.on; if (this.mt) { R.count = null; this.unlist(); }
    this.sim = Sim.create(on.map(p => ({ id: p.id, dex: p.dx })), Math.random() * 4294967296, R.round); this.prev = null; this.acc = 0; this.t.snap = 0; this.sync(true); return true;
  }

  /* ---------- 房主：模擬 ---------- */
  pump(gap) {
    const S = this.sim, R = this.R; if (!S || this.hold || (this.offline && (this.hidden || this.still))) return; this.acc += Math.min(gap / 1000, .25); let n = 0;
    while (this.acc >= DT) { this.acc -= DT; n++; this.prev = still(S.s); if (S.actor(this.me)) S.input(this.me, this.in.mx, this.in.mz, this.in.yaw, this.in.pitch); S.step(); }
    const l = S.take(); if (l.length) { this.tell({ k: 'ev', l: l.map(slim) }); for (const e of l) { if (e.t === 'reg') this.learn(e.kind); this.emit('event', e); } }
    const t = Date.now(); if (n && t - (this.t.snap || 0) >= NET.snap - 8) { this.t.snap = t; this.sendSnap(); }
  }
  /** 名單也記住大家收集到什麼，換房主、斷線回來都還在 */
  learn(k) { for (const p of this.R.players) if (p.in && p.on) p.dx |= 1 << k; }
  sendSnap() { if (!this.seats.size) return; const b = pack(this.sim.s); for (const s of this.seats.values()) if (s.link.buffered() < 16384) this.raw(s.link, b, true); }
  tell(o) { for (const s of this.seats.values()) this.put(s.link, o); }
  put(l, o) { if (l) this.raw(l, JSON.stringify(o)); }
  raw(l, d, fast) { try { l.send(d, fast); } catch { } }

  /* ---------- 有人連過來 ---------- */
  meet(l) {
    if (this.fresh >= NET.pending || this.st === 'idle' || this.asleep) return l.close(); this.fresh++; let off = () => { off = noop; clearTimeout(t); this.fresh--; }; const t = setTimeout(() => { off(); l.close(); }, NET.hello);
    l.onclose = () => off(); l.onmessage = d => {
      off(); l.onmessage = noop; if (this.asleep) return; const m = parse(d, 1024), later = () => setTimeout(() => l.close(), 1500); if (!m) return l.close();
      if (m.k === 'mq' && this.mt) { this.put(l, this.info()); return later(); }
      if (m.k === 'who') { this.put(l, m.sid === this.sid ? { k: 'iam', ...this.iam() } : { k: 'iam', no: true }); return later(); }
      if (m.k === 'yield') { later(); if (m.sid === this.sid && this.st === 'host' && okAddr(m.host) && this.worse(m)) this.stepDown(m.host, 'moved'); return; }
      if (m.k !== 'hi' || typeof m.t !== 'string' || !/^[0-9a-f]{32}$/.test(m.t) || !okAddr(m.a)) return l.close();
      if (m.p !== NET.proto || m.v !== this.ver) { this.put(l, { k: 'no', why: 'version' }); if (this.st === 'host' && !this.mt) this.fail('oldguest'); return later(); }
      if (this.st === 'host') return this.admit(l, m); if (m.sid !== this.sid || (this.hidden && this.st === 'migrate')) { this.put(l, { k: 'no', why: 'nobody' }); return later(); }
      // 我不是房主：知道房主是誰就轉介；我自己也在懷疑房主不見了，就先請對方等
      if (this.st === 'guest' && Date.now() - this.heard < 1500) { this.put(l, { k: 'ref', ...this.iam() }); return later(); }
      const w = { l, m }; if (this.waiters.size >= GAME.maxPlayers) return l.close(); this.waiters.add(w); l.onclose = () => this.waiters.delete(w); this.put(l, { k: 'wait' });
      const M = this.M; if (this.st === 'migrate' && M && !M.done && m.lost && M.dialing && this.p(M.dialing)?.h === hash(m.t)) { const r = Number.isInteger(m.rev) ? m.rev : 0; if (r > this.R.rev || (r === this.R.rev && this.me < M.dialing)) this.lead(M); } // 兩個人都以為對方是新房主：名單較新的說了算
    };
  }
  iam() { const live = this.st === 'host' || (this.st === 'guest' && Date.now() - this.heard < 1500), h = this.R && live ? this.p(this.R.hostId) : null; return { id: this.me, e: this.epoch, isHost: this.st === 'host', alive: live, host: this.st === 'host' ? this.node.addr : h ? h.a : null }; }
  /** 我這個房主應該讓給對方嗎 */
  worse(o) { return Number.isInteger(o.e) && (o.e > this.epoch || (o.e === this.epoch && o.id < this.me)); }
  /** 回覆正在等我決定的人 */
  answer() { for (const w of [...this.waiters]) { this.waiters.delete(w); w.l.onclose = null; if (this.st === 'host') this.admit(w.l, w.m); else { this.put(w.l, { k: 'ref', ...this.iam() }); setTimeout(() => w.l.close(), 1500); } } }

  /** 房主：讓一個人入座（新人、斷線回來、換房主後過來） */
  admit(l, m) {
    const R = this.R, h = hash(m.t), no = why => { this.put(l, { k: 'no', why }); setTimeout(() => l.close(), 1500); }; if (R.ban.includes(h)) return no('kicked'); if ((m.sid && m.sid !== this.sid) || !!m.mt !== this.mt) return no('nobody');
    if (m.lost && m.sid === this.sid && Number.isInteger(m.e) && m.e >= this.epoch && m.e < this.epoch + 50 && m.old !== this.me) this.epoch = m.e + 1;
    let p = R.players.find(q => q.h === h);
    if (!p) {
      if (this.mt && R.phase !== 'lobby' && !R.gone.some(q => q.h === h)) return no('mbusy'); if (R.players.length >= GAME.maxPlayers) return no(this.mt ? 'mfull' : 'full');
      const g = R.gone.find(q => q.h === h); R.gone = R.gone.filter(q => q !== g); const n = this.mt ? null : cleanName(m.name); p = this.player(g ? g.id : this.newId(), n && this.unique(n), h, m.a); if (g && g.auto && p.auto && !this.taken(g.name)) p.name = g.name; if (g) { p.skin = g.skin; p.own = !!g.own; } if (okSkin(m.sk)) this.wear(p, m.sk); R.players.push(p);
      if (R.phase === 'play' && g) p.in = true;   // 玩到一半斷線回來的人直接回場上
    }
    if (okDex(m.dx)) p.dx |= m.dx; if (p.in && this.sim) this.sim.add({ id: p.id, dex: p.dx });
    const o = this.seats.get(p.id); if (o) this.shut(o); const G = NET.guest, s = { id: p.id, link: l, heard: Date.now(), msgs: new Bucket(G.rate, G.burst), casts: new Bucket(G.castRate, G.castBurst), strikes: 0, flood: 0, seq: -1 };
    p.on = true; p.wait = p.left = false; p.a = m.a; if (num(m.sc, 0, 200)) p.score = Math.round(m.sc); R.rev++; R.epoch = this.epoch; R.hostId = this.me;
    l.onmessage = d => { if (s.link === l && !this.asleep) this.take(s, d); }; l.onclose = () => { if (this.seats.get(s.id) === s) this.lose(s, true); };
    this.put(l, { k: 'ok', id: p.id, sid: this.sid, e: this.epoch, r: R, hold: this.hold ? Math.max(1, this.hold.until - Date.now()) : 0, snap: this.sim && R.phase !== 'lobby' ? b64(pack(this.sim.s)) : null }); this.seats.set(p.id, s); this.sync();
  }
  /** 房主：訪客的一則訊息。格式不對記一次警告，太多或狂送就請出去 */
  take(s, d) {
    const G = NET.guest, p = this.p(s.id), bin = typeof d !== 'string'; s.heard = Date.now(); if (!p) return; if (!(bin ? s.casts : s.msgs).take()) { if (++s.flood > G.flood) this.kick(s.id); return; } const bad = () => { if (++s.strikes > G.strikes) this.kick(s.id); };
    if (bin) { const v = d instanceof ArrayBuffer && d.byteLength <= G.cast ? unpackInput(d) : null; if (!v) return bad(); const df = v.seq - s.seq & 65535; if (s.seq >= 0 && (df === 0 || df > 32767)) return; s.seq = v.seq; if (this.sim && !this.hold) this.sim.input(s.id, v.mx, v.mz, v.yaw, v.pitch, v.seq); return; }
    const m = parse(d, G.msg); if (!m) return bad();
    if (m.k === 'p') { num(m.t, 0, 1e15) ? this.put(s.link, { k: 'q', t: m.t }) : bad(); } else if (m.k === 'q') { if (!num(m.t, 0, 1e15)) bad(); }
    else if (m.k === 's') { if (!(m.i === 0 || m.i === 1) || !num(m.y, -3.2, 3.2) || !num(m.h, -1.6, 1.6)) return bad(); if (!this.hold && this.sim && p.in) this.sim.act(s.id, m.i, m.y, m.h); }
    else if (m.k === 'enter') { if (this.R.phase === 'play') this.letIn(p); }

    else if (m.k === 'skin') { if (m.v !== null && !okSkin(m.v)) return bad(); if (!p.in) { this.wear(p, m.v); this.sync(); } }
    else if (m.k === 'perf') { if (!num(m.v, 0, 200)) return bad(); const v = Math.round(m.v); if (Math.abs(v - p.score) >= 3 || (!v && p.score)) { p.score = v; this.sync(); } }
    else if (m.k === 'bye') this.drop(s.id, false); else if (m.k === 'away') this.lose(s, false); else bad();
  }
  shut(s) { const l = s.link; if (this.seats.get(s.id) === s) this.seats.delete(s.id); if (l) { l.onmessage = l.onclose = noop; setTimeout(() => l.close(), 300); } }
  /** 訪客斷線：角色停在原地，保留 10 秒。也可能是我自己和大家斷了，所以問問看他是不是已經有別的房主 */
  lose(s, ask) { this.shut(s); const p = this.p(s.id), t = Date.now(); if (!p || !p.on) return; p.on = false; p.lostAt = t; if (this.sim) this.sim.halt(p.id); if (ask && p.a) for (const d of [1500, 5000, 11000, 20000]) this.probes.push({ at: t + d, addr: p.a }); this.probes.sort((a, b) => a.at - b.at); this.sync(); }
  async who(addr, ms) { let l; try { l = await this.node.connect(addr, ms); } catch { return null; } try { return await new Promise(r => { const t = setTimeout(() => r(null), ms); l.onclose = () => { clearTimeout(t); r(null); }; l.onmessage = d => { clearTimeout(t); const m = parse(d, 1024); r(m && m.k === 'iam' && !m.no && Number.isInteger(m.e) && (m.host === null || okAddr(m.host)) ? m : null); }; this.put(l, { k: 'who', sid: this.sid }); }); } finally { l.onclose = l.onmessage = null; l.close(); } }
  async suspect(addr) { const g = this.gen, m = await this.who(addr, 3000); if (g === this.gen && this.st === 'host' && m && m.host && m.e > this.epoch) this.stepDown(m.host, 'moved'); }

  /** 房號別名：確認它真的指向我；不是就接手，碰到另一個同房的房主就比大小 */
  async keepAlias() {
    this.aliasBusy = true; const g = this.gen, id = NET.prefix + this.R.code, ok = () => g === this.gen && this.st === 'host' && !this.asleep; let next = 3000;
    try {
      if (this.alias) {   // 只問媒合服務，不真的連自己：很多行動網路連不到自己，以前會誤判成房號壞掉，把大家斷線
        const w = await this.node.self(id, 5000); if (!ok()) return; if (w === 'me') { this.deaf = 0; next = Date.now() - (this.t.led || 0) < 180000 ? 10000 : 45000; return; }
        if (w !== 'other') { this.deaf = Math.min(4, (this.deaf || 0) + 1); this.node.wake(); next = 5000 * 1.6 ** this.deaf; return; }   // 沒登記到或沒消息：重接媒合服務，已連上的人不受影響
      }
      const m = await this.who(id, 3000); if (!ok()) return;
      if (m && m.host === this.node.addr) { next = Date.now() - (this.t.led || 0) < 180000 ? 10000 : 45000; return; }
      if (m && m.isHost && this.worse(m)) return this.stepDown(m.host, 'moved');
      if (m && m.isHost) { try { const l = await this.node.connect(id, 3000); this.put(l, { k: 'yield', sid: this.sid, e: this.epoch, id: this.me, host: this.node.addr }); setTimeout(() => l.close(), 1500); } catch { } await wait(1200); if (!ok()) return; }
      const old = this.alias; this.alias = null; if (old) old.release ? old.release() : old.close(); if (old) await wait(400); if (!ok()) return; const a = await this.node.claim(id, this.aliasToken(), () => this.canClaim()); if (!ok()) return a.close(); this.alias = a; next = 10000;
    } catch (e) { next = e.code === 'taken' ? 8000 : 3000; } finally { this.aliasBusy = false; this.t.alias = Date.now() + next; }
  }

  /* ---------- 訪客 ---------- */
  /** 連到一個位址並報到。成功就入座；回傳 {k:'ok'|'ref'|'no'|'fail'|'stop'} */
  async attempt(addr, ms, { M = null, lost = false } = {}) {
    const g = this.gen, dead = () => g !== this.gen || (M && (M.done || this.M !== M)); let l; try { l = await this.node.connect(addr, ms); } catch (e) { return { k: dead() ? 'stop' : 'fail', code: e.code }; } if (dead()) { l.close(); return { k: 'stop' }; }
    const m = await new Promise(r => { let t = setTimeout(() => r(null), Math.min(ms, NET.hello)); l.onclose = () => { clearTimeout(t); r(null); }; l.onmessage = d => { const m = parse(d, 65536); if (!m) return; clearTimeout(t); if (m.k === 'wait') { t = setTimeout(() => r(null), 8000); return; } l.onmessage = d => (l.early ||= []).push(d); r(m); }; this.put(l, { k: 'hi', p: NET.proto, v: this.ver, t: this.token, a: this.node.addr, name: this.mt ? undefined : this.name, mt: this.mt || undefined, sk: this.skin ?? undefined, dx: this.dex, sid: this.sid || undefined, e: this.epoch, rev: this.R ? this.R.rev : 0, lost, old: M ? M.old : 0, sc: this.score() }); });
    const quit = r => { l.onclose = l.onmessage = null; l.close(); return r; }; if (dead()) return quit({ k: 'stop' }); if (!m) return quit({ k: 'fail', code: 'unreachable' });
    if (m.k === 'ref') return quit({ k: 'ref', host: okAddr(m.host) ? m.host : null, e: m.e, alive: !!m.alive }); if (m.k === 'no') return quit({ k: 'no', why: String(m.why) });
    if (m.k !== 'ok' || !Number.isInteger(m.id) || !Number.isInteger(m.e) || !okRoom(m.r, this.mt) || (this.sid && m.sid !== this.sid) || m.e < this.epoch) return quit({ k: 'fail', code: 'nobody' });
    tidy(m.r, this.mt); this.seated(l, m); return { k: 'ok' };
  }
  seated(l, m) {
    const M = this.M, same = this.R && this.R.hostId === m.r.hostId; if (M) M.done = true; const o = this.wire; if (o && o !== l) { o.onmessage = o.onclose = null; o.close(); }
    this.wire = l; this.sid = m.sid; this.epoch = m.e; this.me = m.id; this.R = m.r; this.st = 'guest'; this.M = null; this.heard = Date.now(); this.sim = null; this.tl = new Timeline(); this.snap = null; this.pred = null; this.hist = []; this.evq = []; if (m.snap) this.gotSnap(unb64(m.snap)); this.saveSeat(); this.answer();
    const early = l.early || []; l.onmessage = d => { if (this.wire === l && !this.asleep) this.hear(d); }; l.onclose = () => { if (this.wire === l) { this.wire = null; this.relink(); } };
    if (m.hold > 0) { this.openUi('left'); this.ui.until = Date.now() + Math.min(m.hold, NET.giveUp); this.ui.newHost = m.r.hostId; } else if (this.ui) { if (!same) this.ui.newHost = m.r.hostId; this.closeUi(); }
    this.changed(); for (const d of early) this.hear(d);
  }
  /** 線斷了但還沒到 4 秒：先試著接回同一個房主 */
  async relink() { const g = this.gen; await wait(250); while (g === this.gen && this.st === 'guest' && !this.wire && !this.asleep) { const a = this.p(this.R.hostId)?.a, r = a ? await this.attempt(a, 2500, {}) : { k: 'fail' }; if (r.k === 'ok') return; if (r.k === 'no' && r.why === 'kicked') return g === this.gen && this.finish('kicked'); if (r.k === 'no' && this.idle_() && g === this.gen) return this.rematch(); if (r.k === 'fail' && r.code === 'nobody' && this.st === 'guest' && !this.wire && g === this.gen) return this.migrate({ why: 'lost' }); await wait(400); } }
  gotSnap(b) { const s = b && unpack(b); if (!s || this.R.phase !== 'play' || s.round !== (this.R.round & 255)) return; const t = clock(); this.tl.push(s, t); if (!this.snap || s.t > this.snap.t) { this.snap = s; this.snapAt = t; this.reckon(s); } }
  hear(d) {
    this.heard = Date.now(); if (typeof d !== 'string') { if (d instanceof ArrayBuffer) this.gotSnap(d); return; } const m = parse(d, 65536); if (!m) return;
    if (m.k === 'p') this.put(this.wire, { k: 'q', t: m.t }); else if (m.k === 'q') this.rtt = Math.max(0, Date.now() - m.t);
    else if (m.k === 'room') { if (!okRoom(m.r, this.mt) || m.r.rev < this.R.rev) return; tidy(m.r, this.mt); const fresh = m.r.round !== this.R.round; this.R = m.r; this.epoch = m.r.epoch; if (fresh) { this.flushEvents(true); this.tl = new Timeline(); this.snap = null; this.pred = null; this.hist = []; if (m.snap) this.gotSnap(unb64(m.snap)); } this.changed(); }
    else if (m.k === 'ev') { if (Array.isArray(m.l)) for (const e of m.l.slice(0, 200)) if (e && typeof e.t === 'string') { e.got = clock(); this.evq.push(e); } }
    else if (m.k === 'go') { this.tl = new Timeline(); if (this.snap) this.tl.push(this.snap, clock()); if (this.ui) this.closeUi(); }
    else if (m.k === 'move') { if (this.idle_() && Number.isInteger(m.slot) && m.slot >= 0 && m.slot < MATCH.slots) this.rematch(m.slot); }
    else if (m.k === 'bye') { if (m.why === 'kicked') return this.finish(m.why); this.migrate({ sure: true, why: m.why === 'left' ? 'left' : m.why === 'hidden' ? 'hidden' : 'moved', follow: okAddr(m.host) ? m.host : null }); }
  }
  /** 事件跟著畫面的時間播，爆炸才不會比鞭炮先到 */
  flushEvents(all) { const c = clock(), T = this.tl.l.length ? this.tl.play : -1e15; while (this.evq.length) { const e = this.evq[0]; if (!all && e.at > T && c - e.got < 450) break; this.evq.shift(); delete e.got; if (e.t === 'reg') this.dex |= 1 << e.kind; this.emit('event', e); } }
  pushInput(t) { if (this.ui || this.R.phase !== 'play' || t - (this.t.input || 0) < NET.input || !this.snap?.ps.some(a => a.id === this.me)) return; this.t.input = t; this.seq = this.seq + 1 & 65535; if (this.pred) { this.hist.push({ n: this.seq, x: this.pred.x, z: this.pred.z }); if (this.hist.length > 60) this.hist.shift(); } if (this.wire && this.wire.buffered() < 8192) this.raw(this.wire, packInput(this.seq, this.in.mx, this.in.mz, this.in.yaw, this.in.pitch), true); }

  /** 房主確認了第 ack 筆輸入時我在哪裡，和當時的預測比，差多少就慢慢修正 */
  reckon(s) { const a = s.ps.find(a => a.id === this.me); if (!a || !this.pred) return; this.pred.vx = a.vx; this.pred.vz = a.vz; if (onPad(this.pred.x, this.pred.z) && onPad(a.x, a.z) && Math.abs(a.y - this.pred.y) > .3) this.pred.y = a.y; const i = this.hist.findIndex(h => h.n === a.ack); if (i < 0) return; const h = this.hist[i], ex = a.x - h.x, ez = a.z - h.z, k = Math.hypot(ex, ez) > 1.5 ? .8 : .25; this.hist.splice(0, i); this.pred.x += ex * k; this.pred.z += ez * k; for (const q of this.hist) { q.x += ex * k; q.z += ez * k; } }

  /* ---------- 換房主 ---------- */
  holdMs() { return this.idle_() ? MATCH.hold : NET.hold; }
  openUi(why) { const t = Date.now(); this.ui ||= { t0: t, until: t + this.holdMs(), why, newHost: null, chosen: false, shown: null }; this.tickUi(t); }
  tickUi(t) { const u = this.ui, left = Math.max(0, Math.ceil((u.until - t) / 1000)); if (!u.chosen && u.newHost && t >= u.t0 + (this.idle_() ? MATCH.choose : NET.choose)) { u.chosen = true; u.shown = null; } const key = left + (t > u.until + 500 ? 'late' : ''); if (u.shown === key) return; u.shown = key; this.emit('migrate', { state: u.chosen ? 'chosen' : 'waiting', left, newHostId: u.chosen ? u.newHost : null, why: u.why, late: t > u.until + 500 }); }
  closeUi() { const u = this.ui; this.ui = null; if (u.newHost && !u.chosen) this.emit('migrate', { state: 'chosen', left: 0, newHostId: u.newHost, why: u.why, late: false }); this.emit('migrate', { state: 'resumed', left: 0, newHostId: this.R.hostId, why: u.why, late: false }); }

  /** 房主不見了。sure＝他自己說要離開；不確定時會先試著連回去，並問問別人 */
  migrate({ sure = false, why = 'lost', follow = null, stepped = false } = {}) {
    const l = this.wire; this.wire = null; if (l) { l.onmessage = l.onclose = null; l.close(); } this.ui = null; // 新房主又離開時重新倒數
    const R = this.R, old = R.hostId; this.st = 'migrate'; const M = this.M = { sure, why, follow, stepped, old, e0: this.epoch, t0: Date.now(), done: false, dialing: 0 }; this.openUi(why); if (!sure && !stepped) this.backToOld(M); this.search(M).catch(e => console.error(e));
  }
  async backToOld(M) { const a = this.p(M.old)?.a; while (a && !M.done && this.M === M) { const r = await this.attempt(a, 2500, { M }); if (r.k === 'ok' || r.k === 'stop') return; if (r.k === 'no' && r.why === 'kicked') return this.finish('kicked'); await wait(600); } }
  async search(M) {
    const R = this.R, live = () => !M.done && this.M === M, try_ = async (a, id = 0) => { M.dialing = id; const r = await this.attempt(a, NET.candDial, { M, lost: true }); M.dialing = 0; if (r.k === 'no' && r.why === 'kicked' && live()) { this.finish('kicked'); return true; } if (r.k === 'ref' && r.host === this.node.addr && live() && !this.hidden && !M.stepped) { this.lead(M); return true; } return r.k === 'ok' || r.k === 'stop' ? true : r; };
    // 照效能排；我自己如果是退下來的房主就排最後
    const cands = R.players.filter(p => p.id !== M.old && p.id !== this.me && (p.on || p.wait) && p.a), self = this.p(this.me); if (!M.stepped && self) cands.push(self); cands.sort((a, b) => b.score - a.score || a.id - b.id); if (M.stepped) cands.push({ id: this.me });
    if (M.follow && await try_(M.follow) === true) return;
    for (let pass = 0; live(); pass++) {
      for (let i = 0; i < cands.length && live(); i++) {
        const c = cands[i]; if (c.id !== this.me) { let r = await try_(c.a, c.id); if (r === true) return; if (r.k === 'ref' && r.host && r.host !== c.a && r.e > M.e0) r = await try_(r.host); if (r === true) return; continue; }
        const v = await this.mayLead(M, i === 0 && pass === 0); if (!live()) return; if (v === true) return this.lead(M); if (v && await try_(v) === true) return;
      }
      const al = this.aliasId(); if (live() && al && await try_(al) === true) return; await wait(700);
    }
  }
  /** 我可以當房主嗎：true、false，或另一個房主的位址。避免只有我自己斷線時，變成兩個房主 */
  async mayLead(M, top) {
    if (this.hidden) return false; if (M.sure && !M.stepped && M.why !== 'moved' && top) return true;
    const min = M.stepped ? 12000 : M.sure ? 0 : 2500, l = this.R.players.filter(p => p.id !== this.me && p.a).map(p => p.a), live = () => !M.done && this.M === M; let left = l.length, host = null, alive = false, net = null;
    const lost = () => [...this.waiters].some(w => w.m.lost); if (!lost() && !await this.node.ping()) return false; if (!live()) return false; // 自己的網路不通，不能說是房主不見了
    for (const a of l) this.who(a, 3000).then(m => { left--; if (!m) return; if (m.host && m.e > this.epoch) host = m.host; else if (m.alive && m.e === this.epoch && !M.sure) alive = true; });
    for (; ;) { if (!live()) return false; if (host) return host; if (alive) return false; const t = Date.now() - M.t0; if (t >= min) { if (lost()) return true; if (!left && net === null) { net = 0; this.node.ping().then(v => { net = v; }); } if (net) return true; if (net === false) return false; } await wait(40); }
  }
  /** 接手當房主：拿最後一份快照接著跑，等到第 10 秒再繼續 */
  lead(M) {
    if (M.done || this.M !== M) return; M.done = true; this.M = null; const R = this.R, t = Date.now(); this.st = 'host'; this.epoch++; this.seats = new Map(); this.probes = []; this.t.led = t; this.t.alias = t; this.acc = 0; this.prev = null;
    this.hold = { until: Math.max(this.ui.t0 + this.holdMs(), t + 1000) }; this.ui.until = this.hold.until; this.ui.newHost = this.me; this.sim = this.snap && R.phase !== 'lobby' ? Sim.load(this.snap) : this.sim && R.phase !== 'lobby' ? this.sim : null; if (this.sim) for (const a of this.sim.s.ps) { a.mx = a.mz = 0; a.ack = 0; }
    for (const p of R.players) if (p.id === this.me) { p.on = true; p.wait = false; p.a = this.node.addr; } else if (p.on) { p.on = false; p.lostAt = t; p.wait = p.id !== M.old; p.left = p.id === M.old && M.why === 'left'; }
    if (!this.sim && R.phase === 'play') { this.sim = Sim.create(R.players.filter(p => p.in).map(p => ({ id: p.id, dex: p.dx })), Math.random() * 4294967296, R.round); } if (this.mt) { R.slot = R.count = null; this.goAt = 0; this.t.tend = t + 700; } this.evq = []; this.saveSeat(); this.tickUi(t); this.answer(); this.sync();
  }
  /** 第 10 秒：繼續。還沒連上的人從現在開始算 10 秒；說要離開的原房主直接移除 */
  resume() { const t = Date.now(); this.hold = null; for (const p of [...this.R.players]) if (!p.on) { p.wait = false; p.lostAt = t; if (this.sim) this.sim.halt(p.id); if (p.left) this.drop(p.id, true); } this.tell({ k: 'go' }); this.closeUi(); this.sync(); }
  /** 不再當房主：切到背景太久、關頁，或發現已經有新房主。之後變成一般玩家回到房間 */
  stepDown(follow, why) {
    if (this.st !== 'host') return; for (const s of [...this.seats.values()]) { this.put(s.link, { k: 'bye', why, host: follow || undefined }); this.shut(s); } if (this.alias) this.alias.close(); this.alias = null; this.hold = null; this.probes = [];
    if (this.sim) { const s = this.sim.s; this.snap = s; this.snapAt = clock(); this.tl = new Timeline(); this.tl.push(s, this.snapAt); } this.pred = null; this.hist = []; this.migrate({ stepped: true, why, follow });
  }

  /* ---------- 畫面 ---------- */
  /** 每個畫面幀呼叫。回傳插值後的狀態（和 sim 的狀態同一個形狀）；沒有在玩時是 null。自己的 yaw、pitch 直接用這一刻的輸入，瞄準才不會慢半拍 */
  frame(now = clock()) {
    this.run(); const R = this.R, dt = Math.min(.1, Math.max(0, (now - (this.fr ?? now)) / 1000)); this.fr = now; if (!R || R.phase !== 'play') return null; let s, a, k;
    if (this.isHost) { if (!this.sim) return null; s = this.sim.s; a = this.prev; k = this.hold ? 1 : Math.min(1, this.acc / DT); }
    else { const T = this.tl.at(clock()); if (!T) return null; if (T.b) { a = T.a; s = T.b; k = T.k; } else s = T.a; if (!this.ui) this.flushEvents(); }
    const L = (n, q) => blend(a?.[n], s[n], k, q), out = { ...s, ps: L('ps', 1), tools: L('tools', 0), herd: L('herd', 0), w: s.w && blend(a?.w ? [a.w] : null, [s.w], k, 0)[0] }; if (a) { const f = (x, y) => x + (y - x) * k; out.pang = wrap(a.pang + wrap(s.pang - a.pang) * k); out.rise = f(a.rise, s.rise); if (out.w && a.w?.id === s.w.id) out.w.y = f(a.w.y + baseOf(a, a.w), s.w.y + baseOf(s, s.w)) - baseOf(out, out.w); /* 高度用離地板多高來補間，飛過台子邊緣才不會跳一下 */ } const me = out.ps.find(p => p.id === this.me);
    if (me) {
      if (!this.isHost && this.st === 'guest' && !this.ui) { const P = this.pred ||= { id: this.me, x: me.x, y: me.y, z: me.z, vx: 0, vz: 0 }; walk(this.snap ? { ...this.snap, herd: out.herd, ps: out.ps, rise: out.rise, om: out.om } : out, P, this.in.mx, this.in.mz, dt); const real = this.snap?.ps.find(p => p.id === this.me); if (real && Math.hypot(real.x - P.x, real.z - P.z) > 3) { P.x = real.x; P.z = real.z; this.hist = []; } me.x = P.x; me.y = P.y; me.z = P.z; } else this.pred = null;
      me.mx = this.in.mx; me.mz = this.in.mz; me.yaw = this.in.yaw; me.pitch = this.in.pitch;
    }
    return out;
  }
}
Object.assign(Session.prototype, Matching);
const slim = e => { const o = {}; for (const k in e) o[k] = typeof e[k] === 'number' ? Math.round(e[k] * 1000) / 1000 : e[k]; return o; };
/** 房主補間用：上一步大家在哪裡 */
const still = s => { const f = l => l.map(o => ({ id: o.id, st: o.st, x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: o.pitch, by: o.by })); return { ps: f(s.ps), tools: f(s.tools), herd: f(s.herd), w: s.w && f([s.w])[0], pang: s.pang, rise: s.rise }; };
/** 位置、方向補間；跳太遠（回原位、換手）就直接到 */
const blend = (A, B, k, man) => { const m = A && new Map(A.map(o => [o.id, o])); return B.map(o => { const p = m?.get(o.id), r = { ...o }; if (!p || (o.by !== undefined && p.by !== o.by) || Math.hypot(p.x - o.x, p.z - o.z) > 2.5) return r; r.x = p.x + (o.x - p.x) * k; r.z = p.z + (o.z - p.z) * k; if (o.y !== undefined && p.y !== undefined) r.y = p.y + (o.y - p.y) * k; r.yaw = wrap(p.yaw + wrap(o.yaw - p.yaw) * Math.min(1, k)); if (o.pitch !== undefined && p.pitch !== undefined) r.pitch = p.pitch + (o.pitch - p.pitch) * Math.min(1, k); return r; }); };
/** 房主送來的房間資料，基本形狀要對 */
const okRoom = (r, mt) => !!r && typeof r === 'object' && Number.isInteger(r.rev) && Number.isInteger(r.epoch) && Number.isInteger(r.hostId) && Number.isInteger(r.round) && (mt ? r.match === true : !r.match && okCode(r.code)) && ['lobby', 'play'].includes(r.phase) && Array.isArray(r.gone) && Array.isArray(r.ban) && Array.isArray(r.players) && r.players.length <= GAME.maxPlayers * 2 && r.players.every(p => p && Number.isInteger(p.id) && typeof p.name === 'string' && p.name.length <= 40 && typeof p.auto === 'boolean' && typeof p.in === 'boolean' && okDex(p.dx) && okSkin(p.skin) && num(p.score, 0, 200) && typeof p.h === 'string' && (p.a === '' || okAddr(p.a)));
