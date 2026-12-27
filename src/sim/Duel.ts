import { BALL, HALF, PIT, RULES } from './Alley.ts'
import type { Pose, Roll } from './Alley.ts'
import { clamp } from './Noise.ts'
import type { Outcome } from './Score.ts'

/** Two people on two devices. Both watch every ball, and whoever rolled it says what it did. */
export interface Start { round: number; first: 0 | 1 }
export type Message = Partial<{ start: Start; roll: Roll; outcome: Outcome; pause: boolean; again: true }>

const numbers = (...all: unknown[]) => all.every(Number.isFinite)
const pin = (id: unknown) => Number.isInteger(id) && (id as number) >= 0 && (id as number) < 9
const once = (ids: number[]) => new Set(ids).size === ids.length
/** What the other device said, if it makes sense. */
export function understand(m: Message): Message {
  const { start, roll, outcome: o } = m, known: Message = {}
  if (typeof m.pause === 'boolean') known.pause = m.pause
  if (m.again) known.again = true
  if (start && numbers(start.round)) known.start = { round: start.round, first: start.first ? 1 : 0 }
  if (roll && numbers(roll.x, roll.angle, roll.speed)) known.roll = { x: clamp(roll.x, -HALF + BALL, HALF - BALL), angle: clamp(roll.angle, -RULES.widest, RULES.widest), speed: clamp(roll.speed, RULES.slow, RULES.fast) }
  if (o && Array.isArray(o.down) && Array.isArray(o.standing) && o.down.every(pin) && o.standing.every(p => p && pin(p.id) && p.q && numbers(p.x, p.z, p.q.y, p.q.w)) && once([...o.down, ...o.standing.map(p => p.id)]))
    known.outcome = { down: [...o.down], cush: !!o.cush, standing: o.standing.map(({ id, x, z, q }): Pose => { const n = Math.hypot(q.y, q.w); return { id, x: clamp(x, -HALF, HALF), y: 0, z: clamp(z, PIT, 0), q: n ? { x: 0, y: q.y / n, z: 0, w: q.w / n } : { x: 0, y: 0, z: 0, w: 1 } } }) }
  return known
}
