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
import { PARK } from '../../gen5/direct-takeover.ts'
import { AT_TURN } from '../../gen5/jump-run.ts'
import { HP_BEFORE } from '../../gen5/replay-plan.ts'
import { againRun, entryRun, playerAdapter, playRun } from '../../gen5/replay-run.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { Player } from '../../script/types.ts'
import type { Cover } from './cover.ts'
import type { DiscChoice } from './disc-option.ts'
import { Follow } from './replay-follow.ts'
import { type Change, Flip, type FlipHost, type Held } from './replay-flip.ts'
import { type LoadedReplay, loadReplay } from './replay-load.ts'
import { addressOf, blockIndex, type Loaded } from './replay-play.ts'
import {
  endLine,
  entryFailedLine,
  loadFailedLine,
  loadingLine,
  noJumpLine,
  OUTSIDE_RUN,
  stoppedLine,
} from './replay-words.ts'
import { type JumpHost, type JumpPlace, TurnJumps } from './turn-jumps.ts'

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
  /** Hears that the state at the park is kept, so the side can change in the run (#223). */
  parked?: () => void
  /** Hears that the replay failed before that state was kept: only a reload opens another. */
  stranded?: () => void
  /** The page shows the side `near` from now on (#223). */
  turned?: (near: Player, loaded: LoadedReplay) => void
  /** The page's option for the disc of a film set, read at each start and change of side (#182). */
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
  private loaded: Held | undefined
  /** The entry's run, whose part after the park plays the opening again. */
  private entry: RunPlan | undefined
  /** Where jumps write, read at the action menu. */
  private place: JumpPlace | undefined
  /** True while the opening plays again from the park. */
  private replaying = false
  private readonly deps: PlayerDeps
  readonly shown: Follow
  readonly jumps: TurnJumps
  readonly flip: Flip

  constructor(deps: PlayerDeps) {
    this.deps = deps
    const { say, repeat, moved, hook: calls } = deps
    const runReport = () => calls.runReport()
    this.shown = new Follow({ runReport, say, repeat, moved }, () => this.loaded)
    this.jumps = new TurnJumps(this.host())
    this.flip = new Flip(this.flipHost())
    deps.hook.onRunEnd((report) => {
      this.onRunEnd(report)
    })
    deps.hook.onMark((name) => {
      if (name === PARK) this.parked()
      if (name === AT_TURN) this.jumps.atTurn()
      if (name === HP_BEFORE) this.stood()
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
      progress: () => this.shown.progress,
      update: (change) => {
        this.shown.update(change)
      },
      quiet: () => {
        this.shown.quiet()
      },
      follow: (play) => {
        this.shown.play = play
        this.shown.setPhase('play', play.base)
      },
      arrived: () => {
        this.shown.follows()
      },
      again: () => this.again(),
      shorten: () => {
        this.queuePlay(1)
      },
      parked: () => this.flip.kept,
    }
  }

  private parked(): void {
    if (this.loaded === undefined) return
    this.flip.park()
    this.deps.parked?.()
  }

  /** The state at turn 1 is kept, for jumps and for a press back to this side. */
  private stood(): void {
    const { loaded, entry, place } = this
    if (loaded === undefined) return
    const { play } = this.shown
    if (play && entry && place && !('problem' in place)) this.flip.keep({ loaded, entry, place })
    this.jumps.stood(play?.opening === true)
  }

  private flipHost(): FlipHost {
    const { cover, disc, say, turned } = this.deps
    return {
      loaded: () => this.loaded,
      progress: () => this.shown.progress,
      jumps: this.jumps,
      cover,
      disc,
      say,
      keepLine: () => {
        this.shown.keepLine()
      },
      turned: (near, loaded) => turned?.(near, loaded),
      take: ({ loaded, entry, place }, progress) => {
        this.loaded = loaded
        this.entry = entry
        this.place = place
        this.replaying = true
        // The old side's run still goes until the next one is queued; it counts for no side.
        this.shown.play = undefined
        this.shown.report(progress)
      },
      enter: () => {
        this.again()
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
    this.flip.reset()
    this.loaded = undefined
    this.replaying = false
    this.shown.report({ phase: 'loading', replay: choice.id, near, turn: 0, block: 0, blocks: 0 })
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
      const { numbers, routine } = files
      this.loaded = { ...replay, choice, numbers, routine, every, near, disc }
    } catch (error) {
      return this.stop(loadFailedLine(choice.label, (error as Error).message))
    }
    this.shown.update({ phase: 'entry', blocks: this.loaded.replay.blocks.length })
    return true
  }

  /** Says why the replay stopped; false, so the emulator does not start for it. */
  private stop(failed: string): false {
    this.jumps.drop()
    this.shown.update({ phase: 'failed', failed })
    this.deps.say(failed)
    if (!this.flip.kept) this.deps.stranded?.()
    return false
  }

  private onRunEnd(report: RunReport): void {
    if (this.jumps.ended(report, this.shown.play)) return
    const phase = this.shown.progress?.phase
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
    this.shown.setPhase('play', 0)
    if (this.jumps.wish && 'problem' in this.place) this.playAll(this.place.problem)
    // A wished turn keeps the line that names it until the jump arrives.
    else if (!this.jumps.wish) this.shown.follows()
  }

  /** A turn wished where no jump works: its cover goes, and the line says why the whole replay
   * plays. */
  private playAll(problem: string): void {
    this.jumps.drop()
    this.shown.follows()
    this.deps.say(noJumpLine(problem))
    this.shown.keepLine()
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
    const turn = wish === 0 || 'problem' in place ? undefined : wish
    const { marks } = this.deps.hook.runReport()
    const { every } = loaded
    const start = { adapter, marks, every, turn, now: this.replaying, side: loaded.near }
    const plan = playRun(loaded.replay, loaded.numbers, start)
    const opening = turn !== undefined
    this.shown.play = { ...plan, ...blockIndex(plan, loaded), base: 0, opening }
    this.deps.hook.queueRun(plan)
  }

  private again(): boolean {
    const { entry } = this
    if (entry === undefined) return false
    this.replaying = true
    this.deps.hook.queueRun(againRun(entry))
    this.shown.update({ phase: 'entry', block: 0, turn: 0 })
    return true
  }

  private playEnded(report: RunReport): void {
    this.shown.quiet()
    const { loaded } = this
    const { play } = this.shown
    if (loaded === undefined || play === undefined) return
    if (report.status === 'done') {
      // The opening alone ends at turn 1, where its mark starts the jump.
      if (play.opening) return
      this.shown.setPhase('ended', loaded.replay.blocks.length)
      const line = endLine(loaded.end)
      this.deps.say(line)
      this.deps.ended?.(line)
      return
    }
    const step = play.steps[report.step]
    const block = step !== undefined && 'name' in step ? play.byName.get(step.name) : undefined
    this.shown.setPhase('failed', play.begunAt[report.step] ?? 0)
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
  /** "Watch from the other side" in the run (replay-flip.ts); nothing before the park's state
   * is kept. */
  flip: () => Promise<void>
  /** Another replay takes the run (#242); false before the park's state is kept and in a game
   * without a replay, such as the live page's. */
  change: (picked: Change) => boolean
  /** The game runs: says where a press of the load goes. */
  started: () => void
  /** EmulatorJS's Restart: the replay from its beginning. False in a game without a replay, whose
   * reset stays EmulatorJS's (turn-jumps.ts). */
  restart: () => boolean
} {
  const player = new ReplayPlayer(deps)
  return {
    start: (choice, search, near = 'p1') => player.start(choice, search, near),
    progress: () => player.shown.progress,
    go: (turn) => player.jumps.go(turn),
    step: (by) => player.jumps.step(by),
    flip: () => player.flip.press(),
    change: (picked) => player.flip.change(picked),
    started: () => {
      player.jumps.started()
    },
    restart: () => player.jumps.restart(),
  }
}
