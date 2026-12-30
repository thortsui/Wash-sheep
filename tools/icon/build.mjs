// 產生 icons/ 裡的圖。用法：PW=<裝了 playwright-core 的資料夾> [CHROME=<chrome.exe>] node tools/icon/build.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), { chromium } = createRequire(path.resolve(process.env.PW || '.', 'x.js'))('playwright-core'), T = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };
const s = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0])), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url)] || 'application/octet-stream' }); r.end(d || ''); })).listen(0, '127.0.0.1'); await new Promise(r => s.once('listening', r));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined }), p = await b.newPage(); p.on('pageerror', e => { console.error(e.message); process.exitCode = 1; });
await p.goto(`http://127.0.0.1:${s.address().port}/tools/icon/icon.html`); await p.waitForFunction('window.ready', null, { timeout: 30000 });
for (const [name, size, safe] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180], ['maskable-192', 192, true], ['maskable-512', 512, true]]) {
  const u = await p.evaluate(([n, safe]) => { draw(safe); let c = document.getElementById('o'); while (c.width / 2 >= n) { const d = document.createElement('canvas'); d.width = d.height = c.width / 2; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, d.width, d.width); c = d; } if (c.width !== n) { const d = document.createElement('canvas'); d.width = d.height = n; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n, n); c = d; } return c.toDataURL('image/png'); }, [size, !!safe]);
  fs.writeFileSync(path.join(root, 'icons', name + '.png'), Buffer.from(u.split(',')[1], 'base64')); console.log(name, size);
}
// 主選單徽章：只留金圈以內，外面透明
const m = await p.evaluate(() => { draw(false); const d = document.createElement('canvas'), x = d.getContext('2d'); d.width = d.height = 320; x.imageSmoothingQuality = 'high'; x.arc(160, 160, 159, 0, 7); x.clip(); x.drawImage(document.getElementById('o'), 42, 42, 940, 940, 0, 0, 320, 320); return d.toDataURL('image/webp', .9); });
fs.writeFileSync(path.join(root, 'icons', 'badge.webp'), Buffer.from(m.split(',')[1], 'base64')); console.log('badge', 320);
await b.close(); s.close();
