import { BackSide, BoxGeometry, Color, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PointLight, Scene, SpotLight, Vector3, WebGLRenderer } from 'three'
import { MIDDLE } from '../sim/Alley.ts'
import { clamp, lerp, smooth } from '../sim/Noise.ts'

/** Half of the lens, up and down. */
const LENS = Math.tan(15.5 * Math.PI / 180)
const at = new Vector3(), look = new Vector3()

/** The renderer, the lights, and a camera that sits low behind the ball and then goes to look at the pins. */
export class Stage {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(31, 1, 0.1, 40)
  readonly lamp = new SpotLight('#ffe9c8', 60, 0, 0.95, 0.8, 1.6)
  width = 1
  height = 1
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = { time: 0, frames: 0 }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    const r = this.renderer, { lamp, scene } = this
    r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap
    lamp.position.set(-1.3, 3.3, -0.9); lamp.target.position.set(0.1, 0, -2.7)
    lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.radius = 3; lamp.shadow.bias = -0.0005; lamp.shadow.normalBias = 0.006
    lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 9
    // A bulb in the box over the pins.
    const bulb = new PointLight('#ffd9a0', 1.7, 3.2, 1.5); bulb.position.set(0, 0.8, MIDDLE + 0.75)
    scene.background = new Color('#2a1013')
    scene.add(lamp, lamp.target, bulb, new HemisphereLight('#fff0dc', '#7a5648', 1.5))
    const room = new Scene(), box = (w: number, h: number, d: number, x: number, y: number, z: number, light: number) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial()); (m.material as MeshBasicMaterial).color.set('#ffeccf').multiplyScalar(light); m.position.set(x, y, z); room.add(m) }
    room.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: '#4a3530', side: BackSide })))
    box(9, 0.5, 3, -6, 15, 4, 7); box(0.5, 9, 3, -17, 4, 6, 3); box(14, 0.5, 14, 0, 19, 0, 0.9)
    const generator = new PMREMGenerator(r)
    scene.environment = generator.fromScene(room, 0.02).texture; scene.environmentIntensity = 0.45
    generator.dispose()
  }

  size() {
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement
    if (!w || !h) return false
    if (w !== this.width || h !== this.height) { this.width = w; this.height = h; this.camera.aspect = w / h; this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false) }
    return true
  }
  /**
   * `x`: where the ball is along the line. `follow`: from 0, behind the line, to 1, close to the pins. `aside`: how far round to one side it goes.
   * `shift` moves the picture out of the way of the menus, in parts of the screen.
   */
  frame(x: number, follow: number, aside: number, shift = { x: 0, y: 0 }, shake = { x: 0, y: 0 }) {
    const { camera, width: w, height: h } = this, f = smooth(0, 1, follow), wide = w / h
    // Close enough for the diamond to fill the width, or the height.
    const near = clamp(0.62 / (LENS * Math.min(wide, 1.35)), 1.7, 5.2)
    at.set(lerp(x * 0.75, aside, f), lerp(0.98, 0.62 + near * 0.13, f), lerp(2.55, MIDDLE + near, f)); look.set(lerp(x * 0.22, 0, f), lerp(wide > 1 ? 0.13 : 0.2, 0.14, f), lerp(-2.15, MIDDLE + 0.05, f))
    camera.position.copy(at); camera.lookAt(look)
    camera.setViewOffset(w, h, -shift.x * w + shake.x, -shift.y * h + shake.y, w, h)
  }
  /** Pixels in a metre, where the ball waits. */
  get scale() { return this.height / (2 * LENS * this.camera.position.length()) }

  render() { this.renderer.render(this.scene, this.camera) }
  /** Draws fewer pixels if this device can't keep up. */
  pace(ms: number) {
    if (ms > 200) return
    this.slow.time += ms; this.slow.frames++
    if (this.slow.time < 2500) return
    const average = this.slow.time / this.slow.frames, { lamp } = this
    this.slow = { time: 0, frames: 0 }
    if (average > 21 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(this.width, this.height, false) }
    else if (average > 26 && lamp.shadow.mapSize.x > 1024) { lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.map?.dispose(); lamp.shadow.map = null }
  }
  dispose() { this.renderer.dispose() }
}
