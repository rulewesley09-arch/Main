// Getting work in and out: saves, project files, own models, stills, video and animated GLB.
import * as THREE from 'three';
import { byId, CATALOG } from './catalog.js';
import { h } from './ui.js';
import { Model } from './rig.js';
import { uid } from './staging.js';
import { addMine, mixdown, soundCodec, encodeSound, wav } from './audio.js';

// ---- this browser ----
const K = 'firsttake.saves', read = () => { try { return JSON.parse(localStorage.getItem(K) || '[]'); } catch { return []; } }, write = l => { try { localStorage.setItem(K, JSON.stringify(l)); return true; } catch { return false; } };
export const saves = { list: () => read().map(({ id, at, doc }) => ({ id, at, title: doc.title })).sort((a, b) => b.at - a.at), get: id => read().find(s => s.id === id)?.doc, put: doc => { const l = read().filter(s => s.doc.title !== doc.title); l.push({ id: uid(), at: Date.now(), doc }); return write(l); }, drop: id => write(read().filter(s => s.id !== id)) };
const db = () => new Promise((ok, no) => { const r = indexedDB.open('firsttake', 1); r.onupgradeneeded = () => r.result.createObjectStore('models', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const register = ({ id, name, kind, data, dur }) => { if (kind === 'sound') return addMine({ id, name, dur, data }); if (byId[id]) return byId[id]; const d = { id, name, kind, group: 'Mine', mine: 1, auto: 1, data }; CATALOG.push(d); return byId[id] = d; };
export async function loadMine() { const d = await db(); return new Promise((ok, no) => { const r = d.transaction('models').objectStore('models').getAll(); r.onsuccess = () => { r.result.forEach(register); ok(); }; r.onerror = () => no(r.error); }); }
export async function importModel(app, file) {
  if (file.size > 150e6) { app.toast('That model is over 150 MB. Make a smaller .glb first.'); return; }
  const data = await file.arrayBuffer(), id = 'my' + uid(), name = file.name.replace(/\.glb$/i, '').replace(/[_-]+/g, ' ').slice(0, 40), d = register({ id, name, kind: 'prop', data });
  try { await Model.load(d, ''); } catch (e) { console.error(e); delete byId[id]; CATALOG.splice(CATALOG.indexOf(d), 1); app.toast('That file could not be read as a .glb model.'); return; }
  try { const x = await db(); await new Promise((ok, no) => { const t = x.transaction('models', 'readwrite'); t.objectStore('models').put({ id, name, kind: d.kind, data }); t.oncomplete = ok; t.onerror = () => no(t.error); }); } catch { app.toast('Added, but this browser would not keep it for next time.'); }
  app.add(id); app.toast(`${name} came in as a ${d.kind === 'human' ? 'person: every move works' : d.kind === 'creature' ? 'creature with its own moves' : 'prop'}`);
}
export async function importSound(app, file) {
  if (file.size > 40e6) { app.toast('That sound is over 40 MB. Cut out the part you need first.'); return; } const data = await file.arrayBuffer(), id = 'my' + uid(), name = file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 40); let dur;
  try { dur = +(await new OfflineAudioContext(2, 1, 48000).decodeAudioData(data.slice(0))).duration.toFixed(2); } catch { app.toast('This browser could not read that as sound. Try an .mp3 or .wav.'); return; }
  addMine({ id, name, dur, data }); try { const x = await db(); await new Promise((ok, no) => { const t = x.transaction('models', 'readwrite'); t.objectStore('models').put({ id, name, kind: 'sound', data, dur }); t.oncomplete = ok; t.onerror = () => no(t.error); }); } catch { app.toast('Added, but this browser would not keep it for next time.'); } app.addSound(id);
}
// ---- files ----
export async function saveFile(app, name, blob) {
  if (app.downloads) { try { await app.downloads.save({ filename: name, data: blob }); return true; } catch (e) { if (/cancel|declin|denied|not_granted/i.test(e?.code || e?.message || '')) return false; throw e; } }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const fname = (app, ext) => (app.doc.title.replace(/[^\w -]+/g, '').trim() || 'scene') + ext;
export const saveProject = app => saveFile(app, fname(app, '.firsttake.json'), new Blob([JSON.stringify(app.doc)], { type: 'application/json' })).catch(e => { console.error(e); app.toast('The file could not be saved.'); });
export function checkDoc(d) { // a file from outside: keep only what this program understands
  if (!d || d.v !== 1 || !Array.isArray(d.ents)) return null; const ok = d.ents.filter(e => e && typeof e.id === 'string' && Array.isArray(e.keys) && e.keys.length && e.keys.every(k => [k.t, k.x, k.y, k.z].every(Number.isFinite)));
  const ids = new Set(ok.map(e => e.id)); ok.forEach(e => { e.name = String(e.name ?? e.asset); if (e.color && !/^#[0-9a-f]{6}$/i.test(e.color)) delete e.color; if (e.attach && !ids.has(e.attach.to)) delete e.attach; if (e.blocks && !Array.isArray(e.blocks)) delete e.blocks; });
  const N = (v, a, b) => Math.min(b, Math.max(a, +v)), sounds = (Array.isArray(d.sounds) ? d.sounds : []).filter(s => s && typeof s.snd === 'string' && Number.isFinite(s.t) && Number.isFinite(s.dur) && s.dur > 0).slice(0, 400).map(s => ({ ...s, id: String(s.id ?? uid()), t: Math.max(0, s.t), ...(s.vol != null ? { vol: N(s.vol, 0, 2) || 0 } : {}) })); sounds.forEach(s => { if (s.on && !ids.has(s.on)) delete s.on; if (s.at && !(Array.isArray(s.at) && s.at.length === 3 && s.at.every(Number.isFinite))) delete s.at; });
  return { ...d, sounds, title: String(d.title || 'Untitled scene'), dur: Math.min(180, Math.max(1, +d.dur || 12)), aspect: /^[\d.]+:[\d.]+$/.test(d.aspect) ? d.aspect : '16:9', env: { time: 'day', ground: 'studio', ...d.env }, ents: ok, cuts: (Array.isArray(d.cuts) ? d.cuts : []).filter(c => ids.has(c.cam) && Number.isFinite(c.t)) };
}
export async function openFile(app, f) {
  if (/\.glb$/i.test(f.name)) return importModel(app, f); if (/^audio\//.test(f.type) || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name)) return importSound(app, f); let d = null; try { d = checkDoc(JSON.parse(await f.text())); } catch { }
  if (!d) { app.toast('That is not a First Take project file.'); return; } const miss = d.ents.filter(e => !byId[e.asset]).length; await app.open(d, { keep: true }); if (miss) app.toast(`${miss} of your own models are not in this browser. Add them again under Mine.`);
}

// ---- export ----
export function exportDialog(app, show, dlg) {
  const cams = app.doc.ents.some(e => e.asset === 'camera'), seg = (opts, v) => { const s = h('select', {}, opts.map(([k, n]) => h('option', { value: k, selected: k === v }, n))); return s; };
  const size = seg([['720', '720p'], ['1080', '1080p'], ['2160', '4K']], '1080'), fps = seg([['24', '24 frames a second'], ['30', '30 frames a second'], ['60', '60 frames a second']], '24'), msg = h('p.dim', {}), bar = h('progress', { max: 1, value: 0, style: 'display:none' }), row = (n, c) => h('div.row', {}, h('span', {}, n), c);
  let stop = false; const go = h('button.main', {}, 'Make the video'), still = h('button', {}, 'Save this frame'), wavB = h('button', {}, 'Save the sound (.wav)'), glb = h('button', {}, 'Save .glb for Blender or Unreal');
  const busy = on => { app.exporting = on; bar.style.display = on ? '' : 'none'; bar.value = 0; [still, glb, wavB, size, fps].forEach(b => b.disabled = on); go.textContent = on ? 'Stop' : 'Make the video'; };
  const run = async f => { busy(true); stop = false; try { await f(); } catch (e) { console.error(e); msg.textContent = e.said || 'That did not work. ' + (e.message || ''); } finally { busy(false); } };
  go.onclick = () => { if (app.exporting) { stop = true; return; } run(async () => { const r = await video(app, +size.value, +fps.value, (k, left) => { bar.value = k; msg.textContent = left === 'sound' ? 'Mixing the sound' : `Frame by frame: ${Math.round(k * 100)}%${left ? `, about ${left} left` : ''}`; return stop; }); if (!r) { msg.textContent = 'Stopped. Nothing was saved.'; return; } msg.textContent = await saveFile(app, fname(app, r.ext), r.blob) ? `Saved, ${(r.blob.size / 1e6).toFixed(1)} MB. ${r.sound}` : 'Not saved.'; }); };
  wavB.onclick = () => run(async () => { msg.textContent = 'Mixing the sound'; const b = await mixdown(app, k => { bar.value = k; return stop; }); if (!b) { msg.textContent = stop ? 'Stopped. Nothing was saved.' : 'This scene makes no sound yet.'; return; } msg.textContent = await saveFile(app, fname(app, '.wav'), wav(b)) ? 'Saved' + lost(b) : 'Not saved.'; });
  still.onclick = () => run(async () => { const b = await frame(app, +size.value); msg.textContent = await saveFile(app, fname(app, '.png'), b) ? 'Saved' : 'Not saved.'; });
  glb.onclick = () => run(async () => { msg.textContent = 'Baking every body and camera. This can take a minute.'; await new Promise(r => setTimeout(r, 60)); const b = await glbOut(app, 30, k => { bar.value = k; return stop; }); if (!b) { msg.textContent = 'Stopped. Nothing was saved.'; return; } msg.textContent = await saveFile(app, fname(app, '.glb'), b) ? `Saved, ${(b.size / 1e6).toFixed(1)} MB` : 'Not saved.'; });
  dlg.oncancel = e => { if (app.exporting) { e.preventDefault(); stop = true; } }; dlg.onclose = () => { stop = true; };
  show(h('h2', {}, 'Export'), cams ? h('p.dim', {}, `${app.doc.dur} seconds, cut the way your Shots row is cut.`) : h('p.dim', {}, 'There is no camera yet, so this films from where you are looking.'), row('Size', size), row('Speed', fps), h('div.btns', {}, go, still, wavB, glb), h('div', { style: 'margin-top:14px;display:grid;gap:8px' }, bar, msg));
}
const lost = b => b.missing.length ? `. Could not load: ${b.missing.join(', ')}.` : '.';
const said = m => Object.assign(new Error(m), { said: m });
function dims(app, H) { const a = app.stage().aspect(); let w = a >= 1 ? H * a : H, hh = a >= 1 ? H : H / a; if (w > 3840) { hh *= 3840 / w; w = 3840; } return [Math.round(w / 2) * 2, Math.round(hh / 2) * 2]; }
// Borrow the main renderer at the film's own size, then give it back
async function filming(app, H, fn) {
  const st = app.stage(), r = st.r, [w, hh] = dims(app, H), t0 = app.t, was = [st.w, st.h, r.getPixelRatio()]; app.drop(); app.busy = true; st.help.visible = false;
  const shoot = t => { const id = st.camAt(t); st.focus = st.shot.position; st.pose(t); if (id) st.setShot(id); else { st.shot.position.copy(st.eye.position); st.shot.quaternion.copy(st.eye.quaternion); st.shot.fov = st.eye.fov; st.shot.aspect = w / hh; st.shot.updateProjectionMatrix(); } const d = new THREE.Vector3(); st.world.follow(st.shot.position.clone().add(st.shot.getWorldDirection(d).multiplyScalar(8))); st.draw(st.shot, [0, 0, w, hh]); };
  try { r.setPixelRatio(1); r.setSize(w, hh, false); return await fn(shoot, w, hh, r.domElement); } finally { st.help.visible = true; st.resize(was[0], was[1], was[2]); app.t = t0; app.busy = false; }
}
export const frame = (app, H) => filming(app, H, async (shoot, w, hh, cv) => { shoot(app.t); return await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(said('The picture could not be made.')), 'image/png')); });
export async function video(app, H, fps, tick) {
  if (!('VideoEncoder' in window)) throw said('This browser cannot make video files. Use a current Chrome, Edge, Firefox or Safari.');
  const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.mjs'), [w, hh] = dims(app, H), rate = Math.round(w * hh * fps * .16), tries = [['avc', 'avc1.640033'], ['avc', 'avc1.64002a'], ['avc', 'avc1.4d0028'], ['avc', 'avc1.42003e'], ['vp9', 'vp09.00.51.08'], ['av1', 'av01.0.12M.08']]; let pick = null;
  for (const [m, codec] of tries) { const c = { codec, width: w, height: hh, bitrate: rate, framerate: fps, ...(m === 'avc' ? { avc: { format: 'avc' } } : {}) }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) { pick = [m, c]; break; } } catch { } } if (!pick) throw said('This browser cannot make video at that size. Try 720p.');
  const ac = await soundCodec(), snd = ac && await mixdown(app, () => tick(0, 'sound')); if (tick(0, '')) return null; const sound = snd ? (ac[0] === 'opus' ? 'Sound included, in Opus because this browser cannot write AAC. VLC and browsers play it; for QuickTime or an editor, use Save the sound as well' : 'Sound included') + lost(snd) : ac ? 'This scene makes no sound.' : 'This browser cannot put sound inside a video, so save the sound separately and lay it under.';
  return filming(app, H, async (shoot, w, hh, cv) => {
    const mux = new Muxer({ ...(snd ? { audio: { codec: ac[0], numberOfChannels: 2, sampleRate: 48000 } } : {}), target: new ArrayBufferTarget(), video: { codec: pick[0], width: w, height: hh, frameRate: fps }, fastStart: 'in-memory' }); let bad = null; const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: e => { bad = e; } }); enc.configure(pick[1]);
    const n = Math.round(app.doc.dur * fps), t0 = performance.now();
    for (let i = 0; i < n; i++) {
      if (bad) throw bad; shoot(i / fps); const f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
      const s = (performance.now() - t0) / (i + 1) * (n - i - 1) / 1000; if (tick((i + 1) / n, i > 8 ? s > 90 ? Math.round(s / 60) + ' minutes' : Math.ceil(s) + ' seconds' : '')) { enc.close(); return null; } while (enc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4)); await new Promise(r => setTimeout(r));
    }
    await enc.flush(); if (bad) throw bad; enc.close(); if (snd) await encodeSound(snd, ac[1], mux); mux.finalize(); return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), ext: '.mp4', codec: pick[0], frames: n, sound, ac: snd ? ac[0] : null };
  });
}
// The whole scene with its movement baked in
export async function glbOut(app, fps, tick) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js'), { clone } = await import('three/addons/utils/SkeletonUtils.js'), st = app.stage(), n = Math.round(app.doc.dur * fps) + 1, out = new THREE.Scene(); out.name = app.doc.title; const jobs = [], t0 = app.t, times = Float32Array.from({ length: n }, (_, i) => i / fps); app.drop(); app.busy = true;
  try {
    st.pose(0); const geo = new Map(), plain = g => { if (geo.has(g)) return geo.get(g); const c = new THREE.BufferGeometry(); for (const k in g.attributes) { if (/^(position|normal|uv|color|skinWeight)$/.test(k)) { const a = g.attributes[k], f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j); c.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } else if (k === 'skinIndex') { const a = g.attributes[k], f = new Uint16Array(a.count * 4); for (let i = 0; i < a.count; i++) for (let j = 0; j < 4; j++) f[i * 4 + j] = a.getComponent(i, j); c.setAttribute(k, new THREE.BufferAttribute(f, 4)); } } if (g.index) c.setIndex(g.index.clone()); g.groups.forEach(x => c.addGroup(x.start, x.count, x.materialIndex)); geo.set(g, c); return c; };
    for (const v of st.views.values()) {
      let o; if (v.kind === 'camera') { o = new THREE.PerspectiveCamera(st.setShot(v.e.id) && st.shot.fov, st.aspect(), .05, 500); } else if (v.kind === 'light') { const L = v.light; o = L.isSpotLight ? new THREE.SpotLight(L.color, L.intensity, 0, L.angle, L.penumbra, 2) : new THREE.PointLight(L.color, L.intensity); if (o.isSpotLight) { o.target.position.set(0, 0, -1); o.add(o.target); } }
      else { if (!v.body) continue; o = clone(v.root); o.traverse(c => { if (c.isMesh) { c.geometry = plain(c.geometry); c.morphTargetInfluences = undefined; c.morphTargetDictionary = undefined; } }); }
      o.name = v.e.name; out.add(o); const src = [], dst = []; if (v.kind !== 'camera' && v.kind !== 'light') { v.root.traverse(x => src.push(x)); o.traverse(x => dst.push(x)); } else { src.push(v.root); dst.push(o); }
      const free = v.e.keys.length > 1 || v.e.attach || v.e.ride || v.e.aim || v.e.shake || v.def.fly; src.forEach((s, i) => { const moves = i === 0 ? free || v.pup : v.pup && (v.pup.nodes.some(x => x.o === s) || v.pup.wheels.some(x => x.o === s)); if (moves) jobs.push({ v, s, d: dst[i], cam: i === 0 && (v.kind === 'camera' || v.kind === 'light') && v.kind, p: new Float32Array(n * 3), q: new Float32Array(n * 4), k: new Float32Array(n * 3) }); else if (i === 0) { dst[i].position.copy(v.kind === 'camera' ? v.st.pos : s.position); dst[i].quaternion.copy(v.kind === 'camera' ? v.st.q : s.quaternion); if (v.kind === 'light') dst[i].quaternion.multiply(FLIP); } });
    }
    for (let i = 0; i < n; i++) { st.pose(times[i]); for (const j of jobs) { const P = j.cam === 'camera' ? j.v.st.pos : j.s.position, R = j.cam === 'camera' ? j.v.st.q : j.cam === 'light' ? j.s.quaternion.clone().multiply(FLIP) : j.s.quaternion; P.toArray(j.p, i * 3); R.toArray(j.q, i * 4); j.s.scale.toArray(j.k, i * 3); } if (i % 10 === 0) { if (tick(i / n * .7)) return null; await new Promise(r => setTimeout(r)); } }
    const tracks = [], still = (a, w) => { for (let i = w; i < a.length; i++) if (Math.abs(a[i] - a[i % w]) > 1e-5) return false; return true; };
    for (const j of jobs) for (const [a, w, T, prop] of [[j.p, 3, THREE.VectorKeyframeTrack, 'position'], [j.q, 4, THREE.QuaternionKeyframeTrack, 'quaternion'], [j.k, 3, THREE.VectorKeyframeTrack, 'scale']]) { j.d[prop].fromArray(a, 0); if (!still(a, w)) tracks.push(new T(`${j.d.uuid}.${prop}`, times, a)); }
    out.updateMatrixWorld(true); const anim = tracks.length ? [new THREE.AnimationClip('Scene', app.doc.dur, tracks)] : []; const buf = await new GLTFExporter().parseAsync(out, { binary: true, animations: anim, onlyVisible: false, maxTextureSize: 2048 }); tick(1); return new Blob([buf], { type: 'model/gltf-binary' });
  } finally { app.t = t0; app.busy = false; }
}
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
