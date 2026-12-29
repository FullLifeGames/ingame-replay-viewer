// The words of the pages' "Not shown in the game" list, game-neutral: the table of words for each
// reason and kind, a row of a dropped line or a fallback, the counts by what happened, the heading
// and each row in parts. The Gen 3 pages and
// the Gen 5 page import them from here, so the Gen 5 page's bundle holds no Gen 3 backend (#111,
// lane plan D10). Each backend's pages build their own rows: src/web/gen3-rows.ts and src/web/gen5/not-shown.ts.
import type { Fallback } from '../gen3/fallbacks'
import type { Gen5Fallback } from '../gen5/backend/fallbacks'
import { lineNumber } from '../script/lines'
import type { DropReason, DroppedLine } from '../script/types'
import { plainText } from './markup'

/** Every fallback kind of both game backends. */
export type FallbackKind = Fallback['kind'] | Gen5Fallback['kind']

/**
 * The words a visitor reads for each dropped line's reason and each fallback's kind (#133), in two
 * columns so that a reason and a kind of one name never meet. The counts group rows by them, so
 * each entry is distinct; the row's head holds its one number and its one colon, so no entry holds
 * a digit or a colon. Each entry holds for every row of its reason or kind, and a visitor reads it
 * before the row's detail. A new reason or kind fails `tsc -b` here until it has words.
 */
export const NOT_SHOWN_WORDS = {
  dropped: {
    spacer: 'a line with nothing to show',
    timestamp: 'a time stamp',
    chat: 'chat, or someone joining or leaving',
    rejoin: 'a player line after the start, which Showdown writes as someone rejoins or leaves',
    timer: 'the battle timer',
    rule: 'a rule of the format',
    metadata: "the battle's format and settings",
    upkeep: "the server's end-of-turn mark",
    room: 'a message to the battle room',
    hint: 'a hint for the players',
    debug: 'a line for debugging',
    state: 'a state the game shows later or not at all',
    preview: 'Team Preview',
    format: 'a line the format writes for its own client',
    unknown: 'a line the viewer does not know',
    unsupported: 'a line the viewer cannot show yet',
  } satisfies Record<DropReason, string>,
  fallback: {
    form: 'a form the game lacks',
    move: 'a move or look the game lacks',
    ability: 'an ability the game lacks',
    item: 'an item the game lacks',
    character: "a character the game's font lacks",
    phrase: 'a message the game lacks',
    mechanic: 'an effect the viewer cannot pass to the game',
    moves: 'a move past the four a Pokémon holds',
    game: "a lead's ability the log leaves out",
    set: 'a Pokémon whose moves, item and ability the log never shows',
    team: 'team members the log does not show',
    name: 'a name the game cuts short',
    unplayed: 'an event the game does not play yet',
    line: 'a line the game neither prints nor plays',
    plain: "a drag's own look",
    avatar: 'an avatar with no match in the game',
    disguise: 'a disguise the game does not show',
  } satisfies Record<FallbackKind, string>,
} as const

const COLUMNS = { dropped: 'dropped reason', fallback: 'fallback kind' } as const

/** The words of `key` in `column`; a reason or kind that reached a row past the type fails here
 * by name. */
function wordsOf(column: keyof typeof COLUMNS, key: string): string {
  const words: Readonly<Partial<Record<string, string>>> = NOT_SHOWN_WORDS[column]
  const found = Object.hasOwn(words, key) ? words[key] : undefined
  if (found === undefined) throw new Error(`no words for the ${COLUMNS[column]} "${key}"`)
  return found
}

/** One row of the page's "Not shown in the game" list. */
export interface NotShownRow {
  /** 1-based, as an editor counts the battle log's lines. */
  readonly line: number
  /** The words of the dropped line's reason or of the fallback's kind (`NOT_SHOWN_WORDS`). */
  readonly what: string
  /** The battle log line. */
  readonly text: string
  /** What the battle script left unread, or what the fallback replaced. */
  readonly detail?: string
  /** Whether the game shows a stand-in for the content (a fallback that `showsInPlace`). */
  readonly standIn: boolean
}

export interface NotShownCount {
  readonly what: string
  readonly count: number
}

/** A backend's fallback as the list reads it: its 0-based log line, its kind and its detail. */
export interface ListedFallback {
  readonly line: number
  readonly kind: FallbackKind
  readonly detail: string
}

const withDetail = (detail: string | undefined) => (detail === undefined ? {} : { detail })

/** The row of a line the battle script dropped. */
export const droppedRow = ({ line, reason, text, detail }: DroppedLine): NotShownRow => ({
  line: lineNumber(line),
  what: wordsOf('dropped', reason),
  text,
  ...withDetail(detail),
  standIn: false,
})

/** The row of `fallback`; `text` is its log line, undefined past the battle log's end. */
export function fallbackRow(
  fallback: ListedFallback,
  text: string | undefined,
  standIn: boolean,
): NotShownRow {
  const line = lineNumber(fallback.line)
  if (text === undefined) {
    throw new Error(`a fallback points at line ${String(line)}, past the battle log's end`)
  }
  return { line, what: wordsOf('fallback', fallback.kind), text, detail: fallback.detail, standIn }
}

/** The rows in line order; a line's dropped row comes before its fallbacks. */
export const inLineOrder = (
  dropped: readonly NotShownRow[],
  fallbacks: readonly NotShownRow[],
): NotShownRow[] => [...dropped, ...fallbacks].sort((a, b) => a.line - b.line)

/** The rows per `what`, the largest count first, equal counts by name. */
export function notShownCounts(rows: readonly NotShownRow[]): NotShownCount[] {
  const counts = new Map<string, number>()
  for (const { what } of rows) {
    counts.set(what, (counts.get(what) ?? 0) + 1)
  }
  return [...counts]
    .map(([what, count]) => ({ what, count }))
    .sort((a, b) => b.count - a.count || a.what.localeCompare(b.what))
}

export const notShownHeading = (rows: number): string => `Not shown in the game (${String(rows)})`

export const countText = ({ what, count }: NotShownCount): string => `${what} (${String(count)})`

/** A "Not shown" row in three parts; the page keeps `kind` on one line (#90). */
export interface RowParts {
  readonly head: string
  /** The log line's first field, such as "|-fieldstart", or '' for a line without one. */
  readonly kind: string
  readonly rest: string
}

/**
 * The longest first field a row keeps on one line, as long as the protocol's longest. A longer
 * one, which only someone else's replay holds, wraps with the rest: 24 wide glyphs pass a 390 px
 * phone's width (#90).
 */
const LONGEST_KIND = 20

/**
 * One row of the list in parts: its 1-based line and what happened, then the log line's first
 * field, then the rest of the log line and any detail, the log line and the detail without
 * Showdown's markup (#31). A first field longer than any of the protocol stays in the rest.
 */
export function rowParts({ line, what, text, detail, standIn }: NotShownRow): RowParts {
  const shown = standIn ? `${what}, a stand-in shows` : what
  const logLine = plainText(text)
  const field = /^\|[^|]*/.exec(logLine)?.[0] ?? ''
  const kind = field.length <= LONGEST_KIND ? field : ''
  const tail = detail === undefined ? '' : `; ${plainText(detail)}`
  return {
    head: `Line ${String(line)}, ${shown}${text === '' ? '' : ': '}`,
    kind,
    rest: `${logLine.slice(kind.length)}${tail}`,
  }
}

/**
 * One row of the list as one text: its parts joined. Besides the specs,
 * scripts/gen5-shot-replay.ts reads it through Vite's module runner, which knip does not follow:
 * it gives the Node replay's rows that the Gen 5 page's rows must equal.
 */
export function rowText(row: NotShownRow): string {
  const { head, kind, rest } = rowParts(row)
  return `${head}${kind}${rest}`
}

/** The words of the reasons whose lines leave nothing out of the battle: empty lines, time stamps,
 * the server's end-of-turn marks (#204), the format with its settings and rules, and Team Preview
 * (#270). */
const LEAVES_NOTHING_OUT: ReadonlySet<string> = new Set([
  NOT_SHOWN_WORDS.dropped.spacer,
  NOT_SHOWN_WORDS.dropped.timestamp,
  NOT_SHOWN_WORDS.dropped.upkeep,
  NOT_SHOWN_WORDS.dropped.rule,
  NOT_SHOWN_WORDS.dropped.metadata,
  NOT_SHOWN_WORDS.dropped.format,
  NOT_SHOWN_WORDS.dropped.preview,
])

/** Whether `row` has one of those reasons. Every page with the list keeps these rows apart from
 * the rest, in a closed part under it (#204, #229); no row is dropped. */
export const leavesNothingOut = ({ what }: NotShownRow): boolean => LEAVES_NOTHING_OUT.has(what)

/** The summary of the closed part that holds those rows. */
export const apartSummary = (rows: number): string =>
  `${String(rows)} more log ${rows === 1 ? 'line leaves' : 'lines leave'} nothing out of the ` +
  "battle: empty lines, time stamps, the server's end-of-turn marks, the format and its rules, " +
  'and Team Preview'
