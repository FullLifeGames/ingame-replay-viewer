// What a double's first close presses for each Pokémon (#199): the first move that does not aim at
// the ally alone, and the plate the move's target screen needs. The request is the one whose menu
// the game shows; a move that only the ally can take refuses the upper left plate, and the keys
// would stand still. Pure: no Node, no DOM.
import type { Protocol } from '@pkmn/protocol'

import { aimsAt, aimsAtAllyOnly } from '../live/answer.ts'
import { plateOf } from './live-grid.ts'

/** The first move's place in the Pokémon's own list and the target plate that follows it. */
export interface FirstPress {
  readonly slot: number
  readonly plate: number
}

/** The presses of a Pokémon that knows nothing of its moves: the first move, the upper left plate. */
const UPPER_LEFT: FirstPress = { slot: 0, plate: 0 }

/** The presses of the Pokémon at `place`: its first move that is neither disabled nor ally-only,
 * and the upper left plate; with none, its first move and the ally's own plate. */
function pressOf(
  request: Extract<Protocol.Request, { requestType: 'move' }>,
  place: number,
): FirstPress {
  const moves = request.active[place]?.moves ?? []
  const slot = moves.findIndex(
    (move, at) => !('disabled' in move && move.disabled) && !aimsAtAllyOnly(request, place, at),
  )
  if (slot !== -1) return { slot, plate: 0 }
  return { slot: 0, plate: plateOf(aimsAt(request, place, 0)[0]) }
}

/** One press for each Pokémon whose menu the game shows at `request`, left first: a fainted place
 * gives none. Two plain ones where no turn request is known. */
export function firstPresses(request: Protocol.Request | undefined): readonly FirstPress[] {
  if (request?.requestType !== 'move') return [UPPER_LEFT, UPPER_LEFT]
  return request.active
    .map((_, place) => place)
    .filter((place) => request.side.pokemon[place]?.fainted !== true)
    .map((place) => pressOf(request, place))
}
