import { describe, expect, it } from 'vitest'

import { TickClock } from '../src/web/wasm/clock.ts'
import { GBA_FRAMES_PER_SECOND } from '../src/web/wasm/protocol.ts'
import { type Ask, sumAsks } from './web-asks.ts'

/** The milliseconds that pay for one frame at 1x. */
const FRAME_MS = 1000 / GBA_FRAMES_PER_SECOND

const ask = (frames: number, granted: number, frame: number): Ask => ({
  at: frames * FRAME_MS,
  granted,
  frame,
})

describe('sumAsks (#201)', () => {
  it('adds up what the page owed and granted from the first ask to the last', () => {
    const sums = sumAsks([ask(100, 90, 91), ask(101, 91, 91), ask(104, 94, 92)], 1)
    expect(sums.span).toBeCloseTo(4 * FRAME_MS)
    expect(sums.owed).toBeCloseTo(4)
    expect(sums).toMatchObject({ granted: 4, letGo: 0, played: 1 })
    expect(sums.longestGap).toBeCloseTo(3 * FRAME_MS)
  })

  it('owes twice the frames at 2x', () => {
    expect(sumAsks([ask(0, 0, 0), ask(10, 20, 0)], 2).owed).toBeCloseTo(20)
  })

  it('counts the time before an ask as caught up when the game was done with its last grant', () => {
    const sums = sumAsks([ask(0, 10, 5), ask(1, 11, 10), ask(3, 13, 10), ask(6, 16, 14)], 1)
    expect(sums.caughtUp).toBeCloseTo(4 * FRAME_MS)
    expect(sums).toMatchObject({ behind: 1, ahead: 1 })
  })

  it('lets go what the game is behind past half a second of frames', () => {
    expect(sumAsks([ask(0, 100, 60), ask(60, 130, 70)], 1).letGo).toBe(0)
    expect(sumAsks([ask(0, 100, 60), ask(60, 126, 66)], 1).letGo).toBe(4)
    expect(sumAsks([ask(0, 100, 60), ask(60, 220, 40)], 2).letGo).toBe(0)
    expect(sumAsks([ask(0, 100, 60), ask(60, 215, 35)], 2).letGo).toBe(5)
  })

  it('lets go no more than the ask owes', () => {
    expect(sumAsks([ask(0, 100, 0), ask(2, 100, 1)], 1).letGo).toBeCloseTo(2)
  })

  it('is all zeros for one ask and for none', () => {
    expect(sumAsks([], 1)).toEqual(sumAsks([ask(5, 5, 5)], 1))
    expect(sumAsks([], 1).owed).toBe(0)
  })
})

// The tick clock and the sums each hold the lead, apart on purpose (web-asks.ts). This spec holds
// the two equal by what each does with a game far behind.
describe('the half second of lead (#232)', () => {
  /** What the clock grants a game that stands still, past the one second of frames it owes. */
  const clockLead = (factor: 1 | 2): number => {
    const stalledAt = 100
    const clock = new TickClock(factor === 1 ? '1x' : '2x', 0)
    const granted = clock.allowed(5000, stalledAt) ?? 0
    return granted - stalledAt - Math.ceil(GBA_FRAMES_PER_SECOND * factor)
  }

  /** How far behind the sums let a game be before they expect the page to let frames go. */
  const sumsLead = (factor: 1 | 2): number => {
    const behind = 500
    return behind - sumAsks([ask(0, behind, 0), ask(1000, behind, 0)], factor).letGo
  }

  it.each([1, 2] as const)('is the same in the tick clock and in the sums at %ix', (factor) => {
    expect(clockLead(factor)).toBe(sumsLead(factor))
  })
})
