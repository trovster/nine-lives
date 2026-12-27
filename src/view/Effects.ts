import { BoxGeometry, BufferAttribute, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Shape, ShapeGeometry, SphereGeometry, Vector3 } from 'three'
import type { BufferGeometry, Material } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(), axis = new Vector3(), tint = new Color()
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: number; spin: number; life: number; age: number; size: number; grow: number; fall: number; ax: number }

/** A pool of small things that fly about and shrink away. */
class Bits {
  readonly mesh: InstancedMesh
  private bits: (Bit | undefined)[]
  private next = 0
  constructor(shape: BufferGeometry, material: Material, count: number) {
    this.mesh = new InstancedMesh(shape, material, count)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false; this.mesh.visible = false
    this.bits = Array.from({ length: count })
    m.makeScale(0, 0, 0)
    for (let i = 0; i < count; i++) { this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, tint.set('#fff')) }
  }
  add(color: string, bit: Partial<Bit>) {
    const i = this.next; this.next = (this.next + 1) % this.bits.length
    this.bits[i] = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 18, life: 0.4, age: 0, size: 1, grow: 0, fall: 0, ax: Math.random() * 6, ...bit }
    this.mesh.setColorAt(i, tint.set(color)); this.mesh.instanceColor!.needsUpdate = true
  }
  update(dt: number) {
    this.mesh.visible = this.bits.some(Boolean)
    if (this.mesh.visible) this.bits.forEach((b, i) => {
      if (!b) return
      b.age += dt
      const drag = Math.exp(-dt * 2.4)
      b.vx *= drag; b.vz *= drag; b.vy -= b.fall * dt
      b.x += b.vx * dt; b.y = Math.max(0.006, b.y + b.vy * dt); b.z += b.vz * dt; b.turn += b.spin * dt
      const t = b.age / b.life, k = t >= 1 ? 0 : b.size * (1 + b.grow * t) * Math.min(1, (1 - t) * 2)
      this.mesh.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q.setFromAxisAngle(axis.set(Math.sin(b.ax), Math.cos(b.ax), 0.6).normalize(), b.turn), s.setScalar(k)))
      if (t >= 1) this.bits[i] = undefined
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
  clear() { m.makeScale(0, 0, 0); this.bits.fill(undefined); for (let i = 0; i < this.bits.length; i++) this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true }
}

const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!
const PARTY = ['#f2b53a', '#d9302a', '#ff7a1c', '#fff3dc', '#35a88f'], FLAMES = 44

/** A cartoon flame, one tall, from the floor up: orange, with yellow in the middle. */
function flame() {
  const part = (points: readonly (readonly number[])[], z: number, low: string, high: string) => {
    const shape = new Shape(); shape.moveTo(points[0]![0]!, points[0]![1]!)
    for (const [a, b, c, d, e, f] of points.slice(1)) shape.bezierCurveTo(a!, b!, c!, d!, e!, f!)
    const g = new ShapeGeometry(shape, 5).translate(0, 0, z), at = g.attributes.position!, colors = new Float32Array(at.count * 3), from = new Color(low), to = new Color(high)
    for (let i = 0; i < at.count; i++) tint.copy(from).lerp(to, Math.max(0, Math.min(1, at.getY(i)))).toArray(colors, i * 3)
    g.setAttribute('color', new BufferAttribute(colors, 3)); return g
  }
  return mergeGeometries([
    part([[0, -0.05], [-0.42, -0.05, -0.46, 0.3, -0.28, 0.52], [-0.24, 0.4, -0.2, 0.38, -0.16, 0.42], [-0.24, 0.7, -0.02, 0.84, 0.05, 1], [0.08, 0.8, 0.22, 0.74, 0.26, 0.56], [0.34, 0.6, 0.32, 0.68, 0.32, 0.72], [0.56, 0.42, 0.42, -0.05, 0, -0.05]], 0, '#e8300f', '#ffb52a'),
    part([[0, -0.03], [-0.22, -0.03, -0.24, 0.16, -0.12, 0.3], [-0.08, 0.24, -0.04, 0.28, -0.02, 0.36], [0, 0.46, 0.05, 0.52, 0.08, 0.58], [0.08, 0.42, 0.22, 0.36, 0.2, 0.18], [0.18, 0.04, 0.12, -0.03, 0, -0.03]], 0.02, '#ffd23a', '#fff0a0'),
  ])
}

/** What flies off when something is hit, and the fire. */
export class Effects {
  readonly root = new Group()
  private chips = new Bits(new BoxGeometry(0.022, 0.005, 0.009), new MeshBasicMaterial(), 80)
  private paper = new Bits(new BoxGeometry(0.036, 0.024, 0.002), new MeshStandardMaterial({ roughness: 0.8 }), 90)
  private smoke = new Bits(new SphereGeometry(0.05, 10, 8), new MeshStandardMaterial({ roughness: 1, transparent: true, opacity: 0.55, depthWrite: false }), 14)
  private fire = new InstancedMesh(flame(), new MeshBasicMaterial({ vertexColors: true, side: 2, toneMapped: false }), FLAMES)
  private burning = 0

  constructor() { this.fire.frustumCulled = false; this.root.add(this.chips.mesh, this.paper.mesh, this.smoke.mesh, this.fire) }
  clear() { for (const b of [this.chips, this.paper, this.smoke]) b.clear() }
  /** Call it before `burn`, every frame. */
  update(dt: number) { for (const b of [this.chips, this.paper, this.smoke]) b.update(dt); this.burning = 0; this.fire.count = 0 }

  /** A few flames, here, for this frame. */
  burn(x: number, y: number, z: number, size: number, count: number, time: number, back = 0) {
    for (let i = 0; i < count && this.burning < FLAMES; i++) {
      const k = this.burning++, t = time * 9 + i * 2.1 + k, side = count > 1 ? (i / (count - 1) - 0.5) * 2 : 0, tall = size * (1 - Math.abs(side) * 0.35) * (0.86 + Math.sin(t) * 0.16)
      q.setFromAxisAngle(axis.set(1, 0, 0), back).multiply(QUARTER.setFromAxisAngle(p.set(0, 0, 1), -side * 0.4 + Math.sin(t * 0.7) * 0.1))
      this.fire.setMatrixAt(k, m.compose(p.set(x + side * size * 0.32, y, z + 0.012 * (i % 2)), q, s.set(size * 0.8 * (Math.sin(t * 1.3) > 0 ? 1 : -1), tall, size)))
    }
    this.fire.count = this.burning; this.fire.instanceMatrix.needsUpdate = true
  }
  hit(x: number, y: number, z: number, hard: number) { const count = Math.round(Math.min(7, 1 + hard * 1.6)); for (let i = 0; i < count; i++) { const a = Math.random() * 6.3, v = 0.3 + Math.random() * 0.8 + hard * 0.15; this.chips.add(any(['#ffe9b8', '#fff6df', '#e0a458']), { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 0.4 + Math.random() * 1.1, fall: 5, life: 0.35 + Math.random() * 0.35, size: 0.6 + Math.random() * 0.8 }) } }
  puff(x: number, y: number, z: number) { for (let i = 0; i < 9; i++) this.smoke.add(any(['#d8cfc8', '#bfb4ae', '#efe8e0']), { x: x + (Math.random() - 0.5) * 0.12, y, z, vx: (Math.random() - 0.5) * 0.3, vy: 0.2 + Math.random() * 0.3, vz: 0.1, life: 0.9 + Math.random() * 0.5, size: 0.5 + Math.random() * 0.5, grow: 1.6, spin: 0 }) }
  party(x: number, y: number, z: number) { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.3, v = 0.3 + Math.random() * 1.6; this.paper.add(any(PARTY), { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v * 0.7 + 0.3, vy: 1.2 + Math.random() * 2, fall: 2.4, life: 1.3 + Math.random(), size: 0.7 + Math.random() * 0.8 }) } }
}
const QUARTER = new Quaternion()
