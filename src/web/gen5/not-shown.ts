// The Gen 5 page's list of what Black 2 does not show (#111): every dropped line of the battle
// script and every fallback of the Gen 5 backend, by the log line an editor counts from 1, in line
// order, as the Gen 3 page lists its own (src/web/stream.ts). The rows, the heading, the counts and
// the words of each reason and kind (NOT_SHOWN_WORDS, #133) come from the game-neutral
// src/web/not-shown-list.ts, which the Gen 3 pages share (lane plan D10 b). A row says a stand-in
// shows where the Gen 5 backend's rule shows one in place (src/gen5/backend/not-shown.ts, #133).
// No DOM: not-shown-view.ts writes the list.
import { showsInPlace } from '../../gen5/backend/not-shown.ts'
import type { Gen5Replay } from '../../gen5/backend/replay.ts'
import {
  apartSummary,
  countText,
  droppedRow,
  fallbackRow,
  holdsNothing,
  inLineOrder,
  notShownCounts,
  notShownHeading,
  type NotShownRow,
  rowParts,
  type RowParts,
} from '../not-shown-list.ts'

/** The rows that hold nothing to show (empty lines, time stamps, end-of-turn marks), kept in a
 * closed part under the list (#204): its summary, its counts and its rows. */
export interface NotShownApart {
  readonly summary: string
  readonly counts: readonly string[]
  readonly rows: readonly RowParts[]
}

/** The list as the page writes it: the heading, one text per count, the rows in parts, and the
 * rows apart when the log has any. */
export interface NotShownList {
  readonly heading: string
  readonly counts: readonly string[]
  readonly rows: readonly RowParts[]
  readonly apart?: NotShownApart
}

/** Every dropped line and fallback of `replay`, in line order; `lines` is the log by line. */
export function notShownRows(
  replay: Pick<Gen5Replay, 'dropped' | 'fallbacks'>,
  lines: readonly string[],
): NotShownRow[] {
  return inLineOrder(
    replay.dropped.map(droppedRow),
    replay.fallbacks.map((fallback) =>
      fallbackRow(fallback, lines[fallback.line], showsInPlace(fallback)),
    ),
  )
}

const parts = (rows: readonly NotShownRow[]) => ({
  counts: notShownCounts(rows).map(countText),
  rows: rows.map(rowParts),
})

/** The heading, the counts and the rows of `rows` in the pages' words; the rows that hold nothing
 * to show are parted off, with their own counts and a summary (#204). Every row is in one part. */
export function notShownList(rows: readonly NotShownRow[]): NotShownList {
  const apart = rows.filter(holdsNothing)
  const shown = rows.filter((row) => !holdsNothing(row))
  const list = { heading: notShownHeading(shown.length), ...parts(shown) }
  if (apart.length === 0) return list
  return { ...list, apart: { summary: apartSummary(apart.length), ...parts(apart) } }
}
