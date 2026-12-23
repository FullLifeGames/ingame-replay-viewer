// Revival Blessing in live play: Showdown asks for the Pokémon to revive as a request for a switch,
// and marks the one that uses the move `reviving`. Both games and the answer to the request ask
// here (#231).
import type { Protocol } from '@pkmn/protocol'

/** Whether `request` asks for the fainted Pokémon that Revival Blessing revives. */
export const asksRevival = (request: Protocol.Request): boolean =>
  request.requestType === 'switch' && request.side.pokemon.some(({ reviving }) => reviving === true)
