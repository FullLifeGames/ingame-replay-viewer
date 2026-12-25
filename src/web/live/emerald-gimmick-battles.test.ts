// Whole battles of @pkmn/sim in Emerald's menus (#252): each request opens its CHOOSE, a seeded
// player ends each menu as the live block says it, with START pressed in most that offer a gimmick,
// and the simulator takes each answer. Both sides play so.
import type { Protocol } from '@pkmn/protocol'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { held } from '../../gen3/live-gimmick-testing'
import { Gen9Game } from '../../gen3/live-sim-testing'
import { beginLive, nextPart } from '../../gen3/live'
import { decodeStream } from '../../gen3/stream/decode'
import { POSITION } from '../../gen3/stream/format'
import type { PlacePick } from '../../live/answer'
import { buildBattleScript } from '../../script/build'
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

/** An end of the menu `choose`: a move it shows with PP, or a Pokémon of the team's `size`. */
function endOf(choose: Choose, random: Random, size: number): Ended {
  const rest = { gimmick: false, target: POSITION.near }
  if (choose.menu !== 'turn' || random() < 0.1) {
    return { end: 'switch', slot: Math.floor(random() * size), ...rest }
  }
  const moves = choose.moves.flatMap(({ move, pp }, at) => (move !== 0 && pp > 0 ? [at] : []))
  return {
    end: 'move',
    slot: one(random, moves),
    gimmick: choose.gimmick !== 'none' && random() < 0.7,
    target: one(random, POSITIONS),
  }
}

type End = (choose: Choose) => Ended

/** The side's answer to `request`, menu by menu. A pick with no answer opens its menu again. */
function answerOf(request: Protocol.Request, team: readonly PokemonSet[], end: End): string {
  let picks: readonly PlacePick[] = []
  for (let menus = 0; menus < 500; menus += 1) {
    const menu = menuOf(request, team, picks)
    const step = menu.ends(end(menu.choose))
    if ('choice' in step) return step.choice.split('|')[0] ?? ''
    picks = step.picks
  }
  throw new Error('no menu led to an answer')
}

/** Answers the player's open request in the menus, and hands the answer to the simulator. */
function turn(game: Gen9Game, player: Player, team: readonly PokemonSet[], random: Random) {
  if (!game.waitsFor(player)) return ''
  const request = game.live[player].request as Protocol.Request
  const choice = answerOf(request, team, (choose) => endOf(choose, random, team.length))
  if (game.offer(player, choice)) return choice
  expect(game.live[player].error).toMatch(/trapped/)
  expect(game.offer(player, 'default')).toBe(true)
  return ''
}

/** A battle played to its end. */
function play(format: string, seed: number, words: Set<string>): void {
  const game = new Gen9Game({ p1: TEAM, p2: TEAM }, format, `${String(seed)},2,3,4` as Seed)
  if (game.live.p1.request?.requestType === 'team') game.choose('team 123456', 'team 123456')
  const random = seeded(seed)
  for (let step = 0; step < 600 && game.winner === undefined; step += 1) {
    for (const player of ['p1', 'p2'] as const) {
      const choice = turn(game, player, TEAM, random)
      for (const word of choice.match(/\b(mega|ultra|zmove|max|terastallize)\b/g) ?? []) {
        words.add(word)
      }
    }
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

const CURSERS = [
  held('Blissey', 'Ghostium Z', ['Curse', 'Seismic Toss', 'Soft-Boiled']),
  held('Snorlax', '', ['Return', 'Frustration', 'Crunch']),
  held('Gyarados', '', ['Waterfall', 'Protect']),
]
const EEVEES = [
  held('Eevee', 'Eevium Z', ['Last Resort', 'Swift', 'Protect']),
  held('Snorlax', '', ['Frustration', 'Return', 'Crunch']),
  held('Gyarados', '', ['Waterfall', 'Protect']),
]

/** The first turn's picks: Z-Curse where the game asks no target and returns the user, and Return
 * at the foe's Snorlax. */
const opening: End = ({ position }) =>
  position === 'near'
    ? { end: 'move', slot: 0, gimmick: true, target: POSITION.near }
    : { end: 'move', slot: 0, gimmick: false, target: POSITION.farRight }

/** The live stream that the page builds for p1, grown at each new request and at the end. */
function streamOf(game: Gen9Game) {
  const script = () => buildBattleScript(game.live.p1.log, 'p1')
  let asked = game.live.p1.request?.rqid
  let { stream } = beginLive(script(), game.live.p1.request as Protocol.MoveRequest)
  return {
    follow: () => {
      const { request } = game.live.p1
      if (game.winner === undefined && request?.rqid === asked) return
      asked = request?.rqid
      stream = nextPart(stream, script(), request)?.stream ?? stream
    },
    ops: () => decodeStream(stream.bytes).instructions.map(({ op }) => op),
  }
}

// Scene: National Dex Doubles. Blissey is no Ghost and holds Ghostium Z beside its Curse, both
// Snorlax know Return and Frustration, and the foe leads with Eevee and its Z-Move of its own.
describe('a whole battle with Z-Curse, Extreme Evoboost, Return and Frustration', () => {
  it('plays through the menus and the live stream to the END', () => {
    const game = new Gen9Game({ p1: CURSERS, p2: EEVEES }, 'gen9nationaldexdoubles')
    game.choose('team 123', 'team 123')
    const live = streamOf(game)
    const first = answerOf(game.live.p1.request as Protocol.Request, CURSERS, opening)
    expect(first).toBe('move 1 1 zmove, move 1 2')
    game.choose(first, 'move 1 zmove, move 1 2')
    live.follow()
    const random = seeded(9)
    for (let step = 0; step < 600 && game.winner === undefined; step += 1) {
      turn(game, 'p1', CURSERS, random)
      turn(game, 'p2', EEVEES, random)
      live.follow()
    }
    expect(game.winner).toBeDefined()
    for (const move of ['Z-Curse', 'Extreme Evoboost', 'Return', 'Frustration']) {
      expect(game.live.p1.log).toContain(`|${move}|`)
    }
    expect(live.ops().at(-1)).toBe('end')
  })
})
