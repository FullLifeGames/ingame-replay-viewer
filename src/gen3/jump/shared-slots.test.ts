// What a party slot that two Pokémon share holds, and whose Dynamax or Tera it is (#240): the
// ROM's rules of rom/gen3/src/replay_ops_*.c, as `rom/gen3/test/` holds them, and the jump.
import { describe, expect, it } from 'vitest'

import type { BattlerPosition } from '../stream/format'
import type { Instruction, Stream } from '../stream/instructions'
import {
  disguised,
  dynamax,
  dynamaxEnd,
  expectEveryTurn,
  faint,
  hp,
  maxHp,
  stateAt,
  status,
  switchIn,
} from './disguise-testing'
import { openAt } from './index'
import { MOVES } from './effects'
import { readState } from './state'

const allySwitch = (user: BattlerPosition): Instruction => ({
  op: 'move',
  user,
  target: user,
  move: MOVES.allySwitch,
  animTurn: 0,
})
const off = (side: BattlerPosition): Instruction => ({ op: 'illusionOff', side, slot: 2 })
const withdraw: Instruction = { op: 'withdraw', side: 'nearRight' }
const tera = (side: BattlerPosition): Instruction => ({ op: 'tera', side, teraType: 12 })

/** The state once the turn of `ops` has played, the disguise in since turn 1. */
const after = (...ops: Instruction[]) => stateAt(disguised(ops, []), 3)

const slotOf = (ops: Instruction[], slot = 1) => after(...ops).parties.near[slot]

/** Slot 1 holds Latios at the left, 301 HP, and the Zoroark at the right, 219 and burned. */
const HURT = [status('nearRight', 1, 'brn'), hp('nearRight', 100)]
const LATIOS = { hp: 301, maxHp: 301, status: 'none' }
const ZOROARK = { hp: 100, maxHp: 219, status: 'brn' }

describe('what a shared party slot holds', () => {
  it("takes an HP's maximum, HP and status", () => {
    expect(slotOf(HURT)).toMatchObject(ZOROARK)
    expect(slotOf([...HURT, hp('near', 200)])).toMatchObject({ ...LATIOS, hp: 200 })
  })

  it.each([
    ['is withdrawn', [withdraw]],
    ['faints', [faint('nearRight')]],
    ['loses its disguise', [off('nearRight')]],
  ])('is that of the one that stays when the other %s', (_, leaves) => {
    expect(slotOf([...HURT, ...leaves])).toMatchObject(LATIOS)
  })

  it.each([
    ['is withdrawn', [{ op: 'withdraw', side: 'near' } as const]],
    ['faints', [faint('near')]],
  ])('is that of the disguise when the Pokémon it copies %s', (_, leaves) => {
    expect(slotOf([...HURT, hp('near', 250), ...leaves])).toMatchObject(ZOROARK)
  })

  it.each(['near', 'nearRight'] as const)(
    "is the left one's after an Ally Switch of the %s one",
    (user) => {
      const state = after(...HURT, hp('near', 290), allySwitch(user))
      expect(state.places.near).toMatchObject(ZOROARK)
      expect(state.parties.near[1]).toMatchObject(ZOROARK)
    },
  )

  it('keeps the status of the one a STATUS names after the HP of the other', () => {
    const equal = maxHp('nearRight', 1, 301, 301)
    const stream = disguised([equal, hp('near', 290), status('nearRight', 1, 'brn')], [])
    expectEveryTurn(stream)
  })
})

describe('a Dynamax or a Tera taken under a disguise', () => {
  const gimmicks = (...ops: Instruction[]) =>
    after(...ops)
      .parties.near.slice(1, 3)
      .map((slot) => [slot?.gimmick, slot?.teraType])

  it.each([
    ['Dynamax', { ...dynamax, side: 'nearRight' } as const, ['dynamax', undefined]],
    ['Tera', tera('nearRight'), ['tera', 12]],
  ])('goes to Zoroark at its end: %s', (_, taken, held) => {
    expect(gimmicks(taken, off('nearRight'))).toEqual([[undefined, undefined], held])
  })

  it('ends with the Dynamax of the Zoroark, on neither slot', () => {
    const ops = [{ ...dynamax, side: 'nearRight' } as const, off('nearRight')]
    expect(gimmicks(...ops, { ...dynamaxEnd, side: 'nearRight' })).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ])
  })

  it("leaves the partner's Dynamax with the partner", () => {
    expect(gimmicks(dynamax, off('nearRight'))).toEqual([
      ['dynamax', undefined],
      [undefined, undefined],
    ])
  })

  it('leaves a Tera of an earlier visit on the copied slot', () => {
    const back = switchIn('nearRight', 1, 219)
    expect(gimmicks(tera('nearRight'), ...back, off('nearRight'))).toEqual([
      ['tera', 12],
      [undefined, undefined],
    ])
  })

  it('ends at the faint of the one that took it, and of no other', () => {
    expect(gimmicks(tera('nearRight'), hp('nearRight', 0), faint('nearRight'))[0]).toEqual([
      undefined,
      undefined,
    ])
    expect(gimmicks(dynamax, hp('nearRight', 0), faint('nearRight'))[0]).toEqual([
      'dynamax',
      undefined,
    ])
  })

  it('goes with its Pokémon through Ally Switch', () => {
    expect(gimmicks(tera('nearRight'), allySwitch('near'), off('near'))).toEqual([
      [undefined, undefined],
      ['tera', 12],
    ])
  })
})

/** The party slots' gimmicks once the jump to `turn` has played the rest of the replay. */
function jumpedToEnd(stream: Stream, turn: number) {
  const { stream: jump } = openAt(stream, turn)
  return gimmicksAtEnd(jump)
}
const gimmicksAtEnd = (stream: Stream) =>
  readState(stream, stream.instructions.length).parties.near.map((slot) => slot?.gimmick)

describe("a jump to a turn before a disguise's end", () => {
  const sides = ['nearRight', 'near'] as const
  it.each(sides)('opens with the gimmick that the one at %s took', (side) => {
    for (const taken of [tera(side), { ...dynamax, side }]) {
      const stream = disguised([taken], [off('nearRight')], [])
      expectEveryTurn(stream)
      expect(jumpedToEnd(stream, 3)).toEqual(gimmicksAtEnd(stream))
    }
  })

  it('leaves a Tera of an earlier visit where it is', () => {
    const stream = disguised([tera('nearRight')], switchIn('nearRight', 1, 219), [off('nearRight')])
    expectEveryTurn(stream)
    expect(jumpedToEnd(stream, 4)).toEqual(gimmicksAtEnd(stream))
  })
})
