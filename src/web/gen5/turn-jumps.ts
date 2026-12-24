// The jumps to a turn on the Gen 5 page (#223): what a press of Go, Previous turn or Next turn does
// while the page's player holds a replay. Until turn 1 stands the page keeps the wish under its
// cover and jumps once the state at turn 1 is kept; the newest press wins. From then on a press
// loads that state and plays the catch-up (src/gen5/jump-run.ts), dropping the run in hand; a jump
// under way takes the newer turn, and the steps count from it. Turn 0 plays the opening again from
// the state kept at the park, in sight. A turn past the end gets a line and changes nothing.
import type { ReplayProgress, RunPlan, RunReport } from '../../gen5/hook.ts'
import { jumpRun } from '../../gen5/jump-run.ts'
import { goingText } from '../turn-lines.ts'
import { pastEnd } from '../turn-row.ts'
import type { Cover } from './cover.ts'
import { blockIndex, type Loaded } from './replay-play.ts'
import { goingLine, jumpFailedLine, noJumpLine } from './replay-words.ts'

/** A run of the replay's blocks as the player follows it. */
export type Play = RunPlan &
  ReturnType<typeof blockIndex> & {
    /** The turn a jump's run went to. */
    jumpTurn?: number
    /** The blocks that stood before the run's first one. */
    base: number
    /** True for the opening alone, whose end is no end of the battle. */
    opening: boolean
  }

/** Where a jump writes, read at the action menu; or why the battle holds no place for it. */
export type JumpPlace = { adapter: number; client: number } | { problem: string }

/** The page's player, as the jumps see it. */
export interface JumpHost {
  queueRun: (plan: RunPlan) => void
  runStatus: () => RunReport['status']
  say: (text: string) => void
  cover: Cover
  /** Takes the end line off the page. */
  unend: () => void
  loaded: () => Loaded | undefined
  place: () => JumpPlace | undefined
  progress: () => ReplayProgress | undefined
  update: (change: Partial<ReplayProgress>) => void
  /** Says no block until `follow` or `arrived`. */
  quiet: () => void
  /** The run in hand is `play` now. */
  follow: (play: Play) => void
  /** The jump's turn stands: says the blocks again. */
  arrived: () => void
  /** Queues the opening again from the park; false when the page cannot. */
  again: () => boolean
  /** Queues the opening alone in place of a play that has not begun. */
  shorten: () => void
  /** True once the state at the park is kept. */
  parked: () => boolean
}

export class TurnJumps {
  /** The turn headed for, 0 for the beginning, until it stands. */
  wish: number | undefined
  private stands = false
  /** True once the jump's run is queued, so its marks and its end are its own. */
  private queued = false
  private presses = 0
  private readonly host: JumpHost

  constructor(host: JumpHost) {
    this.host = host
  }

  /** A new replay, or the opening again: no turn stands yet. */
  reset(): void {
    this.wish = undefined
    this.stands = false
    this.queued = false
    this.presses += 1
  }

  /** The other side's entry takes the run (replay-flip.ts): no turn stands, and `turn` waits for
   * turn 1 under the cover. Without one the other side's opening plays in sight. */
  turnOver(turn: number | undefined): void {
    this.reset()
    this.wish = turn
    this.host.quiet()
    this.host.unend()
    if (turn !== undefined) void this.host.cover.draw(goingText(turn))
    else this.inSight()
  }

  /** A side whose turn 1 has stood takes the run (replay-flip.ts): a jump from its state. */
  switchTo(turn: number): void {
    this.reset()
    this.stands = true
    void this.jump(turn)
  }

  /** No cover over the game; a paused one runs on, or the press would seem to do nothing. */
  private inSight(): void {
    this.host.cover.lift()
    this.host.cover.resume()
  }

  /** The game runs: says where a wish of the load goes, after the start's own line. */
  started(): void {
    const loaded = this.host.loaded()
    if (loaded !== undefined && this.wish) this.host.say(goingLine(loaded.choice.label, this.wish))
  }

  /** A press of Go; false for a turn that the replay lacks, which changes nothing. */
  go(turn: number): boolean {
    const loaded = this.host.loaded()
    const progress = this.host.progress()
    if (loaded === undefined || progress === undefined) return false
    const line = pastEnd({ label: loaded.choice.label, lastTurn: loaded.lastTurn }, turn)
    if (line !== undefined) {
      this.host.say(line)
      return false
    }
    if (!this.stands && this.refused()) return false
    if (!this.stands) this.hold(turn, progress)
    else if (turn === 0) this.again()
    else void this.jump(turn)
    return true
  }

  /** EmulatorJS's Restart (#242): the replay from its beginning, so an opening runs on. False in a
   * game without a replay, which EmulatorJS then resets. One that stopped before turn 1 goes by the
   * park's state, and without that state nothing happens: a reset would put the game at its title
   * under the replay's panel. */
  restart(): boolean {
    if (this.host.loaded() === undefined) return false
    if (this.stands || this.host.progress()?.phase !== 'failed') this.go(0)
    else if (this.host.parked()) this.again()
    return true
  }

  /** Before turn 1 stands: says why a battle without a near client takes no jump. */
  private refused(): boolean {
    const place = this.host.place()
    if (place === undefined || !('problem' in place)) return false
    this.host.say(noJumpLine(place.problem))
    return true
  }

  /** Previous turn (-1) or Next turn (1), from the turn the run goes to or is in. */
  step(by: 1 | -1): boolean {
    const progress = this.host.progress()
    const going = progress?.going
    if (progress === undefined || (!this.stands && going === undefined)) return false
    return this.go(Math.max(0, (going ?? progress.turn) + by))
  }

  /** A press before turn 1 stands: the wish waits under the cover. */
  private hold(turn: number, { phase }: ReplayProgress): void {
    if (phase === 'failed') return
    this.wish = turn
    const loaded = this.host.loaded()
    if (turn === 0 || loaded === undefined) {
      this.inSight()
      this.host.update({ going: undefined })
      if (loaded !== undefined) this.host.say(goingLine(loaded.choice.label, 0))
      return
    }
    void this.host.cover.draw(goingText(turn))
    this.host.update({ going: turn })
    this.host.say(goingLine(loaded.choice.label, turn))
    if (phase === 'play' && this.host.runStatus() === 'queued') this.host.shorten()
  }

  /** The state at turn 1 is kept: a wish goes now, and so does the play after an opening alone. */
  stood(opening: boolean): void {
    this.stands = true
    this.host.update({ stands: true })
    const { wish } = this
    this.wish = undefined
    if (wish !== undefined || opening) void this.jump(Math.max(wish ?? 1, 1), wish !== 0)
  }

  private again(): void {
    this.presses += 1
    this.queued = false
    this.host.quiet()
    this.inSight()
    this.host.unend()
    const loaded = this.host.loaded()
    if (loaded) this.host.say(goingLine(loaded.choice.label, 0))
    this.stands = false
    this.host.update({ going: undefined, stands: false })
    if (!this.host.again()) this.stands = true
  }

  /** Loads the state at turn 1 and plays to `turn`, under the cover when `covered`. */
  private async jump(turn: number, covered = true): Promise<void> {
    const loaded = this.host.loaded()
    const place = this.host.place()
    if (loaded === undefined || place === undefined) return
    if ('problem' in place) {
      this.fail(noJumpLine(place.problem))
      return
    }
    this.presses += 1
    const press = this.presses
    this.queued = false
    this.host.quiet()
    this.host.unend()
    this.host.update({ going: turn })
    this.host.say(goingLine(loaded.choice.label, turn))
    if (covered) await this.host.cover.draw(goingText(turn))
    if (press !== this.presses) return
    try {
      this.queue(turn, loaded, place)
    } catch (error) {
      this.fail(jumpFailedLine(turn, undefined, (error as Error).message))
    }
  }

  private queue(turn: number, loaded: Loaded, place: { adapter: number; client: number }): void {
    const { replay, turns, lastTurn: last, numbers, every } = loaded
    const start = { ...place, every, side: loaded.near }
    const { plan, jump } = jumpRun(replay, { turns, turn, last }, numbers, start)
    this.host.queueRun(plan)
    this.queued = true
    const index = blockIndex(plan, loaded, jump.from)
    this.host.follow({ ...plan, ...index, base: jump.from, jumpTurn: turn, opening: false })
  }

  /** The mark at which a jump's turn stands: the cover goes. */
  atTurn(): void {
    if (!this.queued || this.host.progress()?.going === undefined) return
    this.queued = false
    this.host.cover.lift()
    this.host.update({ going: undefined })
    this.host.arrived()
  }

  /** A run ended. True when the end is a jump's business: the run that a jump is about to drop, or
   * the jump's own that failed before its turn. */
  ended(report: RunReport, play: Play | undefined): boolean {
    const going = this.host.progress()?.going
    if (going === undefined || !this.stands) return false
    if (!this.queued) return true
    if (report.status !== 'failed') return false
    const step = play?.steps[report.step]
    const name = step !== undefined && 'name' in step ? step.name : undefined
    this.fail(jumpFailedLine(going, name, String(report.failed)))
    return true
  }

  /** The cover and the wish go, and the line says why. The state stays for another try. */
  private fail(line: string): void {
    this.drop()
    this.host.update({ phase: 'failed', failed: line })
    this.host.say(line)
  }

  /** Lets go of a wish or a jump under way. */
  drop(): void {
    this.wish = undefined
    this.queued = false
    this.presses += 1
    this.host.quiet()
    this.host.cover.lift()
    this.host.update({ going: undefined })
  }
}
