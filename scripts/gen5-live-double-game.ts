// What the request decides of a double's presses (#199): the picks of both places as the game's
// screens take them, and every answer a request takes with them. The runner loads it with
// gen5-live-double-battle.ts and the practice picks; gen5-live-double.ts, which plain Node loads
// with the run scripts, holds the keys and taps.
import type { Protocol } from '@pkmn/protocol'

import { forcedPlaces } from '../src/gen5/live-round.ts'
import type { PlacePick } from '../src/live/answer.ts'
import { allPicks } from '../src/live/draw.ts'
import { gameOf } from './gen5-live-acts.ts'
import { plateOf } from '../src/gen5/live-grid.ts'
import { type DoubleGame, type DoubleOption, type PlaceGame } from './gen5-live-double.ts'

/** The game's presses for `picks` of the Pokémon at each place of `request`. */
export function gameOfDouble(request: Protocol.Request, picks: readonly PlacePick[]): DoubleGame {
  const places = picks.flatMap((pick, at): PlaceGame[] => {
    if (pick.kind === 'switch') return [{ kind: 'switch', slot: pick.slot, at }]
    if (pick.kind !== 'move') return []
    return [{ kind: 'move', place: gameOf(request, pick, at).place, plate: plateOf(pick.target) }]
  })
  return { places, asks: forcedPlaces(request).length === 2 }
}

/** Every answer `request` takes, each with the game's presses. */
export const doubleOptions = (request: Protocol.Request): DoubleOption[] =>
  allPicks(request).map(({ picks, choice }) => ({
    choice,
    picks,
    game: gameOfDouble(request, picks),
  }))
