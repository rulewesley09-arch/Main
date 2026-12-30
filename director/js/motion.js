// Movement: where a thing is at time t, and how its body gets there.
// No three.js here, so it can be tested on its own. The same Sim runs live under the
// cursor and when a take is baked, so what you act out is what plays back.
export const SR = 60;                      // bake rate
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (v, a = 0, b = 1) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
const damp = (k, dt) => 1 - Math.exp(-k * dt);

// ---- path ---------------------------------------------------------------
// keys: {t,x,y,z,yaw?,r?,a?}. Keys that share r belong to one recorded take and are dense.
// Everything else is a mark: the actor leaves in time to arrive at a natural pace.
const sameTake = (a, b) => a.r != null && a.r === b.r;
export function travelTime(a, b, nat) {
  const gap = b.t - a.t; if (!nat) return gap;
  const d = Math.hypot(b.x - a.x, b.z - a.z, (b.y - a.y) * .5);
  return d < .02 ? Math.min(gap, .5) : Math.min(gap, d / nat + .45);
}
const flows = (a, b, nat) => a && b && !sameTake(a, b) && travelTime(a, b, nat) >= (b.t - a.t) * .97 && Math.hypot(b.x - a.x, b.z - a.z) > .05;
function ease(u, r0, r1) {                 // constant speed with ramps of width r0 / r1
  const v = 1 / (1 - r0 / 2 - r1 / 2);
  if (r0 && u < r0) return v * u * u / (2 * r0);
  if (r1 && u > 1 - r1) return 1 - v * (1 - u) * (1 - u) / (2 * r1);
  return v * (u - r0 / 2);
}
const cr = (p0, p1, p2, p3, u) => { const a = (p2 - p0) / 2, b = (p3 - p1) / 2, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * a + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * b; };

export function findKey(keys, t) { let lo = 0, hi = keys.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; keys[m].t <= t ? lo = m : hi = m - 1; } return lo; }

// prof: {nat: natural speed or 0 for "use the whole gap", hop: true if it can jump up and down}
export function pathAt(keys, t, prof, o = {}) {
  const i = findKey(keys, t), a = keys[i], b = keys[i + 1];
  o.x = a.x; o.y = a.y; o.z = a.z; o.yaw = a.yaw ?? null; o.air = 0; o.dense = false; o.i = i; o.u = 0;
  if (!b || t <= a.t) { o.air = a.a && b ? 1 : 0; return o; }
  if (sameTake(a, b)) {
    const u = (t - a.t) / (b.t - a.t);
    o.x = lerp(a.x, b.x, u); o.y = lerp(a.y, b.y, u); o.z = lerp(a.z, b.z, u);
    if (a.yaw != null && b.yaw != null) o.yaw = a.yaw + wrap(b.yaw - a.yaw) * u;
    o.air = a.a ? 1 : 0; o.dense = true; o.u = u; return o;
  }
  const T = travelTime(a, b, prof.nat), t0 = b.t - T;
  if (t <= t0) return o;
  const L = keys[i - 1], R = keys[i + 2], inFlow = flows(L, a, prof.nat) && flows(a, b, prof.nat), outFlow = flows(a, b, prof.nat) && flows(b, R, prof.nat);
  const ramp = prof.nat ? Math.min(.35 / T, .45) : .3;
  const u = o.u = ease((t - t0) / T, inFlow ? 0 : ramp, outFlow ? 0 : ramp);
  const p0 = inFlow ? L : a, p3 = outFlow ? R : b;
  if (inFlow || outFlow) {                 // round the corner instead of stopping on it
    const ext = (k, m, n) => 2 * m[k] - n[k];
    o.x = cr(inFlow ? p0.x : ext('x', a, b), a.x, b.x, outFlow ? p3.x : ext('x', b, a), u);
    o.z = cr(inFlow ? p0.z : ext('z', a, b), a.z, b.z, outFlow ? p3.z : ext('z', b, a), u);
  } else { o.x = lerp(a.x, b.x, u); o.z = lerp(a.z, b.z, u); }
  const dy = b.y - a.y;
  if (prof.hop && Math.abs(dy) > .5) {     // jump up at the end of the move, or down at the start of it
    const H = Math.min(T, .55 + Math.abs(dy) * .12), up = dy > 0, s = up ? b.t - H : t0;
    const h = clamp((t - s) / H);
    o.y = lerp(a.y, b.y, up ? 1 - (1 - h) ** 2 : h * h) + (h > 0 && h < 1 ? .35 * 4 * h * (1 - h) : 0);
    o.air = h > 0 && h < 1 ? 1 : 0;
  } else o.y = lerp(a.y, b.y, u);
  o.yaw = null;                            // facing follows the move until it ends
  return o;
}

// ---- body ---------------------------------------------------------------
// One sample of body state. Order matters: it is stored in a flat array.
export const CH = ['x', 'y', 'z', 'yaw', 'phase', 'v', 'w', 'run', 'lx', 'lz', 'shuffle', 'air', 'land', 'leanF', 'leanS', 'steer', 'roll', 'vy', 'f0x', 'f0z', 'f0a', 'f0h', 'f1x', 'f1z', 'f1a', 'f1h'];
export const NCH = CH.length;
// metrics: {walkV, runV, walkS, runS} speeds in m/s and strides in metres per cycle
export class Sim {
  constructor(kind, metrics = {}) { this.kind = kind; this.m = { walkV: 1.35, runV: 4, walkS: 1.4, runS: 2.8, turn: 9, ...metrics }; this.s = {}; }
  reset(p) {
    for (const c of CH) this.s[c] = 0;
    Object.assign(this.s, { x: p.x, y: p.y, z: p.z, yaw: p.yaw ?? 0 });
    this.vx = this.vz = this.pv = 0; this.rev = false; this.still = 9; this.airT = 0; this.ft = [{ on: 0, st: 0 }, { on: 0, st: 0 }]; return this;
  }
  // carry on from a baked moment, so taking hold of someone mid-stride does not reset them
  adopt(b) {
    const s = this.s; for (const c of CH) if (c !== 'x' && c !== 'y' && c !== 'z' && Number.isFinite(b[c])) s[c] = b[c];
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw); this.vx = (sn * s.lz + cs * s.lx) * s.v; this.vz = (cs * s.lz - sn * s.lx) * s.v; this.pv = s.v * s.lz; return this;
  }
  // Each foot stays where it lands until it lifts. m.feet says where the animation puts it;
  // f0x.. hold how far the leg must reach from there, and how high a settling step lifts it.
  plant(dt, air) {
    const s = this.s, m = this.m, k = m.scale || 1, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), P = this.fp ??= {}, max = .36 * k;
    for (let i = 0; i < 2; i++) {
      const f = this.ft[i], n = 'f' + i, o = this.ft[1 - i]; m.feet(s, i, P);
      const X = s.x + (cs * P.x + sn * P.z) * k, Z = s.z + (cs * P.z - sn * P.x) * k; let ox = s[n + 'x'], oz = s[n + 'z'], oa = s[n + 'a'], h = 0;
      const stand = s.w < .15;
      if (air) { f.on = f.st = 0; const q = Math.exp(-10 * dt); ox *= q; oz *= q; oa *= q; }
      else if (f.st > 0) {                 // a small step back under the body
        f.st -= dt / .27; const u = clamp(1 - f.st), g = 1 - smooth(u); ox = f.ox * g; oz = f.oz * g; oa = f.oa * g; h = Math.sin(Math.PI * u) * f.h; if (f.st <= 0) { f.st = 0; f.on = 0; h = 0; }
      } else if (P.on || stand) {
        if (!f.on) { if (!f.seen) f.seen = 1; else this.onstep?.(i, X + ox, Z + oz, s); f.on = 1; f.x = X + ox; f.z = Z + oz; f.a = s.yaw + oa; }
        ox = f.x - X; oz = f.z - Z; oa = wrap(f.a - s.yaw); const d = Math.hypot(ox, oz), lim = d > max ? max / d : 1;
        if (lim < 1) { ox *= lim; oz *= lim; f.x = X + ox; f.z = Z + oz; } if (Math.abs(oa) > .9) { oa = clamp(oa, -.9, .9); f.a = s.yaw + oa; }
        if (stand && !o.st && (d > .06 * k || Math.abs(oa) > .4)) { const e = s['f' + (1 - i) + 'x'], g = s['f' + (1 - i) + 'z']; if (!o.on || d >= Math.hypot(e, g) - .02 || Math.abs(oa) > .4) { f.st = 1; f.ox = ox; f.oz = oz; f.oa = oa; f.h = clamp(d * .3 / k + Math.abs(oa) * .05, .025, .07) * k; } }
      } else { f.on = 0; const q = Math.exp(-13 * dt); ox *= q; oz *= q; oa *= q; }
      s[n + 'x'] = ox; s[n + 'z'] = oz; s[n + 'a'] = oa; s[n + 'h'] = h;
    }
  }
  step(dt, p) {
    const s = this.s, m = this.m, walker = this.kind === 'walk';
    const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, d = Math.hypot(dx, dz), k = damp(22, dt);
    this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k;
    const v = Math.hypot(this.vx, this.vz), dir = Math.atan2(this.vx, this.vz), yaw0 = s.yaw;
    s.x = p.x; s.y = p.y; s.z = p.z; s.vy += (dy / dt - s.vy) * damp(10, dt);

    // facing
    if (p.dense && p.yaw != null && p.face == null) s.yaw += wrap(p.yaw - s.yaw) * damp(40, dt);
    else if (this.kind === 'wheel') {
      if (v < .1) this.still += dt; else { if (this.still > .12) this.rev = Math.abs(wrap(dir - s.yaw)) > 2.2; this.still = 0; s.yaw += wrap(dir + (this.rev ? Math.PI : 0) - s.yaw) * (1 - Math.exp(-d / (m.wheelbase || 2) * 1.3)); }
      if (v < .02 && p.yaw != null && !p.dense) s.yaw += wrap(p.yaw - s.yaw) * damp(3, dt);
    } else {
      const want = p.face != null ? p.face : v > .12 ? dir : p.yaw;
      if (want != null) { const e = wrap(want - s.yaw), lim = m.turn * (m.feet && v < .3 ? .5 : 1) * dt; s.yaw += clamp(e * damp(m.turn * 1.2, dt), -lim, lim); }
    }
    const rate = wrap(s.yaw - yaw0) / dt;
    s.yaw = wrap(s.yaw);

    // gait: the feet cover exactly the ground the body covers
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), fwd = this.vx * sn + this.vz * cs, side = this.vx * cs - this.vz * sn;
    const inv = v > .05 ? 1 / v : 0, kd = damp(14, dt);
    s.lz += ((v > .05 ? fwd * inv : 1) - s.lz) * kd; s.lx += (side * inv - s.lx) * kd;
    s.w = walker ? smooth(v, .02, m.walkV * .55) : smooth(v, .05, m.walkV);
    s.run = smooth(v, m.walkV * 1.3, lerp(m.walkV, m.runV, .72));
    const onGround = !p.air, stride = (m.stride ? m.stride(s) * (m.scale || 1) : lerp(m.walkS, m.runS, s.run)) * lerp(.4, 1, s.w);
    s.shuffle += ((walker && !m.feet && v < .25 && Math.abs(rate) > .5 && onGround ? 1 : 0) - s.shuffle) * damp(8, dt);
    if (onGround) s.phase += (v > .02 ? v * dt / stride : 0) + s.shuffle * (1 - s.w) * dt * clamp(Math.abs(rate) / 2.2, .5, 1.6);
    if (v < .02 && s.shuffle < .02 && s.w < .01) s.phase = Math.round(s.phase * 2) / 2;   // always set off from a clean step
    s.phase %= 1024;

    // weight
    const acc = clamp((fwd - this.pv) / dt, -12, 12); this.pv = fwd;
    const fk = damp(7, dt), bank = clamp(v * rate, -14, 14);
    s.leanF += (clamp(acc * .035 + fwd * .012, -.22, .26) - s.leanF) * fk;
    s.leanS += (clamp(-bank * .022, -.3, .3) - s.leanS) * fk;
    s.steer += (clamp(v > .3 ? Math.atan2(rate * (m.wheelbase || 2.6), fwd || 1) : 0, -.6, .6) - s.steer) * damp(9, dt);
    s.roll += fwd * dt;
    if (p.air) { this.airT += dt; s.land = 0; } else if (this.airT > .12) { s.land = 1; this.airT = 0; } else this.airT = 0;
    s.air += ((p.air ? 1 : 0) - s.air) * damp(p.air ? 12 : 16, dt); s.land = Math.max(0, s.land - dt / .55);
    s.v = v; if (m.feet && walker) this.plant(dt, !!p.air); return s;
  }
  write(out, i) { const s = this.s; for (let c = 0; c < NCH; c++) out[i * NCH + c] = s[CH[c]]; }
}

// opts: {kind, metrics, prof, faceAt(t,x,z) -> yaw | null}
export function bake(keys, dur, { kind, metrics, prof, faceAt }) {
  const n = Math.ceil(dur * SR) + 1, out = new Float32Array(n * NCH), sim = new Sim(kind, metrics), p = {};
  pathAt(keys, 0, prof, p); if (p.yaw == null) p.yaw = keys[0].yaw ?? 0;
  if (faceAt) { const f = faceAt(0, p.x, p.z); if (f != null) p.yaw = f; }
  const steps = []; sim.reset(p); sim.write(out, 0);
  for (let i = 1; i < n; i++) {
    const t = i / SR; sim.onstep = (n, x, z, s) => steps.push({ t, n: steps.length, x, y: p.y, z, v: s.v, land: s.land }); pathAt(keys, t, prof, p); p.face = faceAt ? faceAt(t, p.x, p.z) : null;
    sim.step(1 / SR, p); sim.write(out, i);
  }
  return { data: out, n, steps };
}
const ANG = { yaw: 1 };
export function sampleBake(b, t, o = {}) {
  const f = clamp(t * SR, 0, b.n - 1), i = Math.min(Math.floor(f), b.n - 2 < 0 ? 0 : b.n - 2), u = f - i, A = i * NCH, B = Math.min(i + 1, b.n - 1) * NCH, d = b.data;
  for (let c = 0; c < NCH; c++) { const n = CH[c]; o[n] = ANG[n] ? d[A + c] + wrap(d[B + c] - d[A + c]) * u : lerp(d[A + c], d[B + c], u); }
  if (Math.abs(d[B + 4] - d[A + 4]) > 1) o.phase = d[A + 4];
  return o;
}

// ---- hands-on driving: chase the cursor like a real body would -----------
export class Puppet {
  constructor(kind, metrics, start) { this.kind = kind; this.sim = new Sim(kind, metrics).reset(start).adopt(start); this.sim.s.yaw = start.yaw || 0; this.p = { x: start.x, y: start.y, z: start.z, yaw: start.yaw || 0, air: 0, dense: false }; this.v = { x: this.sim.vx, z: this.sim.vz }; this.speed = kind === 'wheel' ? this.sim.s.v || 0 : 0; this.vy = 0; this.floor = start.y; }
  // target {x,z}, opts {max, lift, floorAt(x,z,y), face, gravity}
  step(dt, target, o = {}) {
    const p = this.p, m = this.sim.m, dx = target.x - p.x, dz = target.z - p.z, dist = Math.hypot(dx, dz);
    this.left = dist;
    if (this.kind === 'wheel') {
      const s = this.sim.s, want = Math.atan2(dx, dz); let e = wrap(want - s.yaw);
      if (dist > .6 && this.rev == null) this.rev = Math.abs(e) > 2.1 && dist < 9;
      if (dist < .3) this.rev = null;
      if (this.rev) e = wrap(e + Math.PI);
      const goal = dist < .25 ? 0 : clamp(dist * 1.4, 0, (o.max || 16) * (this.rev ? .3 : 1)) * clamp(1.25 - Math.abs(e), .3, 1);
      const V = this.speed = (this.speed || 0) + clamp(goal - (this.speed || 0), -16 * dt, 6 * dt);
      const yaw = s.yaw + clamp(e, -1, 1) * clamp(V * dt / Math.min((m.wheelbase || 2.6) * .9, Math.max(.5, dist * .45)), 0, .12), g = this.rev ? -1 : 1;
      p.x += Math.sin(yaw) * V * dt * g; p.z += Math.cos(yaw) * V * dt * g; p.yaw = yaw; p.dense = true; p.y = o.floorAt ? o.floorAt(p.x, p.z, p.y) : p.y;
      this.busy = V > .05 && dist > .25; this.sim.step(dt, p); return p;
    }
    const goal = dist < .02 ? 0 : clamp(dist * 3.2, 0, o.max || m.runV * 1.25), ux = dist ? dx / dist : 0, uz = dist ? dz / dist : 0;
    const ax = ux * goal - this.v.x, az = uz * goal - this.v.z, al = Math.hypot(ax, az), lim = (this.kind === 'fly' ? 14 : 11 * Math.max(1, m.walkV / 1.35)) * dt, q = al > lim ? lim / al : 1;
    this.v.x += ax * q; this.v.z += az * q; p.x += this.v.x * dt; p.z += this.v.z * dt;
    if (o.lift != null) { p.y += (o.lift - p.y) * damp(14, dt); this.vy = 0; p.air = this.kind === 'walk' && p.y > (o.floorAt ? o.floorAt(p.x, p.z, p.y) : 0) + .12 ? 1 : 0; }
    else if (this.kind === 'walk') {
      if (o.jump && !p.air) { this.vy = 4.4; p.air = 1; }
      const f = o.floorAt ? o.floorAt(p.x, p.z, p.y) : 0;
      if (p.air || p.y > f + .55) { p.air = 1; this.vy -= 13 * dt; p.y += this.vy * dt; if (p.y <= f && this.vy < 0) { p.y = f; p.air = 0; this.vy = 0; } }
      else p.y += (f - p.y) * damp(16, dt);
    }
    p.yaw = null; p.face = o.face ?? null;
    this.busy = dist > .04 || Math.hypot(this.v.x, this.v.z) > .06 || !!p.air;
    this.sim.step(dt, p); return p;
  }
}

// ---- editing a path -----------------------------------------------------
// Put a mark at t. Inside a recorded take the take bends to pass through it.
export function setMark(keys, t, v, eps = .08) {
  const i = findKey(keys, t), a = keys[i], b = keys[i + 1];
  if (b && sameTake(a, b)) {
    const u = (t - a.t) / (b.t - a.t || 1), dx = v.x - lerp(a.x, b.x, u), dy = v.y - lerp(a.y, b.y, u), dz = v.z - lerp(a.z, b.z, u);
    for (const k of keys) if (k.r === a.r) { const w = smooth(1.2 - Math.abs(k.t - t), 0, 1.2); k.x += dx * w; k.y += dy * w; k.z += dz * w; }
    return a;
  }
  const near = keys.find(k => Math.abs(k.t - t) < eps);
  if (near) { Object.assign(near, v); return near; }
  const k = { t, ...v }; keys.push(k); keys.sort((p, q) => p.t - q.t); return k;
}
// Replace whatever was between t0 and t1 with a recorded take.
export function writeTake(keys, t0, take, id) {
  const t1 = take[take.length - 1].t, out = keys.filter(k => k.t < t0 - 1e-3 || k.t > t1 + 1e-3);
  return [...out, ...simplify(take).map(k => ({ ...k, r: id }))].sort((a, b) => a.t - b.t);
}
// Thin the recording where it moves in a straight line at an even speed.
export function simplify(ks, tol = .012) {
  if (ks.length < 3) return ks; const keep = new Uint8Array(ks.length); keep[0] = keep[ks.length - 1] = 1; const st = [[0, ks.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let w = 0, wi = -1;
    for (let i = a + 1; i < b; i++) {
      const u = (ks[i].t - ks[a].t) / (ks[b].t - ks[a].t), e = c => Math.abs(lerp(ks[a][c], ks[b][c], u) - ks[i][c]);
      const q = Math.max(Math.hypot(e('x'), e('y'), e('z')), ks[i].yaw != null ? Math.abs(wrap(ks[a].yaw + wrap(ks[b].yaw - ks[a].yaw) * u - ks[i].yaw)) * .3 : 0, (ks[i].a || 0) !== (ks[a].a || 0) ? 1 : 0, ks[i].q && ks[a].q ? 1 - Math.abs(ks[i].q.reduce((s, v, n) => s + v * ks[a].q[n], 0)) > 2e-5 ? .02 : 0 : 0);
      if (q > w) { w = q; wi = i; }
    }
    if (w > tol) { keep[wi] = 1; st.push([a, wi], [wi, b]); }
  }
  return ks.filter((_, i) => keep[i]);
}
