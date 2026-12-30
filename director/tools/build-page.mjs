// Makes a copy for hosting as a web page, with the thumbnails packed into one file: node tools/build-page.mjs <folder>
import fs from 'node:fs'; import path from 'node:path'; const out = process.argv[2]; if (!out) throw new Error('Give a folder to write to');
for (const p of ['index.html', 'style.css', 'CREDITS.md', 'js', 'vendor', 'assets/people', 'assets/world', 'assets/scenes']) fs.cpSync(p, path.join(out, p), { recursive: true });
const T = Object.fromEntries(fs.readdirSync('assets/thumbs').map(f => [f.replace('.webp', ''), 'data:image/webp;base64,' + fs.readFileSync('assets/thumbs/' + f, 'base64')])); fs.writeFileSync(path.join(out, 'thumbs.js'), 'window.THUMBS=' + JSON.stringify(T));
const h = path.join(out, 'index.html'); fs.writeFileSync(h, fs.readFileSync(h, 'utf8').replace('<script type="module"', '<script src="thumbs.js"></script>\n<script type="module"'));
