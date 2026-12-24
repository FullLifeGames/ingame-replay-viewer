import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { gen5Move } from './backend/names'
import { BATTLE } from './battle-mons.fixtures'
import { type CopiedMoves, type Front, menuMoves, moveWrites } from './live-moves'

// The numbers of the game are the fixtures' invented ones, and the Pokémon's address is made up.
const MON = 0x02011000

/** Starmie's request, its moves with `active`'s PP, or `more` in place of a request for a move. */
function request(active: readonly object[], more: object = {}): Protocol.Request {
  const moves = ['hydropump', 'rapidspin', 'hiddenpowerfire', 'return102']
  const pokemon = [{ ident: 'p1: Starmie', moves, fainted: false }]
  const asked = { requestType: 'move', active: [{ moves: active }], side: { pokemon }, rqid: 7 }
  return { ...asked, ...more } as unknown as Protocol.Request
}

/** The active list as Showdown sends it: every move with its PP, Hidden Power with its type and
 * power, Return with its power. */
const ACTIVE = [
  { move: 'Hydro Pump', id: 'hydropump', pp: 7, maxpp: 8 },
  { move: 'Rapid Spin', id: 'rapidspin', pp: 64, maxpp: 64 },
  { move: 'Hidden Power Fire 70', id: 'hiddenpowerfire70', pp: 24, maxpp: 24 },
  { move: 'Return 102', id: 'return102', pp: 0, maxpp: 32 },
]

const STARMIE: Front = {
  monId: 9,
  species: 'Starmie',
  held: [
    { move: gen5Move('Hydro Pump'), maxPp: 8 },
    { move: gen5Move('Rapid Spin'), maxPp: 64 },
    { move: gen5Move('Hidden Power'), maxPp: 24 },
    { move: gen5Move('Return'), maxPp: 32 },
  ],
}

describe('menuMoves for a Pokémon with its own moves', () => {
  // Scene: before each turn's menu but the first, the front's PP must show Showdown's numbers.
  it("sets each of the front's moves to the request's PP, by the move's place", () => {
    const { pp, copies } = menuMoves(request(ACTIVE), [STARMIE])
    expect(pp.flat().map(({ command, args }) => `${command} ${args.join(',')}`)).toEqual([
      'SC_OP_SUBTRACT_PP 9,0,8',
      'SC_OP_ADD_PP 9,0,7',
      'SC_OP_SUBTRACT_PP 9,1,64',
      'SC_OP_ADD_PP 9,1,64',
      'SC_OP_SUBTRACT_PP 9,2,24',
      'SC_OP_ADD_PP 9,2,24',
      'SC_OP_SUBTRACT_PP 9,3,32',
    ])
    expect(copies).toEqual([])
  })

  it('sets nothing for a locked list with no PP, or a request for no move', () => {
    const none = { pp: [], copies: [] }
    expect(menuMoves(request([{ move: 'Outrage', id: 'outrage' }]), [STARMIE])).toEqual(none)
    expect(menuMoves(request([], { requestType: 'switch' }), [STARMIE])).toEqual(none)
    expect(menuMoves(undefined, [STARMIE])).toEqual(none)
  })
})

describe('menuMoves for a Pokémon with other moves', () => {
  // Scene: a foe of a Custom Game brought a move of a later generation, and Ditto copied it.
  it('stops by name on a move that Gen 5 lacks', () => {
    const pokemon = [{ ident: 'p1: Starmie', moves: ['moonblast'], fainted: false }]
    const moonblast = [{ move: 'Moonblast', id: 'moonblast', pp: 5, maxpp: 5 }]
    expect(() => menuMoves(request(moonblast, { side: { pokemon } }), [STARMIE])).toThrow(
      /moonblast/,
    )
  })

  // Scene: the player's set holds Hydro Pump with fewer PP Ups than the party was given.
  it('writes a slot whose most PP differ from the party’s', () => {
    const [pump, ...rest] = ACTIVE
    const { pp, copies } = menuMoves(request([{ ...pump, pp: 4, maxpp: 5 }, ...rest]), [STARMIE])
    expect(copies).toEqual([
      {
        ...{ monId: 9, species: 'Starmie', count: 4 },
        slots: [{ slot: 0, move: gen5Move('Hydro Pump'), pp: 4, maxPp: 5 }],
      },
    ])
    expect(pp).toHaveLength(3)
  })
})

/** The value that `writes` leave in the field of `size` bytes at `address`. */
function left(writes: ReturnType<typeof moveWrites>, address: number, size: number) {
  const found = writes.flatMap((write) => {
    if (write.kind !== 'bytes' || write.address !== address || write.bytes.length !== size)
      return []
    return [write.bytes.reduceRight((value, byte) => value * 256 + byte, 0)]
  })
  return found.length === 1 ? found[0] : undefined
}

describe('menuMoves for a Pokémon with Imposter', () => {
  // Scene: the game's own entry played the leading Ditto's Imposter, which failed on Showdown: the
  // request lists Ditto's own move, and the game's slots hold the foe's.
  it('writes its own move too, linked, and empties every slot past it', () => {
    const own = [{ move: gen5Move('Transform'), maxPp: 16 }]
    const ditto: Front = { monId: 9, species: 'Ditto', held: own }
    const pokemon = [
      { ident: 'p1: Ditto', moves: ['transform'], fainted: false, baseAbility: 'imposter' },
    ]
    const active = [{ move: 'Transform', id: 'transform', pp: 15, maxpp: 16 }]
    const { pp, copies } = menuMoves(request(active, { side: { pokemon } }), [ditto])
    expect(pp).toHaveLength(1)
    expect(copies[0]).toMatchObject({ count: 1, all: true })
    expect(copies[0]?.slots).toEqual([
      { slot: 0, move: gen5Move('Transform'), pp: 15, maxPp: 16, own: true },
    ])
    const [copy] = copies
    if (copy === undefined) throw new Error('no write')
    const writes = moveWrites(BATTLE, MON, copy)
    const values = (field: string) =>
      writes.flatMap((write) =>
        write.kind === 'bytes' && write.field === field ? [write.bytes[0]] : [],
      )
    expect(values('linked')).toEqual([1, 0, 0, 0])
    expect(values('surface.id').slice(1)).toEqual([0, 0, 0])
  })
})

describe('moveWrites', () => {
  const surf = { slot: 2, move: gen5Move('Surf'), pp: 3, maxPp: 5 }
  const copied: CopiedMoves = { monId: 9, species: 'Ditto', slots: [surf], count: 3 }

  /** `field` of the fixture's `layout`. */
  const placeOf = (layout: 'mon' | 'moveWork', field: string) => {
    const found = BATTLE[layout].fields[field]
    if (found === undefined) throw new Error(`the fixture has no ${field}`)
    return found
  }

  // Scene: the third slot of Ditto holds Surf; its true move and the other slots stay.
  it('writes the surface of the slot, unlinks it and sets the count', () => {
    const writes = moveWrites(BATTLE, MON, copied)
    const slot = MON + placeOf('mon', 'moves').offset + 2 * BATTLE.moveWork.size
    const of = (field: string) => {
      const { offset, size } = placeOf('moveWork', field)
      return left(writes, slot + offset, size)
    }
    expect({
      id: of('surface.id'),
      pp: of('surface.pp'),
      maxPp: of('surface.maxPP'),
      linked: of('linked'),
      truth: of('truth.id'),
    }).toEqual({ id: gen5Move('Surf'), pp: 3, maxPp: 5, linked: 0, truth: undefined })
    const { offset, size } = placeOf('mon', 'moveCount')
    expect(left(writes, MON + offset, size)).toBe(3)
    expect(writes).toHaveLength(5)
  })

  // Scene: a foe of a Custom Game holds five moves, and the Pokémon has four slots.
  it('stops by name on more moves than the Pokémon has slots', () => {
    expect(() => moveWrites(BATTLE, MON, { ...copied, count: 5 })).toThrow(/Ditto/)
  })
})
