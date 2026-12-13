// The not-shown list of a Gen 5 replay (#110, lane plan D12): every fallback counted by its kind
// (`unplayed`, `line`, `plain`, `disguise`, and the party's `character`, `moves`, `game`, `item`, `set`,
// `team`, `name` and `avatar`), then by the event's kind, or `party` for the party's lines. A printed line
// (#118) is no `line`, and a character of it that the font lacks counts under `character` and
// `printed` (#133). The run's log and the replay spec read the same list. Here too lives the rule
// for which rows the pages mark as stand-ins (#133, D4).
import type { Gen5Fallback } from './fallbacks.ts'
import { PRINTED_LINE } from './printed.ts'

/** Counts by kind, then by event kind. */
export type NotShown = Record<string, Record<string, number>>

/** The kinds where Black 2 shows something in place of what the log holds: "?" for a character
 * its font lacks, a cut name for a name past its room, Roar's look for a drag whose own look it
 * cannot play, the Youngster for an avatar that spells no class, and the player's Zoroark under
 * another name than the log's. */
const STAND_INS: ReadonlySet<Gen5Fallback['kind']> = new Set([
  'character',
  'name',
  'plain',
  'avatar',
  'disguise',
])

/** Whether the game shows a stand-in for `fallback`'s content, so the row says so. */
export const showsInPlace = (fallback: Gen5Fallback): boolean => STAND_INS.has(fallback.kind)

/** The group of `fallback` under its kind: the event's kind, `printed` for a printed line's
 * character, or `party`. */
function groupOf(fallback: Gen5Fallback): string {
  if ('event' in fallback) return fallback.event
  return fallback.detail.startsWith(`${PRINTED_LINE} "`) ? 'printed' : 'party'
}

/** The not-shown list of `fallbacks`. */
export function notShown(fallbacks: readonly Gen5Fallback[]): NotShown {
  const counts: NotShown = {}
  for (const one of fallbacks) {
    const what = groupOf(one)
    const of = (counts[one.kind] ??= {})
    of[what] = (of[what] ?? 0) + 1
  }
  return counts
}
