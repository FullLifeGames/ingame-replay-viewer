// The edges of the pace gate's excuse (wave 8's review of #166, W1, W3, U5 and the fast window of
// the lane end): how much wait it excuses, from which thread, and in which direction.
import { describe, expect, it } from 'vitest'

import { excusedWait, judgeDrySpells, judgePace } from './web-pace.ts'
import type { Account } from './web-sched.ts'

const LOAD = 1.67

/** A 5 s window whose worker never slept and waited `wait` ms of it on a run queue. */
const unslept = (wait: number, thread = 'DedicatedWorker'): Account => ({
  thread,
  window: 5000,
  onCore: 5000 - wait,
  wait,
})

describe('a window the machine held back for more than half its length (W1)', () => {
  it('fails a window whose excused wait fills it, with a pace above 0', () => {
    const verdict = judgePace({ ratio: 0.3, loadPerCore: LOAD, account: unslept(5000) })
    expect(verdict).toEqual({
      verdict: 'slow',
      passes: false,
      line: 'slow: 0.300 of the game rate, 5000 of 5000 ms that DedicatedWorker waited on a run queue, more than half the window, at load 1.67 per core, outside 0.95 to 1.05: the machine held the worker back too long',
    })
  })

  it('fails a window excused for just past half its length', () => {
    const account = unslept(2501)
    expect(excusedWait(account)).toBe(2501)
    const verdict = judgePace({ ratio: 0.6, loadPerCore: LOAD, account })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain('the machine held the worker back too long')
  })

  it('still excuses a window waited for half its length', () => {
    const verdict = judgePace({ ratio: 0.5, loadPerCore: LOAD, account: unslept(2500) })
    expect(verdict.verdict, verdict.line).toBe('excused')
  })

  it('fails a worker that waited longer than the window, as a read of /proc before it allows', () => {
    const account = { thread: 'DedicatedWorker', window: 5300, onCore: 50, wait: 5200 }
    const verdict = judgePace({ ratio: 0.05, loadPerCore: LOAD, account })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).not.toContain('Infinity')
  })
})

describe('a page 10 % slow by its own pacing (W3)', () => {
  // corrected = 0.9 × W / (W − excused) clears 0.95 once excused passes 1 − 0.9 / 0.95 of W.
  it('fails while the excused wait stays under 5 % of the window', () => {
    const account = unslept(250)
    expect(excusedWait(account)).toBe(250)
    const verdict = judgePace({ ratio: 0.9, loadPerCore: LOAD, account })
    expect(verdict.verdict, verdict.line).toBe('slow')
  })

  it('passes as excused once the excused wait passes about 5.3 % of the window', () => {
    const verdict = judgePace({ ratio: 0.9, loadPerCore: LOAD, account: unslept(270) })
    expect(verdict.verdict, verdict.line).toBe('excused')
  })
})

describe('an account of a thread that is not the game worker (U5)', () => {
  const main = unslept(1800, 'chrome-headless')

  it('excuses no wait of it', () => {
    expect(excusedWait(main)).toBe(0)
  })

  it('names the thread in the line and judges the window on the band alone', () => {
    expect(judgePace({ ratio: 0.9, loadPerCore: LOAD, account: main })).toEqual({
      verdict: 'slow',
      passes: false,
      line: 'slow: 0.900 of the game rate, no excuse from chrome-headless, which is not the game worker, at load 1.67 per core, outside 0.95 to 1.05',
    })
  })

  it('excuses no dry spell by it', () => {
    const verdict = judgeDrySpells({ held: 0, played: 1, account: main, fillMs: 150 })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain('no excuse from chrome-headless, which is not the game worker')
  })

  it('names the worker thread in an excused line', () => {
    const verdict = judgePace({ ratio: 0.9, loadPerCore: LOAD, account: unslept(1800) })
    expect(verdict.line).toContain('that DedicatedWorker waited on a run queue')
  })
})

describe('a window too fast (the lane end of #168)', () => {
  // The browser suite's one failure: 1.067 at 2x after Restart, 0 of 5203 ms excused.
  it('fails the window of the lane end, whose worker slept more than it waited', () => {
    const account = { thread: 'DedicatedWorker', window: 5203, onCore: 2900, wait: 450 }
    expect(excusedWait(account)).toBe(0)
    const verdict = judgePace({ ratio: 1.067, loadPerCore: 1.03, account })
    expect(verdict.verdict, verdict.line).toBe('fast')
    expect(verdict.passes).toBe(false)
  })

  it('fails a fast window inside the half-second catch-up, though its worker waited past the excess', () => {
    const verdict = judgePace({ ratio: 1.067, loadPerCore: 1.03, account: unslept(400) })
    expect(verdict.verdict, verdict.line).toBe('fast')
    expect(verdict.passes).toBe(false)
  })
})
