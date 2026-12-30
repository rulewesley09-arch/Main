// First Take: state, input and the main loop.
import * as THREE from 'three';
import { Stage, HELP, mmToFov } from './stage.js';
import { loadLibrary, solveLimb, LIMBS, JOINTS } from './rig.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { byId } from './catalog.js';
import { Puppet, pathAt, setMark, writeTake, findKey, clamp, wrap, smooth, travelTime, sampleBake } from './motion.js';
import { blank, newEntity, uid, SCENES, stageScene, applySpec, parseWords, claudePrompt, makeShot, grip } from './staging.js';
import { buildUI } from './ui.js';
import { loadMine } from './files.js';
import { Sound, SND, newSound, setAmbience } from './audio.js';

const $ = s => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const app = window.firstTake = {
  doc: blank(), t: 0, playing: false, sel: null, item: null, view: 'stage', tool: 'move', armed: false, pace: 'auto', undo: [], redo: [], puppets: new Map(), rec: null, loop: false, sharp: 2,
};
const canvas = $('#gl'), view = $('#view'); let stage, ui, gizmo, ear, orbit = { target: V(0, 1, 0), th: .5, ph: 1.18, r: 11 }, keys = new Set(), W = 1, H = 1;
export const ent = id => app.doc.ents.find(e => e.id === id), sel = () => ent(app.sel), viewOf = id => stage.views.get(id);
const kindOf = e => byId[e?.asset]?.kind, isActor = e => /human|creature|vehicle/.test(kindOf(e));

// ---- document changes ----
let last = '';
const snap = () => JSON.stringify(app.doc);
app.commit = () => { app.wake?.(); const s = snap(); if (s === last) return; app.undo.push(last); if (app.undo.length > 80) app.undo.shift(); app.redo.length = 0; last = s; app.changed(); };
app.changed = () => { stage.sync(app.doc); ear?.touch(); save(); ui.refresh(); };
const step = (a, b) => { if (!a.length) return; app.drop(); b.push(last); last = a.pop(); app.doc = JSON.parse(last); if (!ent(app.sel)) app.sel = null; app.item = null; app.t = Math.min(app.t, app.doc.dur); app.changed(); attachGizmo(); };
app.back = () => step(app.undo, app.redo); app.forward = () => step(app.redo, app.undo);
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('firsttake.now', last); } catch { } }, 400); };
app.open = async (doc, { keep, play } = {}) => { app.drop(); app.playing = false; app.t = 0; app.sel = app.item = null; app.doc = doc; const s = snap(); if (keep) { app.undo.push(last); app.redo.length = 0; } else app.undo.length = app.redo.length = 0; last = s; const p = stage.sync(doc); ui.refresh(); save(); app.frameAll(); await p; if (app.doc !== doc) return; if (stage.settle()) { last = snap(); app.changed(); } app.frameAll(); if (play) app.play(true); else ui.transport(); };
app.select = (id, item = null) => { app.wake(); app.sel = id; app.item = item; attachGizmo(); ui.refresh(); };
app.toast = m => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(app.tt); app.tt = setTimeout(() => e.classList.remove('on'), 3200); };
app.edit = (fn, id = app.sel) => { const e = ent(id); if (!e) return; fn(e); app.commit(); };
app.preview = (fn, id = app.sel) => { const e = ent(id), v = viewOf(id); if (!e || !v) return; fn(e); stage.dress(v); stage.bakeOne(v); };
app.remove = () => {
  const e = sel(), it = app.item; if (!e && !it) return; if (it?.kind === 'sound') app.doc.sounds = app.doc.sounds.filter(s => s.id !== it.id); else
  if (it?.kind === 'cut') app.doc.cuts = app.doc.cuts.filter(c => c.id !== it.id); else if (it?.kind === 'block') e.blocks = e.blocks.filter(b => b.id !== it.id);
  else if (it?.kind === 'key') { if (e.keys.length > 1) { const k = e.keys[it.i]; e.keys = k.r != null ? e.keys.filter(x => x.r !== k.r) : e.keys.filter(x => x !== k); if (!e.keys.length) e.keys = [{ ...k, r: undefined, a: undefined, t: 0 }]; e.keys[0].t = 0; } }
  else { app.doc.ents = app.doc.ents.filter(x => x !== e); app.doc.cuts = app.doc.cuts.filter(c => c.cam !== e.id); for (const o of app.doc.ents) { if (o.look === e.id) o.look = null; if (o.face === e.id) o.face = 'move'; if (o.attach?.to === e.id) delete o.attach; if (o.aim === e.id) { freezeAim(o); } if (o.ride === e.id) delete o.ride; } app.doc.sounds = app.doc.sounds?.filter(s => s.on !== e.id); app.sel = null; }
  app.item = null; app.commit(); attachGizmo();
};
const freezeAim = o => { const v = viewOf(o.id); if (v) o.keys.forEach(k => k.q ??= v.st.q.toArray()); delete o.aim; };
app.duplicate = () => { if (app.item?.kind === 'sound') { const s = app.sound(); if (s) app.addSound(s.snd, { ...s, t: Math.min(s.t + s.dur, app.doc.dur - .2) }); return; } const e = sel(); if (!e) return; const c = JSON.parse(JSON.stringify(e)); c.id = uid(); c.name += ' copy'; delete c.set; c.keys.forEach(k => { k.x += .9; k.z += .4; }); c.blocks?.forEach(b => b.id = uid()); app.doc.ents.push(c); app.sel = c.id; app.commit(); attachGizmo(); };
app.add = (asset, p) => {
  const d = byId[asset], s = ent(app.sel); let o = {};
  if (d.held && s && kindOf(s) === 'human' && !p) o.attach = { to: s.id, bone: 'RightHand', ...grip(asset) };
  p ??= clearSpot(orbit.target, d); const toCam = Math.atan2(stage.eye.position.x - p.x, stage.eye.position.z - p.z), yaw = d.kind === 'vehicle' ? Math.PI / 2 : Math.round(toCam / .26) * .26;
  const e = newEntity(app.doc, asset, { ...o, keys: [{ t: 0, x: p.x, y: d.kind === 'light' ? 3 : d.fly || Math.max(0, p.y || 0), z: p.z, yaw }] }); app.sel = e.id; app.item = null; app.commit(); attachGizmo();
  if (o.attach) app.toast(`${e.name} is in ${s.name}'s right hand`); return e;
};
const clearSpot = (c, d) => { for (let i = 0; i < 40; i++) { const a = i * 2.4, r = .55 * Math.sqrt(i) * Math.max(1, (d.l || d.h || 1) * .5), p = V(c.x + Math.sin(a) * r, 0, c.z + Math.cos(a) * r); if (![...stage.views.values()].some(v => /human|creature|vehicle|prop/.test(v.kind) && v.size?.y > .3 && v.root.position.distanceTo(p) < .9 + Math.min(1.5, (v.size.x || 0) * .3))) return p; } return c.clone().setY(0); };
app.sound = () => app.item?.kind === 'sound' ? app.doc.sounds?.find(s => s.id === app.item.id) : null;
app.addSound = (id, o = {}) => {                                  // at the playhead, coming from whoever is selected
  const s = SND[id]; if (!s) return; const { t = app.t, id: _, ...rest } = o; let at = Math.min(t, app.doc.dur - .2); if (s.loop && o.t == null) at = 0; const e = sel(), on = 'on' in o || o.at || s.loop || !e || kindOf(e) === 'camera' || kindOf(e) === 'light' ? {} : { on: e.id }, n = newSound(app.doc, id, Math.max(0, at), { ...on, ...rest }); for (const k in n) if (n[k] == null) delete n[k];
  (app.doc.sounds ??= []).push(n); app.sel = null; app.item = { kind: 'sound', id: n.id }; app.commit(); attachGizmo(); const w = n.on ? ` from ${ent(n.on).name}` : ''; app.toast(s.loop ? `${s.name} plays under the scene` : `${s.name} at ${n.t.toFixed(1)} s${w}`); return n;
};
app.shoot = type => {
  const cams = e => kindOf(e) === 'camera', s = sel(); let a = s && !cams(s) ? s : null; a ??= app.doc.ents.find(e => !e.set && isActor(e)) || app.doc.ents.find(e => !cams(e) && !e.set); if (!a) { app.toast('Put someone on the stage first'); return; }
  let b = ent(a.look); if (!b) { const p = viewOf(a.id).root.position; b = app.doc.ents.filter(e => e !== a && !e.set && isActor(e)).sort((x, y) => viewOf(x.id).root.position.distanceTo(p) - viewOf(y.id).root.position.distanceTo(p))[0]; }
  const t = +app.t.toFixed(2), next = app.doc.cuts.map(c => c.t).filter(x => x > t + .05).sort((x, y) => x - y)[0] ?? app.doc.dur, cam = makeShot(app.doc, type, a, b, t, Math.max(t + 1, next)); stage.sync(app.doc); stage.settle([cam.id]);
  app.cutTo(cam.id, t); app.toast(`${cam.name}: cuts in at ${t.toFixed(1)} s`);
};
app.cutTo = (id, t = app.t) => { const c = app.doc.cuts, had = c.find(k => Math.abs(k.t - t) < .1); if (had) had.cam = id; else c.push({ id: uid(), t: c.length ? +t.toFixed(3) : 0, cam: id }); c.sort((a, b) => a.t - b.t); app.commit(); };
app.act = clip => {                                               // perform a move from now
  const e = sel(), v = e && viewOf(e.id); if (!v?.model) return; const c = v.model.clip(clip), t = +app.t.toFixed(3); if (!c) return; const end = /^(Death|Knockdown)/.test(clip);
  const b = { id: uid(), type: 'act', clip, t, dur: Math.min(app.doc.dur - t, end ? 99 : c.loop ? Math.max(2.5, c.dur) : c.dur), ...(end ? { end: 1 } : {}) }; if (b.dur < .2) { app.toast('There is no time left at the end. Move the playhead back, or make the scene longer.'); return; }
  (e.blocks ??= []).push(b); app.item = { kind: 'block', id: b.id }; app.commit(); if (!app.playing && !app.rec) app.taste(t, Math.min(b.dur, 3));
};
app.taste = (t, d) => { app.t = t; app.playing = true; app.stopAt = Math.min(app.doc.dur, t + d); app.backTo = t; ui.transport(); };
app.play = on => { app.stopAt = null; app.backTo = null; if (on && app.t >= app.doc.dur - .02) app.t = 0; if (!on && app.rec) endTake(); app.playing = on; ui.transport(); };
app.seek = t => { app.wake(); app.t = clamp(t, 0, app.doc.dur); app.stopAt = null; };
app.setView = v => { app.view = v; document.body.dataset.view = v; layout(); attachGizmo(); ui.refresh(); };
app.setTool = t => { app.wake(); app.tool = t; attachGizmo(); ui.refresh(); };

// ---- framing ----
app.frameAll = () => {
  const b = new THREE.Box3(), cast = app.doc.ents.filter(e => !e.set && isActor(e)), near = cast.filter(e => kindOf(e) !== 'vehicle'), a = near.length ? near : cast; (a.length ? a : app.doc.ents.filter(e => kindOf(e) !== 'camera')).forEach(e => { for (const k of a.length ? [e.keys[0], e.keys[e.keys.length - 1]] : [e.keys[0]]) b.expandByPoint(V(k.x, 0, k.z)); });
  if (b.isEmpty()) b.expandByPoint(V()); const c = b.getCenter(V()), s = b.getSize(V()); orbit = { target: c.setY(1), th: .32, ph: 1.2, r: clamp(5 + Math.max(s.x * .75, s.z), 6, 26) };
};
app.focus = () => { app.wake(); const v = app.sel && viewOf(app.sel); if (!v) return app.frameAll(); const s = (v.size?.length() || 1.5) * (v.e.scale || 1); orbit.target.copy(v.root.position).add(V(0, (v.size?.y || 1) * .5 * (v.e.scale || 1), 0)); orbit.r = clamp(s * 2.1, 1.2, 60); };
const placeEye = () => { const o = orbit; o.ph = clamp(o.ph, .05, 1.56); o.r = clamp(o.r, .6, 120); stage.eye.position.set(o.target.x + Math.sin(o.th) * Math.sin(o.ph) * o.r, Math.max(.12, o.target.y + Math.cos(o.ph) * o.r), o.target.z + Math.cos(o.th) * Math.sin(o.ph) * o.r); stage.eye.lookAt(o.target); };

// ---- acting it out ----
app.drop = () => { for (const [id, p] of [...app.puppets]) finish(id, true); };
function grab(id, { place } = {}) {
  const e = ent(id), v = viewOf(id); if (!e || !v) return null; if (app.puppets.has(id)) return app.puppets.get(id); if (e.attach) { app.toast(`${e.name} is being held or carried. Let go of it in the panel to move it.`); return null; }
  const k = stage.simKind(v), s = stage.state(v, app.t); let p;
  if (kindOf(e) === 'camera') p = { cam: true, pos: v.st.pos.clone(), q: v.st.q.clone(), mm: v.st.mm };
  else if (k === 'prop' || place) p = { ...s, raw: true, w: 0, v: 0, run: 0, air: 0, land: 0, leanF: 0, leanS: 0, shuffle: 0 };
  else { p = new Puppet(k, stage.metrics(v), s); }
  if (p.sim) p.sim.onstep = (n, x, z, s) => ear?.foot(id, { n: p.steps = (p.steps || 0) + 1, x, y: p.p.y, z, v: s.v, land: s.land });
  p.id = id; p.held = true; p.target = { x: s.x ?? v.st.pos.x, z: s.z ?? v.st.pos.z }; p.y0 = s.y; p.quiet = 0;
  p.floor = v.def.fly || kindOf(e) === 'light' ? null : stage.floorFinder(id); app.puppets.set(id, p); stage.live.set(id, p);
  if (app.armed && !app.rec) startTake(id); else if (app.playing && !app.rec) app.play(false);
  return p;
}
function startTake(id) { const e = ent(id); app.rec = { id, t0: app.t, take: [], n: e.name, acc: 0 }; app.stopAt = app.backTo = null; if (app.t > app.doc.dur - .3) { app.rec = null; app.armed = false; app.toast('No time left to record. Move the playhead back first.'); ui.transport(); return; } app.playing = true; ui.transport(); }
function sampleTake() { const R = app.rec, p = app.puppets.get(R.id); if (!p) return; const k = p.cam ? { t: app.t, x: p.pos.x, y: p.pos.y, z: p.pos.z, q: p.q.toArray(), mm: p.mm } : p.raw ? { t: app.t, x: p.x, y: p.y, z: p.z, yaw: p.yaw } : { t: app.t, x: p.p.x, y: p.p.y, z: p.p.z, yaw: p.sim.s.yaw, ...(p.p.air ? { a: 1 } : {}) }; const L = R.take[R.take.length - 1]; if (!L || k.t - L.t > 1 / 31) R.take.push(k); }
function endTake() {
  const R = app.rec; if (!R) return; sampleTake(); app.rec = null; app.playing = false; app.puppets.delete(R.id); stage.live.delete(R.id); const e = ent(R.id);
  if (R.take.length > 2) { const id = uid(); if (kindOf(e) === 'camera' && e.aim) delete e.aim; if (kindOf(e) === 'camera' && e.ride) delete e.ride; e.keys = writeTake(e.keys, R.t0, R.take, id); if (e.keys[0].t > 0) e.keys.unshift({ ...e.keys[0], t: 0, r: undefined }); app.commit(); app.toast(`Take saved: ${(R.take[R.take.length - 1].t - R.t0).toFixed(1)} seconds of ${e.name}`); }
  ui.transport(); ui.refresh();
}
function finish(id, now) {
  const p = app.puppets.get(id); if (!p) return; if (app.rec?.id === id) { endTake(); return; }
  const e = ent(id), moved = p.moved; app.puppets.delete(id); stage.live.delete(id); if (!e || !moved) return;
  let v; if (p.cam) v = { x: p.pos.x, y: p.pos.y, z: p.pos.z, q: p.q.toArray(), mm: p.mm }; else if (p.raw) v = { x: p.x, y: p.y, z: p.z, yaw: p.yaw }; else { if (now && p.floor) { p.p.y = p.floor(p.p.x, p.p.z, p.p.y); } v = { x: p.p.x, y: p.p.y, z: p.p.z, yaw: p.sim.s.yaw }; if (now) { v.x = p.target.x; v.z = p.target.z; } }
  if (p.sim && app.pace !== 'auto') e.pace = app.pace;
  if (p.cam && e.ride) { const c = stage.views.get(e.ride); if (c) { const a = stage.smoothPos(c, app.t), b = stage.smoothPos(c, e.rideT ?? 0); v.x -= a.x - b.x; v.y -= a.y - b.y; v.z -= a.z - b.z; } }
  const still = kindOf(e) === 'prop' && e.keys.length === 1;              // set pieces just move
  if (still) Object.assign(e.keys[0], v); else setMark(e.keys, app.t < .05 ? 0 : +app.t.toFixed(3), v);
  app.commit();
}
function stepPuppets(dt) {
  for (const [id, p] of app.puppets) {
    if (p.cam) { if (app.rec && !p.held) { p.quiet += dt; if (p.quiet > .5) finish(id); } continue; }
    if (p.raw) { const k = 1 - Math.exp(-24 * dt), x = p.x, z = p.z; p.x += (p.target.x - p.x) * k; p.z += (p.target.z - p.z) * k; if (p.lift != null) p.y += (p.lift - p.y) * k; else if (p.floor && p.moved && !p.free) p.y = p.floor(p.x, p.z, p.y); if (p.wantYaw != null) p.yaw += wrap(p.wantYaw - p.yaw) * k; const go = Math.hypot(p.target.x - p.x, p.target.z - p.z); if (!p.held && go < .004) { p.quiet += dt; if (p.quiet > (app.rec ? .35 : 0)) { p.x = p.target.x; p.z = p.target.z; finish(id); } } continue; }
    const e = ent(id), v = viewOf(id), m = p.sim.m, max = app.pace === 'walk' ? m.walkV : app.pace === 'run' ? m.runV * 1.1 : undefined; let face = null;
    if (e.face === 'hold') face = p.faceYaw ??= p.sim.s.yaw; else if (e.face && e.face !== 'move') { const o = viewOf(e.face); if (o) face = Math.atan2(o.root.position.x - p.p.x, o.root.position.z - p.p.z); } if (p.wantYaw != null) face = p.wantYaw;
    p.acc = Math.min(.12, (p.acc || 0) + dt); while (p.acc >= 1 / 60) { p.acc -= 1 / 60; p.step(1 / 60, p.target, { max, lift: p.lift, floorAt: p.floor, face, jump: p.jump }); p.jump = false; }
    if (!p.held && !p.busy && p.lift == null) { p.quiet += dt; if (p.quiet > (app.rec ? .4 : .12)) finish(id); } else p.quiet = 0;
  }
}

// ---- things on the floor: marks, paths, handles ----
const tools = { group: new THREE.Group(), marks: [] }; const mat = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, ...o });
const T_GEO = (() => { const s = new THREE.Shape([[-.2, .07], [.2, .07], [.2, 0], [.035, 0], [.035, -.24], [-.035, -.24], [-.035, 0], [-.2, 0]].map(p => new THREE.Vector2(...p))); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(Math.PI); })();
function label(text) { const c = Object.assign(document.createElement('canvas'), { width: 128, height: 48 }), x = c.getContext('2d'); x.font = '600 32px "Barlow Semi Condensed",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 7; x.strokeStyle = '#000b'; x.strokeText(text, 64, 26); x.fillStyle = '#fff'; x.fillText(text, 64, 26); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false })); s.scale.set(.075, .028, 1); return s; }
function handles() {
  const g = tools.h = new THREE.Group(); tools.ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 64).rotateX(-Math.PI / 2), mat('#fff', { side: 2, opacity: .85 }));
  tools.nose = new THREE.Mesh(new THREE.CircleGeometry(.17, 3).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), mat('#fff')); tools.nose.position.z = 1.12; tools.noseHit = new THREE.Mesh(new THREE.SphereGeometry(.34), new THREE.MeshBasicMaterial({ visible: false })); tools.noseHit.position.z = 1.1; tools.spin = new THREE.Group(); tools.spin.add(tools.ring, tools.nose, tools.noseHit);
  tools.lift = new THREE.Group(); const a = new THREE.Mesh(new THREE.ConeGeometry(.07, .18, 16), mat('#fff')), b = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .22), mat('#fff')); a.position.y = .3; b.position.y = .12; tools.liftHit = new THREE.Mesh(new THREE.SphereGeometry(.2), new THREE.MeshBasicMaterial({ visible: false })); tools.liftHit.position.y = .24; tools.lift.add(a, b, tools.liftHit);
  tools.aim = new THREE.Mesh(new THREE.RingGeometry(.1, .15, 24).rotateX(-Math.PI / 2), mat('#fff', { opacity: .7 })); g.add(tools.spin, tools.lift, tools.aim); g.renderOrder = 20; stage.help.add(g, tools.group); g.traverse(o => { o.layers.set(HELP); o.renderOrder = 20; });
}
let pathKey = '';
function drawPaths() {
  const s = sel(), k = last.length + '|' + app.sel + '|' + app.item?.i + '|' + app.item?.kind + '|' + (app.dragMark ? performance.now() : '') + app.doc.dur + app.undo.length + app.redo.length; if (k === pathKey) return; pathKey = k;
  tools.group.traverse(o => { o.geometry && o.geometry !== T_GEO && o.geometry.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); tools.group.clear(); tools.marks = [];
  for (const e of app.doc.ents) {
    if (e.keys.length < 2 || e.attach || !viewOf(e.id)) continue; const on = e === s, v = viewOf(e.id), prof = stage.prof(v), pos = [], idx = [], p = {}, c = e.color || '#ccc', cam = kindOf(e) === 'camera'; if (cam && !on || e.ride && !on) continue;
    let px, pz, n = 0; const w = on ? .035 : .018, t1 = e.keys[e.keys.length - 1].t;
    for (let t = e.keys[0].t; t <= t1 + .05; t += .05) { pathAt(e.keys, Math.min(t, t1), prof, p); if (px != null) { const dx = p.x - px, dz = p.z - pz, L = Math.hypot(dx, dz); if (L < .06) continue; const nx = -dz / L * w, nz = dx / L * w, y = p.y + .03; pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz); if (n) idx.push(n * 2 - 2, n * 2 - 1, n * 2, n * 2 - 1, n * 2 + 1, n * 2); n++; } px = p.x; pz = p.z; }
    if (n > 1) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); tools.group.add(new THREE.Mesh(g, mat(c, { side: 2, opacity: on ? .9 : .4, depthTest: !on }))); }
    e.keys.forEach((k, i) => { const edge = k.r != null && e.keys[i - 1]?.r === k.r && e.keys[i + 1]?.r === k.r; if (edge || !on && k.r != null) return; const m = new THREE.Mesh(T_GEO, mat(on && app.item?.kind === 'key' && app.item.i === i ? '#fff' : c, { side: 2, opacity: on ? 1 : .55, depthTest: !on })); m.position.set(k.x, k.y + .035, k.z); m.rotation.y = k.yaw || 0; m.scale.setScalar(on ? 1.25 : 1); m.userData = { id: e.id, i }; tools.group.add(m); tools.marks.push(m); if (on) { const l = label(k.t.toFixed(1) + ' s'); l.position.set(k.x, k.y + .28, k.z); tools.group.add(l); } });
  }
  tools.group.traverse(o => { o.layers.set(HELP); o.renderOrder = 18; });
}
function placeHandles() {
  const e = sel(), v = e && viewOf(e.id), show = !!v && app.view === 'stage' && !e.attach && (app.tool === 'move') && !v.root.userData.hide; tools.h.visible = show; tools.group.visible = app.view === 'stage'; if (!show) return;
  const s = e.scale || 1, cam = kindOf(e) === 'camera', R = Math.max(.42, Math.min(6, Math.max(v.size.x > 2.5 || v.kind !== 'human' ? v.size.x : 0, v.size.z) * .62 * s)), y = v.root.position.y, c = e.color || '#fff';
  tools.spin.position.set(v.root.position.x, cam || kindOf(e) === 'light' ? y : Math.max(.04, y + .04), v.root.position.z); tools.spin.scale.setScalar(R); tools.spin.rotation.y = v.kind === 'camera' ? new THREE.Euler().setFromQuaternion(v.root.quaternion, 'YXZ').y : v.now?.yaw || 0; for (const m of [tools.ring, tools.nose]) m.material.color.set(c); tools.nose.scale.setScalar(clamp(.8 / R, .35, 1)); tools.nose.position.z = 1 + .16 * tools.nose.scale.x;
  const d = stage.eye.position.distanceTo(v.root.position); tools.lift.position.set(v.root.position.x, y + (cam ? .35 : v.size.y * s) + .1, v.root.position.z); tools.lift.scale.setScalar(clamp(d / 7, .6, 5));
  const p = app.puppets.get(e.id); tools.aim.visible = !!(p && !p.cam && !p.raw && p.left > .15); if (tools.aim.visible) tools.aim.position.set(p.target.x, .05, p.target.z);
}
// ---- posing ----
const joints = []; function makeJoints() { for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat('#fff', { opacity: .85 })); m.layers.set(HELP); m.renderOrder = 21; m.visible = false; stage.help.add(m); joints.push(m); } }
function placeJoints() {
  const e = sel(), v = e && viewOf(e.id), on = app.tool === 'pose' && app.view === 'stage' && v?.pup && /human|creature/.test(v.kind); let i = 0;
  if (on) { const L = v.kind === 'human' ? JOINTS : (v.jn ??= v.pup.nodes.filter(n => n.o.isBone && !/end|root|ik|pole/i.test(n.n)).slice(0, 48).map(n => n.n)); for (const n of L) { const b = v.pup.bone(n); if (!b) continue; const m = joints[i++], big = n in LIMBS; m.visible = true; b.getWorldPosition(m.position); const d = stage.eye.position.distanceTo(m.position); m.scale.setScalar(clamp(d * (big ? .0085 : .005), .012, .3)); m.material.color.set(app.bone === n ? '#fff' : e.color || '#fff'); m.userData.bone = n; } }
  for (; i < joints.length; i++) joints[i].visible = false;
}
// the pose block under the playhead, or a new one
function poseBlock(e) { let b = (e.blocks ??= []).find(b => b.type === 'pose' && app.t >= b.t && app.t <= b.t + b.dur); if (!b) { const t = Math.max(0, app.t - .4); b = { id: uid(), type: 'pose', t: +t.toFixed(3), dur: Math.min(2.4, app.doc.dur - t), rot: {} }; e.blocks.push(b); } return b; }
function keepPose(e, v, names) { // store how these bones now differ from the animation underneath
  const b = poseBlock(e); const now = names.map(n => v.pup.bone(n).quaternion.clone()), hips = names.includes('Hips') ? v.pup.bone('Hips').position.clone() : null, w = Math.max(.02, Math.min(smooth(app.t - b.t, 0, .35), smooth(b.t + b.dur - app.t, 0, .35))); const old = names.map(n => b.rot[n]), oh = b.hips; names.forEach(n => delete b.rot[n]); if (hips) delete b.hips; const lk = e.look; e.look = null; const base = { ...e }; v.pup.apply({ ...v.now, raw: 1 }, app.t, base, null); e.look = lk;
  if (w < .5) { b.t = Math.max(0, app.t - .4); b.dur = Math.max(b.dur, .9); }
  names.forEach((n, i) => { const q = v.pup.bone(n).quaternion.clone(); if (n === 'Spine') q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-v.now.leanF * (1 - v.now.run * .3), 0, 0))); b.rot[n] = q.invert().multiply(now[i]).toArray().map(x => +x.toFixed(5)); }); if (hips) b.hips = hips.sub(v.pup.bone('Hips').position).toArray(); app.item = { kind: 'block', id: b.id };
}

// ---- gizmo for free rotation and size ----
function attachGizmo() {
  if (!gizmo) return; const e = sel(), v = e && viewOf(e.id); gizmo.detach(); app.bone = app.tool === 'pose' ? app.bone : null; if (!v || app.view !== 'stage') return;
  if (app.tool === 'rotate' || app.tool === 'scale' || app.tool === 'move' && e.attach) { proxy.position.copy(v.root.position); proxy.quaternion.copy(v.root.quaternion); proxy.scale.setScalar(e.scale || 1); gizmo.setMode(app.tool === 'move' ? 'translate' : app.tool); gizmo.setSpace(app.tool === 'move' ? 'world' : 'local'); gizmo.attach(proxy); }
  else if (app.tool === 'pose' && app.bone && v.pup) { const b = v.pup.bone(app.bone); if (b) { b.getWorldPosition(proxy.position); b.getWorldQuaternion(proxy.quaternion); proxy.scale.setScalar(1); gizmo.setMode('rotate'); gizmo.setSpace('local'); gizmo.attach(proxy); } }
}
const proxy = new THREE.Object3D(); let at = [0, 0], from = at, size0 = 1;   // sizing: drag right or up to grow, left or down to shrink
function gizmoMoved() {
  const e = sel(), v = e && viewOf(e.id); if (!v || !gizmo.dragging) return;
  if (app.tool === 'pose' && app.bone) { const b = v.pup.bone(app.bone), q = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(proxy.quaternion); app.over = [[app.bone, q]]; return; }
  if (app.tool === 'scale') { const k = size0 * Math.exp((at[0] - from[0] - at[1] + from[1]) * .006); proxy.scale.setScalar(clamp(k, .05, 20)); app.preview(e => e.scale = +clamp(k, .05, 20).toFixed(3)); return; }
  if (e.attach) { const n = viewOf(e.attach.to), b = n.pup?.bone(e.attach.bone) || n.root, q = b.getWorldQuaternion(new THREE.Quaternion()).invert(); e.attach.q = q.clone().multiply(proxy.quaternion).toArray(); e.attach.p = proxy.position.clone().sub(b.getWorldPosition(V())).applyQuaternion(q).toArray(); return; }
  if (kindOf(e) === 'camera') { const q = proxy.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI)); if (e.aim) freezeAim(e); let k = e.keys.find(k => Math.abs(k.t - app.t) < .08); k ??= setMark(e.keys, e.keys.length > 1 ? app.t : 0, { x: v.st.pos.x, y: v.st.pos.y, z: v.st.pos.z, mm: v.st.mm }); k.q = q.toArray(); return; }
  const r = new THREE.Euler().setFromQuaternion(proxy.quaternion, 'YXZ'); if (v.kind === 'prop' || v.kind === 'light') e.tilt = [r.x, r.z]; const k = e.keys.length > 1 ? setMark(e.keys, app.t, { x: v.now.x, y: v.now.y, z: v.now.z }) : e.keys[0]; k.yaw = r.y; stage.bakeOne(v);
}

// ---- pointer ----
let D = null; const ptr = new Map(), xy = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2]; };
function down(e) {
  canvas.focus({ preventScroll: true }); ptr.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (gizmo.dragging || gizmo.axis && ptr.size === 1) return;
  if (ptr.size === 2) { if (D?.id && D.kind !== 'nav') release(); D = { kind: 'pinch', d: pinch() }; return; }
  const nav = { kind: 'nav', b: e.button || (e.shiftKey ? 2 : 0), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; if (app.view === 'shot') { D = { ...nav, kind: 'lens' }; return; } if (e.button) { D = nav; return; }
  const [x, y] = xy(e); stage.castRay(x, y); const R = stage.ray, hit = o => { R.layers.set(HELP); const h = R.intersectObject(o, true)[0]; R.layers.enableAll(); return h; };
  if (app.tool === 'pose') { const h = joints.filter(j => j.visible).map(j => ({ j, d: R.ray.distanceToPoint(j.position) / j.scale.x })).sort((a, b) => a.d - b.d)[0]; if (h && h.d < 2.1) { const n = h.j.userData.bone; app.bone = n; attachGizmo(); if (viewOf(app.sel).kind === 'human' && (n in LIMBS || n === 'Hips')) { gizmo.detach(); D = { kind: 'limb', bone: n, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(stage.eye.getWorldDirection(V()), h.j.position), from: h.j.position.clone() }; } return; } }
  if (tools.h.visible) {
    if (hit(tools.liftHit)) { const p = grab(app.sel); if (p) { D = { kind: 'lift', id: app.sel, p, y: e.clientY, y0: p.cam ? p.pos.y : p.raw ? p.y : p.p.y }; } return; }
    if (hit(tools.noseHit)) { const p = grab(app.sel); if (p) D = { kind: 'turn', id: app.sel, p }; return; }
  }
  const m = R.intersectObjects(tools.marks)[0] || tools.marks.map(m => ({ object: m, d: R.ray.distanceToPoint(m.position) })).filter(m => m.d < .22 && m.object.userData.id === app.sel).sort((a, b) => a.d - b.d)[0];
  const id = stage.pick();
  if (m && (m.object.userData.id === app.sel || !id) && !(id === app.sel && Math.abs(ent(id).keys[m.object.userData.i].t - app.t) < .05)) { const { id, i } = m.object.userData, k = ent(id).keys[i]; app.select(id, { kind: 'key', i }); app.play(false); app.seek(k.t); D = { kind: 'mark', id, k, y: k.y, x0: e.clientX, y0: e.clientY }; return; }
  D = { ...nav, pick: id, ray: true, alt: e.altKey };
  if (id && app.tool === 'move') { const v = viewOf(id); const start = v.root.position.clone(), f = stage.floorHit(start.y); D.kind = 'body'; D.id = id; D.off = f ? start.sub(f) : V(); D.y = v.root.position.y; }
}
const pinch = () => { const [a, b] = [...ptr.values()]; return { l: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
function move(e) {
  if (ptr.has(e.pointerId)) ptr.set(e.pointerId, [e.clientX, e.clientY]); if (!D) { if (!e.buttons) hover(e); return; }
  if (D.kind === 'pinch') { if (ptr.size < 2) return; const q = pinch(); if (app.view === 'stage') { orbit.r *= D.d.l / q.l; pan(q.x - D.d.x, q.y - D.d.y); } else lens(0, 0, (q.l - D.d.l) * .01); D.d = q; return; }
  const dx = e.clientX - D.x, dy = e.clientY - D.y, far = Math.hypot(e.clientX - D.x0, e.clientY - D.y0) > 5; if (D.kind === 'nav' || D.kind === 'lens') { D.x = e.clientX; D.y = e.clientY; }
  if (D.kind === 'nav') { if (D.b === 1 || D.b === 2) pan(dx, dy); else { orbit.th -= dx * .006; orbit.ph -= dy * .006; } if (far) D.moved = true; return; }
  if (D.kind === 'lens') { D.moved = true; if (D.b) lens(-dx, dy, 0); else lens(dx, dy, 0, true); return; }
  const [x, y] = xy(e); stage.castRay(x, y);
  if (D.kind === 'body') {
    if (!D.moved) { if (!far) return; D.moved = true; if (app.sel !== D.id) app.select(D.id); D.p = grab(D.id, { place: D.alt || e.altKey }); if (!D.p) { D = null; return; } D.p.moved = true; }
    const f = stage.floorHit(D.y); if (!f) return; f.add(D.off); if (D.p.cam) { D.p.pos.x = f.x; D.p.pos.z = f.z; } else D.p.target = { x: clamp(f.x, -120, 120), z: clamp(f.z, -120, 120) }; return;
  }
  if (D.kind === 'lift') { D.p.moved = true; const d = stage.eye.position.distanceTo(viewOf(D.id).root.position), y = Math.max(0, D.y0 + (D.y - e.clientY) * d * 2 * Math.tan(stage.eye.fov * Math.PI / 360) / H); if (D.p.cam) D.p.pos.y = y; else { D.p.lift = y; D.p.free = true; } return; }
  if (D.kind === 'turn') { const p = viewOf(D.id).root.position, f = stage.floorHit(p.y); if (!f) return; D.p.moved = true; const a = Math.atan2(f.x - p.x, f.z - p.z); if (D.p.cam) { const o = new THREE.Euler().setFromQuaternion(D.p.q, 'YXZ'); D.p.q.setFromEuler(new THREE.Euler(o.x, a + Math.PI, 0, 'YXZ')); const c = ent(D.id); if (c.aim) delete c.aim; } else { D.p.wantYaw = a; if (D.p.sim?.kind === 'wheel') { D.p.sim.s.yaw = a; D.p.p.yaw = a; } } return; }
  if (D.kind === 'mark') { const f = stage.floorHit(D.y); if (!f) return; if (D.k.r != null) { const en = ent(D.id); if (!D.moved) D.o = { x: D.k.x, z: D.k.z }; const ox = f.x - D.k.x, oz = f.z - D.k.z; for (const k of en.keys) if (k.r === D.k.r) { k.x += ox; k.z += oz; } } else { D.k.x = f.x; D.k.z = f.z; } D.moved = app.dragMark = true; stage.bakeOne(viewOf(D.id)); return; }
  if (D.kind === 'limb') { const p = R3.copy(D.from); if (!stage.ray.ray.intersectPlane(D.plane, p)) return; D.to = p.clone(); D.moved = true; }
}
const R3 = V();
function release() {
  const d = D; D = null; app.dragMark = false; if (!d) return;
  if (d.p) { d.p.held = false; if (d.p.lift != null && !(d.p.sim?.kind === 'walk')) d.p.target = d.p.raw ? { x: d.p.x, z: d.p.z } : d.p.target; if (d.p.sim?.kind === 'walk') d.p.lift = null; else if (d.p.sim) { d.p.lift = null; } if (d.p.cam && !app.rec) finish(d.id); if (!d.p.moved) { if (app.rec) { app.rec = null; app.playing = false; ui.transport(); } app.puppets.delete(d.id); stage.live.delete(d.id); } }
  if (d.kind === 'mark') { if (d.moved) app.commit(); return; }
  if (d.kind === 'limb') { if (d.moved) { const e = sel(), v = viewOf(e.id); app.commitLimb(d); app.commit(); } attachGizmo(); return; }
  if ((d.kind === 'nav' || d.kind === 'body') && !d.moved && !d.b && d.ray) { app.select(d.pick || null); if (d.pick && matchMedia('(max-width:820px)').matches) ui.tab('insp'); }
  if (d.kind === 'lens' && d.moved) { const id = lensId(); const p = app.puppets.get(id); if (p) { p.held = false; if (!app.rec) finish(id); } }
}
function hover(e) { if (app.view !== 'stage' || e.pointerType === 'touch') return; const [x, y] = xy(e); stage.castRay(x, y); const id = stage.pick(); canvas.style.cursor = id && app.tool === 'move' ? 'grab' : 'default'; app.hover = id; }
const pan = (dx, dy) => { const k = orbit.r * 2 * Math.tan(stage.eye.fov * Math.PI / 360) / H, r = V().setFromMatrixColumn(stage.eye.matrix, 0), f = V(-Math.sin(orbit.th), 0, -Math.cos(orbit.th)); orbit.target.addScaledVector(r, -dx * k).addScaledVector(orbit.ph < .9 ? f : UP, dy * k); orbit.target.y = Math.max(0, orbit.target.y); };
// Operating the camera from behind the lens
const lensId = () => (sel() && kindOf(sel()) === 'camera' ? app.sel : stage.camAt(app.t));
app.lensId = lensId;
function lens(dx, dy, dolly, look) {
  const id = lensId(), e = ent(id); if (!e) return; if (app.armed && !app.rec && app.puppets.size === 0 || !app.puppets.has(id)) { if (!grab(id)) return; } const p = app.puppets.get(id); if (!p?.cam) return; p.moved = true; p.held = true; p.quiet = 0; const z = p.mm / 35;
  if (look && !e.aim) { const o = new THREE.Euler().setFromQuaternion(p.q, 'YXZ'); o.y += dx * .0028 / z; o.x = clamp(o.x + dy * .0028 / z, -1.5, 1.5); p.q.setFromEuler(o); }
  else if (look) { const c = aimPoint(e), d = p.pos.clone().sub(c), s = new THREE.Spherical().setFromVector3(d); s.theta -= dx * .005; s.phi = clamp(s.phi - dy * .005, .08, 1.75); p.pos.copy(c).add(V().setFromSpherical(s)); if (p.pos.y < .1) p.pos.y = .1; }
  else if (dx || dy) p.pos.add(V(dx * .006 / z, dy * .006 / z, 0).applyQuaternion(p.q));
  if (dolly) { if (e.aim) { const c = aimPoint(e), d = p.pos.clone().sub(c); p.pos.copy(c).add(d.multiplyScalar(clamp(1 - dolly * .12, .5, 1.6))); } else p.pos.add(V(0, 0, -dolly * .35).applyQuaternion(p.q)); }
  if (e.aim) p.q.setFromRotationMatrix(new THREE.Matrix4().lookAt(p.pos, aimPoint(e), UP));
}
const aimPoint = e => { const v = viewOf(e.aim), c = stage.smoothPos(v, app.t); c.y += (v.size?.y || 1) * (v.e.scale || 1) * (e.aimY ?? .8); return c; };
let wheelT;
function wheel(e) { e.preventDefault(); if (app.view === 'stage') { orbit.r *= Math.exp(clamp(e.deltaY, -120, 120) * .0012); return; } lens(0, 0, -clamp(e.deltaY, -120, 120) * .008); clearTimeout(wheelT); wheelT = setTimeout(() => { const id = lensId(), p = app.puppets.get(id); if (p && !D) { p.held = false; if (!app.rec) finish(id); } }, 260); }

// ---- keyboard ----
const DRIVE = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
function keydown(e) {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range' || $('#dlg').open) return; const c = e.code, m = e.ctrlKey || e.metaKey; if (m && c === 'KeyZ') { e.preventDefault(); e.shiftKey ? app.forward() : app.back(); return; } if (m && c === 'KeyY') { e.preventDefault(); app.forward(); return; } if (m && c === 'KeyD') { e.preventDefault(); app.duplicate(); return; } if (m) return;
  if (c in DRIVE) { const canDrive = app.view === 'shot' || sel() && isActor(sel()); if (canDrive) { e.preventDefault(); keys.add(c); return; } if (c === 'ArrowLeft' || c === 'ArrowRight') { app.play(false); app.seek(app.t + (c === 'ArrowLeft' ? -1 : 1) / 24); } return; }
  if (c === 'ShiftLeft' || c === 'ShiftRight') { keys.add('shift'); return; } if (e.repeat) return; if (e.target.tagName === 'BUTTON' && (c === 'Space' || c === 'Enter')) return;
  if (c === 'Space') { e.preventDefault(); app.play(!app.playing); } else if (c === 'KeyR') { app.armed = !app.armed; ui.transport(); } else if (c === 'KeyM') app.mute(); else if (c === 'KeyC') app.setView(app.view === 'shot' ? 'stage' : 'shot'); else if (c === 'KeyF') app.focus(); else if (c === 'Delete' || c === 'Backspace') app.remove(); else if (c === 'Escape') { app.select(null); app.setTool('move'); } else if (c === 'Home') app.seek(0); else if (c === 'End') app.seek(app.doc.dur);
  else if (c === 'KeyJ') { const p = app.puppets.get(app.sel) || (sel() && isActor(sel()) && !viewOf(app.sel).def.fly ? grab(app.sel) : null); if (p?.sim) { p.jump = true; p.moved = true; p.held = p.held && !!D; } } else if (/^Digit[1-5]$/.test(c)) app.setTool(['move', 'rotate', 'scale', 'pose'][+c[5] - 1] || app.tool);
}
function drive(dt) {
  let x = 0, z = 0; for (const k of keys) if (DRIVE[k]) { x += DRIVE[k][0]; z += DRIVE[k][1]; } const on = x || z, id = app.sel, e = ent(id);
  if (app.view === 'shot') { if (!on) { if (app.camKeys) { app.camKeys = false; const c = lensId(), p = app.puppets.get(c); if (p && !D) { p.held = false; if (!app.rec) finish(c); } } return; } app.camKeys = true; const s = dt * (keys.has('shift') ? 520 : 200); lens(x * s, 0, -z * dt * (keys.has('shift') ? 9 : 4)); return; }
  if (!on) { if (app.driving) { const p = app.puppets.get(app.driving); if (p?.sim) { p.held = false; const b = p.sim.kind === 'wheel' ? 1.2 : .12; p.target = { x: p.p.x + Math.sin(p.sim.s.yaw) * b, z: p.p.z + Math.cos(p.sim.s.yaw) * b }; } app.driving = null; } return; }
  if (!e || !isActor(e) || D?.p) return; const p = app.puppets.get(id) || grab(id); if (!p?.sim) return; app.driving = id; p.held = true; p.moved = true; const a = Math.atan2(x, z) + orbit.th, m = p.sim.m, wheelK = p.sim.kind === 'wheel', v = keys.has('shift') ? m.runV : p.sim.kind === 'fly' ? 5 : m.walkV, r = wheelK ? (keys.has('shift') ? 12 : 6) : v / 3.2 + .02; p.target = { x: p.p.x + Math.sin(a) * r, z: p.p.z + Math.cos(a) * r };
  orbit.target.lerp(V(p.p.x, p.p.y + 1, p.p.z), 1 - Math.exp(-3 * dt));
}

// ---- drawing ----
function layout() { const r = view.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); stage.resize(W, H, Math.min(devicePixelRatio, app.sharp)); stage.eye.aspect = W / H; stage.eye.updateProjectionMatrix(); }
function shotRect() { const a = stage.aspect(), pad = 10, top = 56, bot = 62; let w = W - pad * 2, h = w / a; if (h > H - top - bot) { h = H - top - bot; w = h * a; } return [(W - w) / 2, bot + (H - top - bot - h) / 2, w, h]; }
app.paint = () => {
  if (W < 4 || H < 4) return; stage.focus = app.view === 'stage' ? orbit.target : stage.shot.position; stage.pose(app.t);
  if (app.over) { const v = viewOf(app.sel); if (v) for (const [n, q] of app.over) v.pup.bone(n).quaternion.copy(q); }
  if (D?.kind === 'limb' && D.to) pullLimb(viewOf(app.sel), D.bone, D.to);
  const act = stage.camAt(app.t), lid = app.view === 'shot' ? lensId() : act, r = stage.r;
  for (const v of stage.views.values()) if (v.kind === 'camera') { v.root.visible = v.e.id !== lid || app.view === 'stage'; stage.frustum(v, app.sel === v.e.id); v.body.scale.setScalar(1); }
  stage.grid.visible = app.view === 'stage' && app.doc.env.ground === 'studio';
  if (app.view === 'shot' && stage.setShot(lid)) { stage.world.follow(stage.shot.position.clone().add(stage.shot.getWorldDirection(V()).multiplyScalar(8))); const R = shotRect(), f = $('#frame'); f.style.cssText = `display:block;left:${R[0]}px;bottom:${R[1]}px;width:${R[2]}px;height:${R[3]}px`; r.setClearColor(0x0c0c0b); r.setViewport(0, 0, W, H); r.setScissor(0, 0, W, H); r.clear(); stage.draw(stage.shot, R); $('#pip').style.display = 'none'; return; }
  $('#frame').style.display = 'none'; placeEye(); drawPaths(); placeHandles(); placeJoints(); stage.world.follow(orbit.target); stage.dollhouse(orbit.target); stage.draw(stage.eye, [0, 0, W, H]); stage.whole();
  const pip = $('#pip'); if (act && stage.setShot(act) && app.pip !== false) { const w = Math.min(300, W * .36), h = w / stage.aspect(), x = W - w - 10, y = 64; pip.style.cssText = `display:block;width:${w}px;height:${h}px`; const n = ent(act)?.name || ''; if (app.pipN !== n) { app.pipN = n; $('#pip-swap').textContent = n; } stage.r.shadowMap.autoUpdate = false; stage.draw(stage.shot, [x, y, w, h]); stage.r.shadowMap.autoUpdate = true; } else pip.style.display = 'none';
};
function pullLimb(v, bone, to) { v.pup.root.updateWorldMatrix(true, true); if (bone === 'Hips') { // the feet stay where they stand, so pulling down is a crouch
    const h = v.pup.bone('Hips'), feet = v.kind === 'human' ? ['LeftFoot', 'RightFoot'].map(n => [n, v.pup.bone(n).getWorldPosition(V())]) : [], fwd = V(-1, 0, 0).applyQuaternion(v.root.quaternion); h.position.copy(h.parent.worldToLocal(to.clone())); h.updateWorldMatrix(true, true);
    for (const [n, p] of feet) solveLimb(v.pup.bone(LIMBS[n][0]), v.pup.bone(LIMBS[n][1]), v.pup.bone(n), p, fwd); return;
  } const [a, b] = LIMBS[bone]; solveLimb(v.pup.bone(a), v.pup.bone(b), v.pup.bone(bone), to); }
app.commitLimb = d => { const e = sel(), v = viewOf(e.id); stage.pose(app.t); pullLimb(v, d.bone, d.to); keepPose(e, v, d.bone === 'Hips' ? ['Hips', ...(v.kind === 'human' ? ['LeftFoot', 'RightFoot'].flatMap(n => [...LIMBS[n], n]) : [])] : [...LIMBS[d.bone], d.bone]); };
let prev = performance.now(), awake = prev, slow = 0;
app.wake = () => { awake = performance.now(); };
// Give up a little sharpness before giving up smooth motion.
function pace(dt) {
  if (dt >= .1 || !app.ready || document.hidden) return; slow = Math.max(0, slow + (dt > 1 / 34 ? dt : -dt * .5)); if (slow < 1.5) return; slow = 0;
  const now = Math.min(devicePixelRatio, app.sharp), next = [1.5, 1.25, 1, .8].find(q => q < now - .01); if (next) { app.sharp = next; layout(); }
}
function frame(now) {
  requestAnimationFrame(frame); const still = !app.playing && !app.puppets.size && !D && !keys.size && !gizmo?.dragging && now - awake > 700; if (still && now - prev < 140) return; if (!still) pace((now - prev) / 1000); const dt = Math.min(.1, (now - prev) / 1000); prev = now; if (app.busy) return;
  drive(dt);
  if (app.playing) { app.t += dt; const end = app.stopAt ?? app.doc.dur; if (app.t >= end) { if (app.rec) { app.t = app.doc.dur; endTake(); } else if (app.stopAt != null) { app.playing = false; app.t = app.backTo ?? end; app.stopAt = app.backTo = null; ui.transport(); } else if (app.loop) app.t = 0; else { app.t = app.doc.dur; app.playing = false; ui.transport(); } } }
  stepPuppets(dt); if (app.rec) sampleTake(); app.paint(); ear.frame(); ui.tick();
}

// ---- words to a scene ----
app.tell = async (text, fresh) => {
  if (!text.trim()) return; const box = $('#ask'); box.classList.add('busy'); let spec = null, how = ''; const empty = fresh || !app.doc.ents.some(e => !e.set && isActor(e)) || /^\s*(new|start over|a new|stage)\b/i.test(text);
  try {
    if (app.sample) { app.hud('Staging it…'); spec = await app.sample.json(claudePrompt(text, empty ? null : app.doc), { modelTier: 'default' }); }
  } catch (err) { how = err?.code === 'rate_limited' ? 'Claude is busy, so this was staged from keywords.' : err?.code === 'not_granted' ? '' : 'Claude did not answer, so this was staged from keywords.'; if (err?.code === 'not_granted') app.sample = null; spec = null; }
  try {
    const ai = !!spec; if (!spec || typeof spec !== 'object') spec = parseWords(text); app.drop(); const doc = ai && !empty ? applySpec(JSON.parse(snap()), spec) : applySpec(blank(), spec); app.hud(''); await app.open(doc, { keep: true, play: true }); if (how) app.toast(how); else if (!ai && !fresh) app.toast('Staged from the words it recognised. Undo brings the last scene back.');
  } catch (err) { console.error(err); app.toast('That could not be staged. Try naming who is there, where, and what they do.'); } finally { app.hud(''); box.classList.remove('busy'); }
};
app.hud = m => { app.hudMsg = m; };
app.stage = () => stage; app.orbit = () => orbit;

// ---- start ----
(async () => {
  const bar = p => { const b = $('#load i'); if (b) b.style.width = p + '%'; };
  try { stage = new Stage(canvas, 'assets/'); } catch (e) { $('#load').innerHTML = '<p>This browser could not start 3D graphics.<br>Turn on hardware acceleration, or try another browser.</p>'; throw e; }
  handles(); makeJoints(); layout(); bar(12); await loadMine().catch(() => { });
  for (const n of ['pointerdown', 'pointermove']) addEventListener(n, e => { at = [e.clientX, e.clientY]; }, true);
  gizmo = new TransformControls(stage.eye, canvas); const gh = gizmo.getHelper(); stage.scene.add(proxy, gh); gh.traverse(o => o.layers.set(HELP)); gizmo.getRaycaster().layers.set(HELP); gizmo.setSize(.8); gizmo.addEventListener('objectChange', gizmoMoved);
  gizmo.addEventListener('dragging-changed', ev => { if (ev.value) { from = at; size0 = sel()?.scale || 1; return; } if (app.over) { const e = sel(), v = viewOf(e.id), L = app.over; stage.pose(app.t); for (const [n, q] of L) v.pup.bone(n).quaternion.copy(q); keepPose(e, v, L.map(l => l[0])); app.over = null; } app.commit(); attachGizmo(); });
  ear = app.ear = new Sound(app); app.lensId = lensId; ui = buildUI(app); app.ui = ui;
  try { await loadLibrary('assets/'); } catch (e) { console.error(e); $('#load p').textContent = location.protocol === 'file:' ? 'Open this through the local server: run "npm start" in the director folder.' : 'The animation library did not load. Check the connection and reload.'; return; }
  bar(45); new ResizeObserver(() => { layout(); ui.size(); }).observe(view);
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); const up = e => { ptr.delete(e.pointerId); if (D?.kind === 'pinch') { if (!ptr.size) { D = null; const p = app.puppets.get(lensId()); if (p?.cam) { p.held = false; finish(p.id); } } return; } release(); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('contextmenu', e => e.preventDefault());
  for (const n of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input', 'click']) addEventListener(n, app.wake, { capture: true, passive: true }); addEventListener('keydown', keydown); addEventListener('keyup', e => { keys.delete(e.code); if (/Shift/.test(e.code)) keys.delete('shift'); }); addEventListener('blur', () => keys.clear());
  let doc = null, first = true; const hot = await new Promise(r => { const h = window.claude?.hot; if (!h?.ready) return r(h?.data); h.ready(r); setTimeout(r, 1500); });
  try { doc = hot?.doc || JSON.parse(localStorage.getItem('firsttake.now') || 'null'); if (doc && doc.v === 1 && Array.isArray(doc.ents)) first = false; else doc = null; } catch { }
  window.claude?.hot?.snapshot?.(() => ({ doc: app.doc, t: app.t }));
  last = JSON.stringify(doc || stageScene(SCENES[0])); let n = 0; const total = 6; stage.onload = () => bar(Math.min(96, 45 + 50 * ++n / total)); requestAnimationFrame(frame);
  await app.open(JSON.parse(last)); if (hot?.t) app.t = hot.t; bar(100); $('#load').classList.add('gone'); app.ready = true; stage.onload = () => ui.refresh();
  if (first) { app.play(true); }
  window.claude?.use?.('sample').then(s => { app.sample = s; }).catch(() => { }); window.claude?.use?.('downloads').then(d => { app.downloads = d; }).catch(() => { });
})();
