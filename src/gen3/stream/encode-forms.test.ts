// FORM_CHANGE and MEGA_EVOLVE, the two ops that give a mon a species: their operands and the
// species range they share. FORM_CHANGE carries the look and the lasting mark since #171.
import { describe, expect, it } from 'vitest'

import { Gen3Error } from '../errors'
import counts from '../tables/counts.json'
import { encodeInstruction } from './encode'
import type { Instruction } from './instructions'

describe('encodeInstruction, the form ops', () => {
  it('encodes FORM_CHANGE as the side, a two-byte species, the look and the lasting mark', () => {
    const change: Instruction = {
      op: 'formChange',
      side: 'far',
      species: 0x041b,
      look: 'disguise',
      lasting: true,
    }
    expect(encodeInstruction(change)).toEqual([0x15, 5, 1, 0x1b, 0x04, 1, 1])
    const looks = (['primal', 'ultraBurst', 'powerConstruct'] as const).map((look) =>
      encodeInstruction({ ...change, look }).at(5),
    )
    expect(looks).toEqual([3, 4, 5])
    const silent: Instruction = { ...change, look: 'none', lasting: false }
    expect(encodeInstruction(silent)).toEqual([0x15, 5, 1, 0x1b, 0x04, 2, 0])
  })

  it('takes the species 1 to NUM_SPECIES - 1 of FORM_CHANGE and MEGA_EVOLVE and refuses 0 and NUM_SPECIES', () => {
    const change = (species: number): Instruction => ({
      op: 'formChange',
      side: 'near',
      species,
      look: 'change',
      lasting: false,
    })
    const mega = (species: number): Instruction => ({ op: 'megaEvolve', side: 'near', species })
    for (const make of [change, mega]) {
      const length = encodeInstruction(make(1)).length
      expect(encodeInstruction(make(counts.NUM_SPECIES - 1))).toHaveLength(length)
      expect(() => encodeInstruction(make(0))).toThrow(Gen3Error)
      expect(() => encodeInstruction(make(counts.NUM_SPECIES))).toThrow(Gen3Error)
    }
  })
})
