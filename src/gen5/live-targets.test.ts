import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { aimsAt } from '../live/answer'
import type { Player } from '../script/types'
import { LIVE_TEAMS, startedBattle } from './backend/live-testing'
import { setupOf } from './backend/slots'
import { askedTarget, positionOf, targetOf } from './live-targets'
import { MENU_NUMBERS } from './menu.fixtures'

// The fixture's double: the player's client holds the third and the fifth position, the foe's the
// second and the fourth. The first position belongs to nobody in the battle's answers.
const DOUBLE = setupOf(MENU_NUMBERS.battle, true)
const [FAR_0, NEAR_0, FAR_1, NEAR_1] = [1, 2, 3, 4]

describe('targetOf', () => {
  it('counts the foes from 1 and the player’s places from -1', () => {
    expect([FAR_0, FAR_1, NEAR_0, NEAR_1].map((pos) => targetOf(DOUBLE, pos))).toEqual([
      1, 2, -1, -2,
    ])
  })

  it('goes back to the position', () => {
    expect([1, 2, -1, -2].map((target) => positionOf(DOUBLE, target))).toEqual([
      FAR_0,
      FAR_1,
      NEAR_0,
      NEAR_1,
    ])
  })

  it('refuses a position of neither side', () => {
    expect(() => targetOf(DOUBLE, 0)).toThrow(/neither the player’s nor the foe’s/)
    expect(() => targetOf(DOUBLE, 9)).toThrow(/neither the player’s nor the foe’s/)
  })
})

// Scene: the player aims at a foe, and Showdown's simulator names the Pokémon there by the same
// number, whichever side the player has.
describe.each(['p1', 'p2'] as const)('a target of %s', (near: Player) => {
  const { game } = startedBattle(LIVE_TEAMS, { near, format: 'gen5doublescustomgame' })
  const [side, foe] = near === 'p1' ? game.battle.sides : [...game.battle.sides].reverse()

  it('is the Pokémon the game shows at the position', () => {
    const user = side?.active[0]
    const named = [FAR_0, FAR_1, NEAR_0, NEAR_1].map((pos) => user?.getAtLoc(targetOf(DOUBLE, pos)))
    const inPlace = [foe?.active[0], foe?.active[1], side?.active[0], side?.active[1]]
    expect(named.map((mon) => mon?.fullname)).toEqual(inPlace.map((mon) => mon?.fullname))
    expect(new Set(named.map((mon) => mon?.fullname)).size).toBe(4)
  })
})

describe('askedTarget', () => {
  const { request } = startedBattle(LIVE_TEAMS, { format: 'gen5doublescustomgame' })
  const aims = (at: Protocol.MoveRequest, place: number, slot: number) => aimsAt(at, place, slot)

  it('keeps the target of a move Showdown asks about', () => {
    expect(aims(request, 0, 0)).not.toEqual([])
    expect(askedTarget(DOUBLE, aims(request, 0, 0), FAR_1)).toBe(2)
    expect(askedTarget(DOUBLE, aims(request, 1, 0), NEAR_0)).toBe(-1)
  })

  // Scene: the game gives every move in a single its target, and Struggle one in a double (D8).
  it('drops a target Showdown does not ask for', () => {
    expect(askedTarget(DOUBLE, aims(request, 1, 2), FAR_1)).toBeUndefined()
    const { request: single } = startedBattle(LIVE_TEAMS)
    expect(askedTarget(MENU_NUMBERS.battle.single, aims(single, 0, 0), 0)).toBeUndefined()
  })

  it('names none where the player chose none', () => {
    expect(askedTarget(DOUBLE, aims(request, 0, 0), undefined)).toBeUndefined()
  })
})
