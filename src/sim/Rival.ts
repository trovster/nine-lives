import { Alley, HOMES } from './Alley.ts'
import type { Pose, Roll } from './Alley.ts'
import { clamp } from './Noise.ts'
import { REACH } from './Roll.ts'

export const LEVELS = ['easy', 'medium', 'hard'] as const
export type Level = (typeof LEVELS)[number]
export interface Player { name: string; line: string; /** How many balls it imagines first. */ thinks: number; /** How much less steady than you, and how far from its mark it stands (in metres). */ unsteady: number; off: number; speed: number }
export const RIVALS: Record<Level, Player> = {
  easy: { name: 'Easy', line: 'Closes both eyes.', thinks: 0, unsteady: 5, off: 0.13, speed: 3.2 },
  medium: { name: 'Medium', line: 'Has their own towel.', thinks: 4, unsteady: 1.8, off: 0.03, speed: 4.4 },
  hard: { name: 'Hard', line: 'Has their own ball. And a van.', thinks: 10, unsteady: 1, off: 0.006, speed: 5 },
}
/** How far to one side of a pin to aim, best first. */
const SIDES = [0.062, -0.062, 0.1, -0.1, 0.03, -0.03]

/** Decides what to roll. It imagines each ball in full, a bit at a time, so that nobody waits for it: call `next` until it's done. */
export function* think(up: readonly Pose[], { thinks, off, speed }: Player, random: () => number): Generator<undefined, Roll> {
  const front = [...up].sort((a, b) => b.z - a.z), at = front[0] ?? { x: 0, z: HOMES[0]!.z }
  let best: Roll = { x: at.x, angle: 0, speed }, most = -1
  // The front pin first, from both sides, and then the ones behind it.
  const marks = front.slice(0, 4).flatMap((p, i) => SIDES.map((s, j) => ({ x: p.x + s, order: j + i * 1.5 }))).sort((a, b) => a.order - b.order).slice(0, thinks)
  for (const { x } of marks) {
    const roll = { x: clamp(x, -REACH, REACH), angle: 0, speed }, alley = new Alley(up); alley.roll(roll)
    try { for (let i = 0; !alley.done && alley.time < 3.2; i++) { alley.step(); if (i % 24 === 23) yield undefined } if (!alley.cush && alley.down.length > most) { most = alley.down.length; best = roll } } finally { alley.free() }
  }
  return { ...best, x: clamp(best.x + (random() + random() - 1) * 2 * off, -REACH, REACH), speed: speed * (0.92 + random() * 0.16) }
}
/** All at once, for tests. */
export function decide(...args: Parameters<typeof think>) { const g = think(...args); for (;;) { const r = g.next(); if (r.done) return r.value } }
