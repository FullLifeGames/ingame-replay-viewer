import { describe, expect, it } from 'vitest'

import { PRNG } from '@pkmn/sim'

import { setOf, startedBattle } from '../src/gen5/backend/live-testing'
import { actFor, optionsOf } from './gen5-live-acts'

const FOES = ['Steelix', 'Blissey'].map((species) => setOf(species, ['Splash']))

/** p1's request after its Dragonite used move `place` of `moves` on turn 1. */
function afterMove(moves: readonly string[], place: number) {
  const team = [setOf('Dragonite', moves), setOf('Skarmory', ['Roost'])]
  const { game } = startedBattle({ p1: team, p2: FOES })
  game.battle.choose('p1', `move ${String(place)}`)
  game.battle.choose('p2', 'move 1')
  game.battle.sendUpdates()
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('p1 has no move to pick')
  return request
}

const state = () => ({
  planned: new Set(['firstClose'] as const),
  turn: 2,
  prng: new PRNG('1,2,3,4'),
})

// Scene: Dragonite must recharge, and Showdown lists the one move "recharge" (#199).
describe('the run at a recharge turn', () => {
  const request = afterMove(['Roost', 'Hyper Beam'], 2)

  it("picks the game's first move", () => {
    expect(optionsOf(request)).toEqual([
      { choice: 'move 1', game: { kind: 'move', place: 0 }, id: 'recharge' },
    ])
  })

  it('expects no refusal, as any move answers it', () => {
    expect(actFor(request, 'turn', state()).kind).toBe('pick')
  })
})

// Scene: Dragonite is locked into Outrage, and the run picks Roost first.
it('expects the refusal of another move than the locked one', () => {
  const request = afterMove(['Roost', 'Outrage'], 2)
  expect(actFor(request, 'turn', state())).toMatchObject({
    kind: 'refused',
    first: { kind: 'move', place: 0 },
    option: { choice: 'move 1', game: { kind: 'move', place: 1 } },
  })
})
