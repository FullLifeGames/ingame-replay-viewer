// The frame meter on invented times (#266): each pass of the core's loop is told as the page tells
// it, before our hook, after it, and after the core's iteration with the frame counter.
import { describe, expect, it } from 'vitest'

import { type FrameMeter, frameMeter, type Measured } from './frame-meter.ts'

interface Pass {
  hookMs?: number
  coreMs?: number
  frames?: number
}

/** Runs passes back to back on a meter; `at` and `frame` move on with each. */
function loop(meter: FrameMeter) {
  const state = { at: 1000, frame: 0 }
  const pass = ({ hookMs = 0, coreMs = 20, frames = 1 }: Pass = {}) => {
    meter.before(state.at)
    meter.hooked((state.at += hookMs))
    state.frame += frames
    meter.after((state.at += coreMs), state.frame)
  }
  const run = (passes: number, made?: Pass) => {
    for (let n = 0; n < passes; n += 1) pass(made)
  }
  const read = (): Measured => meter.read(state.at)
  pass()
  return { state, run, read }
}

describe('frameMeter', () => {
  it('counts 600 frames of 20 ms as 50 a second and 20 ms in the core', () => {
    const { run, read } = loop(frameMeter())
    run(600)
    const measured = read()
    expect(measured.fpsShort).toBeCloseTo(50, 0)
    expect(measured.fpsLong).toBeCloseTo(50, 5)
    expect(measured.longSeconds).toBeCloseTo(12, 5)
    expect(measured.coreMs).toBeCloseTo(20, 5)
    expect(measured.hookMs).toBe(0)
    expect(measured.gaps).toBe(0)
  })

  it('has no figure before its second pass', () => {
    const measured = loop(frameMeter()).read()
    expect(measured.fpsShort).toBeUndefined()
    expect(measured.coreMs).toBeUndefined()
    expect(measured.soundLost).toBeUndefined()
    expect(measured.startFps).toBeUndefined()
  })

  // Scene: a browser that rounds its clock to a millisecond. Most hooks read 0, one in four reads
  // 1.
  it('takes the hook’s time from the sum of whole milliseconds', () => {
    const { run, read } = loop(frameMeter())
    for (let n = 0; n < 100; n += 1) {
      run(3, { coreMs: 20 })
      run(1, { hookMs: 1, coreMs: 19 })
    }
    expect(read().hookMs).toBeCloseTo(0.25, 5)
  })

  it('counts a pass without a frame as waiting, apart from the core’s time', () => {
    const { run, read } = loop(frameMeter())
    for (let n = 0; n < 50; n += 1) {
      run(1, { coreMs: 18 })
      run(1, { coreMs: 2, frames: 0 })
    }
    const measured = read()
    expect(measured.idleShare).toBeCloseTo(0.5, 5)
    expect(measured.coreMs).toBeCloseTo(18, 5)
    expect(measured.fpsLong).toBeCloseTo(50, 5)
  })

  it('counts one gap of 210 ms and names it the longest', () => {
    const { run, read } = loop(frameMeter())
    run(100)
    run(1, { coreMs: 210 })
    run(100)
    expect(read().gaps).toBe(1)
    expect(read().longestGapMs).toBeCloseTo(210, 5)
  })

  it('counts time out of sight apart and lowers no rate', () => {
    const meter = frameMeter()
    const { state, run, read } = loop(meter)
    run(200)
    meter.sight(true, state.at)
    run(3, { coreMs: 1000 })
    meter.sight(false, state.at)
    run(201)
    const measured = read()
    expect(measured.hiddenSeconds).toBeCloseTo(3, 5)
    expect(measured.fpsLong).toBeCloseTo(50, 5)
    expect(measured.gaps).toBe(0)
  })

  // Scene (#266): a pause of the game stops the loop, and the next pass comes long after the last.
  it('leaves a pause of the loop out of the rate and the gaps', () => {
    const meter = frameMeter()
    const { state, run, read } = loop(meter)
    run(200)
    meter.rest()
    state.at += 20_000
    meter.rest()
    run(201)
    const measured = read()
    expect(measured.fpsLong).toBeCloseTo(50, 5)
    expect(measured.longSeconds).toBeCloseTo(8, 5)
    expect(measured.gaps).toBe(0)
    expect(measured.hiddenSeconds).toBe(0)
  })

  it('forgets what lies more than a minute back', () => {
    const { run, read } = loop(frameMeter())
    run(1, { coreMs: 500 })
    run(3500)
    expect(read().gaps).toBe(0)
    expect(read().longSeconds).toBeLessThanOrEqual(61)
  })

  it('reads the lost sound from the rate over a minute', () => {
    const { run, read } = loop(frameMeter())
    run(100, { coreMs: 40 })
    expect(read().soundLost).toBeCloseTo(1 - 25 / 59.8261, 5)
  })

  it('keeps the rate of the first stretch without the cap', () => {
    const meter = frameMeter()
    const { run, read } = loop(meter)
    meter.open(true)
    run(100, { coreMs: 10 })
    meter.open(true)
    run(100, { coreMs: 10 })
    meter.open(false)
    run(100)
    meter.open(true)
    run(100, { coreMs: 40 })
    expect(read().startFps).toBeCloseTo(100, 5)
  })
})
