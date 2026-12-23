// "Watch from the other side" during a run (#223). The state kept at the park holds none of the
// park's writes, so a press builds the replay from the other player's side, loads that state and
// plays the rest of that side's entry; once the battle stands at turn 1 again, its state is kept
// anew and the page jumps to the turn the run was in or was going to (turn-jumps.ts). Before turn 1
// stands the other side's opening plays in sight. Of two presses the newer one wins, and a build
// that fails leaves the running side. The files, the pick and the player come in as parameters.
import type { ReplayProgress, RunPlan } from '../../gen5/hook.ts'
import { entryRun } from '../../gen5/replay-run.ts'
import type { RoutineBuild } from '../../gen5/routine-order.ts'
import type { Player } from '../../script/types.ts'
import { otherPlayer } from '../sides.ts'
import { goingText } from '../turn-lines.ts'
import type { Cover } from './cover.ts'
import type { DiscChoice } from './disc-option.ts'
import { loadReplay, type LoadedReplay } from './replay-load.ts'
import type { Loaded } from './replay-play.ts'
import { goingLine, loadFailedLine } from './replay-words.ts'
import type { TurnJumps } from './turn-jumps.ts'

/** A replay as the player holds it, with the routine that its entry runs. */
export type Held = Loaded & { routine: RoutineBuild }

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
  /** Holds the other side's replay and entry, and queues that entry's part after the park. */
  take: (loaded: Held, entry: RunPlan, progress: ReplayProgress) => void
}

/** The turn a run is going to or is in; undefined before turn 1 stands. */
function turnOf(progress: ReplayProgress, lastTurn: number): number | undefined {
  if (progress.going !== undefined) return progress.going
  if (progress.stands !== true) return undefined
  return progress.phase === 'ended' ? lastTurn : progress.turn
}

export class Flip {
  /** True once the state at the park is kept. */
  private parked = false
  private presses = 0
  /** The side of the newest press, until it shows or fails. */
  private wanted: Player | undefined
  private readonly host: FlipHost

  constructor(host: FlipHost) {
    this.host = host
  }

  /** A new replay: no state is kept. */
  reset(): void {
    this.parked = false
    this.presses += 1
    this.wanted = undefined
  }

  /** The state at the park is kept. */
  park(): void {
    this.parked = true
  }

  async press(): Promise<void> {
    const loaded = this.host.loaded()
    const progress = this.host.progress()
    if (!this.parked || loaded === undefined || progress === undefined) return
    const near = otherPlayer(this.wanted ?? progress.near)
    this.wanted = near
    const press = ++this.presses
    const turn = turnOf(progress, loaded.lastTurn)
    if (turn !== undefined) void this.host.cover.draw(goingText(turn))
    const built = await this.build(loaded, near)
    if (press !== this.presses) return
    this.wanted = undefined
    if ('problem' in built) this.refuse(built.problem)
    else this.turn(near, built)
  }

  private async build(
    held: Held,
    near: Player,
  ): Promise<{ loaded: Held; entry: RunPlan } | { problem: string }> {
    const { choice, numbers, routine, every } = held
    try {
      const replay = loadReplay(await choice.load(), numbers, near)
      const { plan } = entryRun(replay.replay, numbers, routine, { disc: this.host.disc() })
      return { loaded: { ...replay, choice, numbers, routine, every }, entry: plan }
    } catch (error) {
      return { problem: loadFailedLine(choice.label, (error as Error).message) }
    }
  }

  private refuse(problem: string): void {
    // A jump on its way keeps its cover.
    if (this.host.progress()?.going === undefined) this.host.cover.lift()
    this.host.say(problem)
    this.host.keepLine()
  }

  /** The other side takes the run. The turn is read now, so a jump pressed while the side built
   * counts. */
  private turn(near: Player, { loaded, entry }: { loaded: Held; entry: RunPlan }): void {
    const progress = this.host.progress()
    if (progress === undefined) return
    const turn = turnOf(progress, loaded.lastTurn)
    const { id, label } = loaded.choice
    this.host.jumps.turnOver(turn)
    this.host.take(loaded, entry, {
      phase: 'entry',
      replay: id,
      near,
      turn: 0,
      block: 0,
      blocks: loaded.replay.blocks.length,
      stands: false,
      going: turn,
    })
    this.host.turned(near, loaded)
    this.host.say(goingLine(label, turn ?? 0))
  }
}
