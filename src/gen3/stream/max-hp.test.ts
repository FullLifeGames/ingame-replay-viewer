// MAX_HP (#218): a party slot's new maximum and its HP, before the op that shows them. The order
// cases that replay_refuse_order.c shares are in order-free-testing.ts.
import { describe, expect, it } from 'vitest'

import { Gen3Error } from '../errors'
import { decodeStream } from './decode'
import { encodeInstruction, encodeStream } from './encode'
import type { Instruction } from './instructions'
import { AFTER_LEADS, doubleOf, DOUBLE_LEADS, LEADS, streamOf, streamWithLeads } from './testing'

const END: Instruction = { op: 'end', outcome: 'tie' }

const maxHpOf = (operands: Partial<Extract<Instruction, { op: 'maxHp' }>> = {}): Instruction => ({
  op: 'maxHp',
  side: 'near',
  slot: 1,
  maxHp: 582,
  hp: 400,
  ...operands,
})

/** Decoding the leads, a MAX_HP and END, the bytes from operand `at` of the MAX_HP set. */
function patched(at: number, values: readonly number[]) {
  const bytes = encodeStream(streamWithLeads([maxHpOf(), END]))
  bytes.set(values, AFTER_LEADS + 2 + at)
  return () => decodeStream(bytes)
}

describe('MAX_HP (#218)', () => {
  it('is op 0x23 with the position, the slot, the maximum and the HP', () => {
    expect(encodeInstruction(maxHpOf({ side: 'far' }))).toEqual([
      0x23, 6, 1, 1, 0x46, 0x02, 0x90, 0x01,
    ])
  })

  it('reads back for a slot on the field, on the bench and at a right position', () => {
    const bench = streamWithLeads([maxHpOf(), maxHpOf({ side: 'far', slot: 5, hp: 0 }), END])
    expect(decodeStream(encodeStream(bench))).toEqual(bench)
    const right = doubleOf([...DOUBLE_LEADS, maxHpOf({ side: 'farRight' }), END])
    expect(decodeStream(encodeStream(right))).toEqual(right)
  })

  it('takes a maximum of 1 to 0x7FFE and refuses 0 and 0x7FFF, read or written', () => {
    for (const maxHp of [1, 0x7ffe]) {
      expect(() => encodeInstruction(maxHpOf({ maxHp }))).not.toThrow()
      const read = patched(2, [maxHp & 0xff, maxHp >> 8])()
      expect(read.instructions[LEADS.length]).toEqual(maxHpOf({ maxHp }))
    }
    for (const maxHp of [0, 0x7fff, 0xffff]) {
      expect(() => encodeInstruction(maxHpOf({ maxHp }))).toThrow(Gen3Error)
      expect(patched(2, [maxHp & 0xff, maxHp >> 8])).toThrow(/maxHp maxHp \d+ is outside 1/)
    }
  })

  // The ROM keeps the HP at the maximum, as it does for every other HP of the stream.
  it('takes an HP above the maximum', () => {
    expect(patched(4, [0xff, 0xff])().instructions[LEADS.length]).toEqual(maxHpOf({ hp: 0xffff }))
  })

  it('refuses a slot with no Pokémon, a slot past the party and a right position in a single', () => {
    const empty = streamWithLeads([maxHpOf({ slot: 2 }), END])
    expect(() => encodeStream(empty)).toThrow(
      "the stream's instruction 4, MAX_HP, names slot 3 of the near left position's party, which holds no Pokémon",
    )
    expect(patched(1, [2])).toThrow(/MAX_HP, names slot 3/)
    expect(patched(1, [6])).toThrow(/maxHp slot 6 is no party slot/)
    expect(patched(0, [2])).toThrow(/which a single lacks/)
  })

  it('refuses another size', () => {
    const bytes = encodeStream(streamOf([maxHpOf(), END]))
    const at = AFTER_LEADS - LEADS.flatMap(encodeInstruction).length
    bytes[at + 1] = 5
    expect(() => decodeStream(bytes)).toThrow(/maxHp has size 5, not 6/)
  })
})
