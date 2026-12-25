import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { asksRevival } from '../live/revival'
import { chooseOf } from './live-choose'
import { Gen9Game, setOf } from './live-sim-testing'
import { moveOf, typeOf } from './tables/lookup'

const MOVES = ['Splash', 'U-turn', 'Psystrike']
const ORDER = [1, 0, 2]
const EMPTY = { move: 0, pp: 0, maxPp: 0 }

const requestOf = (game: Gen9Game): Protocol.Request => {
  const { request } = game.live.p1
  if (request === undefined) throw new Error('no request is open')
  return request
}

const edited = (request: Protocol.Request, active: object): Protocol.MoveRequest => {
  if (request.requestType !== 'move') throw new Error('not a move request')
  return { ...request, active: [{ ...request.active[0], ...active }] } as Protocol.MoveRequest
}

// Scene: Scizor leads Blissey and Snorlax against Mewtwo. Scizor knows Splash, U-turn and Psystrike
// at 64, 32 and 16 PP. Gengar at level 1 would faint to Mewtwo's hit.
describe('CHOOSE from a request (#192, D11)', () => {
  const game = new Gen9Game({
    p1: [setOf('Blissey', MOVES), setOf('Scizor', MOVES), setOf('Snorlax', MOVES, 1)],
    p2: [setOf('Mewtwo', ['Psystrike'])],
  })
  game.choose('team 213', 'team 1')
  const request = requestOf(game)

  it('opens the turn’s menu with the moves in the active list’s order, with their PP', () => {
    const choose = chooseOf(request, ORDER)
    const shown = request.requestType === 'move' ? request.active[0]?.moves : []
    expect(choose?.menu).toBe('turn')
    expect(choose?.moves.slice(0, 3).map(({ move }) => move)).toEqual(
      MOVES.map((name) => moveOf(name).number),
    )
    expect(shown).toHaveLength(3)
    expect(choose?.moves[0]).toMatchObject({ pp: 64, maxPp: 64 })
    expect(choose?.moves[3]).toEqual(EMPTY)
    expect(choose?.trapped).toBe(false)
  })

  it('pads the follower’s order with the empty slots', () => {
    expect(chooseOf(request, ORDER)?.order).toEqual([1, 0, 2, 3, 4, 5])
  })

  it('gives a Tera type the request offers', () => {
    expect(chooseOf(edited(request, { canTerastallize: 'Steel' }), ORDER)?.teraType).toBe(
      typeOf('Steel'),
    )
    const none = edited(request, {})
    delete none.active[0]?.canTerastallize
    expect(chooseOf(none, ORDER)?.teraType).toBe(0)
  })

  it('marks a trapped mon, and leaves a maybe-trapped one’s list open', () => {
    expect(chooseOf(edited(request, { trapped: true }), ORDER)?.trapped).toBe(true)
    expect(chooseOf(edited(request, { maybeTrapped: true }), ORDER)?.trapped).toBe(false)
  })

  it('holds Struggle as the only move, with a PP of one', () => {
    const struggle = edited(request, { moves: [{ name: 'Struggle', id: 'struggle' }] })
    const choose = chooseOf(struggle, ORDER)
    expect(choose?.moves).toEqual([
      { move: moveOf('Struggle').number, pp: 1, maxPp: 1 },
      EMPTY,
      EMPTY,
      EMPTY,
    ])
  })

  it('opens the list at once for a forced switch', () => {
    const forced = { ...request, requestType: 'switch', forceSwitch: [true] } as Protocol.Request
    expect(chooseOf(forced, ORDER)).toEqual({
      menu: 'switch',
      moves: [EMPTY, EMPTY, EMPTY, EMPTY],
      teraType: 0,
      trapped: false,
      order: [1, 0, 2, 3, 4, 5],
      position: 'near',
      taken: 6,
      back: false,
    })
  })

  it('opens no menu for a wait, a team request or a switch request that asks no switch', () => {
    const wait = { requestType: 'wait', rqid: 1 } as Protocol.Request
    expect(chooseOf(wait, ORDER)).toBeUndefined()
    const none = { ...request, requestType: 'switch', forceSwitch: [false] } as Protocol.Request
    expect(chooseOf(none, ORDER)).toBeUndefined()
    const team = { ...request, requestType: 'team' } as Protocol.Request
    expect(chooseOf(team, ORDER)).toBeUndefined()
  })
})

// Scene: Magikarp led at level 1 and fainted, and Pawmot, which came in for it, used Revival
// Blessing. Showdown asks for the fainted Pokémon, which the game's list for reviving takes.
it('opens the list for reviving for Revival Blessing (#231)', () => {
  const game = new Gen9Game({
    p1: [setOf('Magikarp', ['Splash'], 1), setOf('Pawmot', ['Splash', 'Revival Blessing'])],
    p2: [setOf('Snorlax', ['Tackle'])],
  })
  game.choose('team 12', 'team 1')
  game.choose('move 1', 'move 1')
  expect(chooseOf(requestOf(game), [0, 1])?.menu).toBe('switch')
  expect(asksRevival(requestOf(game))).toBe(false)
  game.choose('switch 2')
  expect(asksRevival(requestOf(game))).toBe(false)
  game.choose('move 2', 'move 1')
  expect(requestOf(game).requestType).toBe('switch')
  expect(asksRevival(requestOf(game))).toBe(true)
  expect(chooseOf(requestOf(game), [1, 0])).toMatchObject({
    menu: 'revive',
    order: [1, 0, 2, 3, 4, 5],
    trapped: false,
  })
})
