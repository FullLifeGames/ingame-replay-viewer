// The Emerald page's frame loop (#193): on each animation frame it grants the run its frames by
// the tick rule, writes the held keys, draws the newest whole frame and calls `tick`, so the
// player looks at the live block once after each frame drawn. A hidden tab gets no animation
// frame, so the game stands still there; the player takes the Showdown tab's messages meanwhile.
// In Showdown's battle room the game goes on while its frame is out of sight (#248). A browser may
// draw such a frame no more, so there a timer takes the loop over while no animation frame comes.
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'
import { readFrame } from '../wasm/frame-swap'
import { stillOpening } from '../wasm/opening'
import { grant, holdKeys, readStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'
import type { KeyHolder } from './keys'

/** How long no animation frame came before the timer takes over: longer than the late frames of a
 * loaded machine (../wasm/clock.ts). */
export const SILENT_MS = 600
/** The timer's own pace. The clock pays its gap in full. */
export const TIMER_MS = 100

export interface LoopDeps {
  readonly canvas: HTMLCanvasElement
  readonly current: () => Run | undefined
  readonly holder: KeyHolder
  /** Called after each frame drawn, with or without a run. */
  readonly tick: () => void
  /** The game goes on without the browser's frames while the tab is in view. */
  readonly keepsOn?: boolean
}

export function drawLoop({ canvas, current, holder, tick, keepsOn = false }: LoopDeps): void {
  const context = canvas.getContext('2d')
  const image = new ImageData(FRAME_WIDTH, FRAME_HEIGHT)
  let last = 0
  const step = (now: number) => {
    // A frame's stamp may lie before the timer's last look, and the clock counts forward alone.
    last = Math.max(last, now)
    const run = current()
    // On the way to a battle's turn nothing is granted or drawn (#260).
    if (run !== undefined && !stillOpening(run, now)) {
      const status = readStatus(run.control)
      grant(run.control, run.clock.allowed(last, status.frame))
      holdKeys(run.control, holder.bits(status.frame))
      readFrame(run.control, run.frames, image.data)
      context?.putImageData(image, 0, 0)
    }
    tick()
  }
  let drawn = performance.now()
  const draw = (now: number) => {
    requestAnimationFrame(draw)
    drawn = performance.now()
    step(now)
  }
  requestAnimationFrame(draw)
  if (keepsOn) {
    setInterval(() => {
      const now = performance.now()
      if (document.visibilityState === 'visible' && now - drawn >= SILENT_MS) step(now)
    }, TIMER_MS)
  }
  // Back in view, the game goes on from where it stood.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') current()?.clock.resume(performance.now())
  })
}
