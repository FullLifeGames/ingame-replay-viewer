// The replay choice of the two Emerald pages (#52): a test replay, a replay by link or ID, or a
// saved replay file (#56), loaded by replay-source.ts and turned into its stream and the summary of
// what the game does not show. The page lists the summary and Start plays the same stream, so both
// pages show the same counts. The picked replay stays loaded, so the page can see it from the other
// player's side without a second fetch (#215).
import { turnsOf } from '../gen3/jump'
import { readReplay, type Replay } from '../script/replay'
import type { Player, Preview, Sheets, Side } from '../script/types'
import { replayLabel } from './label'
import {
  exampleSource,
  fileSource,
  linkSource,
  type ReplayPlace,
  type SavedFile,
  step,
} from './replay-source'
import type { TestReplay } from './replays'
import { notShownCounts, type NotShownCount, type NotShownRow } from './not-shown-list'
import type { Ratings } from './sides'
import { notShown, type ReplayStream, streamOfLoaded } from './stream'

/** The Start refusals of both pages. */
export const PICK_DUMP = 'Pick your US Emerald dump first, then press Start.'
export const PICK_REPLAY = 'Pick a replay first, then press Start.'

// The source's types and errors stay part of this module's face (flip.ts, visitor.ts and more).
export {
  ExampleLoadError,
  failed,
  FileSizeError,
  LARGEST_FILE,
  LARGEST_FILE_MB,
  type ReplayPlace,
  type ReplaySource,
  type SavedFile,
  SessionError,
  step,
} from './replay-source'

export interface ReplaySummary {
  readonly id: string
  /** The replay label the status lines name it by, as the example select does (#90). */
  readonly label: string
  readonly streamBytes: number
  readonly instructions: number
  /** What the game does not show, by line. */
  readonly rows: readonly NotShownRow[]
  readonly counts: readonly NotShownCount[]
  /** The player on the near side. */
  readonly near: Player
  /** The last turn of the battle (#217), 0 for one that ends before its first. */
  readonly lastTurn: number
  /** The turn of the link the replay came by (#217), which may lie past the end. */
  readonly turn?: number
  /** The players by side, from the battle log, for the panel (#58). */
  readonly players: Readonly<Record<Side, string>>
  /** The ratings by side (#216), for the panel; absent for a replay without any. */
  readonly ratings?: Ratings
  /** Both teams of Team Preview, for the team list (#87); absent for a log without it. */
  readonly preview?: Preview
  /** The sets of open team sheets, for the team list (#168); absent for a log without them. */
  readonly sheets?: Sheets
}

/**
 * A picked replay: the stream Start plays, the summary the page lists, where it came from, so a
 * run's failure reports the pick's place (S5-11), and the replay itself for the other side.
 */
export interface Chosen {
  readonly bytes: Uint8Array
  readonly summary: ReplaySummary
  readonly place: ReplayPlace
  readonly loaded: Replay
}

/**
 * The newest pick of one kind; an older pick that settles later counts for nothing. With
 * `keepEarlier`, a pick that fails hands the next Start the last pick that settled while it was
 * the newest (the one the page shows), or `undefined`.
 */
export function newest<T>(keepEarlier: boolean) {
  let current: Promise<T | undefined> | undefined
  let shown: Promise<T | undefined> | undefined
  return {
    get: () => current,
    pick: async (work: Promise<T>): Promise<T | undefined> => {
      const held = keepEarlier ? work.catch(() => shown) : work
      current = held
      try {
        const value = await work
        if (current !== held) return undefined
        shown = held
        return value
      } catch (error) {
        if (current === held) throw error
        return undefined
      }
    },
  }
}

function chosenOf(
  { replay, near, stream, players, ratings, preview, sheets }: ReplayStream,
  place: ReplayPlace,
): Chosen {
  const rows = notShown(replay, stream)
  const summary: ReplaySummary = {
    id: replay.id,
    label: replayLabel(replay.id, replay),
    streamBytes: stream.bytes.length,
    instructions: stream.instructions.length,
    rows,
    counts: notShownCounts(rows),
    near,
    lastTurn: turnsOf(stream.bytes),
    players,
    ...(ratings === undefined ? {} : { ratings }),
    ...(preview === undefined ? {} : { preview }),
    ...(sheets === undefined ? {} : { sheets }),
  }
  return { bytes: stream.bytes, summary, place, loaded: replay }
}

const choose = (json: unknown, place: ReplayPlace, near?: Player): Chosen =>
  chosenOf(streamOfLoaded(readReplay(json), near), place)
const chooseReplay = (replay: Replay, place: ReplayPlace, near?: Player): Chosen =>
  chosenOf(streamOfLoaded(replay, near), place)

const STREAM_STEP = 'Could not turn the replay into a stream'

async function chooseTestReplay(replay: TestReplay): Promise<Chosen> {
  const { json, place } = await exampleSource(replay)
  return step(STREAM_STEP, () => choose(json, place), place)
}

async function chooseShowdownReplay(
  fetchJson: (url: string) => Promise<unknown>,
  input: string,
): Promise<Chosen> {
  const { json, place, near, turn } = await linkSource(fetchJson, input)
  const chosen = await step(STREAM_STEP, () => choose(json, place, near), place)
  return turn === undefined ? chosen : { ...chosen, summary: { ...chosen.summary, turn } }
}

async function chooseFile(file: SavedFile): Promise<Chosen> {
  const { json, place } = await fileSource(file)
  return step(STREAM_STEP, () => chooseReplay(json, place), place)
}

/**
 * The picks of a page. A pick resolves to `undefined` when a newer pick replaced it; one that
 * fails leaves the replay picked before it, which the page still shows and Start still plays.
 */
export function createReplayChoice(fetchJson: (url: string) => Promise<unknown>) {
  const replays = newest<Chosen>(true)
  const summaryOf = async (pick: Promise<Chosen | undefined>) => (await pick)?.summary
  /** Counts the picks and the changes of side, so a change asked before one of them drops. */
  let asked = 0
  /** The newest pick while it is on its way; one that failed is over too. */
  let coming: Promise<Chosen> | undefined
  const picking = (): boolean => coming !== undefined
  const take = (pick: Promise<Chosen>): Promise<ReplaySummary | undefined> => {
    asked += 1
    coming = pick
    const over = (): void => {
      if (coming === pick) coming = undefined
    }
    // Before the caller's own steps, so they find the pick over.
    void pick.then(over, over)
    return summaryOf(replays.pick(pick))
  }
  const seeFrom = async (near: Player): Promise<ReplaySummary | undefined> => {
    if (picking()) return undefined
    const mine = ++asked
    const chosen = await replays.get()
    if (chosen === undefined || mine !== asked) return undefined
    const { loaded, place } = chosen
    const turned = step(STREAM_STEP, () => chooseReplay(loaded, place, near), place)
    return summaryOf(replays.pick(turned))
  }
  return {
    pickTestReplay: (replay: TestReplay): Promise<ReplaySummary | undefined> =>
      take(chooseTestReplay(replay)),
    /** A replay ID or a link to replay.pokemonshowdown.com. */
    loadReplay: (input: string): Promise<ReplaySummary | undefined> =>
      take(chooseShowdownReplay(fetchJson, input)),
    /** A saved replay file: Showdown's download, a saved replay page, a battle log or JSON. */
    loadFile: (file: SavedFile): Promise<ReplaySummary | undefined> => take(chooseFile(file)),
    /**
     * The newest pick with the player `near` on the near side; nothing without a pick, and nothing
     * while a pick is on its way (#215).
     */
    seeFrom,
    /** Whether a pick is on its way, so that a change of side changes nothing. */
    picking,
    /** The newest pick that did not fail, for Start; it never rejects. */
    chosen: async (): Promise<Chosen | undefined> => replays.get(),
  }
}

export type ReplayChoice = ReturnType<typeof createReplayChoice>
