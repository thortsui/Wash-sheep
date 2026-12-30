// 讀素材：只看 assets/models/manifest.json。檔案缺了、壞了就回傳 null，由各處用簡單幾何替代，遊戲照樣能玩。
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const BASE = new URL('../assets/models/', import.meta.url), got = new Map(); let list = {}, loader = null; export const failed = [];
const make = () => { if (loader) return loader; const d = new DRACOLoader(); d.setDecoderPath(new URL('../vendor/three/draco/', import.meta.url).href); d.setWorkerLimit(2); loader = new GLTFLoader(); loader.setDRACOLoader(d); return loader; };
const limit = (p, ms) => Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error('逾時')), ms))]);
/** 開場一定要有的；其他裝飾等畫面出來再慢慢載 */
export const CORE = ['sheep', 'sheep_lite', 'sheep_paper', 'lion_costume', 'fake_person', 'tool_water', 'tool_foam', 'tool_dryer', 'map_water_pump', 'map_water_tank', 'mudball', 'mud_pile', 'player_mechanic', 'player_cleaner', 'player_clerk', 'player_lion', 'map_shop', 'map_platform', 'map_stand'];
export async function loadList() { try { const r = await limit(fetch(new URL('manifest.json', BASE), { cache: 'no-cache' }), 15000); if (r.ok) list = await r.json(); } catch { } return list; }
export const info = n => list[n] || null, names = () => Object.keys(list), get = n => got.get(n) || null;
async function one(n) {
  const I = list[n]; if (!I?.file || got.has(n)) return; let g = null; for (let i = 0; i < 2 && !g; i++) try { g = await limit(make().loadAsync(new URL(I.file, BASE).href), 45000); } catch (e) { if (i) { failed.push(n); console.info('素材載入失敗，改用替代外形：' + n); } } if (!g) return;
  const root = new T.Group(); g.scene.scale.multiplyScalar(I.scale ?? 1); g.scene.rotation.y += I.yaw || 0; root.add(g.scene); root.updateMatrixWorld(true); got.set(n, { root, info: I });
}
/** 同時載 4 個，on(完成比例) */
export async function loadSet(l, on) { const q = l.filter(n => list[n]); let k = 0; const all = q.length || 1; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { await one(q.shift()); on?.(++k / all); } })); }
