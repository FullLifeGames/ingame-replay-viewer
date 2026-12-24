// The player's own moves at a battle's first request for a move (#241). A Pokémon that leads with
// Imposter has copied the foe's moves by then, and the request lists those. Team Preview's request
// came before it and still lists its own, which the party takes. A page that joined after the
// preview has no such request, and the party takes what the first one lists. Pure.
import type { Protocol } from '@pkmn/protocol'

type RequestMon = Protocol.Request.Pokemon

const isSame = (a: RequestMon, b: RequestMon): boolean =>
  a.ident === b.ident && a.details === b.details

const knowsSame = (a: RequestMon, b: RequestMon): boolean => a.moves.join() === b.moves.join()

/** The preview's member that each of `party` is: of two alike the one with the same moves first. */
function matched(party: readonly RequestMon[], preview: readonly RequestMon[]) {
  const left = [...preview]
  const take = (matches: (one: RequestMon) => boolean): RequestMon | undefined => {
    const at = left.findIndex(matches)
    return at === -1 ? undefined : left.splice(at, 1)[0]
  }
  const sure = party.map((mon) => take((one) => isSame(one, mon) && knowsSame(one, mon)))
  return party.map((mon, i) => sure[i] ?? take((one) => isSame(one, mon)))
}

/** `request` with the moves that Team Preview's request gave each of the player's Pokémon. One that
 * holds others now has no list in place, whose PP are the copies'. */
export function withOwnMoves(
  request: Protocol.MoveRequest,
  preview: Protocol.Request | undefined,
): Protocol.MoveRequest {
  if (preview?.side === undefined) return request
  const party = request.side.pokemon
  const own = matched(party, preview.side.pokemon)
  const copied = party.map((mon, i) => own[i] !== undefined && !knowsSame(own[i], mon))
  const pokemon = party.map((mon, i) => ({ ...mon, moves: own[i]?.moves ?? mon.moves }))
  const active = request.active.map((shown, i) =>
    shown !== null && copied[i] === true ? { ...shown, moves: [] } : shown,
  )
  return { ...request, active, side: { ...request.side, pokemon } }
}
