import { describe, expect, it } from 'vitest'

import { TickClock } from './clock'
import { type OpeningRun, stillOpening } from './opening'
import { createShared, type Speed, writeOpening } from './protocol'

// A run that jumps: the press came at 100 ms, and the word names instruction 3 as the turn's.
function jump(speed: Speed, opening = 3) {
  const control = new Int32Array(createShared(16).control)
  writeOpening(control, opening)
  const clock = new TickClock(speed, 100)
  const run: OpeningRun = { control, clock, opening, pressedAt: 100, openedMs: undefined }
  return { run, clock, control }
}

describe("the page's side of a jump's opening (#217)", () => {
  // Scene: the catch-up takes five seconds. Without the resume, the clock would owe the game
  // those seconds and let it race through the next half second.
  it.each(['1x', '2x'] as const)('starts the clock at the turn, at %s', (speed) => {
    const { run, clock, control } = jump(speed)
    expect(stillOpening(run, 1_000)).toBe(true)
    expect(stillOpening(run, 5_000)).toBe(true)
    writeOpening(control, 0)
    expect(stillOpening(run, 5_100)).toBe(false)
    expect(run.openedMs).toBe(5_000)
    expect(clock.allowed(5_100, 1)).toBe(0)
    expect(clock.allowed(5_200, 1)).toBeLessThanOrEqual(speed === '1x' ? 5 : 11)
    // Later looks change nothing.
    expect(stillOpening(run, 6_000)).toBe(false)
    expect(run.openedMs).toBe(5_000)
  })

  it('leaves fast at fast', () => {
    const { run, clock, control } = jump('fast')
    expect(stillOpening(run, 1_000)).toBe(true)
    writeOpening(control, 0)
    expect(stillOpening(run, 2_000)).toBe(false)
    expect(clock.allowed(2_000, 1)).toBeUndefined()
  })

  // Scene: you press Pause while the game still goes to the turn: frame 1 then waits for Play.
  it('keeps a pause that came during the opening', () => {
    const { run, clock, control } = jump('1x')
    clock.pause(0)
    expect(stillOpening(run, 1_000)).toBe(true)
    writeOpening(control, 0)
    expect(stillOpening(run, 2_000)).toBe(false)
    expect(clock.paused).toBe(true)
    expect(clock.allowed(9_000, 1)).toBe(0)
  })

  it('has nothing to wait for in a replay from its start', () => {
    const { run } = jump('1x', 0)
    expect(stillOpening(run, 1_000)).toBe(false)
    expect(run.openedMs).toBeUndefined()
  })
})
