import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three'
import type { Material } from 'three'
import { BALL, HOMES, PROFILE, TALL } from '../sim/Alley.ts'
import type { Pose, Turn } from '../sim/Alley.ts'
import { clamp, smooth } from '../sim/Noise.ts'
import { BOX } from './AlleyView.ts'
import { fabric } from './Fabric.ts'

const m = new Matrix4(), n = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3(), tint = new Color(), UPRIGHT = new Quaternion(), SINGED = new Color('#8d6a52'), PINE = new Color('#ffd9a0')
const NINE = 9, EYE = 0.0265, LINKS = 9
/** How long the strings take to lift, to wait and to lower, in seconds. */
export const STRINGS = { lift: 0.55, wait: 0.12, lower: 0.6 }

interface Pin {
  at: Vector3; turn: Quaternion; /** Up in the box, out of sight. */ away: boolean
  /** What the strings are doing with it: from here, to there or to nowhere. */
  move?: { from: Vector3; turn: Quaternion; lift: boolean; to?: Pose; time: number }
  look: Vector2; blink: number; shut: number; wobble: number; singed: number
}

/** Nine worried pins, and the strings that put them back. */
export class Pins {
  readonly root = new Group()
  readonly pins: Pin[] = HOMES.map(h => ({ at: new Vector3(h.x, 0, h.z), turn: new Quaternion(), away: false, look: new Vector2(), blink: 1 + Math.random() * 4, shut: 0, wobble: 0, singed: 0 }))
  private body: InstancedMesh
  private white: InstancedMesh
  private pupil: InstancedMesh
  private lid: InstancedMesh
  private mouth: InstancedMesh
  private strings: Mesh

  constructor() {
    const make = (shape: BufferGeometry, material: Material, count: number, shadow: boolean) => { const o = new InstancedMesh(shape, material, count); o.instanceMatrix.setUsage(DynamicDrawUsage); o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = shadow; this.root.add(o); return o }
    // Turned on a lathe, with two painted stripes.
    const outline = [new Vector2(0.0001, 0)], stripe = (y: number) => y > 0.044 && y < 0.058 || y > 0.216 && y < 0.23
    for (let i = 1; i < PROFILE.length; i++) { const [y0, r0] = PROFILE[i - 1]!, [y1, r1] = PROFILE[i]!; for (let k = 0; k < 4; k++) { const t = k / 4, u = t * t * (3 - 2 * t); outline.push(new Vector2(r0 + (r1 - r0) * (t * 0.5 + u * 0.5), y0 + (y1 - y0) * t)) } }
    outline.push(new Vector2(0.024, TALL - 0.004), new Vector2(0.015, TALL), new Vector2(0.0001, TALL))
    const body = new LatheGeometry(outline, 20), at = body.attributes.position!, colors = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) tint.set(stripe(at.getY(i)) ? '#c4221f' : '#ffffff').toArray(colors, i * 3)
    body.setAttribute('color', new BufferAttribute(colors, 3))
    this.body = make(body, fabric('wood', '#ffffff', { tile: 1, vertexColors: true, roughness: 0.38 }), NINE, true)
    for (let i = 0; i < NINE; i++) this.body.setColorAt(i, PINE)
    const shiny = (color: string) => new MeshStandardMaterial({ color, roughness: 0.22 })
    this.white = make(new SphereGeometry(EYE, 14, 10), shiny('#ffffff'), NINE * 2, false)
    this.pupil = make(new SphereGeometry(EYE * 0.52, 10, 6).scale(1, 1, 0.45), shiny('#101218'), NINE * 2, false)
    this.lid = make(new SphereGeometry(EYE * 1.07, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), shiny('#d9a765'), NINE * 2, false)
    this.mouth = make(new SphereGeometry(0.0105, 10, 6).scale(1, 1.3, 0.5), shiny('#4a1a12'), NINE, false)
    const strip = new BufferGeometry(), index: number[] = []
    for (let i = 0; i < NINE; i++) for (let k = 0; k < LINKS - 1; k++) { const a = (i * LINKS + k) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    strip.setAttribute('position', new BufferAttribute(new Float32Array(NINE * LINKS * 6), 3).setUsage(DynamicDrawUsage)); strip.setIndex(index); strip.setAttribute('normal', new BufferAttribute(new Float32Array(NINE * LINKS * 6).map((_, i) => i % 3 === 2 ? 1 : 0), 3))
    this.strings = new Mesh(strip, new MeshStandardMaterial({ color: '#f3e6c8', roughness: 1, side: 2 })); this.strings.frustumCulled = false; this.root.add(this.strings)
  }

  /** Exactly here, now. */
  set(up: readonly Pose[]) { this.pins.forEach((pin, id) => { const pose = up.find(u => u.id === id); pin.move = undefined; pin.away = !pose; pin.singed = pin.wobble = 0; if (pose) this.place(id, pose, pose.q) }) }
  place(id: number, at: { x: number; y: number; z: number }, turn: Turn) { const pin = this.pins[id]!; pin.at.copy(at as Vector3); pin.turn.set(turn.x, turn.y, turn.z, turn.w); pin.away = false }
  /** The strings take out `out`, and then lower everything that isn't there into its place in `up`. */
  string(out: readonly number[], up: readonly Pose[]) {
    this.pins.forEach((pin, id) => {
      const lift = out.includes(id) && !pin.away, to = up.find(u => u.id === id)
      if (lift || pin.away && to) pin.move = { from: pin.at.clone(), turn: pin.turn.clone(), lift, to, time: 0 }
    })
  }
  get busy() { return this.pins.some(pin => pin.move) }
  /** How long it will take altogether. */
  hurry() { for (const pin of this.pins) if (pin.move) pin.move.time = 9 }

  private pull(pin: Pin, id: number, dt: number) {
    const move = pin.move!, home = HOMES[id]!, { lift, wait, lower } = STRINGS, high = BOX.low + 0.06, sway = Math.sin(id * 2.3)
    move.time += dt
    if (move.lift && move.time < lift) {
      // Tight first, which stands it up, and then away.
      const t = move.time / lift, up = smooth(0.12, 1, t) ** 1.3, over = smooth(0, 0.75, t)
      pin.at.set(move.from.x + (home.x - move.from.x) * over + Math.sin(t * 11 + id) * 0.02 * (1 - t), move.from.y + (high - move.from.y) * up, move.from.z + (home.z - move.from.z) * over); pin.turn.copy(move.turn).slerp(q.setFromAxisAngle(p.set(sway, 0, 1).normalize(), Math.sin(t * 12 + id) * 0.25 * (1 - t)), smooth(0, 0.6, t)); return
    }
    pin.away = true
    const t = (move.time - (move.lift ? lift : lift * 0.6) - wait - (id % 3) * 0.03) / lower
    if (!move.to) { pin.move = undefined; return }
    if (t < 0) return
    pin.away = false
    const { to } = move, down = 1 - Math.min(1, t * 1.5) ** 2, settle = t > 0.667 ? Math.sin((t - 0.667) * 28) * 0.06 * (1 - t) * 3 : 0
    pin.at.set(to.x, high * down, to.z); pin.turn.set(to.q.x, to.q.y, to.q.z, to.q.w).multiply(q.setFromAxisAngle(p.set(sway, 0, 1).normalize(), settle + Math.sin(t * 9 + id) * 0.09 * down))
    if (t >= 1) { this.place(id, to, to.q); pin.move = undefined }
  }

  /** `watch`: where the ball is. `calm`: it's going to miss, so they can stop worrying. */
  update(dt: number, watch: { x: number; y: number; z: number }, calm: boolean, scared: number, time: number) {
    const { body, white, pupil, lid, mouth } = this, alone = this.pins.filter(pin => !pin.away).length === 1
    this.pins.forEach((pin, i) => {
      if (pin.move) this.pull(pin, i, dt)
      const hide = pin.away ? 0 : 1, fallen = !pin.move && 1 - 2 * (pin.turn.x ** 2 + pin.turn.z ** 2) < 0.75
      pin.wobble = Math.max(0, pin.wobble - dt); pin.singed = Math.max(0, pin.singed - dt * 0.12)
      // The ones at the back lean out to look, until it's close.
      const leaning = !pin.move && !fallen && pin.wobble <= 0 && !calm ? Math.sin(time * 1.1 + i) * 0.012 + (pin.at.z < HOMES[4]!.z && Math.abs(pin.at.x) < 0.05 && scared < 0.6 ? 0.07 * Math.sin(time * 0.9) : 0) : 0
      m.compose(p.copy(pin.at), leaning ? q.setFromAxisAngle(s.set(0, 0, 1), leaning).multiply(pin.turn) : q.copy(pin.turn), s.setScalar(hide)); body.setMatrixAt(i, m)
      body.setColorAt(i, tint.copy(PINE).lerp(SINGED, Math.min(1, pin.singed)))
      // Eyes, towards you, that follow the ball.
      if ((pin.blink -= dt) < 0) { pin.blink = 1.5 + Math.random() * 4; pin.shut = 0.16 }
      pin.shut = Math.max(0, pin.shut - dt)
      const dx = watch.x - pin.at.x, dy = watch.y - pin.at.y - 0.15, dz = Math.max(0.12, watch.z - pin.at.z), far = Math.hypot(dx, dy, dz), k = 1 - Math.exp(-dt * 12)
      const tx = fallen ? Math.sin(time * 7 + i) : alone && scared < 0.05 ? Math.sin(time * 2.2) : clamp(dx / far * 1.5, -1, 1), ty = fallen ? Math.cos(time * 7 + i) : alone && scared < 0.05 ? 0 : clamp(dy / far * 1.6, -1, 1)
      pin.look.x += (tx - pin.look.x) * k; pin.look.y += (ty - pin.look.y) * k
      const shut = pin.shut > 0 ? 1 : fallen ? 0.45 : calm ? 0.42 : 0.12 * (1 - scared)
      for (const e of [0, 1]) {
        const ex = (e ? 1 : -1) * EYE * 0.98, ey = 0.148, ez = 0.045, j = i * 2 + e, px = pin.look.x * 0.42, py = pin.look.y * 0.42
        white.setMatrixAt(j, n.multiplyMatrices(m, n.makeTranslation(ex, ey, ez)))
        pupil.setMatrixAt(j, n.multiplyMatrices(m, n.makeRotationFromQuaternion(q.setFromUnitVectors(s.set(0, 0, 1), p.set(px, py, Math.sqrt(1 - px * px - py * py)))).setPosition(ex + px * EYE * 0.9, ey + py * EYE * 0.9, ez + Math.sqrt(1 - px * px - py * py) * EYE * 0.9)))
        lid.setMatrixAt(j, n.multiplyMatrices(m, n.makeRotationX(-0.35 + shut * 1.95).setPosition(ex, ey, ez)))
      }
      const open = fallen ? 1.5 : calm ? 0.45 : 0.75 + scared * 0.95
      mouth.setMatrixAt(i, n.multiplyMatrices(m, n.makeScale(calm ? 1.2 : 1, open, 1).setPosition(0, 0.1, 0.0575)))
      this.string1(i, pin, hide)
    })
    for (const o of [body, white, pupil, lid, mouth]) o.instanceMatrix.needsUpdate = true
    body.instanceColor!.needsUpdate = true; this.strings.geometry.attributes.position!.needsUpdate = true
  }
  /** From the box to the top of the pin: tight when it's pulling, and slack otherwise. */
  private string1(i: number, pin: Pin, shown: number) {
    const at = this.strings.geometry.attributes.position!, top = p.set(0, TALL, 0).applyQuaternion(pin.turn).add(pin.at), home = HOMES[i]!, d = Math.hypot(top.x - home.x, top.y - BOX.low, top.z - home.z), slack = pin.move?.lift ? 0 : Math.sqrt(Math.max(0, 0.61 ** 2 - d * d)) * 0.3 * Math.sin(i * 1.9 + 0.6)
    for (let k = 0; k < LINKS; k++) { const t = k / (LINKS - 1), bend = 4 * t * (1 - t) * slack, x = home.x + (top.x - home.x) * t + bend * 0.8, y = BOX.low + 0.02 + (top.y - BOX.low - 0.02) * t - Math.abs(bend) * 0.35, z = home.z + (top.z - home.z) * t + bend * 0.3, j = (i * LINKS + k) * 2, wide = 0.0024 * shown; at.setXYZ(j, x - wide, y, z); at.setXYZ(j + 1, x + wide, y, z) }
  }
}

/** The ball, which is quietly furious. */
export class BallView {
  readonly root = new Group()
  constructor() {
    const add = (shape: BufferGeometry, color: string, x: number, y: number, z: number, turn = 0) => { const o = new Mesh(shape, new MeshStandardMaterial({ color, roughness: 0.25 })); o.position.set(x, y, z); o.rotation.z = turn; this.root.add(o); return o }
    const ball = new Mesh(new SphereGeometry(BALL, 32, 20), fabric('wood', '#8f4a22', { tile: 2, roughness: 0.22 })); ball.castShadow = ball.receiveShadow = true; this.root.add(ball)
    const r = BALL * 0.27, up = BALL * 0.42, out = BALL * 0.8
    for (const e of [-1, 1]) { add(new SphereGeometry(r, 16, 10), '#ffffff', e * r * 1.02, up, out); add(new SphereGeometry(r * 0.55, 10, 6).scale(1, 1, 0.5), '#101218', e * r * 0.72, up + r * 0.1, out + r * 0.86); add(new SphereGeometry(r * 0.95, 10, 6).scale(1.25, 0.24, 0.5), '#1d0c05', e * r * 1.05, up + r * 1.05, out + r * 0.55, e * 0.42) }
    add(new SphereGeometry(r * 0.75, 10, 6).scale(1, 0.18, 0.4), '#1d0c05', 0, -BALL * 0.12, BALL * 0.98)
  }
  set(at: { x: number; y: number; z: number }, turn: Turn = UPRIGHT) { this.root.position.copy(at as Vector3); this.root.quaternion.set(turn.x, turn.y, turn.z, turn.w) }
}
