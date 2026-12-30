// Models, skeletons, moves. Every person shares one library of moves, fitted to their own bones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { byId, STYLES, LOOPS, FULLBODY, MOODS } from './catalog.js';
import { clamp, lerp, smooth, wrap } from './motion.js';

const loader = new GLTFLoader().register(p => (p.textureLoader = new THREE.TextureLoader(p.options.manager), { name: 'plain-images' })).setMeshoptDecoder(MeshoptDecoder), V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
// a hosted copy may carry its models packed inside scripts (see tools/build-page.mjs)
const open = async (base, file) => globalThis.PACK ? loader.parseAsync(await globalThis.PACK(file), '') : loader.loadAsync(base + file);
const FPS = 30, UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const LEG = ['Left', 'Right'].map(s => ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map(b => s + b));
const LOWER = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase))$/;

// Bone names from other tools, mapped to the ones used here (Mixamo's).
const UE = { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head' };
for (const [s, S] of [['l', 'Left'], ['r', 'Right']]) {
  Object.assign(UE, { [`clavicle_${s}`]: S + 'Shoulder', [`upperarm_${s}`]: S + 'Arm', [`lowerarm_${s}`]: S + 'ForeArm', [`hand_${s}`]: S + 'Hand', [`thigh_${s}`]: S + 'UpLeg', [`calf_${s}`]: S + 'Leg', [`foot_${s}`]: S + 'Foot', [`ball_${s}`]: S + 'ToeBase' });
  for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const n of [1, 2, 3]) UE[`${f.toLowerCase()}_0${n}_${s}`] = `${S}Hand${f}${n}`;
}
export const canon = n => UE[n.toLowerCase()] || n.replace(/^mixamorig\d*:?_?/i, '').replace(/^.*[:|]/, '');

let library = null;                        // the shared moves: {rest world rotations, hip height, clips by name}
export async function loadLibrary(base) {
  const g = await open(base, 'people/clips.glb'); g.scene.updateMatrixWorld(true);
  const bones = []; g.scene.traverse(o => bones.push(o));
  const rest = new Map(bones.map(b => [b.name, { q: b.getWorldQuaternion(Q()), p: b.getWorldPosition(V()), lq: b.quaternion.clone(), parent: b.parent?.name }]));
  library = { rest, order: bones.map(b => b.name).filter(n => rest.has(n)), clips: new Map(g.animations.map(a => [a.name, a])), hip: rest.get('Hips').p, src: new Map() };
  return library;
}
export const moveNames = () => [...library.clips.keys()];

function resampleTracks(clip) {
  const n = Math.max(2, Math.round(clip.duration * FPS) + 1), tr = {};
  for (const t of clip.tracks) {
    const d = t.name.lastIndexOf('.'), node = t.name.slice(0, d), prop = t.name.slice(d + 1);
    if (!/^(quaternion|position|scale)$/.test(prop)) continue;
    const w = prop === 'quaternion' ? 4 : 3, out = new Float32Array(n * w), it = t.createInterpolant();
    for (let i = 0; i < n; i++) { const r = it.evaluate(Math.min(clip.duration, i / FPS)); for (let k = 0; k < w; k++) out[i * w + k] = r[k]; }
    (tr[node] ??= {})[prop] = out;
  }
  // some files hold a frozen pose before or after the real move: cut it off
  const all = Object.values(tr).flatMap(o => Object.entries(o).map(([k, a]) => [a, k === 'quaternion' ? 4 : 3])), same = (i, j) => all.every(([a, w]) => { for (let k = 0; k < w; k++) if (Math.abs(a[i * w + k] - a[j * w + k]) > 2e-4) return false; return true; });
  let i0 = 0, i1 = n - 1; while (i1 > 1 && same(i1 - 1, n - 1)) i1--; while (i0 < i1 - 1 && same(i0 + 1, 0)) i0++;
  if (i1 - i0 < 2 || i0 + n - 1 - i1 < 3) return { dur: clip.duration, n, tr };
  for (const o of Object.values(tr)) for (const k in o) { const w = k === 'quaternion' ? 4 : 3; o[k] = o[k].slice(i0 * w, (i1 + 1) * w); }
  return { dur: (i1 - i0) / FPS, n: i1 - i0 + 1, tr };
}

// ---- a loaded model, shared by every copy of it on the stage ---------------
export class Model {
  static cache = new Map();
  static load(def, base) {
    let p = Model.cache.get(def.id);
    if (!p) { p = (def.data ? loader.parseAsync(def.data, '') : open(base, def.file)).then(g => new Model(def, g)); Model.cache.set(def.id, p); p.catch(() => Model.cache.delete(def.id)); }
    return p;
  }
  constructor(def, gltf) {
    this.def = def; this.scene = gltf.scene; this.anims = gltf.animations; this.clips = new Map(); this.styles = {};
    this.wrap = new THREE.Group(); this.wrap.add(this.scene); if (def.yaw) this.scene.rotation.y += def.yaw;
    this.scene.traverse(o => {
      if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = !o.isSkinnedMesh;
      for (const m of [o.material].flat()) this.fixMaterial(m, o);
    });
    this.names = new Map(); this.scene.traverse(o => { if (o === this.scene) return; const c = canon(o.name); if (!this.names.has(c)) this.names.set(c, o); });
    const human = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightLeg', 'LeftFoot'].every(b => this.names.has(b));
    if (def.auto) def.kind = human ? 'human' : this.anims.length ? 'creature' : 'prop';
    this.human = def.kind === 'human';
    this.fit();
  }
  fixMaterial(m) {
    const d = this.def; if (m.userData.ok) return; m.userData.ok = 1;
    if (this.human ?? d.kind === 'human') {
      if (/Skin details|Eyebrows|Eyelashes/.test(m.name)) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; }
      if (/Hair/.test(m.name)) { m.alphaTest = .35; m.side = THREE.DoubleSide; }
      if (/Eyes/.test(m.name)) m.roughness = .15; else if (m.roughness < .45) m.roughness = .5;
      m.metalness = Math.min(m.metalness, .1);
    } else {
      if (m.metalness > .6) m.metalness = .3; m.roughness = Math.max(m.roughness, /Window|Glass/i.test(m.name) ? .12 : .55);
      if (d.tint && !d.auto) m.color.multiply(new THREE.Color(d.tint));
      if (d.green) { const h = {}; m.color.getHSL(h); if (h.h > .16 && h.h < .4) m.color.setHSL(.27, .32, Math.min(h.l, .3) * .75); }
      if (/headlight/i.test(m.name)) { m.emissive.set('#fff1cf'); m.userData.lamp = 1; } if (/taillight/i.test(m.name)) { m.emissive.set('#ff2a1a'); m.userData.lamp = .6; }
      if (/fire|flame/i.test(m.name) || d.glow && /shade|bulb|light|glass/i.test(m.name)) { m.emissive.copy(m.color); m.userData.lamp = 1; if (d.glow?.flicker) m.color.multiplyScalar(.2); } else if (d.glow?.flicker && d.id !== 'candelabrum_tall') { m.color.multiplyScalar(.4); m.roughness = 1; }
    }
  }
  bounds(root = this.wrap) {
    root.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3();
    root.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); b.union(t.copy(o.boundingBox).applyMatrix4(o.matrixWorld)); } else if (o.isMesh) { o.geometry.computeBoundingBox(); b.union(t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } });
    return b;
  }
  // real size, feet on the floor
  fit() {
    const d = this.def, w = this.wrap; let idle = null;
    if (d.kind === 'creature') { idle = this.pick(/^(?!.*(hold|weapon)).*idle/i) || this.pick(/fly|swim|walk/i); if (idle) this.pose(this.clip(idle), 0); }
    let b = this.bounds(), s = V(); b.getSize(s);
    if (d.kind === 'human') { if (s.y > 4 || s.y < .5) this.scale = 1.78 / s.y; else this.scale = 1; }
    else if (d.auto) this.scale = Math.max(s.x, s.y, s.z) > 60 ? .01 : Math.max(s.x, s.y, s.z) < .02 ? 100 : 1;
    else this.scale = d.l ? d.l / Math.max(s.x, s.y, s.z) : d.h / s.y;
    this.scene.scale.multiplyScalar(this.scale); this.scene.position.multiplyScalar(this.scale);
    if (this.human) this.setupHuman();
    b = this.bounds();
    if (this.human) { this.pose(this.clip('Idle'), 0); const i = this.bounds(); this.scene.position.y -= i.min.y; b = i; this.rest(); }
    else if (d.held) { this.pivot = b.min.y; }
    else { this.scene.position.y -= b.min.y; if (d.kind !== 'creature') { this.scene.position.x -= (b.min.x + b.max.x) / 2; this.scene.position.z -= (b.min.z + b.max.z) / 2; } }
    this.box = this.bounds(); this.size = this.box.getSize(V());
    if (this.human || d.kind === 'creature') { this.names.forEach(o => { o.userData.r = { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone() }; }); }
  }
  setupHuman() {
    this.wrap.updateMatrixWorld(true);
    const R = library.rest, tmp = Q(), a = V(), c = V();
    this.names.forEach(o => { o.userData.r = { q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone() }; });
    if (this.def.auto) {                   // bring an A-pose or T-pose to the library's own rest pose first
      const pairs = [['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot']];
      for (const [p, k] of pairs) {
        const P = this.names.get(p), K = this.names.get(k); if (!P || !K) continue; this.wrap.updateMatrixWorld(true);
        const cur = K.getWorldPosition(a).sub(P.getWorldPosition(c)).normalize().clone(), want = R.get(k).p.clone().sub(R.get(p).p).normalize();
        const w = tmp.setFromUnitVectors(cur, want).multiply(P.getWorldQuaternion(Q())); P.quaternion.copy(P.parent.getWorldQuaternion(Q()).invert().multiply(w));
      }
      this.wrap.updateMatrixWorld(true);
    }
    this.map = []; this.scene.traverse(o => { if (o.isMesh) return; const n = canon(o.name), r = R.get(n); this.map.push({ o, n, C: r && this.names.get(n) === o ? r.q.clone().invert().multiply(o.getWorldQuaternion(Q())) : null }); });
    const h = this.names.get('Hips'); this.hipRest = h.getWorldPosition(V()); this.hipK = this.hipRest.y / library.hip.y;
    this.hipInv = h.parent.matrixWorld.clone().invert(); this.rest();
  }
  rest() { this.names.forEach(o => { const r = o.userData.r; if (r) { o.quaternion.copy(r.q); o.position.copy(r.p); o.scale.copy(r.s); } }); }
  pick(re) { return this.anims.find(a => re.test(a.name))?.name; }
  has(name) { return this.human ? library.clips.has(name) || this.anims.some(a => a.name === name) : this.anims.some(a => a.name === name); }
  // {dur, n, tr:{node: {quaternion, position}}} in this model's own bone space
  clip(name) {
    let c = this.clips.get(name); if (c) return c;
    if (this.human && library.clips.has(name)) c = this.retarget(name);
    else { const a = this.anims.find(a => a.name === name); if (!a) return null; c = resampleTracks(a); }
    c.name = name; c.loop = LOOPS.has(name) || (!this.human && /idle|walk|run|fly|swim|dance/i.test(name)); this.clips.set(name, c); return c;
  }
  retarget(name) {
    let S = library.src.get(name); if (!S) library.src.set(name, S = resampleTracks(library.clips.get(name)));
    const R = library.rest, n = S.n, tr = {}, src = new Map(), dst = new Map(), q = Q(), v = V();
    for (const m of this.map) if (m.C) tr[m.o.name] = { quaternion: new Float32Array(n * 4) };
    const hips = this.names.get('Hips').name; tr[hips].position = new Float32Array(n * 3);
    const root = this.scene.parent.getWorldQuaternion(Q());
    for (let i = 0; i < n; i++) {
      for (const b of library.order) {     // library skeleton, model space
        const r = R.get(b), t = S.tr[b]?.quaternion; q.copy(r.lq); if (t) q.fromArray(t, i * 4);
        const w = src.get(b) || src.set(b, Q()).get(b), p = src.get(r.parent); p ? w.copy(p).multiply(q) : w.copy(q);
      }
      for (const m of this.map) {          // this skeleton: same turn from rest, in world space
        const p = dst.get(m.o.parent) || root, w = dst.get(m.o) || dst.set(m.o, Q()).get(m.o);
        if (m.C) { w.copy(src.get(m.n)).multiply(m.C); q.copy(p).invert().multiply(w).toArray(tr[m.o.name].quaternion, i * 4); } else w.copy(p).multiply(m.o.userData.r?.q || m.o.quaternion);
      }
      const hp = S.tr.Hips.position; v.fromArray(hp, i * 3).sub(library.hip).multiplyScalar(this.hipK).add(this.hipRest).applyMatrix4(this.hipInv).toArray(tr[hips].position, i * 3);
    }
    return { dur: S.dur, n, tr };
  }
  pose(clip, t, fine) { if (!clip) return; const f = Math.min(clip.n - 1, t * FPS), i = fine ? Math.floor(f) : Math.round(f), u = fine && i < clip.n - 1 ? f - i : 0; for (const k in clip.tr) { const o = this.names.get(canon(k)) || this.scene.getObjectByName(k), c = clip.tr[k]; if (!o) continue; if (c.quaternion) { o.quaternion.fromArray(c.quaternion, i * 4); if (u) o.quaternion.slerp(new THREE.Quaternion().fromArray(c.quaternion, i * 4 + 4), u); } if (c.position) { o.position.fromArray(c.position, i * 3); if (u) o.position.lerp(V().fromArray(c.position, i * 3 + 3), u); } if (c.scale) o.scale.fromArray(c.scale, i * 3); } }

  // How far one cycle of a gait really travels, read from the feet: a planted foot slides
  // backwards under the body at exactly the speed the body should move.
  stride(name) {
    const c = this.clip(name); if (!c) return null; if (c.stride) return c;
    let feet = this.human ? ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'].map(n => this.names.get(n)).filter(Boolean) : null;
    this.pose(c, 0); this.wrap.updateMatrixWorld(true);
    if (!feet) { const H = this.size?.y || 1, all = []; this.scene.traverse(o => { if (o.isBone && !o.children.some(k => k.isBone)) all.push(o); }); feet = all.filter(o => o.getWorldPosition(V()).y < H * .22); if (!feet.length) feet = all.slice(0, 4); }
    const N = 48, P = feet.map(() => []), dt = c.dur / N;
    for (let i = 0; i <= N; i++) { this.pose(c, i / N * c.dur, 1); this.wrap.updateMatrixWorld(true); feet.forEach((f, k) => P[k].push(f.getWorldPosition(V()))); }
    // try every speed: the right one is where some foot is always standing still on the ground
    const moving = P.map(p => { const lo = Math.min(...p.map(v => v.y)), hi = Math.max(...p.map(v => v.y)); return { p, lo, on: hi - lo > .004 && lo < (this.size?.y || 1) * .16, top: lo + Math.max(.012, (hi - lo) * .3) }; }).filter(m => m.on);
    const travel = p => { let x = 0, z = 0; for (let i = 0; i < N; i++) if ((p.p[i].y + p.p[i + 1].y) / 2 < p.top) { x -= p.p[i + 1].x - p.p[i].x; z -= p.p[i + 1].z - p.p[i].z; } return [x, z]; };
    let sx = 0, sz = 0; for (const m of moving) { const [x, z] = travel(m); sx += x; sz += z; } const L0 = Math.hypot(sx, sz) || 1, ux = sx / L0, uz = sz / L0;
    let v = 0, best = Infinity; const H = this.size?.y || 1; if (moving.length) for (let u = .1; u < 9 * Math.sqrt(Math.max(1, H / 1.7)); u *= 1.03) {
      let e = 0; for (let i = 0; i < N; i++) { let m = 1; for (const { p, top } of moving) { if ((p[i].y + p[i + 1].y) / 2 > top) continue; m = Math.min(m, Math.hypot((p[i + 1].x - p[i].x) / dt + ux * u, (p[i + 1].z - p[i].z) / dt + uz * u) / u); } e += m; }
      if (e < best) { best = e; v = u; }
    }
    const L = P[0].map(p => (Math.abs(sz) >= Math.abs(sx) ? p.z * Math.sign(sz || 1) : p.x * Math.sign(sx)));
    c.speed = v; c.stride = v * c.dur; c.slip = best / N; c.phase0 = L.indexOf(Math.max(...L)) / N; if (this.human) this.rest(); return c;
  }
  // The clips and measured speeds for a way of moving
  style(key = 'normal') {
    if (this.styles[key]) return this.styles[key]; const d = this.def; let r;
    if (this.human) {
      const s = STYLES[key] || STYLES.normal, W = this.stride(s.walk), R = this.stride(s.run), swim = key === 'swim';
      r = { idle: this.clip(s.idle), walk: W, run: R, metrics: swim ? { walkV: .8, runV: 1.7, walkS: 1.5, runS: 2.2, turn: 4 } : { walkV: clamp(W.speed, .5, 2.2), runV: Math.max(R.speed, W.speed * 1.4), walkS: Math.max(.4, W.stride), runS: Math.max(.6, R.stride), turn: 9 } };
      if (s.strafe) Object.assign(r, { back: this.stride('Walk backwards'), left: this.stride('Strafe left'), right: this.stride('Strafe right') });
    } else {
      const no = '(?!.*(hold|weapon|attack|shoot|back|left|right|tall|jump))', find = re => this.pick(new RegExp('^' + no + '.*' + re, 'i'));
      const w = find('walk(?!slow)') || find('walk') || find('fly|swim|forward|run'), rn = find('run') || w, id = find('idle') || (d.fly ? w : null);
      const W = w && this.stride(w), R = rn && this.stride(rn), H = this.size?.y || 1, base = Math.sqrt(9.8 * H * .6);
      const ok = c => c && c.speed > base * .12 && c.speed < base * 4;
      const wv = ok(W) ? W.speed : base * .45, rv = ok(R) && R !== W ? Math.max(R.speed, wv * 1.5) : wv * 2.4;
      r = { idle: id && this.clip(id), walk: W, run: R, metrics: { walkV: wv, runV: rv, walkS: ok(W) ? W.stride : wv * (W?.dur || 1), runS: R && R !== W ? (ok(R) ? R.stride : rv * R.dur) : (W?.stride || wv) * 1.7, turn: H > 2.2 ? 3.5 : 7, wheelbase: (this.size?.z || 3) * .62 } };
    }
    for (const c of [r.idle, r.walk, r.run, r.back, r.left, r.right]) if (c) c.loop = true;
    if (this.human && key !== 'swim') this.footwork(r);
    return this.styles[key] = r;
  }
  // Where each foot is through a stride, at every mix of walk and run, measured on this body.
  footwork(r) {
    const toes = ['LeftToeBase', 'RightToeBase'].map(n => this.names.has(n) ? n : n.replace('ToeBase', 'Foot')); if (!toes.every(n => this.names.has(n)) || !r.walk || !r.run) return;
    const P = this.probe ??= new Puppetry(this), N = 40, v = V(), at = c => (c.phase0 || 0) * c.dur;
    // the heel: straight under the ankle and a little behind it, when standing
    const heel = [null, null]; { P.begin(); P.add(r.idle, 0, 1); P.end(); for (const n of P.nodes) { n.o.quaternion.copy(n.q); n.o.position.copy(n.p); n.o.scale.copy(n.s); } P.root.updateMatrixWorld(true); for (const k of [0, 1]) { const f = P.bone(LEG[k][2]), t = P.bone(toes[k]); if (!f || f === t) continue; const a = f.getWorldPosition(V()), b = t.getWorldPosition(V()), d = V(a.x - b.x, 0, a.z - b.z).multiplyScalar(.35); heel[k] = f.worldToLocal(V(a.x + d.x, b.y, a.z + d.z)); } }
    const read = add => { P.begin(); add(); P.end(); for (const n of P.nodes) { n.o.quaternion.copy(n.q); n.o.position.copy(n.p); n.o.scale.copy(n.s); } P.root.updateMatrixWorld(true); return toes.map((n, k) => { const b = P.bone(n).getWorldPosition(v).toArray(); b.push(heel[k] ? P.bone(LEG[k][2]).localToWorld(v.copy(heel[k])).y : b[1]); return b; }); };
    const table = (mix, axis, sign) => {   // mix: [[clip, weight]...]
      const T = []; for (let j = 0; j < N; j++) T.push(read(() => mix.forEach(([c, w]) => P.add(c, j / N * c.dur + at(c), w))));
      const flat = [], on = [0, 1].map(k => { const t = T.map(p => p[k][1]), h = T.map(p => p[k][3]), lt = Math.min(...t), lh = Math.min(...h), top = Math.max(.014, (Math.max(...t) - lt) * .14); flat[k] = t.map(q => q < lt + top); return t.map((q, j) => q < lt + top || h[j] < lh + top); });
      let S = 0, best = Infinity; for (let u = .2; u < 5; u *= 1.015) { let e = 0, n = 0; for (let j = 0; j < N; j++) { let m = 9; for (const k of [0, 1]) if (flat[k][j] && flat[k][(j + 1) % N]) m = Math.min(m, Math.abs((T[(j + 1) % N][k][axis] - T[j][k][axis]) * N * sign + u) / u); if (m < 9) { e += m; n++; } } if (n && e / n < best) { best = e / n; S = u; } }
      // low is not enough: a foot skims the floor before it lands. It must also travel with the floor.
      const go = [0, 1].map(k => on[k].map((o, j) => { const a = T[(j + N - 1) % N][k], b = T[(j + 1) % N][k]; return o && Math.abs((b[axis] - a[axis]) * N / 2 * sign + S) < S * .5; })), near = [0, 1].map(k => go[k].map((o, j) => o || go[k][(j + N - 1) % N] && go[k][(j + 1) % N]));
      return { T, on: near, S };
    };
    const gait = [0, .25, .5, .75, 1].map(R => table([[r.walk, 1 - R], [r.run, R]], 2, 1)), side = r.back && [table([[r.back, 1]], 2, -1), table([[r.left, 1]], 0, 1), table([[r.right, 1]], 0, -1)], I = read(() => P.add(r.idle, 0, 1));
    const W = [1, 0, 0, 0], ways = s => { const b = Math.max(0, -s.lz), d = Math.abs(s.lx), f = Math.max(0, s.lz); if (!side || s.run >= .5) { W[0] = 1; W[1] = W[2] = W[3] = 0; } else { const q = f + b + d || 1; W[0] = f / q; W[1] = b / q; W[2] = s.lx > 0 ? d / q : 0; W[3] = s.lx > 0 ? 0 : d / q; if (!(f + b + d)) W[0] = 1; } return W; };
    r.metrics.stride = s => { const w = ways(s), g = s.run * 4, i = Math.min(3, Math.floor(g)); let S = w[0] * lerp(gait[i].S, gait[i + 1].S, g - i); if (side) for (let k = 0; k < 3; k++) S += w[k + 1] * side[k].S; return S; };
    r.metrics.feet = (s, k, o) => {
      const w = ways(s), f = (((s.phase % 1) + 1) % 1) * N, j = Math.floor(f) % N, j2 = (j + 1) % N, u = f - Math.floor(f), g = s.run * 4, i = Math.min(3, Math.floor(g)); let x = 0, z = 0, on = 0;
      const mix = (t, q) => { if (q < .001) return; x += lerp(t.T[j][k][0], t.T[j2][k][0], u) * q; z += lerp(t.T[j][k][2], t.T[j2][k][2], u) * q; if (t.on[k][u < .5 ? j : j2]) on += q; };
      mix(gait[i], w[0] * (1 - g + i)); mix(gait[i + 1], w[0] * (g - i)); if (side) for (let n = 0; n < 3; n++) mix(side[n], w[n + 1]);
      o.x = lerp(I[k][0], x, s.w); o.z = lerp(I[k][2], z, s.w); o.on = on > .5; return o;
    };
  }
}

// ---- one copy on the stage --------------------------------------------------
const _q = Q(), _q2 = Q(), _q3 = Q(), _v = V(), _v2 = V(), _v3 = V(), _e = new THREE.Euler();
const hash = n => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };
export class Puppetry {
  constructor(model, seed = 1) {
    this.model = model; this.seed = seed; this.root = cloneSkinned(model.wrap); this.human = model.human;
    this.nodes = []; this.byName = new Map(); this.faces = []; this.wheels = []; this.mats = [];
    this.root.traverse(o => {
      if (o.isMesh) { if (o.morphTargetInfluences) this.faces.push(o); o.material = Array.isArray(o.material) ? o.material.map(m => this.own(m)) : this.own(o.material); }
      const n = canon(o.name); if (!this.byName.has(n)) this.byName.set(n, o);
      const m = /(Back|Front)(Left|Right)?Wheels?$/i.exec(o.name); if (m) this.wheels.push({ o, front: /front/i.test(m[1]), q: o.quaternion.clone() });
    });
    const src = []; model.wrap.traverse(o => src.push(o)); let i = 0;
    this.root.traverse(o => { const s = src[i++]; if (s === model.wrap || s === model.scene) return; const r = s.userData.r || { q: s.quaternion, p: s.position, s: s.scale }; if (o.isMesh && !o.isSkinnedMesh && !model.def.kind.match(/creature/)) return; this.nodes.push({ o, name: o.name, n: canon(o.name), low: LOWER.test(canon(o.name)), r: { q: r.q.clone(), p: r.p.clone(), s: r.s.clone() }, q: Q(), p: V(), s: V() }); });
    this.wheels.forEach(w => { const b = new THREE.Box3().setFromObject(w.o); w.r = Math.max(.15, (b.max.y - b.min.y) / 2) || .33; });
    if (this.human) { const h = this.byName.get('Head'); this.root.updateMatrixWorld(true); this.headRest = h.getWorldQuaternion(Q()).invert(); }
  }
  own(m) { const c = m.clone(); c.userData = { ...m.userData, base: m.color?.clone() }; this.mats.push(c); return c; }
  dispose() { this.mats.forEach(m => m.dispose()); this.root.traverse(o => o.isSkinnedMesh && o.skeleton.dispose()); }
  bone(n) { return this.byName.get(n); }

  // Weighted mix of clips into q/p, then `layer` puts one more on top
  begin() { for (const n of this.nodes) { n.q.set(0, 0, 0, 0); n.p.set(0, 0, 0); n.s.set(0, 0, 0); n.w = 0; } }
  add(c, time, w) {
    if (!c || w < .002) return; const f = this.frame(c, time);
    for (const n of this.nodes) {
      this.read(c, n, f, _q, _v, _v2); if (n.q.x * _q.x + n.q.y * _q.y + n.q.z * _q.z + n.q.w * _q.w < 0) { _q.x *= -1; _q.y *= -1; _q.z *= -1; _q.w *= -1; }
      n.q.x += _q.x * w; n.q.y += _q.y * w; n.q.z += _q.z * w; n.q.w += _q.w * w; n.p.addScaledVector(_v, w); n.s.addScaledVector(_v2, w); n.w += w;
    }
  }
  end() { for (const n of this.nodes) if (n.w > 0) { n.q.normalize(); n.p.multiplyScalar(1 / n.w); n.s.multiplyScalar(1 / n.w); } else { n.q.copy(n.r.q); n.p.copy(n.r.p); n.s.copy(n.r.s); } }
  layer(c, time, wU, wL = wU) {
    if (!c || Math.max(wU, wL) < .002) return; const f = this.frame(c, time);
    for (const n of this.nodes) { const w = n.low ? wL : wU; if (w < .002) continue; this.read(c, n, f, _q, _v, _v2); n.q.slerp(_q, w); n.p.lerp(_v, w); n.s.lerp(_v2, w); }
  }
  frame(c, time) { let t = c.loop ? ((time % c.dur) + c.dur) % c.dur : clamp(time, 0, c.dur); const f = t / c.dur * (c.n - 1), i = Math.min(Math.floor(f), c.n - 2); return { i, u: f - i }; }
  read(c, n, { i, u }, q, p, s) {
    const t = c.tr[n.name]; q.copy(n.r.q); p.copy(n.r.p); s.copy(n.r.s); if (!t) return;
    if (t.quaternion) { q.fromArray(t.quaternion, i * 4); if (u) q.slerp(_q3.fromArray(t.quaternion, i * 4 + 4), u); }
    if (t.position) { p.fromArray(t.position, i * 3); if (u) p.lerp(_v3.fromArray(t.position, i * 3 + 3), u); }
    if (t.scale) s.fromArray(t.scale, i * 3);
  }

  // s: body state from the Sim. t: scene time. e: the entity. look: world point or null.
  apply(s, t, e, look) {
    const M = this.model, st = M.style(e.style), g = st, seed = this.seed;
    const moving = s.w; let mood = e.mood || 'neutral', moodK = 1, talk = 0;
    this.begin();
    if (this.human) {
      const cyc = s.phase, at = c => (cyc + (c.phase0 || 0)) * c.dur, W = moving, R = s.run * W, back = Math.max(0, -s.lz), sd = Math.abs(s.lx);
      let wf = W, wb = 0, wl = 0, wr = 0;
      if (g.back && s.run < .5) { const tot = Math.max(0, s.lz) + back + sd || 1; wf = W * Math.max(0, s.lz) / tot; wb = W * back / tot; (s.lx > 0 ? wl = W * sd / tot : wr = W * sd / tot); }
      this.add(g.idle, t + seed * 1.7, 1 - W);
      if (g.walk) this.add(g.walk, at(g.walk), wf - R * (wf / (W || 1)));
      this.add(g.run, at(g.run), R * (wf / (W || 1))); if (wb) this.add(g.back, at(g.back), wb); if (wl) this.add(g.left, at(g.left), wl); if (wr) this.add(g.right, at(g.right), wr);
      this.end();
      if (s.shuffle > .01 && g.walk) this.layer(g.walk, at(g.walk), 0, s.shuffle * .55 * (1 - W));
      if (s.air > .01) this.layer(M.clip('Jump (in air)'), t, s.air * .95);
      if (s.land > .01) { const c = M.clip('Jump land'); this.layer(c, (1 - s.land) * c.dur, smooth(s.land, 0, .55) * .9 * (1 - W * .6)); }
    } else {
      const W = moving, R = s.run * W;
      if (e.asset && M.def.kind === 'creature') {
        const fl = M.def.fly, cyc = s.phase, at = c => fl ? t * (1 + s.v * .1) + seed : (cyc + (c.phase0 || 0)) * c.dur;
        if (g.idle && g.idle !== g.walk) this.add(g.idle, t + seed * 1.3, 1 - W);
        else if (g.walk) this.add(g.walk, t + seed, 1 - W);
        if (g.walk) this.add(g.walk, at(g.walk), W - (g.run === g.walk ? 0 : R)); if (g.run && g.run !== g.walk) this.add(g.run, at(g.run), R);
      }
      this.end();
      if (s.air > .3 && !M.def.fly) { const j = M.pick(/jump/i); if (j) { const c = M.clip(j); this.layer(c, c.dur * .45, s.air); } }
    }
    // actions, poses and moods from the timeline
    const hold = this.hold ??= [1, 1]; hold[0] = hold[1] = s.raw ? 0 : 1;
    for (const b of e.blocks || []) {
      const x = t - b.t; if (x < 0 || x > b.dur) continue;
      const fi = Math.min(b.type === 'pose' ? .35 : .22, b.dur / 3), fo = b.end ? 0 : fi, w = smooth(x, 0, fi) * (fo ? smooth(b.dur - x, 0, fo) : 1);
      if (b.type === 'act') {
        const c = M.clip(b.clip); if (!c) continue; const full = b.full ?? FULLBODY.test(b.clip);
        const wl = full ? w : w * (1 - smooth(s.v, .1, .5)); this.layer(c, x * (b.speed || 1), w, wl); hold[0] *= 1 - wl; hold[1] *= 1 - wl;
        if (/^(Talk|Phone call)/.test(b.clip)) talk = Math.max(talk, w); if (/Laugh|Cheer/.test(b.clip)) { mood = 'happy'; moodK = w; talk = w * .7; } if (/^Cry/.test(b.clip)) { mood = 'sad'; moodK = w; } if (/^(Death|Sleep|Knock)/.test(b.clip)) this.closed = smooth(x, .6, 1.4) * w;
      } else if (b.type === 'mood') { mood = b.mood; moodK = w; }
      else if (b.type === 'pose') { for (const k of [0, 1]) if (LEG[k].some(n => b.rot[n])) hold[k] *= 1 - w; for (const n of this.nodes) { const d = b.rot[n.n]; if (d) n.q.multiply(_q.fromArray(d).slerp(_q2.identity(), 1 - w)); if (n.n === 'Hips' && b.hips) n.p.add(_v.fromArray(b.hips).multiplyScalar(w)); } }
    }
    for (const n of this.nodes) { n.o.quaternion.copy(n.q); n.o.position.copy(n.p); n.o.scale.copy(n.s); }
    if (this.human) {
      const sp = this.bone('Spine'), lean = s.leanF * (1 - s.run * .3);
      if (sp) sp.quaternion.multiply(_q.setFromEuler(_e.set(lean, 0, 0)));
      this.plant(s, hold);
      if (look) this.lookAt(look, 1 - (this.closed || 0));
      this.face(t, mood, moodK, talk);
    }
    this.closed = 0;
    for (const w of this.wheels) { w.o.quaternion.copy(w.q); if (w.front) w.o.quaternion.premultiply(_q.setFromAxisAngle(UP, s.steer)); w.o.quaternion.multiply(_q.setFromEuler(_e.set(s.roll / w.r, 0, 0))); }
  }
  // reach each leg from where the animation puts the foot to where it stands on the floor
  plant(s, hold) {
    const F = []; let any = 0; for (const k of [0, 1]) { const n = 'f' + k, h = hold[k], x = (s[n + 'x'] || 0) * h, z = (s[n + 'z'] || 0) * h, a = (s[n + 'a'] || 0) * h, y = (s[n + 'h'] || 0) * h; any = Math.max(any, Math.abs(x) + Math.abs(z) + y, Math.abs(a) * .2); F.push([LEG[k].map(b => this.bone(b)), x, y, z, a]); }
    if (any < .001 || F.some(f => !f[0][0] || !f[0][1] || !f[0][2])) return; this.root.updateWorldMatrix(true, true); let drop = 0;
    for (const f of F) {
      const [up, low, foot, toe] = f[0], A = up.getWorldPosition(V()), C = foot.getWorldPosition(V()), T = toe ? toe.getWorldPosition(V()) : C.clone(), q = f[5] = Q().setFromAxisAngle(UP, f[4]);
      const B = low.getWorldPosition(_v), L = (A.distanceTo(B) + B.distanceTo(C)) * .998, to = f[6] = C.sub(T).applyQuaternion(q).add(T); to.x += f[1]; to.y += f[2]; to.z += f[3];
      const flat = Math.hypot(to.x - A.x, to.z - A.z), tall = A.y - to.y; if (Math.hypot(flat, tall) > L && flat < L) drop = Math.max(drop, tall - Math.sqrt(L * L - flat * flat));
    }
    if (drop > .0005) { const h = this.bone('Hips'), p = h.getWorldPosition(V()); p.y -= Math.min(drop, .14 * (this.root.scale.y || 1)); h.position.copy(h.parent.worldToLocal(p)); h.updateWorldMatrix(false, true); }
    const knee = V(-1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(_q));
    for (const f of F) { const [up, low, foot] = f[0]; solveLimb(up, low, foot, f[6], knee); foot.quaternion.copy(foot.parent.getWorldQuaternion(Q()).invert().multiply(foot.getWorldQuaternion(Q()).premultiply(f[5]))); foot.updateWorldMatrix(false, true); }
  }
  lookAt(p, k) {
    const h = this.bone('Head'), n = this.bone('Neck'); this.root.updateWorldMatrix(true, true);
    const rootQ = this.root.getWorldQuaternion(_q3).invert(), d = _v.copy(p).sub(h.getWorldPosition(_v2)).applyQuaternion(rootQ);
    let yaw = Math.atan2(d.x, d.z), pit = -Math.atan2(d.y, Math.hypot(d.x, d.z)); const over = Math.abs(yaw); if (over > 2.4) k *= clamp((Math.PI - over) / .74);
    const ey = clamp(yaw, -1.35, 1.35), ep = clamp(pit, -.7, .6), want = _q.setFromEuler(_e.set(ep, ey, 0, 'YXZ'));
    const rq = this.root.getWorldQuaternion(new THREE.Quaternion());
    for (const [b, f] of [[n, .4], [h, .92]]) if (b) {
      const cur = h.getWorldQuaternion(_q2).multiply(this.headRest), goal = rq.clone().multiply(want), dq = goal.multiply(cur.invert()).slerp(new THREE.Quaternion(), 1 - f * k);
      const bw = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(dq); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bw)); b.updateWorldMatrix(false, true);
    }
  }
  face(t, mood, k, talk) {
    if (!this.faces.length) return; const m = MOODS[mood] || {}, sd = this.seed * 7.3, period = 3.6, c = Math.floor((t + sd) / period), at = hash(c + sd) * (period - .4), x = (t + sd) - c * period - at;
    let blink = x > 0 && x < .22 ? Math.sin(x / .22 * Math.PI) : 0; blink = Math.max(blink, this.closed || 0);
    const jaw = talk * clamp(.22 + .3 * Math.sin(t * 17 + sd) * Math.sin(t * 5.3) + .2 * Math.sin(t * 11.1 + 2)) * .8;
    for (const f of this.faces) { const D = f.morphTargetDictionary, I = f.morphTargetInfluences; for (const n in D) { let v = (m[n] || 0) * k; if (/Blink/.test(n)) v = Math.max(v, blink); if (n === 'jawOpen') v = Math.max(v, jaw); I[D[n]] = v; } }
  }
}

// ---- posing by hand ----------------------------------------------------------
// Two-bone IK: turn upper and lower so that `end` reaches the target, keeping the joint's own bend direction.
export function solveLimb(up, low, end, target, bend) {
  const A = up.getWorldPosition(V()), B = low.getWorldPosition(V()), C = end.getWorldPosition(V()), endQ = end.getWorldQuaternion(Q());
  const ab = A.distanceTo(B), bc = B.distanceTo(C), at = clamp(A.distanceTo(target), Math.abs(ab - bc) + .01, ab + bc - .004);
  const turn = (bone, q) => { const w = bone.getWorldQuaternion(Q()).premultiply(q); bone.quaternion.copy(bone.parent.getWorldQuaternion(Q()).invert().multiply(w)); bone.updateWorldMatrix(false, true); };
  let axis = V().crossVectors(C.clone().sub(A), B.clone().sub(A)); if (bend) axis.addScaledVector(bend, .04 * ab * bc); if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(up.getWorldQuaternion(Q())); axis.normalize();
  const now = Math.acos(clamp(B.clone().sub(A).normalize().dot(C.clone().sub(A).normalize()), -1, 1)), want = Math.acos(clamp((ab * ab + at * at - bc * bc) / (2 * ab * at), -1, 1));
  turn(up, Q().setFromAxisAngle(axis, want - now));
  const B2 = low.getWorldPosition(V()), C2 = end.getWorldPosition(V()), dir = C.clone().sub(A).normalize().multiplyScalar(at).add(A);
  turn(low, Q().setFromUnitVectors(C2.sub(B2).normalize(), dir.sub(B2).normalize()));
  const C3 = end.getWorldPosition(V()); turn(up, Q().setFromUnitVectors(C3.sub(A).normalize(), target.clone().sub(A).normalize()));
  end.quaternion.copy(end.parent.getWorldQuaternion(Q()).invert().multiply(endQ)); end.updateWorldMatrix(false, true);
}
export const LIMBS = { LeftHand: ['LeftArm', 'LeftForeArm'], RightHand: ['RightArm', 'RightForeArm'], LeftFoot: ['LeftUpLeg', 'LeftLeg'], RightFoot: ['RightUpLeg', 'RightLeg'] };
export const JOINTS = ['Hips', 'Spine', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
export { loader };
