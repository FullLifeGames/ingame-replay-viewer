// The ops of #146 that need no battler out: PRINT_WAIT and TERRAIN, the first ops from 0x20 on,
// which are free by rule (D6), and the background fade, a free ANIM like the weathers'. Attract's
// hearts close the file: an ANIM of #146 that needs its battler out.
import { describe, expect, it } from 'vitest'

import { encodeInstruction } from './encode'
import type { Instruction } from './instructions'

describe('encodeInstruction, the free ops of #146', () => {
  it('encodes PRINT_WAIT as op 0x20 and the wait, none as 5', () => {
    expect(encodeInstruction({ op: 'printWait', wait: 'none' })).toEqual([0x20, 1, 5])
    expect(encodeInstruction({ op: 'printWait', wait: 'med' })).toEqual([0x20, 1, 2])
  })

  it('encodes TERRAIN as op 0x21 and the terrain, none as 0', () => {
    expect(encodeInstruction({ op: 'terrain', terrain: 'none' })).toEqual([0x21, 1, 0])
    expect(encodeInstruction({ op: 'terrain', terrain: 'electric' })).toEqual([0x21, 1, 1])
    expect(encodeInstruction({ op: 'terrain', terrain: 'psychic' })).toEqual([0x21, 1, 4])
  })

  it('encodes the background fade as ANIM 20', () => {
    const restoreBg: Instruction = { op: 'anim', side: 'near', anim: 'restoreBg' }
    expect(encodeInstruction(restoreBg)).toEqual([0x0d, 2, 0, 20])
  })

  it("encodes Attract's hearts as ANIM 21", () => {
    const hearts: Instruction = { op: 'anim', side: 'far', anim: 'infatuation' }
    expect(encodeInstruction(hearts)).toEqual([0x0d, 2, 1, 21])
  })

  it('encodes the confusion animation as ANIM 22', () => {
    const duck: Instruction = { op: 'anim', side: 'near', anim: 'confusion' }
    expect(encodeInstruction(duck)).toEqual([0x0d, 2, 0, 22])
  })
})
