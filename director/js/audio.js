// Sound: what is heard when, played live with the stage and mixed the same way into the film.
import { KINDS, CLIPS } from './soundlist.js';
import { byId } from './catalog.js';
import { sampleBake, clamp, smooth } from './motion.js';

// ---- the library ----
const ALSO = { gunshot: 'gun shot fire bang', pistol: 'gun gunshot shoot revolver', rifle: 'gun gunshot shoot', shotgun: 'gun gunshot shoot', machinegun: 'gun gunshot shoot automatic', reload: 'gun click cock', carpass: 'traffic drive', engine: 'car motor', rev: 'car', carstart: 'car ignition', skid: 'car brakes', siren: 'police ambulance emergency', thunder: 'storm lightning', crowd: 'people chatter walla party restaurant', birdsong: 'birds forest morning', crickets: 'night insects', waves: 'sea beach', stream: 'river water', fire: 'campfire crackle flame', swordclash: 'sword metal knife', whoosh: 'swing swish', punch: 'fight hit impact', slap: 'fight', bodyfall: 'fall drop', thump: 'fall impact', dog: 'bark', growl: 'dog monster', wild: 'lion roar monster', bear: 'monster roar', knock: 'door', slam: 'door', creak: 'door hinge', phone: 'telephone', typing: 'keyboard computer', tap: 'water sink', splash: 'water', applause: 'clapping audience', cheer: 'crowd audience', elevator: 'elevator', hooves: 'horse gallop', subway: 'metro', plane: 'jet aircraft', wolf: 'howl', rooster: 'cockerel chicken', glassbreak: 'window smash bottle' };
export const SND = Object.create(null), GROUPS = ['Weather', 'Nature', 'City', 'People', 'Animals', 'Home', 'Action', 'Steps'];
for (const k in CLIPS) { const [name, group, loop, reach] = KINDS[k], L = CLIPS[k]; for (const [n, dur, title, by, src] of L) { const id = `${k}_${n}`; SND[id] = { id, k, name: L.length > 1 ? `${name} ${n}` : name, group, loop, reach, dur, title, by, src, find: `${name} ${title} ${group} ${ALSO[k] || ''}`.toLowerCase() }; } }
export const takes = k => Object.values(SND).filter(s => s.k === k);
export const nameOf = id => SND[id]?.name || 'Missing sound';
export const from = s => s.mine ? 'Your own sound' : `“${s.title}”, recorded by ${s.by}. ${/^oga:/.test(s.src) ? 'OpenGameArt' : 'Freesound ' + s.src}, free to use (CC0).`;
export function addMine({ id, name, dur, data }) { return SND[id] = { id, k: 'mine', name, group: 'Mine', loop: 0, reach: 5, dur, title: name, mine: 1, data, find: name.toLowerCase() }; }
const roll = (s, n) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 9973) % n; };
const one = (k, seed) => { const n = CLIPS[k]?.length; return n ? `${k}_${CLIPS[k][roll(seed, n)][0]}` : null; };
export const newSound = (doc, snd, t, o = {}) => { const s = SND[snd]; return { id: 's' + Math.random().toString(36).slice(2, 9), snd, t: +t.toFixed(3), dur: +Math.max(.1, Math.min(doc.dur - t, s.loop ? 999 : s.dur)).toFixed(3), ...(s.loop ? { loop: 1 } : {}), ...o }; };

// ---- what a place sounds like ----
export function ambience(doc) {
  const N = doc.env, dark = /night|dusk/.test(N.time), L = [], bed = (snd, vol = 1, o = {}) => L.push(newSound(doc, snd, 0, { vol, set: 1, ...o })), all = a => doc.ents.filter(e => e.set && a.test(e.asset));
  switch (doc.set) {
    case 'street': bed(N.ground === 'wet' ? 'traffic_1' : dark ? 'traffic_4' : 'traffic_3', .8); break;
    case 'room': bed('clock_4', .6, { on: all(/^bookcase/)[0]?.id }); break;
    case 'park': bed(dark ? 'crickets_2' : 'birdsong_2', .8); break;
    case 'farm': bed(dark ? 'crickets_3' : 'birdsong_4', .8); if (!dark) L.push(newSound(doc, 'rooster_1', Math.min(1.2, doc.dur / 3), { vol: .5, set: 1, on: all(/barn/)[0]?.id })); break;
    case 'desert': bed('wind_2', .8); break;
    case 'dungeon': bed('drip_3', .5, { loop: 1, dur: doc.dur }); all(/torch/).forEach((e, i) => bed(i % 2 ? 'fire_1' : 'fire_3', .8, { on: e.id })); break;
    case 'camp': bed(dark ? 'crickets_4' : 'birdsong_1', .7); all(/fire/).forEach(e => bed('fire_3', 1, { on: e.id })); break;
  }
  return L.map(s => { if (!s.on) delete s.on; return s; });
}
export function setAmbience(doc) { doc.sounds = [...(doc.sounds || []).filter(s => !s.set), ...ambience(doc)]; return doc; }
// keep sounds inside the scene when its length changes; beds that ran to the end still do
export function fitSounds(doc, was) { doc.sounds = (doc.sounds || []).filter(s => s.t < doc.dur - .05); for (const s of doc.sounds) s.dur = s.loop && s.t + s.dur >= was - .06 ? doc.dur - s.t : Math.min(s.dur, doc.dur - s.t); }

// ---- sounds that movement makes ----
export const FEET = { asphalt: 'concrete', wet: 'concrete', studio: 'stone', stone: 'stone', wood: 'wood', sand: 'sand', dirt: 'dirt', grass: 'grass', snow: 'snow' };
// seconds into the move: [when, sound, level, only if someone is within reach]
const SWING = ['whoosh_2', 'whoosh_3', 'whoosh_4', 'whoosh_6', 'whoosh_8', 'whoosh_10'], CLASH = ['swordclash_1', 'swordclash_6'], FALL = ['bodyfall_1', 'thump_3', 'thump_5'];
export const MOVES = {
  Punch: [[.24, SWING, .5], [.33, 'punch', .9, 1]], 'Punch combo (jab, cross, hook)': [[.06, SWING, .4], [.13, 'punch', .8, 1], [.3, SWING, .4], [.37, 'punch', .9, 1]],
  'Front kick': [[.42, SWING, .6], [.55, 'punch', 1, 1]], 'Roundhouse kick': [[.38, SWING, .7], [.52, 'punch', 1, 1]],
  'Sword slash': [[.3, SWING, .8], [.42, CLASH, .9, 1]], 'Sword combo (three cuts)': [[.1, SWING, .7], [.2, CLASH, .8, 1], [.85, SWING, .7], [.95, CLASH, .9, 1], [1.38, SWING, .8], [1.48, CLASH, .9, 1]],
  'Pistol fire': [[.04, 'pistol', 1]], 'Rifle fire (single)': [[.04, 'rifle', 1]], 'Rifle reload': [[.35, ['reload_2'], .9]], 'Throw grenade': [[.7, SWING, .5]],
  Clap: [[.57, ['clap_3'], .7]], 'Take a picture': [[.7, ['camera_3', 'camera_4'], .8]], 'Open door': [[.8, 'dooropen', .8]],
  Knockdown: [[.62, FALL, .9]], 'Death (fall forward)': [[.72, FALL, .9]], 'Death (fall backward)': [[.78, FALL, .9]], 'Shot in the chest': [[1.55, FALL, .8]], 'Forward roll': [[.42, FALL, .4]], 'Dive into water': [[1.15, ['splash_6'], 1]],
};
const DURING = { 'Write on the board': ['writing_2', .7] };
export const SUGGEST = [[/Laugh/, ['laugh', 'crowd']], [/Cry/, ['cry', 'sigh']], [/Cheer/, ['cheer', 'yell']], [/Clap/, ['applause']], [/Punch|kick|Hit/, ['punch', 'slap', 'yell']], [/Sword/, ['swordclash', 'whoosh']], [/fire|aim|reload/i, ['pistol', 'rifle', 'shotgun', 'machinegun', 'reload']], [/Death|Knock|Shot|Stumble/, ['scream', 'gasp', 'bodyfall']], [/door|Push/, ['dooropen', 'doorclose', 'creak', 'knock']], [/Phone|Text/, ['phone']], [/Take cover|Look/, ['breath', 'gasp']], [/Sleep/, ['snore']], [/Use/, ['typing', 'keys']], [/Attack|Bite/i, ['growl', 'bear', 'wild']]];
const MOTOR = { car_sportscar: ['engine_4', .9], bus: ['engine_5', 1], schoolbus: ['engine_5', 1], ambulance: ['engine_5', .8], tank2: ['engine_3', 1.3] };
const motorOf = a => /^car_/.test(a) || MOTOR[a] ? MOTOR[a] || ['engine_1', .8] : null;

// Everything to be heard in this document: [{key, snd, t0, t1, vol, loop, on | at, fin, fout, rate(t), swell(t), feet}]
export function voices(doc, stage) {
  const out = [], M = doc.mix || {}, end = doc.dur;
  for (const s of doc.sounds || []) if (SND[s.snd] && !s.off) out.push({ key: s.id, snd: s.snd, t0: s.t, t1: Math.min(end, s.t + s.dur), vol: s.vol ?? 1, loop: !!s.loop, on: s.on, at: s.at, fin: s.fin ?? (s.loop ? .4 : 0), fout: s.fout ?? (s.loop ? .4 : .02) });
  if (!stage) return out;
  const bodies = [...stage.views.values()].filter(v => v.bake), P = {}, Q = {};
  for (const v of bodies) {
    const e = v.e; if (e.attach || e.quiet) continue;
    if (M.steps !== false && v.bake.steps) { const k = 'step' + (FEET[doc.env.ground] || 'stone') + '1'; for (const s of v.bake.steps) out.push(stepVoice(s, k, e, s.t)); }
    const mo = M.engines !== false && v.kind === 'vehicle' && motorOf(e.asset);
    if (mo) out.push({ key: e.id + '-motor', snd: mo[0], t0: 0, t1: end, vol: mo[1], loop: true, on: e.id, fin: .15, fout: .3, motor: 1, rate: t => .85 + clamp(sampleBake(v.bake, t, P).v, 0, 30) * .035, swell: t => .4 + .6 * smooth(sampleBake(v.bake, t, P).v, 0, 9) });
    if (M.moves !== false && v.model) for (const b of e.blocks || []) {
      if (b.type !== 'act') continue; const c = v.model.clip(b.clip), sp = b.speed || 1; if (!c) continue;
      if (DURING[b.clip]) out.push({ key: b.id + '-d', snd: DURING[b.clip][0], t0: b.t, t1: Math.min(end, b.t + b.dur), vol: DURING[b.clip][1], loop: true, on: e.id, fin: .15, fout: .15 });
      if (MOVES[b.clip]) for (let n = 0; n < 200; n++) {
        const at = b.t + n * c.dur / sp; if (n && (!c.loop || at > b.t + b.dur)) break;
        MOVES[b.clip].forEach(([x, k, vol, near], i) => { const t = at + x / sp; if (x > c.dur + .3 || t > b.t + b.dur || t > end) return; if (near && !withinReach(v, bodies, t, P, Q)) return; const seed = b.id + n + '.' + i, snd = Array.isArray(k) ? k[roll(seed, k.length)] : one(k, seed); if (SND[snd]) out.push({ key: `${b.id}-${n}-${i}`, snd, t0: t, t1: Math.min(end, t + SND[snd].dur), vol, on: e.id, fin: 0, fout: .02 }); });
      }
    }
  }
  return out.sort((a, b) => a.t0 - b.t0);
}
export const stepVoice = (s, k, e, t) => { const snd = one(k, e.id + s.n), soft = e.style === 'crouch' ? .3 : 1; return { key: `${e.id}-f${s.n}`, snd, t0: t, t1: t + SND[snd].dur, vol: soft * (s.land > .4 ? 1.5 : .22 + .3 * smooth(s.v, .2, 1.4) + .5 * smooth(s.v, 1.6, 4.5)), at: [s.x, s.y, s.z], feet: e.id, fin: 0, fout: .02 }; };
function withinReach(v, all, t, P, Q) { sampleBake(v.bake, t, P); const sn = Math.sin(P.yaw), cs = Math.cos(P.yaw); return all.some(o => { if (o === v || o.kind === 'vehicle') return false; sampleBake(o.bake, t, Q); const x = Q.x - P.x, z = Q.z - P.z, d = Math.hypot(x, z); return d < 1.9 && x * sn + z * cs > d * .3; }); }

// How a sound at p reaches a camera at c looking along q: quieter with distance, left or right by where it is
export function hear(p, c, q, reach) {
  const x = p[0] - c.x, y = p[1] - c.y, z = p[2] - c.z, d = Math.hypot(x, y, z), rx = 1 - 2 * (q.y * q.y + q.z * q.z), ry = 2 * (q.x * q.y + q.z * q.w), rz = 2 * (q.x * q.z - q.y * q.w);
  return { gain: Math.pow(reach / Math.max(reach, d), .85), pan: clamp((x * rx + y * ry + z * rz) / Math.max(d, .01), -1, 1) * .8 * smooth(d, .1, 1.5) };
}

// ---- getting recordings ----
const cache = new Map(); let tick = 0; const dec = () => dec.c ??= new OfflineAudioContext(2, 1, 48000);
const bytes = async s => s.data ? s.data.slice(0) : globalThis.PACK ? globalThis.PACK(`sounds/${s.id}.mp3`) : fetch(`assets/sounds/${s.id}.mp3`).then(r => { if (!r.ok) throw new Error('Could not load ' + s.id); return r.arrayBuffer(); });
export function load(id) {
  let c = cache.get(id); if (c) { c.use = ++tick; return c.job; } const s = SND[id]; if (!s) return Promise.resolve(null);
  c = { use: ++tick, job: bytes(s).then(b => dec().decodeAudioData(b)).then(b => c.buf = b).catch(e => { console.warn('No sound:', s.name, e); c.bad = true; return null; }) }; cache.set(id, c);
  if (cache.size > 90) [...cache].filter(([k, v]) => v.buf && !keep.has(k)).sort((a, b) => a[1].use - b[1].use).slice(0, 25).forEach(([k]) => cache.delete(k)); return c.job;
}
let keep = new Set(); const ready = id => cache.get(id)?.buf;
// a bed that repeats without a seam: its tail is folded into its head
function seamless(id) {
  const c = cache.get(id), b = c.buf; if (c.loop) return c.loop; const s = SND[id], n = b.length, f = Math.floor(Math.min(n * .2, b.sampleRate * (s.loop ? 1.2 : .02))), o = new AudioBuffer({ length: n - f, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
  for (let ch = 0; ch < b.numberOfChannels; ch++) { const a = b.getChannelData(ch), d = o.getChannelData(ch); d.set(a.subarray(0, n - f)); for (let i = 0; i < f; i++) { const u = i / f * Math.PI / 2; d[i] = a[i] * Math.sin(u) + a[n - f + i] * Math.cos(u); } } return c.loop = o;
}
// one playing sound; the same wiring is used live and in the film
function voice(ctx, to, v, when, into) {
  const src = new AudioBufferSourceNode(ctx, { buffer: v.loop ? seamless(v.snd) : ready(v.snd), loop: !!v.loop }), env = new GainNode(ctx, { gain: 0 }), g = new GainNode(ctx, { gain: 1 }), p = new StereoPannerNode(ctx), left = v.t1 - v.t0 - into, B = src.buffer.duration; src.connect(env).connect(g).connect(p).connect(to);
  const a = env.gain, end = when + left, fi = Math.max(v.fin || 0, into > .001 ? .03 : .002), fo = Math.min(Math.max(.01, v.fout || 0), left * .5), full = into < fi ? v.vol * into / fi : 0; a.setValueAtTime(into > .001 ? 0 : full, when); a.linearRampToValueAtTime(v.vol, when + Math.min(fi, left * .5)); a.setValueAtTime(v.vol, Math.max(when + Math.min(fi, left * .5), end - fo)); a.linearRampToValueAtTime(0, end);
  if (v.loop) src.start(when, into % B); else if (into < B) src.start(when, into); src.stop(end + .02); return { v, src, env, g, p, base: when - into };
}
const master = (ctx, to) => { const c = new DynamicsCompressorNode(ctx, { threshold: -4, knee: 3, ratio: 16, attack: .002, release: .12 }); c.connect(to); return c; };

// ---- live ----
export class Sound {
  constructor(app) {
    this.app = app; this.on = new Map(); this.list = []; this.rev = -1; let p = {}; try { p = JSON.parse(localStorage.getItem('firsttake.sound') || '{}'); } catch { } this.level = p.level ?? .8; this.muted = !!p.muted;
    const wake = () => { this.start(); }; for (const n of ['pointerdown', 'keydown', 'click']) addEventListener(n, wake, { capture: true, passive: true });
  }
  start() { if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C({ latencyHint: 'interactive' }); this.out = new GainNode(this.ctx, { gain: this.muted ? 0 : this.level }); this.out.connect(this.ctx.destination); this.bus = master(this.ctx, this.out); }
  volume(level, muted = this.muted) { this.level = level; this.muted = muted; this.out?.gain.setTargetAtTime(muted ? 0 : level * level * 1.25, this.ctx.currentTime, .02); try { localStorage.setItem('firsttake.sound', JSON.stringify({ level, muted })); } catch { } }
  touch() { this.rev = -1; }
  refresh() { const st = this.app.stage(); if (this.rev === st.rev && this.doc === this.app.doc) return; this.rev = st.rev; this.doc = this.app.doc; this.list = voices(this.app.doc, st); keep = new Set(this.list.map(v => v.snd)); if (this.ctx) for (const id of keep) load(id); this.fetched = !!this.ctx; }
  ears() { const st = this.app.stage(), id = st.camAt(this.app.t), v = id && this.app.view !== 'shot' ? st.views.get(id) : id && st.views.get(this.app.lensId() || id); return v ? { pos: v.st.pos, q: v.st.q } : { pos: st.eye.position, q: st.eye.quaternion }; }
  where(v) { if (v.on) { const o = this.app.stage().views.get(v.on); if (!o) return null; const p = o.root.position; return [p.x, p.y + (o.size?.y || 1) * (o.e.scale || 1) * .6, p.z]; } return v.at || null; }
  space(n, E, now, quick) { const v = n.v, p = this.where(v), H = p ? hear(p, E.pos, E.q, SND[v.snd].reach) : { gain: 1, pan: 0 }, k = quick ? .001 : .05, L = v.live; const sw = L ? L.swell() : v.swell?.(this.app.t) ?? 1; n.g.gain.setTargetAtTime(H.gain * sw, now, k); n.p.pan.setTargetAtTime(H.pan, now, k); if (v.rate) n.src.playbackRate.setTargetAtTime(L ? L.rate() : v.rate(this.app.t), now, .08); if (quick) { n.g.gain.value = H.gain * sw; n.p.pan.value = H.pan; } }
  end(key, n, now) { this.on.delete(key); n.env.gain.cancelScheduledValues(now); n.env.gain.setTargetAtTime(0, now, .015); try { n.src.stop(now + .09); } catch { } }
  // called after every drawn frame
  frame() {
    const app = this.app, ctx = this.ctx; if (!ctx || ctx.state !== 'running' || app.busy) { if (app.busy && this.on.size) this.hush(); return; } this.refresh(); if (!this.fetched) { this.fetched = true; for (const id of keep) load(id); }
    const now = ctx.currentTime, t = app.t, st = app.stage(), want = new Map(), E = this.ears();
    if (app.playing) for (const v of this.list) { if (v.t0 > t + .08) break; if (v.t1 <= t + .01 || v.feet && st.live.has(v.feet) || v.motor && st.live.has(v.on)) continue; if (app.stopAt != null && v.t0 >= app.stopAt) continue; want.set(v.key, v); }
    for (const [id, p] of app.puppets) { const o = st.views.get(id), mo = o?.kind === 'vehicle' && app.doc.mix?.engines !== false && motorOf(o.asset); if (!mo) continue; const s = p.sim?.s; (keep.has(mo[0]) || load(mo[0])); want.set(id + '-hand', { key: id + '-hand', snd: mo[0], t0: t, t1: t + 600, vol: mo[1], loop: true, on: id, fin: .1, fout: .1, rate: 1, live: { rate: () => .85 + clamp(p.sim?.s.v || 0, 0, 30) * .035, swell: () => .4 + .6 * smooth(p.sim?.s.v || 0, 0, 9) } }); }
    for (const [key, n] of [...this.on]) { const v = want.get(key); if (!v) { if (!n.v.free) this.end(key, n, now); else if (now > n.stop) this.on.delete(key); continue; } if (n.v !== v && !v.live && (n.v.snd !== v.snd || n.v.vol !== v.vol || n.v.t0 !== v.t0 || n.v.t1 !== v.t1 || n.v.on !== v.on || n.v.fin !== v.fin || n.v.fout !== v.fout || n.v.loop !== v.loop) || !v.live && Math.abs(now - n.base - (t - v.t0)) > (v.loop ? 1e9 : .14)) { this.end(key, n, now); continue; } if (!v.live && n.v !== v) n.v = v; }
    for (const [key, v] of want) { if (this.on.has(key) || !ready(v.snd)) continue; const lead = Math.max(0, v.t0 - t), into = v.live ? 0 : Math.max(0, t - v.t0); if (!v.loop && into > SND[v.snd].dur - .02) continue; const n = voice(ctx, this.bus, v, now + lead + .005, into); this.on.set(key, n); this.space(n, E, now, true); }
    for (const n of this.on.values()) this.space(n, E, now);
  }
  hush() { const now = this.ctx?.currentTime || 0; for (const [k, n] of [...this.on]) this.end(k, n, now); }
  // a foot landing while someone is in the director's hand
  foot(id, s) { const app = this.app, e = app.doc.ents.find(x => x.id === id); if (!this.ctx || app.doc.mix?.steps === false || !e || e.quiet) return; const k = 'step' + (FEET[app.doc.env.ground] || 'stone') + '1', v = stepVoice(s, k, e, 0); if (!ready(v.snd)) { for (const c of takes(k)) load(c.id); return; } v.free = 1; const now = this.ctx.currentTime, n = voice(this.ctx, this.bus, v, now, 0); n.stop = now + v.t1 + .1; this.on.set('live' + ++tick, n); this.space(n, this.ears(), now, true); }
  // listen to one recording on its own
  async listen(id, done) { this.start(); const was = this.solo; this.quiet(); if (was?.id === id) return; const me = this.solo = { id, done }; const b = await load(id); if (this.solo !== me) return; if (!b) { this.app.toast('That sound did not load. Check the connection and try again.'); this.quiet(); return; } me.src = new AudioBufferSourceNode(this.ctx, { buffer: b }); me.src.connect(this.bus); me.src.onended = () => { if (this.solo === me) this.quiet(); }; me.src.start(); }
  quiet() { const s = this.solo; this.solo = null; if (!s) return; try { s.src?.stop(); } catch { } s.done?.(); }
}
export const peaks = (id, n) => { const c = cache.get(id), b = c?.buf; if (!b) return null; const key = 'p' + n; if (c[key]) return c[key]; const a = b.getChannelData(0), o = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 0; const s = Math.floor(i / n * a.length), e = Math.floor((i + 1) / n * a.length), st = Math.max(1, (e - s) >> 6); for (let j = s; j < e; j += st) m = Math.max(m, Math.abs(a[j])); o[i] = m; } return c[key] = o; };

// ---- the film's own mix ----
// Walks the scene once to learn where everything is, then mixes it all in one go.
export async function mixdown(app, tell = () => false) {
  const st = app.stage(), doc = app.doc, L = voices(doc, st), RATE = 48000, HZ = 30; if (!L.length) return null; await Promise.all([...new Set(L.map(v => v.snd))].map(load));
  const use = L.filter(v => cache.get(v.snd)?.buf && v.t0 < doc.dur), missing = new Set(L.filter(v => !cache.get(v.snd)?.buf).map(v => nameOf(v.snd))), n = Math.ceil(doc.dur * HZ), rows = use.map(() => []), ears = { where: Sound.prototype.where, app }, t0 = app.t, was = app.busy; app.busy = true;
  try {
    for (let i = 0; i <= n; i++) {
      const t = Math.min(doc.dur, i / HZ); st.pose(t); const id = st.camAt(t), c = id ? st.views.get(id).st : { pos: st.eye.position, q: st.eye.quaternion };
      use.forEach((v, k) => { if (t < v.t0 - 1 / HZ || t > v.t1 + 1 / HZ) return; const p = ears.where(v), H = p ? hear(p, c.pos, c.q, SND[v.snd].reach) : { gain: 1, pan: 0 }; rows[k].push([t, H.gain * (v.swell?.(t) ?? 1), H.pan, v.rate?.(t)]); });
      if (i % 30 === 29) { if (tell(i / n)) return null; await new Promise(r => setTimeout(r)); }
    }
  } finally { app.busy = was; app.t = t0; }
  const ctx = new OfflineAudioContext(2, Math.ceil(doc.dur * RATE), RATE), bus = master(ctx, ctx.destination);
  use.forEach((v, k) => { const N = voice(ctx, bus, v, v.t0, 0), R = rows[k]; if (!R.length) return; const put = (p, c) => { p.setValueAtTime(R[0][c], Math.max(0, R[0][0] - .001)); for (const r of R) p.linearRampToValueAtTime(r[c], r[0] + .001); }; put(N.g.gain, 1); put(N.p.pan, 2); if (v.rate) put(N.src.playbackRate, 3); });
  const b = await ctx.startRendering(); let pk = 0; for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); for (let i = 0; i < a.length; i++) pk = Math.max(pk, Math.abs(a[i])); } if (pk > .97) for (let c = 0; c < 2; c++) { const a = b.getChannelData(c), g = .97 / pk; for (let i = 0; i < a.length; i++) a[i] *= g; } b.missing = [...missing]; b.count = use.length; b.peak = pk; return b;
}
export function wav(b) { const n = b.length, v = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }; w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true); const A = b.getChannelData(0), B = b.getChannelData(1); for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, clamp(A[i], -1, 1) * 32767, true); v.setInt16(46 + i * 4, clamp(B[i], -1, 1) * 32767, true); } return new Blob([v.buffer], { type: 'audio/wav' }); }
export async function soundCodec() { if (!('AudioEncoder' in window)) return null; for (const [m, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) { const c = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }; try { if ((await AudioEncoder.isConfigSupported(c)).supported) return [m, c]; } catch { } } return null; }
export async function encodeSound(b, cfg, mux) {
  let bad = null; const enc = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: e => { bad = e; } }); enc.configure(cfg); const N = 4800, A = b.getChannelData(0), B = b.getChannelData(1);
  for (let i = 0; i < b.length; i += N) { const n = Math.min(N, b.length - i), d = new Float32Array(n * 2); d.set(A.subarray(i, i + n)); d.set(B.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: d }); enc.encode(a); a.close(); if (bad) throw bad; if (enc.encodeQueueSize > 40) await new Promise(r => setTimeout(r, 2)); }
  await enc.flush(); if (bad) throw bad; enc.close();
}
