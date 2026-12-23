// What both pages say of a replay's two sides (#58, #215, #216, #220): the players and their
// ratings as the battle script's `player` events give them, a side's heading, and the other
// player of the button "Watch from the other side". No DOM and no game backend.
import type { ScriptEvent } from '../script/events'
import type { Player, Side } from '../script/types'

export type Ratings = Readonly<Partial<Record<Side, number>>>

const SIDE_WORDS: Readonly<Record<Side, string>> = { far: 'Far side', near: 'Near side' }

/**
 * A side's heading: the panel's line (#58) and the team list's heading (#87) read the same, the
 * player's rating after the name (#216).
 */
export const sideLine = (side: Side, name: string, rating?: number): string =>
  `${SIDE_WORDS[side]}: ${name}${rating === undefined ? '' : ` (${String(rating)})`}`

/**
 * The first name the battle script's `player` events give each side. A backend refuses a log
 * that names no player for a side, so a replay it built always carries both names.
 */
export function playersOf(events: readonly ScriptEvent[]): Record<Side, string> {
  const players: Record<Side, string> = { near: '', far: '' }
  for (const event of events.toReversed()) {
    if (event.kind === 'player') players[event.side] = event.name
  }
  return players
}

/** The first rating each side's `player` events give, so a later line without one keeps it. */
export function ratingsOf(events: readonly ScriptEvent[]): Ratings | undefined {
  const ratings: Partial<Record<Side, number>> = {}
  for (const event of events) {
    if (event.kind === 'player' && event.rating !== undefined) ratings[event.side] ??= event.rating
  }
  return Object.keys(ratings).length === 0 ? undefined : ratings
}

const OTHER_PLAYER: Readonly<Record<Player, Player>> = { p1: 'p2', p2: 'p1' }

export const otherPlayer = (player: Player): Player => OTHER_PLAYER[player]
