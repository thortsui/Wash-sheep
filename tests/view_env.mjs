// 畫面測試共用：本機伺服器、無頭 Chromium、截圖。playwright-core 裝在專案外：PW=<資料夾>；CHROME=<瀏覽器路徑，可省略>；OUT=<截圖資料夾，預設系統暫存>
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
export const need = createRequire(path.resolve(process.env.PW || '.', 'x.js')); export const { chromium } = need('playwright-core');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); export const OUT = process.env.OUT || path.join(os.tmpdir(), 'wash-sheep-view'); fs.mkdirSync(OUT, { recursive: true });
const TYPE = { html: 'text/html;charset=utf-8', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', webp: 'image/webp', png: 'image/png', json: 'application/json', glb: 'model/gltf-binary', webmanifest: 'application/manifest+json' };
/** 本機伺服器。block(路徑)＝true 就回 404，用來測素材缺檔 */
export const serve = async block => { const srv = http.createServer((q, r) => { let u = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (u.endsWith('/')) u += 'index.html'; const no = () => { r.writeHead(404); r.end(); }; if (block?.(u)) return no(); fs.readFile(path.join(root, u), (e, b) => { if (e) return no(); r.writeHead(200, { 'content-type': TYPE[u.split('.').pop()] || 'application/octet-stream' }); r.end(b); }); }); await new Promise(r => srv.listen(0, '127.0.0.1', r)); return { srv, url: `http://127.0.0.1:${srv.address().port}/` }; };
export const launch = () => { const exe = process.env.CHROME; return chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : [] }); };
/** 開一頁。done() 關掉並回傳主控台的錯誤與警告 */
export async function open({ w, h, query = '', touch = true, block, scale = 1.5, wait = true }) {
  const { srv, url } = await serve(block), b = await launch(), c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: scale }), p = await c.newPage(), bad = [], tag = `${w}x${h}`;
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) bad.push(m.text().slice(0, 300)); }); p.on('pageerror', e => bad.push(e.stack.slice(0, 500)));
  await p.goto(`${url}?debug${query}`); if (wait) await p.waitForFunction('window.wash&&wash.ready', null, { timeout: 90000 });
  const file = n => path.join(OUT, `${tag}_${n}.png`); return { p, c, b, tag, url, file, shot: n => p.screenshot({ path: file(n) }), ms: t => p.waitForTimeout(t), done: async () => { await b.close(); srv.close(); return [...new Set(bad)]; } };
}
export function finish(name, fails) { for (const f of fails) console.log('✗', f); console.log(name + (fails.length ? '失敗' : '通過'), '截圖：' + OUT); process.exit(fails.length ? 1 : 0); }
