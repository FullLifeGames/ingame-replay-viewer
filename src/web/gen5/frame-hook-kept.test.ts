import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RunPlan } from '../../gen5/hook'
import type { MacroStep } from '../../gen5/macro'
import { MAIN_RAM_SIZE, MAIN_RAM_START, mainRamAt } from '../../gen5/main-ram'
import { type FrameGame, frameHook } from './frame-hook'

// Every address in this spec is invented; none comes from the game.
const FLAG = MAIN_RAM_START + 0x100

/** A core whose state holds the byte at FLAG, loaded from the file that was written for it. */
class KeptGame implements FrameGame {
  frame = 0
  readonly heap = new Uint8Array(MAIN_RAM_SIZE)
  readonly inputs: string[] = []
  readonly files = new Map<string, Uint8Array>()
  /** The files loaded, in order, and the files removed. */
  readonly loads: string[] = []
  readonly removed: string[] = []
  /** What a load leaves at FLAG beside the state's byte, to stand for a load that went wrong. */
  spoil = 0

  readonly FS = {
    writeFile: (path: string, data: Uint8Array) => {
      this.files.set(path, data.slice())
    },
    unlink: (path: string) => {
      this.removed.push(path)
      this.files.delete(path)
    },
  }
  readonly functions = {
    loadState: (name: string) => {
      this.loads.push(name)
      const state = this.files.get(`/${name}`)
      this.heap[FLAG - MAIN_RAM_START] = (state?.[0] ?? 0) + this.spoil
    },
  }

  getFrameNum(): number {
    return this.frame
  }
  simulateInput(_player: number, button: number, value: number): void {
    this.inputs.push(`${String(button)}=${String(value)}`)
  }
  getState(): Uint8Array {
    return Uint8Array.of(this.heap[FLAG - MAIN_RAM_START] ?? 0)
  }
  screenshot(): Promise<Uint8Array> {
    return Promise.resolve(Uint8Array.of(9))
  }
}

function setup() {
  const game = new KeptGame()
  const ram = mainRamAt(() => game.heap, 0)
  const hook = frameHook(
    () => game,
    () => ram,
  )
  const ends: string[] = []
  hook.onRunEnd((report) => ends.push(report.status))
  const iterate = (count = 1) => {
    for (let i = 0; i < count; i += 1) {
      hook.preMainLoop()
      game.frame += 1
    }
  }
  const flag = () => game.heap[FLAG - MAIN_RAM_START]
  return { game, hook, ends, iterate, flag }
}

const plan = (steps: MacroStep[], more: Partial<RunPlan> = {}): RunPlan => ({
  steps,
  startFrame: 0,
  watch: [],
  stateMarks: [],
  ...more,
})
const write = (byte: number): MacroStep => ({
  kind: 'write',
  name: 'flag',
  writes: [{ kind: 'bytes', field: 'flag', address: FLAG, bytes: [byte] }],
})
const mark = (name: string): MacroStep => ({ kind: 'mark', name })
const waiting: MacroStep = { kind: 'wait', frames: 2 }

/** Keeps the state at `turn` with 0x11 at FLAG, then writes 0x22 there. */
function kept(one: ReturnType<typeof setup>) {
  one.iterate(20)
  const steps = [write(0x11), mark('turn'), write(0x22)]
  one.hook.calls.queueRun(plan(steps, { keepMarks: ['turn'] }))
  one.iterate(4)
}

// Scene: a jump to a turn loads the state kept at turn 1 in the page's memory, as often as asked.
describe('frameHook with a kept state', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("keeps the state at a mark before the frame's writes, and runs from it", () => {
    const one = setup()
    kept(one)
    expect(one.flag()).toBe(0x22)
    const at = one.hook.calls.runReport().marks.find(({ name }) => name === 'turn')
    one.hook.calls.queueRun(plan([mark('loaded'), waiting], { from: 'turn' }))
    one.iterate(4)
    expect(one.flag()).toBe(0x11)
    expect(one.hook.calls.runReport().loadCheck).toBe(
      'main RAM after the load equals the copy kept with the state',
    )
    const loaded = one.hook.calls.runReport().marks.find(({ name }) => name === 'loaded')
    expect(loaded?.frame).toBe(at?.frame)
  })

  // Both sides of a replay keep a state at the same mark (#223).
  it('keeps a state under the name of its side, and runs from either', () => {
    const one = setup()
    one.iterate(20)
    for (const [byte, side] of [
      [0x11, 'p1'],
      [0x55, 'p2'],
    ] as const) {
      const steps = [write(byte), mark('turn'), write(0x22)]
      one.hook.calls.queueRun(plan(steps, { keepMarks: ['turn'], keepAs: side }))
      one.iterate(4)
    }
    for (const [byte, from] of [
      [0x11, 'turn:p1'],
      [0x55, 'turn:p2'],
    ] as const) {
      one.hook.calls.queueRun(plan([waiting], { from }))
      one.iterate(4)
      expect(one.flag()).toBe(byte)
    }
  })

  it('fails by name and plays nothing when main RAM differs after the load', () => {
    const one = setup()
    kept(one)
    one.game.spoil = 1
    one.hook.calls.queueRun(plan([write(0x33)], { from: 'turn' }))
    one.iterate(5)
    const report = one.hook.calls.runReport()
    expect(report.status).toBe('failed')
    expect(report.failed).toBe('main RAM after the load differs from the copy kept with the state')
    expect(one.flag()).toBe(0x12)
  })

  it('fails by name on a mark with no kept state', () => {
    const one = setup()
    one.iterate(20)
    one.hook.calls.queueRun(plan([waiting], { from: 'park' }))
    one.iterate(2)
    expect(one.hook.calls.runReport().failed).toBe('no state is kept at the mark park')
  })

  it('writes a file of its own for each load, gone after five seconds', () => {
    vi.useFakeTimers()
    const one = setup()
    kept(one)
    one.hook.calls.queueRun(plan([waiting], { from: 'turn' }))
    one.iterate(4)
    vi.advanceTimersByTime(3000)
    one.hook.calls.queueRun(plan([waiting], { from: 'turn' }))
    one.iterate(1)
    const [first, second] = one.game.loads
    expect(first).not.toBe(second)
    vi.advanceTimersByTime(2000)
    expect(one.game.removed).toEqual([`/${String(first)}`])
    expect(one.game.files.has(`/${String(second)}`)).toBe(true)
    vi.advanceTimersByTime(3000)
    expect(one.game.files.size).toBe(0)
  })

  it('drops the run in hand: buttons released, no end told', () => {
    const one = setup()
    kept(one)
    one.ends.length = 0
    one.hook.calls.queueRun(plan([{ kind: 'press', buttons: ['A'], frames: 30 }, write(0x44)]))
    one.iterate(3)
    one.game.inputs.length = 0
    one.hook.calls.queueRun(plan([waiting], { from: 'turn' }))
    expect(one.game.inputs).toEqual(['8=0'])
    one.iterate(6)
    expect(one.ends).toEqual(['done'])
    expect(one.flag()).toBe(0x11)
  })

  it('loads anew for a run queued while the load of another runs', () => {
    const one = setup()
    kept(one)
    one.hook.calls.queueRun(plan([mark('older')], { from: 'turn' }))
    one.iterate(1)
    one.hook.calls.queueRun(plan([mark('newer'), waiting], { from: 'turn' }))
    one.iterate(5)
    expect(one.game.loads).toHaveLength(2)
    const names = one.hook.calls.runReport().marks.map(({ name }) => name)
    expect(names).toContain('newer')
    expect(names).not.toContain('older')
  })

  it("clears an earlier run's failure and load check when a run is queued", () => {
    const one = setup()
    kept(one)
    one.hook.calls.queueRun(plan([waiting], { from: 'park' }))
    one.iterate(2)
    one.hook.calls.queueRun(plan([waiting]))
    expect(one.hook.calls.runReport().failed).toBeUndefined()
    expect(one.hook.calls.runReport().loadCheck).toBeUndefined()
  })
})

// Scene: the page's cover takes the core's picture at a press, and goes at a jump's mark.
describe('frameHook for the page', () => {
  it("tells each mark's name once, after the frame it stands at", () => {
    const one = setup()
    const heard: string[] = []
    one.hook.onMark((name) => heard.push(name))
    one.iterate(20)
    one.hook.calls.queueRun(plan([write(1), mark('turn'), waiting]))
    one.iterate(5)
    expect(heard).toEqual(['turn'])
  })

  it('fails the run of a listener that throws, and the core runs on', () => {
    const one = setup()
    one.hook.onMark(() => {
      throw new Error('x')
    })
    one.iterate(20)
    one.hook.calls.queueRun(plan([mark('turn'), waiting]))
    one.iterate(5)
    expect(one.hook.calls.runReport().failed).toBe('a mark listener threw: Error: x')
  })

  it("gives the core's picture now, and none before the core's first frame", async () => {
    const one = setup()
    await expect(one.hook.picture()).rejects.toThrow('the game does not run yet')
    one.iterate(1)
    await expect(one.hook.picture()).resolves.toEqual(Uint8Array.of(9))
  })
})
