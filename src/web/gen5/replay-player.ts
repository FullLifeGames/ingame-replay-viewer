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
import { AT_TURN } from '../../gen5/jump-run.ts'
import { HP_BEFORE } from '../../gen5/replay-plan.ts'
import { againRun, entryRun, playerAdapter, playRun } from '../../gen5/replay-run.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { Player } from '../../script/types.ts'
import type { Cover } from './cover.ts'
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
import { type JumpHost, type JumpPlace, type Play, TurnJumps } from './turn-jumps.ts'

type BuildFiles = { numbers: Bw2Numbers; routine: RoutineBuild } | { problem: string }

export interface PlayerDeps {
  hook: Pick<Gen5Hook, 'queueRun' | 'runReport'> & {
    onRunEnd: (listener: (report: RunReport) => void) => void
    onMark: (listener: (name: string) => void) => void
  }
  /** The near client of the battle that stands at the action menu, for jumps (#223). */
  client: (numbers: Bw2Numbers, style: Loaded['replay']['style']) => number
  /** The cover over the game while a jump is on its way (#223). */
  cover: Cover
  read32: (address: number) => number
  say: (text: string) => void
  buildFiles: () => Promise<BuildFiles>
  /** Calls `tick` once a second until the returned function stops it. */
  repeat: (tick: () => void) => () => void
  /** Hears the end line at the play's end, and an empty one when a jump takes it off (#223). */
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
  /** The turn of the link the replay came by (#223), which may lie past the end. */
  readonly turn?: number
}

class ReplayPlayer {
  progress: ReplayProgress | undefined
  private loaded: Loaded | undefined
  private play: Play | undefined
  private stopTicks: (() => void) | undefined
  /** The entry's run, whose part after the park plays the opening again. */
  private entry: RunPlan | undefined
  /** Where jumps write, read at the action menu. */
  private place: JumpPlace | undefined
  /** True while the opening plays again from the park. */
  private replaying = false
  /** The block the status line last named. */
  private said: number | undefined
  private readonly deps: PlayerDeps
  readonly jumps: TurnJumps

  constructor(deps: PlayerDeps) {
    this.deps = deps
    this.jumps = new TurnJumps(this.host())
    deps.hook.onRunEnd((report) => {
      this.onRunEnd(report)
    })
    deps.hook.onMark((name) => {
      if (name === AT_TURN) this.jumps.atTurn()
      if (name === HP_BEFORE && this.loaded) this.jumps.stood(this.play?.opening === true)
    })
  }

  private host(): JumpHost {
    const { hook, say, cover, ended } = this.deps
    return {
      queueRun: (plan) => {
        hook.queueRun(plan)
      },
      runStatus: () => hook.runReport().status,
      say,
      cover,
      unend: () => ended?.(''),
      loaded: () => this.loaded,
      place: () => this.place,
      progress: () => this.progress,
      update: (change) => {
        this.update(change)
      },
      quiet: () => {
        this.stopTicks?.()
      },
      follow: (play) => {
        this.play = play
        this.setPhase('play', play.base)
      },
      arrived: () => {
        this.follows()
      },
      again: () => this.again(),
      shorten: () => {
        this.queuePlay(1)
      },
    }
  }

  /** True when the emulator may start: with the entry queued, or with a run from outside. */
  async start(choice: ReplayChoice, search: string, near: Player): Promise<boolean> {
    const address = addressOf(search)
    if (!('problem' in address) && this.deps.hook.runReport().status === 'queued') {
      this.deps.say(OUTSIDE_RUN)
      return true
    }
    this.jumps.reset()
    this.loaded = undefined
    this.replaying = false
    this.report({ phase: 'loading', replay: choice.id, near, turn: 0, block: 0, blocks: 0 })
    if ('problem' in address) return this.stop(address.problem)
    const { every } = address
    this.deps.say(loadingLine(choice.label))
    const files = await this.deps.buildFiles()
    if ('problem' in files) return this.stop(files.problem)
    try {
      const replay = loadReplay(await choice.load(), files.numbers, near)
      const disc = this.deps.disc()
      this.entry = entryRun(replay.replay, files.numbers, files.routine, { disc }).plan
      this.deps.hook.queueRun(this.entry)
      this.loaded = { ...replay, choice, numbers: files.numbers, every }
    } catch (error) {
      return this.stop(loadFailedLine(choice.label, (error as Error).message))
    }
    this.update({ phase: 'entry', blocks: this.loaded.replay.blocks.length })
    return true
  }

  /** Says why the replay stopped; false, so the emulator does not start for it. */
  private stop(failed: string): false {
    this.jumps.drop()
    this.update({ phase: 'failed', failed })
    this.deps.say(failed)
    return false
  }

  private onRunEnd(report: RunReport): void {
    if (this.jumps.ended(report, this.play)) return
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
      this.place = this.placeOf(loaded)
      this.queuePlay(this.jumps.wish)
    } catch (error) {
      this.stop(entryFailedLine((error as Error).message))
      return
    }
    this.setPhase('play', 0)
    this.follows()
  }

  /** The adapter and the near client at the action menu. A client that is not found stops the
   * jumps, not the play. */
  private placeOf({ numbers, replay }: Loaded): JumpPlace {
    const adapter = playerAdapter(numbers, this.deps.read32)
    try {
      return { adapter, client: this.deps.client(numbers, replay.style) }
    } catch (error) {
      return { problem: (error as Error).message }
    }
  }

  /** Queues the play from the action menu: every block, or for a wished turn the opening alone,
   * from whose kept state the jump goes on. */
  private queuePlay(wish: number | undefined): void {
    const { loaded, place } = this
    if (loaded === undefined || place === undefined) return
    const adapter = playerAdapter(loaded.numbers, this.deps.read32)
    const turn = wish === undefined || wish === 0 ? undefined : wish
    const { marks } = this.deps.hook.runReport()
    const { every } = loaded
    const start = { adapter, marks, every, turn, now: this.replaying }
    const plan = playRun(loaded.replay, loaded.numbers, start)
    const opening = turn !== undefined
    this.play = { ...plan, ...blockIndex(plan, loaded), base: 0, opening }
    this.deps.hook.queueRun(plan)
  }

  private again(): boolean {
    const { entry } = this
    if (entry === undefined) return false
    this.replaying = true
    this.deps.hook.queueRun(againRun(entry))
    this.update({ phase: 'entry', block: 0, turn: 0 })
    return true
  }

  /** Says the block in hand once a second, each block once. */
  private follows(): void {
    this.stopTicks?.()
    this.said = undefined
    this.stopTicks = this.deps.repeat(() => {
      this.tick()
    })
  }

  /** Says the block in hand, from the step the play is at. A block said once is not said again,
   * so that another line, such as a turn past the end, stays until the next block. */
  private tick(): void {
    const block = this.play?.begunAt[this.deps.hook.runReport().step] ?? 0
    this.setPhase('play', block)
    const { loaded, progress, play } = this
    if (!loaded || !progress || this.said === block) return
    this.said = block
    const { label } = loaded.choice
    this.deps.say(playingLine(label, block, progress.blocks, play?.jumpTurn))
  }

  private report(progress: ReplayProgress): void {
    this.progress = progress
    this.deps.moved?.(progress)
  }

  private update(change: Partial<ReplayProgress>): void {
    if (this.progress !== undefined) this.report({ ...this.progress, ...change })
  }

  /** The play's block in hand, with its turn: turn 1 while it waits for the first block, and the
   * jump's turn until a block of its own begins. */
  private setPhase(phase: ReplayProgress['phase'], block: number): void {
    const play = this.play
    const arriving = play?.jumpTurn !== undefined && block <= play.base
    const turn = arriving ? play.jumpTurn : this.loaded?.turns[Math.max(block - 1, 0)]
    this.update({ phase, block, turn: turn ?? 1 })
  }

  private playEnded(report: RunReport): void {
    this.stopTicks?.()
    const { loaded, play } = this
    if (loaded === undefined || play === undefined) return
    if (report.status === 'done') {
      // The opening alone ends at turn 1, where its mark starts the jump.
      if (play.opening) return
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
  /** A press of Go, or the turn the start was asked for; false for a turn past the end and
   * before the replay is loaded (turn-jumps.ts). */
  go: (turn: number) => boolean
  /** Previous turn (-1) or Next turn (1); false while the steps rest. */
  step: (by: 1 | -1) => boolean
} {
  const player = new ReplayPlayer(deps)
  return {
    start: (choice, search, near = 'p1') => player.start(choice, search, near),
    progress: () => player.progress,
    go: (turn) => player.jumps.go(turn),
    step: (by) => player.jumps.step(by),
  }
}
