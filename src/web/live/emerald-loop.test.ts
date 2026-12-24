// The Emerald page's frame loop (#193), with the browser's frame, image and document stubbed: what
// one animation frame does with a run and without one, and what coming back into view does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readFrame } from '../wasm/frame-swap'
import { grant, holdKeys, readStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'
import { drawLoop } from './emerald-loop'
import type { KeyHolder } from './keys'

vi.mock('../wasm/protocol', () => ({ grant: vi.fn(), holdKeys: vi.fn(), readStatus: vi.fn() }))
vi.mock('../wasm/frame-swap', () => ({ readFrame: vi.fn() }))

let frames: ((now: number) => void)[]
let visibility: () => void
const page = { visibilityState: 'hidden', addEventListener: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  frames = []
  page.addEventListener.mockImplementation((_: string, listener: () => void) => {
    visibility = listener
  })
  vi.stubGlobal('requestAnimationFrame', (draw: (now: number) => void) => frames.push(draw))
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data = new Uint8ClampedArray(4)
    },
  )
  vi.stubGlobal('document', page)
  vi.mocked(readStatus).mockReturnValue({ frame: 7 } as ReturnType<typeof readStatus>)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function loop(run?: Run) {
  const putImageData = vi.fn()
  const canvas = { getContext: () => ({ putImageData }) } as unknown as HTMLCanvasElement
  const tick = vi.fn()
  const holder = { bits: (frame: number) => frame + 1 } as KeyHolder
  drawLoop({ canvas, current: () => run, holder, tick })
  /** The browser's next animation frame. */
  const frame = (now: number) => frames.shift()?.(now)
  return { frame, tick, putImageData }
}

const running = () => {
  const [allowed, resume] = [vi.fn(() => 9), vi.fn()]
  const clock = { allowed, resume }
  const run = { control: new Int32Array(1), frames: {}, clock } as unknown as Run
  return { run, allowed, resume }
}

describe('the frame loop (#230)', () => {
  it('grants the run its frames, writes the keys, draws and ticks', () => {
    const { run, allowed } = running()
    const { frame, tick, putImageData } = loop(run)
    frame(100)
    expect(allowed).toHaveBeenCalledWith(100, 7)
    expect(grant).toHaveBeenCalledWith(run.control, 9)
    expect(holdKeys).toHaveBeenCalledWith(run.control, 8)
    expect(readFrame).toHaveBeenCalled()
    expect(putImageData).toHaveBeenCalledTimes(1)
    expect(tick).toHaveBeenCalledTimes(1)
    expect(frames).toHaveLength(1)
  })

  it('ticks on each frame without a run', () => {
    const { frame, tick, putImageData } = loop()
    frame(1)
    frame(2)
    expect(tick).toHaveBeenCalledTimes(2)
    expect(grant).not.toHaveBeenCalled()
    expect(putImageData).not.toHaveBeenCalled()
  })

  it('resumes the clock once the page is in view again, not while it is hidden', () => {
    const { run, resume } = running()
    loop(run)
    page.visibilityState = 'hidden'
    visibility()
    expect(resume).not.toHaveBeenCalled()
    page.visibilityState = 'visible'
    visibility()
    expect(resume).toHaveBeenCalledTimes(1)
  })
})
