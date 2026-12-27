import { LoadingManager } from 'three'
import { Haptics } from '../Haptics.ts'
import { Input } from '../Input.ts'
import { Meeting } from '../Meeting.ts'
import { Sound } from '../Sound.ts'
import { CROWDS, PLAYERS, readBest, readCrowd, readMuted, readWho, saveBest, saveCrowd, saveMuted, saveWho } from '../Storage.ts'
import type { Who } from '../Storage.ts'
import { again, remark } from '../lines.ts'
import type { When } from '../lines.ts'
import { Alley, BALL, MIDDLE, PIT, RULES, STEP, diamond, ready } from '../sim/Alley.ts'
import type { Knock, Pose, Roll } from '../sim/Alley.ts'
import { understand } from '../sim/Duel.ts'
import type { Message, Start } from '../sim/Duel.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'
import { RIVALS, think } from '../sim/Rival.ts'
import type { Player } from '../sim/Rival.ts'
import { FEEL, Hand, REACH, power, speedAt, wobble } from '../sim/Roll.ts'
import { Score, TURNS } from '../sim/Score.ts'
import type { Outcome, Verdict } from '../sim/Score.ts'
import { AlleyView } from './AlleyView.ts'
import { Effects } from './Effects.ts'
import { loadFabrics } from './Fabric.ts'
import { BallView, Pins } from './Pins.ts'
import { Stage } from './Stage.ts'

type State = 'title' | 'meeting' | 'playing' | 'paused' | 'results'
const IDS = ['who', 'who-line', 'crowd', 'go', 'pause', 'rail', 'remark', 'count', 'help', 'status', 'end', 'verdict', 'card', 'again', 'home', 'resume', 'leave', 'mute', 'hud', 'multiplayer', 'meeting-leave'] as const
/** Vibration: milliseconds on, off, on… */
const FEELS = { roll: [18], cush: [80, 40, 50], flopper: [40, 40, 60, 40, 120], duck: [150] }
/** The computer: seconds to stroll along the line, at least, to stop, and to pull back. */
const BOT = { stroll: 0.7, stop: 0.35, pull: 0.45, flick: 0.1 }
/** The keyboard: how fast it moves along the line and turns, and how long full power takes. */
const KEYS = { along: 0.42, turn: 0.09, power: 1.4 }

export class Game {
  static async create(app: HTMLElement, progress: (part: number) => void, shown: () => void) {
    const manager = new LoadingManager()
    const loaded = new Promise<void>((done, fail) => {
      manager.onProgress = (_, now, all) => progress(now / all * 0.8)
      manager.onLoad = done; manager.onError = url => fail(new Error(`Couldn't load ${url}`))
    })
    loadFabrics(manager)
    await Promise.all([loaded, ready(), document.fonts.load('900 36px "Fraunces Variable"')])
    const game = new Game(app)
    await game.stage.renderer.compileAsync(game.stage.scene, game.stage.camera)
    progress(1); game.start(shown)
    return game
  }

  readonly stage: Stage
  readonly input: Input
  score = new Score(2)
  alley?: Alley
  private app: HTMLElement
  private view = new AlleyView()
  private pins = new Pins()
  private ball = new BallView()
  private effects = new Effects()
  private sound?: Sound
  private haptics: Haptics
  private options = new URLSearchParams(location.search)
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private state: State = 'title'
  private who = readWho()
  private crowd = readCrowd()
  private muted = readMuted()
  private games = 0
  /** Who is on the other side of this match, which might be somebody else's device. */
  private foe: Who | 'link' = this.who
  /** Which side you are. Whoever joins somebody else's match is the second. */
  private me: 0 | 1 = 0
  private meeting: Meeting
  private round = 0
  private balls = 0
  /** What the other device has said, until this one gets to it. */
  private inbox: Message[] = []
  private theirs?: { x: number; y: number; angle: number; power: number }

  private phase: 'aim' | 'roll' | 'strings' | 'over' = 'aim'
  private time = 0
  private last = 0
  /** Seconds since this phase started. */
  private since = 0
  private owed = 0
  private hand = new Hand()
  /** The keyboard's angle and power. */
  private angle = 0
  private power = 0
  private thinking?: ReturnType<typeof think>
  private plan?: Roll & { at: number; from: number }
  /** How far the camera has gone after the ball, and how alight the ball is. */
  private follow = 0
  private lit = 0
  private jolt = 0
  private scared = 0
  /** Seconds of fire left on the pins, and which ones. */
  private blaze = { time: 0, pins: [] as number[] }
  private landed = false
  private saying = 0
  private counting = 0
  private helped = false
  private wasBest = false
  private controller = new AbortController()
  private request = 0
  private stats?: HTMLElement
  private pacing = { time: 0, frames: 0 }
  private ui: Record<(typeof IDS)[number], HTMLElement>

  private constructor(app: HTMLElement) {
    this.app = app
    this.ui = Object.fromEntries(IDS.map(id => [id, document.getElementById(id)!])) as typeof this.ui
    const canvas = app.querySelector<HTMLCanvasElement>('#scene')!, { options, ui } = this
    this.stage = new Stage(canvas)
    this.stage.scene.add(this.view.root, this.pins.root, this.ball.root, this.effects.root)
    this.input = new Input(ui.hud, {
      down: t => { if (this.phase === 'strings') this.pins.hurry(); if (this.mine) this.hand.start(t) },
      drag: (t, dx, dy) => { if (this.mine) this.throw(this.hand.move(t, dx / FEEL.hand, dy / FEEL.hand, FEEL.hand / this.stage.scale)) },
      up: t => { const roll = this.hand.end(t); if (this.mine) this.throw(roll) },
      roll: () => { if (this.mine && this.power) this.throw({ x: this.hand.x, angle: this.angle, speed: speedAt(this.power) }) },
      cancel: () => { this.power = 0; this.hand.end(Infinity) }, pause: () => (this.state === 'paused' ? this.resume() : this.pause()), mute: () => this.mute(), touched: () => app.classList.add('touch'),
    })
    this.haptics = new Haptics(ui.hud)
    this.meeting = new Meeting({ show: () => this.show('meeting'), open: hosting => { if (hosting) this.host() }, gone: () => this.home(), fast: numbers => this.watch(numbers), sure: m => this.obey(understand(m as Message)) })
    if (matchMedia('(pointer: coarse)').matches || options.has('touch')) app.classList.add('touch')

    // Dev options, for looking at things.
    this.who = PLAYERS.find(l => l === options.get('level')) ?? this.who; this.crowd = CROWDS.find(n => String(n) === options.get('friends')) ?? this.crowd
    if (options.has('friends')) this.who = 'friends'
    if (options.has('stats')) { this.stats = document.createElement('div'); this.stats.className = 'stats'; app.append(this.stats) }

    this.choices()
    const { signal } = this.controller, on = (el: HTMLElement, act: () => void) => { el.addEventListener('click', () => { this.wake(); act() }, { signal }); this.haptics.button(el) }
    on(ui.go, () => this.begin()); on(ui.again, () => { if (!this.meeting.busy) this.begin(); else if (this.meeting.hosting) this.host(); else this.meeting.sure({ again: true } satisfies Message) }); on(ui.home, () => this.home()); on(ui.leave, () => this.home()); on(ui.resume, () => this.resume()); on(ui.mute, () => this.mute()); on(ui.pause, () => this.pause())
    on(ui.multiplayer, () => this.meeting.call()); on(ui['meeting-leave'], () => this.home())
    for (const type of ['keydown', 'pointerup', 'click'] as const) addEventListener(type, () => this.wake(), { signal })
    addEventListener('blur', () => { if (this.meeting.busy) this.drop(); else this.pause() }, { signal }) // two windows can't both be in front
    addEventListener('pagehide', () => { if (this.meeting.busy) this.home() }, { signal }); addEventListener('hashchange', () => this.meeting.arrive(), { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.sound?.setActive(false) } else this.sound?.setActive(this.state !== 'paused') }, { signal })
    ui.mute.setAttribute('aria-pressed', String(this.muted))

    this.home()
    const pins = options.get('pins'), turn = Number(options.get('turn')), hot = options.has('fire')
    if (pins || turn || hot) { this.begin(); if (turn) { const { score } = this; score.turn = clamp(turn, 1, TURNS) - 1; score.cards.forEach((c, i) => c.push(...Array.from({ length: score.turn }, (_, k) => (i * 5 + k * 7) % 11 + 3))) } if (pins) this.score.up = diamond(pins.split(',').map(n => clamp(Number(n) || 1, 1, 9) - 1)); if (hot) this.score.hot.fill(2); this.pins.set(this.score.up); this.startBall() }
    this.meeting.arrive()
  }

  private start(shown: () => void) {
    this.last = performance.now()
    let first = true
    const loop = (now: number) => {
      this.request = requestAnimationFrame(loop)
      const ms = now - this.last; this.last = now
      this.tick(clamp(ms / 1000, 0, 0.1))
      if (first) { first = false; shown() } else this.stage.pace(ms)
      if (this.stats) this.count(ms)
    }
    this.request = requestAnimationFrame(loop)
  }
  private count(ms: number) {
    const p = this.pacing, { info } = this.stage.renderer
    p.time += ms; p.frames++
    if (p.time > 500) { this.stats!.textContent = `${Math.round(p.frames / p.time * 1000)} fps  ${info.render.calls} calls  ${Math.round(info.render.triangles / 1000)}k triangles`; p.time = p.frames = 0 }
  }

  // The opening screen

  private choices() {
    const { ui } = this, radio = (group: string, value: string, checked: boolean, to: HTMLElement, pick: () => void) => {
      const label = document.createElement('label'), input = document.createElement('input')
      input.type = 'radio'; input.name = group; input.value = value; input.checked = checked; label.append(input); to.append(label)
      input.addEventListener('change', () => { this.wake(); this.sound?.tap(); pick(); this.describe() })
      return label
    }
    for (const who of PLAYERS) radio('who', who, who === this.who, ui.who, () => { this.who = who; if (!this.options.has('level')) saveWho(who) }).append(who === 'friends' ? 'Friends' : who === 'alone' ? 'Just me' : RIVALS[who].name)
    for (const n of CROWDS) radio('crowd', String(n), n === this.crowd, ui.crowd, () => { this.crowd = n; saveCrowd(n) }).append(['Two', 'Three', 'Four'][n - 2]!)
    this.describe()
  }
  private describe() { const { ui, who } = this, best = readBest(); ui.crowd.hidden = who !== 'friends'; ui['who-line'].hidden = who === 'friends'; ui['who-line'].textContent = who === 'friends' ? '' : who === 'alone' ? best ? `Your best is ${best}. Nobody’s checking.` : 'You, nine pins, and no witnesses.' : RIVALS[who].line }
  private show(state: State) { this.state = state; this.app.dataset.state = state }
  private home() { this.meeting?.close(); this.games = 0; this.describe(); this.show('title'); this.hush(); this.demo(); this.sound?.setActive(true); this.input.clear() }
  /** Two computer players, behind the choices. */
  private demo() { this.foe = 'medium'; this.me = 0; this.fresh(2) }
  private fresh(players: number, first = 0) { this.score = new Score(players, first); this.inbox = []; this.balls = 0; this.alley?.free(); this.alley = undefined; this.pins.set(this.score.up); this.effects.clear(); this.blaze.time = this.follow = 0; this.startBall() }

  // Playing

  /** Whether it's somebody's turn who is holding this device. */
  private get mine() { return this.state === 'playing' && this.phase === 'aim' && this.here(this.score.who) }
  /** Whether this player is somebody holding this device. */
  private here(who: number) { return !this.player(who) && (this.foe !== 'link' || who === this.me) }
  private player(who: number): Player | undefined { const { foe } = this; return this.state === 'title' ? RIVALS[who ? 'medium' : 'hard'] : who && (foe === 'easy' || foe === 'medium' || foe === 'hard') ? RIVALS[foe] : undefined }
  private name(who: number) { return this.foe === 'friends' ? ['Red', 'Gold', 'Green', 'Blue'][who]! : who === this.me ? 'You' : 'Them' }

  private begin() { this.foe = this.who; this.me = 0; this.kickOff(this.who === 'friends' ? this.crowd : this.who === 'alone' ? 1 : 2, this.who === 'friends' ? this.games % this.crowd : this.games % 2 && this.who !== 'alone' ? 1 : 0) }
  private kickOff(players: number, first: number) { this.games++; this.show('playing'); this.fresh(players, first); this.helped = false; this.input.clear(); this.sound?.setActive(true); this.say('first'); (document.activeElement as HTMLElement | null)?.blur() }
  private drop() { this.input.clear(); this.power = 0; this.hand.end(Infinity) }
  /** With two devices, whatever one does happens to both, so each tells the other unless that's who said so. */
  private pause(tell = true) { this.drop(); if (this.state !== 'playing' || this.phase === 'over') return; if (tell) this.meeting.sure({ pause: true } satisfies Message); this.haptics.stop(); this.show('paused'); this.sound?.rumble(0, 0); this.sound?.setActive(false); this.ui.resume.focus({ preventScroll: true }) }
  private resume(tell = true) { if (this.state !== 'paused') return; if (tell) this.meeting.sure({ pause: false } satisfies Message); this.show('playing'); this.input.clear(); this.sound?.setActive(true); (document.activeElement as HTMLElement | null)?.blur(); if (this.meeting.busy && document.hidden) this.pause() }

  // Two devices

  /** Whoever showed the code starts every match. */
  private host() { const start: Start = { round: ++this.round, first: this.games % 2 ? 1 : 0 }; this.meeting.sure({ start } satisfies Message); this.join(start, 0) }
  private join(start: Start, me: 0 | 1) { this.foe = 'link'; this.me = me; this.round = start.round; this.kickOff(2, start.first) }
  private obey(m: Message) {
    if (m.pause !== undefined) { if (m.pause) this.pause(false); else this.resume(false) }
    if (m.again && this.meeting.hosting && this.score.over) this.host()
    if (m.start && !this.meeting.hosting) this.join(m.start, 1)
    if (m.roll || m.outcome) this.inbox.push(m)
  }
  /** Numbers that might be late or lost: where the other player is holding the ball. */
  private watch([round, balls, x, y, angle, power]: number[]) { if (round === this.round && balls === this.balls && [x, y, angle, power].every(Number.isFinite)) this.theirs = { x: clamp(x!, -REACH, REACH), y: clamp(y!, -FEEL.back, FEEL.over), angle: clamp(angle!, -RULES.widest, RULES.widest), power: clamp(power!, 0, 1) } }

  /** Sound can only start inside a press. */
  private wake() { try { this.sound ??= new Sound(this.muted) } catch { return } if (this.state !== 'paused') this.sound.setActive(true) }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.wake(); this.sound?.setMuted(this.muted); this.ui.mute.setAttribute('aria-pressed', String(this.muted)) }

  private startBall() {
    const { score } = this, player = this.player(score.who), was = this.hand.x
    this.phase = 'aim'; this.since = this.power = this.angle = 0; this.balls++; this.theirs = this.plan = undefined; this.alley?.free(); this.alley = undefined
    this.hand = new Hand(player ? was * 0.5 : 0); this.thinking = player ? think(score.up, player, Math.random) : undefined
    this.tell()
    if (this.state === 'playing' && score.last && this.here(score.who)) this.say('last')
  }
  /** Somebody meant to roll this. Hands being hands, it won't be quite this. */
  private throw(roll?: Roll) {
    if (!roll) return
    this.helped = true; const real = wobble(roll, Math.random, this.player(this.score.who)?.unsteady)
    if (this.state === 'playing' && this.here(this.score.who)) { this.meeting.sure({ roll: real } satisfies Message); this.haptics.play(FEELS.roll) }
    this.roll(real)
  }
  private roll(roll: Roll) {
    this.hand.end(Infinity); this.alley?.free(); this.alley = new Alley(this.score.up); this.alley.roll(roll)
    this.phase = 'roll'; this.since = this.owed = this.power = 0; this.hush(true); if (this.state === 'playing') this.sound?.let(roll.speed)
  }
  private hear(k: Knock) {
    const playing = this.state === 'playing', sound = playing ? this.sound : undefined
    if (k.type === 'pin') { sound?.clack(k.id, k.hard); if (k.hard > 0.7 && !this.calm.matches) this.effects.hit(k.x, k.y, k.z, k.hard); if (k.hard > 1.4) { this.jolt = Math.max(this.jolt, Math.min(0.5, k.hard * 0.09)); if (playing) this.haptics.play([Math.round(8 + k.hard * 5)]) } }
    else if (k.type === 'side') sound?.side(k.hard); else sound?.back(k.hard)
  }
  /** Everything has stopped. Whoever rolled it says what it did. */
  private judge() {
    const { score, alley } = this, { who } = score, playing = this.state === 'playing', full = score.up.length
    let outcome: Outcome = { down: alley!.down, cush: alley!.cush, standing: alley!.standing() }
    if (this.foe === 'link' && playing) {
      if (who === this.me) this.meeting.sure({ outcome } satisfies Message)
      else { const theirs = this.inbox[0]?.outcome; if (!theirs) return; this.inbox.shift(); outcome = theirs }
    }
    const v = score.judge(outcome)
    this.phase = v.over ? 'over' : 'strings'; this.since = 0; this.landed = false
    // The strings take out what fell, and everything if it's all going back up.
    if (!v.over) { this.pins.string(v.next || v.reset ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : outcome.down, score.up as Pose[]); if (playing) this.sound?.strings(true) }
    if (v.feat === 'flopper') { this.blaze = { time: 2.3, pins: [...outcome.down] }; this.pins.pins.forEach(p => { p.singed = 1.5 }); if (playing) this.sound?.whoosh() }
    if (v.feat === 'duck') this.effects.puff(0, 0.1, MIDDLE + 0.5)
    this.tell()
    if (playing) this.comment(who, full, v)
  }
  private comment(who: number, full: number, v: Verdict) {
    const you = this.here(who), { ui, sound } = this, sometimes = Math.random() < 0.5
    ui.count.textContent = v.cush ? 'Cush!' : v.feat === 'flopper' ? 'Flopper!' : v.feat === 'spare' ? 'Spare!' : v.feat === 'duck' ? 'Duck!' : String(v.count); ui.count.toggleAttribute('data-show', true); this.counting = 1.15
    ui.status.textContent = `${this.name(who)}: ${v.cush ? 'off the side, no score' : `${v.count} down`}. ${this.score.total[who]} altogether.`
    if (v.feat === 'flopper') { sound?.crowd(you ? 'won' : 'pleased'); if (you) this.haptics.play(FEELS.flopper) } else if (v.feat === 'duck') { sound?.quack(); sound?.crowd('sorry'); if (you) this.haptics.play(FEELS.duck) } else if (v.cush && you) this.haptics.play(FEELS.cush); else if (v.feat) sound?.crowd('pleased')
    if (v.over) return
    if (!you) { if (v.cush) this.say('theirCush'); else if (v.feat && v.feat !== 'duck' || v.count > 5) this.say('theirGood'); else if (v.count < 2 && sometimes) this.say('theirBad'); return }
    if (v.next && this.score.hot[who]! >= 2) this.say('hot'); else if (v.cush) this.say('cush'); else if (v.feat) this.say(v.feat)
    else if (!v.count) this.say('miss'); else if (full === 9 && v.count === 8) this.say('eight'); else if (v.count === 1 && full > 3 && sometimes) this.say('one'); else if (v.count > 5 && sometimes) this.say('good')
  }

  private say(when: When) { const { ui } = this; ui.remark.textContent = remark(when); ui.remark.toggleAttribute('data-show', true); this.saying = 2.4 }
  private hush(soon = false) { if (soon && this.saying > 0.25) { this.saying = 0.25; return } this.ui.remark.removeAttribute('data-show'); this.ui.count.removeAttribute('data-show'); this.saying = 0 }

  /** The brass rail: everybody's score, whose turn it is, and how many balls they have left. */
  private tell() {
    const { score, ui, foe, me } = this, { total } = score, order = total.map((_, i) => (foe === 'link' && me ? total.length - 1 - i : i)), middle = document.createElement('p'), now = document.createElement('strong')
    middle.className = 'middle'; now.textContent = `${Math.min(TURNS, score.turn + 1)}/${TURNS}`; middle.append('Turn', now)
    const sides = order.map(who => {
      const side = document.createElement('p'), name = document.createElement('b'), sum = document.createElement('strong'), turn = score.who === who && !score.over
      name.textContent = this.name(who); sum.textContent = String(total[who]); side.append(name, sum); side.className = turn ? 'turn' : ''
      const row = document.createElement('span'); if (turn) row.append(...[0, 1, 2].map(i => { const dot = document.createElement('i'); dot.className = i < score.ball ? 'gone' : ''; return dot })); side.append(row); return side
    })
    ui.rail.className = total.length > 2 ? 'many' : ''; ui.rail.replaceChildren(...sides, middle)
  }

  private finish() {
    const { ui, score, foe, me } = this, { total, winner } = score
    let good = winner === me
    if (foe === 'alone') { const best = readBest(); this.wasBest = total[0]! > best; good = this.wasBest; if (good) saveBest(total[0]!); ui.end.textContent = `You got ${total[0]}.`; ui.verdict.textContent = this.wasBest ? remark('best') : `Your best is ${best}. ${remark('alone')}` }
    else if (winner === undefined) { ui.end.textContent = 'It’s a draw.'; ui.verdict.textContent = remark('draw') }
    else if (foe === 'friends') { good = true; ui.end.textContent = `${this.name(winner)} won.`; ui.verdict.textContent = remark('friends') }
    else { ui.end.textContent = good ? 'You won.' : 'You lost.'; ui.verdict.textContent = remark(good ? 'won' : 'lost') }
    ui.card.replaceChildren(...score.cards.map((card, who) => { const row = document.createElement('tr'), name = document.createElement('th'); name.scope = 'row'; name.textContent = this.name(who); row.className = who === winner ? 'best' : ''; row.append(name, ...[...card, total[who]!].map(n => { const cell = document.createElement('td'); cell.textContent = String(n); return cell })); return row }))
    ui.again.firstElementChild!.textContent = again(this.games); ui.home.firstElementChild!.textContent = foe === 'link' ? 'Leave' : 'Change things'
    this.hush(); this.show('results'); if (good) { this.sound?.win(); if (!this.calm.matches) this.effects.party(0, 0.5, MIDDLE + 0.7) } else this.sound?.lose()
    ui.again.focus({ preventScroll: true })
  }

  // Every frame

  private tick(dt: number) {
    const { stage, state, ui, pins, view, effects, hand, score, calm } = this
    if (!stage.size()) return
    if (state === 'paused') dt = 0 // still drawn, because the device might be turned
    if (state === 'playing' && this.phase === 'roll' && score.last && !calm.matches && this.alley!.touched) dt *= 0.45 // the last ball takes its time
    this.time += dt; this.since += dt
    effects.update(dt)
    if (state !== 'paused') this.advance(dt)

    // The ball: in a hand, rolling, or on its way back.
    const body = this.alley?.ball, held = this.phase === 'aim', at = body && !held ? body.translation() : { x: hand.x, y: BALL, z: -hand.y }
    if (body && !held) this.ball.set(at, body.rotation()); else this.ball.set(at)
    const gone = held ? 0 : clamp(-at.z / -MIDDLE, 0, 1), far = this.phase === 'roll' && at.z > MIDDLE + 0.5, risk = far && body ? at.x + body.linvel().x / Math.max(0.5, -body.linvel().z) * (at.z - MIDDLE) : 0
    this.scared += ((far ? smooth(0.15, 0.85, gone) : this.phase === 'roll' ? 0.7 : 0) - this.scared) * (1 - Math.exp(-dt * 8))
    pins.update(dt, at, far && gone > 0.35 && Math.abs(risk) > 0.49, this.scared, this.time)

    // Fire.
    const alight = score.hot[score.who]! >= 2 && (held || this.phase === 'roll') ? 1 : 0; this.lit += (alight - this.lit) * (1 - Math.exp(-dt * 6))
    if (this.lit > 0.05 && at.z > PIT + 0.3) effects.burn(at.x, 0.03, at.z + (held ? -BALL * 0.7 : BALL * 0.5), (held ? 0.2 : 0.23) * this.lit, 5, this.time, held ? 0 : 0.2)
    if (this.blaze.time > 0) { this.blaze.time -= dt; const k = Math.min(1, this.blaze.time * 1.6); for (const id of this.blaze.pins) { const p = pins.pins[id]!; if (!p.away) effects.burn(p.at.x, p.at.y + 0.02, p.at.z + 0.05, 0.2 * k, 3, this.time + id) } }

    // The arrows, while somebody is aiming.
    const angle = hand.held ? hand.angle : this.angle, pulled = clamp(-hand.y / FEEL.back, 0, 1), strong = held && state === 'playing' ? 0.4 + Math.max(pulled, this.power) * 0.6 : 0
    view.aim(hand.x, -hand.y, angle, this.power || pulled * 0.5, strong, this.time)

    const goal = this.phase === 'roll' ? 0.15 + gone * 0.85 : held ? 0 : this.phase === 'strings' && !pins.busy ? 0 : 1, quick = goal > this.follow ? 5.5 : 3.6
    this.follow += (goal * (calm.matches ? 0.25 : 1) - this.follow) * (1 - Math.exp(-dt * quick)); this.jolt = Math.max(0, this.jolt - dt * 2.4)
    const wide = stage.width > stage.height, menu = state === 'title' ? 1 : 0, shake = calm.matches ? 0 : this.jolt ** 2 * 50
    this.menu += (menu - this.menu) * (dt ? 1 - Math.exp(-dt * 6) : 0); if (this.time < 0.1) this.menu = menu
    stage.frame(hand.x, state === 'title' ? 0.45 : state === 'results' ? 0.5 : this.follow, 0.18, { x: wide ? -0.21 * this.menu : 0, y: wide ? 0 : -0.13 * this.menu }, { x: Math.sin(this.time * 71) * shake, y: Math.cos(this.time * 83) * shake })

    if (this.saying && (this.saying -= dt) <= 0) this.hush()
    if (this.counting && (this.counting -= dt) <= 0) { this.counting = 0; ui.count.removeAttribute('data-show') }
    const touch = this.app.classList.contains('touch'), help = !this.mine || this.helped || this.since < 1 ? '' : hand.held && pulled > 0.25 ? 'Now flick it forwards' : touch ? 'Drag to line up. Pull back, then flick' : 'Drag to line up, pull back, then flick. Or hold Space'
    ui.help.toggleAttribute('data-show', !!help && !this.saying); if (help && ui.help.textContent !== help) ui.help.textContent = help
    this.sound?.room(state === 'paused' ? 0 : state === 'playing' ? score.last && this.phase !== 'over' ? 0.12 : 0.7 : 0.5)
    if (this.phase === 'over' && this.since > 1.7) { if (state === 'playing') this.finish(); else if (state === 'title') this.demo() }
    stage.render()
  }
  private menu = 1

  private advance(dt: number) {
    const { input, hand, pins, alley } = this
    if (this.phase === 'aim') {
      const player = this.player(this.score.who)
      if (player) this.bot(dt)
      else if (this.foe === 'link' && !this.mine) this.mirror(dt)
      else if (this.mine) {
        hand.x = clamp(hand.x + input.along * KEYS.along * dt, -REACH, REACH); this.angle = clamp(this.angle + input.turning * KEYS.turn * dt, -RULES.widest, RULES.widest)
        if (input.power) { const t = this.power + dt / KEYS.power; this.power = t > 1 ? 0.01 : t; hand.y = -FEEL.back * this.power }
        else if (!hand.held) hand.y *= Math.exp(-dt * 9)
        if (this.foe === 'link') this.meeting.fast(this.round, this.balls, hand.x, hand.y, hand.held ? hand.angle : this.angle, this.power)
      }
    } else if (this.phase === 'roll' && alley) {
      this.owed += dt
      const knocks: Knock[] = []
      while (this.owed >= STEP && !alley.done) { this.owed -= STEP; alley.step(knocks) }
      for (const k of knocks) this.hear(k)
      for (const p of alley.pins) pins.place(p.id, p.body.translation(), p.body.rotation())
      const v = alley.ball!.linvel(), z = alley.ball!.translation().z
      if (this.state === 'playing') this.sound?.rumble(z > MIDDLE - 0.6 ? Math.hypot(v.x, v.z) : 0, clamp(z / MIDDLE, 0, 1))
      if (alley.done) { this.sound?.rumble(0, 0); this.judge() }
    } else if (this.phase === 'strings') {
      if (!this.landed && this.since > 1) { this.landed = true; if (this.state === 'playing' && this.score.up.length === 9) this.sound?.land() }
      if (!pins.busy && this.since > 0.7) this.startBall()
    }
  }
  /** The computer strolls along the line while it makes up its mind. */
  private bot(dt: number) {
    const { hand } = this
    if (this.thinking) { const until = performance.now() + 3; do { const next = this.thinking.next(); if (next.done) { this.plan = { ...next.value, at: Math.max(this.since, BOT.stroll), from: hand.x }; this.thinking = undefined; break } } while (performance.now() < until) }
    const { plan } = this
    if (!plan) { hand.x = clamp(hand.x + Math.sin(this.since * 2.2) * 0.12 * dt, -REACH, REACH); return }
    const t = this.since - plan.at, walk = smooth(0, BOT.stop, t), pull = smooth(BOT.stop, BOT.stop + BOT.pull, t), flick = clamp((t - BOT.stop - BOT.pull - 0.08) / BOT.flick, 0, 1)
    hand.x = lerp(plan.from, plan.x, walk); hand.y = lerp(-FEEL.back * (0.3 + power(plan.speed)) * pull, 0, flick)
    if (flick >= 1) this.throw({ x: plan.x, angle: plan.angle, speed: plan.speed })
  }
  /** The other player's hand, on this device. */
  private mirror(dt: number) {
    const { theirs, hand } = this, k = 1 - Math.exp(-dt * 18), next = this.inbox[0]?.roll
    if (theirs) { hand.x += (theirs.x - hand.x) * k; hand.y += (theirs.y - hand.y) * k; this.angle = theirs.angle; this.power = theirs.power }
    if (next) { this.inbox.shift(); hand.x = next.x; hand.y = 0; this.angle = 0; this.roll(next) }
  }

  dispose() { this.meeting.close(); cancelAnimationFrame(this.request); this.controller.abort(); this.input.dispose(); this.stats?.remove(); for (const id of ['who', 'crowd'] as const) this.ui[id].querySelectorAll('label').forEach(l => l.remove()); this.stage.dispose(); this.sound?.setActive(false) }
}
