// The 3D stage: puts the document on screen at any moment in time.
import * as THREE from 'three';
import { Model, Puppetry, JOINTS, LIMBS, solveLimb, canon } from './rig.js';
import { byId } from './catalog.js';
import { World } from './world.js';
import { frameShot, SWINGS } from './staging.js';
import { bake, sampleBake, pathAt, clamp, lerp, smooth, travelTime, findKey, CH } from './motion.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const mmToFov = mm => 2 * Math.atan(12 / mm) * 180 / Math.PI;            // 24 mm tall full-frame sensor
export const HELP = 1;                                                           // layer for things only the director sees
const WALL = /^(wall|window|door|ceiling|modularstonewall|modularstonewall_top)$/;
const helpLayer = o => { o.traverse(c => c.layers.set(HELP)); return o; };

export class Stage {
  constructor(canvas, base) {
    this.base = base; this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.setScissorTest(true);
    this.scene = new THREE.Scene(); this.world = new World(this.scene, r);
    this.eye = new THREE.PerspectiveCamera(42, 1, .1, 900); this.eye.layers.enable(HELP); this.shot = new THREE.PerspectiveCamera(35, 16 / 9, .05, 900);
    this.views = new Map(); this.doc = null; this.live = new Map(); this.help = new THREE.Group(); this.scene.add(this.help); this.onload = () => {};
    const grid = this.grid = new THREE.GridHelper(40, 40, 0xffffff, 0xffffff); grid.material.transparent = true; grid.material.opacity = .09; grid.material.depthWrite = false; grid.position.y = .012; this.help.add(helpLayer(grid));
    this.ray = new THREE.Raycaster(); this.ray.layers.enable(HELP);
    this.practicals = Array.from({ length: 6 }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.3); this.scene.add(l); return l; });   // a fixed pool keeps shaders from recompiling
  }
  def(id) { return byId[id]; }
  // ---- document -> objects ----
  async sync(doc) {
    this.doc = doc; const ids = new Set(doc.ents.map(e => e.id)), jobs = [];
    for (const [id, v] of this.views) if (!ids.has(id) || doc.ents.find(e => e.id === id).asset !== v.asset) this.drop(id);
    for (const e of doc.ents) { let v = this.views.get(e.id); if (!v) { v = this.make(e); this.views.set(e.id, v); } v.e = e; if (v.job) jobs.push(v.job); this.dress(v); }
    const k = JSON.stringify(doc.env); if (k !== this.envKey) { this.envKey = k; this.world.set(doc.env); }
    this.rebake(); await Promise.all(jobs);
  }
  drop(id) { const v = this.views.get(id); if (!v) return; v.dead = true; v.root.removeFromParent(); v.help?.removeFromParent(); v.pup?.dispose(); v.root.traverse(o => { if (o.isLight) o.dispose?.(); }); this.views.delete(id); }
  make(e) {
    const def = this.def(e.asset) || { kind: 'prop', shape: 'box', h: 1, name: 'Missing' }, v = { e, asset: e.asset, def, kind: def.kind, root: new THREE.Group(), seed: 1 + (parseInt(e.id.slice(1), 36) % 97) / 9.7 };
    v.root.userData.id = e.id; this.scene.add(v.root);
    if (def.kind === 'camera') this.makeCamera(v); else if (def.kind === 'light') this.makeLight(v); else if (def.shape) { v.body = shape(def); v.root.add(v.body); this.measure(v); }
    else {
      const ph = new THREE.Mesh(new THREE.CapsuleGeometry(.22, 1.1, 4, 12), new THREE.MeshBasicMaterial({ color: e.color || '#999', transparent: true, opacity: .35 })); ph.position.y = .8; v.root.add(helpLayer(ph)); v.size = V(.6, 1.7, .6);
      v.job = Model.load(def, this.base).then(m => {
        v.job = null; if (v.dead) return; ph.removeFromParent(); v.model = m; v.kind = def.kind; v.pup = new Puppetry(m, v.seed); v.body = v.pup.root; v.root.add(v.body); this.measure(v); this.dress(v); this.bakeOne(v); this.onload(v);
      }).catch(err => { v.job = null; console.error('Could not load', def.name, err); v.error = true; ph.material.color.set('#c33'); });
    }
    return v;
  }
  measure(v) { if (v.model) { v.size = v.model.size.clone(); v.box = v.model.box.clone(); } else { v.root.updateMatrixWorld(true); const inv = v.root.matrixWorld.clone().invert(); v.box = new THREE.Box3().setFromObject(v.body).applyMatrix4(inv); v.size = v.box.getSize(V()); } }
  dress(v) {                                                                       // colour, size, lamp settings
    const e = v.e; if (v.body) v.body.scale.setScalar(e.scale || 1);
    if (v.pup) for (const m of v.pup.mats) { if (m.userData.base) m.color.copy(m.userData.base); if (e.tint && !v.model.human && !/Window|Black|Wheel|Grey|Glass/i.test(m.name)) m.color.lerp(new THREE.Color(e.tint), .85); if (m.userData.lamp) m.emissiveIntensity = m.userData.lamp * (.15 + 2.2 * (e.lamp === false ? 0 : this.world.lamp ?? 0)); }
    if (v.def.shape && v.body) v.body.traverse(o => { if (o.isMesh && o.userData.paint) { o.material.color.set(e.tint || o.userData.paint); } });
    if (v.light) { const l = v.light, L = e.light || {}; l.color.set(L.color || '#ffffff'); l.intensity = (L.power ?? 1) * v.lightK * (L.on === false ? 0 : 1); if (l.isSpotLight) { l.angle = (L.cone ?? 32) * Math.PI / 180 / 1; } v.bulb.material.color.set(L.color || '#fff'); }
  }
  makeCamera(v) {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: v.e.color || '#ddd' }), k = new THREE.MeshBasicMaterial({ color: '#1b1b1a' });
    const b = new THREE.Mesh(new THREE.BoxGeometry(.22, .24, .42), k), l = new THREE.Mesh(new THREE.CylinderGeometry(.11, .07, .2, 16).rotateX(Math.PI / 2), m); l.position.z = .3; b.position.z = 0;
    const r1 = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .06, 20).rotateZ(Math.PI / 2), m), r2 = r1.clone(); r1.position.set(0, .23, .1); r2.position.set(0, .23, -.13);
    v.frustum = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: v.e.color || '#ddd', transparent: true, opacity: .75 }));
    g.add(b, l, r1, r2, v.frustum); v.body = g; v.root.add(helpLayer(g)); v.size = V(.5, .5, .7); v.box = new THREE.Box3(V(-.25, -.2, -.3), V(.25, .4, .45)); v.st = { pos: V(), q: new THREE.Quaternion(), mm: 35 };
  }
  makeLight(v) {
    const t = v.def.light; v.lightK = t === 'point' ? 30 : t === 'soft' ? 160 : 220;
    const l = v.light = t === 'point' ? new THREE.PointLight('#fff', 30, 0, 2) : new THREE.SpotLight('#fff', 100, 0, .6, t === 'soft' ? 1 : .45, 2); if (l.isSpotLight) { l.castShadow = t === 'spot'; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0006; l.shadow.radius = 3; l.target.position.set(0, 0, 1); v.root.add(l.target); } v.root.add(l);
    v.bulb = new THREE.Mesh(t === 'point' ? new THREE.SphereGeometry(.13, 16, 12) : new THREE.CylinderGeometry(.22, .12, .3, 20, 1).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff' })); v.body = helpLayer(v.bulb); v.root.add(v.bulb); v.size = V(.45, .45, .45); v.box = new THREE.Box3(V(-.25, -.25, -.25), V(.25, .25, .25));
  }
  // ---- movement ----
  prof(v) {
    const e = v.e; if (v.kind === 'human' || v.kind === 'creature') { const m = this.metrics(v), fly = v.def.fly; return { nat: (e.pace === 'run' ? m.runV * .85 : m.walkV * (fly ? 1.4 : 1)), hop: !fly }; }
    if (v.kind === 'vehicle') return { nat: v.def.fly ? 12 : 8 }; return { nat: 0 };
  }
  metrics(v) { const m = this.metrics1(v), k = v.e.scale || 1; if (k === 1 || v.kind === 'vehicle') return m; return { ...m, walkV: m.walkV * k, runV: m.runV * k, walkS: m.walkS * k, runS: m.runS * k, scale: k }; }
  metrics1(v) { return v.model && (v.kind === 'human' || v.kind === 'creature') ? v.model.style(v.e.style).metrics : { walkV: 1.35, runV: 4, walkS: 1.4, runS: 2.8, turn: v.def.fly ? 3 : 9, wheelbase: (v.size?.z || 4) * .6 }; }
  simKind(v) { return v.def.fly ? 'fly' : v.kind === 'vehicle' ? 'wheel' : v.kind === 'human' || v.kind === 'creature' ? 'walk' : 'prop'; }
  bakeOne(v) {
    this.rev = (this.rev || 0) + 1;                                                // sound listens for this
    if (v.kind === 'camera' || v.kind === 'light' || v.kind === 'prop') { v.bake = null; return; }
    const e = v.e, k = e.keys, prof = this.prof(v); let faceAt = null;
    if (e.face && e.face !== 'move') { const o = this.doc.ents.find(x => x.id === e.face); if (e.face === 'hold') faceAt = t => { const i = findKey(k, t); return k[i].yaw ?? k[0].yaw ?? 0; }; else if (o) { const p = {}, op = this.prof(this.views.get(o.id) || v); faceAt = (t, x, z) => { pathAt(o.keys, t, op, p); const a = p.x - x, b = p.z - z; return a * a + b * b > .02 ? Math.atan2(a, b) : null; }; } }
    v.bake = bake(k, this.doc.dur, { kind: this.simKind(v), metrics: this.metrics(v), prof, faceAt });
  }
  rebake() { for (const v of this.views.values()) this.bakeOne(v); }
  // body state at time t, or the live one if the actor is in hand
  state(v, t) {
    const L = this.live.get(v.e.id); if (L) return L.sim ? L.sim.s : L;
    if (v.bake) return v.s = sampleBake(v.bake, t, v.s || {});
    const s = v.s ||= Object.fromEntries(CH.map(c => [c, 0])), p = pathAt(v.e.keys, t, this.prof(v), v.p ||= {}); s.x = p.x; s.y = p.y; s.z = p.z; const k = v.e.keys, a = k[p.i], b = k[p.i + 1];
    s.yaw = p.yaw ?? (b ? (a.yaw || 0) + Math.atan2(Math.sin((b.yaw || 0) - (a.yaw || 0)), Math.cos((b.yaw || 0) - (a.yaw || 0))) * p.u : a.yaw || 0); return s;
  }
  // Put everything where it is at time t
  pose(t) {
    this.t = t; const D = this.doc; if (!D) return; const late = [];
    for (const v of this.views.values()) { if (v.kind === 'camera') continue; const s = v.now = this.state(v, t); if (v.e.attach && this.views.has(v.e.attach.to)) { late.push(v); continue; } this.place(v, s); }
    for (const v of this.views.values()) if (v.pup && !v.e.attach) this.animate(v, t);
    for (const v of late) { this.hang(v); if (v.pup) this.animate(v, t); }
    for (const v of late) if (this.views.get(v.e.attach.to).e.attach) this.hang(v);
    for (const v of this.views.values()) if (v.kind === 'camera') this.aimCamera(v, t);
    this.lamps(t);
  }
  place(v, s) {
    const r = v.root, e = v.e; r.position.set(s.x, s.y, s.z);
    if (v.kind === 'vehicle') r.rotation.set(v.def.fly ? clamp(-s.vy * .09, -.5, .5) : -s.leanF * .16, s.yaw, v.def.fly ? s.leanS * 1.6 : -s.leanS * .22, 'YXZ');
    else if (v.def.fly) r.rotation.set(clamp(-s.vy * .12, -.6, .6) + s.leanF * .5, s.yaw, s.leanS * 1.4, 'YXZ');
    else if (v.kind === 'human' || v.kind === 'creature') r.rotation.set(0, s.yaw, s.leanS * (v.kind === 'human' ? .6 : .35), 'YXZ');
    else { const w = e.tilt || [0, 0]; r.rotation.set(w[0], s.yaw, w[1], 'YXZ'); }
    if (v.def.fly && !e.keys.some(k => k.a) && !this.live.has(e.id)) r.position.y += Math.sin(this.t * 1.7 + v.seed * 3) * .05 * Math.min(2, v.size?.y || 1);
  }
  hang(v) {
    const a = v.e.attach, p = this.views.get(a.to), n = a.bone && p.pup?.bone(a.bone) || p.root; n.updateWorldMatrix(true, false); const q = n.getWorldQuaternion(new THREE.Quaternion()), o = n.getWorldPosition(V());
    v.root.position.fromArray(a.p).applyQuaternion(q).add(o); v.root.quaternion.fromArray(a.q).premultiply(q);
  }
  animate(v, t) {
    const e = v.e, lk = e.look && this.views.get(e.look); let p = null; if (lk && lk !== v) p = this.headOf(lk);
    const s = e.attach ? { ...v.now, w: 0, v: 0, run: 0, air: 0, land: 0, leanF: 0, leanS: 0, shuffle: 0, raw: 1 } : v.now;
    v.pup.apply(s, t, v.livePose ? { ...e, blocks: [...(e.blocks || []).filter(b => b.id !== v.livePose.id), v.livePose] } : e, p);
  }
  headOf(v) { if (v.kind === 'camera') return v.st.pos.clone(); const h = v.pup?.human && v.pup.bone('Head'); if (h && v.posed) return h.getWorldPosition(V()).add(V(0, .08, 0)); return V(0, (v.size?.y || 1) * (v.e.scale || 1) * (v.kind === 'human' ? .92 : .75), 0).add(v.root.position); }
  chestOf(v, k = .78) { const y = (v.size?.y || 1) * (v.e.scale || 1); return V(0, y * (v.kind === 'human' ? k : .55), 0).add(v.root.position); }
  aimCamera(v, t) {
    const L = this.live.get(v.e.id), st = v.st;
    if (L) { st.pos.copy(L.pos); st.q.copy(L.q); st.mm = L.mm; }
    else {
      const e = v.e, k = e.keys, i = findKey(k, t), a = k[i], b = k[i + 1], p = pathAt(k, t, { nat: 0 }, v.p ||= {}), u = b ? p.u : 0; st.pos.set(p.x, p.y, p.z);
      if (e.ride && this.views.has(e.ride)) { const r = this.views.get(e.ride), o = this.smoothPos(r, t), o0 = this.smoothPos(r, e.rideT ?? 0); st.pos.add(o.sub(o0)); }
      const tgt = e.aim && this.views.get(e.aim);
      if (tgt) { const c = this.smoothPos(tgt, t); c.y += (tgt.size?.y || 1) * (tgt.e.scale || 1) * (e.aimY ?? .8); st.q.setFromRotationMatrix(new THREE.Matrix4().lookAt(st.pos, c, UP)); }
      else { st.q.fromArray(a.q || [0, 0, 0, 1]); if (b?.q) st.q.slerp(new THREE.Quaternion().fromArray(b.q), u); }
      st.mm = lerp(a.mm || 35, b?.mm || a.mm || 35, b ? u : 0);
      if (e.shake) { const n = (f, o) => (Math.sin(t * f + o) + Math.sin(t * f * 2.17 + o * 1.7) * .5 + Math.sin(t * f * .43 + o * 3.1)) * .4, K = e.shake; st.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(n(3.1, 1) * .012 * K, n(2.6, 4) * .012 * K, n(1.9, 7) * .008 * K))); st.pos.add(V(n(2.2, 9), n(2.9, 5), n(1.7, 2)).multiplyScalar(.018 * K)); }
    }
    v.root.position.copy(st.pos); v.root.quaternion.copy(st.q).multiply(FLIP);
  }
  // a target's position without its footfalls, so the camera floats instead of jerking
  smoothPos(v, t) { const p = V(); if (this.live.has(v.e.id) || v.e.attach || !v.bake) return v.root.position.clone(); const N = 7, s = {}; for (let i = 0; i < N; i++) { sampleBake(v.bake, t + (i - 3) * .07, s); p.x += s.x / N; p.y += s.y / N; p.z += s.z / N; } return p; }
  lamps(t) {
    const k = this.world.lamp ?? 0, on = []; for (const v of this.views.values()) if (v.def.glow && v.box && v.e.lamp !== false && !v.dead) on.push(v);
    const c = this.focus || V(); on.sort((a, b) => a.root.position.distanceToSquared(c) - b.root.position.distanceToSquared(c));
    this.practicals.forEach((l, i) => { const v = on[i]; if (!v) { l.intensity = 0; return; } const g = v.def.glow, f = g.flicker ? .85 + .15 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.3 + i) + .08 * Math.sin(t * 29 + i) : 1; l.color.set(g.color); l.distance = g.dist * (v.e.scale || 1); const p = V((v.box.min.x + v.box.max.x) / 2, lerp(v.box.min.y, v.box.max.y, g.y) - (v.def.group === 'Objects' && v.size.y > 3 ? .5 : 0), (v.box.min.z + v.box.max.z) / 2).multiplyScalar(v.e.scale || 1); if (v.size.y > 3) p.z += .4; if (g.flicker) p.y += .22 * (v.def.held ? 1 : .8); v.root.updateMatrixWorld(); l.position.copy(p.applyMatrix4(v.root.matrixWorld)); l.intensity = g.int * .4 * f * (g.flicker ? Math.max(.35, k) : k); });
  }
  camAt(t) { const c = this.doc?.cuts, cams = this.doc?.ents.filter(e => this.def(e.asset)?.kind === 'camera') || []; let id = cams[0]?.id; if (c) for (const k of c) if (k.t <= t + 1e-4 && cams.some(e => e.id === k.cam)) id = k.cam; else if (k.t > t) break; return id; }
  aspect() { const [a, b] = (this.doc?.aspect || '16:9').split(':').map(Number); return a / b; }
  setShot(id) { const v = this.views.get(id); if (!v) return false; const c = this.shot; c.position.copy(v.st.pos); c.quaternion.copy(v.st.q); c.fov = mmToFov(v.st.mm); c.aspect = this.aspect(); c.updateProjectionMatrix(); return true; }
  frustum(v, on) { v.frustum.visible = on; if (!on) return; const h = Math.tan(mmToFov(v.st.mm) * Math.PI / 360) * 2.2, w = h * this.aspect(), P = [[-w, h], [w, h], [w, -h], [-w, -h]].map(([x, y]) => V(x, y, 2.2)), o = V(), a = []; P.forEach((p, i) => a.push(o, p, p, P[(i + 1) % 4])); v.frustum.geometry.setFromPoints(a); }

  // ---- finding the best side to film from ----
  where(e, t) { const v = this.views.get(e.id), s = v.bake ? sampleBake(v.bake, t, {}) : this.state(v, t), z = v.kind === 'creature' ? v.size.z * (e.scale || 1) : 0; return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, r: Math.max(0, z / 2 - .35) }; }
  settle(ids) {
    const todo = this.doc.ents.filter(e => e.recipe && (!ids || ids.includes(e.id))), t0 = this.t; if (!todo.length) return false; const find = id => this.doc.ents.find(e => e.id === id), W = (e, t) => this.where(e, t);
    for (const cam of todo) {
      const [type, ai, bi, s, f] = cam.recipe, a = find(ai), b = find(bi); delete cam.recipe; if (!a) continue; let best = null;
      const clean = { ...cam }; for (const k of ['aim', 'aimY', 'ride', 'rideT', 'shake']) delete clean[k];
      const times = [.05, .25, .45, .65, .85, .98].map(u => s + (Math.min(f, this.doc.dur) - s) * u), who = type === 'wide' || type === 'two' ? this.doc.ents.filter(e => !e.set && !e.attach && /human|creature|vehicle/.test(this.def(e.asset)?.kind) && (type === 'wide' ? 1 : e === a || e === b)) : [a];
      const list = [1, .72, .5].flatMap(k => (SWINGS[type] || SWINGS.default).map(deg => ({ deg, e: { ...clean, ...frameShot(this.doc, type, a, b, s, f, W, deg, k) }, bad: Math.abs(deg) * .0022 + (1 - k) * .5 }))), v = this.views.get(cam.id), was = v.e;
      for (const t of times) { this.pose(t); this.scene.updateMatrixWorld(true); for (const c of list) { v.e = c.e; this.aimCamera(v, t); c.bad += this.blocked(v.st, who, b) / times.length; } } v.e = was;
      for (const c of list) if (!best || c.bad < best.bad - .01) best = c;
      for (const k in cam) delete cam[k]; Object.assign(cam, best.e);
    }
    this.pose(t0 ?? 0); return true;
  }
  // 0 when the camera sees everyone, rising with whatever is in the way
  blocked(st, who, friend) {
    const R = this.sight ??= new THREE.Raycaster(), o = st.pos, look = V(0, 0, -1).applyQuaternion(st.q), pts = []; let bad = Math.max(0, look.z) * .45;
    for (const e of who) { const v = this.views.get(e.id), y = (v.size?.y || 1) * (e.scale || 1); for (const k of [.88, .5]) { const p = V(0, y * k, 0).add(v.root.position); p.id = e.id; pts.push(p); } }
    const seen = pts.filter(p => p.clone().sub(o).normalize().dot(look) > .55), use = seen.length ? seen : pts;
    for (const v of this.views.values()) {
      if (v.kind === 'camera' || v.kind === 'light' || !v.box || v.e.attach || v.size.y < .25 && !v.def.held) continue; const s = v.e.scale || 1, b = v.box.clone(); b.min.multiplyScalar(s); b.max.multiplyScalar(s); const big = v.kind === 'prop' && v.size.length() * s > 2.2, inv = v.root.matrixWorld.clone().invert(), lo = o.clone().applyMatrix4(inv);
      if (friend?.id !== v.e.id && !(who.length === 1 && who[0] === v.e) && b.clone().expandByScalar(big ? .12 : .3).containsPoint(lo)) { if (!big || v.def.shape || this.close(v, o)) bad += 1.2; }
      for (const p of use) { if (p.id === v.e.id) continue; const d = p.clone().sub(o), L = d.length(); d.normalize(); const r = new THREE.Ray(lo, d.clone().transformDirection(inv)), hit = r.intersectBox(b, V()); if (!hit || hit.distanceTo(lo) > L - .25) continue; if (big && !WALL.test(v.asset)) { R.set(o, d); R.far = L - .25; if (!R.intersectObject(v.body, true).length) continue; } bad += (friend?.id === v.e.id ? .3 : 1) / use.length * (/grass/.test(v.asset) ? .3 : 1); }
    }
    return bad;
  }
  close(v, o) { const R = this.sight; for (const d of [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)]) { R.set(o, d); R.far = .5; if (R.intersectObject(v.body, true).length) return true; } return false; }
  // walls between the director and the stage step aside, like a doll's house
  dollhouse(target) {
    const e = this.eye.position; for (const v of this.views.values()) { v.away = false; if (!v.body || !v.e.set || !WALL.test(v.asset)) continue; if (v.asset === 'ceiling') { v.away = true; v.body.visible = false; continue; } const n = v.def.shape ? V(0, 0, 1) : V(1, 0, 0); n.applyQuaternion(v.root.quaternion); const a = e.clone().sub(v.root.position).dot(n), b = target.clone().sub(v.root.position).dot(n); v.away = a * b < 0 && Math.abs(a) > .3; v.body.visible = !v.away; }
  }
  whole() { for (const v of this.views.values()) if (v.body) v.body.visible = true; }

  // ---- finding things ----
  castRay(x, y, cam = this.eye) { this.ray.setFromCamera({ x, y }, cam); return this.ray; }
  pick() {
    const R = this.ray.ray, hits = []; let best = null; const put = (id, d) => { if (!best || d < best.d) best = { id, d }; };
    for (const v of this.views.values()) {
      if (v.away) continue; if (v.pup && (v.kind === 'human')) { let d = Infinity; for (const j of JOINTS) { const b = v.pup.bone(j); if (!b) continue; const p = b.getWorldPosition(V()); if (R.distanceSqToPoint(p) < (.17 * (v.e.scale || 1)) ** 2) d = Math.min(d, R.origin.distanceTo(p) - .1); } if (d < Infinity) put(v.e.id, d); }
      else if (v.box) { const inv = v.root.matrixWorld.clone().invert(), r = R.clone().applyMatrix4(inv), b = v.box.clone(), s = v.e.scale || 1; b.min.multiplyScalar(s); b.max.multiplyScalar(s); if (v.size.y * s < .3) b.expandByScalar(.06); const h = r.intersectBox(b, V()); if (!h) continue; const w = h.applyMatrix4(v.root.matrixWorld), d = w.distanceTo(R.origin); if (v.kind === 'prop' && v.size.length() * s > 3) { hits.length = 0; this.ray.intersectObject(v.body, true, hits); if (hits[0]) put(v.e.id, hits[0].distance); } else if (!b.containsPoint(r.origin)) put(v.e.id, d); }
    }
    return best?.id || null;
  }
  floorHit(y = 0) { const p = this.ray.ray.intersectPlane(new THREE.Plane(UP, -y), V()); return p && p.distanceTo(this.ray.ray.origin) < 150 ? p : null; }
  // height of whatever is under foot, up to a step above the present height
  floorFinder(self) {
    const L = []; for (const v of this.views.values()) if (v.e.id !== self && !v.e.attach && v.box && !v.def.held && (v.kind === 'vehicle' || v.kind === 'prop' && v.def.group !== 'Nature' || /rock|log/.test(v.asset))) { v.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(v.body); if (b.max.y < 6) L.push({ v, b }); }
    const rc = new THREE.Raycaster(), d = V(0, -1, 0);
    return (x, z, y) => { let f = 0; for (const { v, b } of L) { if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z || b.min.y > y + .45) continue; rc.set(V(x, y + .45, z), d); const h = rc.intersectObject(v.body, true)[0]; if (h) f = Math.max(f, h.point.y); } return f; };
  }
  // ---- drawing ----
  resize(w, h, pr) { this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.w = w; this.h = h; }
  // rect: [x, y from bottom, w, h] in css pixels
  draw(cam, [x, y, w, h]) { this.r.setViewport(x, y, w, h); this.r.setScissor(x, y, w, h); this.r.render(this.scene, cam); }
}
const FLIP = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);

// ---- simple building blocks ----
function shape(d) {
  const g = new THREE.Group(), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .75, ...o });
  const add = (geo, c, x = 0, y = 0, z = 0, o) => { const { fixed, ...mo } = o || {}, m = new THREE.Mesh(geo, M(c, mo)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.paint = fixed ? null : c; g.add(m); return m; }, B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  switch (d.shape) {
    case 'ball': add(new THREE.SphereGeometry(.25, 32, 20), '#b5452f', 0, .25); break;
    case 'cylinder': add(new THREE.CylinderGeometry(.25, .25, 2, 32), '#a9a59b', 0, 1); break;
    case 'wall': add(B(4, 3, .15), '#b9b2a3', 0, 1.5); break;
    case 'ramp': { const s = new THREE.Shape([[0, 0], [2.4, 0], [2.4, 1]].map(p => new THREE.Vector2(...p))), m = add(new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }).translate(-1.2, 0, -.8).rotateY(-Math.PI / 2), '#8f8b80'); break; }
    case 'steps': for (let i = 0; i < 4; i++) add(B(1.8, .2 * (4 - i), .32), '#8f8b80', 0, .1 * (4 - i), -.48 + .32 * i); break;
    case 'platform': add(B(3, .4, 3), '#6f675a', 0, .2); break;
    case 'door': add(B(.12, 2.2, .16), '#5b4632', -.5, 1.1); add(B(.12, 2.2, .16), '#5b4632', .5, 1.1); add(B(1.12, .12, .16), '#5b4632', 0, 2.16); add(B(.88, 2.08, .06), '#7a5a3c', 0, 1.05); add(new THREE.SphereGeometry(.035, 12, 8), '#c8a553', .34, 1, .06, { metalness: .6, roughness: .3, fixed: 1 }); break;
    case 'window': add(B(4, 1, .15), '#b9b2a3', 0, .5); add(B(4, .6, .15), '#b9b2a3', 0, 2.7); add(B(1.2, 1.4, .15), '#b9b2a3', -1.4, 1.7); add(B(1.2, 1.4, .15), '#b9b2a3', 1.4, 1.7); add(B(1.6, .06, .08), '#e9e6de', 0, 1.7, 0, { fixed: 1 }); add(B(.06, 1.4, .08), '#e9e6de', 0, 1.7, 0, { fixed: 1 }); break;
    case 'screen': add(B(6, 4, .08), '#2fae3a', 0, 2, 0, { roughness: 1 }); break;
    case 'road': { add(B(80, .02, 7), '#303134', 0, .01, 0, { roughness: d.wet ? .3 : .7 }); for (const z of [-5.25, 5.25]) add(B(80, .12, 3.5), '#77756f', 0, .06, z); for (let x = -38; x < 40; x += 4) add(B(1.8, .004, .13), '#d8d3c4', x, .023, 0, { fixed: 1 }); break; }
    case 'floor': add(B(9, .02, 7), '#6d4a30', 0, .01, 0, { roughness: .45 }); break;
    case 'ceiling': add(B(9.15, .1, 7.15), '#cfc8b8', 0, .05).castShadow = false; break;
    case 'mark': for (const a of [0, Math.PI / 2]) add(B(.5, .006, .05).rotateY(a), '#e8432d', 0, .004); break;
    default: add(B(1, 1, 1), '#8f8b80', 0, .5);
  }
  return g;
}
