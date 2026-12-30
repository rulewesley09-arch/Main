// Staging: ready-made sets and scenes, camera recipes, and turning plain words into a scene.
import { byId, CATALOG, ACTIONS, STYLES, MOODS, TIMES, GROUNDS } from './catalog.js';
import { pathAt, clamp } from './motion.js';
import { SND, newSound, setAmbience, fitSounds, takes } from './audio.js';
import { KINDS } from './soundlist.js';

export const TAPE = ['#e8432d', '#2f8fd8', '#f2c230', '#4fae57', '#e07bb0', '#f08a2c', '#8f7bd6', '#35b3a6', '#c9c4b5', '#a4703f'];
let n = 0; export const uid = () => 'e' + (Date.now() % 1e8).toString(36) + (n++).toString(36);
const D = Math.PI / 180, ALL_MOVES = Object.values(ACTIONS).flat();

export const blank = () => ({ v: 1, title: 'Untitled scene', dur: 12, aspect: '16:9', env: { time: 'studio', ground: 'studio', fog: .3, exposure: 1 }, ents: [], cuts: [], sounds: [] });
export function newEntity(doc, asset, o = {}) {
  const d = byId[asset], used = doc.ents.filter(e => e.color).length, actor = /human|creature|vehicle/.test(d?.kind);
  const same = doc.ents.filter(e => e.asset === asset).length;
  const e = { id: uid(), asset, name: (d?.name || asset) + (same ? ' ' + (same + 1) : ''), keys: [{ t: 0, x: 0, y: d?.fly || 0, z: 0, yaw: 0 }], ...o };
  if (actor || asset === 'camera') e.color ??= TAPE[used % TAPE.length];
  if (d?.kind === 'light') { e.light = { color: '#fff0d8', power: 1, cone: d.light === 'soft' ? 42 : 28, ...o.light }; e.tilt ??= [d.light === 'point' ? 0 : .7, 0]; }
  doc.ents.push(e); return e;
}
// ---- sets: [asset, x, z, facing in degrees, scale, extra] --------------------
const trees = (list) => list.map(([a, x, z, r = 0, s = 1]) => [a, x, z, r, s]);
const ring = (n, r0, r1, kinds, from = 0, to = 360, sd = 5) => { const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647; R(); return Array.from({ length: n }, (_, i) => { const a = (from + (to - from) * (i + R() * .7) / n) * D, r = r0 + (r1 - r0) * R(); return [kinds[Math.floor(R() * kinds.length)], +(Math.sin(a) * r).toFixed(2), +(Math.cos(a) * r).toFixed(2), Math.round(R() * 360), +(.8 + R() * .5).toFixed(2)]; }); };
export const SETS = {
  empty: { name: 'Empty stage', ground: 'studio', items: [] },
  street: { name: 'City street', ground: 'asphalt', floor: (x, z) => Math.abs(z) > 3.5 && Math.abs(z) < 7 ? .12 : .02, items: [['road', 0, 0], ['building1_large', -21, -11.2], ['building3_big', -3.6, -13], ['building2_large', 10, -10.2], ['building4', 24.5, -12.6], ['building3_small', 35, -13], ['building1_small', -37.5, -11.2],
    ['streetlight_single', -9, -4.1], ['streetlight_double', 6, -4.1], ['streetlight_single', 20, -4.1], ['trashcan', 2.2, -6.4, 20], ['trafficlight_2', 13.5, -4.2], ['car_normalcar2', -14, -2.4, 90], ['trafficcone', 9.4, -3.1], ['streetlight_double', -2, 4.3, 180]] },
  room: { name: 'Living room', ground: 'wood', items: [['floor', 0, 0], ['wall', -2.5, -3.5], ['wall', -1.5, -3.5], ['window', 2.5, -3.5], ['wall', -4.5, -1.5, 90], ['wall', -4.5, 1.5, 90], ['wall', 4.5, -1.5, 90], ['wall', 4.5, 1.5, 90], ['wall', -2.5, 3.5], ['wall', 1.4, 3.5], ['wall', 2.5, 3.5], ['door', -1.2, 3.42], ['ceiling', 0, 0, 0, 1, { y: 3 }], ['carpet', .2, .1, 90], ['sofadouble', -.2, -1.9], ['coffeetable', -.1, -.35, 90], ['sofa', 2.6, -.8, -65], ['bookcaselargebooks', -3.1, -3.2], ['lamp', 1.7, -2.6], ['plant', -4, -2.9], ['closet2', 4.1, -2.3, -90], ['table', -3.3, 1.3], ['chair', -3.3, 2.1, 180], ['vase', -3.3, 1.3, 0, 1, { y: .76 }]] },
  park: { name: 'Park', ground: 'grass', items: [...ring(26, 15, 34, ['tree1', 'tree2', 'tree3', 'tree4'], 80, 280), ...ring(16, 9, 18, ['bush1', 'bush2', 'bush3', 'rock2'], 95, 265, 9), ...ring(34, 3, 12, ['grass2', 'grass3'], 0, 360, 3), ['rock1', -6.5, -5.5, 40]] },
  farm: { name: 'Farmyard', ground: 'grass', items: [['barn', -9, -13, 20], ['silo', -18, -15], ['towerwindmill', 14, -21, -15], ['well', 6.5, -5.5], ['cart', 3.2, -7.2, 60], ...[-3, 0, 1, 2].map(i => ['fence', 5 + i * 6, -10.5]), ['hay', -3.5, -7.4], ['hay', -4.4, -6.7, 40], ...ring(12, 24, 40, ['tree1', 'tree3', 'tree4'], 100, 260, 11), ...ring(22, 4, 14, ['grass2', 'grass3'], 90, 270, 4)] },
  dungeon: { name: 'Stone hall', ground: 'stone', items: [...[-3, -2, -1, 0, 1, 2, 3].flatMap(i => [['modularstonewall', i * 3, -5.6, -90]]), ...[-3, -2, -1, 0, 1, 2, 3].map(i => ['modularstonewall', i * 3, 6.6, 90]), ...[-1, 0, 1, 2].flatMap(i => [['modularstonewall', -10.4, -4 + i * 3 + 3, 0], ['modularstonewall', 10.4, -4 + i * 3 + 3, 180]]), ['column', -5, -3.4], ['column', 0, -3.4], ['column', 5, -3.4], ['torch_wall', -2.5, -5.2, -90, 1, { y: 1.5 }], ['torch_wall', 2.6, -5.2, -90, 1, { y: 1.5 }], ['chest_gold', 7.4, -3.7, -30], ['barrel', -8.2, -4], ['barrel', -7.2, -4.4], ['crate', -8.4, -2.7, 15], ['bones', 3, -1.8, 40], ['candelabrum_tall', 6.1, -4.1], ['column_broken2', -8, 2.5]] },
  desert: { name: 'Desert town', ground: 'sand', items: [['watertower', 13, -13], ['house1', -10, -13], ['house2', 2.5, -15.5], ['barrel', -5.3, -8], ['barrel', -4.5, -8.5], ['crate', -6.6, -8.1, 20], ['cart', 8, -8.5, -50], ['fence', 8, -11], ...ring(14, 9, 28, ['cactus_4', 'rock1', 'rock2', 'rock3'], 85, 275, 8)] },
  camp: { name: 'Forest camp', ground: 'dirt', items: [['tent', -3.8, -3, 35, 1.1], ['bonfire_fire', 0, -.8], ['woodlog', -1.5, .3, 60], ['woodlog', 1.7, -.4, -70], ['crate', -1.7, -3.3, 12], ['backpack', -2, -1.7, 0, 1, { y: .25 }], ...ring(38, 8, 26, ['tree2', 'tree3', 'tree4', 'tree1'], 60, 300, 13), ...ring(18, 5, 12, ['bush1', 'bush2', 'rock1', 'rock2'], 70, 290, 17), ...ring(18, 3, 9, ['grass2', 'grass3'], 0, 360, 21)] },
  studio: { name: 'Film studio', ground: 'studio', items: [['screen', 0, -4.5], ['soft', -3.2, 3, 133, 1, { y: 2.9, tilt: [.34, 0], light: { power: .5 } }], ['spot', 3.4, 2.6, -127, 1, { y: 3.2, tilt: [.4, 0], light: { power: .4 } }], ['crate', 2.8, -2.6, 20], ['mark', 0, 0]] },
};
export function dressSet(doc, key) {
  const S = SETS[key]; if (!S) return; doc.ents = doc.ents.filter(e => !e.set); doc.env.ground = S.ground; doc.set = key;
  for (const [a, x, z, yaw = 0, scale = 1, o = {}] of S.items) { const { y = 0, ...r } = o; newEntity(doc, a, { set: 1, scale, ...r, keys: [{ t: 0, x, y, z, yaw: yaw * D }] }); }
}

// ---- camera recipes ------------------------------------------------------------
const H = e => (byId[e.asset]?.h || 1.75) * (e.scale || 1);
const at = (e, t) => { const p = {}, k = e.keys; pathAt(k, t, { nat: byId[e.asset]?.kind === 'vehicle' ? 8 : 1.35 }, p); let yaw = p.yaw; if (yaw == null) { const i = p.i, a = k[i], b = k[i + 1] || a; yaw = Math.atan2(b.x - a.x, b.z - a.z); } return { x: p.x, y: p.y, z: p.z, yaw }; };
export const SHOTS = {
  wide: { name: 'Wide', hint: 'The whole place, and who is in it' }, full: { name: 'Full body', hint: 'Head to toe' }, medium: { name: 'Medium', hint: 'Waist up' }, close: { name: 'Close-up', hint: 'The face' },
  over: { name: 'Over the shoulder', hint: 'Past one person to another', two: 1 }, two: { name: 'Two-shot', hint: 'Both of them side on', two: 1 }, profile: { name: 'Side on', hint: 'In profile' }, low: { name: 'Low hero', hint: 'Looking up at them' }, high: { name: 'From above', hint: 'Looking down on them' },
  push: { name: 'Push in', hint: 'Creeps toward them' }, pull: { name: 'Pull out', hint: 'Backs away' }, orbit: { name: 'Orbit', hint: 'Circles them' }, track: { name: 'Travel with', hint: 'Moves alongside' }, lead: { name: 'Lead', hint: 'Backs away as they walk' }, chase: { name: 'Follow behind', hint: 'Right on their heels' }, crane: { name: 'Crane up', hint: 'Rises above it all' },
};
// Where the camera goes for a recipe. `where` gives an actor's real position (the stage knows it best);
// `deg` swings the camera round the subject, so a blocked view can be tried from another side.
export function frameShot(doc, type, a, b, t0 = 0, t1 = doc.dur, where = at, deg = 0, tight = 1) {
  const h = H(a), P = where(a, t0), k = Math.max(h, .3) / 1.75, dur = Math.max(1, t1 - t0), size = byId[a.asset]?.l ? byId[a.asset].l * .55 : h, big = Math.max(size / 1.75, k), long = P.r || 0;
  const pol = (d, dist, up) => ({ x: P.x + Math.sin(P.yaw + (d + deg) * D) * (dist * big * tight + long), y: Math.max(.2, P.y + up * h), z: P.z + Math.cos(P.yaw + (d + deg) * D) * (dist * big * tight + long) });
  const K = (t, p, mm) => ({ t: +t.toFixed(2), x: p.x, y: p.y, z: p.z, mm }), one = (p, mm, o = {}) => ({ keys: [K(0, p, mm)], ...o }), move = (p, q, m0, m1 = m0, o = {}) => ({ keys: [K(t0, p, m0), K(t1, q, m1)], ...o });
  const chest = { aimY: .72 }, head = { aimY: .9 }, ride = { ride: a.id, rideT: t0 }, swing = (c, x, z, d) => { const s = Math.sin(d * D), k = Math.cos(d * D); return { x: c.x + x * k + z * s, z: c.z + z * k - x * s }; };
  let r;
  switch (type) {
    case 'wide': {
      const tm = (t0 + t1) / 2, all = doc.ents.filter(e => !e.set && !e.attach && /human|creature|vehicle/.test(byId[e.asset]?.kind)).map(e => [where(e, t0), where(e, tm), H(e)]), c = where(a, tm), near = all.filter(([p, q]) => Math.hypot(p.x - c.x, p.z - c.z) < 15 && Math.hypot(q.x - c.x, q.z - c.z) < 15), pts = near.flatMap(([p, q]) => [p, q]);
      const lo = f => Math.min(...pts.map(f)), hi = f => Math.max(...pts.map(f)), sx = pts.length ? hi(p => p.x) - lo(p => p.x) : 0, sz = pts.length ? hi(p => p.z) - lo(p => p.z) : 0, span = Math.hypot(sx, sz);
      if (near.length < 2 || span < 1) { r = one(pol(28, 8.5, .95), 28, { aimY: .55 }); break; }
      const m = { x: lo(p => p.x) + sx / 2, z: lo(p => p.z) + sz / 2 }, tall = Math.max(...near.map(n => n[2])), d = Math.max(6, span * .7 + 3, tall * 2.6) * tight, q = swing(m, sx >= sz ? .28 * d : d, sx >= sz ? d : .28 * d, deg), p = { x: q.x, y: P.y + Math.max(1.7, tall * .8), z: q.z }; r = one(p, tight < 1 ? 20 : 28, { q: lookQ(p, { x: m.x, y: P.y + tall * .5, z: m.z }) }); break;
    }
    case 'full': r = one(pol(22, 4.6, .75), 35, { aimY: .52 }); break;
    case 'close': r = one(pol(24, 1.35, .95), 60, { ...head, ...ride }); break;
    case 'profile': r = one(pol(86, 2.6, .85), 45, { ...chest, ...ride }); break;
    case 'low': r = one(pol(18, 2.5, .16), 24, { aimY: .68, ...ride }); break;
    case 'high': r = one(pol(20, 3.6, 2.9), 30, { aimY: .5 }); break;
    case 'push': r = move(pol(16, 5.2, .85), pol(16, 1.7, .92), 40, 45, head); break;
    case 'pull': r = move(pol(16, 1.7, .92), pol(16, 6.5, 1.15), 40, 32, chest); break;
    case 'track': r = one(pol(78, 3.4, .8), 35, { ...chest, ...ride, shake: .5 }); break;
    case 'lead': r = one(pol(8, 3.2, .85), 40, { ...chest, ...ride, shake: .6 }); break;
    case 'chase': r = one(pol(168, 3, 1.1), 30, { aimY: .75, ...ride, shake: 1 }); break;
    case 'crane': r = move(pol(20, 3.5, .6), pol(28, 8, 3.6), 30, 28, { aimY: .5 }); break;
    case 'orbit': { const N = 9; r = { keys: Array.from({ length: N }, (_, i) => ({ ...K(t0 + dur * i / (N - 1), pol(-30 + 150 * i / (N - 1), 3.4, .9), 38), r: 'orb' })), ...chest, ...ride }; break; }
    case 'over': case 'two': if (b) {
      const tm = type === 'over' ? t0 : t0 + dur * .3, A = where(a, tm), Q = where(b, tm), dx = A.x - Q.x, dz = A.z - Q.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, hb = H(b), sd = Math.abs(deg) > 60 ? -1 : 1;
      if (type === 'over') { const back = .85 * Math.max(1, hb / 1.75) + (Q.r || 0); r = one({ x: Q.x - ux * back + uz * .48 * sd, y: Q.y + hb * .97, z: Q.z - uz * back - ux * .48 * sd }, 45, head); }
      else { const d = Math.max(3 * Math.max(1, big, hb / 1.75), L * 1.25 + 1.4) + long * .6, cx = (A.x + Q.x) / 2, cz = (A.z + Q.z) / 2; let nx = -uz, nz = ux; if (nz < 0) { nx *= -1; nz *= -1; } const top = Math.max(h, hb), e = swing({ x: cx, z: cz }, nx * d, nz * d, deg), p = { x: e.x, y: A.y + top * .82, z: e.z }; r = one(p, 38, { q: lookQ(p, { x: cx, y: A.y + top * .7, z: cz }) }); }
      break;
    } // falls through when there is nobody else
    default: r = one(pol(24, 2.3, .88), 45, { ...chest, ...ride });
  }
  const { q, ...rest } = r; if (q) rest.keys.forEach(k => k.q = q); else rest.aim = a.id; if (rest.keys[0].t > 0) rest.keys.unshift({ ...rest.keys[0], t: 0, r: undefined }); return rest;
}
// The recipe stays on the camera until the stage has worked out the best side to film from (see settle)
export function makeShot(doc, type, a, b, t0 = 0, t1 = doc.dur) { return newEntity(doc, 'camera', { name: SHOTS[type]?.name + (type === 'wide' ? '' : ' · ' + a.name), recipe: [type, a.id, b?.id || null, t0, t1], ...frameShot(doc, type, a, b, t0, t1) }); }
export const SWINGS = { chase: [0, 18, -18, 35, -35], lead: [0, 20, -20, 40, -40], over: [0, 90], two: [0, 20, -20, 180], wide: [0, 25, -25, 50, -50, 90, -90, 140, 180], default: [0, -48, 25, -80, 55, 95, -120, 140, 180] };
export function lookQ(p, c) { // camera rotation (looks down -Z) from p to c
  let zx = p.x - c.x, zy = p.y - c.y, zz = p.z - c.z, l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l; let xx = zz, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l; const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
  const m00 = xx, m01 = yx, m02 = zx, m10 = 0, m11 = yy, m12 = zy, m20 = xz, m21 = yz, m22 = zz, T = m00 + m11 + m22; let s, q;
  if (T > 0) { s = .5 / Math.sqrt(T + 1); q = [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, .25 / s]; } else if (m00 > m11 && m00 > m22) { s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; } else if (m11 > m22) { s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, .25 * s, (m12 + m21) / s, (m02 - m20) / s]; } else { s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, .25 * s, (m10 - m01) / s]; }
  return q.map(v => +v.toFixed(5));
}
export const GRIP = { held: { p: [0, .09, .03], q: [0, 0, 0, 1] } };

// ---- a scene description to a document. Also used to change a scene that exists --------
// {title,dur,time,ground,fog,set, cast:[{ref,asset,name,x,z,facing,face,look,pace,style,mood,marks:[{t,x,z,facing}],acts:[{move,t,dur}],moods:[{mood,t,dur}],holds}], shots:[{t,type,of,with}], remove:[ref]}
const num = (v, d, a = -60, b = 60) => Number.isFinite(+v) ? clamp(+v, a, b) : d;
export function applySpec(doc, s) {
  const refs = new Map(); const find = r => { if (r == null) return null; const k = String(r).toLowerCase(); return refs.get(k) || doc.ents.find(e => e.id === r || e.name.toLowerCase() === k) || doc.ents.find(e => !e.set && e.asset === k); };
  if (s.title) doc.title = String(s.title).slice(0, 80); if (s.dur) { const was = doc.dur; doc.dur = num(s.dur, 12, 2, 180); fitSounds(doc, was); }
  if (s.set in SETS) dressSet(doc, s.set); if (s.time in TIMES) doc.env.time = s.time; if (s.ground in GROUNDS) doc.env.ground = s.ground; if (s.fog != null) doc.env.fog = num(s.fog, .3, 0, 1); if (s.exposure != null) doc.env.exposure = num(s.exposure, 1, .3, 2.5);
  for (const r of s.remove || []) { const e = find(r); if (e) { doc.ents = doc.ents.filter(x => x !== e); doc.cuts = doc.cuts.filter(c => c.cam !== e.id); } }
  const amb = s.set in SETS || (s.time || s.ground) && doc.sounds?.some(x => x.set);
  const floor = (x, z) => SETS[doc.set]?.floor?.(x, z) || 0, later = [];
  for (const c of s.cast || []) {
    let e = find(c.ref); const fresh = !e;
    if (!e) { if (!byId[c.asset]) continue; e = newEntity(doc, c.asset, { ...(c.tint ? { tint: c.tint } : {}) }); if (c.name) e.name = String(c.name).slice(0, 40); }
    if (c.ref != null) refs.set(String(c.ref).toLowerCase(), e); refs.set(e.name.toLowerCase(), e);
    const d = byId[e.asset], K = (t, x, z, f, y) => { x = num(x, 0); z = num(z, 0); return { t: num(t, 0, 0, doc.dur), x, y: y != null ? num(y, 0, 0, 30) : d.fly || floor(x, z), z, ...(f != null && Number.isFinite(+f) ? { yaw: +f * D } : {}) }; };
    if (fresh || c.x != null || c.z != null) { const o = e.keys[0]; e.keys[0] = K(0, c.x ?? o.x, c.z ?? o.z, c.facing ?? (o.yaw || 0) / D, c.y); } else if (c.facing != null) e.keys[0].yaw = c.facing * D;
    if (c.marks) { e.keys = [e.keys[0], ...c.marks.filter(m => m.t > .1).map(m => K(m.t, m.x, m.z, m.facing, m.y))].sort((a, b) => a.t - b.t); }
    if (c.scale) e.scale = num(c.scale, 1, .1, 10); if (c.style in STYLES) e.style = c.style; if (c.mood in MOODS) e.mood = c.mood; if (c.pace === 'run' || c.pace === 'walk') e.pace = c.pace;
    if (c.acts) e.blocks = [...(e.blocks || []).filter(b => b.type !== 'act'), ...c.acts.filter(a => d.kind !== 'human' || ALL_MOVES.includes(a.move)).map(a => ({ id: uid(), type: 'act', clip: a.move, t: num(a.t, 0, 0, doc.dur), dur: num(a.dur, 2.5, .3, 180), ...(a.end ? { end: 1 } : {}) }))];
    if (c.moods) e.blocks = [...(e.blocks || []).filter(b => b.type !== 'mood'), ...c.moods.filter(m => m.mood in MOODS).map(m => ({ id: uid(), type: 'mood', mood: m.mood, t: num(m.t, 0, 0, doc.dur), dur: num(m.dur, 3, .3, 180) }))];
    later.push([e, c]);
  }
  for (const [e, c] of later) { if ('look' in c) e.look = find(c.look)?.id || null; if ('face' in c) e.face = c.face === 'move' || c.face === 'hold' ? c.face : find(c.face)?.id || 'move'; if (c.hand) { const h = find(c.hand); if (h) e.attach = { to: h.id, bone: c.left ? 'LeftHand' : 'RightHand', ...grip(e.asset, c.left) }; } }
  if (amb) setAmbience(doc);
  if (Array.isArray(s.sounds)) { // {sound: a kind or one exact recording, t, dur, on, vol}
    const L = [...(doc.sounds || []).filter(x => x.set)], used = {};
    for (const x of s.sounds.slice(0, 40)) { const k = String(x.sound || ''), T = SND[k] ? [SND[k]] : takes(k); if (!T.length) continue; const r = T[(used[k] = (used[k] ?? -1) + 1) % T.length], on = find(x.on), n = newSound(doc, r.id, num(x.t, 0, 0, doc.dur - .2), { vol: num(x.vol, 1, 0, 2) }); if (on) n.on = on.id; if (x.dur) n.dur = Math.min(num(x.dur, n.dur, .1, 180), r.loop || x.loop ? 180 : r.dur, doc.dur - n.t); if (x.loop) { n.loop = 1; n.dur = Math.min(x.dur ? num(x.dur, 99, .1, 180) : 180, doc.dur - n.t); } L.push(n); } doc.sounds = L;
  }
  if (s.shots?.length) {
    const old = new Set(doc.cuts.map(c => c.cam)); doc.ents = doc.ents.filter(e => !(e.asset === 'camera' && old.has(e.id))); doc.cuts = [];
    const L = s.shots.map(x => ({ ...x, t: num(x.t, 0, 0, doc.dur) })).sort((a, b) => a.t - b.t);
    L.forEach((x, i) => { const a = find(x.of) || doc.ents.find(e => !e.set && e.color && e.asset !== 'camera'); if (!a) return; const cam = makeShot(doc, x.type in SHOTS ? x.type : 'medium', a, find(x.with), x.t, L[i + 1]?.t ?? doc.dur); doc.cuts.push({ id: uid(), t: i ? x.t : 0, cam: cam.id }); });
  }
  doc.ents.forEach(e => { e.keys = e.keys.filter(k => k.t <= doc.dur + 1e-3); e.blocks?.forEach(b => { b.dur = Math.min(b.dur, Math.max(.3, doc.dur - b.t)); }); }); doc.cuts = doc.cuts.filter(c => c.t < doc.dur);
  doc.sounds = (doc.sounds || []).filter(x => x.t < doc.dur - .05 && (!x.on || doc.ents.some(e => e.id === x.on))); doc.sounds.forEach(x => { x.dur = Math.min(x.dur, doc.dur - x.t); });
  return doc;
}
export function grip(asset, left) {
  const m = left ? -1 : 1, g = { pistol_1: { p: [.02 * m, .1, .03], e: [0, -90, 90] }, shotgun_1: { p: [.02 * m, .1, .03], e: [0, -90, 90] }, phone: { p: [0, .1, .04], e: [0, 0, 0] }, shield_round: { p: [.07 * m, .05, 0], e: [0, 90 * m, 0] } }[asset] || (byId[asset]?.held ? { p: [0, .09, .035], e: [90, 0, 0] } : { p: [0, .12, .1], e: [0, 0, 0] });
  const [x, y, z] = g.e.map(v => v * D / 2), c1 = Math.cos(x), c2 = Math.cos(y), c3 = Math.cos(z), s1 = Math.sin(x), s2 = Math.sin(y), s3 = Math.sin(z);
  return { p: g.p, q: [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3] };
}

// ---- ready-made scenes ------------------------------------------------------------------
export const SCENES = [
  { id: 'midnight', title: 'Midnight meeting', line: 'A detective waits on a wet street. Someone is late.', dur: 16, set: 'street', time: 'night', ground: 'wet', fog: .42,
    cast: [{ ref: 'd', asset: 'detective', x: 1.2, z: -4.6, facing: 60, look: 'm', style: 'slouch', marks: [{ t: 9.5, x: 3.1, z: -4.5, facing: 90 }], acts: [{ move: 'Look around', t: .4, dur: 4 }, { move: 'Point', t: 11.4, dur: 2.4 }] },
      { ref: 'm', asset: 'mob_boss', x: 13, z: -4.7, facing: -90, look: 'd', marks: [{ t: 9.5, x: 4.9, z: -4.6, facing: -90 }], acts: [{ move: 'Talk with gestures', t: 10, dur: 5.5 }], mood: 'angry' },
      { ref: 'c', asset: 'car_cop', x: -34, z: 1.8, facing: 90, marks: [{ t: 15.5, x: -5, z: 1.8 }] }],
    sounds: [{ sound: 'siren_2', on: 'c', t: 0, dur: 9, vol: .35 }, { sound: 'dog_4', t: 5.2, vol: .18 }],
    shots: [{ t: 0, type: 'wide', of: 'd' }, { t: 3.6, type: 'close', of: 'd' }, { t: 6, type: 'lead', of: 'm' }, { t: 9.6, type: 'two', of: 'm', with: 'd' }, { t: 12.4, type: 'over', of: 'm', with: 'd' }] },
  { id: 'raptor', title: 'Raptor chase', line: 'An explorer runs for it. The raptor is faster.', dur: 11, set: 'park', time: 'golden', fog: .3,
    cast: [{ ref: 'a', asset: 'adventurer', x: -11, z: 1, facing: 90, pace: 'run', mood: 'scared', marks: [{ t: 3.6, x: 1, z: 0 }, { t: 6.8, x: 11, z: 3.5 }], acts: [{ move: 'Stumble and recover', t: 7.2, dur: 1.6 }] },
      { ref: 'r', asset: 'velociraptor', x: -19, z: 0, facing: 90, pace: 'run', look: 'a', marks: [{ t: 4.2, x: -2.6, z: -.6 }, { t: 7.4, x: 7.4, z: 2.5 }], acts: [{ move: 'Velociraptor_Attack', t: 8, dur: 1.4 }] }],
    sounds: [{ sound: 'wild_2', on: 'r', t: .6, vol: 1 }, { sound: 'breath_4', on: 'a', t: 2.6, vol: .9 }, { sound: 'breath_4', on: 'a', t: 4.9, vol: .9 }, { sound: 'gasp_4', on: 'a', t: 7.2 }, { sound: 'bear_1', on: 'r', t: 8, vol: 1.4 }],
    shots: [{ t: 0, type: 'chase', of: 'r' }, { t: 2.4, type: 'track', of: 'a' }, { t: 5, type: 'lead', of: 'a' }, { t: 7.2, type: 'low', of: 'r' }] },
  { id: 'livingroom', title: 'Bad news', line: 'One of them has something to say. The other is not ready.', dur: 15, set: 'room', time: 'interior', fog: .15,
    cast: [{ ref: 't', asset: 'teen', x: -.2, z: -1.38, facing: 0, face: 'hold', look: 'b', acts: [{ move: 'Sit idle (chair)', t: 0, dur: 15, end: 1 }], moods: [{ mood: 'sad', t: 8, dur: 7 }] },
      { ref: 'b', asset: 'businesswoman', x: 3.4, z: 2, facing: 210, look: 't', marks: [{ t: 4, x: 1.2, z: .75, facing: 220 }], acts: [{ move: 'Talk with gestures', t: 4.6, dur: 5 }, { move: 'Cry', t: 10.6, dur: 4 }] }],
    sounds: [{ sound: 'sigh_3', on: 't', t: 8.2, vol: .8 }, { sound: 'cry_3', on: 'b', t: 10.8, dur: 4, vol: .7 }],
    shots: [{ t: 0, type: 'wide', of: 't' }, { t: 4.2, type: 'medium', of: 'b' }, { t: 7.6, type: 'close', of: 't' }, { t: 10.4, type: 'push', of: 'b' }] },
  { id: 'duel', title: 'Duel at sundown', line: 'Two swords, one dusty street.', dur: 12, set: 'desert', time: 'golden', fog: .4,
    cast: [{ ref: 's', asset: 'wasteland_survivor', x: -7, z: -.5, facing: 90, look: 'g', style: 'fight', marks: [{ t: 5.4, x: -.75, z: 0, facing: 90 }], acts: [{ move: 'Sword combo (three cuts)', t: 5.6, dur: 2.6 }, { move: 'Sword block', t: 8.4, dur: 1.2 }] },
      { ref: 'g', asset: 'gangster', x: 7, z: .3, facing: -90, look: 's', mood: 'angry', style: 'fight', marks: [{ t: 5.4, x: .75, z: 0, facing: -90 }], acts: [{ move: 'Sword block', t: 5.9, dur: 1.4 }, { move: 'Sword slash', t: 8.1, dur: 1.2 }, { move: 'Knockdown', t: 9.6, dur: 2.4, end: 1 }] },
      { ref: 'k1', asset: 'katana', hand: 's' }, { ref: 'k2', asset: 'sword', hand: 'g' }],
    shots: [{ t: 0, type: 'wide', of: 's' }, { t: 2.4, type: 'low', of: 'g' }, { t: 4.8, type: 'two', of: 's', with: 'g' }, { t: 9.4, type: 'crane', of: 'g' }] },
  { id: 'farm', title: 'Farmyard morning', line: 'A horse, a dog, and a very slow start.', dur: 14, set: 'farm', time: 'day', fog: .25,
    cast: [{ ref: 'e', asset: 'elder', x: -4, z: -3, facing: 60, style: 'slouch', look: 'h', marks: [{ t: 6, x: 1, z: -1.6, facing: 80 }], acts: [{ move: 'Wave', t: 7, dur: 3 }] },
      { ref: 'h', asset: 'horse', x: 12, z: -4, facing: -90, marks: [{ t: 8, x: 3.6, z: -1.6, facing: -90 }] }, { ref: 'p', asset: 'pug', x: -6, z: 0, facing: 90, pace: 'run', marks: [{ t: 3, x: 0, z: 1 }, { t: 5, x: 4, z: 1.6 }, { t: 7.5, x: 0, z: .4, facing: 100 }] }, { asset: 'sheep', x: 8, z: -7.5, facing: 200 }, { asset: 'cow', x: -11, z: -5.5, facing: 100, marks: [{ t: 13, x: -7, z: -5.3 }] }],
    sounds: [{ sound: 'hooves_5', on: 'h', t: .3, dur: 7.6, vol: .9 }, { sound: 'horse_1', on: 'h', t: 8.6 }, { sound: 'dog_6', on: 'p', t: 2.8 }, { sound: 'dog_3', on: 'p', t: 5.2 }, { sound: 'sheep_4', t: 6.6, vol: .3 }, { sound: 'cow_1', t: 11, vol: .6 }],
    shots: [{ t: 0, type: 'wide', of: 'e' }, { t: 4, type: 'track', of: 'p' }, { t: 7.2, type: 'medium', of: 'e' }, { t: 10, type: 'pull', of: 'h' }] },
  { id: 'hall', title: 'Something in the hall', line: 'A torch, a treasure, and far too many legs.', dur: 14, set: 'dungeon', time: 'interior', fog: .55,
    cast: [{ ref: 'x', asset: 'explorer', x: -7.5, z: .4, facing: 90, style: 'slouch', marks: [{ t: 7, x: 1.6, z: -.6, facing: 90 }], moods: [{ mood: 'scared', t: 8, dur: 6 }], acts: [{ move: 'Look around', t: 7, dur: 2 }, { move: 'Stumble and recover', t: 10.4, dur: 1.6 }], look: 's' },
      { ref: 't', asset: 'torch', hand: 'x' }, { ref: 's', asset: 'spider', x: 9, z: 1.4, facing: -100, look: 'x', marks: [{ t: 8, x: 8, z: 1 }, { t: 10.4, x: 3.7, z: -.4 }], acts: [{ move: 'Spider_Attack', t: 11, dur: 2 }] }],
    sounds: [{ sound: 'fire_3', on: 't', t: 0, vol: .9 }, { sound: 'gasp_2', on: 'x', t: 7.7 }, { sound: 'breath_1', on: 'x', t: 8.3, dur: 5.6, vol: 1 }, { sound: 'snake_1', on: 's', t: 10.9, vol: 1.2 }],
    shots: [{ t: 0, type: 'track', of: 'x' }, { t: 4, type: 'lead', of: 'x' }, { t: 7.4, type: 'close', of: 'x' }, { t: 9.2, type: 'chase', of: 's' }, { t: 11.4, type: 'high', of: 'x' }] },
];
export const HEARD = [[/thunder|storm/, 'storm', 0, .8], [/rain/, 'rain', 0, .9], [/wind|windy|gale/, 'wind', 0, .9], [/crowd|party|market|busy/, 'crowd', 0, .6], [/siren/, 'siren', 1, .5], [/explo|bomb/, 'explosion', 3, 1], [/scream/, 'scream', 3, 1, 1], [/laugh/, 'laugh', 2, .8, 1], [/phone rings|ringing/, 'phone', 1, .8], [/knock/, 'knock', 1, 1], [/applau/, 'applause', 2, .8], [/firework/, 'fireworks', 1, .8], [/church bell|bells/, 'churchbell', 1, .6], [/sea|ocean|beach|waves/, 'waves', 0, .9], [/river|stream/, 'stream', 0, .7], [/bark/, 'dog', 2, .9], [/howl|wolf|wolves/, 'wolf', 2, .6]];
export const stageScene = s => applySpec(blank(), s);

// ---- plain words to a scene, without any service -------------------------------------------
const words = d => [d.id.replace(/_|\d/g, ' '), d.name, d.tags || ''].join(' ').toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && !/^(the|car|officer|usa|animated|tall|walker|party|old|low|round|giant|long|wooden|stone|double|wall)$/.test(w) || w === 'car');
const PLACES = [['street', /street|city|alley|road|downtown|traffic|sidewalk|pavement/], ['room', /living ?room|room|house|home|apartment|kitchen|sofa|indoors|office/], ['farm', /farm|barn|field|ranch/], ['dungeon', /dungeon|castle|hall|crypt|cave|temple|throne/], ['desert', /desert|western|dune|dusty/], ['camp', /camp|forest|woods|jungle/], ['park', /park|garden|meadow|grass|clearing/], ['studio', /studio|green ?screen/]];
const TIME = [['night', /night|midnight|dark|moon/], ['golden', /sunset|sundown|golden|sunrise/], ['dusk', /dusk|twilight|evening/], ['overcast', /rain|overcast|cloud|grey|gray|gloomy|fog|mist/], ['day', /day|morning|noon|sunny|afternoon/]];
const VERBS = [[/danc/, 'Dance (groove)', 6, 1], [/argu|shout|yell/, 'Talk with gestures', 5, 1, 'angry'], [/talk|chat|speak|convers|tell|meet/, 'Talk with gestures', 5, 1], [/wav(e|es|ing)/, 'Wave', 3], [/laugh/, 'Laugh', 3, 1, 'happy'], [/cry|cries|weep/, 'Cry', 4, 0, 'sad'], [/sit|sits|sitting/, 'Sit idle (chair)', 30], [/fight|punch|brawl/, 'Punch combo (jab, cross, hook)', 2.5, 1, 'angry'], [/sword|duel/, 'Sword combo (three cuts)', 2.6, 1], [/shoot|gun|aim/, 'Pistol aim', 4], [/fall|die|dead|death/, 'Death (fall backward)', 30], [/jump/, 'Jump', 2.8], [/clap|applau/, 'Clap', 3], [/cheer|celebrat/, 'Cheer', 3, 1, 'happy'], [/phone|call/, 'Phone call', 6], [/point/, 'Point', 2.5], [/look(s|ing)? around|search/, 'Look around', 4], [/bow/, 'Bow', 2.5], [/pick/, 'Pick up (ground)', 3.4], [/sleep/, 'Sleep', 30]];
const COUNT = { a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, some: 3, several: 4, group: 4, crowd: 6 };
export function parseWords(text) {
  const s = ' ' + text.toLowerCase().replace(/[^a-z0-9' ]+/g, ' , ') + ' ', cast = [], seen = []; const spec = { title: text.trim().replace(/\s+/g, ' ').slice(0, 48), dur: 14, cast, shots: [] };
  spec.set = PLACES.find(p => p[1].test(s))?.[0] || 'park'; spec.time = TIME.find(p => p[1].test(s))?.[0] || (spec.set === 'room' || spec.set === 'dungeon' ? 'interior' : 'day'); if (/rain|wet/.test(s)) spec.ground = 'wet'; if (/fog|mist|smok/.test(s)) spec.fog = .65;
  if (/snow|winter/.test(s)) spec.ground = 'snow';
  const toks = s.trim().split(/\s+/), GEN = { people: 'athletic_man', person: 'athletic_man', man: 'athletic_man', guy: 'athletic_man', men: 'athletic_man', woman: 'businesswoman', women: 'businesswoman', friends: 'party_girl', friend: 'party_girl', child: 'schoolgirl', girl: 'schoolgirl', boy: 'athletic_man', kid: 'teen', kids: 'teen', car: 'car_normalcar1', dog: 'pug', dogs: 'pug', cop: 'police_officer_usa', police: 'police_officer_usa', ship: 'viking_boat', dinosaur: 'trex' };
  const pool = ['athletic_man', 'party_girl', 'teen', 'businesswoman', 'explorer', 'elder'];
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i], w1 = w.replace(/('s|s)$/, ''); let d = /^(cop|police)$/.test(w1) && /^cars?$/.test(toks[i + 1]) ? byId.car_cop : byId[GEN[w] || GEN[w1]]; if (d?.id === 'car_cop') i++;
    d ??= CATALOG.find(c => /human|creature|vehicle/.test(c.kind) && (words(c).includes(w) || w1.length > 2 && words(c).includes(w1))); if (!d) continue;
    let n = 1; for (let k = Math.max(0, i - 3); k < i; k++) n = COUNT[toks[k]] || (+toks[k] < 9 && +toks[k] > 0 ? +toks[k] : n); if (/^(the|he|she|him|her)$/.test(toks[i - 1]) && seen.includes(d.id)) continue; if (seen.includes(d.id) && !/^(a|an|another)$/.test(toks[i - 1])) continue; seen.push(d.id);
    for (let k = 0; k < Math.min(n, 6 - Math.min(5, cast.length)); k++) cast.push({ ref: 'c' + cast.length, asset: n > 1 && /people|friend|person|crowd/.test(w) ? pool[k % pool.length] : d.id, at: i });
  }
  if (!cast.length) cast.push({ ref: 'c0', asset: 'detective', at: 0 }, { ref: 'c1', asset: 'businesswoman', at: 1 });
  const N = cast.length, chase = /chas|run(s|ning)? (away )?from|flee|escap|hunt/.test(s), veh = c => byId[c.asset].kind === 'vehicle';
  if (chase && N > 1) { const swap = /from|flee|escap/.test(s) && !/chas/.test(s), lead = swap ? cast[0] : cast[1], hunter = swap ? cast[1] : cast[0]; cast.forEach((c, i) => { const a = c === lead ? 0 : c === hunter ? 1 : i; Object.assign(c, { x: -8 - a * 6, z: a % 2 ? .4 : 0, facing: 90, pace: 'run', marks: [{ t: 5, x: 3 - a * 3, z: 0 }, { t: 9, x: 16 - a * 3, z: 3 }] }); }); lead.mood = 'scared'; spec.shots = [{ t: 0, type: 'wide', of: lead.ref }, { t: 3, type: 'track', of: lead.ref }, { t: 6, type: 'chase', of: hunter.ref }, { t: 9, type: 'pull', of: lead.ref }]; }
  else {
    const live = cast.filter(c => !veh(c)), cars = cast.filter(veh); live.forEach((c, i) => { const n = live.length, a = (i / Math.max(1, n)) * 360 + 90, R = n < 2 ? 0 : .75 + n * .28 + Math.max(0, Math.max(...live.map(q => byId[q.asset].h || 1.75)) - 2) * .8; c.x = +(Math.sin(a * D) * R).toFixed(2); c.z = +((spec.set === 'street' ? -5 : 0) + Math.cos(a * D) * R * .6).toFixed(2); c.facing = n < 2 ? 0 : a + 180; if (n > 1) { c.look = live[(i + 1) % n].ref; } });
    const walk = /walk|enter|arriv|approach|come|stroll|run|sneak|creep/.exec(s); if (walk) { const c = live[0]; if (c) { const end = { t: 5, x: c.x, z: c.z, facing: c.facing }; c.x -= 7 * (Math.sign(c.x) || 1) * -1; c.facing = c.x > end.x ? -90 : 90; c.marks = [end]; if (/run/.test(s)) c.pace = 'run'; if (/sneak|creep/.test(s)) c.style = 'crouch'; } }
    const t0 = walk ? 5.4 : 1.2; for (const [re, move, dur, all, mood] of VERBS) { if (!re.test(s)) continue; const who = all ? live : live.slice(0, 1); who.forEach((c, i) => { if (byId[c.asset].kind !== 'human') return; (c.acts ??= []).push({ move, t: Math.min(12, t0 + (c.acts?.length || 0) * 3 + (/Talk/.test(move) ? i * dur * .8 : /Sword|Punch/.test(move) ? i * 1.4 : 0)), dur }); if (mood) c.mood = mood; }); }
    cars.forEach((c, i) => Object.assign(c, { x: -22 - i * 9, z: spec.set === 'street' ? 1.8 : 3.5, facing: 90, marks: [{ t: 9 + i, x: 14 - i * 9, z: spec.set === 'street' ? 1.8 : 3.5 }] }));
    const [a, b] = live.length ? live : cars; spec.shots = b ? [{ t: 0, type: 'wide', of: a.ref }, { t: 4, type: 'two', of: a.ref, with: b.ref }, { t: 7.5, type: 'over', of: b.ref, with: a.ref }, { t: 10.5, type: 'close', of: a.ref }] : [{ t: 0, type: 'wide', of: a.ref }, { t: 4.5, type: 'medium', of: a.ref }, { t: 9, type: 'orbit', of: a.ref }];
  }
  spec.sounds = HEARD.filter(([re]) => re.test(s)).map(([, sound, t, vol, who]) => ({ sound, t, vol, ...(who && cast[0] ? { on: cast[0].ref } : {}) }));
  return spec;
}
// what Claude is told, when the page may ask it
export function claudePrompt(text, doc) {
  const L = k => CATALOG.filter(c => c.kind === k).map(c => c.id + (c.kind === 'creature' ? '' : '')).join(' ');
  const now = doc && { sounds: (doc.sounds || []).filter(x => !x.set).map(x => ({ sound: x.snd, t: +x.t.toFixed(1), ...(x.on ? { on: x.on } : {}) })), title: doc.title, dur: doc.dur, set: doc.set, time: doc.env.time, cast: doc.ents.filter(e => !e.set && e.asset !== 'camera').map(e => ({ ref: e.id, asset: e.asset, name: e.name, x: +e.keys[0].x.toFixed(1), z: +e.keys[0].z.toFixed(1), marks: e.keys.slice(1).filter((k, i, a) => !k.r || i === a.length - 1).map(k => ({ t: +k.t.toFixed(1), x: +k.x.toFixed(1), z: +k.z.toFixed(1) })), acts: (e.blocks || []).filter(b => b.type === 'act').map(b => ({ move: b.clip, t: +b.t.toFixed(1), dur: +b.dur.toFixed(1) })) })), shots: doc.cuts.map(c => ({ t: c.t, name: doc.ents.find(e => e.id === c.cam)?.name })) };
  return `You are the first assistant director in a 3D scene-staging program. ${now ? 'Change the existing scene as the director asks. Return ONLY what changes: put existing people in cast with their exact ref and just the changed fields (marks and acts replace the old lists whole). Leave set out unless the place changes. Include shots only if the shots should change (they replace all old ones). The same goes for sounds.' : 'Stage a new scene from the director\'s words.'}
Answer with one JSON object:
{"title":str,"dur":seconds 4-60,"set":one of ${Object.keys(SETS).join('|')},"time":${Object.keys(TIMES).join('|')},"ground":${Object.keys(GROUNDS).join('|')},"fog":0-1,"remove":[ref],
"cast":[{"ref":short id,"asset":id,"name":str,"x":m,"z":m,"facing":deg,"look":ref,"face":"move"|"hold"|ref,"pace":"walk"|"run","style":${Object.keys(STYLES).join('|')},"mood":${Object.keys(MOODS).join('|')},"marks":[{"t":s,"x":m,"z":m,"facing":deg}],"acts":[{"move":exact name,"t":s,"dur":s}],"moods":[{"mood":str,"t":s,"dur":s}],"hand":ref of the person holding this prop}],
"shots":[{"t":s,"type":${Object.keys(SHOTS).join('|')},"of":ref,"with":ref}],
"sounds":[{"sound":kind,"t":s,"dur":s,"on":ref it comes from (leave out for everywhere),"vol":0-1.5}]}
Space: metres. The clear stage is x -10..10, z -3..5; scenery stands behind it at negative z; cameras look from +z. facing 0 = toward +z (camera), 90 = toward +x. In "street" the road runs along x at z -3..3 and people stand on the pavement at z -5. In "room" stay within x -4..4, z -.2..3; the sofa is at x -.2 z -1.4 facing 0.
marks = "be at this place at this time"; they walk about 1.35 m/s, run about 4, and set off in time to arrive. People who talk stand 1.2 to 1.8 m apart, facing each other, with look set. Start the first shot at t 0, cut every 2.5 to 5 s, begin wide.
People: ${L('human')}
Creatures: ${L('creature')}
Vehicles: ${L('vehicle')}
Props (small extra items only, the set is already dressed): ${CATALOG.filter(c => c.kind === 'prop' && /Objects|Hand|Furn/.test(c.group)).map(c => c.id).join(' ')}
Moves for people: ${ALL_MOVES.join('; ')}
Sounds (real recordings; footsteps, blows, gunshots, falls, engines and the background of each set are already automatic, so add only what the scene needs beyond those; no music exists): ${Object.keys(KINDS).filter(k => !/^step.*1$/.test(k)).join(' ')}
${now ? 'Scene now: ' + JSON.stringify(now) : ''}
The director says: ${JSON.stringify(text)}`;
}
