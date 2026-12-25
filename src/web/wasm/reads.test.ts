import { describe, expect, it } from 'vitest'

import header from '../../../rom/gen3/wasm/include/irv_wasm_read.h?raw'
import { readMon, readOutcome, readReadIds, readSlotAt } from './reads.ts'

const IDS = readReadIds(header)

// A module that answers from a table of party values and one outcome, as signed words, which is
// how WebAssembly hands a u32 to JavaScript.
function fakeReads(values: Record<string, number>, outcome = 0) {
  return {
    _IrvWasm_PartyValue: (side: number, slot: number, what: number) =>
      (values[`${String(side)}/${String(slot)}/${String(what)}`] ?? IDS.refused) | 0,
    _IrvWasm_Outcome: () => outcome,
  }
}

describe('the ids of the module’s reads (#194)', () => {
  it('come from irv_wasm_read.h: what a Pokémon holds, the refusal and the outcomes', () => {
    expect(IDS).toEqual({
      what: { species: 0, hp: 1, maxHp: 2, status: 3, level: 4 },
      refused: 0xffffffff,
      outcomes: { none: 0, nearWon: 1, farWon: 2, tie: 3 },
    })
  })

  it('refuse a header without one of them', () => {
    expect(() => readReadIds(header.replace('IRV_WASM_READ_MAX_HP', 'IRV_WASM_READ_ELSE'))).toThrow(
      'irv_wasm_read.h: IRV_WASM_READ_MAX_HP missing',
    )
  })
})

describe('reading a Pokémon of a party', () => {
  const mon = { '1/2/0': 445, '1/2/1': 60, '1/2/2': 100, '1/2/3': 0x80000001, '1/2/4': 100 }

  it('gives each value of its side and slot, unsigned', () => {
    expect(readMon(fakeReads(mon), IDS, 'far', 2)).toEqual({
      species: 445,
      hp: 60,
      maxHp: 100,
      status: 0x80000001,
      level: 100,
    })
  })

  it('throws on a value the module refuses', () => {
    expect(() => readMon(fakeReads(mon), IDS, 'near', 2)).toThrow(
      'the module refuses the species of the near side’s Pokémon 2',
    )
  })
})

describe('reading which Pokémon stands at a position (#252)', () => {
  // Scene: a double whose near right Pokémon fainted; the module gives the refusal as a signed word.
  const slots = [3, 0, -1, 5]
  const game = { _IrvWasm_SlotAt: (position: number) => slots[position] ?? -1 }

  it('gives the party slot, and nothing where the module refuses', () => {
    const read = [0, 1, 2, 3, 4].map((position) => readSlotAt(game, IDS, position))
    expect(read).toEqual([3, 0, undefined, 5, undefined])
  })
})

describe('reading the outcome', () => {
  it.each([
    [0, 'none'],
    [1, 'nearWon'],
    [2, 'farWon'],
    [3, 'tie'],
  ])('reads %i as %s', (value, name) => {
    expect(readOutcome(fakeReads({}, value), IDS)).toBe(name)
  })

  it('throws on an outcome the header does not name', () => {
    expect(() => readOutcome(fakeReads({}, 7), IDS)).toThrow('the module’s outcome 7 has no name')
  })
})
