// Makes a copy for hosting as a web page, with thumbnails, models and sounds packed into scripts: node tools/build-page.mjs <folder>
import fs from 'node:fs'; import path from 'node:path'; const out = process.argv[2]; if (!out) throw new Error('Give a folder to write to');
for (const p of ['index.html', 'style.css', 'CREDITS.md', 'js', 'vendor', 'assets/scenes']) fs.cpSync(p, path.join(out, p), { recursive: true });
const T = Object.fromEntries(fs.readdirSync('assets/thumbs').map(f => [f.replace('.webp', ''), 'data:image/webp;base64,' + fs.readFileSync('assets/thumbs/' + f, 'base64')])); 
const { CATALOG } = await import('../js/catalog.js'), packs = {}, where = {}, put = (pack, f) => { if (where[f]) return; where[f] = pack; (packs[pack] ??= {})[f] = fs.readFileSync('assets/' + f, 'base64'); };
put('clips', 'people/clips.glb'); for (const d of CATALOG) if (d.file) put(d.kind === 'human' ? d.id : d.group.toLowerCase().replace(/ /g, '-'), d.file);
// sounds go in packs of about a megabyte, related kinds together, never splitting a kind
const { KINDS, CLIPS } = await import('../js/soundlist.js'); let bag = 0, full = 0, group; for (const k of Object.keys(KINDS).sort((a, b) => /^step.*1$/.test(b) - /^step.*1$/.test(a) || KINDS[a][1].localeCompare(KINDS[b][1]))) { const F = CLIPS[k].map(c => `sounds/${k}_${c[0]}.mp3`), n = F.reduce((q, f) => q + fs.statSync('assets/' + f).size, 0); if (full && full + n > 9e5) { bag++; full = 0; } full += n; F.forEach(f => put('sounds-' + (bag + 1), f)); }
 fs.cpSync('assets/sounds/SOURCES.md', path.join(out, 'assets/sounds/SOURCES.md'));
fs.mkdirSync(path.join(out, 'pack'), { recursive: true }); for (const k in packs) fs.writeFileSync(path.join(out, 'pack', k + '.js'), 'export default ' + JSON.stringify(packs[k]));
fs.writeFileSync(path.join(out, 'packed.js'), `window.THUMBS=${JSON.stringify(T)};{const W=${JSON.stringify(where)};window.PACK=async f=>{const m=await import(new URL('pack/'+W[f]+'.js',document.baseURI));return Uint8Array.from(atob(m.default[f]),c=>c.charCodeAt(0)).buffer}}`);
const h = path.join(out, 'index.html'); fs.writeFileSync(h, fs.readFileSync(h, 'utf8').replace('<script type="module"', '<script src="packed.js"></script>\n<script type="module"'));
