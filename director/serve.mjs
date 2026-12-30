// A tiny local server: node serve.mjs, then open the address it prints.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), port = +process.env.PORT || 5178;
const type = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', glb: 'model/gltf-binary', mp3: 'audio/mpeg', svg: 'image/svg+xml' };
http.createServer((q, s) => {
  let f; try { f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { s.writeHead(400).end(); return; }
  if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404).end('Not found'); return; }
  s.writeHead(200, { 'content-type': type[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(s);
}).listen(port, '127.0.0.1', () => console.log(`First Take is running. Open http://localhost:${port}`));
