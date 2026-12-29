// The player's scenery in live play on the Gen 5 page (#273): the background that the battle shows,
// and when a choice made for it counts. The entry starts on the choice. In a running battle a
// change goes in while no run is in hand or while the run waits for the pick at its menu; else it
// waits for the run's end and goes before the next round. The last choice counts. None goes in while
// the game catches up to a turn, and none once the battle is over, where the choice is kept for the
// next one. "As the battle gives it" is the background of the battle's format and ID.
import type { BackgroundName } from '../../gen5/background.ts'
import type { Gen5Replay } from '../../gen5/backend/replay.ts'
import { hasEnded, type LiveBattle } from '../../live/battle.ts'
import type { Running } from './live-progress.ts'
import type { SceneryOption } from './scenery-option.ts'

/** When a choice made now counts: with the battle's start, under the cover too, at once, once the
 * turn in play ended, or in the next battle alone. */
export type SceneryTime = 'at-start' | 'now' | 'after-turn' | 'next-battle'

/** What the page offers of the scenery in live play. */
export interface SceneryControl {
  /** The player's choice, or undefined for "As the battle gives it". */
  choice: () => BackgroundName | undefined
  /** Keeps the choice for this battle and the next ones. */
  choose: (name: BackgroundName | undefined) => void
  takes: () => SceneryTime
}

/** What the rule reads of the page's live play. */
export interface SceneryStanding {
  readonly begun: boolean
  readonly ended: boolean
  readonly stopped: string | undefined
  readonly running: Running | undefined
  readonly going: number | undefined
  readonly battle: { readonly battle: Pick<LiveBattle, 'log'> }
  /** Whether a run waits for the player's pick at its menu. */
  readonly atPick: (running: Running) => boolean
}

/** A change to queue: the new background, and the run at the open menu that it takes the place of,
 * or undefined with the client idle. */
export interface SceneryDue {
  readonly background: string
  readonly open: Running | undefined
}

const isOver = ({ stopped, ended, battle }: SceneryStanding): boolean =>
  stopped !== undefined || ended || hasEnded(battle.battle.log)

/** When a choice made while the play stands at `now` counts. */
export function timeOf(now: SceneryStanding): SceneryTime {
  if (isOver(now)) return 'next-battle'
  const { begun, running, going } = now
  if (!begun || going !== undefined || running?.kind === 'entry') return 'at-start'
  if (running === undefined || running.kind === 'scenery') return 'now'
  return now.atPick(running) ? 'now' : 'after-turn'
}

export class LiveScenery {
  /** The background that the battle shows, or that a queued run brings. */
  stands: string | undefined
  /** The background of the battle's format and ID. */
  private own: string | undefined
  private readonly option: SceneryOption

  constructor(option: SceneryOption) {
    this.option = option
  }

  choice(): BackgroundName | undefined {
    return this.option.read()
  }

  choose(name: BackgroundName | undefined): void {
    this.option.set(name)
  }

  /** The replay that the entry is planned on: `replay` with the chosen background. */
  entry(replay: Gen5Replay): Gen5Replay {
    this.own = replay.background
    this.stands = this.option.read() ?? replay.background
    return { ...replay, background: this.stands }
  }

  /** The change to queue now, which counts as standing from here on; undefined while the choice
   * stands already or has to wait. */
  take(now: SceneryStanding): SceneryDue | undefined {
    const { running, going } = now
    if (running !== undefined && !now.atPick(running)) return undefined
    if (going !== undefined || isOver(now)) return undefined
    const background = this.option.read() ?? this.own
    if (background === undefined || background === this.stands) return undefined
    this.stands = background
    return { background, open: running }
  }
}
