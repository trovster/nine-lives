import RAPIER from '@dimforge/rapier3d-deterministic-compat'
import type { RigidBody } from '@dimforge/rapier3d-deterministic-compat'
import { clamp } from './Noise.ts'

/**
 * The boards, the sides, nine pins and a ball, in metres. x goes right, y up, and z towards you: you roll from z = 0 along -z.
 * Every ball gets a new alley, made from where the pins stand. So the same ball at the same pins always does the same thing, on any device.
 */
export const HALF = 0.65, PIT = -5, BALL = 0.085, TALL = 0.27, STEP = 1 / 120
/** The middle of the diamond, and how far apart its rows are. */
export const MIDDLE = -4.1
export const RULES = {
  gap: 0.175, pin: 0.7, ball: 1.7, grip: 0.42, bounce: 0.35, ballGrip: 0.3,
  /** The slowest and fastest balls, and how far a ball can turn from straight ahead. */
  slow: 2.2, fast: 8.5, widest: 0.16,
  /** A pin is down if it leans further than this (the cosine), or has gone this far. */
  lean: 0.75, gone: 0.45, longest: 4.5,
}
/** A pin's outline, from the floor up: how high, and how far across. It's fat in the middle, like the ones in a pub. */
export const PROFILE = [[0, 0.036], [0.012, 0.039], [0.06, 0.054], [0.125, 0.064], [0.17, 0.057], [0.215, 0.04], [0.25, 0.029], [TALL, 0.024]] as const

export interface Turn { x: number; y: number; z: number; w: number }
export interface Pose { id: number; x: number; y: number; z: number; q: Turn }
/** Where the ball starts along the line, which way it goes (0 is straight, and right is more), and how fast. */
export interface Roll { x: number; angle: number; speed: number }
export type Knock = { type: 'pin'; id: number; hard: number; x: number; y: number; z: number } | { type: 'side'; hard: number; x: number; z: number } | { type: 'back'; hard: number }

/** One, two, three, two, one, with a corner towards you: the front pin is 0, and the back one is 8. */
export const HOMES: readonly { x: number; z: number }[] = [[0, 2], [-1, 1], [1, 1], [-2, 0], [0, 0], [2, 0], [-1, -1], [1, -1], [0, -2]].map(([x, z]) => ({ x: x! * RULES.gap, z: MIDDLE + z! * RULES.gap }))
export const diamond = (ids: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8]): Pose[] => ids.map(id => ({ id, ...HOMES[id]!, y: 0, q: { x: 0, y: 0, z: 0, w: 1 } }))
/** How upright something is: 1 standing, and 0 on its side. */
export const upright = (q: Turn) => 1 - 2 * (q.x * q.x + q.z * q.z)

/** Rapier has to unpack itself before anything else. */
export const ready = () => RAPIER.init()
let hull: Float32Array | undefined
const outline = () => hull ??= new Float32Array(PROFILE.flatMap(([y, r]) => Array.from({ length: 14 }, (_, i) => [Math.cos(i / 7 * Math.PI) * r, y, Math.sin(i / 7 * Math.PI) * r]).flat()))

export class Alley {
  readonly pins: { id: number; body: RigidBody; from: Pose; speed: number }[]
  ball?: RigidBody
  /** It hit the side before it hit a pin, so it doesn't count. */
  cush = false
  /** Whether it has hit a pin. */
  touched = false
  time = 0
  private world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  private still = 0
  private last = { x: 0, z: 0 }

  constructor(poses: readonly Pose[] = diamond()) {
    const { world } = this
    world.timestep = STEP
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, bounce = 0.3) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setFriction(RULES.grip).setRestitution(bounce))
    box(0, -0.1, -2, 6, 0.2, 12, 0.1)
    for (const s of [-1, 1]) { box(s * (HALF + 0.05), 0.08, -2, 0.1, 0.16, 12, 0.45); box(s * 1.05, 1, -2, 0.1, 2, 12, 0.1) }
    box(0, 1, PIT - 0.1, 6, 2, 0.2, 0.05)
    this.pins = poses.map(p => {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(p.q).setAngularDamping(0.8).setLinearDamping(0.35).setCcdEnabled(true))
      world.createCollider(RAPIER.ColliderDesc.convexHull(outline())!.setMass(RULES.pin).setFriction(RULES.grip).setRestitution(RULES.bounce), body)
      return { id: p.id, body, from: p, speed: 0 }
    })
  }

  roll({ x, angle, speed }: Roll) {
    const v = clamp(speed, RULES.slow, RULES.fast), a = clamp(angle, -RULES.widest, RULES.widest), vx = Math.sin(a) * v, vz = -Math.cos(a) * v
    this.ball = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(clamp(x, -HALF + BALL, HALF - BALL), BALL + 0.001, 0).setLinvel(vx, 0, vz).setAngvel({ x: vz / BALL, y: 0, z: -vx / BALL }).setCcdEnabled(true).setLinearDamping(0.06).setAngularDamping(0.06))
    this.world.createCollider(RAPIER.ColliderDesc.ball(BALL).setMass(RULES.ball).setFriction(RULES.ballGrip).setRestitution(0.25), this.ball)
    this.last = { x: vx, z: vz }
  }
  /** One step. What was hit is added to `knocks`. */
  step(knocks: Knock[] = []) {
    this.world.step(); this.time += STEP
    let quick = 0
    for (const p of this.pins) {
      const v = p.body.linvel(), s = Math.hypot(v.x, v.y, v.z), w = p.body.angvel(), at = p.body.translation(), jump = Math.abs(s - p.speed)
      if (jump > 0.12) { knocks.push({ type: 'pin', id: p.id, hard: jump, x: at.x, y: at.y + 0.12, z: at.z }); this.touched = true }
      p.speed = s
      const moving = Math.max(s, Math.hypot(w.x, w.y, w.z) * 0.1)
      if (moving > 0.3 || !this.fell(p)) quick = Math.max(quick, moving) // one that's down can roll about on its own
    }
    const { ball } = this
    if (ball) {
      const v = ball.linvel(), at = ball.translation()
      if (Math.abs(at.x) > HALF - BALL - 0.012 && Math.abs(v.x - this.last.x) > 0.04) { knocks.push({ type: 'side', hard: Math.abs(v.x - this.last.x), x: at.x, z: at.z }); if (!this.touched) this.cush = true }
      else if (at.z < PIT + BALL + 0.03 && Math.abs(v.z - this.last.z) > 0.3) knocks.push({ type: 'back', hard: Math.abs(v.z - this.last.z) })
      this.last = { x: v.x, z: v.z }
      if (at.z > MIDDLE - 0.5) quick = Math.max(quick, Math.hypot(v.x, v.z))
    }
    this.still = quick < 0.04 ? this.still + STEP : 0
  }
  /** Everything has stopped, or has had long enough. */
  get done() { return this.time > 0.3 && this.still > 0.25 || this.time > RULES.longest }
  fell(p: Alley['pins'][number]) { const at = p.body.translation(); return upright(p.body.rotation()) < RULES.lean || Math.hypot(at.x - p.from.x, at.z - p.from.z) > RULES.gone || at.y > 0.1 || Math.abs(at.x) > HALF }
  get down() { return this.pins.filter(p => this.fell(p)).map(p => p.id) }
  /** The ones still standing, set straight where they are. */
  standing(): Pose[] { return this.pins.filter(p => !this.fell(p)).map(p => { const { x, z } = p.body.translation(), q = p.body.rotation(), n = Math.hypot(q.y, q.w) || 1; return { id: p.id, x, y: 0, z, q: { x: 0, y: q.y / n, z: 0, w: q.w / n } } }) }
  free() { this.world.free() }
}

/** Rolls a ball without anybody watching. */
export function trial(poses: readonly Pose[], roll: Roll) {
  const alley = new Alley(poses); alley.roll(roll)
  while (!alley.done) alley.step()
  const result = { down: alley.down, cush: alley.cush, standing: alley.standing(), time: alley.time }
  alley.free(); return result
}
