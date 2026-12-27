import assert from 'node:assert/strict'
import test from 'node:test'
import { diamond } from '../src/sim/Alley.ts'
import { mulberry32 } from '../src/sim/Noise.ts'
import { FEEL, Hand, wobble } from '../src/sim/Roll.ts'
import { Score, TURNS } from '../src/sim/Score.ts'

/** Knocks down the first `n` that are up. */
const knock = (s, n, cush = false) => { const ids = s.up.map(p => p.id); return s.judge({ down: ids.slice(0, n), cush, standing: diamond(ids.slice(n)) }) }
test('three balls a turn, and what is down stays down', () => { const s = new Score(1); assert.equal(knock(s, 4).next, false); assert.equal(s.up.length, 5); knock(s, 3); const v = knock(s, 1); assert.ok(v.next && !v.feat); assert.deepEqual(s.cards, [[8]]); assert.equal(s.up.length, 9); assert.equal(s.turn, 1) })
test('all nine down with balls to spare go back up', () => { const s = new Score(1); assert.equal(knock(s, 9).feat, 'flopper'); assert.equal(s.up.length, 9); knock(s, 5); const v = knock(s, 4); assert.equal(v.feat, 'spare'); assert.deepEqual(s.cards, [[18]]) })
test('the most there is', () => { const s = new Score(1); for (let i = 0; i < 18; i++) assert.equal(knock(s, 9).feat, 'flopper'); assert.ok(s.over); assert.deepEqual(s.total, [162]); assert.equal(s.hot[0], TURNS) })
test('the last of them with the last ball', () => { const s = new Score(1); knock(s, 4); knock(s, 4); assert.equal(knock(s, 1).feat, 'clear'); assert.equal(s.hot[0], 1) })
test('nothing at all is a duck, and a cush ball puts them back', () => { const s = new Score(1); knock(s, 0); assert.equal(knock(s, 6, true).count, 0); assert.equal(s.up.length, 9); assert.equal(knock(s, 0).feat, 'duck') })
test('everybody has six turns, whoever went first, and the most wins', () => {
  const s = new Score(3, 1), order = []
  while (!s.over) { order.push(s.who); if (s.turn === 5 && s.who === 0 && s.ball === 2) assert.ok(s.last); else assert.ok(!s.last); knock(s, s.who === 2 ? 2 : 1) }
  assert.deepEqual(order.slice(0, 9), [1, 1, 1, 2, 2, 2, 0, 0, 0]); assert.equal(order.length, 54); assert.equal(s.winner, 2); assert.deepEqual(s.total, [18, 18, 36])
})
test('a draw has no winner', () => { const s = new Score(2); while (!s.over) knock(s, 1); assert.equal(s.winner, undefined) })

/** A finger going through these places, in pixels with y going up, a sixtieth of a second apart. */
const flick = (points, ms = 1 / 60) => { const h = new Hand(); let t = 1, [x, y] = points[0]; h.start(t); for (const [a, b] of points.slice(1)) { t += ms; const r = h.move(t, (a - x) / FEEL.hand, (b - y) / FEEL.hand, 0.7); if (r) return r; x = a; y = b } return h.end(t + 0.005) }
const line = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => [from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n])
test('a flick rolls it, harder when it is faster', () => { const soft = flick(line([0, 0], [0, 160], 16)), hard = flick(line([0, 0], [0, 160], 5)); assert.ok(soft.speed > 1.5 && hard.speed > soft.speed + 1.5, `${soft.speed} ${hard.speed}`); assert.equal(soft.angle, 0) })
test('pulling back and flicking the other way gives a slight angle, that way', () => { const back = line([0, 0], [-40, -90], 20), r = flick([...back, ...line([-40, -90], [40, 90], 9).slice(1)]); assert.ok(r.angle > 0.04 && r.angle < 0.13, String(r.angle)) })
test('a slow finger only carries it along the line', () => { assert.equal(flick(line([0, 0], [120, 30], 60)), undefined); const h = new Hand(); h.start(0); h.move(0.5, 0.3, 0, 0.7); assert.ok(Math.abs(h.x - 0.21) < 1e-9); assert.equal(h.end(0.9), undefined) })
test('hands are less steady when they are quicker', () => { const spread = speed => { const r = mulberry32(3); let s = 0; for (let i = 0; i < 4000; i++) s += wobble({ x: 0, angle: 0, speed }, r).angle ** 2; return Math.sqrt(s / 4000) }; assert.ok(spread(8.5) > spread(2.2) * 3); assert.ok(spread(2.2) < 0.007) })
