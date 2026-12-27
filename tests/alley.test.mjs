import assert from 'node:assert/strict'
import test from 'node:test'
import { Alley, BALL, HALF, HOMES, PIT, RULES, diamond, ready, trial } from '../src/sim/Alley.ts'
import { mulberry32 } from '../src/sim/Noise.ts'
import { wobble } from '../src/sim/Roll.ts'

await ready()
test('nine pins stand by themselves: they settle within a pixel or so, and then stay exactly there', () => {
  const a = new Alley(), places = () => a.pins.map(p => ({ ...p.body.translation() })); for (let i = 0; i < 300; i++) a.step(); const settled = places(); for (let i = 0; i < 1200; i++) a.step()
  assert.deepEqual(a.down, []); assert.deepEqual(places(), settled); settled.forEach((at, id) => assert.ok(Math.hypot(at.x - HOMES[id].x, at.z - HOMES[id].z) < 0.006, `pin ${id}`)); a.free()
})
test('the ball never leaves the alley, or goes through anything, at top speed', () => {
  for (const [x, angle] of [[0, 0], [0.5, 0.16], [-0.5, -0.16], [0.4, -0.16], [0.06, 0]]) { const a = new Alley(); a.roll({ x, angle, speed: 99 }); let quickest = 0; while (!a.done) { a.step(); const { x: bx, y, z } = a.ball.translation(), v = a.ball.linvel(); quickest = Math.max(quickest, Math.hypot(v.x, v.z)); assert.ok(Math.abs(bx) < HALF - BALL + 0.02 && z > PIT && y > BALL - 0.02, `${x} ${angle}: ${bx} ${y} ${z}`) } assert.ok(quickest < RULES.fast + 1); a.free() }
})
test('the same ball at the same pins always does the same thing', () => { const roll = { x: 0.07, angle: 0.004, speed: 4.4 }, a = trial(diamond(), roll), b = trial(diamond(), roll); assert.deepEqual(a, b); const c = trial(a.standing, { ...roll, x: -0.1 }); assert.deepEqual(c, trial(b.standing, { ...roll, x: -0.1 })) })
test('off the side first is a cush ball, and off the side afterwards is not', () => { assert.ok(trial(diamond(), { x: 0.5, angle: 0.1, speed: 5 }).cush); assert.ok(!trial(diamond(), { x: 0.06, angle: 0, speed: 5 }).cush) })
test('a ball down the edge misses, and every pin is still where it was', () => { const r = trial(diamond(), { x: 0.55, angle: 0, speed: 3 }); assert.deepEqual(r.down, []); assert.equal(r.standing.length, 9) })
test('a good line gets all nine about one time in six, and a small mistake costs a pin or two', () => {
  const random = mulberry32(9), rolls = (x, n) => Array.from({ length: n }, () => trial(diamond(), wobble({ x, angle: 0, speed: 4.6 }, random)).down.length), mean = l => l.reduce((a, b) => a + b, 0) / l.length
  const good = [...rolls(0.07, 45), ...rolls(-0.07, 45)], nines = good.filter(n => n === 9).length / good.length
  assert.ok(nines > 0.05 && nines < 0.35, `all nine ${nines}`); assert.ok(mean(good) > 6 && mean(rolls(0.12, 30)) > 4.5)
})
