// Where a replay comes from, on the Emerald pages and on the Gen 5 page (#220): a test replay, a
// link or ID on Showdown, or a saved replay file (#56). Each gives the replay's JSON and the name a
// report uses for it; what a page builds from the JSON is the page's own. A step that fails becomes
// a `SessionError` that names the step and keeps the module's own words (#59).
import type { Replay } from '../script/replay.ts'
import { readSavedFile, type SavedKind } from '../script/saved-replay.ts'
import type { Player } from '../script/types.ts'
import { messageOf } from './message.ts'
import { replayLink } from './replay-input.ts'
import type { TestReplay } from './replays.ts'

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

/** A loaded replay: its JSON and its place, and for a link its side and turn. */
export interface Sourced {
  readonly json: unknown
  readonly place: ReplayPlace
  /** The player on the near side that a link asks for: player 2 for `?p2`. */
  readonly near?: Player
  /** The turn of a link with `?turn=` (#217). */
  readonly turn?: number
}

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

export async function exampleSource(replay: TestReplay): Promise<Sourced> {
  const place: ReplayPlace = { source: 'example', replay: replay.id }
  const load = `Could not load the example replay ${replay.id}`
  return { json: await step(load, () => loadExample(replay), place), place }
}

/** A replay ID or a link to replay.pokemonshowdown.com, fetched with `fetchJson`. */
export async function linkSource(
  fetchJson: (url: string) => Promise<unknown>,
  input: string,
): Promise<Sourced> {
  const place: ReplayPlace = { source: 'link', replay: input.trim() }
  const link = await step('Could not read the replay link', () => replayLink(input), place)
  const json = await step('Could not fetch the replay', () => fetchJson(link.url), place)
  const { near, turn } = link
  return { json, place, near, ...(turn === undefined ? {} : { turn }) }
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

/** A picked file whose bytes the page could not read: a folder, or a file gone since the pick. */
export class FileReadError extends Error {
  override name = 'FileReadError'
}

/** Reads from a picked file; a read that fails is a `FileReadError`, with the browser's words. */
export async function readPicked<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch (error) {
    throw new FileReadError(messageOf(error), { cause: error })
  }
}

async function readFile(file: SavedFile): Promise<string> {
  if (file.size > LARGEST_FILE) throw new FileSizeError(file.name, file.size)
  return readPicked(() => file.text())
}

/** A saved replay file; its JSON is the replay the reader made of it. */
export async function fileSource(file: SavedFile): Promise<Sourced & { readonly json: Replay }> {
  const read = `Could not read the replay file ${file.name}`
  const text = await step(read, () => readFile(file), { source: 'file', replay: NO_KIND })
  const saved = readSavedFile(text, file.name)
  const place: ReplayPlace = {
    source: 'file',
    replay: saved.kind === undefined ? NO_KIND : KIND_NAMES[saved.kind],
  }
  return { json: await step(read, saved.replay, place), place }
}
