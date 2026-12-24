// The "Not shown" rows of the Gen 3 backend (plan "No silent drops"): the battle script's dropped
// lines and the backend's fallbacks, by log line. The replay pages take them from a whole replay
// (stream.ts), Emerald's live page from the log as far as the game has it (#231). A live battle's
// log holds no chat, timer or join lines (src/live/battle.ts), so the live list has no rows for
// them.
import { type Fallback, showsInPlace } from '../gen3/fallbacks'
import { readLines } from '../script/lines'
import type { DroppedLine } from '../script/types'
import { droppedRow, fallbackRow, inLineOrder, type NotShownRow } from './not-shown-list'

/** Every dropped line and fallback of the battle log `log`, in log order. */
export function gen3Rows(
  log: string,
  dropped: readonly DroppedLine[],
  fallbacks: readonly Fallback[],
): NotShownRow[] {
  const lines = readLines(log)
  return inLineOrder(
    dropped.map(droppedRow),
    fallbacks.map((fallback) =>
      fallbackRow(fallback, lines[fallback.line]?.text, showsInPlace(fallback)),
    ),
  )
}
