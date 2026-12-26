// The ops of version 20 (#258): MON fills or replaces a party slot, DISGUISE puts the player's
// Zoroark on the field as the Pokémon it copies, and SET gives a party slot its stats and moves.
// order-testing.ts holds the order cases that the C tests share.
import { describe, expect, it } from 'vitest'

import { decodeStream } from './decode'
import { encodeInstruction, encodeStream } from './encode'
import { MON, MON_OFFSET, OP, OP_SIZE, STREAM, STREAM_OFFSET } from './format'
import type { Instruction, Stream } from './instructions'
import { AFTER_LEADS, DUGTRIO, LEADS, rawBytes, streamOf, streamWithLeads } from './testing'

const END: Instruction = { op: 'end', outcome: 'tie' }
const URSHIFU = {
  ...DUGTRIO,
  species: 1131,
  level: 77,
  gender: 'female',
  nickname: 'Fist',
} as const

const mon = (side: 'near' | 'far', slot: number): Instruction => ({
  op: 'mon',
  side,
  slot,
  mon: URSHIFU,
})

const MOVES = [
  { move: 33, pp: 35, maxPp: 56 },
  { move: 52, pp: 0, maxPp: 40 },
  { move: 0, pp: 0, maxPp: 0 },
  { move: 0, pp: 0, maxPp: 0 },
] as const

const SET: Extract<Instruction, { op: 'set' }> = {
  op: 'set',
  side: 'near',
  slot: 1,
  stats: { atk: 301, def: 202, spe: 403, spa: 104, spd: 505 },
  moves: MOVES,
}

const DISGUISE: Instruction = { op: 'disguise', side: 'near', slot: 1 }
const out: Instruction = { op: 'withdraw', side: 'near' }
const back: Instruction = { op: 'switchIn', side: 'near', slot: 0, hp: 100, status: 'none' }

const live = (instructions: readonly Instruction[]): Stream => ({
  ...streamWithLeads(instructions),
  live: true,
})

/** `stream` is refused by the encoder and the decoder alike. */
const refusedBoth = (stream: Stream, why: RegExp) => {
  expect(() => encodeStream(stream)).toThrow(why)
  expect(() => decodeStream(rawBytes(stream))).toThrow(why)
}

/** The bytes of a live stream with `instruction` after the leads, `value` written at `at` of its
 * operands. */
const patched = (instruction: Instruction, at: number, value: number) => () => {
  const bytes = encodeStream(live([instruction, END]))
  bytes[AFTER_LEADS + 2 + at] = value
  return decodeStream(bytes)
}

it('is version 20', () => {
  expect(STREAM.version).toBe(20)
  const bytes = encodeStream(streamOf([END]))
  expect(new DataView(bytes.buffer).getUint16(STREAM_OFFSET.version, true)).toBe(20)
})

describe('MON', () => {
  it('holds the side, the slot and the record of a table, 26 bytes', () => {
    const bytes = encodeInstruction(mon('far', 3))
    expect(bytes.slice(0, 4)).toEqual([0x24, 26, 1, 3])
    const table = encodeStream({ ...streamOf([END]), parties: partiesWith(URSHIFU) })
    const record = table.slice(STREAM.monsOffset, STREAM.monsOffset + MON.size)
    expect(bytes.slice(4)).toEqual([...record])
    expect([OP.mon, OP_SIZE.mon, MON_OFFSET.gigantamax]).toEqual([0x24, 26, 21])
    expect(record[MON_OFFSET.gigantamax]).toBe(0)
  })

  it('reads back, and fills an empty slot for the entry after it', () => {
    const party = [DUGTRIO, null, null, null, null, null]
    const stream: Stream = {
      ...live([
        mon('far', 3),
        { op: 'faint', side: 'far' },
        { ...back, side: 'far', slot: 3 },
        END,
      ]),
      parties: { near: partiesWith(DUGTRIO).near, far: party },
    }
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it('keeps a Gigantamax in byte 21', () => {
    const giant: Instruction = {
      op: 'mon',
      side: 'far',
      slot: 3,
      mon: { ...URSHIFU, gigantamax: true },
    }
    expect(encodeInstruction(giant)[4 + MON_OFFSET.gigantamax]).toBe(1)
    expect(decodeStream(encodeStream(live([giant, END]))).instructions).toContainEqual(giant)
  })

  it.each([
    ['side', 0, 2, /mon side 2 is not in its enum/],
    ['slot', 1, 6, /mon slot 6 is no party slot/],
    ['species', 2 + MON_OFFSET.species + 1, 0xff, /mon species \d+ is outside 1 to/],
    ['level', 2 + MON_OFFSET.level, 101, /mon level 101 is outside 1 to 100/],
    ['gender', 2 + MON_OFFSET.gender, 3, /mon gender 3 is not in its enum/],
    ['shiny', 2 + MON_OFFSET.shiny, 2, /mon shiny 2 is not a flag/],
    ['gigantamax', 2 + MON_OFFSET.gigantamax, 2, /mon gigantamax 2 is not a flag/],
  ])('is refused with a %s out of range', (_, at, value, why) => {
    expect(patched(mon('far', 3), at, value)).toThrow(why)
  })

  it('is refused for a slot that an op brought to the field, as SEND_OUT did', () => {
    refusedBoth(
      live([mon('far', 0), END]),
      /^the stream's instruction 4, MON, names slot 1 of the far party, which was on the field already$/,
    )
    expect(() => encodeStream(live([mon('near', 1), END]))).not.toThrow()
    refusedBoth(live([out, { ...back, slot: 1 }, mon('near', 1), END]), /was on the field already/)
  })

  it('is refused in a replay', () => {
    refusedBoth(
      streamWithLeads([mon('far', 3), END]),
      /^the stream's instruction 4, MON, stands in a replay, and MON is for a live stream alone$/,
    )
  })

  it('leaves a slot empty for an op before it', () => {
    const stream: Stream = {
      ...live([{ op: 'item', side: 'far', slot: 3, item: 1 }, mon('far', 3), END]),
      parties: { near: partiesWith(DUGTRIO).near, far: [DUGTRIO, null, null, null, null, null] },
    }
    refusedBoth(stream, /ITEM, names slot 4 of the far left position's party, which holds no/)
  })
})

describe('SET', () => {
  it('holds the side, the slot, five stats and four moves, 28 bytes', () => {
    expect(encodeInstruction(SET)).toEqual([
      ...[0x26, 28, 0, 1],
      ...[301 & 0xff, 301 >> 8, 202, 0, 403 & 0xff, 403 >> 8, 104, 0, 505 & 0xff, 505 >> 8],
      ...[33, 0, 35, 56, 52, 0, 0, 40, 0, 0, 0, 0, 0, 0, 0, 0],
    ])
  })

  it('reads back', () => {
    const stream = live([SET, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it.each([
    ['side', 0, 2, /set side 2 is not in its enum/],
    ['slot', 1, 6, /set slot 6 is no party slot/],
    ['move', 13, 0xff, /set move 1 \d+ is outside 0 to/],
    ['PP', 14, 57, /set move 1 has 57 PP, above its 56/],
    ['empty place with PP', 23, 1, /set move 3 is empty and has PP/],
  ])('is refused with a %s out of range', (_, at, value, why) => {
    expect(patched(SET, at, value)).toThrow(why)
  })

  it('is refused by the encoder for a stat, a move after an empty place or three places', () => {
    const bytes = (set: Partial<typeof SET>) => () => encodeInstruction({ ...SET, ...set })
    expect(bytes({ stats: { ...SET.stats, spe: 0x10000 } })).toThrow(/set spe 65536 is no u16/)
    const [first, second, empty] = MOVES
    expect(bytes({ moves: [first, empty, second, empty] })).toThrow(/set move 3 follows an empty/)
    expect(bytes({ moves: [first, second, empty] })).toThrow(/set has 3 move places, not 4/)
  })

  it('is refused for a slot that holds no Pokémon', () => {
    refusedBoth(live([{ ...SET, slot: 4 }, END]), /SET, names slot 5 .*which holds no Pokémon/)
  })
})

describe('DISGUISE', () => {
  it('holds the position and the slot of the copied Pokémon', () => {
    expect(encodeInstruction(DISGUISE)).toEqual([0x25, 2, 0, 1])
  })

  it('reads back before a SWITCH_IN, and before a SEND_OUT', () => {
    const switched = live([out, DISGUISE, back, END])
    expect(decodeStream(encodeStream(switched))).toEqual(switched)
    const [intro, , farLead] = LEADS as [Instruction, Instruction, Instruction]
    const sent = streamOf([intro, farLead, DISGUISE, { ...back, op: 'sendOut' }, END])
    expect(decodeStream(encodeStream(sent))).toEqual(sent)
  })

  it.each([
    ['no SEND_OUT or SWITCH_IN after it', [out, DISGUISE, END], /stands before END, not before/],
    [
      'a line before the SWITCH_IN',
      [out, DISGUISE, { op: 'print', text: 'Go!' }, back, END],
      /stands before PRINT, not before the SEND_OUT or SWITCH_IN of its position/,
    ],
    [
      'the entry of another position',
      [out, DISGUISE, { op: 'faint', side: 'far' }, back, END],
      /stands before FAINT/,
    ],
    [
      "the entering Pokémon's own slot",
      [out, { ...DISGUISE, slot: 0 }, back, END],
      /names the slot of the Pokémon that comes in/,
    ],
    [
      'the far side',
      [
        { op: 'withdraw', side: 'far' },
        { ...DISGUISE, side: 'far' },
        { ...back, side: 'far' },
        END,
      ],
      /names the far left position, and the far side's disguise is its copied slot's entry/,
    ],
    ['an empty slot', [out, { ...DISGUISE, slot: 4 }, back, END], /which holds no Pokémon/],
  ] as const)('is refused with %s', (_, instructions, why) => {
    refusedBoth(live(instructions), why)
  })

  it('has the op number 0x25', () => {
    expect([OP.disguise, OP_SIZE.disguise, OP.set, OP_SIZE.set]).toEqual([0x25, 2, 0x26, 28])
  })
})

function partiesWith(first: typeof DUGTRIO | typeof URSHIFU) {
  const party = [first, DUGTRIO, null, null, null, null]
  return { near: party, far: party }
}
