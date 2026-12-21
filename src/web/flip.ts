// The button "Watch from the other side" (#215), for both pages: it shows the pick from the other
// player's side, and starts the game again when the game holds the replay that was shown. DOM-free,
// so a Node spec covers it; each page says what its game holds and how it starts.
import type { Player } from '../script/types'
import type { ReplayChoice, ReplaySummary } from './replay-choice'
import type { PickView } from './pick-lines'
import { flippedLine, type StatusLine } from './status'

/** What the flow shows the other side on: the replay controls of replay-view.ts. */
type FlipView = Pick<PickView, 'shownReplay' | 'showReplay' | 'ratingsNote'>

/** What a page's game holds, and how the page turns it round. */
export interface FlipGame {
  /** Whether a run plays the replay `shown`, or a press waits to run it. */
  readonly holds: (shown: ReplaySummary) => boolean
  /**
   * Starts the game again, inside the press, so that its sound may open. `turned` settles to false
   * when another replay came in, and then nothing starts.
   */
  readonly startAgain: (turned: Promise<boolean>) => Promise<string | StatusLine | undefined>
  /** Turns what a game that does not start again keeps of the replay. */
  readonly keep?: (before: ReplaySummary, after: ReplaySummary) => void | Promise<void>
}

const OTHER_PLAYER: Readonly<Record<Player, Player>> = { p1: 'p2', p2: 'p1' }

/**
 * Shows the shown replay from the other side and resolves with the status line, if the press
 * writes one. Before a replay is shown, and while a pick is on its way, it does nothing: it asks
 * the game for nothing, so a run and its sound stay as they were.
 */
export function flipSides(
  choice: Pick<ReplayChoice, 'seeFrom' | 'picking'>,
  view: FlipView,
  game: FlipGame,
): Promise<string | StatusLine | undefined> {
  const before = view.shownReplay()
  if (before === undefined || choice.picking()) return Promise.resolve(undefined)
  const turned = choice.seeFrom(OTHER_PLAYER[before.near]).then((after) => {
    if (after !== undefined) view.showReplay(after)
    return after
  })
  if (game.holds(before)) {
    return game.startAgain(turned.then((after) => after?.id === before.id))
  }
  return turned.then(async (after) => {
    if (after === undefined) return undefined
    await game.keep?.(before, after)
    return flippedLine(after.label, after.players.near, view.ratingsNote?.(after))
  })
}
