// 圖鑑：存在這台裝置的 localStorage（不能存就只記在記憶體裡）。位元編號＝ config.KINDS 的順序。
import { KINDS } from './config.js';
const KEY = 'washDex', $ = i => document.getElementById(i), got = new Set(); let pics = [];
try { for (const id of JSON.parse(localStorage.getItem(KEY)) || []) if (KINDS.some(k => k.id === id)) got.add(id); } catch { }
export const bits = () => KINDS.reduce((b, k, i) => b | (got.has(k.id) ? 1 << i : 0), 0), size = () => got.size, has = i => got.has(KINDS[i]?.id), pic = i => pics[i] || '', setPics = l => { pics = l; };
/** 登記一種；回傳是不是第一次收集到 */
export function add(i) { const id = KINDS[i]?.id; if (!id || got.has(id)) return false; got.add(id); try { localStorage.setItem(KEY, JSON.stringify([...got])); } catch { } return true; }
export function show() {
  $('dn').textContent = `${got.size}／${KINDS.length}`; $('dlist').replaceChildren(...KINDS.map((k, i) => { const y = got.has(k.id), li = document.createElement('li'), m = new Image(), b = document.createElement('b'), t = document.createElement('span'); li.className = y ? '' : 'no'; if (y && pics[i]) { m.src = pics[i]; m.alt = ''; li.append(m); } else { const w = document.createElement('i'); w.textContent = '？'; li.append(w); } b.textContent = y ? k.name : '還沒遇到'; t.textContent = y ? k.tip : `第 ${i + 1} 種`; li.append(b, t); return li; })); $('dex').hidden = false;
}
