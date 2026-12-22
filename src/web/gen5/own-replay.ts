// A replay of the visitor's own on the Gen 5 page (#220): the field "Replay link or ID" and its
// button Load. replay-source.ts fetches it, a generation that Black 2 does not play is refused
// here, before any dump, and the rest goes to the page's pick (replay-pick.ts) like a test replay.
// The newest of the visitor's choices wins: a link that a pick or a newer link overtook counts for
// nothing. A page part, so fetch, the status line and the pick come in as parameters.
import { PLAYED_GENS } from '../../gen5/backend/replay.ts'
import { replayLabel } from '../label.ts'
import { linkFailureLine, LINK_WORDS } from '../replay-lines.ts'
import { messageOf } from '../message.ts'
import { linkSource, SessionError, type Sourced } from '../replay-source.ts'
import { ReplayError } from '../../script/replay.ts'
import { replayOfJson } from './replay-load.ts'
import type { ReplayChoice } from './replay-player.ts'
import {
  generationLine,
  loadedLine,
  LOADING_LINK,
  loadFailedLine,
  WAITING,
} from './replay-words.ts'

export interface OwnDeps {
  fetchJson: (url: string) => Promise<unknown>
  say: (text: string) => void
  /** Makes `choice` the page's replay; true when it shows. */
  pick: (choice: ReplayChoice) => Promise<boolean>
  /** The page holds a replay of the visitor's own now, so the picker names none. */
  taken: () => void
}

export interface OwnReplay {
  /** The press of Load on a link or an ID. */
  link: (input: string) => Promise<void>
  /** The visitor chose something else, or the game starts: the load in hand counts for nothing. */
  drop: () => void
  /** Resolves once the load in hand is over. */
  settled: () => Promise<void>
}

/** A link's side is its own only with `?p2`; without it the kept choice holds (#220). */
function choiceOf({ json, near }: Sourced, id: string, label: string): ReplayChoice {
  const choice = { id, label, load: () => Promise.resolve(json) }
  return near === 'p2' ? { ...choice, near } : choice
}

/** The line for a load that failed, in the words of the Emerald page where it has them. */
function failureLine(error: unknown, replay: string): string {
  const cause = error instanceof SessionError ? error.cause : error
  if (cause instanceof ReplayError) return LINK_WORDS.linkReplay
  return linkFailureLine(cause) ?? loadFailedLine(replay, messageOf(cause))
}

class Own implements OwnReplay {
  private asked = 0
  private said = false
  private pending = Promise.resolve()
  private readonly deps: OwnDeps

  constructor(deps: OwnDeps) {
    this.deps = deps
  }

  link = (input: string) =>
    this.take(LOADING_LINK, input.trim(), () => linkSource(this.deps.fetchJson, input))

  drop = () => {
    this.asked += 1
    if (this.said) this.deps.say(WAITING)
    this.said = false
  }

  settled = () => this.pending

  private say(text: string): void {
    this.said = true
    this.deps.say(text)
  }

  private take(loading: string, name: string, source: () => Promise<Sourced>): Promise<void> {
    const mine = ++this.asked
    this.say(loading)
    this.pending = this.load(mine, name, source)
    return this.pending
  }

  private async load(mine: number, name: string, source: () => Promise<Sourced>): Promise<void> {
    try {
      const sourced = await source()
      if (mine !== this.asked) return
      await this.show(mine, sourced)
    } catch (error) {
      if (mine === this.asked) this.say(failureLine(error, name))
    }
  }

  private async show(mine: number, sourced: Sourced): Promise<void> {
    const { replay, gen } = replayOfJson(sourced.json)
    if (!PLAYED_GENS.includes(gen)) {
      this.say(generationLine(gen))
      return
    }
    const label = replayLabel(replay.id, replay)
    this.deps.taken()
    const shown = await this.deps.pick(choiceOf(sourced, replay.id, label))
    // A replay that did not build has its line from the pick already.
    if (shown && mine === this.asked) this.say(loadedLine(label, sourced.turn))
  }
}

/** The page's loader of the visitor's own replays. */
export function ownReplay(deps: OwnDeps): OwnReplay {
  return new Own(deps)
}
