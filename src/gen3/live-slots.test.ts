import { describe, expect, it } from 'vitest'

import { broughtOf, inSlots, slotOf } from './live-slots'
import type { Instruction } from './stream/instructions'
import { LAYOUT } from './stream/instructions'

/** The team members 2, 3 and 5 of six came along, the request's leads first. */
const BROUGHT = broughtOf([3, 5, 2])

/** The ops that name a party slot, as LAYOUT gives their operands. */
const SLOT_OPS = Object.entries(LAYOUT).flatMap(([op, fields]) =>
  fields.some(([, kind]) => kind === 'slot') ? [op] : [],
)

const slotOp = (op: string, side: string, slot: number) =>
  ({ op, side, slot }) as unknown as Instruction

describe('the near party slots of a live battle (#251)', () => {
  it('holds the brought Pokémon without holes, in ascending team index', () => {
    expect(BROUGHT).toEqual([2, 3, 5])
    expect([2, 3, 5].map((index) => slotOf(BROUGHT, index))).toEqual([0, 1, 2])
  })

  it('stops by name on a team member that did not come along', () => {
    expect(() => slotOf(BROUGHT, 0)).toThrow('the request brings no team member 0')
  })

  it('knows each op that names a party slot, so none slips by the map', () => {
    // MON and SET name a slot too, and come from the page with the game's slot already.
    expect(SLOT_OPS.toSorted()).toEqual([
      'disguise',
      'illusionOff',
      'item',
      'maxHp',
      'sendOut',
      'status',
      'switchIn',
    ])
    const named = Object.values(LAYOUT).flatMap((fields) =>
      fields.filter(([name]) => name.toLowerCase().includes('slot')),
    )
    expect(named.map(([, kind]) => kind)).toEqual(named.map(() => 'slot'))
  })

  it('writes each near slot as its party slot, at both near positions', () => {
    for (const op of SLOT_OPS) {
      for (const side of ['near', 'nearRight']) {
        expect(inSlots([slotOp(op, side, 5)], BROUGHT)).toEqual([slotOp(op, side, 2)])
      }
    }
  })

  it('leaves the far side and the ops with no slot', () => {
    const others: Instruction[] = [
      slotOp('sendOut', 'far', 5),
      slotOp('item', 'farRight', 0),
      { op: 'faint', side: 'near' },
      { op: 'print', text: 'Go!' },
    ]
    expect(inSlots(others, BROUGHT)).toEqual(others)
  })

  it('is the identity with the whole team', () => {
    const ops = [slotOp('switchIn', 'near', 4)]
    expect(inSlots(ops, broughtOf([3, 0, 1, 2, 5, 4]))).toBe(ops)
  })
})
