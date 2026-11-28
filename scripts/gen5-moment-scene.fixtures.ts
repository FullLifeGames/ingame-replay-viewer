// The invented single battles of the moment scene's spec (scripts/gen5-moment-scene.test.ts):
// pokebw2's names with clients and positions of their own. scripts/gen5-fixtures-real.test.ts
// holds that no number here equals the generated one under the same name.
import type { SingleBattle } from '../src/gen5/bw2-numbers.ts'

/** Five clients, with the near one (the player's, client 2) at position 0 and the far one (the
 * opponent's, client 0) at position 2. */
export const INVENTED: SingleBattle = {
  clientCount: 5,
  posClientIds: [2, 4, 0],
  clients: { player: 2, opponent: 0 },
}

/** Four clients, with the player's client 3 at position 0 and the opponent's client 2 at
 * position 1. */
export const SWAPPED: SingleBattle = {
  clientCount: 4,
  posClientIds: [3, 2, 0, 1],
  clients: { player: 3, opponent: 2 },
}
