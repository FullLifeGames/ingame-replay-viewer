// Whole Gen 5 Random Battles with teams of Showdown's own generator, followed as the page follows
// them (#269): the party of the game holds each foe's Pokémon before a block sends it in, and at each
// turn the page's order of the player's party is the simulator's.
import { PRNG } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { randomBattle, type RandomPair } from '../../../scripts/live-random-teams'
import { shownNames } from '../../gen5/backend/live-random-testing'
import { LiveGame, playRound } from '../../gen5/backend/live-testing'
import { gen5Specie } from '../../gen5/backend/names'
import { REPLAY_NUMBERS as NUMBERS } from '../../gen5/backend/replay.fixtures'
import { LiveFollow } from './live-follow'
import { RANDOM_ROOM } from './live-joins-testing'

describe('a Random Battle that the page follows to its end', () => {
  it.each([
    ['plain5', 1],
    ['plain5', 2],
    ['foeZoroark5', 1],
    ['foeZoroark5', 2],
    ['foeZoroark5', 3],
  ] as const satisfies readonly (readonly [RandomPair, number])[])(
    'of the teams %s and seed %i gives each foe once, in the order of the log',
    (pair, seed) => {
      const { format, teams } = randomBattle(pair)
      const seeds = `${String(seed) as `${number}`},7,7,7` as const
      const game = new LiveGame(teams, format, seeds)
      const prng = new PRNG(seeds)
      const party = [...game.battle.sides[0].pokemon]
      const follow = new LiveFollow()
      const joined: string[] = []
      let fed = 0
      for (let round = 0; round < 150; round += 1) {
        for (; fed < game.messages.p1.length; fed += 1) {
          follow.receive(RANDOM_ROOM, game.messages.p1[fed] ?? '')
          follow.follow(NUMBERS)
        }
        joined.push(...follow.joins.take().map(({ species }) => species))
        const order = game.battle.sides[0].pokemon.map((mon) => party.indexOf(mon))
        expect(follow.near().slots).toEqual(order)
        if (game.battle.ended) break
        playRound(game, prng)
      }
      expect(game.battle.ended).toBe(true)
      const names = joined.map((species) => gen5Specie(species).baseSpecies)
      expect(names).toEqual(shownNames(game).slice(1))
      expect(names.length).toBeGreaterThan(2)
    },
  )
})
