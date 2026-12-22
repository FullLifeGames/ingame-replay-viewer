// The HP scale of a percentage: 100, the log's own scale. Black 2 plays every replay on it, and
// Emerald every side whose log carries percentages (a side with real HP plays on its own numbers).
import type { HpFraction } from './types'

/** The maximum HP of every Pokémon in the party tables. */
export const HP_SCALE = 100

/**
 * A logged HP on the backends' scale, always a whole number: `24/48` is 50, full HP is 100 and no
 * HP is 0. A Pokémon that has HP left keeps at least 1, and one that lost some shows at most 99,
 * so rounding never faints or heals it. Live play gives the player's own Pokémon their real
 * maximum HP as `scale` (#177).
 */
export function scaleHp({ hp, max }: HpFraction, scale: number = HP_SCALE): number {
  if (hp <= 0) return 0
  if (hp >= max) return scale
  return Math.min(scale - 1, Math.max(1, Math.round((hp * scale) / max)))
}
