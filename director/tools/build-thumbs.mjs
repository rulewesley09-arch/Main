// Pictures for the library and scene cards. Needs Playwright. Run `npm start` first, then `node tools/build-thumbs.mjs`.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), url = 'http://127.0.0.1:5178/', part = process.argv[2] || 'all', [i, n] = (process.argv[3] || '0/1').split('/').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 700, height: 500 } }); p.on('pageerror', e => console.log(e.message));
await p.goto(url); await p.waitForFunction(() => window.firstTake?.ready, null, { polling: 200, timeout: 90000 }); fs.mkdirSync('assets/thumbs', { recursive: true }); fs.mkdirSync('assets/scenes', { recursive: true });
const save = (f, u) => fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
if (part !== 'scenes') {
  const ids = await p.evaluate(async () => {
    firstTake.play(false); firstTake.busy = true; const T = await import('three'), { Model, Puppetry } = await import('./js/rig.js'), { CATALOG } = await import('./js/catalog.js');
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(176, 176); r.toneMapping = T.ACESFilmicToneMapping; const s = new T.Scene(), c = new T.PerspectiveCamera(22, 1, .01, 500); s.add(new T.HemisphereLight('#ffffff', '#6a665c', 2.2)); const k = new T.DirectionalLight('#fff4e2', 3); k.position.set(2, 3, 3); const m = new T.DirectionalLight('#bcd4ff', 1.6); m.position.set(-3, 2, -2); s.add(k, m);
    window.thumb = async id => { const d = CATALOG.find(x => x.id === id), M = await Model.load(d, 'assets/'), q = new Puppetry(M, 1); q.apply({ x: 0, y: 0, z: 0, yaw: 0, w: 0, v: 0, run: 0, lx: 0, lz: 1, phase: 0, leanF: 0, leanS: 0, air: 0, land: 0, shuffle: 0, steer: 0, roll: 0 }, .4, {}, null); s.add(q.root); const B = M.box, C = B.getCenter(new T.Vector3()), z = B.getSize(new T.Vector3()); let R = z.length() / 2, a = .6, up = .28; if (M.human) { C.set(0, z.y * .82, 0); R = .37; a = .35; up = .05; } else if (d.held) { a = 1.1; } const L = R / Math.sin(11 * Math.PI / 180) * (M.human ? 1 : .86); c.position.set(C.x + Math.sin(a) * L, C.y + up * L, C.z + Math.cos(a) * L); c.lookAt(C); r.render(s, c); q.root.removeFromParent(); return r.domElement.toDataURL('image/webp', .82); };
    return CATALOG.filter(d => d.file).map(d => d.id);
  });
  for (const id of ids.filter((_, k) => k % n === i)) { try { save(`assets/thumbs/${id}.webp`, await p.evaluate(x => thumb(x), id)); } catch (e) { console.log(id, e.message.slice(0, 200)); } }
} else {
  const T = { midnight: 13, raptor: 3.2, livingroom: 5.4, duel: 6.6, farm: 8.6, hall: 11.8 };
  for (const id of Object.keys(T).filter((x, k) => process.argv[4] ? x === process.argv[4] : k % n === i)) save(`assets/scenes/${id}.webp`, await p.evaluate(async ([id, t]) => { const { SCENES, stageScene } = await import('./js/staging.js'), { frame } = await import('./js/files.js'), a = firstTake; await a.open(stageScene(SCENES.find(s => s.id === id))); a.t = t; const m = await createImageBitmap(await frame(a, 540)), c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }); c.getContext('2d').drawImage(m, 0, 0, 640, 360); return c.toDataURL('image/webp', .8); }, [id, T[id]]));
}
await b.close(); console.log('done');
