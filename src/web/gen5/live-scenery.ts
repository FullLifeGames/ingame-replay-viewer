// The player's scenery in live play on the Gen 5 page (#273): the background that the battle shows,
// and when a choice made for it counts. A battle reads the stored choice at its entry, which starts
// on it, and keeps its own choice from then on. In a running battle a change goes in while no run is
// in hand or while the run waits for the pick at the menu of a turn; else it waits for the run's end
// and goes before the next round. A party list, after a faint or a U-turn, keeps it waiting: the
// game holds the list's own memory, and after a U-turn the turn goes on. The last choice counts.
// None goes in while the game catches up to a turn, and none once the battle is over, where the
// choice is kept for the next one. "As the battle gives it" is the background of the battle's
// format and ID. The picture walk (live-pictures.ts) poses its places by the same rule, and its way
// back goes in after the battle's last message too, before the last turn plays.
import type { BackgroundName } from '../../gen5/background.ts'
import type { Gen5Replay } from '../../gen5/backend/replay.ts'
import { menuOf } from '../../gen5/live-round.ts'
import { POSE_FRAMES } from '../../gen5/scenery.ts'
import { hasEnded, type LiveBattle } from '../../live/battle.ts'
import type { Running } from './live-progress.ts'
import type { SceneryOption } from './scenery-option.ts'

/** When a choice made now counts: with the battle's start; once Black 2 stands in the battle, as it
 * starts or catches up; at once; once the turn in play ended; once the pick at the open party list
 * is made; or in the next battle alone. */
export type SceneryTime =
  'at-start' | 'once-started' | 'now' | 'after-turn' | 'after-pick' | 'next-battle'

/** Where the picture walk stands: not running, pressed and not begun, under the cover on its way
 * to the first place, taking pictures, or bringing the battle's scenery back. */
export type SceneryWalk = 'off' | 'asked' | 'covering' | 'on' | 'returning'

/** What the page offers of the scenery in live play. */
export interface SceneryControl {
  /** The player's choice, or undefined for "As the battle gives it". */
  choice: () => BackgroundName | undefined
  /** Keeps the choice for this battle and the next ones. */
  choose: (name: BackgroundName | undefined) => void
  takes: () => SceneryTime
  /** The picture walk, where the page keeps pictures of the places. */
  pictures?: { start: () => void; stop: () => void; walk: () => SceneryWalk }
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
 * or undefined with the client idle. Under the picture walk's cover it goes without a fade
 * (`quick`), and a place holds a pose for so many frames. */
export interface SceneryDue {
  readonly background: string
  readonly open: Running | undefined
  readonly quick?: boolean
  readonly pose?: number
}

export const isOver = ({ stopped, ended, battle }: SceneryStanding): boolean =>
  stopped !== undefined || ended || hasEnded(battle.battle.log)

/** Whether the run's request opens a party list. */
export const asksParty = ({ request }: Running): boolean =>
  request !== undefined && menuOf(request) !== 'turn'

/** Whether a change may go in: no run is in hand, or the run waits at the menu of a turn. */
export const isFree = ({ running, going, atPick }: SceneryStanding): boolean =>
  going === undefined && (running === undefined || (atPick(running) && !asksParty(running)))

/** Whether `running` plays a turn's blocks and has not come to its menu. */
const playsTurn = (running: Running, now: SceneryStanding): boolean =>
  running.kind === 'round' && Boolean(running.blocks?.length) && !now.atPick(running)

/** When a choice made while the play stands at `now` counts. */
export function timeOf(now: SceneryStanding): SceneryTime {
  if (isOver(now)) return 'next-battle'
  const { begun, running, going } = now
  if (!begun) return 'at-start'
  // The entry has read the stored choice, so one made now comes under the first menu.
  if (going !== undefined || running?.kind === 'entry') return 'once-started'
  if (running === undefined) return 'now'
  if (playsTurn(running, now)) return 'after-turn'
  return asksParty(running) ? 'after-pick' : 'now'
}

export class LiveScenery {
  /** The background that the battle shows, or that a queued run brings. */
  stands: string | undefined
  /** The last change posed its scenery. The game draws one frame more without the Pokémon after a
   * pose, so the battle's scenery still has to come with none. */
  private posed = false
  /** The background of the battle's format and ID. */
  private own: string | undefined
  /** This battle's choice, from its entry on. */
  private held: { readonly name: BackgroundName | undefined } | undefined
  private readonly option: SceneryOption

  constructor(option: SceneryOption) {
    this.option = option
  }

  choice(): BackgroundName | undefined {
    return this.held === undefined ? this.option.read() : this.held.name
  }

  choose(name: BackgroundName | undefined): void {
    this.option.set(name)
    if (this.held !== undefined) this.held = { name }
  }

  /** The replay that the entry is planned on: `replay` with the chosen background. */
  entry(replay: Gen5Replay): Gen5Replay {
    this.own = replay.background
    const name = this.option.read()
    this.held = { name }
    this.stands = name ?? replay.background
    return { ...replay, background: this.stands }
  }

  /** The change to queue now, which counts as standing from here on; undefined while the choice
   * stands already or has to wait. */
  take(now: SceneryStanding): SceneryDue | undefined {
    return isOver(now) ? undefined : this.change(now)
  }

  /** The way back from the picture walk, also once the battle is over. */
  back(now: SceneryStanding): SceneryDue | undefined {
    const due = this.change(now)
    return due && { ...due, quick: true }
  }

  /** The place `name` of the picture walk, which also goes in where it stands already. */
  pose(name: BackgroundName, { running }: SceneryStanding): SceneryDue {
    this.stands = name
    this.posed = true
    return { background: name, open: running, quick: true, pose: POSE_FRAMES }
  }

  /** What the battle is to show: the choice, or its own background. */
  private get wanted(): string | undefined {
    return this.choice() ?? this.own
  }

  /** Whether the battle shows it, or a queued run brings it, and no pose was the last to stand. */
  get settled(): boolean {
    return this.wanted === undefined || (this.wanted === this.stands && !this.posed)
  }

  private change(now: SceneryStanding): SceneryDue | undefined {
    const { wanted } = this
    if (!isFree(now) || this.settled || wanted === undefined) return undefined
    this.stands = wanted
    this.posed = false
    return { background: wanted, open: now.running }
  }
}
