import { diamond } from './Alley.ts'
import type { Pose } from './Alley.ts'

export const TURNS = 6, BALLS = 3
/** What one ball did. */
export interface Outcome { down: number[]; /** It hit the side first, so nothing counts. */ cush: boolean; standing: Pose[] }
/** All nine with one ball, all nine with two, the last of them, or nothing in the whole turn. */
export type Feat = 'flopper' | 'spare' | 'clear' | 'duck'
export interface Verdict { count: number; cush: boolean; feat?: Feat; /** All nine go back up. */ reset: boolean; /** The turn is over. */ next: boolean; over: boolean }

export class Score {
  /** What everybody has scored in each of their turns. */
  readonly cards: number[][]
  who: number
  turn = 0
  ball = 0
  up: Pose[] = diamond()
  /** Turns in a row in which somebody has knocked all nine down. Two, and the ball is alight. */
  readonly hot: number[]
  private first: number
  /** Balls since all nine went up, and whether they've all been down in this turn. */
  private since = 0
  private cleared = false
  constructor(players: number, first = 0) { this.cards = Array.from({ length: players }, () => []); this.hot = Array.from({ length: players }, () => 0); this.who = this.first = first }

  get total() { return this.cards.map(c => c.reduce((a, b) => a + b, 0)) }
  get over() { return this.turn >= TURNS }
  /** Whoever has the most, or nobody if it's a draw. */
  get winner() { const { total } = this, most = Math.max(...total); return total.filter(t => t === most).length === 1 ? total.indexOf(most) : undefined }
  /** The last ball of the match. */
  get last() { return this.turn === TURNS - 1 && this.ball === BALLS - 1 && (this.who + 1) % this.cards.length === this.first }

  judge({ down, cush, standing }: Outcome): Verdict {
    const { who, cards } = this, card = cards[who]!, count = cush ? 0 : down.length
    if (card.length <= this.turn) card.push(0)
    card[this.turn]! += count; this.ball++; this.since++
    if (!cush) this.up = standing // after a cush, the strings put them back
    let feat: Feat | undefined
    const reset = !this.up.length
    if (reset) { feat = this.since === 1 ? 'flopper' : this.since === 2 ? 'spare' : 'clear'; this.cleared = true }
    const next = this.ball === BALLS
    if (next) {
      if (!card[this.turn]) feat = 'duck'
      this.hot[who] = this.cleared ? this.hot[who]! + 1 : 0
      this.who = (who + 1) % cards.length; if (this.who === this.first) this.turn++
      this.ball = 0; this.cleared = false
    }
    if (reset || next) { this.up = diamond(); this.since = 0 }
    return { count, cush, feat, reset, next, over: this.over }
  }
}
