import test from 'node:test'; import assert from 'node:assert/strict';
import { pathAt, bake, sampleBake, Puppet, setMark, writeTake, simplify, Sim, NCH, SR } from '../js/motion.js';
const prof = { nat: 1.35, hop: true }, M = { walkV: 1.35, runV: 4, walkS: 1.4, runS: 2.8 };
const K = (t, x, z, o = {}) => ({ t, x, y: 0, z, ...o });

test('an actor waits, then arrives on the mark on time', () => {
  const k = [K(0, 0, 0, { yaw: 0 }), K(6, 2.7, 0, { yaw: 0 })];
  assert.equal(pathAt(k, 2, prof).x, 0); assert.ok(Math.abs(pathAt(k, 6, prof).x - 2.7) < 1e-9);
  let max = 0; for (let t = 0; t < 6; t += .01) max = Math.max(max, (pathAt(k, t + .01, prof).x - pathAt(k, t, prof).x) / .01);
  assert.ok(max > 1.2 && max < 1.8, `walks at a walking pace, got ${max}`);
});
test('a short deadline makes them run', () => {
  const b = bake([K(0, 0, 0, { yaw: 0 }), K(2, 7, 0)], 3, { kind: 'walk', metrics: M, prof });
  assert.ok(sampleBake(b, 1).run > .8); assert.ok(sampleBake(b, 2.9).w < .05, 'and then stops');
});
test('feet cover the ground the body covers', () => {
  const b = bake([K(0, 0, 0, { yaw: Math.PI / 2 }), K(8, 8, 0)], 8, { kind: 'walk', metrics: M, prof: { nat: 1.0 } });
  const a = sampleBake(b, 3), c = sampleBake(b, 5), dist = c.x - a.x, cyc = c.phase - a.phase;
  assert.ok(Math.abs(cyc * 1.4 - dist) < .12, `${cyc * 1.4} m of stride over ${dist} m of ground`);
});
test('they face the way they go, then turn to the facing of the mark', () => {
  const b = bake([K(0, 0, 0, { yaw: 0 }), K(4, 4, 0, { yaw: 0 })], 6, { kind: 'walk', metrics: M, prof });
  assert.ok(Math.abs(sampleBake(b, 3).yaw - Math.PI / 2) < .1); assert.ok(Math.abs(sampleBake(b, 5.9).yaw) < .05);
});
test('marks that follow each other are walked through without stopping', () => {
  const b = bake([K(0, 0, 0, { yaw: 0 }), K(2, 0, 3), K(4, 3, 3)], 5, { kind: 'walk', metrics: M, prof });
  assert.ok(sampleBake(b, 2).v > 1, `speed at the corner ${sampleBake(b, 2).v}`);
});
test('a big height change is a jump', () => {
  const k = [K(0, 0, 0), { t: 3, x: 2, y: 1.2, z: 0 }]; let air = 0; for (let t = 0; t < 3; t += .02) air += pathAt(k, t, prof).air;
  assert.ok(air > 10 && air < 60); assert.ok(Math.abs(pathAt(k, 3, prof).y - 1.2) < 1e-6);
});
test('a puppet reaches the cursor, walking when near and running when far', () => {
  for (const [d, run] of [[.6, false], [9, true]]) {
    const p = new Puppet('walk', M, K(0, 0, 0, { yaw: 0 })); let ran = false, n = 0;
    do { p.step(1 / 60, { x: d, z: 0 }); ran ||= p.sim.s.run > .8; } while (p.busy && ++n < 1200);
    assert.ok(Math.abs(p.p.x - d) < .06, `ends at ${p.p.x}`); assert.equal(ran, run);
  }
});
test('a lifted puppet falls and lands when let go', () => {
  const p = new Puppet('walk', M, K(0, 0, 0)); for (let i = 0; i < 60; i++) p.step(1 / 60, { x: 0, z: 0 }, { lift: 2 });
  assert.ok(p.p.y > 1.8 && p.sim.s.air > .9); let landed = 0; for (let i = 0; i < 120; i++) { p.step(1 / 60, { x: 0, z: 0 }); landed = Math.max(landed, p.sim.s.land); }
  assert.equal(p.p.y, 0); assert.ok(landed > .8);
});
test('cars never slide sideways', () => {
  const p = new Puppet('wheel', { wheelbase: 2.6 }, K(0, 0, 0, { yaw: 0 })); let worst = 0;
  for (let i = 0; i < 600; i++) { const { x, z } = p.p; p.step(1 / 60, { x: 12, z: 8 }); const dx = p.p.x - x, dz = p.p.z - z, d = Math.hypot(dx, dz); if (d > .01) worst = Math.max(worst, Math.abs(dx * Math.cos(p.sim.s.yaw) - dz * Math.sin(p.sim.s.yaw)) / d); }
  assert.ok(worst < .1, `sideways share ${worst}`); assert.ok(p.left < .6, `stops ${p.left} m away`);
});
test('a recorded take replays where it was performed', () => {
  const p = new Puppet('walk', M, K(0, 0, 0, { yaw: 0 })), take = [];
  for (let i = 0; i <= 240; i++) { const t = i / 60; p.step(1 / 60, { x: Math.sin(t) * 3, z: t }); if (i % 2 == 0) take.push({ t: 1 + t, x: p.p.x, y: p.p.y, z: p.p.z, yaw: p.sim.s.yaw }); }
  const keys = writeTake([K(0, 0, 0, { yaw: 0 }), K(3, 9, 9)], 1, take, 'a'); assert.ok(!keys.some(k => k.x === 9)); assert.ok(keys.length < take.length);
  const b = bake(keys, 6, { kind: 'walk', metrics: M, prof });
  for (const k of take) { const s = sampleBake(b, k.t); assert.ok(Math.hypot(s.x - k.x, s.z - k.z) < .04); }
});
test('a mark set inside a take bends it, and outside adds a stop', () => {
  const take = Array.from({ length: 60 }, (_, i) => ({ t: i / 15, x: i / 15, y: 0, z: 0, r: 'a' })); setMark(take, 2, { x: 2, y: 0, z: 1 });
  assert.ok(Math.abs(pathAt(take, 2, prof).z - 1) < .05); assert.ok(Math.abs(pathAt(take, 0, prof).z) < .01);
  const k = [K(0, 0, 0)]; setMark(k, 2, { x: 1, y: 0, z: 0 }); setMark(k, 2.02, { x: 3, y: 0, z: 0 }); assert.equal(k.length, 2); assert.equal(k[1].x, 3);
});
test('baking is repeatable and quick', () => {
  const k = [K(0, 0, 0, { yaw: 0 }), K(30, 20, 9), K(60, 0, 0)], t = performance.now(), a = bake(k, 60, { kind: 'walk', metrics: M, prof }), ms = performance.now() - t;
  assert.deepEqual(a.data, bake(k, 60, { kind: 'walk', metrics: M, prof }).data); assert.ok(ms < 150, `${ms} ms`); assert.ok(a.data.every(Number.isFinite)); assert.equal(a.data.length, (60 * SR + 1) * NCH);
});

// a stand-in body: feet swing half a stride each way and stay down for the first half of their cycle
const S0 = 1.4, feet = (s, k, o) => { const p = ((s.phase + k / 2) % 1 + 1) % 1; o.x = k ? -.1 : .1; o.z = s.w * (p < .5 ? S0 / 4 - p * S0 * .94 : -S0 / 4 + (p - .5) * S0); o.on = p < .5; return o; };
const F = { ...M, feet, stride: () => S0 }, footAt = (s, k) => { const o = feet(s, k, {}), n = 'f' + k, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw); return { x: s.x + cs * o.x + sn * o.z + s[n + 'x'], z: s.z + cs * o.z - sn * o.x + s[n + 'z'], on: o.on }; };
test('a planted foot does not move while the body walks over it', () => {
  const b = bake([K(0, 0, 0, { yaw: Math.PI / 2 }), K(6, 8, 0)], 7, { kind: 'walk', metrics: F, prof }); let worst = 0, n = 0;
  for (let t = 2; t < 4; t += 1 / SR) { const s = sampleBake(b, t), q = sampleBake(b, t + 1 / SR); for (const k of [0, 1]) { const a = footAt(s, k), c = footAt(q, k), late = ((q.phase + k / 2) % 1 + 1) % 1; if (a.on && c.on && late > .05 && late < .45) { worst = Math.max(worst, Math.hypot(a.x - c.x, a.z - c.z) * SR); n++; } } }
  assert.ok(n > 50); assert.ok(worst < .02, `slides at ${worst} m/s`);
});
test('turning on the spot takes steps, and the feet end up under the body', () => {
  const b = bake([K(0, 0, 0, { yaw: 0 }), K(1, 0, 0, { yaw: 2.4 })], 5, { kind: 'walk', metrics: F, prof }); let lift = 0; for (let t = 0; t < 4; t += 1 / SR) { const s = sampleBake(b, t); lift = Math.max(lift, s.f0h, s.f1h); assert.ok(Math.min(s.f0h, s.f1h) < 1e-6, 'one foot stays down'); }
  const e = sampleBake(b, 4.9); assert.ok(lift > .02, `lifted ${lift}`); assert.ok(Math.hypot(e.f0x, e.f0z) < .07 && Math.hypot(e.f1x, e.f1z) < .07);
});
