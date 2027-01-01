// "Watch from the other side" during a run (#223). The state kept at the park holds none of the
// park's writes, so a press builds the replay from the other player's side, loads that state and
// plays the rest of that side's entry; once the battle stands at turn 1 again, its state is kept
// anew and the page jumps to the turn the run was in or was going to (turn-jumps.ts). A side whose
// turn 1 has stood stays in memory with that state, and a press back to it is a jump with no
// opening. With no turn to go to, the other side's opening plays in sight. Of two presses the newer
// one wins, and a build that fails leaves the running side. Another replay takes the run by the same
// road (#242): its entry from the parked state, in sight, and no state of the replay before stays in
// use. The files, the pick and the player come in as parameters.
import type { ReplayProgress, RunPlan } from '../../gen5/hook.ts'
import { entryRun } from '../../gen5/replay-run.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { Player } from '../../script/types.ts'
import { otherPlayer } from '../sides.ts'
import { goingText } from '../turn-lines.ts'
import { linkTurn } from '../turn-row.ts'
import type { Cover } from './cover.ts'
import type { DiscChoice } from './disc-option.ts'
import { loadReplay, type LoadedReplay } from './replay-load.ts'
import type { Loaded } from './replay-play.ts'
import { goingLine, loadFailedLine } from './replay-words.ts'
import type { JumpPlace, TurnJumps } from './turn-jumps.ts'

/** A replay as the player holds it, with the routine that its entry runs and the disc it was built
 * with. */
export type Held = Loaded & { routine: RoutineBuild; disc: DiscChoice }

/** A side whose turn 1 has stood: its replay, its entry and where its jumps write. */
export interface Stood {
  loaded: Held
  entry: RunPlan
  place: JumpPlace
}

/** The page's player, as a change of side sees it. */
export interface FlipHost {
  loaded: () => Held | undefined
  progress: () => ReplayProgress | undefined
  jumps: TurnJumps
  cover: Cover
  disc: () => DiscChoice
  say: (text: string) => void
  /** Keeps the line just said until the next block. */
  keepLine: () => void
  /** The page shows the side `near` now. */
  turned: (near: Player, loaded: LoadedReplay) => void
  /** Holds the other side's replay and entry, with its jump place when it has stood. */
  take: (side: Omit<Stood, 'place'> & Partial<Stood>, progress: ReplayProgress) => void
  /** Queues the held entry's part after the park. */
  enter: () => void
}

/** The turn a run is going to or is in; undefined before turn 1 stands. */
function turnOf(progress: ReplayProgress, lastTurn: number): number | undefined {
  if (progress.going !== undefined) return progress.going
  if (progress.stands !== true) return undefined
  return progress.phase === 'ended' ? lastTurn : progress.turn
}

/** A replay picked during a run, as the page's pick has built it (replay-pick.ts). */
export type Change = Pick<Held, 'choice' | 'near'> & { loaded: LoadedReplay }

export class Flip {
  /** True once the state at the park is kept. */
  private parked = false
  private presses = 0
  /** The side of the newest press, until it shows or fails. */
  private wanted: Player | undefined
  /** The sides that have stood, whose states at turn 1 the frame hook keeps. */
  private readonly sides = new Map<Player, Stood>()
  private readonly host: FlipHost

  constructor(host: FlipHost) {
    this.host = host
  }

  /** A side's turn 1 stands, and its state is kept. */
  keep(side: Stood): void {
    this.sides.set(side.loaded.near, side)
  }

  /** A new replay: no state is kept. */
  reset(): void {
    this.parked = false
    this.presses += 1
    this.wanted = undefined
    this.sides.clear()
  }

  /** True once `park` was called for the replays in hand. */
  get kept(): boolean {
    return this.parked
  }

  /** The state at the park is kept. */
  park(): void {
    this.parked = true
  }

  /** Another replay takes the run (#242); false before the state at the park is kept. Its entry
   * builds first, so one that throws leaves the run. The kept sides are the old replay's, so none is
   * gone back to, and a press whose side still builds counts for nothing. A link's turn gets a
   * plain cover here, and the turn row presses it (turns-view.ts). */
  change({ choice, near, loaded }: Change): boolean {
    const held = this.host.loaded()
    if (!this.parked || held === undefined) return false
    const { numbers, routine, every } = held
    const disc = this.host.disc()
    const { plan } = entryRun(loaded.replay, numbers, routine, { disc })
    this.presses += 1
    this.wanted = undefined
    this.sides.clear()
    this.enter({ ...loaded, choice, numbers, routine, every, near, disc }, plan, undefined)
    this.host.say(goingLine(choice.label, 0))
    const turn = linkTurn({
      label: choice.label,
      turn: choice.turn ?? 0,
      lastTurn: loaded.lastTurn,
    })
    if (turn) this.host.cover.blank(goingText(turn))
    return true
  }

  async press(): Promise<void> {
    const loaded = this.host.loaded()
    const progress = this.host.progress()
    if (!this.parked || loaded === undefined || progress === undefined) return
    const near = otherPlayer(this.wanted ?? progress.near)
    this.wanted = near
    const press = ++this.presses
    const turn = turnOf(progress, loaded.lastTurn)
    if (turn !== undefined) {
      void this.host.cover.draw(goingText(turn))
      const stood = this.sides.get(near)
      // A side drawn with the other disc option is built anew.
      if (stood?.loaded.disc === this.host.disc()) {
        this.back(stood, turn)
        return
      }
    }
    const built = await this.covered(loaded, near, press)
    if (press !== this.presses) return
    this.wanted = undefined
    if ('problem' in built) this.refuse(built.problem)
    else this.turn(built)
  }

  /** The other side once it is built and, where the run has a turn to go to, the cover is up, so
   * its opening stays out of sight. A `press` that a newer one overtook draws none, for the newer
   * one's jump may have lifted it already. */
  private async covered(held: Held, near: Player, press: number): ReturnType<Flip['build']> {
    const built = await this.build(held, near)
    const progress = this.host.progress()
    if (press !== this.presses || 'problem' in built || progress === undefined) return built
    const turn = turnOf(progress, held.lastTurn)
    if (turn !== undefined) await this.host.cover.draw(goingText(turn))
    return built
  }

  private async build(
    held: Held,
    near: Player,
  ): Promise<{ loaded: Held; entry: RunPlan } | { problem: string }> {
    const { choice, numbers, routine, every } = held
    const disc = this.host.disc()
    try {
      const replay = loadReplay(await choice.load(), numbers, near)
      const { plan } = entryRun(replay.replay, numbers, routine, { disc })
      const loaded = { ...replay, choice, numbers, routine, every, near, disc }
      return { loaded, entry: plan }
    } catch (error) {
      return { problem: loadFailedLine(choice.label, (error as Error).message) }
    }
  }

  /** A side that has stood takes the run again, by a jump from its state. */
  private back(side: Stood, turn: number): void {
    this.wanted = undefined
    this.host.take(side, {
      ...this.progressOf(side.loaded),
      phase: 'play',
      stands: true,
      going: turn,
    })
    this.host.turned(side.loaded.near, side.loaded)
    this.host.jumps.switchTo(turn)
  }

  private progressOf({ choice, near, replay }: Held) {
    const blocks = replay.blocks.length
    return { replay: choice.id, near, turn: 0, block: 0, blocks }
  }

  private refuse(problem: string): void {
    // A jump on its way keeps its cover.
    if (this.host.progress()?.going === undefined) this.host.cover.lift()
    this.host.say(problem)
    this.host.keepLine()
  }

  /** The other side takes the run. The turn is read now, so a jump pressed while the side built
   * counts. */
  private turn({ loaded, entry }: { loaded: Held; entry: RunPlan }): void {
    const progress = this.host.progress()
    if (progress === undefined) return
    const turn = turnOf(progress, loaded.lastTurn)
    this.enter(loaded, entry, turn)
    this.host.turned(loaded.near, loaded)
    this.host.say(goingLine(loaded.choice.label, turn ?? 0))
  }

  /** The entry's part after the park plays, to go on to `turn` under the cover, or in sight. */
  private enter(loaded: Held, entry: RunPlan, turn: number | undefined): void {
    this.host.jumps.turnOver(turn)
    const next = { ...this.progressOf(loaded), stands: false, going: turn }
    this.host.take({ loaded, entry }, { ...next, phase: 'entry' })
    this.host.enter()
  }
}
