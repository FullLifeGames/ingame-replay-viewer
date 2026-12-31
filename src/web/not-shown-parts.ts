// The "Not shown in the game" list in its two parts, one split for every page that shows it (#204,
// #229): the rows that leave something out of the battle, and apart from them the rows that leave
// nothing out, which a closed part under the list holds. `leavesNothingOut` (not-shown-list.ts) decides by the
// row's own reason, so no page keeps a list of line texts. Every row is in one part, in the order
// it came in. A page gives its own rows (gen3-rows.ts, gen5/not-shown.ts); not-shown-view.ts writes
// the result. No DOM and no game backend.
import {
  apartSummary,
  countText,
  leavesNothingOut,
  notShownCounts,
  notShownHeading,
  type NotShownRow,
  rowParts,
  type RowParts,
} from './not-shown-list.ts'

/** The rows that leave nothing out: the closed part's summary, its counts and its rows. */
export interface NotShownApart {
  readonly summary: string
  readonly counts: readonly string[]
  readonly rows: readonly RowParts[]
}

/** The list as a page writes it: the heading, which counts the open rows alone, one text per
 * count, the rows in parts, and the rows apart when there are any. */
export interface NotShownList {
  readonly heading: string
  readonly counts: readonly string[]
  readonly rows: readonly RowParts[]
  readonly apart?: NotShownApart
}

const parts = (rows: readonly NotShownRow[]) => ({
  counts: notShownCounts(rows).map(countText),
  rows: rows.map(rowParts),
})

/** `rows` in the pages' words, parted into the list and its closed part. */
export function notShownList(rows: readonly NotShownRow[]): NotShownList {
  const apart = rows.filter(leavesNothingOut)
  const shown = rows.filter((row) => !leavesNothingOut(row))
  const list = { heading: notShownHeading(shown.length), ...parts(shown) }
  if (apart.length === 0) return list
  return { ...list, apart: { summary: apartSummary(apart.length), ...parts(apart) } }
}
