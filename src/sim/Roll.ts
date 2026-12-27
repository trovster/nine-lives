import { BALL, HALF, RULES } from './Alley.ts'
import type { Roll } from './Alley.ts'
import { clamp, lerp } from './Noise.ts'

export const FEEL = {
  /** Fingers are measured in these: about the width of a phone, in pixels. A finger this fast (in those a second) rolls this hard. */
  hand: 390, finger: 3.4, roll: 4.6,
  /** Hard flicks count for a bit less, and soft ones for a bit more. 1 would be neither. */
  even: 0.75,
  /** How much of your finger's angle the ball takes. */
  straight: 0.24,
  /** How far back it looks for your speed, in seconds. A slower finger than `least` brings the ball back to you. */
  look: 0.07, least: 0.75,
  /** How far back the ball can go, and how far over the line it's let go, in metres. */
  back: 0.3, over: 0.1,
  /** Nobody's hand is that steady: how far off a slow and a fast ball go, in radians. */
  slow: 0.0045, fast: 0.021,
}
export const REACH = HALF - BALL - 0.01

/** A number that's usually near 0. */
const bell = (random: () => number) => (random() + random() + random() + random() - 2) * 1.73
/** What really happens to a ball that somebody meant to roll like this. */
export const wobble = (roll: Roll, random: () => number, unsteady = 1): Roll => ({ ...roll, angle: roll.angle + bell(random) * unsteady * lerp(FEEL.slow, FEEL.fast, power(roll.speed)) })
/** 0 to 1, for the arrows and the keyboard. */
export const power = (speed: number) => clamp((speed - RULES.slow) / (RULES.fast - RULES.slow), 0, 1)
export const speedAt = (p: number) => lerp(RULES.slow, RULES.fast, clamp(p, 0, 1))

interface Sample { t: number; x: number; y: number }
/** A ball in somebody's hand. Fingers are in hands, with y going up. */
export class Hand {
  /** Along the line, and forwards: below 0 it's pulled back. */
  x: number
  y = 0
  private path: Sample[] = []
  /** Where the finger was when it was furthest back. */
  private low?: Sample
  constructor(x = 0) { this.x = x }
  get held() { return this.path.length > 0 }
  /** Where the arrows point: back through where you started. */
  get angle() { const { low, path } = this, from = path[0]; return low && from && from.y - low.y > 0.06 ? lean(from.x - low.x, from.y - low.y) : 0 }
  start(t: number) { this.path = [{ t, x: 0, y: 0 }]; this.low = this.path[0] }
  /** The finger moved. `size` is how many metres a hand is, where the ball is. */
  move(t: number, dx: number, dy: number, size: number): Roll | undefined {
    const last = this.path.at(-1)
    if (!last) return
    const now = { t, x: last.x + dx, y: last.y + dy }
    this.path.push(now); if (this.path.length > 90) this.path.splice(1, 1)
    if (now.y <= this.low!.y) this.low = now
    // Once it's back, sideways is for aiming.
    this.x = clamp(this.x + dx * size * (this.y < -0.03 ? 0.35 : 1), -REACH, REACH); this.y = clamp(this.y + dy * size, -FEEL.back, FEEL.over)
    if (this.y >= FEEL.over) return this.let(t)
  }
  /** The finger has gone, perhaps still moving. */
  end(t: number): Roll | undefined { const last = this.path.at(-1), roll = last && t - last.t < 0.05 ? this.let(last.t) : undefined; this.path = []; this.low = undefined; return roll }
  private let(at: number): Roll | undefined {
    const { path, low } = this, to = path.at(-1)!, i = Math.max(0, Math.min(path.length - 2, path.findLastIndex(p => p.t <= at - FEEL.look))), from = path[i]!, dt = to.t - from.t
    if (path.length < 2 || dt <= 0) return
    const vx = (to.x - from.x) / dt, vy = (to.y - from.y) / dt, start = low && to.y - low.y > 0.08 ? low : from
    if (vy < FEEL.least || vy < Math.abs(vx)) return
    return { x: this.x, angle: lean(to.x - start.x, to.y - start.y), speed: clamp(FEEL.roll * (Math.hypot(vx, vy) / FEEL.finger) ** FEEL.even, RULES.slow, RULES.fast) }
  }
}
const lean = (x: number, y: number) => clamp(Math.atan2(x, y) * FEEL.straight, -RULES.widest, RULES.widest)
