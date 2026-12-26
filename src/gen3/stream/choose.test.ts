import { describe, expect, it } from 'vitest'

import counts from '../tables/counts.json'
import { chooseBytes } from './choose'
import { decodeStream } from './decode'
import { encodeInstruction, encodeStream } from './encode'
import { CHOOSE, CHOOSE_MOVE_OFFSET, CHOOSE_OFFSET, GIMMICK, OP_SIZE } from './format'
import type { ChooseMove } from './choose'
import { type Choose, chooseStream, patchedTurn, turnWith } from './choose-testing'
import type { Instruction } from './instructions'
import {
  CHOOSE_REVIVE,
  CHOOSE_RIGHT,
  CHOOSE_SWITCH,
  CHOOSE_TURN,
  DOUBLE_LEADS,
  doubleOf,
  streamWithLeads,
} from './testing'

const END: Instruction = { op: 'end', outcome: 'tie' }
const FAINT: Instruction = { op: 'faint', side: 'near' }

const NO_MOVE = { move: 0, pp: 0, maxPp: 0 } as const

/** CHOOSE_TURN's four moves. */
const [TACKLE, EMBER, SURF, BOLT] = (CHOOSE_TURN as Choose).moves as readonly [
  ChooseMove,
  ChooseMove,
  ChooseMove,
  ChooseMove,
]

const MOVE = (place: number) => CHOOSE_OFFSET.moves + place * CHOOSE.moveSize

describe('CHOOSE in the stream (#191)', () => {
  it('writes a turn CHOOSE as its 31 bytes and reads it back', () => {
    expect(encodeInstruction(CHOOSE_TURN)).toEqual([
      ...[0x22, 31, 0],
      ...[33, 0, 35, 35, 52, 0, 3, 25, 57, 0, 15, 15, 85, 0, 0, 15],
      ...[5, 0, 0, 2, 1, 3, 4, 5],
      ...[0, 6, 0],
      ...[12, 0, 0],
    ])
    const stream = streamWithLeads([CHOOSE_TURN, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it('writes a switch CHOOSE as its 31 bytes and reads it back after a faint', () => {
    expect(encodeInstruction(CHOOSE_SWITCH)).toEqual([
      ...[0x22, 31, 1],
      ...Array<number>(16).fill(0),
      ...[0, 0, 1, 0, 2, 3, 4, 5],
      ...[0, 6, 0],
      ...[0, 0, 0],
    ])
    const stream = streamWithLeads([FAINT, CHOOSE_SWITCH, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it('writes a revive CHOOSE as its 31 bytes and reads it back with the battler out (#231)', () => {
    expect(encodeInstruction(CHOOSE_REVIVE)).toEqual([
      ...[0x22, 31, 2],
      ...Array<number>(16).fill(0),
      ...[0, 0, 1, 0, 2, 3, 4, 5],
      ...[0, 6, 0],
      ...[0, 0, 0],
    ])
    const stream = streamWithLeads([CHOOSE_REVIVE, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it('reads a trapped mon and a move menu of fewer than four moves', () => {
    const choose = turnWith({ trapped: true, moves: [TACKLE, EMBER, NO_MOVE, NO_MOVE] })
    const stream = streamWithLeads([choose, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  it('writes the place, the taken slot and the way back, and reads a live double (#251)', () => {
    const bytes = encodeInstruction(CHOOSE_RIGHT)
    expect(bytes.slice(0, -6)).toEqual(encodeInstruction(CHOOSE_TURN).slice(0, -6))
    expect(bytes.slice(-6, -3)).toEqual([2, 1, 1])
    const stream = { ...doubleOf([...DOUBLE_LEADS, CHOOSE_TURN, CHOOSE_RIGHT]), live: true }
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
  })

  // Scene: one Pokémon is left for two empty places, and B in the left list leaves that place empty.
  it("takes a way back at the near left of a switch's list alone (#261)", () => {
    const stream = streamWithLeads([{ ...(CHOOSE_SWITCH as Choose), back: true }, END])
    expect(decodeStream(encodeStream(stream))).toEqual(stream)
    expect(() => encodeInstruction({ ...(CHOOSE_REVIVE as Choose), back: true })).toThrow(
      "choose back stands at the near left, where only a switch's list may have it",
    )
  })

  it('refuses a CHOOSE of size 28 and of size 32', () => {
    const operands = chooseBytes(CHOOSE_TURN as Choose)
    expect(OP_SIZE.choose).toBe(31)
    expect(() => decodeStream(chooseStream(operands.slice(0, 28)))).toThrow(
      'choose has size 28, not 31',
    )
    expect(() => decodeStream(chooseStream([...operands, 0]))).toThrow('choose has size 32, not 31')
  })

  it.each<[string, Choose, Uint8Array, RegExp]>([
    [
      'a menu kind past revive',
      turnWith({ menu: 'other' as Choose['menu'] }),
      patchedTurn(CHOOSE_OFFSET.menu, [3]),
      /^choose menu (other|3) is not in its enum$/,
    ],
    [
      'PP above the max PP',
      turnWith({ moves: [TACKLE, { ...EMBER, pp: 26 }, SURF, BOLT] }),
      patchedTurn(MOVE(1) + CHOOSE_MOVE_OFFSET.pp, [26]),
      /^choose move 2 has 26 PP, above its 25$/,
    ],
    [
      'an empty place before a move',
      turnWith({ moves: [NO_MOVE, EMBER, SURF, BOLT] }),
      patchedTurn(MOVE(0), [0, 0, 0, 0]),
      /^choose move 2 follows an empty place$/,
    ],
    [
      'an empty place with PP',
      turnWith({ moves: [TACKLE, EMBER, SURF, { move: 0, pp: 0, maxPp: 5 }] }),
      patchedTurn(MOVE(3), [0, 0, 0, 5]),
      /^choose move 4 is empty and has PP$/,
    ],
    [
      "a turn's menu with no move",
      turnWith({ moves: [NO_MOVE, NO_MOVE, NO_MOVE, NO_MOVE] }),
      patchedTurn(MOVE(0), Array<number>(16).fill(0)),
      /^choose menu turn has no move$/,
    ],
    [
      "a move past the expansion's own",
      turnWith({ moves: [{ move: counts.MOVES_COUNT_ALL, pp: 1, maxPp: 1 }, EMBER, SURF, BOLT] }),
      patchedTurn(MOVE(0), [counts.MOVES_COUNT_ALL & 0xff, counts.MOVES_COUNT_ALL >> 8]),
      /^choose move 1 \d+ is outside 0 to \d+$/,
    ],
    [
      "a Tera type past the game's last",
      turnWith({ gimmickValue: counts.NUMBER_OF_MON_TYPES }),
      patchedTurn(CHOOSE_OFFSET.gimmickValue, [counts.NUMBER_OF_MON_TYPES]),
      /^choose gimmickValue \d+ does not fit tera, which takes 1 to \d+$/,
    ],
    [
      'Tera without a type',
      turnWith({ gimmickValue: 0 }),
      patchedTurn(CHOOSE_OFFSET.gimmickValue, [0]),
      /^choose gimmickValue 0 does not fit tera, which takes 1 to \d+$/,
    ],
    [
      'a Z-Move without a crystal',
      turnWith({ gimmick: 'zMove', gimmickValue: 0 }),
      patchedTurn(CHOOSE_OFFSET.gimmick, [GIMMICK.zMove], [CHOOSE_OFFSET.gimmickValue, [0]]),
      /^choose gimmickValue 0 does not fit zMove, which takes 1 to \d+$/,
    ],
    [
      "a crystal past the expansion's last item",
      turnWith({ gimmick: 'zMove', gimmickValue: counts.ITEMS_COUNT }),
      patchedTurn(
        CHOOSE_OFFSET.gimmick,
        [GIMMICK.zMove],
        [CHOOSE_OFFSET.gimmickValue, [counts.ITEMS_COUNT & 0xff, counts.ITEMS_COUNT >> 8]],
      ),
      /^choose gimmickValue \d+ does not fit zMove, which takes 1 to \d+$/,
    ],
    [
      'a Mega Evolution with a value',
      turnWith({ gimmick: 'mega' }),
      patchedTurn(CHOOSE_OFFSET.gimmick, [GIMMICK.mega]),
      /^choose gimmickValue 12 does not fit mega, which takes 0$/,
    ],
    [
      'a value with no gimmick',
      turnWith({ gimmick: 'none' }),
      patchedTurn(CHOOSE_OFFSET.gimmick, [GIMMICK.none]),
      /^choose gimmickValue 12 does not fit none, which takes 0$/,
    ],
    [
      "a gimmick past the game's last",
      turnWith({ gimmick: 'other' as Choose['gimmick'] }),
      patchedTurn(CHOOSE_OFFSET.gimmick, [GIMMICK.tera + 1]),
      /^choose gimmick (other|6) is not in its enum$/,
    ],
    [
      'a party slot twice in the order',
      turnWith({ order: [0, 0, 1, 2, 3, 4] }),
      patchedTurn(CHOOSE_OFFSET.order, [0, 0, 1, 2, 3, 4]),
      /^choose order 0, 0, 1, 2, 3, 4 is no order of the six party slots$/,
    ],
    [
      'a party slot past 5 in the order',
      turnWith({ order: [0, 1, 2, 3, 4, 6] }),
      patchedTurn(CHOOSE_OFFSET.order, [0, 1, 2, 3, 4, 6]),
      /^choose order 0, 1, 2, 3, 4, 6 is no order of the six party slots$/,
    ],
    [
      'a far position',
      turnWith({ position: 'far' as Choose['position'] }),
      patchedTurn(CHOOSE_OFFSET.position, [1]),
      /^choose position (far|1) is not in its enum$/,
    ],
    [
      'a taken slot past 6, which says none',
      turnWith({ taken: 7 }),
      patchedTurn(CHOOSE_OFFSET.taken, [7]),
      /^choose taken 7 is outside 0 to 6$/,
    ],
    [
      "a way back at the near left of a turn's menu",
      turnWith({ back: true }),
      patchedTurn(CHOOSE_OFFSET.back, [1]),
      /^choose back stands at the near left, where only a switch's list may have it$/,
    ],
    [
      'the near right position in a single',
      turnWith({ position: 'nearRight' }),
      patchedTurn(CHOOSE_OFFSET.position, [2]),
      /^the stream's instruction 4, CHOOSE, names the near right position, which a single lacks$/,
    ],
  ])('refuses %s in the encoder and the decoder', (_, choose, bytes, refused) => {
    expect(() => encodeStream(streamWithLeads([choose, END]))).toThrow(refused)
    expect(() => decodeStream(bytes)).toThrow(refused)
  })

  it('refuses a mark of the way back other than 0 and 1', () => {
    expect(() => decodeStream(patchedTurn(CHOOSE_OFFSET.back, [2]))).toThrow(
      'choose back 2 is not a flag',
    )
  })

  it('refuses a trapped mark other than 0 and 1', () => {
    expect(() => decodeStream(patchedTurn(CHOOSE_OFFSET.trapped, [2]))).toThrow(
      'choose trapped 2 is not a flag',
    )
  })

  it('refuses a model with another count of move places or rows', () => {
    const three = turnWith({ moves: [TACKLE, EMBER, SURF] })
    expect(() => encodeInstruction(three)).toThrow('choose has 3 move places, not 4')
    const five = turnWith({ order: [0, 1, 2, 3, 4] })
    expect(() => encodeInstruction(five)).toThrow(
      'choose order 0, 1, 2, 3, 4 is no order of the six party slots',
    )
  })
})
