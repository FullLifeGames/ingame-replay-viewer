import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { asksRevival } from '../live/revival'
import { chooseOf } from './live-choose'
import { beginLive, nextPart } from './live'
import { countPp, lastPp, NO_PP_SEEN, ppAfter, ppNow } from './live-pp'
import { LiveScripts } from './live-script'
import { Gen9Game, setOf } from './live-sim-testing'
import { NO_GIMMICK } from './stream/choose'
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
    const steel = { gimmick: 'tera', gimmickValue: typeOf('Steel'), gigantamax: false }
    expect(chooseOf(edited(request, { canTerastallize: 'Steel' }), ORDER)).toMatchObject(steel)
    const none = edited(request, {})
    delete none.active[0]?.canTerastallize
    expect(chooseOf(none, ORDER)).toMatchObject(NO_GIMMICK)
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
      ...NO_GIMMICK,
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

// Scene: Dragonite uses Outrage against a Skarmory with Pressure, which takes 2 PP for the one use.
it('opens a locked move against Pressure with the PP that Showdown has (#271)', () => {
  const near = [setOf('Dragonite', ['Outrage'])]
  const far = [{ ...setOf('Skarmory', ['Splash']), ability: 'Pressure' }]
  const game = new Gen9Game({ p1: near, p2: far })
  game.choose('team 1', 'team 1')
  const scripts = new LiveScripts()
  const scriptNow = () => {
    const script = scripts.at(game.live.p1)
    if (script === undefined) throw new Error('no script')
    return script
  }
  const { stream } = beginLive(scriptNow(), requestOf(game) as Protocol.MoveRequest)
  game.choose('move 1', 'move 1')
  const locked = nextPart(stream, scriptNow(), requestOf(game))
  const last = locked?.stream.whole.at(-1)

  expect(last?.op === 'choose' && last.moves[0]).toMatchObject({ pp: 14, maxPp: 16 })
})

const DOUBLE_MOVES = ['Splash', 'Outrage', 'Hyper Beam', 'Psystrike']

// Scene: Scizor and Blissey lead a double with Snorlax and Gengar behind them. The list's rows are
// party slots 2, 0, 1, 3.
describe('CHOOSE for a place of a double (#251)', () => {
  const near = ['Scizor', 'Blissey', 'Snorlax', 'Gengar'].map((name) => setOf(name, DOUBLE_MOVES))
  const game = new Gen9Game({ p1: near, p2: near }, 'gen9doublescustomgame')
  game.choose('team 1234', 'team 1234')
  const request = requestOf(game) as Protocol.MoveRequest
  const order = [2, 0, 1, 3]
  const both = (left: object, right: object = {}): Protocol.MoveRequest =>
    ({
      ...request,
      active: [
        { ...request.active[0], canTerastallize: 'Steel', ...left },
        { ...request.active[1], canTerastallize: 'Water', ...right },
      ],
    }) as Protocol.MoveRequest
  const moved = { kind: 'move', slot: 0 } as const

  it('asks the left first, with nothing taken and no way back', () => {
    expect(chooseOf(both({}), order)).toMatchObject({
      position: 'near',
      taken: 6,
      back: false,
      gimmick: 'tera',
      gimmickValue: typeOf('Steel'),
      order: [2, 0, 1, 3, 4, 5],
    })
  })

  it('asks the right after the left’s pick, with its own moves and the way back', () => {
    const right = both({}, { moves: [{ name: 'U-turn', id: 'uturn', pp: 5, maxpp: 32 }] })
    const choose = chooseOf(right, order, { picks: [moved] })
    const water = { gimmick: 'tera', gimmickValue: typeOf('Water') }
    expect(choose).toMatchObject({ position: 'nearRight', back: true, ...water })
    expect(choose?.moves[0]).toEqual({ move: moveOf('U-turn').number, pp: 5, maxPp: 32 })
  })

  it('names the party slot that the left’s switch took', () => {
    const picks = [{ kind: 'switch', slot: 3 }] as const
    expect(chooseOf(both({}), order, { picks })?.taken).toBe(3)
    const first = [{ kind: 'switch', slot: 2 }] as const
    expect(chooseOf(both({}), order, { picks: first })?.taken).toBe(1)
  })

  it('offers the right no Tera once the left took it', () => {
    const picks = [{ ...moved, gimmick: 'terastallize' }] as const
    expect(chooseOf(both({}), order, { picks })).toMatchObject(NO_GIMMICK)
  })

  it('takes off the last PP seen what the log spent since, for a move shown without them', () => {
    const last = request.active[1]?.moves[1]
    const pp = last !== undefined && 'pp' in last ? last.pp : 0
    const move = moveOf('Outrage').number
    const known = (spent: number) =>
      countPp([{ slot: 0, index: 0, moves: ['outrage'] }], () => [spent], 9)
    const seen = ppAfter(NO_PP_SEEN, known(1), request, order)
    const locked = both({}, { moves: [{ name: 'Outrage', id: 'outrage' }] })
    const asked = { pp: ppNow(seen, known(3)), picks: [moved] }

    expect(pp).toBeGreaterThan(0)
    expect(lastPp(seen, 0, move)?.pp).toBe(pp)
    expect(chooseOf(locked, order, asked)?.moves[0]?.pp).toBe(pp - 2)
  })

  it('counts a locked move that no request showed from the log', () => {
    const counted = countPp([{ slot: 0, index: 0, moves: ['outrage'] }], () => [2], 9)
    const locked = both({}, { moves: [{ name: 'Outrage', id: 'outrage' }] })
    const asked = { pp: ppNow(NO_PP_SEEN, counted), picks: [moved] }

    expect(chooseOf(locked, order, asked)?.moves[0]).toMatchObject({ pp: 14, maxPp: 16 })
  })

  it('stands the right’s first move in for its recharge turn', () => {
    const tired = both({}, { moves: [{ name: 'Recharge', id: 'recharge' }] })
    expect(chooseOf(tired, order, { picks: [moved] })?.moves[0]?.move).toBe(moveOf('Splash').number)
  })

  it('passes over a fainted place, and offers no way back to it', () => {
    const fallen = structuredClone(request)
    Object.assign(fallen.side.pokemon[0] ?? {}, { fainted: true })
    const gone = { ...fallen, active: [null, fallen.active[1]] } as unknown as Protocol.MoveRequest
    expect(chooseOf(gone, order)).toMatchObject({ position: 'nearRight', back: false })
    expect(ppAfter(NO_PP_SEEN, new Map(), gone, order).size).toBeGreaterThan(0)
  })

  it('opens no menu once both places have their pick', () => {
    expect(chooseOf(request, order, { picks: [moved, moved] })).toBeUndefined()
  })

  it('opens the right’s list alone for a switch forced there', () => {
    const forced = (forceSwitch: boolean[]) =>
      ({ ...request, requestType: 'switch', forceSwitch }) as unknown as Protocol.Request
    expect(chooseOf(forced([false, true]), order)).toMatchObject({
      menu: 'switch',
      position: 'nearRight',
      back: false,
    })
    const second = { picks: [{ kind: 'switch', slot: 2 }] } as const
    expect(chooseOf(forced([true, true]), order, second)).toMatchObject({
      menu: 'switch',
      position: 'nearRight',
      taken: 1,
      back: true,
    })
  })
})

// Scene: National Dex keeps Return and Frustration, whose names and IDs carry their power in a
// request (`Return 102`, `frustration1`). Scizor leads Snorlax, both with the two of them.
describe('a move that the request names with its power (#252)', () => {
  const set = (name: string) => setOf(name, ['Return', 'Frustration'])
  const game = new Gen9Game(
    { p1: [set('Scizor'), set('Snorlax')], p2: [set('Mewtwo')] },
    'gen9nationaldex',
  )
  game.choose('team 12', 'team 1')
  const request = requestOf(game) as Protocol.MoveRequest
  const numbers = ['Return', 'Frustration'].map((name) => moveOf(name).number)

  it('names them so', () => {
    expect(request.active[0]?.moves.map(({ name }) => name)).toEqual([
      'Return 102',
      'Frustration 1',
    ])
    expect(request.side.pokemon[0]?.moves).toEqual(['return102', 'frustration1'])
  })

  it('opens the menu with both', () => {
    const moves = chooseOf(request, [0, 1])?.moves.slice(0, 2)
    expect(moves?.map(({ move }) => move)).toEqual(numbers)
  })

  it('keeps their PP', () => {
    const seen = ppAfter(NO_PP_SEEN, new Map(), request, [0, 1])
    for (const number of numbers)
      expect(lastPp(seen, 0, number)).toMatchObject({ pp: 32, maxPp: 32 })
  })

  it('opens a recharge turn whose first move is one of them', () => {
    const tired = edited(request, { moves: [{ name: 'Recharge', id: 'recharge' }] })
    expect(chooseOf(tired, [0, 1])?.moves[0]?.move).toBe(numbers[0])
  })
})
