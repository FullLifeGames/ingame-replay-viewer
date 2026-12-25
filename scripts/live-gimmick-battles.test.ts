// Whole battles of @pkmn/sim in National Dex, its doubles and Gen 8's custom games, both sides
// answering with the practice foe's picks, which take a gimmick when one is offered (#252). The
// simulator takes every answer but the switch of a trapped Pokémon, which a request cannot foresee.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { held } from '../src/gen3/live-gimmick-testing.ts'
import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'

const TEAM = [
  held('Charizard', 'Charizardite X', ['Flare Blitz', 'Dragon Claw', 'Protect', 'Roost']),
  held('Snorlax', 'Normalium Z', ['Body Slam', 'Splash', 'Protect', 'Crunch']),
  held('Necrozma-Dusk-Mane', 'Ultranecrozium Z', ['Photon Geyser', 'Iron Head', 'Protect']),
  held('Garchomp', 'Groundium Z', ['Earthquake', 'Dragon Claw', 'Swords Dance', 'Protect']),
  held('Gyarados', '', ['Waterfall', 'Ice Fang', 'Taunt', 'Protect']),
  held('Blissey', '', ['Seismic Toss', 'Helping Hand', 'Soft-Boiled', 'Flamethrower']),
]

type Seed = ConstructorParameters<typeof Gen9Game>[2]

/** The open request's answer by the foe's picks, handed to the simulator. */
function turn(game: Gen9Game, player: 'p1' | 'p2', random: () => number, words: string[]) {
  if (!game.waitsFor(player)) return
  const choice = pickChoice(game.live[player].request as Protocol.Request, random)
  const sent = choice?.split('|')[0] ?? ''
  expect(sent).not.toBe('default')
  words.push(...(sent.match(/ (mega|ultra|zmove|max|terastallize)\b/g) ?? []))
  if (game.offer(player, sent)) return
  expect(game.live[player].error).toMatch(/trapped/)
  expect(game.offer(player, 'default')).toBe(true)
}

/** A battle played to its end; the gimmicks that the two sides picked, by their words. */
function play(format: string, seed: number): Set<string> {
  const game = new Gen9Game({ p1: TEAM, p2: TEAM }, format, `${String(seed)},2,3,4` as Seed)
  if (game.live.p1.request?.requestType === 'team') game.choose('team 123456', 'team 123456')
  const random = seededRandom(seed)
  const words: string[] = []
  for (let step = 0; step < 600 && game.winner === undefined; step += 1) {
    turn(game, 'p1', random, words)
    turn(game, 'p2', random, words)
  }
  expect(game.winner).toBeDefined()
  return new Set(words.map((word) => word.trim()))
}

describe('whole battles with gimmicks', () => {
  const seen = new Set<string>()

  it.each([
    ['gen9nationaldex', 1],
    ['gen9nationaldex', 2],
    ['gen9nationaldexdoubles', 3],
    ['gen9nationaldexdoubles', 4],
    ['gen8customgame', 5],
    ['gen8customgame', 6],
    ['gen8doublescustomgame', 7],
    ['gen8doublescustomgame', 8],
  ])('plays %s to its end, seed %d', (format, seed) => {
    for (const word of play(format, seed)) seen.add(word)
  })

  it('met a Mega Evolution, Ultra Burst, a Z-Move and Dynamax', () => {
    expect([...seen].sort()).toEqual(['max', 'mega', 'ultra', 'zmove'])
  })
})
