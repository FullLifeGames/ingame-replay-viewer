// The header since version 15 (#218, #219): the flag of the HP numbers, the background, the reserved
// bytes, and the proof that nothing behind the header moved. decode.test.ts and encode.test.ts
// hold the fields that version 14 had already.
import { describe, expect, it } from 'vitest'

import { crc32 } from '../../patch/crc32'
import { replayScript } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { Gen3Error } from '../errors'
import { decodeStream } from './decode'
import { encodeStream } from './encode'
import { BACKGROUND, OP, STREAM, STREAM_FLAG, STREAM_OFFSET } from './format'
import type { Background, Instruction, Stream } from './instructions'
import { CHOOSE_TURN, rawBytes, streamOf, streamWithLeads } from './testing'

const END: Instruction = { op: 'end', outcome: 'tie' }

/** Decoding a stream of END alone with one byte of its header set. */
function patched(at: number, value: number) {
  const bytes = encodeStream(streamOf([END]))
  bytes[at] = value
  return () => decodeStream(bytes)
}

const readBack = (stream: Stream) => decodeStream(encodeStream(stream))

/**
 * The bytes behind the header with each ITEM_POP_UP in its size of version 15 and no PAUSE, and
 * the flags.
 */
function withoutFlushFlags(bytes: Uint8Array): { flags: number[]; older: Uint8Array } {
  const flags: number[] = []
  const older = [...bytes.subarray(STREAM.trainersOffset, STREAM.tablesEnd)]
  for (let at: number = STREAM.tablesEnd; at < bytes.length;) {
    const [op = 0, size = 0] = bytes.subarray(at, at + 2)
    const operands = [...bytes.subarray(at + 2, at + 2 + size)]
    if (op === OP.itemPopUp) flags.push(operands.pop() ?? NaN)
    if (op !== OP.pause) older.push(op, operands.length, ...operands)
    at += 2 + size
  }
  return { flags, older: Uint8Array.from(older) }
}

describe('the bytes behind the header', () => {
  // The checksum is of the stream versions 14 and 15 wrote for this replay, from its tables on,
  // with its PAUSE ops taken out: the pauses are the translation's timing, which #228 changed.
  // Version 16 writes one byte more per ITEM_POP_UP, its flush flag, and the replay holds 33.
  it('stay as version 14 wrote them for 994052, but for flush flags and pauses', () => {
    const { bytes } = buildGen3Stream(replayScript('smogtours-gen3ou-994052'))
    const { flags, older } = withoutFlushFlags(bytes)
    expect(flags).toEqual(Array<number>(33).fill(1))
    expect([older.length, crc32(older)]).toEqual([6679, 0xfc6cead1])
  })
})

describe('the header of version 16', () => {
  it('has 20 bytes, the background at 0x10 and three reserved bytes of 0', () => {
    const bytes = encodeStream({ ...streamOf([END]), background: 'rayquaza' })
    expect([STREAM.version, STREAM.headerSize, STREAM.trainersOffset]).toEqual([16, 0x14, 0x14])
    expect([STREAM.monsOffset, STREAM.tablesEnd]).toEqual([0x44, 0x164])
    expect([STREAM_OFFSET.background, STREAM_OFFSET.reserved]).toEqual([0x10, 0x11])
    expect([...bytes.subarray(0x10, 0x14)]).toEqual([22, 0, 0, 0])
  })

  it('writes the Frontier and no HP numbers for a stream that names neither', () => {
    const bytes = encodeStream(streamOf([END]))
    expect([bytes[STREAM_OFFSET.background], bytes[STREAM_OFFSET.flags]]).toEqual([10, 0])
    expect(readBack({ ...streamOf([END]), background: 'frontier', hpNumbers: false })).toEqual(
      streamOf([END]),
    )
  })
})

describe('the background (#219)', () => {
  it('reads back each of the 23, numbered from 0 without a gap', () => {
    const names = Object.keys(BACKGROUND) as Background[]
    expect(names.map((name) => BACKGROUND[name])).toEqual(Array.from({ length: 23 }, (_, n) => n))
    for (const background of names) {
      const read = readBack({ ...streamOf([END]), background })
      expect([background, read.background ?? 'frontier']).toEqual([background, background])
    }
  })

  it('refuses a number past the last one, read or written', () => {
    expect(patched(STREAM_OFFSET.background, 22)().background).toBe('rayquaza')
    expect(patched(STREAM_OFFSET.background, 23)).toThrow(/background 23 is not in its enum/)
    const soaring = { ...streamOf([END]), background: 'soaring' as Background }
    expect(() => encodeStream(soaring)).toThrow(Gen3Error)
  })
})

describe('the reserved bytes', () => {
  it.each([0x11, 0x12, 0x13])('refuses a value other than 0 at byte %i', (at) => {
    expect(patched(at, 1)).toThrow(/reserved/)
  })
})

describe('the flag of the HP numbers (#218)', () => {
  const live = { ...streamWithLeads([CHOOSE_TURN]), live: true }

  it('writes bit 1 beside the live flag and reads it back', () => {
    const numbers = { ...streamOf([END]), hpNumbers: true }
    expect(encodeStream(numbers)[STREAM_OFFSET.flags]).toBe(STREAM_FLAG.hpNumbers)
    expect(STREAM_FLAG.hpNumbers).toBe(2)
    expect(readBack(numbers)).toEqual(numbers)
    expect(encodeStream({ ...live, hpNumbers: true })[STREAM_OFFSET.flags]).toBe(3)
    expect(readBack({ ...live, hpNumbers: true })).toEqual({ ...live, hpNumbers: true })
    expect(readBack(live)).toEqual(live)
  })

  it('refuses bit 2, the first one with no name', () => {
    expect(patched(STREAM_OFFSET.flags, 4)).toThrow(/stream flags 4 are unknown/)
    expect(patched(STREAM_OFFSET.flags, 6)).toThrow(/stream flags 6 are unknown/)
  })

  it('stays in the bytes a spec builds past the checks', () => {
    expect(rawBytes({ ...live, hpNumbers: true })[STREAM_OFFSET.flags]).toBe(3)
    expect(rawBytes({ ...streamOf([END]), hpNumbers: true })[STREAM_OFFSET.flags]).toBe(2)
  })
})
