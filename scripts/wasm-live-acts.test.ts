import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { NearActor } from './wasm-live-acts.ts'
import { bagKeys, moveKeys } from './wasm-run-choose-keys.ts'

const TEAM = ['Great Tusk', 'Rillaboom', 'Corviknight']
const MOVES = ['Grassy Glide', 'Wood Hammer', 'Knock Off', 'U-turn']

interface Scene {
  readonly disabled?: readonly number[]
  readonly tera?: boolean
  readonly fainted?: readonly string[]
  readonly trapped?: boolean
}

/** A turn's request with Rillaboom on the field, in front of the request's list. */
function turn({ disabled = [], tera = false, fainted = [], trapped = false }: Scene = {}) {
  const moves = MOVES.map((name, at) => ({
    name,
    pp: 8,
    maxpp: 8,
    disabled: disabled.includes(at),
  }))
  const pokemon = ['Rillaboom', 'Great Tusk', 'Corviknight'].map((speciesForme, at) => ({
    speciesForme,
    active: at === 0,
    fainted: fainted.includes(speciesForme),
    moves: MOVES,
  }))
  const active = [{ moves, trapped, ...(tera ? { canTerastallize: 'Grass' } : {}) }]
  return { requestType: 'move', rqid: 1, active, side: { pokemon } } as unknown as Protocol.Request
}

const forced = (fainted: readonly string[]) => {
  const { side } = turn({ fainted: ['Rillaboom', ...fainted] }) as Protocol.MoveRequest
  return {
    requestType: 'switch',
    rqid: 2,
    forceSwitch: [true],
    side,
  } as unknown as Protocol.Request
}

describe('the near side’s seeded picks (#194)', () => {
  it('opens the Bag at its second turn, once', () => {
    const actor = new NearActor(TEAM, () => 0)
    expect(actor.act(turn())).toEqual({ kind: 'move', keys: moveKeys(0, false) })
    expect(actor.act(turn())).toEqual({ kind: 'bag', keys: bagKeys() })
    expect(actor.act(turn()).kind).toBe('move')
  })

  it('picks a move the Choice Band locks, once', () => {
    const actor = new NearActor(TEAM, () => 0)
    actor.act(turn())
    actor.act(turn())
    const locked = turn({ disabled: [1, 2, 3] })
    expect(actor.act(locked)).toEqual({ kind: 'locked', keys: moveKeys(1, false) })
    expect(actor.act(locked)).toEqual({ kind: 'move', keys: moveKeys(0, false) })
  })

  it('terastallizes only where the request offers it', () => {
    expect(new NearActor(TEAM, () => 0).act(turn({ tera: true })).keys.want.tera).toBe(true)
    expect(new NearActor(TEAM, () => 0).act(turn()).keys.want.tera).toBe(false)
  })

  it('names a switch by its row in the request and its slot in the team', () => {
    const { kind, keys } = new NearActor(TEAM, () => 0.9).act(turn())
    expect(kind).toBe('switch')
    expect(keys.want).toEqual({ end: 'switch', slot: 2, tera: false })
    expect(keys.keys.filter((press) => 'key' in press && press.key === 'DOWN')).toHaveLength(3)
  })

  it('sends in one of those left when a Pokémon fell', () => {
    const { kind, keys } = new NearActor(TEAM, () => 0.9).act(forced(['Great Tusk']))
    expect(kind).toBe('forced')
    expect(keys.want.slot).toBe(2)
  })

  it('refuses a request that leaves no pick', () => {
    const none = forced(['Great Tusk', 'Corviknight'])
    expect(() => new NearActor(TEAM, () => 0.5).act(none)).toThrow('no pick')
  })
})
