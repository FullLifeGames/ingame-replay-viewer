import { describe, expect, it } from 'vitest'

import { Gen3Error } from '../errors'
import counts from '../tables/counts.json'
import trainerPics from '../tables/trainer-pics.json'
import { encodeInstruction, encodeStream } from './encode'
import { fieldSize } from './fields'
import {
  type BattlerPosition,
  MON,
  MON_OFFSET,
  OP,
  OP_SIZE,
  STREAM,
  STREAM_OFFSET,
  TRAINER,
  TRAINER_OFFSET,
} from './format'
import {
  type Instruction,
  LAYOUT,
  MON_FIELDS,
  type Stream,
  type StreamMon,
  TRAINER_FIELDS,
} from './instructions'
import { doubleOf, DUGTRIO, streamOf, streamWithLeads } from './testing'

const END: Instruction = { op: 'end', outcome: 'nearWon' }

const u16 = (bytes: Uint8Array, at: number) => (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8)
const u32 = (bytes: Uint8Array, at: number) => u16(bytes, at) + u16(bytes, at + 2) * 0x10000

describe('encodeStream', () => {
  it('starts a stream of END alone with version 10 and header size 16 (F1)', () => {
    const bytes = encodeStream(streamOf([END]))
    expect([...bytes.subarray(0, 4)]).toEqual([0x0a, 0x00, 0x10, 0x00])
    expect([bytes[4], bytes[5], u16(bytes, 6)]).toEqual([24, 24, 0])
    expect([u32(bytes, 8), u32(bytes, 12)]).toEqual([STREAM.tablesEnd, 3])
    expect([...bytes.subarray(STREAM.tablesEnd)]).toEqual([0x00, 0x01, 0x00])
  })

  it("writes a single's battle type as 0 and a double's as 1 (#160)", () => {
    const type = (stream: Stream) => u16(encodeStream(stream), STREAM_OFFSET.battleType)
    expect(type(streamOf([END]))).toBe(0)
    expect(type(doubleOf([END]))).toBe(1)
  })

  it("writes a double's right positions after the two left ones (#160)", () => {
    const bytes = (side: BattlerPosition) => encodeInstruction({ op: 'faint', side })
    expect(bytes('near')).toEqual([OP.faint, 1, 0])
    expect(bytes('far')).toEqual([OP.faint, 1, 1])
    expect(bytes('nearRight')).toEqual([OP.faint, 1, 2])
    expect(bytes('farRight')).toEqual([OP.faint, 1, 3])
  })

  it("finds a right position's Pokémon in its side's party (#160)", () => {
    const item = (slot: number): Instruction => ({ op: 'item', side: 'nearRight', slot, item: 1 })
    expect(() => encodeStream(doubleOf([item(1), END]))).not.toThrow()
    expect(() => encodeStream(doubleOf([item(4), END]))).toThrow(
      "the stream's instruction 1, ITEM, names slot 5 of the near right position's party, which holds no Pokémon",
    )
  })

  it('writes the trainers near first, names EOS-padded', () => {
    const bytes = encodeStream(streamOf([END]))
    const far = STREAM.trainersOffset + 24
    // "xXEricXx" in the game's charset, then EOS to the end of the 20-byte name.
    expect([...bytes.subarray(far, far + 9)]).toEqual([
      0xec, 0xd2, 0xbf, 0xe6, 0xdd, 0xd7, 0xd2, 0xec, 0xff,
    ])
    expect([...bytes.subarray(far + 9, far + 20)]).toEqual(Array<number>(11).fill(0xff))
    expect([u16(bytes, far + 20), bytes[far + 22], bytes[far + 23]]).toEqual([1, 6, 6])
  })

  it('writes a mon at its party slot and leaves an empty slot zero', () => {
    const bytes = encodeStream(streamOf([END]))
    const skarmory = STREAM.monsOffset + 6 * 24
    expect([u16(bytes, skarmory), u16(bytes, skarmory + 2)]).toEqual([227, 100])
    expect([bytes[skarmory + 4], bytes[skarmory + 5], bytes[skarmory + 6]]).toEqual([100, 1, 1])
    // "Machine Pass" with NBSP (0x39) for its space, then EOS.
    expect(bytes[skarmory + 8 + 7]).toBe(0x39)
    expect(bytes[skarmory + 8 + 12]).toBe(0xff)
    const empty = STREAM.monsOffset + 2 * 24
    expect([...bytes.subarray(empty, empty + 4 * 24)]).toEqual(Array<number>(96).fill(0))
  })

  it('refuses a stream that does not end with its one END', () => {
    expect(() => encodeStream(streamOf([]))).toThrow(Gen3Error)
    expect(() => encodeStream(streamOf([END, { op: 'intro' }]))).toThrow(/END/)
    expect(() => encodeStream(streamOf([END, END]))).toThrow(/END/)
  })

  it('refuses a MOVE before any SEND_OUT, as the ROM does (#18)', () => {
    const move: Instruction = { op: 'move', user: 'near', target: 'far', move: 1, animTurn: 0 }
    expect(() => encodeStream(streamOf([{ op: 'intro' }, move, END]))).toThrow(
      "the stream's instruction 2, MOVE, names the near left position, where no Pokémon is out",
    )
    expect(() => encodeStream(streamWithLeads([move, END]))).not.toThrow()
  })

  it('refuses a near trainer pic without a back pic, as the ROM will (#20)', () => {
    const stream = streamOf([END])
    const near = (trainerPic: number) => ({
      ...stream,
      trainers: { ...stream.trainers, near: { ...stream.trainers.near, trainerPic } },
    })
    expect(() => encodeStream(near(trainerPics.TRAINER_PIC_LEADER_NORMAN))).toThrow(
      `the near trainer pic ${String(trainerPics.TRAINER_PIC_LEADER_NORMAN)} has no back pic`,
    )
    expect(() => encodeStream(near(trainerPics.TRAINER_PIC_RED))).not.toThrow()
    const far = (trainerPic: number) => ({
      ...stream,
      trainers: { ...stream.trainers, far: { ...stream.trainers.far, trainerPic } },
    })
    expect(() => encodeStream(far(trainerPics.TRAINER_PIC_LEADER_NORMAN))).not.toThrow()
  })

  it('refuses a far trainer pic without a front pic, as the ROM will (S3-2)', () => {
    const stream = streamOf([END])
    const far = (trainerPic: number) => ({
      ...stream,
      trainers: { ...stream.trainers, far: { ...stream.trainers.far, trainerPic } },
    })
    expect(() => encodeStream(far(trainerPics.TRAINER_PIC_POKEDUDE))).toThrow(
      `the far trainer pic ${String(trainerPics.TRAINER_PIC_POKEDUDE)} has no front pic`,
    )
    expect(() => encodeStream(far(trainerPics.TRAINER_PIC_OLD_MAN))).toThrow(/has no front pic/)
    expect(() => encodeStream(far(trainerPics.TRAINER_PIC_STEVEN))).not.toThrow()
  })

  it('refuses a party that is not six slots', () => {
    const stream = streamOf([END])
    const parties = { ...stream.parties, near: [DUGTRIO] }
    expect(() => encodeStream({ ...stream, parties })).toThrow(/party/)
  })

  it('refuses an empty side, a slot operand on an empty slot and a mon of species 0', () => {
    const stream = streamOf([END])
    const empty = { ...stream.parties, far: Array<null>(6).fill(null) }
    expect(() => encodeStream({ ...stream, parties: empty })).toThrow(/far party holds no mon/)
    const item: Instruction = { op: 'item', side: 'near', slot: 4, item: 1 }
    expect(() => encodeStream(streamOf([item, END]))).toThrow(
      /ITEM, names slot 5 of the near left position's party/,
    )
    const none = {
      ...stream.parties,
      near: [{ ...DUGTRIO, species: 0 }, ...stream.parties.near.slice(1)],
    }
    expect(() => encodeStream({ ...stream, parties: none })).toThrow(/species 0 is outside 1/)
  })

  it('refuses a nickname over 12 glyphs and a trainer name over 19', () => {
    const stream = streamOf([END])
    const long: StreamMon = { ...DUGTRIO, nickname: 'MachinePassag' }
    const parties = { ...stream.parties, far: [long, null, null, null, null, null] }
    expect(() => encodeStream({ ...stream, parties })).toThrow(/nickname/)
    const trainers = { ...stream.trainers, near: { ...stream.trainers.near, name: 'A'.repeat(20) } }
    expect(() => encodeStream({ ...stream, trainers })).toThrow(/name/)
    const unnamed = { ...DUGTRIO, nickname: 7 as unknown as string }
    const blank = { ...stream.parties, near: [unnamed, null, null, null, null, null] }
    expect(() => encodeStream({ ...stream, parties: blank })).toThrow(/nickname is not a text/)
  })
})

describe('the layouts', () => {
  it('fill each fixed op to its OP_SIZE', () => {
    for (const [op, fields] of Object.entries(LAYOUT)) {
      const size = fields.reduce((sum, [, kind]) => sum + fieldSize(kind), 0)
      expect([op, size]).toEqual([op, OP_SIZE[op as keyof typeof OP_SIZE]])
    }
  })

  it('end each table field where the next offset starts', () => {
    const tables = [
      [TRAINER_FIELDS, TRAINER_OFFSET, TRAINER.size],
      [MON_FIELDS, MON_OFFSET, MON.size],
    ] as const
    for (const [fields, offsets, size] of tables) {
      const starts: [string, number][] = Object.entries(offsets)
      for (const [name, kind] of fields) {
        const at = starts.findIndex(([key]) => key === name)
        const next = starts[at + 1]?.[1] ?? size
        expect([name, (starts[at]?.[1] ?? NaN) + fieldSize(kind)]).toEqual([name, next])
      }
    }
  })
})

describe('encodeInstruction', () => {
  it('encodes TURN 300 as 01 02 2C 01 (F2)', () => {
    expect(encodeInstruction({ op: 'turn', number: 300 })).toEqual([0x01, 0x02, 0x2c, 0x01])
  })

  it('encodes PRINT "Go! Dugtrio!" as 02 0D, the charset bytes and EOS (F3)', () => {
    expect(encodeInstruction({ op: 'print', text: 'Go! Dugtrio!' })).toEqual([
      0x02, 0x0d, 0xc1, 0xe3, 0xab, 0x00, 0xbe, 0xe9, 0xdb, 0xe8, 0xe6, 0xdd, 0xe3, 0xab, 0xff,
    ])
  })

  it('takes a 254-glyph text and refuses a 255-glyph one (F4)', () => {
    expect(encodeInstruction({ op: 'print', text: 'a'.repeat(254) })).toHaveLength(2 + 255)
    expect(() => encodeInstruction({ op: 'print', text: 'a'.repeat(255) })).toThrow(Gen3Error)
    expect(() => encodeInstruction({ op: 'print', text: '' })).toThrow(/PRINT/)
  })

  it('refuses a character outside the charset, line breaks included', () => {
    expect(() => encodeInstruction({ op: 'print', text: 'Hi 😀' })).toThrow(/😀/)
    expect(() => encodeInstruction({ op: 'print', text: 'a\nb' })).toThrow(Gen3Error)
  })

  it('writes signed stages, and a two-byte move with its animation turn', () => {
    const stat: Instruction = { op: 'stat', side: 'far', stat: 'atk', stages: -1, arrows: 'one' }
    expect(encodeInstruction(stat)).toEqual([0x0c, 4, 1, 1, 0xff, 1])
    const move: Instruction = { op: 'move', user: 'near', target: 'far', move: 0x0312, animTurn: 2 }
    expect(encodeInstruction(move)).toEqual([0x07, 5, 0, 1, 0x12, 0x03, 2])
  })

  it('encodes the ops of version 2: ITEM_POPUP, TRAP_TURN, FLUSH_TEXT_BOX, ANIM SIMPLE_HEAL', () => {
    const popUp: Instruction = { op: 'itemPopUp', side: 'far', item: 0x0123 }
    expect(encodeInstruction(popUp)).toEqual([0x12, 3, 1, 0x23, 0x01])
    const trap: Instruction = { op: 'trapTurn', side: 'near', move: 83 }
    expect(encodeInstruction(trap)).toEqual([0x13, 3, 0, 83, 0])
    expect(encodeInstruction({ op: 'flushTextBox' })).toEqual([0x14, 0])
    const heal: Instruction = { op: 'anim', side: 'far', anim: 'simpleHeal' }
    expect(encodeInstruction(heal)).toEqual([0x0d, 2, 1, 17])
  })

  it('encodes the snow of version 4: WEATHER SNOW and ANIM SNOW_CONTINUES', () => {
    expect(encodeInstruction({ op: 'weather', weather: 'snow' })).toEqual([0x0e, 1, 5])
    const snow: Instruction = { op: 'anim', side: 'near', anim: 'snowContinues' }
    expect(encodeInstruction(snow)).toEqual([0x0d, 2, 0, 18])
  })

  it('encodes FORM_CHANGE as the side and a two-byte species, as ITEM_POP_UP orders them', () => {
    const change: Instruction = { op: 'formChange', side: 'far', species: 0x041b }
    expect(encodeInstruction(change)).toEqual([0x15, 3, 1, 0x1b, 0x04])
  })

  it('encodes MEGA_EVOLVE as the side and a two-byte species, as FORM_CHANGE orders them', () => {
    const mega: Instruction = { op: 'megaEvolve', side: 'far', species: 906 }
    expect(encodeInstruction(mega)).toEqual([0x19, 3, 1, 0x8a, 0x03])
  })

  it('encodes SHOW_MON as the side alone', () => {
    expect(encodeInstruction({ op: 'showMon', side: 'far' })).toEqual([0x16, 1, 1])
  })

  it('encodes Z_POWER as the side alone, as SHOW_MON', () => {
    expect(encodeInstruction({ op: 'zPower', side: 'far' })).toEqual([0x1a, 1, 1])
  })

  it('encodes PAUSE as the wait, by its REPLAY_WAIT_* number, and the lead', () => {
    expect(encodeInstruction({ op: 'pause', wait: 'short', lead: 1 })).toEqual([0x1b, 2, 1, 1])
    expect(encodeInstruction({ op: 'pause', wait: 'shortest', lead: 0 })).toEqual([0x1b, 2, 0, 0])
    expect(encodeInstruction({ op: 'pause', wait: 'five', lead: 3 })).toEqual([0x1b, 2, 4, 3])
  })

  it('encodes PRINT_WAIT as op 0x20 and the wait, none as 5 (#146)', () => {
    expect(encodeInstruction({ op: 'printWait', wait: 'none' })).toEqual([0x20, 1, 5])
    expect(encodeInstruction({ op: 'printWait', wait: 'med' })).toEqual([0x20, 1, 2])
  })

  it('encodes DYNAMAX and DYNAMAX_END as the side alone, as Z_POWER', () => {
    expect(encodeInstruction({ op: 'dynamax', side: 'near' })).toEqual([0x1c, 1, 0])
    expect(encodeInstruction({ op: 'dynamaxEnd', side: 'far' })).toEqual([0x1d, 1, 1])
  })

  it('encodes TOGETHER as the number of ops it plays at the same time (#160)', () => {
    expect(encodeInstruction({ op: 'together', count: 3 })).toEqual([0x1e, 1, 3])
    expect(() => encodeInstruction({ op: 'together', count: 0x100 })).toThrow(Gen3Error)
  })

  it('encodes the hang-on animation as ANIM 19', () => {
    const hangedOn: Instruction = { op: 'anim', side: 'far', anim: 'hangedOn' }
    expect(encodeInstruction(hangedOn)).toEqual([0x0d, 2, 1, 19])
  })

  it('encodes TERA as the side and the Tera type, and MOVE_TYPE as the type alone', () => {
    expect(encodeInstruction({ op: 'tera', side: 'far', teraType: 19 })).toEqual([0x17, 2, 1, 19])
    expect(encodeInstruction({ op: 'moveType', type: 11 })).toEqual([0x18, 1, 11])
  })

  it('takes the types TYPE_NORMAL to NUMBER_OF_MON_TYPES - 1 and refuses TYPE_NONE and the count', () => {
    const last = counts.NUMBER_OF_MON_TYPES - 1
    const tera = (teraType: number): Instruction => ({ op: 'tera', side: 'near', teraType })
    const moveType = (type: number): Instruction => ({ op: 'moveType', type })
    for (const [make, size] of [
      [tera, 4],
      [moveType, 3],
    ] as const) {
      expect(encodeInstruction(make(1))).toHaveLength(size)
      expect(encodeInstruction(make(last))).toHaveLength(size)
      expect(() => encodeInstruction(make(0))).toThrow(Gen3Error)
      expect(() => encodeInstruction(make(last + 1))).toThrow(Gen3Error)
    }
  })

  it('takes the species 1 to NUM_SPECIES - 1 of FORM_CHANGE and MEGA_EVOLVE and refuses 0 and NUM_SPECIES', () => {
    const change = (species: number): Instruction => ({ op: 'formChange', side: 'near', species })
    const mega = (species: number): Instruction => ({ op: 'megaEvolve', side: 'near', species })
    for (const make of [change, mega]) {
      expect(encodeInstruction(make(1))).toHaveLength(5)
      expect(encodeInstruction(make(counts.NUM_SPECIES - 1))).toHaveLength(5)
      expect(() => encodeInstruction(make(0))).toThrow(Gen3Error)
      expect(() => encodeInstruction(make(counts.NUM_SPECIES))).toThrow(Gen3Error)
    }
  })

  it('takes the last item and move of the expansion and refuses the next', () => {
    const item = (number: number): Instruction => ({ op: 'itemPopUp', side: 'near', item: number })
    const move = (number: number): Instruction => ({ op: 'trapTurn', side: 'far', move: number })
    expect(encodeInstruction(item(counts.ITEMS_COUNT - 1))).toHaveLength(5)
    expect(encodeInstruction(move(counts.MOVES_COUNT_ALL - 1))).toHaveLength(5)
    expect(() => encodeInstruction(item(counts.ITEMS_COUNT))).toThrow(Gen3Error)
    expect(() => encodeInstruction(move(counts.MOVES_COUNT_ALL))).toThrow(Gen3Error)
  })

  it('refuses operands out of their range', () => {
    const cases: Instruction[] = [
      { op: 'turn', number: 0x10000 },
      { op: 'turn', number: 1.5 },
      { op: 'hp', side: 'near', hp: -1 },
      { op: 'status', side: 'near', slot: 6, status: 'brn' },
      { op: 'stat', side: 'near', stat: 'def', stages: 128, arrows: 'none' },
      { op: 'weather', weather: 'fog' as 'rain' },
      { op: 'volatile', side: 'near', volatile: 'substitute', on: 1 as unknown as boolean },
      { op: 'move', user: 'near', target: 'far', move: 0x1234, animTurn: 0 },
      { op: 'move', user: 'near', target: 'far', move: 1, animTurn: 0x100 },
      { op: 'move', user: 'near', target: 'far', move: 1, animTurn: -1 },
      { op: 'item', side: 'far', slot: 0, item: 'Leftovers' as unknown as number },
      { op: 'itemPopUp', side: 'far', item: 1.5 },
      { op: 'trapTurn', side: 'top' as 'near', move: 83 },
      { op: 'anim', side: 'near', anim: 'simpleHeal2' as 'simpleHeal' },
    ]
    for (const instruction of cases) {
      expect(() => encodeInstruction(instruction), instruction.op).toThrow(Gen3Error)
    }
  })
})
