// MON in the state of a jump (#258), which builds a party slot as the game does.
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../stream/instructions'
import { streamWithLeads } from '../stream/testing'
import { readState } from './state'

const MAGNETON = 82
type Mon = Extract<Instruction, { op: 'mon' }>['mon']

describe('a slot that a MON builds anew', () => {
  it('holds the record with no item, also where an ITEM had named one', () => {
    const mon = { species: MAGNETON, maxHp: 100 } as Mon
    const stream = streamWithLeads([
      { op: 'item', side: 'far', slot: 2, item: 5 },
      { op: 'mon', side: 'far', slot: 2, mon },
    ])
    const { parties } = readState(stream, stream.instructions.length)
    expect(parties.far[2]).toMatchObject({ species: MAGNETON, hp: 100, item: 0 })
  })
})
