// The move that a request names (#252). Showdown's server ends the name and the ID of a move whose
// power it works out for the player with that power: `Return 102`, `return102` (`getMoves` and
// `getSwitchRequestData`, sim/pokemon.ts). No @pkmn library takes the number off. @pkmn's Dex
// reads Hidden Power's own forms, `Hidden Power Fire 60` too.
import { Dex } from '@pkmn/dex'

import { type Found, moveOf } from './tables/lookup'

const POWER = / ?\d+$/

/** A move name or ID of a request without the power at its end. */
export const requestNameOf = (name: string): string =>
  Dex.moves.get(name).exists ? name : name.replace(POWER, '')

/** The expansion's move for a move name or ID of a request. */
export function requestMoveOf(name: string): Found {
  return moveOf(requestNameOf(name))
}
