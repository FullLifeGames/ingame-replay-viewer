// Requests of @pkmn/sim for the specs of the gimmicks (#252): teams with a Mega Stone, Z-Crystals,
// and a battle the specs steer choice by choice.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'

import { Gen9Game, setOf } from './live-sim-testing'

/** A Pokémon that holds `item`. */
export const held = (name: string, item: string, moves: readonly string[]): PokemonSet => ({
  ...setOf(name, moves),
  item,
  teraType: 'Water',
})

export const FOES = [
  held('Blissey', '', ['Taunt', 'Splash', 'Soft-Boiled', 'Seismic Toss']),
  held('Skarmory', '', ['Roost', 'Splash', 'Spikes', 'Whirlwind']),
]

/** A battle of `format` past Team Preview, with `near` against `far`. */
export function gameOf(near: PokemonSet[], format: string, far: PokemonSet[] = FOES): Gen9Game {
  const game = new Gen9Game({ p1: near, p2: far }, format)
  if (game.live.p1.request?.requestType === 'team') game.choose('team 12', 'team 12')
  return game
}

/** The player's open request. */
export function requestIn(game: Gen9Game): Protocol.MoveRequest {
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no request for a move is open')
  return request
}

/** Whether the simulator takes the answer, which the player's own request names. */
export const takes = (game: Gen9Game, choice: string): boolean =>
  game.offer('p1', choice.split('|')[0] ?? '')
