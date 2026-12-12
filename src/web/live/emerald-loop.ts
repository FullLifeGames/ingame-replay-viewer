// The Emerald page's frame loop (#193): on each animation frame it grants the run its frames by
// the tick rule, writes the held keys, draws the newest whole frame and calls `tick`, so the
// player looks at the live block once after each frame drawn. A hidden tab gets no animation
// frame, so the game stands still there; the player takes the Showdown tab's messages meanwhile.
import { FRAME_HEIGHT, FRAME_WIDTH } from '../wasm/frame'
import { readFrame } from '../wasm/frame-swap'
import { grant, holdKeys, readStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'
import type { KeyHolder } from './keys'

export interface LoopDeps {
  readonly canvas: HTMLCanvasElement
  readonly current: () => Run | undefined
  readonly holder: KeyHolder
  /** Called after each frame drawn, with or without a run. */
  readonly tick: () => void
}

export function drawLoop({ canvas, current, holder, tick }: LoopDeps): void {
  const context = canvas.getContext('2d')
  const image = new ImageData(FRAME_WIDTH, FRAME_HEIGHT)
  const draw = (now: number) => {
    requestAnimationFrame(draw)
    const run = current()
    if (run !== undefined) {
      const status = readStatus(run.control)
      grant(run.control, run.clock.allowed(now, status.frame))
      holdKeys(run.control, holder.bits(status.frame))
      readFrame(run.control, run.frames, image.data)
      context?.putImageData(image, 0, 0)
    }
    tick()
  }
  requestAnimationFrame(draw)
  // Back in view, the game goes on from where it stood.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') current()?.clock.resume(performance.now())
  })
}
