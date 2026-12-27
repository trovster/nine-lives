import assert from 'node:assert/strict'
import test from 'node:test'
import { ready, trial } from '../src/sim/Alley.ts'
import { understand } from '../src/sim/Duel.ts'
import { mulberry32 } from '../src/sim/Noise.ts'
import { wobble } from '../src/sim/Roll.ts'
import { Score } from '../src/sim/Score.ts'

await ready()
test('two devices agree all the way through a match', () => {
  const random = mulberry32(4), a = new Score(2, 1), b = new Score(2, 1), post = m => understand(JSON.parse(JSON.stringify(m)))
  while (!a.over) { const { roll } = post({ roll: wobble({ x: (random() - 0.5) * 0.4, angle: 0, speed: 3 + random() * 4 }, random) }), here = trial(a.up, roll), there = trial(b.up, roll); assert.deepEqual(there.down, here.down); const { outcome } = post({ outcome: here }); a.judge(outcome); b.judge(outcome); assert.deepEqual(b.cards, a.cards); assert.deepEqual(b.up, a.up) }
  assert.ok(b.over)
})
test('nonsense from the other device is ignored', () => {
  for (const m of [{}, { roll: {} }, { roll: { x: 'a', angle: 1, speed: 1 } }, { outcome: { down: [9], standing: [] } }, { outcome: { down: [1, 1], standing: [] } }, { outcome: { down: [0], standing: [{ id: 0, x: 0, z: 0, q: { y: 0, w: 1 } }] } }, { outcome: { down: [], standing: [null] } }, { outcome: { down: [], standing: [{ id: 1, x: NaN, z: 0, q: {} }] } }, { start: {} }, { pause: 3 }]) assert.deepEqual(understand(m), {}, JSON.stringify(m))
  const { roll } = understand({ roll: { x: 50, angle: -9, speed: 1e9 } }); assert.ok(Math.abs(roll.x) < 0.6 && roll.angle > -0.2 && roll.speed < 9)
})
