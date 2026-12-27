import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry } from 'three'
import type { BufferGeometry, Material } from 'three'
import { HALF, HOMES, MIDDLE, PIT, RULES } from '../sim/Alley.ts'
import { FEEL } from '../sim/Roll.ts'
import { hash } from '../sim/Noise.ts'
import { bumps, fabric, weave } from './Fabric.ts'

/** The bottom of the box that the strings go up into, and how far forward it comes. */
export const BOX = { low: 0.86, high: 1.14, front: MIDDLE + 0.62, wide: 0.82 }
/** Where the wall is, on both sides of the pins. */
const WALL = MIDDLE - 0.42
const m = new Matrix4()

function picture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!)
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; return map
}
/** Paints a fabric's own texture over whatever is there. */
const grain = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, strong: number) => { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = strong; ctx.translate(x + w, y); ctx.rotate(Math.PI / 2); ctx.drawImage(weave('wood'), 0, 0, h, w); ctx.restore() }

/** The boards, with the line and the diamond marked on them. */
function boards(long: number, near: number) {
  const W = 512, H = 2048, X = (x: number) => (x / HALF / 2 + 0.5) * W, Y = (z: number) => (1 - (near - z) / long) * H
  return picture(W, H, ctx => {
    ctx.translate(0, H); ctx.scale(1, -1)
    const y = (z: number) => H - Y(z), wide = W / 9, planks = ['#dca257', '#e4ae63', '#d69a4e', '#e0a85e', '#d9a055', '#e6b269', '#d49a4f']
    for (let i = 0; i < 9; i++) for (let j = 0, from = -hash(i, 3, 5) * 500; from < H; j++) { const l = 420 + hash(i, j, 1) * 420; ctx.fillStyle = planks[Math.floor(hash(i, j, 2) * 7)]!; ctx.fillRect(i * wide, from, wide, l); grain(ctx, i * wide, from, wide, l, 0.7); ctx.fillStyle = 'rgb(70 30 8 / 0.55)'; ctx.fillRect(i * wide, from, wide, 2.5); ctx.fillRect(i * wide - 1, from, 2, l); from += l }
    ctx.strokeStyle = 'rgb(122 24 24 / 0.75)'; ctx.lineWidth = 7
    ctx.beginPath(); ctx.moveTo(0, y(-FEEL.over)); ctx.lineTo(W, y(-FEEL.over)); ctx.stroke()
    const r = RULES.gap * 2 + 0.11; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.beginPath(); for (const [a, b] of [[0, r], [r, 0], [0, -r], [-r, 0]] as const) ctx.lineTo(X(a), y(MIDDLE + b)); ctx.closePath(); ctx.stroke()
    ctx.fillStyle = 'rgb(122 24 24 / 0.6)'; for (const h of HOMES) { ctx.beginPath(); ctx.ellipse(X(h.x), y(h.z), 13, 13 * H / long / (W / HALF / 2), 0, 0, 7); ctx.fill() }
  })
}
/** The pub's wallpaper, over its green panelling. */
const paper = () => picture(256, 256, ctx => {
  ctx.fillStyle = '#6a1826'; ctx.fillRect(0, 0, 256, 256); ctx.strokeStyle = 'rgb(224 158 58 / 0.42)'; ctx.lineWidth = 5
  for (const [x, y] of [[64, 64], [192, 192], [64, 320], [192, -64]] as const) { ctx.beginPath(); ctx.moveTo(x, y - 50); ctx.quadraticCurveTo(x + 38, y, x, y + 50); ctx.quadraticCurveTo(x - 38, y, x, y - 50); ctx.moveTo(x, y - 17); ctx.lineTo(x, y + 17); ctx.stroke() }
})
const panels = () => picture(256, 256, ctx => { ctx.fillStyle = '#175a42'; ctx.fillRect(0, 0, 256, 256); grain(ctx, 0, 0, 256, 256, 0.45); for (const x of [0, 128]) { ctx.fillStyle = 'rgb(4 26 18 / 0.75)'; ctx.fillRect(x, 0, 6, 256); ctx.fillStyle = 'rgb(140 220 180 / 0.22)'; ctx.fillRect(x + 6, 0, 4, 256) } })
const sign = () => picture(1024, 176, ctx => {
  ctx.fillStyle = '#5c2a10'; ctx.fillRect(0, 0, 1024, 176); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(weave('wood'), 0, 0, 1024, 176); ctx.globalCompositeOperation = 'source-over'
  const gold = ctx.createLinearGradient(0, 20, 0, 156); gold.addColorStop(0, '#ffe6a0'); gold.addColorStop(0.5, '#e0ab3c'); gold.addColorStop(1, '#a8701c')
  ctx.strokeStyle = gold; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(18, 16, 988, 144, 12); ctx.stroke()
  ctx.fillStyle = gold; ctx.font = '900 88px "Fraunces Variable"'; ctx.textAlign = 'center'; ctx.shadowColor = '#200a02'; ctx.shadowOffsetY = 4; ctx.shadowBlur = 3; ctx.fillText('The Dog & Duffer', 512, 119, 900)
})
/** The pub's carpet, in this room's colours. */
const carpet = () => picture(256, 256, ctx => {
  const S = 256; ctx.fillStyle = '#2d0c12'; ctx.fillRect(0, 0, S, S)
  const diamond = (x: number, y: number, r: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) ctx.lineTo(x + a * r, y + b * r); ctx.fill() }
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S], [S / 2, S / 2]] as const) { diamond(x, y, 112, '#5e1a28'); diamond(x, y, 94, '#1d3a2e'); diamond(x, y, 74, '#6d1f2c'); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.fillStyle = '#b9822f'; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 26, y + Math.sin(a) * 26, 23, 11, a, 0, 7); ctx.fill() } ctx.fillStyle = '#2d0c12'; ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill() }
})

const COLD = new Color('#7a1d18'), HOT = new Color('#ff3a14'), tint = new Color()
/** The room, which doesn't move, and the arrows on the boards, which do. */
export class AlleyView {
  readonly root = new Group()
  private arrows: InstancedMesh

  constructor() {
    const add = (shape: BufferGeometry, material: Material, x: number, y: number, z: number, shadows = true) => { const o = new Mesh(shape, material); o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = shadows; this.root.add(o); return o }
    const near = 2.6, long = near - PIT, lane = add(new PlaneGeometry(HALF * 2, long), new MeshStandardMaterial({ color: '#d8cbb8', map: boards(long, near), roughness: 0.32, normalMap: bumps('wood', 1.5, 6), envMapIntensity: 0.9 }), 0, 0, near - long / 2, false)
    lane.rotation.x = -Math.PI / 2; (lane.material as MeshStandardMaterial).normalScale.setScalar(0.12)
    const rug = carpet(); rug.wrapS = rug.wrapT = RepeatWrapping; rug.repeat.set(14 / 0.62, 14 / 0.62)
    const floor = add(new PlaneGeometry(14, 14), new MeshStandardMaterial({ map: rug, normalMap: bumps('felt', 12), roughness: 1, envMapIntensity: 0 }), 0, -0.012, 0, false); floor.rotation.x = -Math.PI / 2
    const dark = fabric('wood', '#7c3f1c', { tile: 2 }), black = fabric('wood', '#3f1d0e', { tile: 1 })
    for (const s of [-1, 1]) { add(new BoxGeometry(0.1, 0.16, long), dark, s * (HALF + 0.05), 0.08, near - long / 2); add(new BoxGeometry(0.13, 0.018, long), black, s * (HALF + 0.052), 0.166, near - long / 2) }
    // The wall on both sides, and the pit in the middle.
    const print = paper(), wood = panels(); for (const t of [print, wood]) t.wrapS = t.wrapT = RepeatWrapping
    const wide = 5; print.repeat.set(wide / 0.42, 2.4 / 0.42); wood.repeat.set(wide / 0.3, 1)
    const wall = new MeshStandardMaterial({ map: print, roughness: 0.95, envMapIntensity: 0.2 }), panel = new MeshStandardMaterial({ map: wood, roughness: 0.5 }), rail = fabric('wood', '#0f3f2e')
    for (const s of [-1, 1]) { const x = s * (BOX.wide + wide / 2); add(new PlaneGeometry(wide, 2.4), wall, x, 1.75, WALL, false); add(new PlaneGeometry(wide, 0.62), panel, x, 0.31, WALL + 0.02, false); add(new BoxGeometry(wide, 0.05, 0.07), rail, x, 0.63, WALL + 0.03); add(new BoxGeometry(0.09, BOX.low, 0.6), black, s * (BOX.wide + 0.01), BOX.low / 2, WALL - 0.24); add(new BoxGeometry(0.09, BOX.low, 0.09), dark, s * (BOX.wide + 0.01), BOX.low / 2, BOX.front - 0.06) }
    add(new PlaneGeometry(BOX.wide * 2, 2), wall, 0, 2.1, WALL + 0.01, false)
    add(new PlaneGeometry(BOX.wide * 2, 1.1), new MeshStandardMaterial({ color: '#2b0d10', roughness: 1 }), 0, 0.5, PIT, false)
    // The box: planks with holes for the strings, and the pub's name.
    const deep = BOX.front - WALL; add(new BoxGeometry(BOX.wide * 2 + 0.1, BOX.high - BOX.low, deep), black, 0, (BOX.high + BOX.low) / 2, WALL + deep / 2, false)
    add(new PlaneGeometry(BOX.wide * 2 + 0.06, BOX.high - BOX.low - 0.03), new MeshStandardMaterial({ map: sign(), roughness: 0.45 }), 0, (BOX.high + BOX.low) / 2, BOX.front + 0.004, false)
    for (const s of [-1, 1]) this.light(s * 1.42)
    const chevron = new Shape(); for (const [x, y] of [[0, 0.055], [0.065, -0.01], [0.065, -0.045], [0, 0.02], [-0.065, -0.045], [-0.065, -0.01]] as const) chevron.lineTo(x, y)
    this.arrows = new InstancedMesh(new ShapeGeometry(chevron).rotateX(-Math.PI / 2), new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), ARROWS); this.arrows.frustumCulled = false; this.arrows.renderOrder = 1
    for (let i = 0; i < ARROWS; i++) this.arrows.setColorAt(i, COLD)
    this.root.add(this.arrows)
  }
  /** A brass lamp on the wall. */
  private light(x: number) {
    const brass = new MeshStandardMaterial({ color: '#c8963e', metalness: 0.9, roughness: 0.3 }), shade = new Mesh(new CylinderGeometry(0.07, 0.13, 0.15, 20, 1, true), new MeshStandardMaterial({ color: '#ffe2ae', emissive: '#ffb14a', emissiveIntensity: 1.1, side: 2 })), arm = new Mesh(new BoxGeometry(0.02, 0.02, 0.13), brass), plate = new Mesh(new SphereGeometry(0.045, 12, 8).scale(1, 1.5, 0.4), brass)
    shade.position.set(x, 1.27, WALL + 0.15); arm.position.set(x, 1.18, WALL + 0.07); plate.position.set(x, 1.18, WALL + 0.01); this.root.add(shade, arm, plate)
  }
  /** Where it's going, about a third of the way: enough to be fair, and not enough to be certain. `power` is 0 to 1. */
  aim(x: number, z: number, angle: number, power: number, strong: number, time: number) {
    const { arrows } = this
    arrows.visible = strong > 0.01
    if (!arrows.visible) return
    const material = arrows.material as MeshBasicMaterial; material.opacity = 0.85 * strong
    tint.copy(COLD).lerp(HOT, power)
    for (let i = 0; i < ARROWS; i++) { const d = 0.2 + i * 0.17 + (time * (0.15 + power * 0.5)) % 0.17, k = Math.min(1, i + 0.4, (ARROWS - i) * 0.45); arrows.setMatrixAt(i, m.makeRotationY(-angle).scale(SCALE.setScalar(k)).setPosition(x + Math.sin(angle) * d, 0.004, z - Math.cos(angle) * d)); arrows.setColorAt(i, tint) }
    arrows.instanceMatrix.needsUpdate = true; arrows.instanceColor!.needsUpdate = true
  }
}
const ARROWS = 8, SCALE = new Mesh().scale.clone()
