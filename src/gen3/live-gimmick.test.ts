// The stream's gimmicks (#252): each under Showdown's word, and what CHOOSE says of the one that a
// menu offers, from a request of @pkmn/sim.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import type { PlacePick } from '../live/answer'
import { chooseOf } from './live-choose'
import { crystalOf, GIMMICK_WORDS, gimmickKind } from './live-gimmick'
import { gameOf, held, requestIn } from './live-gimmick-testing'
import { NO_GIMMICK } from './stream/choose'
import { GIMMICK } from './stream/format'
import { itemOf, typeOf } from './tables/lookup'

const ORDER = [0, 1, 2, 3, 4, 5]
const NECROZMA = held('Necrozma-Dusk-Mane', 'Ultranecrozium Z', ['Photon Geyser'])
const SNORLAX = held('Snorlax', 'Normalium Z', ['Body Slam', 'Splash'])
const CHARIZARD = held('Charizard', 'Charizardite X', ['Dragon Claw'])
const GMAX = { ...held('Charizard', '', ['Flamethrower']), gigantamax: true }

const firstOf = (set: typeof SNORLAX, format: string) => requestIn(gameOf([set, CHARIZARD], format))

describe('the stream’s gimmicks', () => {
  it('each has Showdown’s word, and none has none', () => {
    expect(Object.keys(GIMMICK_WORDS).sort()).toEqual(Object.keys(GIMMICK).sort())
    expect(GIMMICK_WORDS).toMatchObject({
      none: undefined,
      mega: 'mega',
      ultraBurst: 'ultra',
      zMove: 'zmove',
      dynamax: 'max',
      tera: 'terastallize',
    })
  })

  it('reads each word back as its kind', () => {
    for (const [kind, word] of Object.entries(GIMMICK_WORDS)) expect(gimmickKind(word)).toBe(kind)
  })

  it('has the expansion’s number for every crystal of @pkmn’s data', () => {
    const crystals = Dex.items.all().filter((item) => item.zMove)
    expect(crystals.length).toBeGreaterThanOrEqual(35)
    expect(crystals.filter((item) => crystalOf(item.id) === undefined)).toEqual([])
  })
})

describe('CHOOSE’s gimmick from a request', () => {
  it.each<[string, typeof SNORLAX, string, object]>([
    ['a Mega Evolution', CHARIZARD, 'gen9nationaldex', { gimmick: 'mega', gimmickValue: 0 }],
    [
      'a Z-Move with its crystal',
      SNORLAX,
      'gen9nationaldex',
      { gimmick: 'zMove', gimmickValue: itemOf('Normalium Z').number },
    ],
    ['Ultra Burst', NECROZMA, 'gen9nationaldex', { gimmick: 'ultraBurst', gimmickValue: 0 }],
    ['Dynamax', held('Snorlax', '', ['Body Slam']), 'gen8customgame', { gimmick: 'dynamax' }],
    [
      'Terastallization with its type',
      held('Snorlax', '', ['Body Slam']),
      'gen9customgame',
      { gimmick: 'tera', gimmickValue: typeOf('Water') },
    ],
  ])('offers %s', (_, set, format, operands) => {
    expect(chooseOf(firstOf(set, format), ORDER)).toMatchObject(operands)
  })

  it('offers nothing for a crystal that the expansion lacks', () => {
    const request = firstOf(SNORLAX, 'gen9nationaldex')
    const [front, ...rest] = request.side.pokemon
    const lacks = {
      ...request,
      side: { ...request.side, pokemon: [{ ...front, item: 'notacrystalz' }, ...rest] },
    } as Protocol.MoveRequest
    expect(chooseOf(lacks, ORDER)).toMatchObject(NO_GIMMICK)
  })

  it('offers no kind that an earlier place took', () => {
    const request = requestIn(gameOf([CHARIZARD, SNORLAX], 'gen9nationaldexdoubles'))
    const took = (gimmick: 'mega' | 'zmove'): PlacePick[] => [{ kind: 'move', slot: 0, gimmick }]
    expect(chooseOf(request, ORDER, { picks: took('zmove') })).toMatchObject(NO_GIMMICK)
    expect(chooseOf(request, ORDER, { picks: took('mega') })).toMatchObject({ gimmick: 'zMove' })
  })

  it('says that a Dynamax is a Gigantamax, in the offer and once it runs', () => {
    const game = gameOf([GMAX, CHARIZARD], 'gen8customgame')
    const gigantamax = { gimmick: 'dynamax', gigantamax: true }
    expect(chooseOf(requestIn(game), ORDER)).toMatchObject(gigantamax)
    game.choose('move 1 max', 'move 2')
    const running = { gimmick: 'none', gimmickValue: 0, gigantamax: true }
    expect(chooseOf(requestIn(game), ORDER)).toMatchObject(running)
  })

  // Scene: Charizard holds its Mega Stone and spends the first turn without it.
  it.each([
    ['must recharge', 'Hyper Beam', 'recharge'],
    ['is locked in its move', 'Outrage', 'outrage'],
  ])('offers none at a Pokémon that %s', (_, name, id) => {
    const charizard = held('Charizard', 'Charizardite X', [name, 'Splash'])
    const game = gameOf([charizard, CHARIZARD], 'gen9nationaldex')
    expect(chooseOf(requestIn(game), ORDER)).toMatchObject({ gimmick: 'mega' })
    game.choose('move 1', 'move 2')
    const request = requestIn(game)
    expect(request.active[0]?.moves.map((move) => move.id)).toEqual([id])
    expect(chooseOf(request, ORDER)).toMatchObject(NO_GIMMICK)
  })
})
