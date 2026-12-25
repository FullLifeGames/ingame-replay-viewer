import { describe, expect, it } from 'vitest'

import { chooseBytes } from './choose'
import { type Choose, chooseStream, patchedTurn, turnWith } from './choose-testing'
import { decodeStream } from './decode'
import { encodeInstruction, encodeStream } from './encode'
import { CHOOSE_OFFSET, GIMMICK } from './format'
import type { Instruction } from './instructions'
import { CHOOSE_REVIVE, CHOOSE_SWITCH, streamWithLeads } from './testing'

const END: Instruction = { op: 'end', outcome: 'tie' }

describe('the gimmick of CHOOSE in the stream (#252)', () => {
  it.each([
    ['mega', 0],
    ['ultraBurst', 0],
    ['zMove', 0x01ff],
    ['dynamax', 0],
    ['tera', 20],
  ] as const)('writes %s with its value and reads it back', (gimmick, gimmickValue) => {
    const choose = turnWith({ gimmick, gimmickValue })
    const operands = encodeInstruction(choose).slice(2)
    expect(operands[CHOOSE_OFFSET.gimmick]).toBe(GIMMICK[gimmick])
    expect(operands.slice(CHOOSE_OFFSET.gimmickValue)).toEqual([
      gimmickValue & 0xff,
      gimmickValue >> 8,
      0,
    ])
    const stream = streamWithLeads([choose, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it('marks a Pokémon that can Gigantamax, also where the turn offers no gimmick', () => {
    const choose = turnWith({ gimmick: 'none', gimmickValue: 0, gigantamax: true })
    expect(encodeInstruction(choose).slice(-3)).toEqual([0, 0, 1])
    const stream = streamWithLeads([choose, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
    expect(() => decodeStream(patchedTurn(CHOOSE_OFFSET.gigantamax, [2]))).toThrow(
      'choose gigantamax 2 is not a flag',
    )
  })

  it.each<[string, Partial<Choose>]>([
    ['a gimmick', { gimmick: 'mega' }],
    ['the mark of a Gigantamax', { gigantamax: true }],
  ])("refuses %s at a list's CHOOSE", (_, change) => {
    for (const [list, name] of [
      [CHOOSE_SWITCH, 'switch'],
      [CHOOSE_REVIVE, 'revive'],
    ] as const) {
      const choose = { ...(list as Choose), ...change }
      expect(() => encodeInstruction(choose)).toThrow(
        `choose menu ${name} opens a list, which offers no gimmick`,
      )
      const operands = chooseBytes(list as Choose)
      operands[CHOOSE_OFFSET.gimmick] = GIMMICK[choose.gimmick]
      operands[CHOOSE_OFFSET.gigantamax] = choose.gigantamax ? 1 : 0
      expect(() => decodeStream(chooseStream(operands))).toThrow(
        `choose menu ${name} opens a list, which offers no gimmick`,
      )
    }
  })
})
