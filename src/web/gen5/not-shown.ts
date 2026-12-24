// The Gen 5 page's list of what Black 2 does not show (#111): every dropped line of the battle
// script and every fallback of the Gen 5 backend, by the log line an editor counts from 1, in line
// order, as the Gen 3 page lists its own (src/web/stream.ts). The words of each reason and kind
// (NOT_SHOWN_WORDS, #133) come from the game-neutral src/web/not-shown-list.ts, and
// src/web/not-shown-parts.ts parts the rows as on the Gen 3 pages (#229). A row says a stand-in
// shows where the Gen 5 backend's rule shows one in place (src/gen5/backend/not-shown.ts, #133).
// No DOM.
import { showsInPlace } from '../../gen5/backend/not-shown.ts'
import type { Gen5Replay } from '../../gen5/backend/replay.ts'
import { droppedRow, fallbackRow, inLineOrder, type NotShownRow } from '../not-shown-list.ts'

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
