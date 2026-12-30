// Shrinks ara3d character exports for the web, and writes one shared animation library.
// Usage: node build-people.mjs <people-dir> <clips.glb> <out-dir>
import fs from 'fs'; import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, meshopt, resample, weld, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [src, clipsFile, out] = process.argv.slice(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const KEEP = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeWideLeft', 'eyeWideRight', 'jawOpen', 'mouthSmile', 'mouthFrown', 'browDownLeft', 'browDownRight', 'browInnerUp'];
const FACE = /^(Skin|Skin details|Eyes|Eyebrows|Eyelashes|Teeth|Beard|Facial)/i;

async function person(file) {
  const doc = await io.read(path.join(src, file)), root = doc.getRoot();
  root.listAnimations().forEach(a => a.dispose());
  const node = root.listNodes().find(n => n.getMesh() && n.getSkin()), mesh = node.getMesh();
  const names = mesh.getExtras().targetNames || [];
  const body = doc.createMesh('Body'), bodyNode = doc.createNode('Body').setMesh(body).setSkin(node.getSkin());
  for (const p of mesh.listPrimitives()) {
    const m = p.getMaterial().getName();
    if (/^Tongue/.test(m)) { mesh.removePrimitive(p); p.dispose(); continue; }
    if (FACE.test(m)) {
      p.listTargets().forEach((t, i) => { if (!KEEP.includes(names[i])) { p.removeTarget(t); t.dispose(); } else for (const s of t.listSemantics()) if (s !== 'POSITION') t.setAttribute(s, null); });
      if (/^Teeth/.test(m)) for (const _ of [0]) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: .15, error: .02 });
    } else { p.listTargets().forEach(t => { p.removeTarget(t); t.dispose(); }); mesh.removePrimitive(p); body.addPrimitive(p); }
  }
  mesh.setName('Face').setWeights(KEEP.map(() => 0)).setExtras({ targetNames: KEEP.filter(k => names.includes(k)) }); node.setName('Face').setWeights([]);
  root.listScenes()[0].addChild(bodyNode);
  await doc.transform(dedup(), prune({ keepAttributes: false, keepLeaves: true }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82, slots: /^(?!normal)/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80, slots: /normal|metallic/ }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const o = file.replace(/^The_/, '').replace(/\.glb$/, '').toLowerCase() + '.glb';
  await io.write(path.join(out, o), doc);
  return `${o} ${(fs.statSync(path.join(out, o)).size / 1024) | 0}K`;
}
if (fs.existsSync(src)) for (const f of fs.readdirSync(src)) if (f.endsWith('.glb')) console.log(await person(f));

if (clipsFile && fs.existsSync(clipsFile)) {
  const doc = await io.read(clipsFile), root = doc.getRoot();
  for (const a of root.listAnimations()) for (const c of a.listChannels()) {
    const n = c.getTargetNode()?.getName() || '';
    if (c.getTargetPath() === 'weights' || /Eye|HeadTop|_End|4$/.test(n)) c.dispose();
  }
  root.listNodes().forEach(n => { if (n.getMesh()) { n.setMesh(null); n.setSkin(null); } });
  root.listSkins().forEach(s => s.dispose()); root.listMeshes().forEach(m => m.dispose());
  await doc.transform(prune({ keepLeaves: true }), resample({ tolerance: 2e-4 }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  await io.write(path.join(out, 'clips.glb'), doc);
  console.log('clips', (fs.statSync(path.join(out, 'clips.glb')).size / 1024) | 0, 'K', root.listAnimations().length, 'clips');
}
