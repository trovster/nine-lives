// Whole matches between computers: node tests/bots.mjs [matches]. Prints what each scores in a turn, how often it gets all nine with one ball, and who beats whom.
import { fork } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { BALLS, Score } from '../src/sim/Score.ts'
import { ready, trial } from '../src/sim/Alley.ts'
import { mulberry32 } from '../src/sim/Noise.ts'
import { RIVALS, decide } from '../src/sim/Rival.ts'
import { wobble } from '../src/sim/Roll.ts'

/** Somebody who has just picked it up: knows to aim beside the front pin, and is all over the place. */
export const PLAYERS = { ...RIVALS, casual: { thinks: 1, unsteady: 2, off: 0.06, speed: 4.4 } }
export async function match(a, b, seed) {
  await ready(); const random = mulberry32(seed), s = new Score(2, seed % 2), sides = [PLAYERS[a], PLAYERS[b]], got = { floppers: 0, fresh: 0, cush: 0, balls: 0 }
  while (!s.over) { const p = sides[s.who], full = s.up.length === 9, v = s.judge(trial(s.up, wobble(decide(s.up, p, random), random, p.unsteady))); got.balls++; if (full) got.fresh++; if (v.feat === 'flopper') got.floppers++; if (v.cush) got.cush++ }
  return { total: s.total, winner: s.winner, ...got }
}
/** Shares matches out between processes, without using them all. */
export async function matches(jobs, most = Math.max(2, Math.min(6, availableParallelism() - 3))) {
  const queue = jobs.map((job, i) => ({ job, i })), out = []
  await Promise.all(Array.from({ length: Math.min(most, jobs.length) }, () => new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker']), next = () => { const q = queue.shift(); if (q) child.send(q); else { child.disconnect(); done() } }
    child.on('message', m => { out[m.i] = m.result; next() }); child.on('error', fail); child.on('exit', code => code && fail(new Error(`bot stopped: ${code}`))); next()
  })))
  return out
}
if (process.argv[2] === '--worker') process.on('message', async ({ job, i }) => process.send({ i, result: await match(...job) }))
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = Number(process.argv[2] ?? 12), pairs = [['casual', 'easy'], ['casual', 'medium'], ['casual', 'hard'], ['medium', 'easy'], ['hard', 'medium'], ['hard', 'hard']]
  const all = await matches(pairs.flatMap(([a, b]) => Array.from({ length: n }, (_, i) => [a, b, i + 1])))
  pairs.forEach(([a, b], k) => { const m = all.slice(k * n, k * n + n), mean = f => m.reduce((s, x) => s + f(x), 0) / n; console.log(`${a} v ${b}`.padEnd(18), `wins ${Math.round(mean(x => x.winner === 0) * 100)}%`.padEnd(10), `a turn: ${(mean(x => x.total[0]) / 6).toFixed(1)} v ${(mean(x => x.total[1]) / 6).toFixed(1)}`, ` all nine at once ${(mean(x => x.floppers) / mean(x => x.fresh)).toFixed(2)}  off the side ${(mean(x => x.cush) / mean(x => x.balls)).toFixed(3)}`) })
}
