import { describe, expect, it } from 'vitest'

import { Gen3Error } from '../errors'
import { decodeStream } from './decode'
import { encodeStream } from './encode'
import { STREAM_OFFSET } from './format'
import type { Instruction, Stream } from './instructions'
import { CHOOSE_TURN, DOUBLE_LEADS, doubleOf, rawBytes, streamOf, streamWithLeads } from './testing'

const END: Instruction = { op: 'end', outcome: 'nearWon' }

describe('a live stream (#192)', () => {
  it('writes the live flag at byte 7 and none for a replay (#192)', () => {
    const flags = (stream: Stream) => encodeStream(stream)[STREAM_OFFSET.flags]
    expect(flags(streamOf([END]))).toBe(0)
    const live = { ...streamOf([END]), live: true }
    expect([flags(live), encodeStream(live)[STREAM_OFFSET.battleType]]).toEqual([1, 0])
    expect(flags({ ...doubleOf([END]), live: false })).toBe(0)
  })

  it('encodes a live stream that ends with CHOOSE and refuses the other endings (#192)', () => {
    const choose = CHOOSE_TURN
    const held = (instructions: readonly Instruction[]) => ({
      ...streamWithLeads(instructions),
      live: true,
    })
    expect(() => encodeStream(held([choose]))).not.toThrow()
    expect(() => encodeStream(held([END]))).not.toThrow()
    expect(() => encodeStream(streamWithLeads([choose]))).toThrow(Gen3Error)
    expect(() => encodeStream(held([END, choose]))).toThrow(/END/)
    expect(() => encodeStream(held([choose, END, END]))).toThrow(/END/)
  })

  it('reads the live flag, a held CHOOSE end, in a single and in a double (#192, #251)', () => {
    const live = { ...streamWithLeads([CHOOSE_TURN]), live: true }
    expect(decodeStream(encodeStream(live))).toEqual(live)
    const ended = { ...streamWithLeads([END]), live: true }
    expect(decodeStream(encodeStream(ended))).toEqual(ended)
    expect(decodeStream(encodeStream(streamOf([END]))).live ?? false).toBe(false)
    const unflagged = rawBytes(streamWithLeads([CHOOSE_TURN]))
    expect(() => decodeStream(unflagged)).toThrow(/does not end with END/)
    const double = { ...doubleOf([...DOUBLE_LEADS, CHOOSE_TURN]), live: true }
    expect(decodeStream(encodeStream(double))).toEqual(double)
    const twice = rawBytes({ ...streamWithLeads([END, END]), live: true })
    expect(() => decodeStream(twice)).toThrow(/bytes after END/)
  })

  it('refuses a live stream that ends with neither CHOOSE nor END, encoded or decoded (#192)', () => {
    const turn: Instruction = { op: 'turn', number: 2 }
    const live = { ...streamWithLeads([turn]), live: true }
    expect(() => encodeStream(live)).toThrow(/ends with its one END/)
    expect(() => decodeStream(rawBytes(live))).toThrow(/does not end with END/)
  })
})

describe('a live part that ends with no menu (#265)', () => {
  const partEnd: Instruction = { op: 'partEnd' }
  const faint: Instruction = { op: 'faint', side: 'far' }
  const held = (instructions: readonly Instruction[]) => ({
    ...streamWithLeads(instructions),
    live: true,
  })

  it('ends a live stream with PART_END, and reads it back, at the end and between parts', () => {
    for (const stream of [held([faint, partEnd]), held([partEnd, END])]) {
      expect(decodeStream(encodeStream(stream))).toEqual(stream)
    }
  })

  it('refuses a replay that ends with PART_END, encoded or decoded', () => {
    const replay = streamWithLeads([faint, partEnd])
    expect(() => encodeStream(replay)).toThrow(/ends with its one END/)
    expect(() => decodeStream(rawBytes(replay))).toThrow(/does not end with END/)
  })

  it('refuses a PART_END right behind a PRINT_WAIT', () => {
    const waiting = held([{ op: 'printWait', wait: 'none' }, partEnd])
    expect(() => encodeStream(waiting)).toThrow(/stands before PART_END, not before a PRINT/)
    expect(() => decodeStream(rawBytes(waiting))).toThrow(/stands before PART_END/)
  })
})
