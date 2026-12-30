// Compresses the Quaternius GLB files. Usage: node build-world.mjs <in-dir> <out-dir>
import fs from 'fs'; import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp';
const [src, out] = process.argv.slice(2); await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
let total = 0;
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.glb'))) {
  const doc = await io.read(path.join(src, f)); doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'KHR_materials_unlit') e.dispose();
  await doc.transform(dedup(), prune({ keepLeaves: true }), resample(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512] }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const [pack, name] = f.replace('.glb', '').split('__');
  const id = (({ cars: 'car_', farmanimal: '', furniture: '', simplenature: '', }[pack]) ?? '') + name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const o = path.join(out, id + '.glb'); if (fs.existsSync(o) && process.argv[4] !== '-f') console.log('exists', o);
  await io.write(o, doc); total += fs.statSync(o).size;
}
console.log('world', (total / 1024) | 0, 'K');
