// The pace gate under load (#201, and the edges of wave 8's review of #166, W1, W3 and U5): the real
// tick clock, a modelled game and a machine that holds the game's worker back (web-pace-model.ts).
// A page or a game 10 % slow by its own fault fails whatever the machine took, and a sound page on a
// loaded machine passes.
import { describe, expect, it } from 'vitest'

import { type Ask, sumAsks } from './web-asks.ts'
import { excusedWait, judgeDrySpells, judgePace, type PaceVerdict } from './web-pace.ts'
import { clockWindow, heldFor, type ModelSettings, modelWindow } from './web-pace-model.ts'
import type { Account } from './web-sched.ts'

const LOAD = 1.67
const SPEEDS = ['1x', '2x'] as const
/** The shares of a window in which the machine holds the worker back, in percent. */
const SHARES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]

/** A 5 s window whose worker never slept and waited `wait` ms of it on a run queue. */
const unslept = (wait: number, thread = 'DedicatedWorker'): Account => ({
  thread,
  window: 5000,
  onCore: 5000 - wait,
  wait,
})

const judgeModel = (changes: Partial<ModelSettings>, account?: Account): PaceVerdict => {
  const modelled = modelWindow(changes)
  return judgePace({ ...modelled, account: account ?? modelled.account, loadPerCore: LOAD })
}

/** The milliseconds a frame pays for, and the gaps between the asks of a loaded page. */
const frameMs = (speed: '1x' | '2x') => (speed === '1x' ? 16.743 : 8.371)
const GAPS = [17, 17, 50, 17, 120, 17, 17, 200, 33]
const loadedGap = (now: number) => GAPS[Math.floor(now / 7) % GAPS.length] ?? 17

describe.each(SPEEDS)('a page 10 %% off by its own clock at %s (W3)', (speed) => {
  it.each(SHARES)('fails with %i percent of the window excused', (share) => {
    for (const clockRate of [0.9, 1.1]) {
      const verdict = judgeModel({ speed, clockRate, gap: loadedGap }, unslept(50 * share))
      expect(verdict.passes, verdict.line).toBe(false)
      expect(verdict.line).toContain("the page's own pace")
    }
  })

  it.each(SHARES)('fails on a machine that holds its worker back for %i percent', (share) => {
    for (const clockRate of [0.9, 1.1]) {
      const held = heldFor(share / 100)
      const verdict = judgeModel({ speed, clockRate, gap: loadedGap, held })
      expect(verdict.passes, verdict.line).toBe(false)
    }
  })
})

describe.each(SPEEDS)('a sound page at %s', (speed) => {
  it.each(SHARES)('passes with %i percent of the window excused', (share) => {
    const verdict = judgeModel({ speed, gap: loadedGap }, unslept(50 * share))
    expect(verdict.passes, verdict.line).toBe(true)
  })

  it.each(SHARES)('passes on a machine that holds its worker back for %i percent', (share) => {
    for (const period of [20, 200, 1000]) {
      const held = heldFor(share / 100, period)
      const verdict = judgeModel({ speed, gap: loadedGap, held, cost: 3.5 })
      expect(verdict.passes, verdict.line).toBe(true)
    }
  })
})

describe('a game far behind its grant', () => {
  // As in the window 0.942 of 13.12.2026, where the page's grants came to 0.946 of the frames owed.
  const stretches = { held: (now: number) => now % 2500 > 1750, gap: loadedGap }

  it('passes a page that lets go what its rule lets go, though it granted under 0.95', () => {
    const { asks, ratio } = modelWindow(stretches)
    const { granted, owed, behind } = sumAsks(asks, 1)
    expect(behind).toBeGreaterThanOrEqual(34)
    expect(granted / owed).toBeLessThan(0.95)
    expect(ratio).toBeLessThan(0.95)
    const verdict = judgeModel(stretches)
    expect(verdict.verdict, verdict.line).toBe('excused')
  })

  it('fails a lead of a tenth of a second, which loses frames at every stretch (#130)', () => {
    const verdict = judgeModel({ held: heldFor(0.3, 1000), hiddenLead: 24 })
    expect(verdict.verdict, verdict.line).toBe('slow')
    expect(verdict.line).toContain("the page's own pace")
  })

  const farBehind = (asks: readonly Ask[]) =>
    asks.filter(({ frame }, index) => (asks[index - 1]?.granted ?? frame) - frame > 30)

  /** A page that grants `share` of the frames the clock adds while the game is far behind. */
  const wrongWhenBehind = (share: number): ModelSettings['regrant'] => {
    let off = 0
    let answered = 0
    return (answer, last, frame) => {
      if (last.granted - frame > 30) off += (answer - answered) * (share - 1)
      answered = answer
      return Math.round(answer + off)
    }
  }
  // The machine leaves the worker too little for the game's rate, so it is far behind at each ask.
  const saturated = { held: heldFor(0.5), cost: 14, gap: () => 50 }

  it('passes a sound page whose game is far behind all the time', () => {
    const { asks } = modelWindow(saturated)
    expect(farBehind(asks).length).toBeGreaterThan(0.9 * asks.length)
    const verdict = judgeModel(saturated)
    expect(verdict.passes, verdict.line).toBe(true)
  })

  it.each([0.5, 1.5])('fails a page that grants %d of the frames at those asks alone', (share) => {
    const verdict = judgeModel({ ...saturated, regrant: wrongWhenBehind(share) })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain("the page's own pace")
  })
})

describe.each(SPEEDS)('a game 10 %% too slow by its own code at %s', (speed) => {
  const cost = frameMs(speed) / 0.9

  it.each(SHARES.slice(0, -1))('fails on a machine that holds it back for %i percent', (share) => {
    const verdict = judgeModel({ speed, cost, held: heldFor(share / 100), gap: loadedGap })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain(": the game's pace")
  })

  it.each(SHARES)('fails when it sleeps past its frames, held back for %i percent', (share) => {
    const naps = { cost: 4, nap: cost - 4, held: heldFor(share / 100) }
    const verdict = judgeModel({ speed, ...naps, gap: loadedGap })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain(": the game's pace")
  })
})

// The seven windows that failed the old gate on 13.12.2026, most of them loaded: the pace over wall
// time, how far the game stood behind the last grant at their start, at most and at their end, and
// the worker's account in ms. The page's own pace was right in each.
const FAILED_WINDOWS = [
  { old: 0.947, speed: '1x', seconds: 4, behind: [-1, 16, 20], sched: [4050, 1585, 829] },
  { old: 0.942, speed: '1x', seconds: 4, behind: [-1, 34, 2], sched: [4050, 1346, 572] },
  { old: 1.067, speed: '1x', seconds: 5, behind: [-1, 25, 7], sched: [5050, 1656, 295] },
  { old: 1.093, speed: '2x', seconds: 5, behind: [50, 55, 3], sched: [5050, 3160, 774] },
  { old: 0.938, speed: '1x', seconds: 4, behind: [-1, 18, 18], sched: [4050, 2074, 555] },
  { old: 1.084, speed: '1x', seconds: 4, behind: [18, 23, 3], sched: [4050, 1938, 494] },
  { old: 0.824, speed: '1x', seconds: 4, behind: [-1, 31, 51], sched: [4050, 2850, 678] },
] as const

describe('judgePace on the windows that failed under load (#201)', () => {
  const judge = (measured: (typeof FAILED_WINDOWS)[number], clockRate: number) => {
    const { speed, seconds } = measured
    const [start, most, end] = measured.behind
    const [window, onCore, wait] = measured.sched
    const behind = (share: number) => {
      if (share < 0.1) return start
      if (share > 0.97) return end
      return Math.abs(share - 0.5) < 0.05 ? most : -1
    }
    const log = clockWindow(behind, { speed, clockRate, seconds })
    const account = { thread: 'DedicatedWorker', window, onCore, wait }
    return judgePace({ ...log, account, loadPerCore: LOAD })
  }

  it.each(FAILED_WINDOWS)('passes the page of the window at $old', (measured) => {
    const verdict = judge(measured, 1)
    expect(verdict.passes, verdict.line).toBe(true)
  })

  it.each(FAILED_WINDOWS)('fails a page 10 percent off in the window at $old', (measured) => {
    for (const clockRate of [0.9, 1.1]) {
      const verdict = judge(measured, clockRate)
      expect(verdict.passes, verdict.line).toBe(false)
    }
  })
})

describe('a window the machine held back for more than half its length (W1)', () => {
  const crowded = { speed: '2x', cost: 4 } as const

  it('fails it, and names the machine', () => {
    const verdict = judgeModel({ ...crowded, held: heldFor(0.6) })
    expect(verdict.verdict, verdict.line).toBe('slow')
    expect(verdict.line).toMatch(
      /more than half the window.*: the machine held the worker back too/,
    )
  })

  it('fails a worker that waited longer than the window, as a read of /proc before it allows', () => {
    const account = { thread: 'DedicatedWorker', window: 5300, onCore: 50, wait: 5200 }
    expect(excusedWait(account)).toBe(5150)
    const verdict = judgeModel({ ...crowded, held: heldFor(0.9) }, account)
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).not.toContain('Infinity')
  })
})

describe('an account of a thread that is not the game worker (U5)', () => {
  const main = unslept(1800, 'chrome-headless')

  it('excuses no wait of it', () => {
    expect(excusedWait(main)).toBe(0)
    const held = { held: (now: number) => now % 2500 > 1750 }
    expect(judgeModel(held).verdict).toBe('excused')
    const verdict = judgeModel(held, main)
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain('no excuse from chrome-headless, which is not the game worker')
  })

  it('excuses no dry spell by it', () => {
    const verdict = judgeDrySpells({ held: 0, played: 1, account: main, fillMs: 150 })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain('no excuse from chrome-headless, which is not the game worker')
  })
})
