// The replay picked on the Gen 5 page and the side it is watched from (#220): the kept side, or a
// link's `?p2` for that replay alone. A pick and the button
// "Watch from the other side" each build the replay for the panel and the "Not shown" list beside
// the game; of two builds the newer one wins. The pick of the dump locks the choice, since the
// entry writes the near side into the game; a start that fails unlocks it. The build files, the
// kept side and the page come in as parameters.
import type { ReplayNumbers } from '../../gen5/backend/replay.ts'
import type { Player } from '../../script/types.ts'
import { otherPlayer } from '../sides.ts'
import type { NearChoice } from './near-choice.ts'
import { type LoadedReplay, loadReplay } from './replay-load.ts'
import type { ReplayChoice } from './replay-player.ts'
import { loadFailedLine, WAITING } from './replay-words.ts'

export interface Picked {
  choice: ReplayChoice
  near: Player
  loaded: LoadedReplay
}

export interface PickDeps {
  buildFiles: () => Promise<{ numbers: ReplayNumbers } | { problem: string }>
  near: NearChoice
  say: (text: string) => void
  /** Writes the pick beside the game; undefined takes it away. */
  show: (picked: Picked | undefined) => void
  /** Turns the button on or off. */
  flippable: (on: boolean) => void
  /** True while a build is on its way, so the page marks the replay shown as the one before. */
  busy: (on: boolean) => void
}

export interface ReplayPick {
  /** The visitor's choice, undefined for no replay; true when it shows. */
  pick: (choice: ReplayChoice | undefined) => Promise<boolean>
  flip: () => Promise<unknown>
  /** The choice in hand, which the game plays. */
  choice: () => ReplayChoice | undefined
  /** The game is about to start: the button and `flip` stop. */
  lock: () => void
  unlock: () => void
  /** The player on the near side. */
  near: () => Player
}

class Pick implements ReplayPick {
  private held: ReplayChoice | undefined
  private locked = false
  private failed = false
  private builds = 0
  private latest = Promise.resolve(false)
  private readonly deps: PickDeps

  constructor(deps: PickDeps) {
    this.deps = deps
  }

  near = () => this.held?.near ?? this.deps.near.read()

  choice = () => this.held

  pick = (choice: ReplayChoice | undefined) => {
    this.held = choice
    return this.rebuild()
  }

  /** A press is the visitor's own choice of side: kept, and it ends a link's side. */
  flip = () => {
    if (this.locked || this.held === undefined) return Promise.resolve()
    this.deps.near.set(otherPlayer(this.near()))
    const { id, label, load, turn } = this.held
    this.held = { id, label, load, ...(turn === undefined ? {} : { turn }) }
    return this.rebuild()
  }

  lock = () => {
    this.locked = true
    this.button()
  }

  unlock = () => {
    this.locked = false
    this.button(this.failed)
  }

  private button(failed = false): void {
    this.deps.flippable(!this.locked && !failed && this.held !== undefined)
  }

  private rebuild(): Promise<boolean> {
    this.latest = this.build()
    return this.latest
  }

  /** True when the choice in hand is the one that shows; an overtaken build answers as the
   * newest one does. */
  private async build(): Promise<boolean> {
    const build = ++this.builds
    const choice = this.held
    const near = this.near()
    this.button()
    if (choice === undefined) {
      this.deps.busy(false)
      this.settle(undefined)
      return false
    }
    this.deps.busy(true)
    const built = await this.load(choice, near)
    if (build !== this.builds) return this.latest
    this.deps.busy(false)
    if ('problem' in built) {
      this.failed = true
      this.button(true)
      this.deps.show(undefined)
      this.deps.say(built.problem)
      return false
    }
    this.settle({ choice, near, loaded: built })
    return true
  }

  /** Shows `picked`, and takes the sentence of an earlier failure off the status line. */
  private settle(picked: Picked | undefined): void {
    if (this.failed && !this.locked) this.deps.say(WAITING)
    this.failed = false
    this.deps.show(picked)
  }

  private async load(
    choice: ReplayChoice,
    near: Player,
  ): Promise<LoadedReplay | { problem: string }> {
    try {
      const files = await this.deps.buildFiles()
      if ('problem' in files) return files
      return loadReplay(await choice.load(), files.numbers, near)
    } catch (error) {
      return { problem: loadFailedLine(choice.label, (error as Error).message) }
    }
  }
}

/** The page's picked replay. */
export function replayPick(deps: PickDeps): ReplayPick {
  return new Pick(deps)
}
