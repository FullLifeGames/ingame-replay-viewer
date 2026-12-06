import { availableParallelism } from 'node:os'

import { describe, expect, it } from 'vitest'

import {
  excusedWait,
  judgeDrySpells,
  judgePace,
  judgeSound,
  PACE_BAND,
  readLoad,
  windowLoad,
} from './web-pace.ts'
import type { Account } from './web-sched.ts'

const CORES = 6

// A window of 5 s whose worker never waited on a run queue: the figures of every window recorded
// before the kernel's account was read.
const UNWAITED: Account = { thread: 'DedicatedWorker', window: 5000, onCore: 1800, wait: 0 }

// Wave 8's windows on pace (preview/*.log, s2b/160-end-2-e2e.log): the pace and the load per core.
const ON_PACE_WINDOWS = [
  { window: '1x, switched back', ratio: 0.962, load: 1.065 },
  { window: '1x', ratio: 0.972, load: 1.427 },
  { window: '2x', ratio: 0.994, load: 0.477 },
  { window: '1x, switched back', ratio: 1.025, load: 1.663 },
  { window: '2x', ratio: 1.029, load: 0.937 },
  { window: '2x', ratio: 1.035, load: 1.093 },
]

describe('judgePace (#130, #166)', () => {
  it('holds the bounds the gate had', () => {
    expect(PACE_BAND).toEqual({ floor: 0.95, ceiling: 1.05 })
  })

  it('fails a page 10 % slow at load 1.02 per core whose worker never waited', () => {
    const verdict = judgePace({ ratio: 0.9, loadPerCore: 1.02, account: UNWAITED })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.verdict).toBe('slow')
  })

  it.each(ON_PACE_WINDOWS)('passes $window at $ratio, load $load', ({ ratio, load }) => {
    for (const account of [UNWAITED, undefined]) {
      const verdict = judgePace({ ratio, loadPerCore: load, account })
      expect(verdict.verdict, verdict.line).toBe('on pace')
      expect(verdict.passes).toBe(true)
    }
  })

  it('excuses the time the worker waited on a run queue past its sleep', () => {
    const waited = { thread: 'DedicatedWorker', window: 5000, onCore: 3000, wait: 1900 }
    expect(excusedWait(waited)).toBe(1800)
    expect(judgePace({ ratio: 0.9, loadPerCore: 1.02, account: waited })).toEqual({
      verdict: 'excused',
      passes: true,
      line: 'excused: 0.900 of the game rate, 1.406 corrected for 1800 of 5000 ms that DedicatedWorker waited on a run queue, at load 1.02 per core, inside 0.95 to 1.05',
    })
  })

  it('excuses no wait the worker slept off', () => {
    const slept = { thread: 'DedicatedWorker', window: 5000, onCore: 2000, wait: 1500 }
    expect(excusedWait(slept)).toBe(0)
    expect(judgePace({ ratio: 0.9, loadPerCore: 1.02, account: slept }).passes).toBe(false)
  })

  it('fails a page slow by its own code, which spends its time on a core', () => {
    const busy = { thread: 'DedicatedWorker', window: 5000, onCore: 4900, wait: 100 }
    const verdict = judgePace({ ratio: 0.9, loadPerCore: 1.02, account: busy })
    expect(verdict.line).toBe(
      'slow: 0.900 of the game rate, 0.918 corrected for 100 of 5000 ms that DedicatedWorker waited on a run queue, at load 1.02 per core, outside 0.95 to 1.05',
    )
    expect(verdict.passes).toBe(false)
  })

  it('takes no excuse upward', () => {
    const waited = { thread: 'DedicatedWorker', window: 5000, onCore: 3000, wait: 1900 }
    const verdict = judgePace({ ratio: 1.058, loadPerCore: 1, account: waited })
    expect(verdict.verdict).toBe('fast')
    expect(verdict.passes).toBe(false)
  })

  it('fails a stalled game however long its worker waited', () => {
    const stalled = { thread: 'DedicatedWorker', window: 5000, onCore: 0, wait: 5000 }
    expect(judgePace({ ratio: 0, loadPerCore: 10 / CORES, account: stalled }).passes).toBe(false)
  })

  it('judges a window with no account on the band alone, and says so', () => {
    expect(judgePace({ ratio: 0.9402, loadPerCore: 9.79 / CORES, account: undefined })).toEqual({
      verdict: 'slow',
      passes: false,
      line: 'slow: 0.940 of the game rate, no run-queue account, at load 1.63 per core, outside 0.95 to 1.05',
    })
  })

  it('names the ratio, the corrected ratio and the load in a line on pace', () => {
    expect(judgePace({ ratio: 1, loadPerCore: 0.5, account: UNWAITED }).line).toBe(
      'on pace: 1.000 of the game rate, 1.000 corrected for 0 of 5000 ms that DedicatedWorker waited on a run queue, at load 0.50 per core',
    )
  })

  it('takes a bound itself as outside, as the gate did', () => {
    expect(judgePace({ ratio: 0.95, loadPerCore: 0, account: UNWAITED }).verdict).toBe('slow')
    expect(judgePace({ ratio: 1.05, loadPerCore: 0, account: UNWAITED }).verdict).toBe('fast')
  })
})

// The windows of #166's recording run on the build machine: the pace, the load per core and the
// kernel's account of the game worker in ms. Each was on pace, and in each the worker slept
// longer than it waited on a run queue, so no wait was excused.
const RECORDED_WINDOWS = [
  { window: 'hand-made, 1x', ratio: 0.9938, load: 1.227, sched: [5338, 1935, 445.5] },
  {
    window: 'hand-made, 2x, switched while running',
    ratio: 1.003,
    load: 1.288,
    sched: [5099, 2899, 575.6],
  },
  { window: 'hand-made, 1x, switched back', ratio: 0.996, load: 1.27, sched: [5120, 2213, 373.1] },
  { window: 'hand-made, 2x', ratio: 1.0182, load: 1.33, sched: [5180, 3557, 493.3] },
  { window: '994052, 1x', ratio: 0.9888, load: 1.175, sched: [5176, 2429, 421.0] },
  {
    window: '994052, 2x, switched while running',
    ratio: 0.998,
    load: 1.123,
    sched: [5090, 2753, 191.4],
  },
].map(({ sched: [window = 0, onCore = 0, wait = 0], ...rest }) => ({
  ...rest,
  account: { thread: 'DedicatedWorker', window, onCore, wait },
}))

describe('judgePace on the recorded accounts (#166)', () => {
  it.each(RECORDED_WINDOWS)(
    'passes $window on pace, no wait excused',
    ({ ratio, load, account }) => {
      expect(excusedWait(account)).toBe(0)
      const verdict = judgePace({ ratio, loadPerCore: load, account })
      expect(verdict.verdict, verdict.line).toBe('on pace')
    },
  )

  it.each(RECORDED_WINDOWS)(
    'fails a page 10 % slow in the account of $window',
    ({ load, account }) => {
      const verdict = judgePace({ ratio: 0.9, loadPerCore: load, account })
      expect(verdict.verdict, verdict.line).toBe('slow')
    },
  )
})

// Wave 8's windows whose pace passed as loaded (preview/s1-merge-e2e.log, pace-interleave.log):
// the sound followed the frames, as it did within 0.005 in each of the 52 windows recorded.
const SOUND_WINDOWS = [
  { window: '2x, switched while running, at load 1.26', ratio: 0.894, written: 0.8951 },
  { window: '2x at load 1.19', ratio: 0.912, written: 0.9121 },
]

describe('judgeSound (#166)', () => {
  it('passes the sound of a window on pace', () => {
    expect(judgeSound({ written: 1, ratio: 1 }).passes).toBe(true)
    expect(judgeSound({ written: 0.989, ratio: 0.99 }).passes).toBe(true)
  })

  it.each([0.5, 0, 1.2])('fails %s of the mixer rate in a window on pace', (written) => {
    expect(judgeSound({ written, ratio: 1 }).passes).toBe(false)
  })

  it.each(SOUND_WINDOWS)('passes the sound that follows the frames, $window', (window) => {
    const verdict = judgeSound(window)
    expect(verdict.passes, verdict.line).toBe(true)
  })

  it('fails half the sound in a window on pace, and names both figures', () => {
    expect(judgeSound({ written: 0.5, ratio: 1 })).toEqual({
      passes: false,
      line: 'sound: 0.500 of the mixer rate, 0.500 of the pace 1.000, outside 0.95 to 1.05',
    })
  })

  it('fails the sound of a stalled game', () => {
    expect(judgeSound({ written: 0, ratio: 0 }).passes).toBe(false)
    expect(judgeSound({ written: 1, ratio: 0 }).passes).toBe(false)
  })

  it('takes a bound itself as outside', () => {
    expect(judgeSound({ written: 0.95, ratio: 1 }).passes).toBe(false)
    expect(judgeSound({ written: 1.05, ratio: 1 }).passes).toBe(false)
  })

  it('names the share of the pace in a passing line', () => {
    expect(judgeSound({ written: 0.8951, ratio: 0.894 }).line).toBe(
      'sound: 0.895 of the mixer rate, 1.001 of the pace 0.894, inside 0.95 to 1.05',
    )
  })
})

describe('judgeDrySpells (#166)', () => {
  // The ring's fill at Play in ms: the recorded runs held 8518 to 15544 samples there.
  const FILL_MS = 150

  it('passes a Play that counted no dry spell past the pause', () => {
    expect(judgeDrySpells({ held: 4, played: 4, account: UNWAITED, fillMs: FILL_MS })).toEqual({
      passes: true,
      line: "dry spells after Play: 0 (4 before, 4 after), DedicatedWorker waited 0.0 ms on a run queue past its sleep, against the ring's fill of 150.0 ms at Play",
    })
  })

  it('fails the dry spell of wave 8 after Play when the worker did not wait, and names the counts', () => {
    expect(judgeDrySpells({ held: 4, played: 5, account: UNWAITED, fillMs: FILL_MS })).toEqual({
      passes: false,
      line: "dry spells after Play: 1 (4 before, 5 after), DedicatedWorker waited 0.0 ms on a run queue past its sleep, against the ring's fill of 150.0 ms at Play",
    })
  })

  it("excuses a dry spell while the worker waited past its sleep as long as the ring's fill plays", () => {
    const waited = { ...UNWAITED, window: 400, onCore: 100, wait: 280 }
    const verdict = judgeDrySpells({ held: 4, played: 5, account: waited, fillMs: FILL_MS })
    expect(verdict.passes, verdict.line).toBe(true)
    expect(verdict.line).toContain('waited 260.0 ms on a run queue past its sleep')
  })

  it('counts a dry spell in a long stretch whose wait stays below its sleep (W2)', () => {
    const stretched = { thread: 'DedicatedWorker', window: 1280, onCore: 75, wait: 102 }
    const verdict = judgeDrySpells({ held: 0, played: 1, account: stretched, fillMs: 101 })
    expect(verdict.passes, verdict.line).toBe(false)
  })

  it("counts a dry spell whose excused wait falls short of the ring's fill", () => {
    const short = { thread: 'DedicatedWorker', window: 400, onCore: 200, wait: 160 }
    const verdict = judgeDrySpells({ held: 0, played: 1, account: short, fillMs: FILL_MS })
    expect(verdict.passes, verdict.line).toBe(false)
  })

  it('counts a dry spell in the recorded stretch after Play, where the worker waited 6.7 ms', () => {
    const recorded = { thread: 'DedicatedWorker', window: 280.3, onCore: 74.6, wait: 6.7 }
    const verdict = judgeDrySpells({ held: 0, played: 1, account: recorded, fillMs: 185 })
    expect(verdict.passes, verdict.line).toBe(false)
  })

  it('counts every dry spell where there is no account, and says so', () => {
    expect(judgeDrySpells({ held: 4, played: 5, account: undefined, fillMs: FILL_MS })).toEqual({
      passes: false,
      line: 'dry spells after Play: 1 (4 before, 5 after), no run-queue account',
    })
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
