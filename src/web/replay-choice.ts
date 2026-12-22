// The replay choice both pages share (#52): a test replay, a replay by link or ID, or a saved
// replay file (#56) turned into its stream and the summary of what the game does not show. The
// page lists the summary and Start plays the same stream, so both pages show the same counts. Each
// failure becomes a `SessionError` that names the step and keeps the module's own words, which
// the page shows under "Details" below the visitor line (#59). The picked replay stays loaded, so
// the page can see it from the other player's side without a second fetch (#215).
import { turnsOf } from '../gen3/jump'
import { readReplay, type Replay } from '../script/replay'
import { readSavedFile, type SavedKind } from '../script/saved-replay'
import type { Player, Preview, Sheets, Side } from '../script/types'
import { replayLabel } from './label'
import { messageOf } from './message'
import { replayLink } from './replay-input'
import type { TestReplay } from './replays'
import { notShownCounts, type NotShownCount, type NotShownRow } from './not-shown-list'
import type { Ratings } from './sides'
import { notShown, type ReplayStream, streamOfLoaded } from './stream'

/** Where a picked replay came from: the example list, a link or ID, or a saved file. */
export type ReplaySource = 'example' | 'link' | 'file'

/** A pick's source and the text a report names it by: the example's ID, the link as typed, the file's kind. */
export interface ReplayPlace {
  readonly source: ReplaySource
  readonly replay: string
}

/** A step of the flow that failed; `cause` holds the module's own error. */
export class SessionError extends Error {
  override name = 'SessionError'
  /** Where the replay of a failed pick came from; undefined outside a pick. */
  readonly source: ReplaySource | undefined
  /** The replay of a failed pick, as a report names it (`ReplayPlace`). */
  readonly replay: string | undefined

  constructor(message: string, options?: ErrorOptions, place?: ReplayPlace) {
    super(message, options)
    this.source = place?.source
    this.replay = place?.replay
  }
}

/** The Start refusals of both pages. */
export const PICK_DUMP = 'Pick your US Emerald dump first, then press Start.'
export const PICK_REPLAY = 'Pick a replay first, then press Start.'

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

export const failed = (step: string, error: unknown, place?: ReplayPlace): SessionError =>
  new SessionError(`${step}: ${messageOf(error)}`, { cause: error }, place)

/**
 * Runs one step of the flow; its failure becomes "<step>: <the module's message>", with the
 * pick's `place` when it has one.
 */
export async function step<T>(
  name: string,
  work: () => T | Promise<T>,
  place?: ReplayPlace,
): Promise<T> {
  try {
    return await work()
  } catch (error) {
    throw failed(name, error, place)
  }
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

/** The file of an example replay did not arrive, as when a phone drops the network. */
export class ExampleLoadError extends Error {
  override name = 'ExampleLoadError'
}

async function loadExample(replay: TestReplay): Promise<unknown> {
  try {
    return await replay.load()
  } catch (error) {
    throw new ExampleLoadError(messageOf(error), { cause: error })
  }
}

async function chooseTestReplay(replay: TestReplay): Promise<Chosen> {
  const place: ReplayPlace = { source: 'example', replay: replay.id }
  const load = `Could not load the example replay ${replay.id}`
  const json = await step(load, () => loadExample(replay), place)
  return step(STREAM_STEP, () => choose(json, place), place)
}

async function chooseShowdownReplay(
  fetchJson: (url: string) => Promise<unknown>,
  input: string,
): Promise<Chosen> {
  const place: ReplayPlace = { source: 'link', replay: input.trim() }
  const link = await step('Could not read the replay link', () => replayLink(input), place)
  const json = await step('Could not fetch the replay', () => fetchJson(link.url), place)
  const chosen = await step(STREAM_STEP, () => choose(json, place, link.near), place)
  const { turn } = link
  return turn === undefined ? chosen : { ...chosen, summary: { ...chosen.summary, turn } }
}

/** A file the visitor picked, as the page's file input hands it on: `File` has these three. */
export interface SavedFile {
  readonly name: string
  /** In bytes. */
  readonly size: number
  text(): Promise<string>
}

const MB = 1024 * 1024
/** The largest replay file the viewer reads, in MB and in bytes. */
export const LARGEST_FILE_MB = 5
export const LARGEST_FILE = LARGEST_FILE_MB * MB

/** A replay file over `LARGEST_FILE`, refused by its size before the page reads it. */
export class FileSizeError extends Error {
  override name = 'FileSizeError'
  readonly fileName: string
  /** The file's size in bytes. */
  readonly size: number
  /** The size in MB, rounded up to one decimal, so a file just over the bound never reads "5.0". */
  readonly megabytes: string

  constructor(fileName: string, size: number) {
    const megabytes = (Math.ceil((size / MB) * 10) / 10).toFixed(1)
    super(
      `${fileName} holds ${megabytes} MB, and the viewer reads replay files up to ${String(LARGEST_FILE_MB)} MB`,
    )
    this.fileName = fileName
    this.size = size
    this.megabytes = megabytes
  }
}

/** How a report names a saved file: by its kind, never by its name. */
const KIND_NAMES: Readonly<Record<SavedKind, string>> = {
  downloaded: 'a replay saved with "Download replay"',
  page: 'a saved replay page',
  log: 'a battle log',
  json: "a replay's JSON file",
}
const NO_KIND = 'a file of no known kind'

async function readFile(file: SavedFile): Promise<string> {
  if (file.size > LARGEST_FILE) throw new FileSizeError(file.name, file.size)
  return file.text()
}

async function chooseFile(file: SavedFile): Promise<Chosen> {
  const read = `Could not read the replay file ${file.name}`
  const text = await step(read, () => readFile(file), { source: 'file', replay: NO_KIND })
  const saved = readSavedFile(text, file.name)
  const place: ReplayPlace = {
    source: 'file',
    replay: saved.kind === undefined ? NO_KIND : KIND_NAMES[saved.kind],
  }
  const replay = await step(read, saved.replay, place)
  return step(STREAM_STEP, () => chooseReplay(replay, place), place)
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
