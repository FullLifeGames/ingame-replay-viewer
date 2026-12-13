// What a double's first close presses for each Pokémon (#199): the first move that does not aim at
// the ally alone. The request is the one whose menu the game shows; a move that only the ally can
// take offers that plate alone, so HOME and A should press it (seen for Protect's own plate, not yet
// for an ally's), but the first move that is not ally-only goes first. Pure: no Node, no DOM.
import type { Protocol } from '@pkmn/protocol'

import { aimsAtAllyOnly } from '../live/answer.ts'

/** The press of a Pokémon that knows nothing of its moves: the first move. */
const FIRST = 0

/** The move that the Pokémon at `place` presses: its first that is neither disabled nor ally-only;
 * with none, its first. Its target plate is the one the cursor lands on (HOME and A), which a
 * target screen with one plate on offer puts on that plate wherever it stands. */
function pressOf(
  request: Extract<Protocol.Request, { requestType: 'move' }>,
  place: number,
): number {
  const moves = request.active[place]?.moves ?? []
  const slot = moves.findIndex(
    (move, at) => !('disabled' in move && move.disabled) && !aimsAtAllyOnly(request, place, at),
  )
  return slot === -1 ? FIRST : slot
}

/** The move place to press for each Pokémon whose menu the game shows at `request`, left first: a
 * fainted place gives none. Two first moves where no turn request is known. */
export function firstPresses(request: Protocol.Request | undefined): readonly number[] {
  if (request?.requestType !== 'move') return [FIRST, FIRST]
  return request.active
    .map((_, place) => place)
    .filter((place) => request.side.pokemon[place]?.fainted !== true)
    .map((place) => pressOf(request, place))
}
