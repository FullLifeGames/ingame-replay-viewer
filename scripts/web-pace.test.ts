import { availableParallelism } from 'node:os'

import { describe, expect, it } from 'vitest'

import {
  excusedWait,
  judgeDrySpells,
  judgePace,
  judgePage,
  judgeSound,
  PACE_BAND,
  PAGE_BAND,
  readLoad,
  windowLoad,
} from './web-pace.ts'
import { sumAsks } from './web-asks.ts'
import { clockWindow, heldFor, modelWindow, type ModelSettings } from './web-pace-model.ts'
import type { Account } from './web-sched.ts'

const CORES = 6

// A window of 5 s whose worker never waited on a run queue: the figures of every window recorded
// before the kernel's account was read.
const UNWAITED: Account = { thread: 'DedicatedWorker', window: 5000, onCore: 1800, wait: 0 }

/** Five seconds of the page's asks with a clock at `clockRate` and a game that keeps up. */
const kept = (clockRate = 1, behind: (share: number) => number = () => -1) =>
  clockWindow(behind, { speed: '1x', clockRate, seconds: 5 })

describe('judgePace (#130, #166, #201)', () => {
  it('holds the bounds the gate had', () => {
    expect(PACE_BAND).toEqual({ floor: 0.95, ceiling: 1.05 })
  })

  it('names both paces, the gaps and the load in a line on pace', () => {
    expect(judgePace({ ...kept(), loadPerCore: 0.5, account: UNWAITED })).toEqual({
      verdict: 'on pace',
      passes: true,
      line: 'on pace: the page 0.998 of the game rate, the game 1.000, no excuse needed for 0 of 5000 ms that DedicatedWorker waited on a run queue, 64 % of the window to spare, 0 frames behind at most, 17 ms between two asks at most, at load 0.50 per core',
    })
  })

  it('fails a page 10 % slow whose worker never waited, and names the page', () => {
    const verdict = judgePace({ ...kept(0.9), loadPerCore: 1.02, account: UNWAITED })
    expect(verdict.verdict, verdict.line).toBe('slow')
    expect(verdict.line).toMatch(/^slow: the page 0\.8\d\d of .*: the page's own pace$/)
  })

  it('fails a page 10 % fast', () => {
    const verdict = judgePace({ ...kept(1.1), loadPerCore: 1, account: UNWAITED })
    expect(verdict).toMatchObject({ verdict: 'fast', passes: false })
  })

  it('judges a window with no account on its asks alone, and says so', () => {
    const verdict = judgePace({ ...kept(), loadPerCore: 1, account: undefined })
    expect(verdict.passes, verdict.line).toBe(true)
    expect(verdict.line).toContain('no run-queue account')
    expect(judgePace({ ...kept(0.9), loadPerCore: 1, account: undefined }).passes).toBe(false)
  })

  it('fails a game that ran past its grant', () => {
    const past = kept(1, (share) => (share === 0.5 ? -3 : -1))
    const verdict = judgePace({ ...past, loadPerCore: 1, account: UNWAITED })
    expect(verdict.passes).toBe(false)
    expect(verdict.line).toMatch(/: the game ran 3 frames past its grant$/)
  })

  it('fails a page that stopped asking, whose asks before it stopped were on pace', () => {
    const { asks, ...rest } = kept()
    const stopped = { ...rest, asks: asks.filter(({ at }) => at < 3500), loadPerCore: 1 }
    const verdict = judgePace({ ...stopped, account: UNWAITED })
    expect(verdict.passes).toBe(false)
    expect(verdict.line).toMatch(/: the page asked for no frames in the last 15\d\d of 5000 ms$/)
  })

  it.each(['1x', '2x'] as const)('passes a gap of a second between two asks at %s', (speed) => {
    const gap = (now: number) => (now > 4000 && now < 4100 ? 1000 : 16)
    const verdict = judgePace({ ...modelWindow({ speed, gap }), loadPerCore: 1 })
    expect(verdict.passes, verdict.line).toBe(true)
  })

  it('fails a page that did not ask for two seconds inside the window', () => {
    const { asks, ...rest } = modelWindow({ gap: (now) => (now > 4000 && now < 4100 ? 2000 : 16) })
    const verdict = judgePace({ asks, ...rest, loadPerCore: 1 })
    expect(verdict.passes, verdict.line).toBe(false)
    expect(verdict.line).toContain('2000 ms between two asks at most')
  })

  it('fails a window with no ask, and one whose game stands still', () => {
    const none = { asks: [], window: 5000, factor: 1, loadPerCore: 1, account: UNWAITED }
    expect(judgePace(none).passes).toBe(false)
    const stalled = { thread: 'DedicatedWorker', window: 5000, onCore: 0, wait: 5000 }
    const verdict = judgePace({ ...modelWindow({ held: () => true }), loadPerCore: 1 })
    expect(verdict.passes, verdict.line).toBe(false)
    const { asks } = modelWindow({ held: () => true })
    expect(judgePace({ ...none, asks, account: stalled }).passes).toBe(false)
  })
})

// The page's own part stands on its own log, so its band is narrower than the game's (#232): the
// sound settings of the model give 0.9986 to 1.0011, and recorded windows gave 0.998 to 1.002.
describe("the page's own pace (#232)", () => {
  const page = (settings: Partial<ModelSettings>) => {
    const { asks, factor } = modelWindow(settings)
    return judgePage(sumAsks(asks, factor))
  }
  const stall = (now: number) => now > 3000 && now < 4200

  it('has a band of its own, one hundredth to each side', () => {
    expect(PAGE_BAND).toEqual({ floor: 0.99, ceiling: 1.01 })
  })

  it.each(['1x', '2x'] as const)('passes a sound page under load at %s', (speed) => {
    const sound: Partial<ModelSettings>[] = [
      {},
      { held: heldFor(0.5) },
      { held: heldFor(0.9, 1000) },
      { held: stall },
      { cost: 40 },
      { gap: () => 350 },
      { gap: (now) => 16 + ((now * 7919) % 430) },
    ]
    for (const settings of sound) {
      const verdict = page({ speed, ...settings })
      expect(verdict.passes, verdict.line).toBe(true)
    }
  })

  it.each([0.985, 1.05])('fails a clock at %s of its rate', (clockRate) => {
    for (const speed of ['1x', '2x'] as const) {
      const modelled = modelWindow({ speed, clockRate })
      const verdict = judgePace({ ...modelled, loadPerCore: 0.5 })
      expect(verdict.passes, verdict.line).toBe(false)
      expect(verdict.line).toMatch(/outside 0\.99 to 1\.01: the page's own pace$/)
      expect(page({ speed, clockRate }).passes).toBe(false)
    }
  })

  it.each([24, 6, -6, -12])(
    'fails a stalled game whose clock sees %i frames too many',
    (hiddenLead) => {
      expect(page({ hiddenLead, held: stall }).passes).toBe(false)
    },
  )

  it("names the page's pace and the most frames the game was behind", () => {
    const { asks, factor } = modelWindow({ held: stall })
    const verdict = judgePage(sumAsks(asks, factor))
    expect(verdict.line).toMatch(/^the page 1\.000 of the game rate, \d\d frames behind at most/)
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
  // The six windows had no log of their asks; their worker slept, so the game had caught up.
  it.each(RECORDED_WINDOWS)('passes $window on pace, no wait excused', ({ load, account }) => {
    expect(excusedWait(account)).toBe(0)
    const verdict = judgePace({ ...kept(), loadPerCore: load, account })
    expect(verdict.verdict, verdict.line).toBe('on pace')
  })

  it.each(RECORDED_WINDOWS)(
    'fails a page 10 % slow in the account of $window',
    ({ load, account }) => {
      const verdict = judgePace({ ...kept(0.9), loadPerCore: load, account })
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
