// The PP that the player's requests showed, for the moves a later request shows without them
// (#230): a move a Pokémon is locked into, and the stand-in of a recharge turn. A Pokémon goes by
// its party slot, which the order of the request's list gives at its place, and a move by the
// expansion's number.
import type { Protocol } from '@pkmn/protocol'

import { requestMoveOf } from './live-move'

interface Pp {
  readonly pp: number
  readonly maxPp: number
}

/** The PP last seen, by Pokémon and move. */
export type PpSeen = ReadonlyMap<string, Pp>

export const NO_PP_SEEN: PpSeen = new Map()

const keyOf = (slot: number, move: number): string => `${String(slot)}:${String(move)}`

export const lastPp = (seen: PpSeen, slot: number, move: number): Pp | undefined =>
  seen.get(keyOf(slot, move))

/** `seen` with the PP that `request` shows for the moves of each place; `order` is the party slot
 * at each row of the request's list. */
export function ppAfter(seen: PpSeen, request: Protocol.Request, order: readonly number[]): PpSeen {
  if (request.requestType !== 'move') return seen
  const next = new Map(seen)
  request.active.forEach((active, place) => {
    const slot = order[place] ?? 0
    for (const shown of active?.moves ?? []) {
      if (!('maxpp' in shown)) continue
      next.set(keyOf(slot, requestMoveOf(shown.name).number), { pp: shown.pp, maxPp: shown.maxpp })
    }
  })
  return next
}
