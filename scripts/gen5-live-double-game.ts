// What the request decides of a double's presses (#199): the picks of both places as the game's
// screens take them, and every answer a request takes with them. The runner loads it with
// gen5-live-double-battle.ts and the practice picks; gen5-live-double.ts, which plain Node loads
// with the run scripts, holds the keys and taps.
import type { Protocol } from '@pkmn/protocol'

import { forcedPlaces } from '../src/gen5/live-round.ts'
import { aimsAt, type PlacePick } from '../src/live/answer.ts'
import { allPicks } from '../src/live/draw.ts'
import { gameOf } from './gen5-live-acts.ts'
import { plateOf } from '../src/gen5/live-grid.ts'
import { type DoubleGame, type DoubleOption, type PlaceGame } from './gen5-live-double.ts'

/** The kinds of Showdown's target that the target screen offers the user's own plate alone for. */
const OWN_ONLY = new Set(['self', 'allySide', 'allyTeam'])

/** The plates the target screen offers for the move of `pick` at `place`: the plates of the places
 * Showdown lets it aim at, bar an ally that fainted, or the user's own for a move on itself; empty
 * where the request does not tell (a spread move, whose screen is unseen). The foes are taken as
 * standing. */
function offeredOf(request: Protocol.Request, slot: number, place: number) {
  if (request.requestType !== 'move') return []
  const gone = request.side.pokemon[1 - place]?.fainted === true
  const aims = aimsAt(request, place, slot).filter(
    (aim) => !(gone && aim < 0 && aim !== -(place + 1)),
  )
  if (aims.length > 0) return [...new Set(aims.map(plateOf))].sort()
  const move = request.active[place]?.moves[slot]
  const kind = move !== undefined && 'target' in move ? move.target : undefined
  return OWN_ONLY.has(kind ?? '') ? [plateOf(-(place + 1))] : []
}

/** The game's presses for `picks` of the Pokémon at each place of `request`. */
export function gameOfDouble(request: Protocol.Request, picks: readonly PlacePick[]): DoubleGame {
  const places = picks.flatMap((pick, at): PlaceGame[] => {
    if (pick.kind === 'switch') return [{ kind: 'switch', slot: pick.slot, at }]
    if (pick.kind !== 'move') return []
    const offered = offeredOf(request, pick.slot, at)
    const plate = offered.length === 1 ? (offered[0] ?? 0) : plateOf(pick.target)
    return [{ kind: 'move', place: gameOf(request, pick, at).place, plate, offered }]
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
