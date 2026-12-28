import { describe, expect, it } from 'vitest'

import { type CorePace, gainOf, orderOf, paceOfTimes, verdict } from './gen5-core-pace'

const pace = (p10: number): CorePace => ({ p10, median: p10 + 5, fps: 20, cpuMs: 50 })
const pairs = (...p10s: [number, number][]) =>
  p10s.map(([first, second]) => [pace(first), pace(second)] as const)

describe('paceOfTimes', () => {
  // Scene: 11 passes in a second, two of them without a frame of the game.
  it('takes the 10th percentile and the median of the passes, and the rates of the frames', () => {
    const times = [40, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39]
    expect(paceOfTimes(times, { frames: 10, ms: 1000, cpuMs: 900 })).toEqual({
      p10: 31,
      median: 35,
      fps: 10,
      cpuMs: 90,
    })
  })

  it('refuses a window in which the game drew no frame', () => {
    expect(() => paceOfTimes([], { frames: 0, ms: 1000, cpuMs: 0 })).toThrow('no frame')
  })
})

describe('orderOf', () => {
  it('swaps which core goes first from pair to pair', () => {
    expect([0, 1, 2].map(orderOf)).toEqual([
      [0, 1],
      [1, 0],
      [0, 1],
    ])
  })
})

describe('gainOf', () => {
  it("is the share of the first core's time that the second saves", () => {
    expect(gainOf([pace(40), pace(30)])).toBeCloseTo(0.25)
  })
})

describe('verdict', () => {
  it('counts a gain when every pair agrees and the middle one saves a tenth', () => {
    expect(verdict(pairs([40, 38], [40, 35], [40, 30]))).toMatchObject({ middle: 0.125, won: true })
  })

  it('counts none when one pair disagrees, or the middle one saves less', () => {
    expect(verdict(pairs([40, 41], [40, 30], [40, 30])).won).toBe(false)
    expect(verdict(pairs([40, 38], [40, 37], [40, 30])).won).toBe(false)
  })

  // Scene: our compiler with EmulatorJS's own flags has to give the published core's speed.
  it('says whether the two are equal within 7 %', () => {
    expect(verdict(pairs([40, 41], [40, 42], [40, 39])).equal).toBe(true)
    expect(verdict(pairs([40, 44], [40, 44], [40, 39])).equal).toBe(false)
  })
})
