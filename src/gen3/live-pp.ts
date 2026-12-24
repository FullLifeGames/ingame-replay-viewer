// The PP that the player's requests showed, for the moves a later request shows without them
// (#230): a move a Pokémon is locked into, and the stand-in of a recharge turn. A Pokémon goes by
// its team index, which the order of the request's list gives at row 0, and a move by the
// expansion's number.
import type { Protocol } from '@pkmn/protocol'

import { moveOf } from './tables/lookup'

interface Pp {
  readonly pp: number
  readonly maxPp: number
}

/** The PP last seen, by Pokémon and move. */
export type PpSeen = ReadonlyMap<string, Pp>

export const NO_PP_SEEN: PpSeen = new Map()

const keyOf = (front: number, move: number): string => `${String(front)}:${String(move)}`

export const lastPp = (seen: PpSeen, front: number, move: number): Pp | undefined =>
  seen.get(keyOf(front, move))

/** `seen` with the PP that `request` shows for the moves of the front, team index `front`. */
export function ppAfter(seen: PpSeen, request: Protocol.Request, front: number): PpSeen {
  if (request.requestType !== 'move') return seen
  const next = new Map(seen)
  for (const shown of request.active[0]?.moves ?? []) {
    if (!('maxpp' in shown)) continue
    next.set(keyOf(front, moveOf(shown.name).number), { pp: shown.pp, maxPp: shown.maxpp })
  }
  return next
}
