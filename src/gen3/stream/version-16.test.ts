// What version 16 adds to the stream: the primal weathers with the winds' animation (#227) and the
// flush flag of ITEM_POP_UP (#228). header.test.ts holds the bytes of version 15 beside it.
import { describe, expect, it } from 'vitest'

import { decodeStream } from './decode'
import { encodeInstruction, encodeStream } from './encode'
import type { Instruction, Weather } from './instructions'
import { AFTER_LEADS, streamOf, streamWithLeads } from './testing'

describe('the primal weathers (#227)', () => {
  it('encodes heavy rain, harsh sunlight and strong winds as WEATHER 6 to 8', () => {
    const bytes = (weather: Weather) => encodeInstruction({ op: 'weather', weather })
    expect(bytes('heavyRain')).toEqual([0x0e, 1, 6])
    expect(bytes('harshSun')).toEqual([0x0e, 1, 7])
    expect(bytes('strongWinds')).toEqual([0x0e, 1, 8])
  })

  it('encodes the animation of the strong winds as ANIM 24', () => {
    const winds: Instruction = { op: 'anim', side: 'far', anim: 'strongWinds' }
    expect(encodeInstruction(winds)).toEqual([0x0d, 2, 1, 24])
  })

  it('reads each weather back, and the winds with no battler out, as after a double KO', () => {
    const stream = streamOf([
      { op: 'weather', weather: 'heavyRain' },
      { op: 'weather', weather: 'harshSun' },
      { op: 'weather', weather: 'strongWinds' },
      { op: 'anim', side: 'near', anim: 'strongWinds' },
      { op: 'end', outcome: 'tie' },
    ])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })
})

describe('the flush flag of ITEM_POP_UP (#228)', () => {
  it('writes the flag last, 1 to empty the text box first and 0 to leave its line', () => {
    const popUp = (flush: boolean): Instruction => ({
      op: 'itemPopUp',
      side: 'near',
      item: 234,
      flush,
    })
    expect(encodeInstruction(popUp(true))).toEqual([0x12, 4, 0, 234, 0, 1])
    expect(encodeInstruction(popUp(false))).toEqual([0x12, 4, 0, 234, 0, 0])
  })
})

describe('decodeStream, past the last value of version 16', () => {
  const popUp: Instruction = { op: 'itemPopUp', side: 'near', item: 1, flush: false }
  const winds: Instruction = { op: 'anim', side: 'near', anim: 'strongWinds' }
  const cases: { value: string; instruction: Instruction; bytes: number[]; message: RegExp }[] = [
    {
      value: 'WEATHER 9',
      instruction: { op: 'weather', weather: 'strongWinds' },
      bytes: [9],
      message: /weather weather 9 is not in/,
    },
    { value: 'ANIM 25', instruction: winds, bytes: [0, 25], message: /anim anim 25 is not in/ },
    {
      value: 'an ITEM_POP_UP flag of 2',
      instruction: popUp,
      bytes: [0, 1, 0, 2],
      message: /itemPopUp flush/,
    },
  ]
  it.each(cases)('refuses $value, as the ROM does', ({ instruction, bytes, message }) => {
    const stream = encodeStream(streamWithLeads([instruction, { op: 'end', outcome: 'tie' }]))
    expect(() => decodeStream(stream)).not.toThrow()
    stream.set(bytes, AFTER_LEADS + 2)
    expect(() => decodeStream(stream)).toThrow(message)
  })
})
