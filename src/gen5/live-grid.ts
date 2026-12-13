// The two-column grid of Black 2's move buttons, party list and a double's target plates (#199),
// as keys from its first place. The page's first close and the run scripts press them, so the
// walk stands here once. Plain TypeScript with imports of types only, so Node loads it as it is.
import type { Button } from './macro.ts'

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
