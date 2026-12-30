// 聲音：assets/audio 的音檔。第一次點擊後才建立並下載；抓不到就安靜略過。背景音樂的檔名在 config 的 MUSIC。
import { MUSIC } from './config.js';
const KEY = 'washMute', BASE = new URL('../assets/audio/', import.meta.url), LOOP = { water: 'water_loop.wav', foam: 'foam_loop.wav', dryer: 'dryer_loop.wav' }, LV = { water: .34, foam: .3, dryer: .32 };
const ONE = ['baa1', 'baa2', 'baa3', 'baa_mini', 'done', 'hop', 'mud_hit', 'mud_hit_face', 'new_kind', 'paper_melt', 'pick', 'shake', 'steal', 'switch_off', 'switch_on', 'tap', 'throw'];
let ac = null, out, fx, mus, muted = false, want = false, song = null, busy = false, retry = 0; const buf = {}, loops = {}, last = {}; try { muted = localStorage.getItem(KEY) === '1'; } catch { }
const vol = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
export const isMuted = () => muted;
export function setMuted(v) { muted = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { } if (ac) { out.gain.setTargetAtTime(v ? 0 : .8, ac.currentTime, .02); if (!v) load(); } }
/** 要在使用者點擊時呼叫，手機才會出聲 */
export function unlock() {
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac = new A(); } catch { return; } const c = ac.createDynamicsCompressor(); c.connect(ac.destination); out = vol(muted ? 0 : .8, c); fx = vol(1, out); mus = vol(MUSIC.vol, out); const awake = () => (document.hidden ? ac.suspend() : ac.resume()).catch(() => { }); document.addEventListener('visibilitychange', awake); addEventListener('pagehide', () => ac.suspend().catch(() => { })); addEventListener('pageshow', awake); }
  if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => { }); if (!muted) load();
}
async function load() {
  if (busy || performance.now() < retry) return; busy = true; let miss = 0;
  const get = async (n, f) => { if (buf[n]) return; try { const r = await fetch(new URL(f, BASE)); if (!r.ok) throw 0; const b = await r.arrayBuffer(); buf[n] = await new Promise((ok, no) => { const p = ac.decodeAudioData(b, ok, no); p?.catch?.(no); }); } catch { miss++; } };
  await Promise.all([...ONE.map(n => get(n, n + '.mp3')), ...Object.entries(LOOP).map(([k, f]) => get('loop_' + k, f))]); await get('song', MUSIC.file); tune(); busy = false; if (miss) retry = performance.now() + 20000;
}
/** 音效；v 0～1，同一種 50 毫秒內不重複 */
export function play(n, v = 1, rate = 1) { if (!ac || muted || ac.state !== 'running' || v < .03 || !buf[n]) return; const t = ac.currentTime; if (t - (last[n] ?? -1) < .05) return; last[n] = t; const s = ac.createBufferSource(); s.buffer = buf[n]; s.playbackRate.value = rate * (.96 + Math.random() * .08); s.connect(vol(v, fx)); s.start(); }
/** 噴水、泡泡、風的循環音：給每種現在的音量，0＝停 */
export function jets(v) { if (!ac) return; for (const k in LOOP) { const w = v[k] || 0; let l = loops[k]; if (w > .02 && !l && buf['loop_' + k]) { const s = ac.createBufferSource(), g = vol(0, fx); s.buffer = buf['loop_' + k]; s.loop = true; s.connect(g); s.start(); l = loops[k] = { s, g, off: 0 }; } if (!l) continue; l.g.gain.setTargetAtTime(w * LV[k], ac.currentTime, .05); if (w > .02) l.off = 0; else if (++l.off > 90) { l.s.stop(); delete loops[k]; } } }
export function music(on) { want = on; if (ac) tune(); }
function tune() { if (want && !song && buf.song) { song = ac.createBufferSource(); song.buffer = buf.song; song.loop = true; if (MUSIC.len) { song.loopStart = MUSIC.start; song.loopEnd = MUSIC.start + MUSIC.len; } song.connect(mus); song.start(0, MUSIC.len ? MUSIC.start : 0); } else if (!want && song) { song.stop(); song = null; } }
export const debug = () => ({ ac, buf, loops, song, muted, out });
