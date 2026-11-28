import { availableParallelism } from 'node:os'

import { describe, expect, it } from 'vitest'

import {
  judgePace,
  LOADED_BAND,
  LOADED_PER_CORE,
  PACE_BAND,
  readLoad,
  windowLoad,
} from './web-pace.ts'

// The recorded windows of wave 6 (W6-76 and the browser run of S5), each with a page that
// behaved: the paced frames per second over the game's rate at the window's speed, and the
// load average of one minute over the machine's six cores.
const CORES = 6
const LOADED_WINDOWS = [
  { window: 'hand-made, 1x switched back', ratio: 63.2 / 59.7275, load: 6 },
  { window: 'hand-made, 2x', ratio: 112.4 / (2 * 59.7275), load: 6 },
  { window: '994052, 1x', ratio: 0.9402, load: 9.79 },
]

describe('judgePace (#130)', () => {
  it('holds the bounds the gate had and the wider ones for a loaded machine', () => {
    expect(PACE_BAND).toEqual({ floor: 0.95, ceiling: 1.05 })
    expect(LOADED_BAND).toEqual({ floor: 0.85, ceiling: 1.15 })
    expect(LOADED_PER_CORE).toBe(1)
  })

  it.each(LOADED_WINDOWS)('passes $window as loaded at load $load', ({ ratio, load }) => {
    const verdict = judgePace({ ratio, loadPerCore: load / CORES })
    expect(verdict.verdict).toBe('loaded')
    expect(verdict.passes).toBe(true)
    expect(verdict.line).toContain(`load ${(load / CORES).toFixed(2)} per core`)
  })

  it('fails 0.940 of the rate at load 2 of 6 as slow', () => {
    const verdict = judgePace({ ratio: 0.9402, loadPerCore: 2 / CORES })
    expect(verdict.verdict).toBe('slow')
    expect(verdict.passes).toBe(false)
    expect(verdict.line).toBe(
      'slow: 0.940 of the game rate at load 0.33 per core, outside 0.95 to 1.05',
    )
  })

  it('fails 1.058 of the rate at load 2 of 6 as fast', () => {
    const verdict = judgePace({ ratio: 1.058, loadPerCore: 2 / CORES })
    expect(verdict.verdict).toBe('fast')
    expect(verdict.passes).toBe(false)
  })

  it.each([0.5, 0, 1.2])('fails %s of the rate at load 10 of 6', (ratio) => {
    const verdict = judgePace({ ratio, loadPerCore: 10 / CORES })
    expect(verdict.passes).toBe(false)
    expect(verdict.verdict).toBe(ratio > 1 ? 'fast' : 'slow')
    expect(verdict.line).toContain('outside 0.85 to 1.15')
  })

  it.each([0, 0.5, 1, 2, 10 / CORES])('passes 1.00 of the rate at load %s per core', (load) => {
    const verdict = judgePace({ ratio: 1, loadPerCore: load })
    expect(verdict).toEqual({
      verdict: 'on pace',
      passes: true,
      line: `on pace: 1.000 of the game rate at load ${load.toFixed(2)} per core`,
    })
  })

  it('names the load and the wider band in a loaded line', () => {
    expect(judgePace({ ratio: 0.9402, loadPerCore: 9.79 / CORES }).line).toBe(
      'loaded: 0.940 of the game rate at load 1.63 per core, inside 0.85 to 1.15',
    )
  })

  it('takes a bound itself as outside, as the gate did', () => {
    expect(judgePace({ ratio: 0.95, loadPerCore: 0 }).verdict).toBe('slow')
    expect(judgePace({ ratio: 1.15, loadPerCore: 1 }).verdict).toBe('fast')
  })
})

describe('windowLoad (#130)', () => {
  it('takes the larger reading over the cores', () => {
    expect(windowLoad([9.79, 5.31], CORES)).toBeCloseTo(9.79 / CORES)
    expect(windowLoad([3, 6], CORES)).toBe(1)
  })

  it('divides by the cores of the machine by default', () => {
    expect(windowLoad([availableParallelism()])).toBe(1)
  })

  it('reads the load average of the machine as zero or more', () => {
    const load = readLoad()
    expect(Number.isFinite(load)).toBe(true)
    expect(load).toBeGreaterThanOrEqual(0)
  })
})
