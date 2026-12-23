// The Gen 5 page plays a replay by itself, a test replay (#111) or the visitor's own (#220): on the
// dump's pick, before the emulator starts, it loads the build files and the replay and queues the
// direct entry from boot; once the entry stands at the action menu it reads the player's adapter and queues the play MOMENT_GAP frames
// after the mark battle (src/gen5/replay-run.ts); at the play's end it says how the battle ended,
// or where the play stopped. A run queued from outside wins (lane plan D14), a save in the address
// is refused (D15), and a waiting block marks its first frame alone unless `?every=` asks (D8).
// A refusal fails the progress too, so a script that reads window.gen5.replay() learns why.
// The hook, RAM, the status line, the build files and the timer come in as parameters.
import type { Bw2Numbers } from '../../gen5/bw2-numbers.ts'
import type { Gen5Hook, ReplayProgress, RunPlan, RunReport } from '../../gen5/hook.ts'
import { entryRun, playerAdapter, playRun } from '../../gen5/replay-run.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { Player } from '../../script/types.ts'
import type { DiscChoice } from './disc-option.ts'
import { loadReplay } from './replay-load.ts'
import { addressOf, blockIndex, type Loaded } from './replay-play.ts'
import {
  endLine,
  entryFailedLine,
  loadFailedLine,
  loadingLine,
  OUTSIDE_RUN,
  playingLine,
  stoppedLine,
} from './replay-words.ts'

type BuildFiles = { numbers: Bw2Numbers; routine: RoutineBuild } | { problem: string }

export interface PlayerDeps {
  hook: Pick<Gen5Hook, 'queueRun' | 'runReport'> & {
    onRunEnd: (listener: (report: RunReport) => void) => void
  }
  read32: (address: number) => number
  say: (text: string) => void
  buildFiles: () => Promise<BuildFiles>
  /** Calls `tick` once a second until the returned function stops it. */
  repeat: (tick: () => void) => () => void
  /** Hears the end line once, at the play's end, for the list beside the game. */
  ended?: (line: string) => void
  /** Hears each change of the progress, for the panel beside the game (#220). */
  moved?: (progress: ReplayProgress) => void
  /** The page's option for the disc of a film set, read at each start (#182). */
  disc: () => DiscChoice
}

/** A replay as the page holds it: a test replay of the picker's, or one of the visitor's own. */
export interface ReplayChoice {
  readonly id: string
  readonly label: string
  readonly load: () => Promise<unknown>
  /** The player a link asks to watch from, for this replay alone (#220). */
  readonly near?: Player
}

class ReplayPlayer {
  progress: ReplayProgress | undefined
  private loaded: Loaded | undefined
  private play: (RunPlan & ReturnType<typeof blockIndex>) | undefined
  private stopTicks: (() => void) | undefined
  private readonly deps: PlayerDeps

  constructor(deps: PlayerDeps) {
    this.deps = deps
    deps.hook.onRunEnd((report) => {
      this.onRunEnd(report)
    })
  }

  /** True when the emulator may start: with the entry queued, or with a run from outside. */
  async start(choice: ReplayChoice, search: string, near: Player): Promise<boolean> {
    const address = addressOf(search)
    if (!('problem' in address) && this.deps.hook.runReport().status === 'queued') {
      this.deps.say(OUTSIDE_RUN)
      return true
    }
    this.report({ phase: 'loading', replay: choice.id, near, turn: 0, block: 0, blocks: 0 })
    if ('problem' in address) return this.stop(address.problem)
    const { every } = address
    this.deps.say(loadingLine(choice.label))
    const files = await this.deps.buildFiles()
    if ('problem' in files) return this.stop(files.problem)
    try {
      const replay = loadReplay(await choice.load(), files.numbers, near)
      const disc = this.deps.disc()
      const entry = entryRun(replay.replay, files.numbers, files.routine, { disc })
      this.deps.hook.queueRun(entry.plan)
      this.loaded = { ...replay, choice, numbers: files.numbers, every }
    } catch (error) {
      return this.stop(loadFailedLine(choice.label, (error as Error).message))
    }
    this.update({ phase: 'entry', blocks: this.loaded.replay.blocks.length })
    return true
  }

  /** Says why the replay stopped; false, so the emulator does not start for it. */
  private stop(failed: string): false {
    this.stopTicks?.()
    this.update({ phase: 'failed', failed })
    this.deps.say(failed)
    return false
  }

  private onRunEnd(report: RunReport): void {
    const phase = this.progress?.phase
    if (phase === 'entry') this.entryEnded(report)
    else if (phase === 'play') this.playEnded(report)
  }

  private entryEnded(report: RunReport): void {
    const loaded = this.loaded
    if (loaded === undefined) return
    if (report.status === 'failed') {
      this.stop(entryFailedLine(String(report.failed)))
      return
    }
    try {
      const adapter = playerAdapter(loaded.numbers, this.deps.read32)
      const { every } = loaded
      const plan = playRun(loaded.replay, loaded.numbers, { adapter, marks: report.marks, every })
      this.play = { ...plan, ...blockIndex(plan, loaded) }
      this.deps.hook.queueRun(plan)
    } catch (error) {
      this.stop(entryFailedLine((error as Error).message))
      return
    }
    this.setPhase('play', 0)
    this.stopTicks = this.deps.repeat(() => {
      this.tick()
    })
  }

  /** Says the block in hand, from the step the play is at. */
  private tick(): void {
    const block = this.play?.begunAt[this.deps.hook.runReport().step] ?? 0
    this.setPhase('play', block)
    const { loaded, progress } = this
    if (loaded && progress) this.deps.say(playingLine(loaded.choice.label, block, progress.blocks))
  }

  private report(progress: ReplayProgress): void {
    this.progress = progress
    this.deps.moved?.(progress)
  }

  private update(change: Partial<ReplayProgress>): void {
    if (this.progress !== undefined) this.report({ ...this.progress, ...change })
  }

  /** The play's block in hand, with its turn: turn 1 while it waits for the first block. */
  private setPhase(phase: ReplayProgress['phase'], block: number): void {
    const turn = this.loaded?.turns[Math.max(block - 1, 0)] ?? 1
    this.update({ phase, block, turn })
  }

  private playEnded(report: RunReport): void {
    this.stopTicks?.()
    const { loaded, play } = this
    if (loaded === undefined || play === undefined) return
    if (report.status === 'done') {
      this.setPhase('ended', loaded.replay.blocks.length)
      const line = endLine(loaded.end)
      this.deps.say(line)
      this.deps.ended?.(line)
      return
    }
    const step = play.steps[report.step]
    const block = step !== undefined && 'name' in step ? play.byName.get(step.name) : undefined
    this.setPhase('failed', play.begunAt[report.step] ?? 0)
    this.stop(stoppedLine(block, String(report.failed)))
  }
}

/** The page's player of test replays; `start` runs on the pick of the dump, before the emulator
 * starts, with the player `near` on the near side (#220). */
export function replayPlayer(deps: PlayerDeps): {
  start: (choice: ReplayChoice, search: string, near?: Player) => Promise<boolean>
  progress: () => ReplayProgress | undefined
} {
  const player = new ReplayPlayer(deps)
  return {
    start: (choice, search, near = 'p1') => player.start(choice, search, near),
    progress: () => player.progress,
  }
}
