// The keys of Black 2's battle menus: the chains that open a screen or lead back from one, and the
// walk over the two-column grid of the move buttons, the party list and a double's target plates
// (#199). The page's first close and the run scripts press them, so each chain stands here once.
// Plain TypeScript with imports of types only, so Node loads it as it is.
import type { Button } from './macro.ts'

/** A turn's first screen: X wakes the cursor, then FIGHT. */
export const FIGHT_KEYS: readonly Button[] = ['X', 'Up', 'A']
/** The same screen's way to the party list. */
export const PARTY_KEYS: readonly Button[] = ['X', 'Up', 'Right', 'A']
/** A single's moves, from anywhere to the first button: X wakes the cursor. */
export const SINGLE_HOME_KEYS: readonly Button[] = ['X', 'Up', 'Left']
/** The same in a double, whose moves and targets take one Up more: the cursor's memory may stand
 * on the lower row or on the way back. */
export const DOUBLE_HOME_KEYS: readonly Button[] = ['X', 'Up', 'Up', 'Left']
/** B's from a single's page back to a turn's first screen, or out of a party Pokémon's own page
 * to its list: three, since one B from the summary page led to the Pokémon's page again (the run
 * of 13 December 2026). */
export const PAGE_BACK_KEYS: readonly Button[] = ['B', 'B', 'B']
/** B's back to a double's first screen: the player may stand as deep as a move's page of the second
 * Pokémon, eight B's from the first one's first screen, where a further B does nothing (#199). */
export const DOUBLE_BACK_KEYS: readonly Button[] = Array.from({ length: 8 }, () => 'B' as const)

/** The keys from place 0 of a grid of two columns, as the moves and the party stand. */
export const gridKeys = (place: number): Button[] => [
  ...Array.from({ length: Math.floor(place / 2) }, () => 'Down' as const),
  ...(place % 2 === 1 ? (['Right'] as const) : []),
]

/** The target screen's plate for Showdown's `target`: above are the foe's places as the screen
 * shows them, its second one on the left, below the player's own places. A move that takes no
 * target confirms on the first plate. */
export function plateOf(target: number | undefined): number {
  if (target === undefined) return 0
  if (target > 0) return target === 1 ? 1 : 0
  return target === -1 ? 2 : 3
}
