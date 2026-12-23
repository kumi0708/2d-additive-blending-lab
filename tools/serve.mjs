// キャッシュさせない開発用サーバー。使い方: node tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const port = +(process.argv[2] || 8791);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.gif': 'image/gif', '.md': 'text/plain' };
createServer(async (q, r) => {
  let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(join(root, p)); r.writeHead(200, { 'content-type': (types[extname(p)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }); r.end(b); }
  catch { r.writeHead(404); r.end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
