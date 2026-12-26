// The Emerald page's frame loop (#193), with the browser's frame, image and document stubbed: what
// one animation frame does with a run and without one, and what coming back into view does.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readFrame } from '../wasm/frame-swap'
import type { TickClock } from '../wasm/clock'
import { grant, holdKeys, readOpening, readStatus } from '../wasm/protocol'
import type { Run } from '../wasm/run'
import { drawLoop, SILENT_MS, TIMER_MS } from './emerald-loop'
import type { KeyHolder } from './keys'

vi.mock('../wasm/protocol', () => ({
  grant: vi.fn(),
  holdKeys: vi.fn(),
  readOpening: vi.fn(),
  readStatus: vi.fn(),
}))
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

function loop(run?: Run, keepsOn = false) {
  const putImageData = vi.fn()
  const canvas = { getContext: () => ({ putImageData }) } as unknown as HTMLCanvasElement
  const tick = vi.fn()
  const holder = { bits: (frame: number) => frame + 1 } as KeyHolder
  drawLoop({ canvas, current: () => run, holder, tick, keepsOn })
  /** The browser's next animation frame. */
  const frame = (now: number) => frames.shift()?.(now)
  return { frame, tick, putImageData }
}

const running = () => {
  const [allowed, resume] = [vi.fn<TickClock['allowed']>(() => 9), vi.fn()]
  const clock = { allowed, resume }
  const run = { control: new Int32Array(1), frames: {}, clock, opening: 0 } as unknown as Run
  return { run, allowed, resume }
}

describe('the frame loop (#230)', () => {
  // Scene: the game goes to the turn of a battle past turn 1 (#260).
  it('grants and draws nothing until the opening is over, and then counts from there', () => {
    const { run, resume } = running()
    Object.assign(run, { opening: 12, pressedAt: 50 })
    vi.mocked(readOpening).mockReturnValue(12)
    const { frame, tick, putImageData } = loop(run)
    frame(100)
    expect(grant).not.toHaveBeenCalled()
    expect(putImageData).not.toHaveBeenCalled()
    expect(tick).toHaveBeenCalledTimes(1)
    vi.mocked(readOpening).mockReturnValue(0)
    frame(200)
    expect(resume).toHaveBeenCalledWith(200)
    expect(grant).toHaveBeenCalledTimes(1)
    expect(putImageData).toHaveBeenCalledTimes(1)
  })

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

// Scene: the frame in Showdown's battle room is out of sight, and the browser draws it no more. The
// clock of these specs is the timers' own.
describe('the loop without the browser’s frames (#248)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'performance'] })
    page.visibilityState = 'visible'
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('goes on by a timer once no frame came for a while', () => {
    const { run } = running()
    const { tick } = loop(run, true)
    vi.advanceTimersByTime(SILENT_MS - TIMER_MS)
    expect(tick).not.toHaveBeenCalled()
    vi.advanceTimersByTime(TIMER_MS * 4)
    expect(tick).toHaveBeenCalledTimes(4)
    expect(grant).toHaveBeenCalledTimes(4)
  })

  it('leaves the game to the browser’s frames while they come', () => {
    const { run } = running()
    const { frame, tick } = loop(run, true)
    for (let at = 0; at < 20; at++) {
      vi.advanceTimersByTime(TIMER_MS)
      frame(performance.now())
    }
    expect(tick).toHaveBeenCalledTimes(20)
  })

  it('never asks the clock for a moment before its last one', () => {
    const { run, allowed } = running()
    const { frame } = loop(run, true)
    vi.advanceTimersByTime(SILENT_MS)
    const last = performance.now()
    frame(last - 9)
    expect(allowed.mock.calls.map(([now]) => now)).toEqual([last, last])
  })

  it('stands still in a tab in the background, and on a page of its own', () => {
    const { run } = running()
    const [room, own] = [loop(run, true), loop(run)]
    page.visibilityState = 'hidden'
    vi.advanceTimersByTime(2000)
    expect(room.tick).not.toHaveBeenCalled()
    page.visibilityState = 'visible'
    vi.advanceTimersByTime(2000)
    expect(own.tick).not.toHaveBeenCalled()
  })
})
