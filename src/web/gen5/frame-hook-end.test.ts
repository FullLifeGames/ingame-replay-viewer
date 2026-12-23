import { describe, expect, it } from 'vitest'

import type { RunPlan, RunReport } from '../../gen5/hook'
import type { MacroStep } from '../../gen5/macro'
import { MAIN_RAM_SIZE, MAIN_RAM_START, mainRamAt } from '../../gen5/main-ram'
import { type FrameGame, frameHook } from './frame-hook'

/** A core that counts frames; its state throws once `broken` is set. */
class CountingGame implements FrameGame {
  frame = 0
  broken = false
  readonly heap = new Uint8Array(MAIN_RAM_SIZE)

  getFrameNum(): number {
    return this.frame
  }
  simulateInput(): void {
    return undefined
  }
  getState(): Uint8Array {
    if (this.broken) throw new Error('no state')
    return new Uint8Array()
  }
  readonly FS = { writeFile: () => undefined, unlink: () => undefined }
  readonly functions = { loadState: () => undefined }
  screenshot(): Promise<Uint8Array> {
    return Promise.resolve(new Uint8Array())
  }
}

function setup() {
  const game = new CountingGame()
  const ram = mainRamAt(() => game.heap, 0)
  const hook = frameHook(
    () => game,
    () => ram,
  )
  const heard: { status: string; failed?: string; frame: number }[] = []
  hook.onRunEnd((report: RunReport) => {
    heard.push({ status: report.status, frame: report.frame, ...pick(report) })
  })
  const iterate = (count = 1) => {
    for (let i = 0; i < count; i += 1) {
      hook.preMainLoop()
      game.frame += 1
    }
  }
  return { game, hook, heard, iterate }
}

const pick = (report: RunReport) => (report.failed === undefined ? {} : { failed: report.failed })

const plan = (steps: MacroStep[], more: Partial<RunPlan> = {}): RunPlan => ({
  steps,
  startFrame: 0,
  watch: [],
  ...more,
})
const begin: MacroStep = { kind: 'mark', name: 'begin' }
// An invented address in main RAM that stays 0, so the check never holds.
const never: MacroStep = {
  kind: 'until',
  name: 'never',
  checks: [{ name: 'flag', address: MAIN_RAM_START + 0x40, width: 1, oneOf: [1] }],
  holdFor: 1,
  limit: 2,
}

// Scene: the page chains the replay's entry and its play, so it must hear each run end once,
// with the report, and the run it queues then must start at its own frame.
describe('onRunEnd', () => {
  it('hears a run that ended done once, with the report', () => {
    const { hook, heard, iterate } = setup()
    hook.calls.queueRun(plan([{ kind: 'wait', frames: 2 }, begin]))
    iterate(6)
    expect(heard).toEqual([{ status: 'done', frame: 2 }])
  })

  it('hears a run that failed once, with the reason', () => {
    const { hook, heard, iterate } = setup()
    hook.calls.queueRun(plan([never]))
    iterate(6)
    expect(heard).toEqual([
      {
        status: 'failed',
        frame: 2,
        failed: 'step 0 "never" did not hold within 2 frames; last: flag read 0x0, not one of 0x1',
      },
    ])
  })

  it('starts a run queued inside the listener at its startAt', () => {
    const { hook, iterate } = setup()
    hook.onRunEnd((report) => {
      if (report.marks.length === 1) {
        hook.calls.queueRun(plan([{ kind: 'mark', name: 'play' }], { startAt: report.frame + 3 }))
      }
    })
    hook.calls.queueRun(plan([begin]))
    iterate(8)
    expect(
      hook.calls.runReport().marks.map(({ name, frame }) => `${name} ${String(frame)}`),
    ).toEqual(['begin 0', 'play 3'])
  })

  it('hears a queued run that missed its frame', () => {
    const { hook, heard, iterate } = setup()
    iterate(5)
    hook.calls.queueRun(plan([begin], { startAt: 2 }))
    iterate()
    expect(heard).toEqual([
      {
        status: 'failed',
        frame: 5,
        failed: 'the run was to start at frame 2, and the hook first saw frame 5',
      },
    ])
  })

  it('hears a run the frame hook stopped by a throw', () => {
    const { game, hook, heard, iterate } = setup()
    game.broken = true
    hook.calls.queueRun(plan([begin]))
    iterate(3)
    expect(heard).toEqual([
      { status: 'failed', frame: 0, failed: 'the frame hook threw: Error: no state' },
    ])
  })

  // Scene: a listener of the page throws at a run's end; the others still hear it, the frame
  // callback returns, and the report says which listener broke the chain.
  it('hears the end in every listener when one throws, and fails the report', () => {
    const { hook, heard, iterate } = setup()
    hook.onRunEnd(() => {
      throw new Error('boom')
    })
    const after: string[] = []
    hook.onRunEnd((report) => {
      after.push(report.status)
      hook.calls.queueRun(plan([{ kind: 'mark', name: 'play' }]))
    })
    hook.calls.queueRun(plan([begin]))
    expect(() => {
      iterate(4)
    }).not.toThrow()
    expect(heard).toEqual([{ status: 'done', frame: 0 }])
    expect(after).toEqual(['done'])
    expect(hook.calls.runReport()).toMatchObject({
      status: 'failed',
      failed: 'a run-end listener threw: Error: boom',
    })
    expect(hook.calls.runReport().marks.map(({ name }) => name)).toEqual(['begin'])
  })

  it('counts the steps of a queued run from 0', () => {
    const { hook, iterate } = setup()
    hook.calls.queueRun(plan([{ kind: 'wait', frames: 3 }, begin]))
    iterate(6)
    hook.calls.queueRun(plan([begin], { startAt: 20 }))
    expect(hook.calls.runReport()).toMatchObject({ status: 'queued', step: 0 })
  })
})

// Scene: the live page checks the battle once a round reaches its wait for the player's pick, which
// no run end marks, so it must hear each wait as it begins.
describe('onUntil', () => {
  it('hears each until step once, as it begins', () => {
    const { hook, iterate } = setup()
    const waits: string[] = []
    hook.onUntil(({ status, step, frame }) => {
      waits.push(`${status} step ${String(step)} frame ${String(frame)}`)
    })
    hook.calls.queueRun(plan([{ kind: 'wait', frames: 2 }, never, never]))
    iterate(10)
    expect(waits).toEqual(['running step 1 frame 2'])
  })

  it('starts a run queued inside the listener on the next frame, in place of the wait', () => {
    const { hook, heard, iterate } = setup()
    hook.onUntil(() => {
      hook.calls.queueRun(plan([{ kind: 'mark', name: 'play' }]))
    })
    hook.calls.queueRun(plan([begin, { ...never, limit: 100 }]))
    iterate(4)
    expect(
      hook.calls.runReport().marks.map(({ name, frame }) => `${name} ${String(frame)}`),
    ).toEqual(['begin 0', 'play 1'])
    expect(heard).toEqual([{ status: 'done', frame: 1 }])
  })

  it('fails the run when the listener throws', () => {
    const { hook, heard, iterate } = setup()
    hook.onUntil(() => {
      throw new Error('boom')
    })
    hook.calls.queueRun(plan([never]))
    iterate(2)
    expect(heard).toEqual([
      { status: 'failed', frame: 0, failed: 'the frame hook threw: Error: boom' },
    ])
  })
})
