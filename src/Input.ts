interface Does {
  /** Times are in seconds, and distances in pixels, with y going up. */
  down: (t: number) => void; drag: (t: number, dx: number, dy: number) => void; up: (t: number) => void
  /** Space was let go of. */
  roll: () => void; cancel: () => void; pause: () => void; mute: () => void; touched: () => void
}
const LINE: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }, TURN: Record<string, number> = { KeyA: -1, KeyD: 1 }

/** Fingers, the mouse and the keyboard. */
export class Input {
  private held = new Set<string>()
  private finger?: { id: number; x: number; y: number }
  private controller = new AbortController()

  constructor(surface: HTMLElement, on: Does) {
    const { signal } = this.controller
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') on.touched()
      if (this.finger || e.button || (e.target as Element).closest('button')) return
      this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; on.down(e.timeStamp / 1000)
    }, { signal })
    const move = (e: PointerEvent) => { const f = this.finger; if (f?.id !== e.pointerId || e.clientX === f.x && e.clientY === f.y) return; on.drag(e.timeStamp / 1000, e.clientX - f.x, f.y - e.clientY); f.x = e.clientX; f.y = e.clientY }
    addEventListener('pointermove', move, { signal })
    const up = (e: PointerEvent) => { if (this.finger?.id !== e.pointerId) return; if (e.type === 'pointerup') { move(e); on.up(e.timeStamp / 1000) } else on.cancel(); this.finger = undefined }
    addEventListener('pointerup', up, { signal }); addEventListener('pointercancel', up, { signal })
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Escape' && this.power) { this.held.clear(); on.cancel() }
      else if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) on.pause() } else if (e.code === 'KeyM') { if (!e.repeat) on.mute() }
      else if (e.code in LINE || e.code in TURN || e.code === 'Space' && !(e.target as Element).closest?.('button, input')) { if (!(e.target as Element).closest?.('input')) e.preventDefault(); if (!e.repeat) this.held.add(e.code) }
    }, { signal })
    addEventListener('keyup', e => { const was = this.power; this.held.delete(e.code); if (was && !this.power) on.roll() }, { signal })
    addEventListener('contextmenu', e => e.preventDefault(), { signal })
  }
  private sum(keys: Record<string, number>) { let x = 0; for (const k of this.held) x += keys[k] ?? 0; return x }
  get along() { return this.sum(LINE) }
  get turning() { return this.sum(TURN) }
  /** Whether Space is held. */
  get power() { return this.held.has('Space') }
  clear() { this.held.clear(); this.finger = undefined }
  dispose() { this.controller.abort() }
}
