// Whole battles of @pkmn/sim in Emerald's menus (#252): each request opens its CHOOSE, a seeded
// player ends each menu as the live block says it, with START pressed in most that offer a gimmick,
// and the simulator takes each answer. Both sides play so.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { held } from '../../gen3/live-gimmick-testing'
import { Gen9Game } from '../../gen3/live-sim-testing'
import { POSITION } from '../../gen3/stream/format'
import type { PlacePick } from '../../live/answer'
import type { Player } from '../../script/types'
import { type Ended, menuOf } from './emerald-gimmick-testing'

const TEAM = [
  held('Charizard', 'Charizardite X', ['Flare Blitz', 'Dragon Claw', 'Protect', 'Roost']),
  held('Snorlax', 'Normalium Z', ['Body Slam', 'Splash', 'Protect', 'Crunch']),
  held('Necrozma-Dusk-Mane', 'Ultranecrozium Z', ['Photon Geyser', 'Iron Head', 'Protect']),
  held('Garchomp', 'Groundium Z', ['Earthquake', 'Dragon Claw', 'Swords Dance', 'Protect']),
  held('Gyarados', '', ['Waterfall', 'Ice Fang', 'Taunt', 'Protect']),
  held('Blissey', '', ['Seismic Toss', 'Helping Hand', 'Soft-Boiled', 'Flamethrower']),
]

const POSITIONS = [POSITION.near, POSITION.far, POSITION.nearRight, POSITION.farRight]

type Seed = ConstructorParameters<typeof Gen9Game>[2]
type Random = () => number
type Choose = ReturnType<typeof menuOf>['choose']

/** The same numbers in [0, 1) for the same seed. */
function seeded(seed: number): Random {
  let state = seed
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}

const one = <T>(random: Random, of: readonly T[]): T => of[Math.floor(random() * of.length)] as T

/** An end of the menu `choose`: a move it shows with PP, or a row of its list. */
function endOf(choose: Choose, random: Random): Ended {
  const rest = { gimmick: false, target: POSITION.near }
  if (choose.menu !== 'turn' || random() < 0.1) {
    return { end: 'switch', slot: Math.floor(random() * TEAM.length), ...rest }
  }
  const moves = choose.moves.flatMap(({ move, pp }, at) => (move !== 0 && pp > 0 ? [at] : []))
  return {
    end: 'move',
    slot: one(random, moves),
    gimmick: choose.gimmick !== 'none' && random() < 0.7,
    target: one(random, POSITIONS),
  }
}

/** The side's answer to `request`, menu by menu. A pick with no answer opens its menu again. */
function answerOf(request: Protocol.Request, team: readonly PokemonSet[], random: Random): string {
  let picks: readonly PlacePick[] = []
  for (let menus = 0; menus < 500; menus += 1) {
    const menu = menuOf(request, team, picks)
    const step = menu.ends(endOf(menu.choose, random))
    if ('choice' in step) return step.choice.split('|')[0] ?? ''
    picks = step.picks
  }
  throw new Error('no menu led to an answer')
}

/** Answers the player's open request in the menus, and hands the answer to the simulator. */
function turn(game: Gen9Game, player: Player, random: Random, words: Set<string>) {
  if (!game.waitsFor(player)) return
  const choice = answerOf(game.live[player].request as Protocol.Request, TEAM, random)
  for (const word of choice.match(/\b(mega|ultra|zmove|max|terastallize)\b/g) ?? []) {
    words.add(word)
  }
  if (game.offer(player, choice)) return
  expect(game.live[player].error).toMatch(/trapped/)
  expect(game.offer(player, 'default')).toBe(true)
}

/** A battle played to its end. */
function play(format: string, seed: number, words: Set<string>): void {
  const game = new Gen9Game({ p1: TEAM, p2: TEAM }, format, `${String(seed)},2,3,4` as Seed)
  if (game.live.p1.request?.requestType === 'team') game.choose('team 123456', 'team 123456')
  const random = seeded(seed)
  for (let step = 0; step < 600 && game.winner === undefined; step += 1) {
    turn(game, 'p1', random, words)
    turn(game, 'p2', random, words)
  }
  expect(game.winner).toBeDefined()
}

describe('whole battles in the menus', () => {
  const words = new Set<string>()

  it.each([
    ['gen9nationaldex', 1],
    ['gen9nationaldex', 2],
    ['gen9nationaldexdoubles', 3],
    ['gen9nationaldexdoubles', 4],
    ['gen8customgame', 5],
    ['gen8doublescustomgame', 6],
    ['gen9customgame', 7],
    ['gen9doublescustomgame', 8],
  ])('plays %s to its end, seed %d', (format, seed) => {
    play(format, seed, words)
  })

  it('picked every kind of gimmick', () => {
    expect([...words].sort()).toEqual(['max', 'mega', 'terastallize', 'ultra', 'zmove'])
  })
})
