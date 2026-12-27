import assert from 'node:assert/strict'
import test from 'node:test'
import { matches } from './bots.mjs'

test('Hard beats Medium and Medium beats Easy, most of the time', async () => {
  const n = 6, all = await matches([['medium', 'easy'], ['hard', 'medium']].flatMap(([a, b]) => Array.from({ length: n }, (_, i) => [a, b, i + 1]))), wins = l => l.filter(m => m.winner === 0).length
  assert.ok(wins(all.slice(0, n)) >= 4, `medium ${wins(all.slice(0, n))}`); assert.ok(wins(all.slice(n)) >= 4, `hard ${wins(all.slice(n))}`)
})
