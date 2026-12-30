// 輸入：左手浮動搖桿、滑畫面其他地方轉視角、右手兩顆按鈕；電腦是 WASD、滑鼠轉視角（鎖定滑鼠）、左鍵或 E、右鍵或 Q。
// 不可以卡住：放開訊號掛在 window，另外用 e.touches 核對手指還在不在。watchFingers 取自 Sheep year game。
/** 手機偶爾會漏送「放開」，舊手指的紀錄清不掉，之後怎麼按都沒反應。這裡用 e.touches（真的還在螢幕上的手指）核對：
 *  不在的就呼叫 lost(指標編號, 是不是剛剛正常放開)。位子被佔住時用 again(e, f) 先記著，核對後發現舊的早就不在，就把這次按下補做一次。
 *  手指按著不動、兩指同時按都還在 e.touches 裡，不會被誤放。 */
function watchFingers(lost) {
  const held = new Map(); let fresh = [], retry = [];
  const gone = (p, now) => { if (held.delete(p)) lost(p, now); }, has = (l, t) => [...l].some(q => q.identifier === t);
  const away = e => [...held].filter(([, t]) => t === null ? !e.touches.length : !has(e.touches, t)).map(([p]) => p);
  addEventListener('pointerdown', e => { if (!e.isTrusted) return; lost(e.pointerId, false); /* 同一個編號又按下，舊的一定放開了 */ if (e.pointerType !== 'mouse') { held.set(e.pointerId, null); fresh.push(e); } }, true);
  addEventListener('touchstart', e => {
    for (const p of away(e)) gone(p, false);
    for (const t of e.changedTouches) {
      for (const [p, i] of [...held]) if (i === t.identifier) gone(p, false); // 觸控編號會重複使用
      let k = -1, m = 40; fresh.forEach((q, i) => { const d = Math.hypot(q.clientX - t.clientX, q.clientY - t.clientY); if (d < m) { m = d; k = i; } }); if (k >= 0) held.set(fresh.splice(k, 1)[0].pointerId, t.identifier);
    }
    const l = retry; retry = []; for (const f of l) f(); retry = []; if (e.touches.length === e.changedTouches.length) fresh = [];
  }, { capture: true, passive: true });
  /* 等一下再放：讓正常的 pointerup 先處理 */ for (const n of ['touchend', 'touchcancel']) addEventListener(n, e => { const l = away(e), now = n === 'touchend'; if (l.length) setTimeout(() => l.forEach(p => gone(p, now)), 60); }, { capture: true, passive: true });
  return (e, f) => { if (e.isTrusted && e.pointerType !== 'mouse') retry.push(f); };
}
/** 觸控一像素、滑鼠一像素轉多少（弧度） */
const TOUCH = .0062, MOUSE = .0024;
export class Input {
  /** onLook(左右弧度, 上下弧度)、onPress(0 或 1)、onLock(有沒有鎖定滑鼠) */
  constructor({ zone, stick, knob, look, buttons, onLook, onPress, onLock }) {
    this.x = this.y = 0; this.id = null; this.eye = null; this.keys = new Set(); this.on = false; this.look = look; this.locked = false; this.touch = false; const R = 50;
    const put = (dx, dy) => { const l = Math.hypot(dx, dy), k = l > R ? R / l : 1; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; const m = Math.min(1, l / R), d = m < .14 ? 0 : m; this.x = l ? dx / l * d : 0; this.y = l ? dy / l * d : 0; };
    this.end = () => { this.id = null; this.x = this.y = 0; knob.style.transform = ''; stick.classList.remove('hold'); stick.style.left = stick.style.top = ''; };
    this.eyeEnd = () => { this.eye = null; };
    const again = watchFingers(p => { if (p === this.id) this.end(); if (p === this.eye) this.eyeEnd(); });
    // 搖桿
    const grab = e => {
      if (!this.on || e.button > 0) return; if (e.pointerType === 'mouse') return peek(e); this.touch = true; if (this.id !== null) return again(e, () => grab(e)); e.preventDefault(); this.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch { }
      const b = zone.getBoundingClientRect(); this.ox = Math.min(b.right - 40, Math.max(b.left + 64, e.clientX)); this.oy = Math.min(b.bottom - 64, Math.max(b.top + 40, e.clientY)); stick.classList.add('hold'); stick.style.left = this.ox - b.left + 'px'; stick.style.top = this.oy - b.top + 'px'; put(e.clientX - this.ox, e.clientY - this.oy);
    };
    zone.addEventListener('pointerdown', grab); addEventListener('pointermove', e => { if (e.pointerId === this.id) put(e.clientX - this.ox, e.clientY - this.oy); });
    // 轉視角：一根手指拖曳；電腦沒鎖定滑鼠時也可以按住拖曳
    const peek = e => { if (!this.on || this.locked) return; if (e.pointerType !== 'mouse') this.touch = true; if (this.eye !== null) return again(e, () => peek(e)); e.preventDefault(); this.eye = e.pointerId; this.ex = e.clientX; this.ey = e.clientY; try { look.setPointerCapture(e.pointerId); } catch { } if (e.pointerType === 'mouse') this.lock(); };
    look.addEventListener('pointerdown', peek);
    addEventListener('pointermove', e => { if (e.pointerId !== this.eye || this.locked) return; if (e.pointerType === 'mouse' && !e.buttons) return this.eyeEnd(); const dx = e.clientX - this.ex, dy = e.clientY - this.ey; this.ex = e.clientX; this.ey = e.clientY; if (this.on && (dx || dy)) onLook(-dx * TOUCH, -dy * TOUCH); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(n, e => { if (e.pointerId === this.id) this.end(); if (e.pointerId === this.eye) this.eyeEnd(); });
    // 滑鼠鎖定
    document.addEventListener('pointerlockchange', () => { this.locked = !!document.pointerLockElement; this.eyeEnd(); if (!this.locked) this.keys.clear(); onLock?.(this.locked); });
    document.addEventListener('mousemove', e => { if (this.locked && this.on && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) onLook(-e.movementX * MOUSE, -e.movementY * MOUSE); });
    document.addEventListener('mousedown', e => { if (!this.locked || !this.on) return; e.preventDefault(); if (e.button === 0) onPress(0); if (e.button === 2) onPress(1); });
    // 兩顆按鈕：按下的瞬間就算，不用等放開，所以不會卡住
    buttons.forEach((b, i) => { b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.on || e.button > 0) return; if (e.pointerType !== 'mouse') this.touch = true; b.classList.add('down'); clearTimeout(b.t); b.t = setTimeout(() => b.classList.remove('down'), 160); onPress(i); }); });
    // 鍵盤
    const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ''), SK = { KeyE: 0, KeyQ: 1 };
    addEventListener('keydown', e => { if (!this.on || typing() || e.ctrlKey || e.metaKey) return; if (/^(Key[WASD]|Arrow)/.test(e.code)) { this.keys.add(e.code); e.preventDefault(); } if (e.code in SK && !e.repeat) onPress(SK[e.code]); }); addEventListener('keyup', e => this.keys.delete(e.code));
    this.clear = () => { this.keys.clear(); this.end(); this.eyeEnd(); }; addEventListener('blur', this.clear); addEventListener('pagehide', this.clear); document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
    // 擋掉手機的縮放、捲動、長按選單
    for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(n, e => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) e.preventDefault(); }, { passive: false });
    document.addEventListener('touchmove', e => { if (e.touches.length > 1 || this.on) e.preventDefault(); }, { passive: false }); let last = 0; document.addEventListener('touchend', e => { const n = Date.now(); if (n - last < 320 && !e.target.closest?.('button,input,a,label')) e.preventDefault(); last = n; }, { passive: false });
  }
  lock() { try { this.look.requestPointerLock?.()?.catch?.(() => { }); } catch { } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  /** 開關輸入。暫停、離開、換畫面時關掉，搖桿的數值、手指、圖案一起歸零 */
  enable(v) { if (this.on === v) return; this.on = v; if (!v) { this.clear(); this.unlock(); } }
  /** x 右、y 前，長度 0～1 */
  read() { const K = this.keys, h = (...l) => l.some(k => K.has(k)) ? 1 : 0; if (K.size) { const x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft'), y = h('KeyW', 'ArrowUp') - h('KeyS', 'ArrowDown'), l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; } return { x: this.x, y: -this.y }; }
}
