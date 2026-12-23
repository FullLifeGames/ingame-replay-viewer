// The spike page's frame hook (#72): one call before each iteration of the core's main loop, which
// plays a macro one emulated frame at a time (src/gen5/macro.ts), saves a state and a frame at each
// mark, logs the watched RAM values and gives the emulated frame that drives the page's fixed clock
// (src/gen5/clock.ts). core-runtime.ts hands the call to the core. RetroArch runs at most one core
// frame per iteration; the core's frame counter tells which iterations ran one, and the hook counts
// the frames it did not see. Listeners hear each run end, which lets the page queue a replay's
// play once its entry ended, and each `until` step as it begins, which lets live play check the
// battle when a round reaches its wait for the player's pick.
import type { Gen5Hook, RunPlan, RunReport } from '../../gen5/hook.ts'
import {
  type Button,
  buttonChanges,
  type FrameInput,
  type MacroPlayer,
  macroPlayer,
} from '../../gen5/macro.ts'
import type { MainRam } from '../../gen5/main-ram.ts'
import { changedValues, readRef, type ReadRam } from '../../gen5/ram-check.ts'
import { type MemoryWrite, wordWrites } from '../../gen5/ram-write.ts'
import { MarkCaptures, type MarkListener } from './mark-captures.ts'
import { type Loaded, type StateGame, StateLoads } from './state-load.ts'

/** The part of EmulatorJS's game manager the hook calls. */
export interface FrameGame extends StateGame {
  getFrameNum(): number
  simulateInput(player: number, button: number, value: number): void
  getState(): Uint8Array
  screenshot(): Promise<Uint8Array>
}

type FrameHookCalls = Pick<Gen5Hook, 'queueRun' | 'runReport' | 'takeMark'>

/** Hears each run end, done or failed, with the report, after the frame it ended on. */
type RunEndListener = (report: RunReport) => void
/** Hears the run in hand on the first frame of each of its `until` steps. */
type UntilListener = (report: RunReport) => void

/** Watch lines kept; the log needs the battle's start, not a flood. */
const WATCH_LINES = 400
/** A run from a state loads it once the core has run this many frames, so RetroArch is up. */
const LOAD_AFTER_FRAMES = 10

export function readWidth(ram: MainRam, address: number, width: 1 | 2 | 4): number {
  if (width === 4) return ram.read32(address)
  const bytes = ram.read(address, width)
  return (bytes[0] ?? 0) + (width === 2 ? (bytes[1] ?? 0) * 256 : 0)
}

interface Run {
  plan: RunPlan
  player: MacroPlayer
  held: readonly Button[]
  /** The page's frame counter and the emulated frame at the run's first frame. */
  pageBase: number
  firstFrame: number
  watched: (number | undefined)[]
  begin: number
  /** The `until` step the listeners last heard of. */
  waited?: number
}

function release(g: FrameGame, held: readonly Button[]): void {
  for (const change of buttonChanges(held, [])) g.simulateInput(0, change.index, 0)
}

/** The run's state between calls; each method is one part of a frame. */
class FrameDriver {
  readonly report: RunReport = {
    status: 'idle',
    frame: 0,
    step: 0,
    marks: [],
    watch: [],
    jumps: 0,
  }
  readonly marks = new MarkCaptures()
  readonly listeners: RunEndListener[] = []
  readonly untilListeners: UntilListener[] = []
  queued: RunPlan | undefined
  frame = 0
  /** Emulated frame minus the page's frame counter; kept after a run ends, for the clock. */
  private offset = 0
  private readonly states = new StateLoads()
  /** The emulated frame of the state the queued run starts from, once loaded. */
  private loadedFrame: number | undefined
  private run: Run | undefined
  private lastPage: number | undefined
  private readonly read: ReadRam
  /** Set when a run ended on this frame; the listeners hear it once the frame is counted. */
  private ended = false

  private readonly game: () => FrameGame | undefined
  private readonly ram: () => MainRam

  constructor(game: () => FrameGame | undefined, ram: () => MainRam) {
    this.game = game
    this.ram = ram
    this.read = (address, width) => readWidth(ram(), address, width)
  }

  /** Queues `plan`. A run from a state drops the run in hand, its buttons released and no
   * listener told, and takes the place of a load under way. */
  queue(plan: RunPlan): void {
    if (plan.state !== undefined || plan.from !== undefined) this.drop()
    this.queued = plan
    this.states.reset()
    this.loadedFrame = undefined
    this.report.status = 'queued'
    this.report.step = 0
    delete this.report.failed
    delete this.report.loadCheck
  }

  private drop(): void {
    const g = this.game()
    if (this.run && g) release(g, this.run.held)
    this.run = undefined
  }

  /** Emscripten's preMainLoop: true lets the iteration run. */
  preMainLoop(): boolean {
    const g = this.game()
    if (!g) return true
    const page = g.getFrameNum()
    if (page === this.lastPage) return true
    const skipped = this.lastPage === undefined ? 0 : Math.max(0, page - this.lastPage - 1)
    this.report.jumps += skipped
    this.lastPage = page
    try {
      this.onFrame(g, page, skipped)
    } catch (error) {
      this.fail(`the frame hook threw: ${String(error)}`)
      this.run = undefined
    }
    if (this.ended) this.tell()
    this.tellMarks()
    return true
  }

  /** The core's picture now (mark-captures.ts); refused before the game runs. */
  picture(): Promise<Uint8Array> {
    const g = this.game()
    // A picture asked of a core that has not run a frame may never come, and holds up later ones.
    if (!g || this.lastPage === undefined) {
      return Promise.reject(new Error('the game does not run yet'))
    }
    return this.marks.picture(g, this.lastPage)
  }

  /** A listener that throws fails the run, as a throw of the frame hook does. */
  private tellMarks(): void {
    try {
      this.marks.tell()
    } catch (error) {
      this.fail(`a mark listener threw: ${String(error)}`)
      this.tell()
    }
  }

  /** Marks the run failed; the listeners hear it at the frame's end. */
  private fail(failed: string): void {
    this.report.status = 'failed'
    this.report.failed = failed
    this.ended = true
  }

  /** Each listener hears the run's end; a run one of them queues starts on a later frame. A
   * listener that throws stops neither the others nor the frame callback: once all have heard
   * the end, the report fails with the first throw and a run queued meanwhile is dropped, as the
   * chain of runs is broken. */
  private tell(): void {
    this.ended = false
    let thrown: string | undefined
    for (const listener of this.listeners) {
      try {
        listener(this.report)
      } catch (error) {
        thrown ??= `a run-end listener threw: ${String(error)}`
      }
    }
    if (thrown === undefined) return
    this.queued = undefined
    this.report.status = 'failed'
    this.report.failed = thrown
  }

  private onFrame(g: FrameGame, page: number, skipped: number): void {
    const plan = this.queued
    const starting = plan !== undefined && this.ready(g, plan, page)
    if (plan && starting) this.start(plan, page)
    const run = this.run
    if (run) this.offset = run.firstFrame - run.pageBase
    this.frame = page + this.offset
    this.report.frame = this.frame
    if (run) this.step(g, run, page, starting ? 0 : skipped)
  }

  /** True when a queued run starts at this frame: at once from boot, or at its frame; from a
   * state at the first frame after the load, which waits until RetroArch is up. */
  private ready(g: FrameGame, plan: RunPlan, page: number): boolean {
    if (plan.state === undefined && plan.from === undefined) {
      return plan.startAt === undefined || this.due(plan.startAt, page)
    }
    if (page < LOAD_AFTER_FRAMES) return false
    const loaded = this.states.step(g, this.ram, plan, page)
    return loaded !== undefined && this.took(loaded)
  }

  /** What came of a load: the run starts from it, or fails. */
  private took({ frame, failed, check, hashed }: Loaded): boolean {
    if (check !== undefined) this.report.loadCheck = check
    void hashed?.then((checked) => {
      this.report.loadCheck = checked
    })
    if (failed !== undefined) return this.refuse(failed)
    this.loadedFrame = frame
    return true
  }

  /** True at the frame `startAt`; past it the queued run fails, as it can no longer start there. */
  private due(startAt: number, page: number): boolean {
    const frame = page + this.offset
    if (frame > startAt) {
      this.refuse(
        `the run was to start at frame ${String(startAt)}, and the hook first saw frame ${String(frame)}`,
      )
    }
    return frame === startAt
  }

  /** Fails the queued run, which never starts. */
  private refuse(failed: string): false {
    this.queued = undefined
    this.states.reset()
    this.fail(failed)
    return false
  }

  private start(plan: RunPlan, page: number): void {
    this.run = {
      plan,
      player: macroPlayer(plan.steps),
      held: [],
      pageBase: page,
      firstFrame: this.loadedFrame ?? page + this.offset,
      watched: [],
      begin: performance.now(),
    }
    this.queued = undefined
    this.loadedFrame = undefined
    this.report.status = 'running'
  }

  private step(g: FrameGame, run: Run, page: number, skipped: number): void {
    for (let i = 0; i < skipped; i += 1) {
      if (!this.applied(g, run, run.player.next(this.read), page)) return
    }
    const input = run.player.next(this.read)
    if (!this.applied(g, run, input, page)) return
    for (const name of input.marks) this.capture(g, name, page)
    for (const change of buttonChanges(run.held, input.buttons)) {
      g.simulateInput(0, change.index, change.value)
    }
    run.held = input.buttons
    this.report.step = input.step
    if (run.plan.steps[input.step]?.kind === 'until') this.waiting(run, input.step)
    if (input.done) this.finish(g, run, input.failed, page)
  }

  /** A frame's writes, applied before it runs, also for a frame the hook did not see. A write
   * whose chain leaves main RAM fails the run at its step, as an `until` past its limit does,
   * and none of the step's later writes follow: false then. */
  private applied(g: FrameGame, run: Run, input: FrameInput, page: number): boolean {
    const kept = input.marks.filter((mark) => run.plan.keepMarks?.includes(mark))
    this.states.keep(g, this.ram, kept, this.frame)
    for (const write of input.writes ?? []) {
      const fault = this.apply(write)
      if (fault === undefined) continue
      const step = run.plan.steps[input.step]
      const name = step?.kind === 'write' ? `"${step.name}" ` : ''
      this.report.step = input.step
      for (const mark of input.marks) this.capture(g, mark, page)
      this.finish(g, run, `step ${String(input.step)} ${name}could not write ${fault}`, page)
      return false
    }
    return true
  }

  /** Writes `write` and logs its field, never a heap address; or gives its chain's fault. */
  private apply(write: MemoryWrite): string | undefined {
    const ram = this.ram()
    const words = wordWrites(write, ram.read32)
    if ('fault' in words) return words.fault
    for (const word of words.words) ram.write32(word.address, word.value)
    this.report.watch.push(`${String(this.frame)}: wrote ${write.field}`)
    return undefined
  }

  /** Logs the watched values while `run` waits at step `at`; the until listeners hear the step's
   * first frame. A listener that throws fails the run, as a throw of the frame hook does. */
  private waiting(run: Run, at: number): void {
    this.watch(run)
    if (run.waited === at) return
    run.waited = at
    for (const listener of this.untilListeners) listener(this.report)
  }

  private watch(run: Run): void {
    const values = run.plan.watch.map((ref) => readRef(ref, this.read))
    const line = changedValues(run.plan.watch, run.watched, values)
    run.watched = values
    if (line !== '' && this.report.watch.length < WATCH_LINES) {
      this.report.watch.push(`${String(this.frame)}: ${line}`)
    }
  }

  private finish(g: FrameGame, run: Run, failed: string | undefined, page: number): void {
    release(g, run.held)
    if (failed !== undefined) {
      this.report.failed = failed
      this.capture(g, 'failed', page)
    }
    this.report.status = failed === undefined ? 'done' : 'failed'
    this.ended = true
    this.run = undefined
  }

  /** Takes the mark `name` (mark-captures.ts) and reports it. */
  private capture(g: FrameGame, name: string, page: number): void {
    const { run, frame, read } = this
    const at = { plan: run?.plan, begin: run?.begin ?? 0, frame, page, ram: this.ram(), read }
    this.report.marks.push(this.marks.capture(g, name, at))
  }
}

export function frameHook(
  game: () => FrameGame | undefined,
  ram: () => MainRam,
): {
  calls: FrameHookCalls
  preMainLoop: () => boolean
  frame: () => number
  onRunEnd: (listener: RunEndListener) => void
  onUntil: (listener: UntilListener) => void
  onMark: (listener: MarkListener) => void
  picture: () => Promise<Uint8Array>
} {
  const driver = new FrameDriver(game, ram)
  const calls: FrameHookCalls = {
    queueRun: (plan) => {
      driver.queue(plan)
    },
    runReport: () => driver.report,
    takeMark: (name) => driver.marks.take(name),
  }
  return {
    calls,
    preMainLoop: () => driver.preMainLoop(),
    frame: () => driver.frame,
    onRunEnd: (listener) => {
      driver.listeners.push(listener)
    },
    onUntil: (listener) => {
      driver.untilListeners.push(listener)
    },
    onMark: (listener) => {
      driver.marks.listeners.push(listener)
    },
    picture: () => driver.picture(),
  }
}
