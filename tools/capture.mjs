// README 用の画像と GIF を書き出す。
//   node tools/serve.mjs 8791        （別の端末で）
//   cd tools && npm install && node capture.mjs [png|gif] [名前,名前…]
// 環境変数 CHROME でブラウザの場所を変えられる（既定は macOS の Google Chrome）
import puppeteer from 'puppeteer-core'; import gifenc from 'gifenc'; import { writeFileSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const { GIFEncoder, quantize, applyPalette } = gifenc, [,, kind = 'all', names = ''] = process.argv, only = names ? names.split(',') : null;
const OUT = fileURLToPath(new URL('../docs/images/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const LOCAL = ['stack', 'graph', 'matrix', 'wrong', 'order']; // 文字が入るので言語ごとに書き出す
setTimeout(() => { console.error('時間切れ: 名前を指定して分けて実行してください'); process.exit(2); }, 1000 * (process.env.LIMIT || 300)).unref();
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=metal', '--enable-gpu'] });
const save = (f, b) => { writeFileSync(OUT + f, b); console.log(f, Math.round(b.length / 1024) + 'KB'); };
async function open(lang) { const p = await browser.newPage(); p.on('pageerror', (e) => console.log('[pageerror]', e.message)); await p.setViewport({ width: 1300, height: 900 }); await p.goto(`${process.env.BASE || 'http://localhost:8791'}/?lang=${lang}`); await p.waitForFunction('window.ready === true', { timeout: 20000 }); await p.evaluate(() => document.fonts.ready.then(() => 1)); await p.addScriptTag({ path: fileURLToPath(new URL('figures.js', import.meta.url)) }); return p; }
try {
  const page = await open('ja'), info = await page.evaluate(() => ({ png: figs.names, gif: figs.gifs })), want = (n) => !only || only.includes(n);
  const png = async (p, n, f) => save(f, Buffer.from((await p.evaluate((k) => figs.png(k), n)).split(',')[1], 'base64'));
  if (kind !== 'gif') { const list = info.png.filter(want); for (const n of list) await png(page, n, LOCAL.includes(n) ? `${n}.ja.png` : `${n}.png`); if (list.some((n) => LOCAL.includes(n))) { const en = await open('en'); for (const n of list.filter((q) => LOCAL.includes(q))) await png(en, n, `${n}.en.png`); } }
  if (kind !== 'png') for (const n of info.gif.filter(want)) {
    const { w, h, frames, every } = await page.evaluate((k) => figs.gifInit(k), n), F = []; for (let i = 0; i < frames; i++) F.push(new Uint8Array(Buffer.from(await page.evaluate((k) => figs.gifFrame(k), n), 'base64')));
    // 全フレーム共通のパレットを作り、前と同じ画素は透明にして容量を減らす
    const pick = [0, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map((q) => F[Math.floor(q * frames)]), mix = new Uint8Array(pick.length * w * h * 4); pick.forEach((f, i) => mix.set(f, i * w * h * 4));
    const pal = quantize(mix, 255, { format: 'rgb565' }), T = pal.length; pal.push([0, 0, 0]); const enc = GIFEncoder(); let prev = null;
    for (const f of F) { const idx = applyPalette(f, pal.slice(0, T), 'rgb565'), out = Uint8Array.from(idx); if (prev) for (let i = 0; i < out.length; i++) if (idx[i] === prev[i]) out[i] = T; enc.writeFrame(out, w, h, { palette: prev ? undefined : pal, delay: Math.round((every / 60) * 1000), transparent: !!prev, transparentIndex: T, dispose: 1 }); prev = idx; }
    enc.finish(); save(`${n}.gif`, enc.bytes());
  }
} finally { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 2000))]); }
console.log(`完了 ${((performance.now()) / 1000).toFixed(1)} 秒`); process.exit(0); // ブラウザの後始末を待ち続けない
