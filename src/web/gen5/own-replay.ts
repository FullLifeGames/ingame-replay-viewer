// A replay of the visitor's own on the Gen 5 page (#220): the field "Replay link or ID" with its
// button Load, and a saved file, picked or dropped. replay-source.ts reads it, a generation that
// Black 2 does not play is refused here, before any dump, and the rest goes to the page's pick
// (replay-pick.ts) like a test replay.
// The newest of the visitor's choices wins: a load that a pick or a newer load overtook counts for
// nothing. A page part, so fetch, the status line and the pick come in as parameters.
import { PLAYED_GENS } from '../../gen5/backend/replay.ts'
import { fillLine } from '../fill-line.ts'
import { replayLabel } from '../label.ts'
import { messageOf } from '../message.ts'
import { FILE_WORDS, fileTooLargeValues, linkFailureLine, LINK_WORDS } from '../replay-lines.ts'
import {
  FileReadError,
  FileSizeError,
  fileSource,
  linkSource,
  SessionError,
} from '../replay-source.ts'
import type { Sourced } from '../replay-source.ts'
import { ReplayError } from '../../script/replay.ts'
import { replayOfJson } from './replay-load.ts'
import type { ReplayChoice } from './replay-player.ts'
import {
  generationLine,
  loadedLine,
  LOADING_FILE,
  LOADING_LINK,
  loadFailedLine,
  WAITING,
} from './replay-words.ts'
import { isBinary, NOT_A_REPLAY, NotAReplayError, type PickedFile } from './wrong-file.ts'

export interface OwnDeps {
  fetchJson: (url: string) => Promise<unknown>
  say: (text: string) => void
  /** Makes `choice` the page's replay; true when it shows. */
  pick: (choice: ReplayChoice) => Promise<boolean>
  /** The page holds a replay of the visitor's own now, so the picker names none. */
  taken: () => void
  /** True while a load is on its way, so the page marks the replay shown as the one before. */
  busy: (on: boolean) => void
  /** True in a run that takes another replay (#242): the run's own line follows a pick, and none
   * waits for a dump. */
  running: () => boolean
}

export interface OwnReplay {
  /** The press of Load on a link or an ID. */
  link: (input: string) => Promise<void>
  /** A saved replay file, picked or dropped. */
  file: (file: PickedFile) => Promise<void>
  /** The visitor chose something else, or the game starts: the load in hand counts for nothing. */
  drop: () => void
  /** Resolves once the visitor's choice needs no more waiting: false when the load in hand
   * failed, was refused or did not build. A load that a pick replaced is not waited for. */
  settled: () => Promise<boolean>
}

/** A link's side is its own only with `?p2`; without it the kept choice holds (#220). */
function choiceOf({ json, near, turn }: Sourced, id: string, label: string): ReplayChoice {
  const load = () => Promise.resolve(json)
  const choice = { id, label, load, ...(turn === undefined ? {} : { turn }) }
  return near === 'p2' ? { ...choice, near } : choice
}

/** One choice of the visitor's own: what a failure calls it, and how to read it. */
interface Asked {
  loading: string
  name: string
  /** The line for a source that holds no replay. */
  unreadable: string
  source: () => Promise<Sourced>
}

/** The line for a load that failed, in the words of the Emerald page where it has them. */
function failureLine(error: unknown, { name, unreadable }: Asked): string {
  const cause = error instanceof SessionError ? error.cause : error
  if (cause instanceof NotAReplayError) return NOT_A_REPLAY
  if (cause instanceof ReplayError) return unreadable
  if (cause instanceof FileReadError) return FILE_WORDS.fileUnread
  if (cause instanceof FileSizeError) {
    return fillLine(FILE_WORDS.fileTooLarge, fileTooLargeValues(cause))
  }
  return linkFailureLine(cause) ?? loadFailedLine(name, messageOf(cause))
}

/** A game file is told apart before its size is, so no line names it. */
async function savedSource(file: PickedFile): Promise<Sourced> {
  if (await isBinary(file)) throw new NotAReplayError()
  return fileSource(file)
}

/** What `settled` hands out while a load is on its way, and how to end the wait. */
interface Waiting {
  promise: Promise<boolean>
  end: (loaded: boolean) => void
}

function waiting(): Waiting {
  let end: Waiting['end'] = () => undefined
  const promise = new Promise<boolean>((resolve) => {
    end = resolve
  })
  return { promise, end }
}

class Own implements OwnReplay {
  private asked = 0
  private said = false
  /** One wait for all the loads that replace each other, until the newest is over. */
  private pending: Waiting | undefined
  private readonly deps: OwnDeps

  constructor(deps: OwnDeps) {
    this.deps = deps
  }

  link = (input: string) =>
    this.take({
      loading: LOADING_LINK,
      name: input.trim(),
      unreadable: LINK_WORDS.linkReplay,
      source: () => linkSource(this.deps.fetchJson, input),
    })

  file = (file: PickedFile) =>
    this.take({
      loading: LOADING_FILE,
      name: 'the replay file',
      unreadable: FILE_WORDS.fileReplay,
      source: () => savedSource(file),
    })

  drop = () => {
    this.asked += 1
    this.end(true)
    if (this.said && !this.deps.running()) this.deps.say(WAITING)
    this.said = false
  }

  settled = () => this.pending?.promise ?? Promise.resolve(true)

  private say(text: string): void {
    this.said = true
    this.deps.say(text)
  }

  private take(choice: Asked): Promise<void> {
    const mine = ++this.asked
    this.say(choice.loading)
    this.deps.busy(true)
    this.pending ??= waiting()
    return this.load(mine, choice).then((loaded) => {
      if (mine === this.asked) this.end(loaded)
    })
  }

  private end(loaded: boolean): void {
    this.deps.busy(false)
    this.pending?.end(loaded)
    this.pending = undefined
  }

  /** True when the replay shows. */
  private async load(mine: number, choice: Asked): Promise<boolean> {
    try {
      const sourced = await choice.source()
      return mine === this.asked && (await this.show(mine, sourced))
    } catch (error) {
      if (mine === this.asked) this.say(failureLine(error, choice))
      return false
    }
  }

  private async show(mine: number, sourced: Sourced): Promise<boolean> {
    const { replay, gen, lastTurn } = replayOfJson(sourced.json)
    if (!PLAYED_GENS.includes(gen)) {
      this.say(generationLine(gen))
      return false
    }
    const label = replayLabel(replay.id, replay)
    this.deps.taken()
    const shown = await this.deps.pick(choiceOf(sourced, replay.id, label))
    // A replay that did not build has its line from the pick already, and in a run every one.
    if (shown && mine === this.asked && !this.deps.running())
      this.say(loadedLine(label, sourced.turn, lastTurn))
    return shown
  }
}

/** The page's loader of the visitor's own replays. */
export function ownReplay(deps: OwnDeps): OwnReplay {
  return new Own(deps)
}
